import { CliError, refuseTogether } from './errors.js';
import { parseJsonObjectOption } from './json.js';

/** What a command finds wrong itself, kept and refused together before any request (complete refusals design § 5.7). */
export interface Problems {
  /** The check's value, or undefined when it refused. Anything thrown that is no refusal (a bug) is thrown on. */
  run<T>(check: () => T): T | undefined;
  add(refusal: CliError): void;
  /** A read of stdin, done by `throwIfAny` once nothing else is wrong: a command already refused never waits for input. */
  last(read: () => void): void;
  /** Throw what was kept: one refusal as it is, several as one. With nothing kept, do the `last` reads, then throw what they kept. */
  throwIfAny(): void;
}

export function problems(): Problems {
  const kept: CliError[] = [];
  const reads: Array<() => void> = [];
  const add = (refusal: CliError): void => {
    const each = refusal.errors?.map(({ code, message, ...details }) => new CliError(code, message, details)) ?? [refusal];
    for (const one of each) if (!kept.some(({ code, message }) => code === one.code && message === one.message)) kept.push(one);
  };
  const run = <T>(check: () => T): T | undefined => {
    try {
      return check();
    } catch (error) {
      if (!(error instanceof CliError)) throw error;
      add(error);
      return undefined;
    }
  };
  const refuse = (): void => {
    if (kept.length === 1) throw kept[0];
    if (kept.length > 1) throw refuseTogether(kept.map(({ code, message, details }) => ({ code, message, ...(Array.isArray(details) ? {} : details) })));
  };
  return {
    add,
    run,
    last: (read) => { reads.push(read); },
    throwIfAny() {
      refuse();
      for (const read of reads.splice(0)) run(read);
      refuse();
    },
  };
}

/** `1st`, `2nd`, `3rd`, `11th`, … */
function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

/**
 * Each item as `read` reads it; every one it refuses is in the refusal. A refusal never repeats what
 * was typed (it may be a secret), so among several items it says which one by its place.
 */
export function readEach<I, T>(items: readonly I[], read: (item: I) => T): T[] {
  const found = problems();
  const values = items.map((item, index) => found.run(() => {
    try {
      return read(item);
    } catch (error) {
      if (!(error instanceof CliError) || items.length < 2 || error.errors) throw error;
      const placed = new CliError(error.code, `${error.message.replace(/\.$/, '')} (the ${ordinal(index + 1)} of ${items.length} given).`, error.details);
      placed.hint = error.hint;
      throw placed;
    }
  }));
  found.throwIfAny();
  return values as T[];
}

/**
 * `--expected-revision` (or `flag`): the revision read, a decimal whole number of at least 1 (never
 * `0x3` or `1.5`). `readWith` is the command that reads it, named in the refusal.
 */
export function parseRevision(value: string, readWith = 'rip task show <id>', flag = '--expected-revision'): number {
  const revision = /^[1-9][0-9]*$/.test(value) ? Number(value) : NaN;
  if (!Number.isSafeInteger(revision)) {
    throw new CliError('INVALID_ARGUMENT', `${flag} must be a whole number of at least 1: the revision you read (${readWith}).`);
  }
  return revision;
}

/**
 * A revision per item (`--expected-revisions '{"<row id>":3}'`): a JSON object of whole numbers of at
 * least 1. An empty value, or an object that names no id, is refused, never dropped: the write would go
 * through unguarded.
 */
export function parseRevisionMap(value: string, flag: string): Record<string, number> {
  const revisions = parseJsonObjectOption(value, flag);
  if (Object.keys(revisions).length === 0) {
    throw new CliError('INVALID_ARGUMENT', `${flag} gives each id the revision you read; it names no id, so nothing would be guarded. Leave it out to write without a guard.`);
  }
  for (const revision of Object.values(revisions)) {
    if (!Number.isSafeInteger(revision) || (revision as number) < 1) {
      throw new CliError('INVALID_ARGUMENT', `${flag} gives each id the revision you read, a whole number of at least 1; one id has something else.`);
    }
  }
  return revisions as Record<string, number>;
}

/** `--expected-version-id`: an empty one (an unset shell variable) is refused, never dropped, or the write would go through unguarded. */
export function parseExpectedVersionId(value: string): string {
  if (value.trim() === '') throw new CliError('INVALID_ARGUMENT', '--expected-version-id is empty: give the currentVersionId you read (rip artifact get <artifact>), or leave it out.');
  return value;
}

/** A decimal number option (`2`, `0.5`); the server holds its range. JSON would send anything else as null, which reads as not sent. */
export function parseDecimal(value: string, flag: string): number {
  if (!/^\d*\.?\d+$/.test(value)) throw new CliError('INVALID_ARGUMENT', `${flag} must be a number, such as 2 or 0.5.`);
  return Number(value);
}

export function parseNonNegativeInteger(value: string, option: string): number {
  const parsed = /^\d+$/.test(value) ? Number(value) : NaN;
  if (!Number.isSafeInteger(parsed)) {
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
