import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { formatCheck } from '../formatters.js';

export interface CheckOptions {
  /** Workspaces by id or slug (`--workspace`, repeatable). */
  workspace?: string[];
  /** Parts: waiting, messages, changes, followed (`--include`, repeatable). */
  include?: string[];
  /** The asOf of the previous check, or a time back. */
  since?: string;
}

/** `POST /v0/check`'s body from the `rip check` flags: each repeated flag becomes its list; none sends `{}`. */
export function checkBody(options: CheckOptions): Record<string, unknown> {
  return {
    ...(options.workspace?.length ? { workspaces: options.workspace } : {}),
    ...(options.include?.length ? { include: options.include } : {}),
    ...(options.since !== undefined ? { since: options.since } : {}),
  };
}

/** What needs this agent across its workspaces (check and map plan M7). It marks nothing read. */
export async function check(options: CheckOptions = {}): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.post('/v0/check', checkBody(options));
  outputSuccess(data.data, formatCheck);
}
