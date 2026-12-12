// SPDX-License-Identifier: AGPL-3.0-or-later
export function base64UrlDecode(segment: string): Uint8Array | null {
  const clean = segment.replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) return null;
  const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const bytes: number[] = [];
  for (let i = 0; i < padded.length; i += 4) {
    const n0 = alphabet.indexOf(padded.charAt(i));
    const n1 = alphabet.indexOf(padded.charAt(i + 1));
    const n2 = padded.charAt(i + 2) === '=' ? 0 : alphabet.indexOf(padded.charAt(i + 2));
    const n3 = padded.charAt(i + 3) === '=' ? 0 : alphabet.indexOf(padded.charAt(i + 3));
    if (n0 < 0 || n1 < 0 || n2 < 0 || n3 < 0) return null;
    const triple = (n0 << 18) | (n1 << 12) | (n2 << 6) | n3;
    bytes.push((triple >> 16) & 0xff);
    if (padded.charAt(i + 2) !== '=') bytes.push((triple >> 8) & 0xff);
    if (padded.charAt(i + 3) !== '=') bytes.push(triple & 0xff);
  }
  return Uint8Array.from(bytes);
}

export function base64UrlDecodeToString(segment: string): string | null {
  const bytes = base64UrlDecode(segment);
  if (bytes === null) return null;
  return new TextDecoder().decode(bytes);
}
