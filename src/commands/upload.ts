import { assertWorkspaceCreationScope } from '../input.js';
import fs from 'node:fs';
import path from 'node:path';
import FormData from 'form-data';
import mime from 'mime-types';
import { requireAuthClient } from '../auth-client.js';
import { CliError } from '../errors.js';
import { outputSuccess } from '../output.js';
import { formatArtifactCreated } from '../formatters.js';
import { getFrontendUrl } from '../config.js';
import { addHomeFields, describedFields } from './publish.js';

export async function upload(filePath: string, options: { title?: string; description?: string; parent?: string; context?: string; refs?: string; dryRun?: boolean; team?: string; folder?: string; publicAsset?: boolean; visibility?: string; workspaceId?: string }): Promise<void> {
  assertWorkspaceCreationScope(options);
  const absPath = path.resolve(filePath);
  if (!fs.existsSync(absPath)) {
    throw new CliError('FILE_NOT_FOUND', `File not found: ${absPath}`);
  }

  const mimeType = mime.lookup(absPath) || 'application/octet-stream';
  const title = options.title || path.basename(absPath);
  const size = fs.statSync(absPath).size;

  if (options.dryRun) {
    outputSuccess({ dryRun: true, action: 'would upload', file: absPath, title, mimeType, size }, formatArtifactCreated);
    return;
  }

  const { client, config } = requireAuthClient();

  const form = new FormData();
  form.append('file', fs.createReadStream(absPath));
  form.append('title', title);
  // An empty description is not sent: it would store nothing.
  if (options.description) form.append('description', options.description);

  if (options.parent) form.append('parentArtifactId', options.parent);
  if (options.context) form.append('creatorContext', options.context);
  if (options.refs) form.append('inputReferences', JSON.stringify(options.refs.split(',').map((r) => r.trim())));
  // Array fields travel as JSON text in a form; the same home rules as publish (`addHomeFields`).
  const home: Record<string, unknown> = {};
  addHomeFields(home, options);
  if (home.teams) form.append('teams', JSON.stringify(home.teams));
  if (home.folder) form.append('folder', home.folder as string);
  if (home.team) form.append('team', home.team as string);
  if (options.workspaceId) form.append('workspaceId', options.workspaceId);
  // Public-asset uploads land in a public bucket and get a direct CDN URL
  // (data.publicUrl). A public asset can't be private, so pass a non-private
  // visibility (defaults to `public` when --public-asset is set without one).
  if (options.publicAsset) {
    form.append('publicAsset', 'true');
    form.append('visibility', options.visibility ?? 'public');
  } else if (options.visibility) {
    form.append('visibility', options.visibility);
  }

  const { data } = await client.post('/v0/artifacts', form, {
    headers: form.getHeaders(),
    maxContentLength: Infinity,
    maxBodyLength: Infinity,
  });

  const url = data.data.url || `${getFrontendUrl(config)}/s/${data.data.id}`;
  outputSuccess({
    id: data.data.id,
    url,
    rawUrl: data.data.rawUrl ?? null,
    title: data.data.title,
    ...describedFields(data.data),
    type: data.data.type,
    mimeType: data.data.mimeType,
    currentVersionId: data.data.currentVersionId,
    ...(data.data.workspaceId ? { workspaceId: data.data.workspaceId, workspaceRevision: data.data.workspaceRevision } : {}),
    ...(data.data.publicUrl ? { publicUrl: data.data.publicUrl } : {}),
    ...(data.data.hints ? { hints: data.data.hints } : {}),
  }, formatArtifactCreated);
}
