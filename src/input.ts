import { CliError } from './errors.js';

/**
 * `--expected-revision` (or `flag`): the revision read, a decimal whole number of at least 1 (never
 * `0x3` or `1.5`). `readWith` is the command that reads it, named in the refusal.
 */
export function parseRevision(value: string, readWith = 'rip task show <id>', flag = '--expected-revision'): number {
  const revision = /^[1-9][0-9]*$/.test(value) ? Number(value) : NaN;
  if (!Number.isSafeInteger(revision)) {
    throw new CliError('INVALID_ARGUMENT', `${flag} must be a whole number of at least 1: the revision you read (${readWith}), got "${value}".`);
  }
  return revision;
}

export function parseNonNegativeInteger(value: string, option: string): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new CliError('INVALID_ARGUMENT', `${option} must be a non-negative integer`);
  }
  return parsed;
}

/** A history setting on the wire: off, all, a count of earlier versions to keep, or null (follow the container). */
export type HistoryOption = 'off' | 'all' | number | null;

/**
 * `--history <off|all|n|inherit>`: `inherit` clears the setting (`null`), a whole number is the count
 * of earlier versions to keep (the server holds its range), anything else is a usage error.
 */
export function parseHistoryOption(value: string): HistoryOption {
  if (value === 'off' || value === 'all') return value;
  if (value === 'inherit') return null;
  if (/^\d+$/.test(value)) return Number(value);
  throw new CliError('INVALID_ARGUMENT', '--history must be off, all, a number of earlier versions to keep, or inherit');
}

/** The body field for an optional `--history`: absent when the flag is not given. */
export function historyField(value: string | undefined): { history?: HistoryOption } {
  return value === undefined ? {} : { history: parseHistoryOption(value) };
}

/**
 * Validate supplied create scope before dry runs, filesystem reads or routing: standalone sharing
 * fields beside `--workspace-id` are refused.
 */
export function assertWorkspaceCreationScope(input: { workspaceId?: string; visibility?: string; team?: string; folder?: string; publicAsset?: boolean }): void {
  if (input.workspaceId) {
    const fields = (['visibility', 'team'] as const).filter(field => input[field] !== undefined);
    if (fields.length) throw new CliError('WORKSPACE_AUTHORITY', 'Omit standalone sharing fields for workspace content. To open a workspace file to anyone with its URL, publish it, then run: rip artifact patch <id> --visibility link', { fields });
    if (input.publicAsset) throw new CliError('INELIGIBLE_STORAGE', 'Workspace content cannot use independently public storage. Omit --public-asset.', { fields: ['publicAsset'] });
  }
}

/**
 * A playbook flag as sent (`--playbook`, or `flag`): its id, name or shorthand. An empty or blank one names no playbook
 * and is refused before any request on every command that takes it, never dropped (a list read without it would list
 * everything) nor sent.
 */
export function playbookFlag(value: string, flag = '--playbook'): string {
  if (value.trim() === '') throw new CliError('INVALID_ARGUMENT', `${flag} names no playbook: give its id, its name or its shorthand (rip playbook list shows them), or leave ${flag} out.`);
  return value;
}

/**
 * One argument as one URL path segment (a playbook's, a trigger's or a correction's), encoded once (a slash in a name
 * stays one segment). Refused before any request: an empty or blank one (the path would be the list's), and `.` or
 * `..`, which a URL folds away as a path segment (`GET /v0/playbooks/..` is `GET /v0/`). `words` says each refusal.
 */
export function pathSegment(value: string, words: { none: string; dots: (text: string) => string }): string {
  const text = value.trim();
  if (text === '') throw new CliError('INVALID_ARGUMENT', words.none);
  if (text === '.' || text === '..') throw new CliError('INVALID_ARGUMENT', words.dots(text));
  return encodeURIComponent(value);
}
