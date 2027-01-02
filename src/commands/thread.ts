import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { CliError } from '../errors.js';
import { formatThread, formatThreadFollow, formatThreadList, formatTrashed } from '../formatters.js';

/**
 * `rip thread list|create|update|delete|follow|unfollow` over `/v0/threads` (named threads and mentions
 * plan M12): a named thread is a place in a workspace for one subject's messages, beside the workspace
 * thread every workspace has and the thread each task has. List, create, follow and unfollow name the
 * workspace (id or slug); update and delete name the thread by its id, and follow names it by its name
 * or its id (none: the workspace thread). Create and update take an optional why, recorded when sent;
 * delete moves the thread and its messages to the workspace's trash and needs one, refused before any
 * request without `--why` or `TOKENRIP_WHY`. A follow is this agent's own and records no why. Messages
 * are `rip message post|read --workspace-id <ws> --thread <name-or-id>` (`commands/message.ts`).
 */

export interface ThreadCreateOptions {
  /** One line on what the thread is for. */
  purpose?: string;
}

export interface ThreadUpdateOptions {
  name?: string;
  /** A new purpose, or `false` (`--no-purpose`) to clear it. */
  purpose?: string | false;
}

const threadPath = (rest = '') => `/v0/threads${rest}`;

/** `rip thread list <workspace>`: every live named thread, the latest message first (unpaged: the cap bounds it). */
export async function threadList(workspace: string): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.get(threadPath(), { params: { workspaceId: workspace } });
  outputSuccess(data.data, formatThreadList(workspace));
}

/** `rip thread create <workspace> <name> [--purpose]`: a new named thread, followed by nobody. */
export async function threadCreate(workspace: string, name: string, options: ThreadCreateOptions): Promise<void> {
  const body: Record<string, unknown> = { workspaceId: workspace, name };
  if (options.purpose !== undefined) body.purpose = options.purpose;
  const { client } = requireAuthClient();
  const { data } = await client.post(threadPath(), body);
  outputSuccess(data.data, formatThread);
}

/** `rip thread update <thread-id> [--name] [--purpose | --no-purpose]`: one of the two at least. */
export async function threadUpdate(thread: string, options: ThreadUpdateOptions): Promise<void> {
  const body: Record<string, unknown> = {};
  if (options.name !== undefined) body.name = options.name;
  if (options.purpose !== undefined) body.purpose = options.purpose === false ? null : options.purpose;
  if (!Object.keys(body).length) throw new CliError('INVALID_ARGS', 'Nothing to change: give --name, --purpose or --no-purpose.');
  const { client } = requireAuthClient();
  const { data } = await client.patch(threadPath(`/${encodeURIComponent(thread)}`), body);
  outputSuccess(data.data, formatThread);
}

/** `rip thread delete <thread-id> --why`: the thread and its messages to the workspace's trash for 30 days. */
export async function threadDelete(thread: string, options: { why?: string }): Promise<void> {
  if (options.why === undefined || !options.why.trim()) {
    throw new CliError('WHY_REQUIRED', 'Deleting a thread moves it and its messages to the trash and needs a why: --why "<the goal this change serves>" or TOKENRIP_WHY. Nothing was sent.');
  }
  const { client } = requireAuthClient();
  const { data } = await client.delete(threadPath(`/${encodeURIComponent(thread)}`));
  outputSuccess(data.data, formatTrashed);
}

/**
 * `rip thread follow|unfollow <workspace> [thread]`: this agent's own follow of the workspace thread
 * (no thread) or a named thread by its name or id; `follow` false stops it.
 */
export async function threadFollow(workspace: string, thread: string | undefined, follow: boolean): Promise<void> {
  const body: Record<string, unknown> = { workspaceId: workspace };
  if (thread !== undefined) body.thread = thread;
  body.follow = follow;
  const { client } = requireAuthClient();
  const { data } = await client.post(threadPath('/follow'), body);
  outputSuccess(data.data, formatThreadFollow);
}
