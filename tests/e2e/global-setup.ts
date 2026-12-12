// SPDX-License-Identifier: AGPL-3.0-or-later
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DIST_DIR } from './helpers/paths';
import { startFixtureServer } from './helpers/server';

export default async function globalSetup(): Promise<() => Promise<void>> {
  if (!existsSync(join(DIST_DIR, 'manifest.json'))) {
    throw new Error('dist/ is missing. Run npm run build before npm run test:e2e.');
  }
  const fixture = await startFixtureServer();
  process.env.FBC_FIXTURE_PORT = String(fixture.port);
  return fixture.close;
}
