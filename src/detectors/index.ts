// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Category, Detector, Match } from '../shared/types';
import { emailDetector } from './email';
import { cardDetector } from './card';
import { ibanDetector } from './iban';
import { ssnDetector } from './ssn';
import { licenseDetector } from './license';
import { phoneDetector } from './phone';
import { apikeyDetector } from './apikey';
import { jwtDetector } from './jwt';
import { privatekeyDetector } from './privatekey';
import { dbconnDetector } from './dbconn';
import { cryptoDetector } from './crypto';
import { moneyDetector } from './money';
import { dobDetector } from './dob';
import { addressDetector } from './address';
import { domainDetector } from './domain';
import { ipDetector } from './ip';
import { createKeywordDetector } from './keyword';

export interface DetectOptions {
  keywords?: string[];
}

export const detectors: readonly Detector[] = [
  privatekeyDetector,
  dbconnDetector,
  jwtDetector,
  apikeyDetector,
  ibanDetector,
  cardDetector,
  ssnDetector,
  licenseDetector,
  emailDetector,
  phoneDetector,
  cryptoDetector,
  moneyDetector,
  dobDetector,
  addressDetector,
  domainDetector,
  ipDetector,
];

export function detectAll(
  input: string,
  enabled: Partial<Record<Category, boolean>>,
  options?: DetectOptions,
): Match[] {
  const active = enabled.keyword
    ? [...detectors, createKeywordDetector(options?.keywords ?? [])].filter((d) => d !== null)
    : detectors;
  const collected: { match: Match; detectorIndex: number }[] = [];
  active.forEach((detector, detectorIndex) => {
    if (!detector.categories.some((category) => enabled[category])) return;
    for (const match of detector.detect(input)) {
      if (!enabled[match.category]) continue;
      collected.push({ match, detectorIndex });
    }
  });
  collected.sort((a, b) => {
    const lengthDiff = (b.match.end - b.match.start) - (a.match.end - a.match.start);
    if (lengthDiff !== 0) return lengthDiff;
    if (a.detectorIndex !== b.detectorIndex) return a.detectorIndex - b.detectorIndex;
    return a.match.start - b.match.start;
  });
  const kept: Match[] = [];
  let maxEnd = 0;
  for (const { match } of collected) {
    if (match.end > maxEnd) maxEnd = match.end;
  }
  const covered = maxEnd > 0 ? new Uint8Array(maxEnd) : null;
  for (const { match } of collected) {
    if (!covered || match.start >= match.end) continue;
    let overlaps = false;
    for (let i = match.start; i < match.end; i += 1) {
      if (covered[i]) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;
    covered.fill(1, match.start, match.end);
    kept.push(match);
  }
  kept.sort((a, b) => a.start - b.start || a.end - b.end);
  return kept;
}
