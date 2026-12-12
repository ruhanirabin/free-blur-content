// SPDX-License-Identifier: AGPL-3.0-or-later
export interface ZipEntry {
  name: string;
  data: Buffer;
}

export declare function collectZipEntries(directory: string): ZipEntry[];
export declare function createZip(entries: ZipEntry[]): Buffer;
