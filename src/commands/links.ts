import { requireAuthClient } from '../auth-client.js';
import { outputSuccess } from '../output.js';
import { formatLinkList } from '../formatters.js';

/**
 * `rip links <kind> <item>` over `GET /v0/links` (links plan L6; design § 5 "Agent and product surfaces"):
 * an item's links (a file's or a playbook's version, the default) or, with `--backlinks`, the current files
 * and playbooks that link to it. The item is its id or a familiar name (a file's or table's full name, a
 * playbook's name or shorthand, a skill's `name` or `team/name`); `--workspace-id` takes an id or a slug.
 * The server resolves, authorizes, masks and pages; this sends the flags as given and prints the page.
 */
export interface LinksOptions {
  backlinks?: boolean;
  workspaceId?: string;
  versionId?: string;
  cursor?: string;
  limit?: string;
}

export async function links(kind: string, item: string, options: LinksOptions): Promise<void> {
  const q = new URLSearchParams({ kind, item });
  if (options.workspaceId) q.set('workspaceId', options.workspaceId);
  if (options.backlinks) q.set('direction', 'backlinks');
  if (options.versionId) q.set('version', options.versionId);
  if (options.cursor) q.set('cursor', options.cursor);
  if (options.limit) q.set('limit', options.limit);
  const { client } = requireAuthClient();
  const { data } = await client.get(`/v0/links?${q.toString()}`);
  outputSuccess(data.data, (page: Record<string, unknown>) => formatLinkList(page));
}
