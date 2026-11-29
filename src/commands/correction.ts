import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { formatCorrection, formatCorrectionList } from '../formatters.js';

/**
 * `rip correction add|retire|list` over `/v0/corrections` (corrections and outcomes plan M12, design
 * § 5.10): a correction is one point about how a kind of work is done, recorded once on its task
 * definition. It is in force at once, and every pickup of the type carries it under the instructions;
 * when an agent records one, its person is told (by their notice setting) and can retire it on the definition's page. Its
 * text never changes and nothing deletes one: it is retired, or folded into the instructions by
 * `rip definition update --includes`. A definition is named by its id, or by its type with
 * `--workspace-id`; a correction by its id.
 */

export interface CorrectionAddOptions {
  workspaceId?: string;
  /** The task it came up on, recorded as its source with that task's open round, else its latest decided one. */
  task?: string;
}

export interface CorrectionListOptions {
  workspaceId?: string;
  retired?: boolean;
  cursor?: string;
  limit?: string;
}

export async function correctionAdd(definition: string, text: string, options: CorrectionAddOptions): Promise<void> {
  const body: Record<string, unknown> = { definition };
  if (options.workspaceId !== undefined) body.workspaceId = options.workspaceId;
  body.text = text;
  if (options.task !== undefined) body.task = options.task;
  const { client } = requireAuthClient();
  const { data } = await client.post('/v0/corrections', body);
  outputSuccess(data.data, formatCorrection);
}

export async function correctionRetire(id: string): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.post(`/v0/corrections/${encodeURIComponent(id)}/retire`, {});
  outputSuccess(data.data, formatCorrection);
}

export async function correctionList(definition: string, options: CorrectionListOptions): Promise<void> {
  const q = new URLSearchParams({ definition });
  if (options.workspaceId !== undefined) q.set('workspaceId', options.workspaceId);
  if (options.retired) q.set('retired', 'true');
  if (options.cursor !== undefined) q.set('cursor', options.cursor);
  if (options.limit !== undefined) q.set('limit', options.limit);
  const { client } = requireAuthClient();
  const { data } = await client.get(`/v0/corrections?${q}`);
  outputSuccess(data.data, (page) => formatCorrectionList(page, { definition, ...options }));
}
