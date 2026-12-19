import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { formatCorrection, formatCorrectionList } from '../formatters.js';
import { pathSegment } from '../input.js';

/**
 * `rip correction add|retire|list` over `/v0/corrections` (corrections and outcomes plan M12, design
 * § 5.10; playbooks plan P4): a correction is one point about how a kind of work is done, recorded once
 * on its playbook. It is in force at once, and every pickup of a task that follows the playbook carries
 * it under the instructions; when an agent records one, its person is told (by their notice setting)
 * and can retire it on the playbook's page. Its text never changes and nothing deletes one: it is
 * retired, or folded into the instructions by `rip playbook update --includes`. A playbook is named by
 * its id, its name or its shorthand (`--workspace-id` where the server cannot infer the workspace); a
 * correction by its id.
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

export async function correctionAdd(playbook: string, text: string, options: CorrectionAddOptions): Promise<void> {
  const body: Record<string, unknown> = { playbook };
  if (options.workspaceId !== undefined) body.workspaceId = options.workspaceId;
  body.text = text;
  if (options.task !== undefined) body.task = options.task;
  const { client } = requireAuthClient();
  const { data } = await client.post('/v0/corrections', body);
  outputSuccess(data.data, formatCorrection);
}

export async function correctionRetire(id: string): Promise<void> {
  const segment = pathSegment(id, {
    none: 'The correction argument names no correction: give its id (rip correction list <playbook> shows them).',
    dots: (text) => `"${text}" is not a correction's id: give its id (rip correction list <playbook> shows them).`,
  });
  const { client } = requireAuthClient();
  const { data } = await client.post(`/v0/corrections/${segment}/retire`, {});
  outputSuccess(data.data, formatCorrection);
}

export async function correctionList(playbook: string, options: CorrectionListOptions): Promise<void> {
  const q = new URLSearchParams({ playbook });
  if (options.workspaceId !== undefined) q.set('workspaceId', options.workspaceId);
  if (options.retired) q.set('retired', 'true');
  if (options.cursor !== undefined) q.set('cursor', options.cursor);
  if (options.limit !== undefined) q.set('limit', options.limit);
  const { client } = requireAuthClient();
  const { data } = await client.get(`/v0/corrections?${q}`);
  outputSuccess(data.data, (page) => formatCorrectionList(page, { playbook, ...options }));
}
