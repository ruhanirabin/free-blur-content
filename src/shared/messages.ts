// SPDX-License-Identifier: AGPL-3.0-or-later
import type { ApiResult, BlurRecord, NewBlur, Profile, ScanResult, Settings } from './types';

export type Message =
  | { type: 'blur:add'; blur: NewBlur }
  | { type: 'blur:pick'; mode: 'element' | 'region' }
  | { type: 'blur:remove'; id: string }
  | { type: 'blur:clear' }
  | { type: 'scan:run' }
  | { type: 'settings:get' }
  | { type: 'settings:set'; patch: Partial<Settings> }
  | { type: 'share:started'; origin: string }
  | { type: 'share:ended'; origin: string }
  | { type: 'profile:save'; name: string }
  | { type: 'profile:apply'; profileId: string }
  | { type: 'profile:list' }
  | { type: 'profile:rename'; profileId: string; name: string }
  | { type: 'profile:delete'; profileId: string }
  | { type: 'profile:import'; json: string }
  | { type: 'profile:export'; profileId: string }
  | { type: 'profile:cycle' }
  | { type: 'toolbar:show' }
  | { type: 'blur:stats'; count: number };

export type MessageType = Message['type'];


export interface ResponseMap {
  'blur:add': BlurRecord;
  'blur:pick': Record<string, never>;
  'blur:remove': Record<string, never>;
  'blur:clear': Record<string, never>;
  'scan:run': ScanResult;
  'settings:get': Settings;
  'settings:set': Settings;
  'share:started': Record<string, never>;
  'share:ended': Record<string, never>;
  'profile:save': Profile;
  'profile:apply': ScanResult;
  'profile:list': Profile[];
  'profile:rename': Profile;
  'profile:delete': Record<string, never>;
  'profile:import': Profile;
  'profile:export': string;
  'profile:cycle': { profileId: string; name: string; applied: number; skipped: number } | null;
  'toolbar:show': Record<string, never>;
  'blur:stats': Record<string, never>;
}

const RESPONSE_TIMEOUT_MS = 15000;
const NO_RESPONSE_ERROR = 'No response from the extension. Reload the page.';
const TIMEOUT_ERROR = 'The extension did not respond in time. Reload the page and try again.';

export function sendMessage<K extends MessageType & keyof ResponseMap>(msg: Extract<Message, { type: K }>): Promise<ApiResult<ResponseMap[K]>>;
export function sendMessage<T>(msg: Message): Promise<ApiResult<T>>;
export function sendMessage<T>(msg: Message): Promise<ApiResult<T>> {
  return new Promise<ApiResult<T>>((resolve) => {
    let settled = false;
    const finish = (result: ApiResult<T>): void => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    const timer = setTimeout(() => finish({ ok: false, error: TIMEOUT_ERROR }), RESPONSE_TIMEOUT_MS);
    let request: Promise<ApiResult<T> | undefined | null>;
    try {
      request = Promise.resolve(chrome.runtime.sendMessage(msg));
    } catch (error) {
      clearTimeout(timer);
      finish({ ok: false, error: error instanceof Error ? error.message : String(error) });
      return;
    }
    request.then(
      (response: ApiResult<T> | undefined | null) => {
        clearTimeout(timer);
        if (response === undefined || response === null) {
          finish({ ok: false, error: NO_RESPONSE_ERROR });
          return;
        }
        finish(response);
      },
      (error: unknown) => {
        clearTimeout(timer);
        finish({ ok: false, error: error instanceof Error ? error.message : String(error) });
      },
    );
  });
}
