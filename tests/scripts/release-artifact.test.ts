// SPDX-License-Identifier: AGPL-3.0-or-later
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { collectZipEntries, createZip } from '../../scripts/lib/zip.mjs';

const temporaryDirectories: string[] = [];

function temporaryDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), 'free-blur-release-'));
  temporaryDirectories.push(directory);
  return directory;
}

function unzipEntries(archive: Buffer): Map<string, Buffer> {
  const eocd = archive.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error('ZIP end-of-central-directory record is missing');
  const count = archive.readUInt16LE(eocd + 10);
  let offset = archive.readUInt32LE(eocd + 16);
  const entries = new Map<string, Buffer>();
  for (let index = 0; index < count; index += 1) {
    if (archive.readUInt32LE(offset) !== 0x02014b50) throw new Error('ZIP central directory entry is invalid');
    const nameLength = archive.readUInt16LE(offset + 28);
    const extraLength = archive.readUInt16LE(offset + 30);
    const commentLength = archive.readUInt16LE(offset + 32);
    const name = archive.subarray(offset + 46, offset + 46 + nameLength).toString('utf8');
    const localOffset = archive.readUInt32LE(offset + 42);
    const localNameLength = archive.readUInt16LE(localOffset + 26);
    const localExtraLength = archive.readUInt16LE(localOffset + 28);
    const compressedSize = archive.readUInt32LE(localOffset + 18);
    const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
    entries.set(name, inflateRawSync(archive.subarray(dataOffset, dataOffset + compressedSize)));
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe('release ZIP', () => {
  it('contains only files rooted in dist with manifest at the archive root', () => {
    const repository = temporaryDirectory();
    const dist = join(repository, 'dist');
    mkdirSync(join(dist, 'icons'), { recursive: true });
    mkdirSync(join(repository, '.git'));
    mkdirSync(join(repository, '.kilo'));
    writeFileSync(join(repository, '.git', 'config'), 'git config');
    writeFileSync(join(repository, '.kilo', 'state.json'), '{}');
    writeFileSync(join(repository, 'README.md'), 'source readme');
    writeFileSync(join(dist, 'manifest.json'), '{"manifest_version":3}');
    writeFileSync(join(dist, 'background.js'), 'service worker');
    writeFileSync(join(dist, 'icons', 'icon-16.png'), Buffer.from([1, 2, 3]));

    const entries = collectZipEntries(dist);
    const extracted = unzipEntries(createZip(entries));

    expect([...extracted.keys()]).toEqual(['background.js', 'icons/icon-16.png', 'manifest.json']);
    expect(extracted.get('manifest.json')?.toString()).toBe(readFileSync(join(dist, 'manifest.json'), 'utf8'));
    expect([...extracted.keys()].some((name) => name.startsWith('dist/'))).toBe(false);
    expect([...extracted.keys()].some((name) => name.includes('.git') || name.includes('.kilo'))).toBe(false);
  });

  it('rejects archive paths that can escape the extension root', () => {
    expect(() => createZip([{ name: '../manifest.json', data: Buffer.from('{}') }])).toThrow(/unsafe ZIP path/);
    expect(() => createZip([{ name: '/manifest.json', data: Buffer.from('{}') }])).toThrow(/unsafe ZIP path/);
  });
});
