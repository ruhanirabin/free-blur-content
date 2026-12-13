// SPDX-License-Identifier: AGPL-3.0-or-later
import { CATEGORIES } from '../shared/types';
import type {
  BlurRecord,
  BlurStyle,
  Category,
  Match,
  NewBlur,
  ScanResult,
  Settings,
  SiteState,
} from '../shared/types';
import type { DetectOptions } from '../detectors/index';
import { getSettings } from '../storage/settings';
import { getSiteState, setSiteState } from '../storage/site';
import * as detectorModule from '../detectors/index';
import {
  clampStrength,
  collectTextNodes,
  fingerprintOf,
  isInSkipZone,
  unwrapAll,
  unwrapAllWithin,
  wrapRange,
} from './dom';
import { applyElementVisual, applySpanVisual, clearElementVisual, ensureStyles, rememberStyleAttribute, stylesViaAdopted } from './styles';
import { sanitizeSiteState } from './validate';
import { startPick } from './pick';

type DetectFn = (
  input: string,
  enabled: Partial<Record<Category, boolean>>,
  options?: DetectOptions,
) => Match[];
const bundledDetect = (detectorModule as unknown as { detectAll?: DetectFn }).detectAll;

export interface BlurEngine {
  start(preloaded?: { settings?: Settings; site?: SiteState }): Promise<void>;
  scan(): Promise<ScanResult>;
  enable(): void;
  disable(): void;
  add(blur: NewBlur): Promise<BlurRecord>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
  suspend(): void;
  list(): BlurRecord[];
  pick(mode: 'element' | 'region'): void;
  cancelPick(): void;
  isScanned(): boolean;
}

export interface BlurEngineOptions {
  detect?: DetectFn;
  isTopFrame?: () => boolean;
  origin?: () => string;
  onRenderedChange?: () => void;
}

interface SpanEntry {
  kind: 'auto' | 'text';
  id: string;
  category?: Category;
  needle?: string;
  text?: string;
}

interface NodeMatch extends Match {
  id: string;
  style: BlurStyle;
  strength: number;
  kind: 'auto' | 'text';
  needle?: string;
}

const DEFAULT_SITE_STATE: SiteState = { schemaVersion: 1, blurs: [] };
const MUTATION_BUDGET_MS = 50;
const MAX_PENDING_NODES = 5000;
const CONTROL_SELECTOR = 'input, textarea';
const TEXT_INPUT_TYPES = new Set(['text', 'email', 'tel', 'url', 'search']);

function isDetectableControl(el: Element): el is HTMLInputElement | HTMLTextAreaElement {
  if (el instanceof HTMLTextAreaElement) return true;
  if (!(el instanceof HTMLInputElement)) return false;
  return TEXT_INPUT_TYPES.has((el.getAttribute('type') ?? 'text').toLowerCase());
}

export function recordsFingerprint(records: BlurRecord[]): string {
  return JSON.stringify(
    records.map((r) => [
      r.id,
      r.kind,
      r.category ?? '',
      r.style,
      r.strength,
      r.selector ?? '',
      r.fingerprint ?? '',
      r.rect ? [r.rect.x, r.rect.y, r.rect.width, r.rect.height].join(',') : '',
    ]),
  );
}

export function createBlurEngine(options: BlurEngineOptions = {}): BlurEngine {
  const detect: DetectFn =
    options.detect ?? bundledDetect ?? ((): Match[] => []);
  const isTopFrame = options.isTopFrame ?? ((): boolean => window === window.top);
  const origin = options.origin ?? ((): string => location.origin);

  let settings: Settings | null = null;
  let records: BlurRecord[] = [];
  let autoDetect = false;
  let autoDetectTouched = false;
  let scanned = false;
  let observer: MutationObserver | null = null;
  let resizeAttached = false;
  let controlsAttached = false;
  let regionHost: HTMLElement | null = null;
  let pickCleanup: (() => void) | null = null;
  let applying = false;
  let pendingNodes: Node[] = [];
  let drainScheduled = false;
  let scanTail: Promise<void> = Promise.resolve();
  let queuedScan: Promise<ScanResult> | null = null;
  let lifecycleVersion = 0;
  const appliedSpans = new Map<HTMLSpanElement, SpanEntry>();
  let processedText = new WeakMap<Text, string>();
  let processedSignature = '';

  const isOpaqueOrigin = (): boolean => {
    const value = origin();
    return value === 'null' || value === '';
  };

  const reportFailure = (): void => {
    console.error('Free Blur Content: failed to save blurs');
  };

  const notifyRenderedChange = (): void => {
    options.onRenderedChange?.();
  };

  async function readSiteState(): Promise<SiteState> {
    if (isOpaqueOrigin()) return { ...DEFAULT_SITE_STATE };
    try {
      return sanitizeSiteState(await getSiteState(origin()));
    } catch {
      return { ...DEFAULT_SITE_STATE };
    }
  }

  async function persistRecords(next: BlurRecord[]): Promise<void> {
    if (isOpaqueOrigin()) return;
    try {
      const current = await getSiteState(origin());
      await setSiteState(origin(), { ...sanitizeSiteState(current), blurs: next });
    } catch {
      throw new Error('Could not save blurs');
    }
  }

  function discardObserverRecords(): void {
    observer?.takeRecords();
  }

  function ensureRegionHost(): HTMLElement | null {
    if (regionHost && regionHost.isConnected) return regionHost;
    const parent = document.documentElement;
    if (!parent) return null;
    const host = document.createElement('fbc-overlay');
    host.setAttribute('data-fbc-overlay', '');
    host.className = 'fbc-overlay';
    host.style.position = 'absolute';
    host.style.top = '0';
    host.style.left = '0';
    host.style.width = '0';
    host.style.height = '0';
    host.style.zIndex = '2147483647';
    host.style.pointerEvents = 'none';
    parent.appendChild(host);
    regionHost = host;
    return host;
  }

  function clearRegions(): void {
    if (regionHost) regionHost.replaceChildren();
  }

  function regionElement(id: string): HTMLElement | null {
    if (!regionHost) return null;
    for (const child of Array.from(regionHost.children)) {
      const element = child as HTMLElement;
      if (element.dataset.fbcId === id) return element;
    }
    return null;
  }

  function renderRegion(record: BlurRecord): boolean {
    if (!record.rect) return false;
    const host = ensureRegionHost();
    if (!host) return false;
    const docWidth = Math.max(document.documentElement.scrollWidth, window.innerWidth);
    const docHeight = Math.max(document.documentElement.scrollHeight, window.innerHeight);
    const x = Math.max(0, Math.min(record.rect.x, docWidth));
    const y = Math.max(0, Math.min(record.rect.y, docHeight));
    const width = Math.max(0, Math.min(record.rect.width, docWidth - x));
    const height = Math.max(0, Math.min(record.rect.height, docHeight - y));
    if (width === 0 || height === 0) return false;
    const left = `${x}px`;
    const top = `${y}px`;
    const widthValue = `${width}px`;
    const heightValue = `${height}px`;
    const strength = `${clampStrength(record.strength) * 1.5}px`;
    let div = regionElement(record.id);
    if (!div) {
      div = document.createElement('div');
      div.className = 'fbc-region';
      div.dataset.fbcId = record.id;
      if (!stylesViaAdopted()) {
        div.style.backdropFilter = `blur(${clampStrength(record.strength) * 1.5}px)`;
        div.style.background = 'rgba(64, 64, 64, 0.35)';
        div.style.pointerEvents = 'none';
        div.style.borderRadius = '4px';
        div.style.position = 'absolute';
      }
      host.appendChild(div);
    }
    if (div.style.left !== left) div.style.left = left;
    if (div.style.top !== top) div.style.top = top;
    if (div.style.width !== widthValue) div.style.width = widthValue;
    if (div.style.height !== heightValue) div.style.height = heightValue;
    if (div.style.getPropertyValue('--fbc-region-strength') !== strength) {
      div.style.setProperty('--fbc-region-strength', strength);
    }
    if (!stylesViaAdopted()) {
      const backdrop = `blur(${clampStrength(record.strength) * 1.5}px)`;
      if (div.style.backdropFilter !== backdrop) div.style.backdropFilter = backdrop;
    }
    return true;
  }

  function pruneRegions(rendered: Set<string>): void {
    if (!regionHost) return;
    for (const child of Array.from(regionHost.children)) {
      const element = child as HTMLElement;
      if (!rendered.has(element.dataset.fbcId ?? '')) element.remove();
    }
  }

  function clearPasswordBlurs(): void {
    document.querySelectorAll<HTMLElement>('[data-fbc-password]').forEach((el) => {
      clearElementVisual(el);
      el.removeAttribute('data-fbc-password');
    });
  }

  function applyPasswordBlurs(): void {
    document.querySelectorAll<HTMLElement>('input[type="password"]').forEach((el) => {
      rememberStyleAttribute(el);
      applyElementVisual(el, 'blur', 4);
      if (el.getAttribute('data-fbc-password') !== '1') el.setAttribute('data-fbc-password', '1');
    });
  }

  function clearControlBlur(el: HTMLElement): void {
    el.removeAttribute('data-fbc-auto-control');
    if (el.hasAttribute('data-fbc-element') || el.hasAttribute('data-fbc-password')) return;
    clearElementVisual(el);
  }

  function clearControlBlurs(): void {
    document.querySelectorAll<HTMLElement>('[data-fbc-auto-control]').forEach(clearControlBlur);
  }

  function autoControlBlur(
    el: Element,
    categories: Partial<Record<Category, boolean>>,
    categoryOf: Map<Category, BlurRecord>,
    fallbackStyle: BlurStyle,
    fallbackStrength: number,
  ): boolean {
    if (!(el instanceof HTMLElement) || !isDetectableControl(el)) return false;
    if (el.hasAttribute('data-fbc-element') || el.hasAttribute('data-fbc-password')) return false;
    const matches = detect(el.value, categories, detectOptions()).filter((match) => categories[match.category]);
    if (matches.length === 0) {
      if (el.hasAttribute('data-fbc-auto-control')) clearControlBlur(el);
      return false;
    }
    const first = matches[0];
    const bound = first ? categoryOf.get(first.category) : undefined;
    rememberStyleAttribute(el);
    applyElementVisual(el, bound?.style ?? fallbackStyle, clampStrength(bound?.strength ?? fallbackStrength));
    if (el.getAttribute('data-fbc-auto-control') !== '1') el.setAttribute('data-fbc-auto-control', '1');
    return true;
  }

  function applyControlBlurs(
    root: ParentNode,
    categories: Partial<Record<Category, boolean>>,
    categoryOf: Map<Category, BlurRecord>,
    fallbackStyle: BlurStyle,
    fallbackStrength: number,
  ): number {
    let count = 0;
    root.querySelectorAll(CONTROL_SELECTOR).forEach((el) => {
      if (autoControlBlur(el, categories, categoryOf, fallbackStyle, fallbackStrength)) count += 1;
    });
    return count;
  }

  function handleControlEvent(event: Event): void {
    if (!autoDetect || !settings) return;
    const target = event.target;
    if (!(target instanceof HTMLElement) || !isDetectableControl(target)) return;
    ensureStyles();
    autoControlBlur(target, effectiveCategories(), autoCategoryMap(), settings.style ?? 'blur', settings.strength ?? 5);
    notifyRenderedChange();
  }

  function attachControlListeners(): void {
    if (controlsAttached) return;
    document.addEventListener('input', handleControlEvent, true);
    document.addEventListener('change', handleControlEvent, true);
    controlsAttached = true;
  }

  function detachControlListeners(): void {
    if (!controlsAttached) return;
    document.removeEventListener('input', handleControlEvent, true);
    document.removeEventListener('change', handleControlEvent, true);
    controlsAttached = false;
  }

  function clearElementRecordBlurs(): void {
    document.querySelectorAll<HTMLElement>('[data-fbc-element]').forEach((el) => {
      clearElementVisual(el);
      el.removeAttribute('data-fbc-element');
    });
  }

  function clearAllDomEffects(): void {
    unwrapAllWithin(document);
    clearElementRecordBlurs();
    clearPasswordBlurs();
    clearControlBlurs();
    clearRegions();
    appliedSpans.clear();
    processedText = new WeakMap();
    processedSignature = '';
  }

  function textOccurrences(haystack: string, needle: string): Array<[number, number]> {
    const out: Array<[number, number]> = [];
    if (!needle) return out;
    let index = haystack.indexOf(needle);
    while (index !== -1) {
      out.push([index, index + needle.length]);
      index = haystack.indexOf(needle, index + needle.length);
    }
    return out;
  }

  function autoCategoryMap(): Map<Category, BlurRecord> {
    const map = new Map<Category, BlurRecord>();
    for (const record of records) {
      if (record.kind === 'auto' && record.category) map.set(record.category, record);
    }
    return map;
  }

  function textMatches(node: Text, textRecords: BlurRecord[]): NodeMatch[] {
    const out: NodeMatch[] = [];
    const claimed: Array<[number, number]> = [];
    const overlaps = (start: number, end: number): boolean =>
      claimed.some(([claimedStart, claimedEnd]) => start < claimedEnd && end > claimedStart);
    for (const record of textRecords) {
      const needle = record.fingerprint ?? '';
      if (!needle) continue;
      for (const [start, end] of textOccurrences(node.data, needle)) {
        if (overlaps(start, end)) continue;
        claimed.push([start, end]);
        out.push({
          category: record.category ?? 'apikey',
          start,
          end,
          text: needle,
          id: record.id,
          style: record.style,
          strength: clampStrength(record.strength),
          kind: 'text',
          needle,
        });
      }
    }
    return out;
  }

  function detectOptions(): DetectOptions {
    return { keywords: settings?.keywords ?? [] };
  }

  function autoMatches(
    node: Text,
    categories: Partial<Record<Category, boolean>>,
    categoryOf: Map<Category, BlurRecord>,
    fallbackStyle: BlurStyle,
    fallbackStrength: number,
  ): NodeMatch[] {
    const out: NodeMatch[] = [];
    for (const match of detect(node.data, categories, detectOptions())) {
      if (!categories[match.category]) continue;
      if (match.start < 0 || match.end <= match.start || match.end > node.data.length) continue;
      const bound = categoryOf.get(match.category);
      out.push({
        ...match,
        id: bound?.id ?? `auto:${match.category}`,
        style: bound?.style ?? fallbackStyle,
        strength: clampStrength(bound?.strength ?? fallbackStrength),
        kind: 'auto',
      });
    }
    return out;
  }

  function wrapNodeMatches(node: Text, matches: NodeMatch[]): { textCounts: Map<string, number>; autoCount: number } {
    const sorted = [...matches]
      .filter((m) => m.start >= 0 && m.end > m.start && m.end <= node.data.length)
      .sort((a, b) => a.start - b.start || a.end - b.end);
    const accepted: NodeMatch[] = [];
    const overlapsAccepted = (match: NodeMatch): boolean =>
      accepted.some((kept) => match.start < kept.end && match.end > kept.start);
    for (const kind of ['text', 'auto'] as const) {
      for (const match of sorted) {
        if (match.kind !== kind) continue;
        if (overlapsAccepted(match)) continue;
        accepted.push(match);
      }
    }
    accepted.sort((a, b) => b.start - a.start);
    const textCounts = new Map<string, number>();
    let autoCount = 0;
    for (const match of accepted) {
      const span = wrapRange(node, match.start, match.end, {
        kind: match.kind,
        id: match.id,
        style: match.style,
        strength: match.strength,
        category: match.category,
      });
      if (!span) continue;
      applySpanVisual(span, match.style, match.strength);
      appliedSpans.set(span, {
        kind: match.kind,
        id: match.id,
        category: match.category,
        needle: match.needle,
        text: span.textContent ?? '',
      });
      if (match.kind === 'auto') autoCount += 1;
      else textCounts.set(match.id, (textCounts.get(match.id) ?? 0) + 1);
    }
    return { textCounts, autoCount };
  }

  function applyTextRecord(record: BlurRecord, nodes: Text[]): number {
    const needle = record.fingerprint ?? '';
    if (!needle) return 0;
    let applied = 0;
    for (const node of nodes) {
      if (!node.isConnected) continue;
      const matches = textMatches(node, [record]);
      if (!matches.length) continue;
      applied += wrapNodeMatches(node, matches).textCounts.get(record.id) ?? 0;
    }
    return applied;
  }

  function applyElementRecord(record: BlurRecord): boolean {
    if (!record.selector || !record.fingerprint) return false;
    let el: Element | null;
    try {
      el = document.querySelector(record.selector);
    } catch {
      return false;
    }
    if (!el || !(el instanceof HTMLElement)) return false;
    if (fingerprintOf(el.textContent ?? '') !== record.fingerprint) return false;
    rememberStyleAttribute(el);
    applyElementVisual(el, record.style, record.strength);
    if (el.getAttribute('data-fbc-element') !== record.id) el.setAttribute('data-fbc-element', record.id);
    el.removeAttribute('data-fbc-auto-control');
    return true;
  }

  function reconcileElements(): void {
    const elementRecords = new Map<string, BlurRecord>();
    for (const record of records) {
      if (record.kind === 'element') elementRecords.set(record.id, record);
    }
    document.querySelectorAll<HTMLElement>('[data-fbc-element]').forEach((el) => {
      const id = el.getAttribute('data-fbc-element') ?? '';
      const record = elementRecords.get(id);
      let matches = false;
      if (record && record.selector && record.fingerprint) {
        try {
          matches =
            document.querySelector(record.selector) === el &&
            fingerprintOf(el.textContent ?? '') === record.fingerprint;
        } catch {
          matches = false;
        }
      }
      if (matches) return;
      clearElementVisual(el);
      el.removeAttribute('data-fbc-element');
    });
  }

  function effectiveCategories(): Partial<Record<Category, boolean>> {
    const base: Partial<Record<Category, boolean>> = settings ? { ...settings.categories } : {};
    for (const record of records) {
      if (record.kind === 'auto' && record.category) base[record.category] = true;
    }
    return base;
  }

  function spanAutoMatch(span: HTMLSpanElement, category: Category): boolean {
    const text = span.textContent ?? '';
    if (!text) return false;
    const only: Partial<Record<Category, boolean>> = {};
    only[category] = true;
    return detect(text, only, detectOptions()).some(
      (match) => match.category === category && match.start === 0 && match.end === text.length,
    );
  }

  function reconcileSpans(categories: Partial<Record<Category, boolean>>): {
    kept: Map<string, number>;
    keptAuto: number;
    forced: Set<Text>;
  } {
    const kept = new Map<string, number>();
    const stale: HTMLSpanElement[] = [];
    let keptAuto = 0;
    const textRecords = new Map<string, BlurRecord>();
    const autoRecords = new Map<Category, BlurRecord>();
    for (const record of records) {
      if (record.kind === 'text') textRecords.set(record.id, record);
      else if (record.kind === 'auto' && record.category) autoRecords.set(record.category, record);
    }
    const fallbackStyle = settings?.style ?? 'blur';
    const fallbackStrength = clampStrength(settings?.strength ?? 5);
    const seen = new Set<HTMLSpanElement>();
    document.querySelectorAll<HTMLSpanElement>('[data-fbc]').forEach((span) => {
      seen.add(span);
      const stored = appliedSpans.get(span);
      const kind = span.dataset.fbc ?? '';
      const id = span.dataset.fbcId ?? '';
      let keep = false;
      if (kind === 'text') {
        const record = textRecords.get(id);
        const needle = record?.fingerprint ?? '';
        if (record && needle.length > 0 && span.textContent === needle) {
          keep = true;
          kept.set(id, (kept.get(id) ?? 0) + 1);
          applySpanVisual(span, record.style, record.strength);
          appliedSpans.set(span, { kind: 'text', id, category: record.category, needle });
        }
      } else if (kind === 'auto') {
        const rawCategory = span.dataset.fbcCategory ?? stored?.category;
        const category = rawCategory ? (rawCategory as Category) : undefined;
        const enabled = category !== undefined && categories[category] === true;
        const text = span.textContent ?? '';
        const unchanged =
          stored?.text !== undefined
            ? stored.text === text
            : category !== undefined && spanAutoMatch(span, category);
        if (autoDetect && category !== undefined && enabled && unchanged) {
          keep = true;
          keptAuto += 1;
          const bound = autoRecords.get(category);
          const expectedId = bound?.id ?? `auto:${category}`;
          if (id !== expectedId) span.dataset.fbcId = expectedId;
          applySpanVisual(span, bound?.style ?? fallbackStyle, clampStrength(bound?.strength ?? fallbackStrength));
          appliedSpans.set(span, { kind: 'auto', id: expectedId, category, text });
        }
      }
      if (!keep) stale.push(span);
    });
    for (const span of [...appliedSpans.keys()]) {
      if (!seen.has(span) || !span.isConnected) appliedSpans.delete(span);
    }
    const parents = new Set<Node>();
    for (const span of stale) {
      appliedSpans.delete(span);
      const parent = span.parentNode;
      if (parent) parents.add(parent);
    }
    unwrapAll(stale);
    const forced = new Set<Text>();
    for (const parent of parents) {
      if (!parent.isConnected) continue;
      for (const node of collectTextNodes(parent)) forced.add(node);
    }
    return { kept, keptAuto, forced };
  }

  function candidateTextNodes(forced: Set<Text>): Text[] {
    const nodes: Text[] = [];
    const seen = new Set<Text>();
    for (const node of collectTextNodes(document)) {
      if (seen.has(node)) continue;
      if (!forced.has(node) && processedText.get(node) === node.data) continue;
      nodes.push(node);
      seen.add(node);
    }
    for (const node of forced) {
      if (seen.has(node) || !node.isConnected) continue;
      nodes.push(node);
      seen.add(node);
    }
    return nodes;
  }

  function scanSignature(categories: Partial<Record<Category, boolean>>): string {
    const enabled = CATEGORIES.filter((category) => categories[category] === true);
    const textRecords = records
      .filter((record) => record.kind === 'text')
      .map((record) => [record.id, record.fingerprint ?? '', record.style, record.strength]);
    const autoRecords = records
      .filter((record) => record.kind === 'auto')
      .map((record) => [record.id, record.category ?? '', record.style, record.strength]);
    return JSON.stringify([
      autoDetect,
      settings?.style ?? '',
      settings?.strength ?? 0,
      settings?.keywords ?? [],
      enabled,
      textRecords,
      autoRecords,
    ]);
  }

  async function applyAll(runAuto: boolean): Promise<ScanResult> {
    const version = lifecycleVersion;
    ensureStyles();
    const loadedSettings = await getSettings();
    if (version !== lifecycleVersion) return { applied: 0, skipped: 0 };
    settings = loadedSettings;
    const site = await readSiteState();
    if (version !== lifecycleVersion) return { applied: 0, skipped: 0 };
    if (!autoDetectTouched) autoDetect = site.autoDetect ?? settings.autoDetect;
    if (!isOpaqueOrigin()) records = site.blurs;
    const categories = effectiveCategories();
    applying = true;
    let applied = 0;
    let skipped = 0;
    try {
      applyPasswordBlurs();
      const signature = scanSignature(categories);
      if (signature !== processedSignature) {
        processedText = new WeakMap();
        processedSignature = signature;
      }
      const { kept, keptAuto, forced } = reconcileSpans(categories);
      const nodes = candidateTextNodes(forced);
      const textRecords = records.filter((record) => record.kind === 'text');
      const counts = new Map<string, number>(kept);
      const categoryOf = autoCategoryMap();
      const fallbackStyle = settings?.style ?? 'blur';
      const fallbackStrength = clampStrength(settings?.strength ?? 5);
      const shouldAuto = runAuto && autoDetect;
      let autoCount = keptAuto;
      if (shouldAuto) {
        autoCount += applyControlBlurs(document, categories, categoryOf, fallbackStyle, fallbackStrength);
      } else {
        clearControlBlurs();
      }
      for (const node of nodes) {
        const matches = textMatches(node, textRecords);
        if (shouldAuto) {
          matches.push(...autoMatches(node, categories, categoryOf, fallbackStyle, fallbackStrength));
        }
        if (matches.length) {
          const wrapped = wrapNodeMatches(node, matches);
          autoCount += wrapped.autoCount;
          for (const [id, count] of wrapped.textCounts) {
            counts.set(id, (counts.get(id) ?? 0) + count);
          }
        }
        processedText.set(node, node.data);
      }
      reconcileElements();
      for (const record of records) {
        if (record.kind === 'element') {
          if (applyElementRecord(record)) applied += 1;
          else skipped += 1;
        }
      }
      const rendered = new Set<string>();
      for (const record of records) {
        if (record.kind !== 'region') continue;
        if (renderRegion(record)) {
          applied += 1;
          rendered.add(record.id);
        } else {
          skipped += 1;
        }
      }
      pruneRegions(rendered);
      for (const record of textRecords) {
        if ((counts.get(record.id) ?? 0) > 0) applied += 1;
        else skipped += 1;
      }
      if (shouldAuto) applied += autoCount;
    } finally {
      applying = false;
      discardObserverRecords();
      notifyRenderedChange();
      scheduleDrain();
    }
    return { applied, skipped };
  }

  function scan(): Promise<ScanResult> {
    if (queuedScan) return queuedScan;
    const run = scanTail.then(async () => {
      queuedScan = null;
      const version = lifecycleVersion;
      const result = await applyAll(true);
      if (version === lifecycleVersion) scanned = true;
      return result;
    });
    queuedScan = run;
    scanTail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  function scheduleDrain(): void {
    if (drainScheduled) return;
    drainScheduled = true;
    setTimeout(() => {
      drainScheduled = false;
      flushPending();
    }, 0);
  }

  function queuePending(nodes: Node[]): void {
    for (const node of nodes) {
      if (pendingNodes.length >= MAX_PENDING_NODES) break;
      if (!node.isConnected) continue;
      pendingNodes.push(node);
    }
    if (pendingNodes.length > 0) scheduleDrain();
  }

  function flushPending(): void {
    const nodes = pendingNodes.filter((node) => node.isConnected);
    pendingNodes = [];
    if (nodes.length > 0) processWithBudget(nodes);
  }

  function processWithBudget(nodes: Node[]): void {
    const deadline = performance.now() + MUTATION_BUDGET_MS;
    let start = 0;
    while (start < nodes.length) {
      let end = start;
      while (end < nodes.length && (end === start || performance.now() < deadline)) {
        end += 1;
      }
      processAddedNodes(nodes.slice(start, end));
      start = end;
      if (start < nodes.length) {
        const rest = nodes.slice(start);
        setTimeout(() => processWithBudget(rest), 0);
        return;
      }
    }
  }

  function handleMutations(mutations: MutationRecord[]): void {
    const added: Node[] = [];
    for (const mutation of mutations) {
      mutation.addedNodes.forEach((node) => {
        if (node.nodeType === 1 || node.nodeType === 3) added.push(node);
      });
    }
    if (added.length === 0) return;
    if (applying) {
      queuePending(added);
      return;
    }
    processWithBudget(added);
  }

  function processAddedNodes(nodes: Node[]): void {
    if (nodes.length === 0) return;
    if (applying) {
      queuePending(nodes);
      return;
    }
    applying = true;
    try {
      ensureStyles();
      applyPasswordBlurs();
      if (autoDetect) {
        const categories = effectiveCategories();
        const categoryOf = autoCategoryMap();
        const fallbackStyle = settings?.style ?? 'blur';
        const fallbackStrength = clampStrength(settings?.strength ?? 5);
        for (const node of nodes) {
          if (!node.isConnected) continue;
          if (node instanceof Element) {
            if (isDetectableControl(node)) {
              autoControlBlur(node, categories, categoryOf, fallbackStyle, fallbackStrength);
            }
            node.querySelectorAll(CONTROL_SELECTOR).forEach((el) => {
              if (el.isConnected) autoControlBlur(el, categories, categoryOf, fallbackStyle, fallbackStrength);
            });
          }
          if (isInSkipZone(node)) continue;
          const targets = node.nodeType === 3 ? [node as Text] : collectTextNodes(node);
          for (const target of targets) {
            const matches = autoMatches(target, categories, categoryOf, fallbackStyle, fallbackStrength);
            if (matches.length > 0) wrapNodeMatches(target, matches);
          }
        }
      }
    } finally {
      applying = false;
      discardObserverRecords();
      notifyRenderedChange();
      scheduleDrain();
    }
  }

  function startObserver(): void {
    if (observer || typeof MutationObserver === 'undefined') return;
    observer = new MutationObserver(handleMutations);
    observer.observe(document.documentElement ?? document, { childList: true, subtree: true });
  }

  async function start(preloaded?: { settings?: Settings; site?: SiteState }): Promise<void> {
    const version = ++lifecycleVersion;
    const loadedSettings = preloaded?.settings ?? (await getSettings());
    const site = preloaded?.site ?? (await readSiteState());
    if (version !== lifecycleVersion) return;
    settings = loadedSettings;
    if (!isOpaqueOrigin()) records = site.blurs;
    autoDetect = site.autoDetect ?? settings.autoDetect;
    autoDetectTouched = true;
    ensureStyles();
    startObserver();
    attachControlListeners();
    if (!resizeAttached) {
      window.addEventListener('resize', handleResize, { passive: true });
      resizeAttached = true;
    }
    if (autoDetect) {
      await scan();
    } else {
      await applyAll(false);
    }
  }

  const handleResize = (): void => {
    clearRegions();
    for (const record of records) {
      if (record.kind === 'region') renderRegion(record);
    }
    discardObserverRecords();
    notifyRenderedChange();
  };

  function enable(): void {
    autoDetect = true;
    autoDetectTouched = true;
    scan().catch(() => {
      console.error('Free Blur Content: scan failed');
    });
  }

  function disable(): void {
    autoDetect = false;
    autoDetectTouched = true;
    const spans = Array.from(document.querySelectorAll<HTMLSpanElement>('[data-fbc="auto"]'));
    for (const span of spans) appliedSpans.delete(span);
    unwrapAll(spans);
    clearControlBlurs();
    discardObserverRecords();
    notifyRenderedChange();
  }

  function suspend(): void {
    lifecycleVersion += 1;
    observer?.disconnect();
    observer = null;
    pendingNodes = [];
    detachControlListeners();
    if (resizeAttached) {
      window.removeEventListener('resize', handleResize);
      resizeAttached = false;
    }
    cancelPick();
    autoDetect = false;
    autoDetectTouched = true;
    scanned = false;
    clearAllDomEffects();
    discardObserverRecords();
    notifyRenderedChange();
  }

  async function add(blur: NewBlur): Promise<BlurRecord> {
    const version = lifecycleVersion;
    const record: BlurRecord = {
      ...blur,
      strength: clampStrength(blur.strength),
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    };
    const next = [...records, record];
    await persistRecords(next);
    records = next;
    if (version !== lifecycleVersion) {
      notifyRenderedChange();
      return record;
    }
    ensureStyles();
    if (record.kind === 'element') applyElementRecord(record);
    else if (record.kind === 'text') applyTextRecord(record, collectTextNodes(document));
    else if (record.kind === 'region') renderRegion(record);
    else if (record.kind === 'auto' && autoDetect) await scan();
    discardObserverRecords();
    notifyRenderedChange();
    return record;
  }

  async function remove(id: string): Promise<void> {
    const version = lifecycleVersion;
    const next = records.filter((record) => record.id !== id);
    await persistRecords(next);
    records = next;
    if (version !== lifecycleVersion) {
      notifyRenderedChange();
      return;
    }
    const spans = Array.from(document.querySelectorAll<HTMLSpanElement>(`[data-fbc-id="${CSS.escape(id)}"]`)).filter(
      (el) => el.hasAttribute('data-fbc'),
    );
    for (const span of spans) appliedSpans.delete(span);
    unwrapAll(spans);
    document.querySelectorAll<HTMLElement>(`[data-fbc-element="${CSS.escape(id)}"]`).forEach((el) => {
      clearElementVisual(el);
      el.removeAttribute('data-fbc-element');
    });
    document.querySelectorAll(`[data-fbc-id="${CSS.escape(id)}"]`).forEach((el) => {
      if (el.classList.contains('fbc-region')) el.remove();
    });
    discardObserverRecords();
    notifyRenderedChange();
  }

  async function clear(): Promise<void> {
    if (isTopFrame()) await persistRecords([]);
    records = [];
    autoDetect = false;
    autoDetectTouched = true;
    clearAllDomEffects();
    discardObserverRecords();
    notifyRenderedChange();
  }

  function list(): BlurRecord[] {
    return [...records];
  }

  function cancelPick(): void {
    if (!pickCleanup) return;
    const cleanup = pickCleanup;
    pickCleanup = null;
    cleanup();
  }

  function pick(mode: 'element' | 'region'): void {
    cancelPick();
    pickCleanup = startPick(mode, (result) => {
      pickCleanup = null;
      if (!result) return;
      const style = settings?.style ?? 'blur';
      const strength = settings?.strength ?? 5;
      const base = { style, strength };
      if (result.kind === 'element') {
        add({ ...base, kind: 'element', selector: result.selector, fingerprint: result.fingerprint }).catch(
          reportFailure,
        );
      } else {
        add({ ...base, kind: 'region', rect: result.rect }).catch(reportFailure);
      }
    });
  }

  function isScanned(): boolean {
    return scanned;
  }

  return { start, scan, enable, disable, add, remove, clear, suspend, list, pick, cancelPick, isScanned };
}
