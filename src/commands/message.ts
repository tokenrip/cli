import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { CliError } from '../errors.js';
import { formatMessage, formatMessagePage } from '../formatters.js';
import { textFrom } from '../text-input.js';

/**
 * `rip message post|read|update|delete` (workspace threads plan M8) over `/v0/messages`: a message
 * in a workspace's chat (`--workspace-id`, read by every member, guests included) or in a task's thread
 * (`--task`; `--task-id` is its hidden older spelling). A message records no why (it is its own reason);
 * a why given with `--why` or `TOKENRIP_WHY` rides on the request (`client.ts`), accepted and not recorded.
 */

export interface MessageThreadOptions {
  /** `--workspace-id`: the workspace whose chat this is, by id or slug. */
  workspaceId?: string;
  /** `--task`: the task whose thread this is. */
  task?: string;
  /** `--task-id`: `--task`'s older spelling, accepted and out of help (call friction sweep plan P7). */
  taskId?: string;
}

export interface MessageTextOptions {
  /** Read the text verbatim from this file (`-`: stdin) instead of the argument. */
  file?: string;
}

/** The task a thread names: `--task`, or its older spelling `--task-id`; the two at once must agree. */
function taskOf(options: MessageThreadOptions): string | undefined {
  if (options.task !== undefined && options.taskId !== undefined && options.task !== options.taskId) {
    throw new CliError('INVALID_ARGS', 'Give --task once: --task-id is its older spelling, and the two name different tasks.');
  }
  return options.task ?? options.taskId;
}

/** The thread, named once: `--workspace-id` or `--task`, exactly one, checked before any request. */
function threadOf(options: MessageThreadOptions): { workspaceId: string } | { taskId: string } {
  const task = taskOf(options);
  if ((options.workspaceId === undefined) === (task === undefined)) {
    throw new CliError('INVALID_ARGS', 'Name one thread: --workspace-id <id|slug> for the workspace chat, or --task <id> for a task\'s thread.');
  }
  return options.workspaceId !== undefined ? { workspaceId: options.workspaceId } : { taskId: task! };
}

/** The text: the argument or `--file` (a path, or `-` for stdin), exactly one, checked before any request. */
function textOf(inline: string | undefined, options: MessageTextOptions): string {
  const text = textFrom(inline, options.file, { inline: 'the text', file: '--file' });
  if (text === undefined) throw new CliError('INVALID_ARGS', 'Give the message text, or --file with it.');
  return text;
}

const messagePath = (id?: string) => (id ? `/v0/messages/${encodeURIComponent(id)}` : '/v0/messages');

export async function messagePost(text: string | undefined, options: MessageThreadOptions & MessageTextOptions): Promise<void> {
  const thread = threadOf(options);
  const body = textOf(text, options);
  const { client } = requireAuthClient();
  const { data } = await client.post(messagePath(), { ...thread, body });
  outputSuccess(data.data, formatMessage);
}

export async function messageRead(options: MessageThreadOptions & { limit?: string; cursor?: string }): Promise<void> {
  const params: Record<string, string> = { ...threadOf(options) };
  if (options.limit !== undefined) params.limit = options.limit;
  if (options.cursor !== undefined) params.cursor = options.cursor;
  const { client } = requireAuthClient();
  const { data } = await client.get(messagePath(), { params });
  outputSuccess(data.data, formatMessagePage);
}

export async function messageUpdate(id: string, text: string | undefined, options: MessageTextOptions): Promise<void> {
  const body = textOf(text, options);
  const { client } = requireAuthClient();
  const { data } = await client.patch(messagePath(id), { body });
  outputSuccess(data.data, formatMessage);
}

export async function messageDelete(id: string): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.delete(messagePath(id));
  outputSuccess(data.data, formatMessage);
}
