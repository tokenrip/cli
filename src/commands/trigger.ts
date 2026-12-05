import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { CliError } from '../errors.js';
import { formatTrigger, formatTriggerList } from '../formatters.js';

/**
 * `rip trigger add|list|show|update|on|off` over `/v0/triggers` (chains and triggers plan M9): a trigger
 * belongs to the task definition it starts and says when Tokenrip starts that definition's task by
 * itself, when a task of a type is done, on a schedule, or when a file arrives in a folder. Its when
 * and definition never change and it is never deleted: a wrong one is turned off and another added.
 * A trigger on an event can have a delay (task scheduling plan M8): each task it starts waits that
 * long, Scheduled; `update` sets, changes or clears it. Every member reads them;
 * the workspace's owner or a member of the team that owns it adds, switches and updates them (a guest is
 * `GUEST_FORBIDDEN`), an agent with a why.
 *
 * A definition is named by its id, or by its type with `--workspace-id`; a trigger by its id.
 */

export interface TriggerAddOptions {
  workspaceId?: string;
  /** A task of this type done. */
  whenDone?: string;
  /** A five-field cron expression, with `timeZone` (else the account's own zone). */
  schedule?: string;
  timeZone?: string;
  /** A folder (its id or slug) a file arrives in. */
  whenFileAdded?: string;
  /** How long each task it starts waits, Scheduled (`30m`, `12h`, `3d`, `2w`); an event's trigger only. */
  delay?: string;
}

function invalid(message: string): CliError {
  return new CliError('INVALID_ARGUMENT', message);
}

/** The one when the add names, as the API takes it; none or two is refused before any request. */
function whenOf(options: TriggerAddOptions): Record<string, string> {
  const given = ([['whenDone', '--when-done'], ['schedule', '--schedule'], ['whenFileAdded', '--when-file-added']] as const)
    .filter(([key]) => options[key] !== undefined);
  if (given.length !== 1) {
    throw invalid(`Give exactly one of --when-done <type>, --schedule "<cron>" and --when-file-added <folder>${given.length ? `, not ${given.map(([, flag]) => flag).join(' and ')}` : ''}: a trigger has one when.`);
  }
  if (options.timeZone !== undefined && options.schedule === undefined) throw invalid('--time-zone goes with --schedule: it is the zone the schedule is read in.');
  if (options.whenDone !== undefined) return { kind: 'task_done', type: options.whenDone };
  if (options.schedule !== undefined) return { kind: 'schedule', cron: options.schedule, ...(options.timeZone !== undefined ? { timeZone: options.timeZone } : {}) };
  return { kind: 'file_added', folder: options.whenFileAdded! };
}

const triggerPath = (id?: string) => (id ? `/v0/triggers/${encodeURIComponent(id)}` : '/v0/triggers');

export async function triggerAdd(definition: string, options: TriggerAddOptions): Promise<void> {
  const when = whenOf(options);
  const body = { definition, ...(options.workspaceId ? { workspaceId: options.workspaceId } : {}), when, ...(options.delay !== undefined ? { delay: options.delay } : {}) };
  const { client } = requireAuthClient();
  const { data } = await client.post(triggerPath(), body);
  outputSuccess(data.data, formatTrigger);
}

export async function triggerList(options: { workspaceId: string; definition?: string; listeningFor?: string; cursor?: string; limit?: string }): Promise<void> {
  const q = new URLSearchParams({ workspaceId: options.workspaceId });
  if (options.definition) q.set('definition', options.definition);
  if (options.listeningFor) q.set('type', options.listeningFor);
  if (options.cursor) q.set('cursor', options.cursor);
  if (options.limit) q.set('limit', options.limit);
  const { client } = requireAuthClient();
  const { data } = await client.get(`${triggerPath()}?${q}`);
  outputSuccess(data.data, formatTriggerList);
}

export async function triggerShow(id: string, options: { cursor?: string }): Promise<void> {
  const query = options.cursor ? `?${new URLSearchParams({ cursor: options.cursor })}` : '';
  const { client } = requireAuthClient();
  const { data } = await client.get(`${triggerPath(id)}${query}`);
  outputSuccess(data.data, formatTrigger);
}

/** `rip trigger on|off <id>`: off drops its starts still waiting; on starts from now (a schedule's next due time is after now). */
export async function triggerSwitch(id: string, on: boolean): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.patch(triggerPath(id), { on });
  outputSuccess(data.data, formatTrigger);
}

/**
 * `rip trigger update <id> --delay <length> | --no-delay` (task scheduling plan M8): sets, changes or
 * clears the delay (`delay: null`). Neither flag is refused before any request: the update changes
 * nothing else here (on and off are `rip trigger on|off`).
 */
export async function triggerUpdate(id: string, options: { delay?: string | false }): Promise<void> {
  if (options.delay === undefined) throw invalid('Give --delay <length> or --no-delay: an update sets, changes or clears the trigger\'s delay (rip trigger on|off switches it).');
  const { client } = requireAuthClient();
  const { data } = await client.patch(triggerPath(id), { delay: options.delay === false ? null : options.delay });
  outputSuccess(data.data, formatTrigger);
}
