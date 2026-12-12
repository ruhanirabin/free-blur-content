// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { privatekeyDetector } from '../../src/detectors/privatekey';

describe('privatekeyDetector', () => {
  it('matches an RSA private key block', () => {
    const pem = '-----BEGIN RSA PRIVATE KEY-----\nMIIBOgIBAAJBAK\nmoredata==\n-----END RSA PRIVATE KEY-----';
    const m = privatekeyDetector.detect(`before\n${pem}\nafter`);
    expect(m).toHaveLength(1);
    expect(m[0]?.text).toBe(pem);
  });
  it('matches a generic OPENSSH block', () => {
    const pem = '-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXk=\n-----END OPENSSH PRIVATE KEY-----';
    expect(privatekeyDetector.detect(pem)).toHaveLength(1);
  });
  it('matches an ENCRYPTED block', () => {
    const pem = '-----BEGIN ENCRYPTED PRIVATE KEY-----\nabc123+/=\n-----END ENCRYPTED PRIVATE KEY-----';
    expect(privatekeyDetector.detect(pem)).toHaveLength(1);
  });
  it('rejects mismatched begin and end labels', () => {
    const pem = '-----BEGIN RSA PRIVATE KEY-----\nabc=\n-----END EC PRIVATE KEY-----';
    expect(privatekeyDetector.detect(pem)).toHaveLength(0);
  });
  it('rejects a public key block', () => {
    expect(privatekeyDetector.detect('-----BEGIN PUBLIC KEY-----\nabc=\n-----END PUBLIC KEY-----')).toHaveLength(0);
  });
});
