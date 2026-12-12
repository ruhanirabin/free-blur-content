// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Category, Detector, Match } from '../shared/types';
import { emailDetector } from './email';
import { cardDetector } from './card';
import { ibanDetector } from './iban';
import { ssnDetector } from './ssn';
import { phoneDetector } from './phone';
import { apikeyDetector } from './apikey';
import { jwtDetector } from './jwt';
import { privatekeyDetector } from './privatekey';
import { dbconnDetector } from './dbconn';
import { cryptoDetector } from './crypto';
import { moneyDetector } from './money';
import { dobDetector } from './dob';
import { addressDetector } from './address';

export const detectors: readonly Detector[] = [
  privatekeyDetector,
  dbconnDetector,
  jwtDetector,
  apikeyDetector,
  ibanDetector,
  cardDetector,
  ssnDetector,
  emailDetector,
  phoneDetector,
  cryptoDetector,
  moneyDetector,
  dobDetector,
  addressDetector,
];

export function detectAll(input: string, enabled: Partial<Record<Category, boolean>>): Match[] {
  const collected: { match: Match; detectorIndex: number }[] = [];
  detectors.forEach((detector, detectorIndex) => {
    if (!detector.categories.some((category) => enabled[category])) return;
    for (const match of detector.detect(input)) {
      if (!enabled[match.category]) continue;
      collected.push({ match, detectorIndex });
    }
  });
  collected.sort((a, b) => {
    const lengthDiff = (b.match.end - b.match.start) - (a.match.end - a.match.start);
    if (lengthDiff !== 0) return lengthDiff;
    if (a.detectorIndex !== b.detectorIndex) return a.detectorIndex - b.detectorIndex;
    return a.match.start - b.match.start;
  });
  const kept: Match[] = [];
  for (const { match } of collected) {
    const overlaps = kept.some((k) => match.start < k.end && k.start < match.end);
    if (!overlaps) kept.push(match);
  }
  kept.sort((a, b) => a.start - b.start || a.end - b.end);
  return kept;
}
