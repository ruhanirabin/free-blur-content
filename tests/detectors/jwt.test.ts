// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { jwtDetector } from '../../src/detectors/jwt';

const VALID = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQss5c';

describe('jwtDetector', () => {
  it('matches a well-formed JWT', () => {
    const m = jwtDetector.detect(`token: ${VALID}`);
    expect(m).toHaveLength(1);
    expect(m[0]?.text).toBe(VALID);
  });
  it('rejects a token whose header is not JSON with alg', () => {
    const notJson = `${Buffer.from('hello').toString('base64url')}.${'a'.repeat(10)}.${'b'.repeat(10)}`;
    expect(jwtDetector.detect(notJson)).toHaveLength(0);
  });
  it('rejects a token whose header lacks alg', () => {
    const noAlg = `${Buffer.from('{"typ":"JWT"}').toString('base64url')}.${'a'.repeat(10)}.${'b'.repeat(10)}`;
    expect(jwtDetector.detect(noAlg)).toHaveLength(0);
  });
  it('rejects segments that do not start with eyJ', () => {
    expect(jwtDetector.detect(`abc${VALID.slice(3)}`)).toHaveLength(0);
  });
});
