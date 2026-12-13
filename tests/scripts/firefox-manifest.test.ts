// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { toFirefoxManifest, toFirefoxManifestText } from '../../scripts/lib/firefox.mjs';

const chromeManifest = {
  manifest_version: 3,
  name: 'Free Blur Content',
  version: '1.2.3',
  minimum_chrome_version: '110',
  background: { service_worker: 'background.js' },
  permissions: ['storage', 'activeTab', 'scripting', 'contextMenus', 'commands'],
  optional_host_permissions: ['http://*/*', 'https://*/*'],
};

describe('toFirefoxManifest', () => {
  it('replaces the service worker with event page scripts and drops minimum_chrome_version', () => {
    const firefox = toFirefoxManifest(chromeManifest);
    expect(firefox).not.toHaveProperty('minimum_chrome_version');
    expect(firefox.background).toEqual({ scripts: ['background.js'] });
    expect(JSON.stringify(firefox)).not.toContain('service_worker');
  });

  it('adds the gecko id, minimum version, and no-data-collection declaration', () => {
    expect(toFirefoxManifest(chromeManifest).browser_specific_settings).toEqual({
      gecko: {
        id: '{6e5e4e5e-f894-4011-a590-2e411650ac34}',
        strict_min_version: '140.0',
        data_collection_permissions: { required: ['none'] },
      },
    });
  });

  it('drops the commands permission, which Firefox does not support', () => {
    const firefox = toFirefoxManifest(chromeManifest);
    expect(firefox.permissions).toEqual(['storage', 'activeTab', 'scripting', 'contextMenus']);
  });

  it('keeps the version and all other fields unchanged', () => {
    const firefox = toFirefoxManifest(chromeManifest);
    expect(firefox.version).toBe('1.2.3');
    expect(firefox.permissions).not.toContain('commands');
    expect(firefox.optional_host_permissions).toEqual(chromeManifest.optional_host_permissions);
  });

  it('does not mutate the input manifest', () => {
    const before = JSON.stringify(chromeManifest);
    toFirefoxManifest(chromeManifest);
    expect(JSON.stringify(chromeManifest)).toBe(before);
  });

  it('rejects a manifest without a service worker', () => {
    expect(() => toFirefoxManifest({ manifest_version: 3, version: '1.2.3' })).toThrow(/service_worker/);
  });

  it('serializes to parseable JSON with a trailing newline', () => {
    const text = toFirefoxManifestText(JSON.stringify(chromeManifest, null, 2));
    expect(text.endsWith('\n')).toBe(true);
    expect(JSON.parse(text)).toEqual(toFirefoxManifest(chromeManifest));
  });
});
