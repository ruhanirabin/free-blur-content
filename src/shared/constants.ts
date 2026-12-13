// SPDX-License-Identifier: AGPL-3.0-or-later
import type { CategoryToggles, Settings } from './types';

export const DONATION_URL = 'https://buy.stripe.com/6oU3cv1TFeg82FE6sH4Rq01';
export const SHARE_STARTED_EVENT = 'fbc:share-started';
export const SHARE_ENDED_EVENT = 'fbc:share-ended';
export const SHARE_HOOK_EVENTS = { started: SHARE_STARTED_EVENT, ended: SHARE_ENDED_EVENT } as const;
export const STORAGE_KEYS = { settings: 'settings', profiles: 'profiles' } as const;
export const siteKey = (origin: string): string => `site:${origin}`;
export const SCHEMA_VERSION = 1 as const;

const DEFAULT_CATEGORIES: CategoryToggles = {
  email: true,
  card: true,
  iban: true,
  ssn: true,
  license: true,
  phone: true,
  apikey: true,
  jwt: true,
  privatekey: true,
  dbconn: true,
  crypto: true,
  password: true,
  money: false,
  dob: false,
  address: false,
  domain: false,
  keyword: false,
  ip: false,
};

export const DEFAULT_SETTINGS: Settings = {
  schemaVersion: SCHEMA_VERSION,
  autoDetect: false,
  style: 'blur',
  strength: 5,
  categories: DEFAULT_CATEGORIES,
  holdOnShare: true,
  shareDetection: true,
  showToolbar: false,
  excludedHosts: [],
  keywords: [],
};
