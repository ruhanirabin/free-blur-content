// SPDX-License-Identifier: AGPL-3.0-or-later
export const FIREFOX_GECKO_ID = '{6e5e4e5e-f894-4011-a590-2e411650ac34}';
export const FIREFOX_STRICT_MIN_VERSION = '140.0';

export function toFirefoxManifest(manifest) {
  const serviceWorker = manifest.background?.service_worker;
  if (typeof serviceWorker !== 'string') {
    throw new Error('manifest.json background.service_worker is required to derive the Firefox manifest.');
  }
  const next = structuredClone(manifest);
  delete next.minimum_chrome_version;
  if (Array.isArray(next.permissions)) {
    next.permissions = next.permissions.filter((permission) => permission !== 'commands');
  }
  next.background = { scripts: [serviceWorker] };
  next.browser_specific_settings = {
    gecko: {
      id: FIREFOX_GECKO_ID,
      strict_min_version: FIREFOX_STRICT_MIN_VERSION,
      data_collection_permissions: { required: ['none'] },
    },
  };
  return next;
}

export function toFirefoxManifestText(manifestText) {
  return `${JSON.stringify(toFirefoxManifest(JSON.parse(manifestText)), null, 2)}\n`;
}
