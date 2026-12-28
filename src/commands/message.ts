import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { CliError } from '../errors.js';
import { formatMessage, formatMessagePage } from '../formatters.js';
import { problems } from '../input.js';
import { textFrom, textInto, type TextFlags } from '../text-input.js';

/**
 * `rip message post|read|update|delete` (workspace threads plan M8; named threads and mentions plan
 * M12) over `/v0/messages`: a message in a thread of a workspace (`--workspace-id`, read by every
 * member, guests included): its workspace thread, or with `--thread` a named thread by its name or id;
 * or in a task's thread (`--task`; `--task-id` is its hidden older spelling). A message records no why
 * (it is its own reason); a why given with `--why` or `TOKENRIP_WHY` rides on the request
 * (`client.ts`), accepted and not recorded.
 */

export interface MessageThreadOptions {
  /** `--workspace-id`: the workspace the thread is in, by id or slug. Alone: its workspace thread. */
  workspaceId?: string;
  /** `--thread`: with `--workspace-id`, one of its threads by its name (case and a leading # ignored) or id. */
  thread?: string;
  /** `--task`: the task whose thread this is. */
  task?: string;
  /** `--task-id`: `--task`'s older spelling, accepted and out of help (call friction sweep plan P7). */
  taskId?: string;
}

export interface MessageTextOptions {
  /** Read the text verbatim from this file (`-`: stdin) instead of the argument. */
  file?: string;
}

/** On a task's thread, whether the message is a follow-up, which the task's agent answers when it hands the work in (one task per launch plan M5). At most one is given; neither leaves it to the server's default. */
export interface MessageFollowUpOptions {
  followUp?: boolean;
  /** `--plain`: a message its agent does not have to answer; on an update, takes the follow-up back. */
  plain?: boolean;
}

/** The task a thread names: `--task`, or its older spelling `--task-id`; the two at once must agree. */
function taskOf(options: MessageThreadOptions): string | undefined {
  if (options.task !== undefined && options.taskId !== undefined && options.task !== options.taskId) {
    throw new CliError('INVALID_ARGS', 'Give --task once: --task-id is its older spelling, and the two name different tasks.');
  }
  return options.task ?? options.taskId;
}

/**
 * The thread, checked before any request: `--workspace-id` (with `--thread` for one of its threads by
 * name or id) or `--task`; `--workspace-id` beside `--task` is sent for the server to verify (complete
 * refusals design § 5.4); `--thread` only beside `--workspace-id`.
 */
function threadOf(options: MessageThreadOptions): { workspaceId: string; thread?: string } | { taskId: string; workspaceId?: string } {
  const task = taskOf(options);
  if (options.workspaceId === undefined && task === undefined) {
    throw new CliError('INVALID_ARGS', 'Name one thread: --workspace-id <id|slug> for the workspace thread (with --thread <name-or-id> for a named thread), or --task <id> for a task\'s thread.');
  }
  if (task !== undefined) {
    if (options.thread !== undefined) throw new CliError('INVALID_ARGS', '--thread names a thread of a workspace and goes with --workspace-id; a task\'s thread is named by --task alone.');
    return options.workspaceId !== undefined ? { workspaceId: options.workspaceId, taskId: task } : { taskId: task };
  }
  return options.thread !== undefined ? { workspaceId: options.workspaceId!, thread: options.thread } : { workspaceId: options.workspaceId! };
}

/** The text: the argument or `--file` (a path, or `-` for stdin), exactly one, checked before any request. */
const TEXT: TextFlags = { inline: 'the text', file: '--file' };
const noText = (): CliError => new CliError('INVALID_ARGS', 'Give the message text, or --file with it.');

const marked = ({ followUp, plain }: MessageFollowUpOptions): { followUp?: boolean } => (followUp ? { followUp: true } : plain ? { followUp: false } : {});

const messagePath = (id?: string) => (id ? `/v0/messages/${encodeURIComponent(id)}` : '/v0/messages');

export async function messagePost(text: string | undefined, options: MessageThreadOptions & MessageTextOptions & MessageFollowUpOptions): Promise<void> {
  const found = problems();
  const thread = found.run(() => threadOf(options));
  const message: { body?: string } = {};
  if (text === undefined && options.file === undefined) found.add(noText());
  textInto(found, text, options.file, TEXT, (body) => { message.body = body; });
  found.throwIfAny();
  const { client } = requireAuthClient();
  const { data } = await client.post(messagePath(), { ...thread, ...message, ...marked(options) });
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

export async function messageUpdate(id: string, text: string | undefined, options: MessageTextOptions & MessageFollowUpOptions): Promise<void> {
  const body = textFrom(text, options.file, TEXT);
  const change = { ...(body !== undefined ? { body } : {}), ...marked(options) };
  if (!Object.keys(change).length) throw new CliError('INVALID_ARGS', 'Give the new text (or --file with it), --follow-up or --plain, or a text with one of the two.');
  const { client } = requireAuthClient();
  const { data } = await client.patch(messagePath(id), change);
  outputSuccess(data.data, formatMessage);
}

export async function messageDelete(id: string): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.delete(messagePath(id));
  outputSuccess(data.data, formatMessage);
}
