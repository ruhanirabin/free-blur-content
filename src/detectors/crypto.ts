// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Detector, Match } from '../shared/types';
import { sha256 } from './util/sha256';

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BECH32_ALPHABET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const ETH_RE = /(?<![0-9A-Za-z])0x[0-9a-fA-F]{40}(?![0-9A-Za-z])/g;
const LEGACY_RE = /(?<![1-9A-HJ-NP-Za-km-z])[13][1-9A-HJ-NP-Za-km-z]{25,34}(?![1-9A-HJ-NP-Za-km-z])/g;
const BECH32_RE = /(?<![a-z0-9])bc1[ac-hj-np-z02-9]{11,71}(?![a-z0-9])/g;

function base58Decode(text: string): Uint8Array | null {
  const bytes: number[] = [0];
  for (const ch of text) {
    const value = BASE58_ALPHABET.indexOf(ch);
    if (value < 0) return null;
    let carry = value;
    for (let i = bytes.length - 1; i >= 0; i -= 1) {
      const x = (bytes[i] as number) * 58 + carry;
      bytes[i] = x & 0xff;
      carry = x >> 8;
    }
    while (carry > 0) {
      bytes.unshift(carry & 0xff);
      carry = carry >> 8;
    }
  }
  for (const ch of text) {
    if (ch === '1') bytes.unshift(0);
    else break;
  }
  return Uint8Array.from(bytes);
}

function base58CheckValid(text: string): boolean {
  const decoded = base58Decode(text);
  if (decoded === null || decoded.length < 5) return false;
  const payload = decoded.slice(0, decoded.length - 4);
  const checksum = decoded.slice(decoded.length - 4);
  const hash = sha256(sha256(payload));
  for (let i = 0; i < 4; i += 1) {
    if (hash[i] !== checksum[i]) return false;
  }
  return payload.length === 21;
}

function bech32Polymod(values: number[]): number {
  const gen = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const top = (chk >> 25) & 0xffffffff;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i += 1) {
      if (((top >> i) & 1) !== 0) chk ^= gen[i] as number;
    }
  }
  return chk >>> 0;
}

function bech32HrpExpand(hrp: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < hrp.length; i += 1) out.push(hrp.charCodeAt(i) >> 5);
  out.push(0);
  for (let i = 0; i < hrp.length; i += 1) out.push(hrp.charCodeAt(i) & 31);
  return out;
}

function bech32Valid(text: string): boolean {
  const lower = text.toLowerCase();
  if (text !== lower && text !== text.toUpperCase()) return false;
  if (lower.length < 14 || lower.length > 90) return false;
  const sep = lower.lastIndexOf('1');
  if (sep < 1 || sep + 7 > lower.length) return false;
  const hrp = lower.slice(0, sep);
  const dataPart = lower.slice(sep + 1);
  const values: number[] = [];
  for (const ch of dataPart) {
    const v = BECH32_ALPHABET.indexOf(ch);
    if (v < 0) return false;
    values.push(v);
  }
  return bech32Polymod(bech32HrpExpand(hrp).concat(values)) === 1;
}

export const cryptoDetector: Detector = {
  id: 'crypto',
  categories: ['crypto'],
  detect(input: string): Match[] {
    const matches: Match[] = [];
    const push = (start: number, end: number) => {
      matches.push({ category: 'crypto', start, end, text: input.slice(start, end) });
    };
    for (const m of input.matchAll(ETH_RE)) {
      push(m.index ?? 0, (m.index ?? 0) + m[0].length);
    }
    for (const m of input.matchAll(LEGACY_RE)) {
      if (base58CheckValid(m[0])) push(m.index ?? 0, (m.index ?? 0) + m[0].length);
    }
    for (const m of input.matchAll(BECH32_RE)) {
      if (bech32Valid(m[0])) push(m.index ?? 0, (m.index ?? 0) + m[0].length);
    }
    return matches;
  },
};
