// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { cryptoDetector } from '../../src/detectors/crypto';

describe('cryptoDetector', () => {
  it('matches a legacy P2PKH bitcoin address', () => {
    expect(cryptoDetector.detect('send to 1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa')).toHaveLength(1);
  });
  it('matches a P2SH bitcoin address', () => {
    expect(cryptoDetector.detect('addr 3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy')).toHaveLength(1);
  });
  it('rejects a bitcoin address with a bad checksum', () => {
    expect(cryptoDetector.detect('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNb')).toHaveLength(0);
  });
  it('matches a bech32 address', () => {
    expect(cryptoDetector.detect('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4')).toHaveLength(1);
  });
  it('rejects a bech32 address with a bad checksum', () => {
    expect(cryptoDetector.detect('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t5')).toHaveLength(0);
  });
  it('matches an ethereum address', () => {
    expect(cryptoDetector.detect('0xde0b295669a9fd93d5f28d9ec85e40f4cb697bae')).toHaveLength(1);
  });
  it('rejects a short hex string', () => {
    expect(cryptoDetector.detect('0xde0b295669a9fd93')).toHaveLength(0);
  });
  it('rejects a UUID', () => {
    expect(cryptoDetector.detect('id 123e4567-e89b-12d3-a456-426614174000')).toHaveLength(0);
  });
});
