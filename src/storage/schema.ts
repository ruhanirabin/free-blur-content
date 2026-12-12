// SPDX-License-Identifier: AGPL-3.0-or-later
export const NEWER_SCHEMA_ERROR = 'Data was saved by a newer version of Free Blur Content. Update the extension.';

export class NewerSchemaError extends Error {
  constructor() {
    super(NEWER_SCHEMA_ERROR);
    this.name = 'NewerSchemaError';
  }
}

export function isNewerSchemaError(error: unknown): error is NewerSchemaError {
  return error instanceof NewerSchemaError;
}

export function storedSchemaVersion(value: unknown): number {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return 1;
  const version = (value as { schemaVersion?: unknown }).schemaVersion;
  return typeof version === 'number' && Number.isFinite(version) ? version : 1;
}

export function assertWritableSchema(value: unknown): void {
  if (storedSchemaVersion(value) > 1) throw new NewerSchemaError();
}
