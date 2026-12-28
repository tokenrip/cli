import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { CliError } from '../errors.js';
import { formatOutput, formatOutputList } from '../formatters.js';
import { readEach } from '../input.js';
import { labelFlags } from './task.js';

/**
 * `rip output record|update|list` over `/v0/outputs` (leverage plan M5): an output records one thing an agent did outside Tokenrip, including a deploy
 * (sent, posted, published or deployed), on a task: with none named, the server files a record of
 * work for it when it is sent (chains and triggers plans M10 and M15: at once when recorded sent, at
 * `rip output update --status sent` for a claim) and the reply names it. To send once only,
 * record it `--status sending` with a `--key`, send, then `rip output update <id> --status sent`.
 * `rip output measure` records what a sent output achieved, as named numbers (corrections and
 * outcomes plan M12).
 */

export interface OutputRecordOptions {
  /** The workspace; without it the server's: the workspace of `task` or `file`, else the only one the caller adds tasks in. */
  workspaceId?: string;
  kind: string;
  target?: string;
  ref?: string;
  text?: string;
  /** `<artifact>` or `<artifact>@<version>` (a number or a version id). */
  file?: string;
  task?: string;
  /** `--unrelated`: with no `task`, the record of work is filed alone, not as part of the task the agent is on (tasks that wait plan M5). */
  unrelated?: boolean;
  label?: string[];
  status?: string;
  key?: string;
  /** The reference the start of `task` printed; without it, `TOKENRIP_ATTEMPT` when it names that task (client.ts). */
  attempt?: string;
}

export interface OutputUpdateOptions {
  status: string;
  ref?: string;
  text?: string;
  /** `--unrelated`: the record of work a claim with no task files once sent is filed alone (tasks that wait plan M5). */
  unrelated?: boolean;
}

export interface OutputListOptions {
  /** The workspace; without it the server's: the workspace of `task`, else the only one the caller reads. */
  workspaceId?: string;
  /** `--by-agent`: the handle (`--agent` is the CLI's global identity switch). */
  byAgent?: string;
  kind?: string;
  label?: string[];
  task?: string;
  status?: string;
  since?: string;
  until?: string;
  limit?: string;
  cursor?: string;
}

function invalid(message: string): CliError {
  return new CliError('INVALID_ARGUMENT', message);
}

/**
 * `--file <artifact>[@<version>]`: the artifact (an id or page URL, sent as given) and an optional
 * version after the last `@`, a whole number or a version id. A page URL's own `@` (none today) would
 * need the version form.
 */
export function fileFlag(raw: string): { artifact: string; version?: number | string } {
  const at = raw.lastIndexOf('@');
  if (at <= 0) return { artifact: raw };
  const artifact = raw.slice(0, at);
  const version = raw.slice(at + 1);
  if (/^[0-9]+$/.test(version)) return { artifact, version: Number(version) };
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(version)) return { artifact, version };
  throw invalid(`--file takes <artifact>[@<version>], the version a number or a version id.`);
}

const outputPath = (id?: string) => (id ? `/v0/outputs/${encodeURIComponent(id)}` : '/v0/outputs');

export async function outputRecord(options: OutputRecordOptions): Promise<void> {
  const body: Record<string, unknown> = { kind: options.kind };
  for (const field of ['workspaceId', 'target', 'ref', 'text', 'task', 'status', 'key', 'attempt'] as const) {
    if (options[field] !== undefined) body[field] = options[field];
  }
  if (options.unrelated) body.unrelated = true;
  if (options.file !== undefined) body.file = fileFlag(options.file);
  const labels = labelFlags(options.label);
  if (labels.length) body.labels = labels;
  const { client } = requireAuthClient();
  const { data } = await client.post(outputPath(), body);
  outputSuccess(data.data, formatOutput);
}

export async function outputUpdate(id: string, options: OutputUpdateOptions): Promise<void> {
  const body: Record<string, unknown> = { status: options.status };
  if (options.ref !== undefined) body.ref = options.ref;
  if (options.text !== undefined) body.text = options.text;
  if (options.unrelated) body.unrelated = true;
  const { client } = requireAuthClient();
  const { data } = await client.patch(outputPath(id), body);
  outputSuccess(data.data, formatOutput);
}

export interface OutputMeasureOptions {
  /** When the numbers were read, an ISO timestamp (the server refuses one in the future); else now. */
  at?: string;
}

/** A finite decimal number as typed (`12`, `0.38`, `-1.5e3`); hex, `Infinity` and words are not. */
const DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/**
 * `<metric=value>`: the metric before the first `=` (the server checks its grammar, which allows no
 * `=`), the value a finite decimal number. Anything else is refused before any request.
 */
export function outcomePair(raw: string): { metric: string; value: number } {
  const at = raw.indexOf('=');
  const metric = at > 0 ? raw.slice(0, at) : '';
  const text = at > 0 ? raw.slice(at + 1) : '';
  const value = DECIMAL.test(text) ? Number(text) : Number.NaN;
  if (!metric || !Number.isFinite(value)) {
    throw invalid(`Each outcome is metric=value, the value a finite number (likes.7d=12, open_rate=0.38).`);
  }
  return { metric, value };
}

/**
 * `rip output measure <output> <metric=value...> [--at <time>]` (corrections and outcomes plan M12):
 * `POST /v0/outputs/:id/outcomes` with one outcome a pair, each observed at `--at` when given. Answers
 * the output with its outcomes, newest first.
 */
export async function outputMeasure(id: string, pairs: string[], options: OutputMeasureOptions): Promise<void> {
  const outcomes = readEach(pairs, (pair) => ({ ...outcomePair(pair), ...(options.at !== undefined ? { observedAt: options.at } : {}) }));
  const { client } = requireAuthClient();
  const { data } = await client.post(`${outputPath(id)}/outcomes`, { outcomes });
  outputSuccess(data.data, formatOutput);
}

export async function outputList(options: OutputListOptions): Promise<void> {
  const q = new URLSearchParams();
  for (const field of ['workspaceId', 'kind', 'task', 'status', 'since', 'until', 'limit', 'cursor'] as const) {
    if (options[field] !== undefined) q.set(field, options[field]!);
  }
  if (options.byAgent !== undefined) q.set('agent', options.byAgent);
  const labels = labelFlags(options.label);
  if (labels.length) q.set('labels', labels.join(','));
  const { client } = requireAuthClient();
  const { data } = await client.get(`${outputPath()}?${q}`);
  outputSuccess(data.data, formatOutputList);
}
