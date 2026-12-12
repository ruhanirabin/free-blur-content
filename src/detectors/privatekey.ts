// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Detector, Match } from '../shared/types';

const PEM_RE = /-----BEGIN (RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----[A-Za-z0-9+/=\r\n ]+?-----END \1PRIVATE KEY-----/g;

export const privatekeyDetector: Detector = {
  id: 'privatekey',
  categories: ['privatekey'],
  detect(input: string): Match[] {
    const matches: Match[] = [];
    for (const m of input.matchAll(PEM_RE)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      matches.push({ category: 'privatekey', start, end, text: input.slice(start, end) });
    }
    return matches;
  },
};
