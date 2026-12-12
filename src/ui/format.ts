// SPDX-License-Identifier: AGPL-3.0-or-later
import type { ApiResult } from '../shared/types';

export function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString();
}

export function formatError(result: ApiResult<unknown>): string {
  if (result.ok) return '';
  const error = typeof result.error === 'string' && result.error.length > 0 ? result.error : 'Something went wrong.';
  return error;
}
