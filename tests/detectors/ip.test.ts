// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { detectAll } from '../../src/detectors';
import { ipDetector } from '../../src/detectors/ip';

describe('ip detector', () => {
  it('matches IPv4 addresses', () => {
    const m = ipDetector.detect('host 192.168.100.200 is down');
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ category: 'ip', text: '192.168.100.200' });
  });

  it('matches edge octets 0 and 255', () => {
    expect(ipDetector.detect('0.0.0.0 and 255.255.255.255')).toHaveLength(2);
  });

  it('rejects octets above 255', () => {
    expect(ipDetector.detect('999.999.999.999')).toHaveLength(0);
    expect(ipDetector.detect('256.1.2.3')).toHaveLength(0);
  });

  it('rejects octets with leading zeros', () => {
    expect(ipDetector.detect('192.168.001.200')).toHaveLength(0);
  });

  it('rejects matches glued to other digits or dots', () => {
    expect(ipDetector.detect('1.2.3.4.5')).toHaveLength(0);
    expect(ipDetector.detect('1234.5.6.7')).toHaveLength(0);
    expect(ipDetector.detect('1.2.3.456')).toHaveLength(0);
  });

  it('does not match version strings with long parts', () => {
    expect(ipDetector.detect('build 1.234.567.8901')).toHaveLength(0);
  });

  it('matches an IP next to ordinary punctuation', () => {
    expect(ipDetector.detect('(10.0.0.1), see 8.8.8.8.').map((m) => m.text)).toEqual(['10.0.0.1', '8.8.8.8']);
  });

  it('is wired into detectAll behind the ip category', () => {
    expect(detectAll('host 192.168.100.200', { ip: true })).toHaveLength(1);
    expect(detectAll('host 192.168.100.200', {})).toHaveLength(0);
  });
});

describe('ip boundary cases', () => {
  it('matches an IP at the end of a sentence', () => {
    expect(ipDetector.detect('use 8.8.8.8.').map((m) => m.text)).toEqual(['8.8.8.8']);
  });

  it('does not partially match a longer dotted number', () => {
    expect(ipDetector.detect('1.2.3.4.5')).toHaveLength(0);
    expect(ipDetector.detect('5.1.2.3.4')).toHaveLength(0);
  });
});

describe('ipv6 detector', () => {
  it('matches compressed IPv6 addresses from real DNS logs', () => {
    const text = 'AAAA 2606:4700:3032::ac43:ba03, 2a01:4f8:251:1e10::2, 2a01:4f8:13b:27e3::2';
    expect(ipDetector.detect(text).map((m) => m.text)).toEqual([
      '2606:4700:3032::ac43:ba03',
      '2a01:4f8:251:1e10::2',
      '2a01:4f8:13b:27e3::2',
    ]);
  });

  it('matches full-form, loopback, link-local, and embedded-IPv4 forms', () => {
    const text = '2001:0db8:85a3:0000:0000:8a2e:0370:7334 ::1 fe80::1 ::ffff:192.168.0.1';
    expect(ipDetector.detect(text).map((m) => m.text)).toEqual([
      '2001:0db8:85a3:0000:0000:8a2e:0370:7334',
      '::1',
      'fe80::1',
      '::ffff:192.168.0.1',
    ]);
  });

  it('matches uppercase hex and a trailing sentence period', () => {
    expect(ipDetector.detect('addr 2001:DB8::1.').map((m) => m.text)).toEqual(['2001:DB8::1']);
  });

  it('rejects MAC addresses and clock-like colon strings', () => {
    expect(ipDetector.detect('mac aa:bb:cc:dd:ee:ff')).toHaveLength(0);
    expect(ipDetector.detect('at 14:58:15 today')).toHaveLength(0);
  });

  it('rejects malformed group counts and oversized groups', () => {
    expect(ipDetector.detect('1:2:3:4:5:6:7')).toHaveLength(0);
    expect(ipDetector.detect('1:2:3:4:5:6:7:8:9')).toHaveLength(0);
    expect(ipDetector.detect('1:2:3:4:5:6:7:8')).toHaveLength(1);
    expect(ipDetector.detect('12345::1')).toHaveLength(0);
    expect(ipDetector.detect('1::2::3')).toHaveLength(0);
    expect(ipDetector.detect('1:2:3:4:5:6:7::8')).toHaveLength(0);
  });

  it('does not match a bare double colon', () => {
    expect(ipDetector.detect('see :: here')).toHaveLength(0);
  });

  it('is wired into detectAll behind the ip category', () => {
    expect(detectAll('addr 2606:4700:3032::ac43:ba03', { ip: true })).toHaveLength(1);
    expect(detectAll('addr 2606:4700:3032::ac43:ba03', {})).toHaveLength(0);
  });
});
