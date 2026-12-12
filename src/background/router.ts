// SPDX-License-Identifier: AGPL-3.0-or-later
import type { ApiResult } from '../shared/types';
import type { Message, MessageType, ResponseMap } from '../shared/messages';
import { getSettings, setSettings } from '../storage/settings';
import { getSiteState } from '../storage/site';
import {
  listProfiles,
  saveProfile,
  renameProfile,
  deleteProfile,
  importProfile,
  exportProfile,
  getProfile,
} from '../storage/profiles';
import {
  getActiveTabContext,
  ensureContent,
  sendToTab,
  broadcastToTab,
  unwrapTabResponse,
  asScanResult,
  UNREACHABLE_PAGE_ERROR,
} from './tabMessaging';
import { applyProfileToTab, cycleProfileToTab } from './applyProfile';
import { setLiveBadge, clearLiveBadge } from './badge';
import { reportFrameCount } from './frameCounts';

export type AnyMessageResponse = ResponseMap[MessageType];

export async function handleMessage(
  rawMessage: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<ApiResult<AnyMessageResponse>> {
  try {
    if (typeof rawMessage !== 'object' || rawMessage === null || typeof (rawMessage as { type?: unknown }).type !== 'string') {
      throw new Error('Message must be an object with a string type.');
    }
    const data = await dispatch(rawMessage as Message, sender);
    return { ok: true, data };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

async function targetTabId(): Promise<number> {
  const { tabId } = await getActiveTabContext();
  return tabId;
}

async function broadcastResult(tabId: number, message: Message): Promise<unknown> {
  const raw = await broadcastToTab(tabId, message);
  if (raw === undefined) throw new Error(UNREACHABLE_PAGE_ERROR);
  return unwrapTabResponse(raw) ?? {};
}

async function dispatch(message: Message, sender: chrome.runtime.MessageSender): Promise<AnyMessageResponse> {
  switch (message.type) {
    case 'settings:get':
      return getSettings();
    case 'settings:set':
      return setSettings(message.patch);
    case 'profile:save': {
      const { origin } = await getActiveTabContext();
      const state = await getSiteState(origin);
      return saveProfile(message.name, origin, state.blurs);
    }
    case 'profile:apply': {
      const { tabId, origin } = await getActiveTabContext();
      const profile = await getProfile(message.profileId);
      return applyProfileToTab(tabId, origin, profile);
    }
    case 'profile:list':
      return listProfiles();
    case 'profile:rename':
      return renameProfile(message.profileId, message.name);
    case 'profile:delete':
      await deleteProfile(message.profileId);
      return {};
    case 'profile:import':
      return importProfile(message.json);
    case 'profile:export':
      return exportProfile(message.profileId);
    case 'profile:cycle': {
      const { tabId, origin } = await getActiveTabContext();
      const outcome = await cycleProfileToTab(tabId, origin);
      if (!outcome) return null;
      return {
        profileId: outcome.profile.id,
        name: outcome.profile.name,
        applied: outcome.result.applied,
        skipped: outcome.result.skipped,
      };
    }
    case 'blur:add': {
      const tabId = await targetTabId();
      await ensureContent(tabId);
      const raw = await sendToTab(tabId, message, 0);
      return unwrapTabResponse(raw) as ResponseMap['blur:add'];
    }
    case 'blur:pick': {
      const tabId = await targetTabId();
      await ensureContent(tabId);
      const raw = await sendToTab(tabId, message, 0);
      return (unwrapTabResponse(raw) ?? {}) as ResponseMap['blur:pick'];
    }
    case 'blur:remove': {
      const tabId = await targetTabId();
      await ensureContent(tabId);
      return (await broadcastResult(tabId, message)) as ResponseMap['blur:remove'];
    }
    case 'blur:clear': {
      const tabId = await targetTabId();
      await ensureContent(tabId);
      return (await broadcastResult(tabId, message)) as ResponseMap['blur:clear'];
    }
    case 'scan:run': {
      const tabId = await targetTabId();
      return asScanResult(await ensureContent(tabId));
    }
    case 'share:started': {
      if (sender.tab?.id !== undefined) await setLiveBadge(sender.tab.id);
      return {};
    }
    case 'share:ended': {
      if (sender.tab?.id !== undefined) await clearLiveBadge(sender.tab.id);
      return {};
    }
    case 'toolbar:show': {
      const tabId = await targetTabId();
      await ensureContent(tabId);
      const raw = await sendToTab(tabId, message, 0);
      return (unwrapTabResponse(raw) ?? {}) as ResponseMap['toolbar:show'];
    }
    case 'blur:stats': {
      if (sender.tab?.id !== undefined) {
        await reportFrameCount(sender.tab.id, sender.frameId ?? 0, message.count);
      }
      return {};
    }
    default: {
      const exhaustive: never = message;
      throw new Error(`Unknown message type: ${String((exhaustive as { type?: unknown }).type)}`);
    }
  }
}
