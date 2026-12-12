// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { FIXTURES_DIR } from './paths';

export const PERF_ROW_COUNT = 5000;
const PERF_EMAIL_EVERY = 250;

const EXTRA_HEADERS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'share-denied.html': { 'permissions-policy': 'display-capture=()' },
};

export interface FixtureServer {
  port: number;
  close: () => Promise<void>;
}

export function perfPageHtml(): string {
  const rows: string[] = [];
  for (let index = 0; index < PERF_ROW_COUNT; index += 1) {
    const body =
      index % PERF_EMAIL_EVERY === 0
        ? `Row ${index} escalate to ops${index}@example.com before the weekly review`
        : `Row ${index} routine status text for the weekly review, nothing sensitive here`;
    rows.push(`<div class="row">${body}</div>`);
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Scan timing fixture</title></head><body>${rows.join('')}</body></html>`;
}

function send(res: ServerResponse, status: number, body: string | Buffer, headers: Record<string, string> = {}): void {
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...headers,
  });
  res.end(body);
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  const name = url.pathname === '/' ? 'auto-detect.html' : decodeURIComponent(url.pathname.slice(1));
  if (name === 'perf.html') {
    send(res, 200, perfPageHtml());
    return;
  }
  const file = normalize(join(FIXTURES_DIR, name));
  if (!file.startsWith(FIXTURES_DIR + sep) || extname(file) !== '.html') {
    send(res, 404, 'Not found');
    return;
  }
  try {
    const body = await readFile(file);
    send(res, 200, body, EXTRA_HEADERS[name] ?? {});
  } catch {
    send(res, 404, 'Not found');
  }
}

export function startFixtureServer(): Promise<FixtureServer> {
  const server: Server = createServer((req, res) => {
    handle(req, res).catch(() => {
      send(res, 500, 'Server error');
    });
  });
  return new Promise((resolvePromise, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (address === null || typeof address === 'string') {
        reject(new Error('Fixture server did not bind to a TCP port.'));
        return;
      }
      resolvePromise({
        port: address.port,
        close: () =>
          new Promise<void>((done) => {
            server.close(() => done());
          }),
      });
    });
  });
}
