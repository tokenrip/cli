import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { CliError } from '../errors.js';
import {
  formatEntriesAdded, formatEntriesRemoved, formatEntriesRestored, formatEntry, formatList, formatListEntries, formatListPage, formatTrashed,
} from '../formatters.js';
import { parseRevision } from '../input.js';

/**
 * `rip list create|list|update|delete|show|add|edit|remove|restore` over `/v0/lists` (lists plan M10,
 * design § 5.9): a list is a named place in a workspace for short entries, things noticed that are not
 * work yet. A list is named by its id alone (plan P1: a list operation names no workspace); create and
 * list name the workspace, by id or slug. Every write takes an optional why, recorded when sent, except
 * delete, which moves the list and its entries to the workspace's trash and needs one: it is refused
 * before any request without `--why` or `TOKENRIP_WHY`.
 */

export interface ListCreateOptions {
  /** What belongs in the list, markdown. */
  purpose?: string;
}

export interface ListListOptions {
  limit?: string;
  cursor?: string;
}

export interface ListUpdateOptions {
  name?: string;
  /** A new purpose, or `false` (`--no-purpose`) to clear it. */
  purpose?: string | false;
}

export interface ListShowOptions {
  /** The removed entries, newest removal first, instead of the open ones. */
  removed?: boolean;
  /** Entries by id (`--entry`, repeatable), open or removed; they go alone. */
  entry?: string[];
  limit?: string;
  cursor?: string;
}

export interface ListEditOptions {
  /** The entry's revision as read: a stale one is refused `CONFLICT`. Sent as `expectedRevision`. */
  revision?: string;
}

export interface ListRemoveOptions {
  /** Why the entries are removed, kept with each one. */
  note?: string;
}

const listPath = (list?: string, rest = '') => (list === undefined ? '/v0/lists' : `/v0/lists/${encodeURIComponent(list)}${rest}`);

function invalid(message: string): CliError {
  return new CliError('INVALID_ARGS', message);
}

/** `rip list create <workspace> <name> [--purpose]`: a new list in a workspace. */
export async function listCreate(workspace: string, name: string, options: ListCreateOptions): Promise<void> {
  const body: Record<string, unknown> = { workspaceId: workspace, name };
  if (options.purpose !== undefined) body.purpose = options.purpose;
  const { client } = requireAuthClient();
  const { data } = await client.post(listPath(), body);
  outputSuccess(data.data, formatList);
}

/** `rip list list <workspace>`: the workspace's lists by name, each with its open count. */
export async function listList(workspace: string, options: ListListOptions): Promise<void> {
  const params: Record<string, string> = { workspaceId: workspace };
  if (options.limit !== undefined) params.limit = options.limit;
  if (options.cursor !== undefined) params.cursor = options.cursor;
  const { client } = requireAuthClient();
  const { data } = await client.get(listPath(), { params });
  outputSuccess(data.data, (page) => formatListPage(page, workspace));
}

/** `rip list update <list> [--name] [--purpose | --no-purpose]`: one of the two at least. */
export async function listUpdate(list: string, options: ListUpdateOptions): Promise<void> {
  const body: Record<string, unknown> = {};
  if (options.name !== undefined) body.name = options.name;
  if (options.purpose !== undefined) body.purpose = options.purpose === false ? null : options.purpose;
  if (!Object.keys(body).length) throw invalid('Nothing to change: give --name, --purpose or --no-purpose.');
  const { client } = requireAuthClient();
  const { data } = await client.patch(listPath(list), body);
  outputSuccess(data.data, formatList);
}

/** `rip list delete <list> --why`: the list and its entries to the workspace's trash for 30 days. */
export async function listDelete(list: string, options: { why?: string }): Promise<void> {
  if (options.why === undefined || !options.why.trim()) {
    throw new CliError('WHY_REQUIRED', 'Deleting a list moves it and its entries to the trash and needs a why: --why "<the goal this change serves>" or TOKENRIP_WHY. Nothing was sent.');
  }
  const { client } = requireAuthClient();
  const { data } = await client.delete(listPath(list));
  outputSuccess(data.data, formatTrashed);
}

/** `rip list show <list>`: the list and a page of its open entries, its removed ones (`--removed`), or entries by id (`--entry`). */
export async function listShow(list: string, options: ListShowOptions): Promise<void> {
  const params: Record<string, string> = {};
  const entries = options.entry ?? [];
  if (entries.length) {
    if (options.removed || options.limit !== undefined || options.cursor !== undefined) {
      throw invalid('--entry goes alone: leave out --removed, --limit and --cursor.');
    }
    params.entryIds = entries.join(',');
  }
  if (options.removed) params.removed = 'true';
  if (options.limit !== undefined) params.limit = options.limit;
  if (options.cursor !== undefined) params.cursor = options.cursor;
  const { client } = requireAuthClient();
  const { data } = await client.get(listPath(list, '/entries'), { params });
  outputSuccess(data.data, (page) => formatListEntries(page, { removed: Boolean(options.removed), byId: entries.length > 0 }));
}

/** `rip list add <list> <text…>`: one entry per argument, in order. */
export async function listAdd(list: string, texts: string[]): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.post(listPath(list, '/entries'), { entries: texts });
  outputSuccess(data.data, (added) => formatEntriesAdded(added, texts));
}

/** `rip list edit <list> <entry> <text> [--revision]`: an open entry's new text, replacing the old. */
export async function listEdit(list: string, entry: string, text: string, options: ListEditOptions): Promise<void> {
  const body: Record<string, unknown> = { text };
  if (options.revision !== undefined) body.expectedRevision = parseRevision(options.revision, 'rip list show <list>', '--revision');
  const { client } = requireAuthClient();
  const { data } = await client.patch(listPath(list, `/entries/${encodeURIComponent(entry)}`), body);
  outputSuccess(data.data, formatEntry);
}

/** `rip list remove <list> <entry…> [--note]`: entries taken off the list; one already removed is left as it was. */
export async function listRemove(list: string, entries: string[], options: ListRemoveOptions): Promise<void> {
  const body: Record<string, unknown> = { entryIds: entries };
  if (options.note !== undefined) body.note = options.note;
  const { client } = requireAuthClient();
  const { data } = await client.post(listPath(list, '/entries/remove'), body);
  outputSuccess(data.data, formatEntriesRemoved);
}

/** `rip list restore <list> <entry…>`: removed entries put back; one already open is left as it was. */
export async function listRestore(list: string, entries: string[]): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.post(listPath(list, '/entries/restore'), { entryIds: entries });
  outputSuccess(data.data, formatEntriesRestored);
}
