// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { dbconnDetector } from '../../src/detectors/dbconn';

describe('dbconnDetector', () => {
  it('matches a postgres connection string', () => {
    const m = dbconnDetector.detect('db: postgres://user:passw0rd@db.internal:5432/app');
    expect(m).toHaveLength(1);
    expect(m[0]?.text).toBe('postgres://user:passw0rd@db.internal:5432');
  });
  it('matches a mongodb+srv connection string', () => {
    expect(dbconnDetector.detect('mongodb+srv://u:p@cluster.example.net')).toHaveLength(1);
  });
  it('matches redis, mysql and amqp', () => {
    expect(dbconnDetector.detect('redis://u:p@redis.internal')).toHaveLength(1);
    expect(dbconnDetector.detect('mysql://u:p@mysql.internal')).toHaveLength(1);
    expect(dbconnDetector.detect('amqp://u:p@mq.internal')).toHaveLength(1);
  });
  it('rejects a connection string without a password', () => {
    expect(dbconnDetector.detect('postgres://user@db.internal/app')).toHaveLength(0);
  });
  it('rejects an empty password', () => {
    expect(dbconnDetector.detect('postgres://user:@db.internal/app')).toHaveLength(0);
  });
  it('rejects unsupported schemes', () => {
    expect(dbconnDetector.detect('ftp://u:p@files.internal')).toHaveLength(0);
  });
});
