// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, it, expect } from 'vitest';
import { formatError, formatTime } from '../../src/ui/format';

describe('formatError', () => {
  it('returns the error message for failed results', () => {
    expect(formatError({ ok: false, error: 'boom' })).toBe('boom');
  });

  it('returns a fallback when the error message is empty', () => {
    expect(formatError({ ok: false, error: '' })).toBe('Something went wrong.');
  });

  it('returns an empty string for successful results', () => {
    expect(formatError({ ok: true, data: 42 })).toBe('');
  });
});

describe('formatTime', () => {
  it('returns the input unchanged when it is not a valid date', () => {
    expect(formatTime('not-a-date')).toBe('not-a-date');
  });

  it('formats a valid ISO timestamp', () => {
    const out = formatTime('2026-01-15T10:30:00.000Z');
    expect(out).not.toBe('2026-01-15T10:30:00.000Z');
    expect(out.length).toBeGreaterThan(0);
  });
});
