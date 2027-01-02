import type { TaskFailureHow } from './errors.js';
import { loadTeams } from './teams.js';
import { ACCOUNT_DECIDED_SCAN, ACCOUNT_DECIDED_WINDOW_DAYS } from './errors.js';

export type Formatter = (data: Record<string, unknown>) => string;

/**
 * The human-mode rendering of a reply with no formatter of its own (`outputSuccess`): one
 * `Key: value` line per field, keys as sent; nested objects indented two spaces, arrays one `- `
 * item per line, null as `—`, an empty list or object as `(none)`. Nothing is cut: agents pipe ids
 * and URLs into the next command. A top-level `hints` is left out: `outputSuccess` prints write
 * hints on stderr.
 */
export function formatReadable(data: unknown): string {
  if (Array.isArray(data)) return data.length ? readableItems(data, '').join('\n') : '(none)';
  if (isPlainObject(data)) {
    const { hints: _hints, ...fields } = data;
    const lines = readableFields(fields, '');
    return lines.length ? lines.join('\n') : '(none)';
  }
  return readableScalar(data, '  ');
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A leaf value; a multi-line text keeps its lines, each continued at `continued`. */
function readableScalar(value: unknown, continued: string): string {
  if (value === null || value === undefined) return '—';
  return String(value).replace(/\n/g, `\n${continued}`);
}

/** An empty list, or an object with no field JSON would send (every one undefined, or none). */
function isEmptyNode(value: unknown): boolean {
  return Array.isArray(value) ? value.length === 0 : isPlainObject(value) && Object.values(value).every((field) => field === undefined);
}

/** An object's fields at `indent`; a field JSON would drop (undefined) is left out as JSON leaves it. */
function readableFields(object: Record<string, unknown>, indent: string): string[] {
  return Object.entries(object).flatMap(([key, value]) => {
    if (value === undefined) return [];
    if (isEmptyNode(value)) return [`${indent}${key}: (none)`];
    if (Array.isArray(value)) return [`${indent}${key}:`, ...readableItems(value, `${indent}  `)];
    if (isPlainObject(value)) return [`${indent}${key}:`, ...readableFields(value, `${indent}  `)];
    return [`${indent}${key}: ${readableScalar(value, `${indent}  `)}`];
  });
}

/** A list's items at `indent`, each after `- `; an object item's fields line up under its first. */
function readableItems(items: unknown[], indent: string): string[] {
  return items.flatMap((item) => {
    if (isEmptyNode(item)) return [`${indent}- (none)`];
    const inner = `${indent}  `;
    if (!Array.isArray(item) && !isPlainObject(item)) return [`${indent}- ${readableScalar(item, inner)}`];
    const [first, ...rest] = Array.isArray(item) ? readableItems(item, inner) : readableFields(item, inner);
    return [`${indent}- ${first!.slice(inner.length)}`, ...rest];
  });
}

// Null-safe wrapper over the (hoisted) numeric formatBytes below.
function fmtSize(n: unknown): string {
  const bytes = typeof n === 'number' ? n : Number(n);
  return Number.isFinite(bytes) ? formatBytes(bytes) : '?';
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The version a fork copied (self-describing responses M4): `Forked from: <artifactId> v<n> (<versionId>)`.
 * Only the server's shape prints (an artifact id and a whole version from 1); the version id only when it
 * is one (null for some older forks). Anything else (a legacy `{ assetId }`, a string) prints nothing.
 */
function forkSourceLine(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null;
  const { artifactId, versionId, version } = value as Record<string, unknown>;
  if (typeof artifactId !== 'string' || !artifactId || typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1) return null;
  return `  Forked from: ${artifactId} v${version}${typeof versionId === 'string' && UUID.test(versionId) ? ` (${versionId})` : ''}`;
}

/**
 * How a file is labelled (file names plan M5): its name, else its title (an old file the server has not
 * named yet, or an older server), else `Untitled`, as the server's reads label it (`shownName`). A field
 * that labels a task, folder, list or file under one `title` key (trash entries, change subjects) reads
 * the same way: the server puts a file's name there.
 */
export function fileLabel(file: { name?: unknown; title?: unknown } | null | undefined): string {
  if (typeof file?.name === 'string' && file.name) return terminalText(file.name);
  if (typeof file?.title === 'string' && file.title) return terminalText(file.title);
  return 'Untitled';
}

/**
 * A write Tokenrip named otherwise than asked, because a live file of the folder held the name
 * (`numbered: { asked, heldBy }`, the holder by id): `Named <name> (<asked> is taken by <heldBy>)`.
 * Nothing for a receipt without one, or with another shape.
 */
function numberedLine(name: unknown, numbered: unknown): string | null {
  if (!numbered || typeof numbered !== 'object' || typeof name !== 'string') return null;
  const { asked, heldBy } = numbered as Record<string, unknown>;
  if (typeof asked !== 'string' || typeof heldBy !== 'string') return null;
  return `Named ${name} (${asked} is taken by ${heldBy})`;
}

export const formatArtifactCreated: Formatter = (data) => {
  const lines = [`Created: ${fileLabel(data)}`];
  const named = numberedLine(data.name, data.numbered);
  if (named) lines.push(`  ${named}`);
  // The artifact's id, and its alias so a caller that just set one can confirm it.
  if (data.id) lines.push(`  ID:      ${data.id}`);
  if (data.alias) lines.push(`  Alias:   ${data.alias}`);
  // Its description's first line as the server cut it (`rip artifact get` prints it whole).
  if (data.description) lines.push(`  Desc:    ${data.description}${data.descriptionCut ? ' …' : ''}`);
  if (data.url) lines.push(`  URL:     ${data.url}`);
  if (data.rawUrl) lines.push(`  Raw:     ${data.rawUrl}`);
  if (data.publicUrl) lines.push(`  Public:  ${data.publicUrl}`);
  if (data.type) lines.push(`  Type:    ${data.type}`);
  if (data.mimeType) lines.push(`  MIME:    ${data.mimeType}`);
  if (data.currentVersionId) lines.push(`  Version: ${data.currentVersionId}`);
  const source = forkSourceLine(data.forkedFrom);
  if (source) lines.push(source);
  if (data.workspaceId) {
    lines.push(`  Workspace: ${data.workspaceId}`);
    if (data.workspaceRevision) lines.push(`  Revision: ${data.workspaceRevision}`);
  }
  // Publish, upload and fork (links plan L6): the save's receipt, then what the new name matched.
  lines.push(...contentLinksLines(data.contentLinks), ...linksMatchedLines(data.linksMatched));
  return lines.join('\n');
};

export const formatArtifactPatched: Formatter = (data) => {
  const lines = [`Patched: ${data.id}`];
  if (data.name) lines.push(`  Name:       ${data.name}`);
  // A move (`rip artifact move` patches the folder) Tokenrip numbered.
  const named = numberedLine(data.name, data.numbered);
  if (named) lines.push(`  ${named}`);
  if (data.title) lines.push(`  Title:      ${data.title}`);
  if (data.description) lines.push(`  Desc:       ${data.description}`);
  if (data.alias) lines.push(`  Alias:      ${data.alias}`);
  if (data.url) lines.push(`  URL:        ${data.url}`);
  // `link` = anyone with the URL can read it.
  if (data.visibility) lines.push(`  Visibility: ${data.visibility}`);
  if (data.metadata) lines.push(`  Metadata:   ${JSON.stringify(data.metadata)}`);
  if (data.updatedAt) lines.push(`  Updated:    ${data.updatedAt}`);
  // A rename or move that made a waited name findable (links plan L6).
  lines.push(...linksMatchedLines(data.linksMatched));
  return lines.join('\n');
};

/**
 * `rip artifact list` — one row per file: its type, its importance when the page holds an assessed file
 * (file assessments and cleanup plan M12: Tokenrip's level, `-` for a file with none, the count line
 * naming the column), name, id and alias, then its URL and its description's first line, or Tokenrip's
 * summary for a file with no description. `note` is what the reply says beside its rows (an empty
 * importance-filtered page in a workspace with no assessment), printed last.
 */
export function formatArtifactList(data: unknown, note?: unknown): string {
  const artifacts = data as Record<string, unknown>[];
  const noteLine = note && typeof note === 'object' && typeof (note as { message?: unknown }).message === 'string'
    ? [(note as { message: string }).message] : [];
  if (!Array.isArray(artifacts) || artifacts.length === 0) {
    return ['No artifacts found.', ...noteLine].join('\n');
  }
  const assessed = artifacts.some((a) => typeof a.importance === 'string');
  const lines = [assessed
    ? `${artifacts.length} artifact(s); the column after the type is Tokenrip's importance (- not assessed):\n`
    : `${artifacts.length} artifact(s):\n`];
  for (const a of artifacts) {
    const title = fileLabel(a);
    const type = a.type || '';
    const id = a.id || '';
    const aliasLabel = a.alias ? `  alias: ${a.alias}` : '';
    const importance = assessed ? `${String(typeof a.importance === 'string' ? a.importance : '-').padEnd(6)} ` : '';
    const stale = a.outOfDate === true ? '  (assessment out of date)' : '';
    lines.push(`  ${type.toString().padEnd(10)} ${importance}${title}  (${id})${aliasLabel}${stale}`);
    if (a.url) lines.push(`             ${a.url}`);
    // Its description's first line as the server cut it, with `…` when part was left out; with none, Tokenrip's summary.
    if (a.description) lines.push(`             ${a.description}${a.descriptionCut ? ' …' : ''}`);
    else if (typeof a.summary === 'string') lines.push(`             Tokenrip's summary: ${a.summary}`);
  }
  lines.push(...noteLine);
  return lines.join('\n');
}

const PLAN_LABEL: Record<string, string> = { free: 'Free', pro: 'Pro', power: 'Power', enterprise: 'Enterprise' };

/** "860 MB of 1 GB (86%)", or "7.94 GB (no limit)". Floored, so a payer under its limit never reads 100%. */
function usedAgainstLimit(usedBytes: unknown, limitBytes: unknown): string {
  const used = Number(usedBytes);
  if (limitBytes === null || limitBytes === undefined) return `${formatDecimalBytes(used)} (no limit)`;
  const limit = Number(limitBytes);
  const percent = (used * 100) / limit; // multiplied first, so a whole percent floors exactly
  return `${formatDecimalBytes(used)} of ${formatDecimalBytes(limit)} (${used > 0 && percent < 1 ? '<1' : Math.floor(percent)}%)`;
}

/**
 * Load's storage block (the owner side only): one line, then the server's notice to relay near the
 * limit. Nothing without a block (a guest, or an older server).
 */
function loadStorageLines(storage: Record<string, any> | undefined): string[] {
  if (!storage?.payer) return [];
  const payer = storage.payer as Record<string, any>;
  const lines = [`Storage:   ${formatDecimalBytes(Number(storage.workspaceBytes))} in this workspace; ${payer.kind === 'team' ? 'the team' : "the owner's account"} on the ${PLAN_LABEL[payer.plan] ?? String(payer.plan)} plan uses ${usedAgainstLimit(payer.usedBytes, payer.limitBytes)}`];
  if (storage.notice) lines.push(`  ${storage.notice}`);
  return lines;
}

/** "1,240 of 2,500 (49%)", or "1,240 (no limit)". Floored, so a payer under its limit never reads 100%. */
function actionsAgainstLimit(used: unknown, limit: unknown): string {
  const count = Number(used);
  if (limit === null || limit === undefined) return `${count.toLocaleString('en-US')} (no limit)`;
  const allowance = Number(limit);
  const percent = (count * 100) / allowance; // multiplied first, so a whole percent floors exactly
  return `${count.toLocaleString('en-US')} of ${allowance.toLocaleString('en-US')} (${count > 0 && percent < 1 ? '<1' : Math.floor(percent)}%)`;
}

const RESET_DAY = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });

/**
 * Load's actions block (the owner side only): one line, then the server's sentence to relay near
 * the limit. Nothing without a block (a guest, or an older server).
 */
function loadActionsLines(actions: Record<string, any> | undefined): string[] {
  if (!actions?.payer) return [];
  const payer = actions.payer as Record<string, any>;
  const lines = [`Actions:   ${actionsAgainstLimit(payer.used, payer.limit)} this month; ${payer.kind === 'team' ? 'the team' : "the owner's account"} on the ${PLAN_LABEL[payer.plan] ?? String(payer.plan)} plan; resets ${RESET_DAY.format(new Date(actions.resetsAt))}`];
  if (actions.notice) lines.push(`  ${actions.notice}`);
  return lines;
}

/** `rip actions`: the payer, this month's count against its limit, the reset in UTC, then each workspace in full. */
export const formatActionsUsage: Formatter = (data) => {
  const d = data as Record<string, any>;
  const payer = d.payer as { kind: string; id: string; name: string | null };
  const plan = PLAN_LABEL[d.plan] ?? String(d.plan);
  const who = payer.name ? `${payer.name} (${payer.kind} ${payer.id})` : `${payer.kind} ${payer.id}`;
  const lines = [`Actions for ${who}, ${plan} plan`, `  Used ${actionsAgainstLimit(d.used, d.limit)} this month`, `  Resets ${RESET_DAY.format(new Date(d.resetsAt))} (UTC)`];
  if (d.mode === 'enforce' && d.limit !== null && d.limit !== undefined && d.used >= d.limit) {
    lines.push('  Agents are paused until then; a person can still make changes in the browser.');
  }
  lines.push('');
  const workspaces = (d.workspaces ?? []) as Array<{
    id: string | null; name: string | null; actions: number;
    agents?: Array<{ agent: TaskPrincipalView; actions: number }>; unattributed?: number;
  }>;
  if (workspaces.length === 0) lines.push('Workspaces: none');
  else {
    lines.push('Workspaces:');
    for (const w of workspaces) {
      lines.push(`  ${w.actions.toLocaleString('en-US')}  ${w.id === null ? '(purged workspaces)' : `${w.name}  (${w.id})`}`);
      // Each agent's count, then what no agent is recorded for (a server from before per-agent counts sends neither).
      for (const row of w.agents ?? []) lines.push(`      ${row.actions.toLocaleString('en-US')}  ${principalLine(row.agent)}`);
      if (w.agents?.length && w.unattributed) lines.push(`      ${w.unattributed.toLocaleString('en-US')}  no agent recorded`);
    }
  }
  return lines.join('\n');
};

/** `rip feedback`: the note was accepted (queued), not yet delivered; the team answers by email. */
export const formatFeedbackSent: Formatter = () =>
  'Your note is on its way to the Tokenrip team. They may reply to the email on your account.';

/** `rip storage`: the payer, used against the plan's limit, where the bytes are, then the largest artifacts in full. */
export const formatStorageUsage: Formatter = (data) => {
  const d = data as Record<string, any>;
  const payer = d.payer as { kind: string; id: string; name: string | null };
  const plan = PLAN_LABEL[d.plan] ?? String(d.plan);
  const who = payer.name ? `${payer.name} (${payer.kind} ${payer.id})` : `${payer.kind} ${payer.id}`;
  const lines = [`Storage for ${who}, ${plan} plan`, `  Used ${usedAgainstLimit(d.usedBytes, d.limitBytes)}`, ''];

  const workspaces = (d.workspaces ?? []) as Array<{ id: string; name: string; bytes: number }>;
  if (workspaces.length === 0) lines.push('Workspaces: none');
  else {
    lines.push('Workspaces:');
    for (const w of workspaces) lines.push(`  ${formatDecimalBytes(w.bytes)}  ${w.name}  (${w.id})`);
  }
  lines.push(`Standalone artifacts: ${formatDecimalBytes(Number(d.standaloneBytes))}`);
  // Long text counts too (an older server sends no textBytes).
  if (typeof d.textBytes === 'number') lines.push(`Text: ${formatDecimalBytes(d.textBytes)} (task briefs, results, drafts, instructions, descriptions)`);
  // A part of the numbers above, not one beside them (an older server sends no keptForATimeBytes).
  if (d.keptForATimeBytes > 0) lines.push(`Copies kept for a time: ${formatDecimalBytes(d.keptForATimeBytes)} of what is used (they refuse no write; past the limit the oldest go)`);
  // The trash counts until it is emptied (an older server sends no trashBytes). It is in two places:
  // the payer's own trash (an account's standalone files, folders and workspaces; a team's
  // folders and workspaces), and each live workspace's trash, which holds the files deleted inside it.
  if (typeof d.trashBytes === 'number') {
    lines.push(`Trash: ${formatDecimalBytes(d.trashBytes)}${d.trashBytes > 0 ? ' (counts until emptied)' : ''}`);
    if (d.trashBytes > 0) {
      lines.push(`  Empty it: rip trash purge --all${payer.kind === 'team' ? ` --team ${payer.id}` : ''}`);
      lines.push("  Files deleted inside a workspace are in that workspace's trash: rip trash purge --all --workspace-id <id>");
    }
  }
  lines.push('');

  const largest = (d.largest ?? []) as Array<Record<string, any>>;
  if (largest.length === 0) {
    lines.push('Largest artifacts: none');
    return lines.join('\n');
  }
  lines.push('Largest artifacts:');
  for (const a of largest) {
    const home = a.workspaceId ? `; workspace ${a.workspaceId}, revision ${a.workspaceRevision}` : '';
    lines.push(`  ${formatDecimalBytes(a.currentBytes + a.historyBytes)}  ${a.type}  ${fileLabel(a)}  (${a.id})`);
    lines.push(`    current ${formatDecimalBytes(a.currentBytes)}, history ${formatDecimalBytes(a.historyBytes)}, ${a.versionCount} version${a.versionCount === 1 ? '' : 's'}${home}`);
    if (a.url) lines.push(`    ${a.url}`);
  }
  lines.push('', `Free space: delete old versions (rip artifact prune-versions), or delete files and empty the trash (rip trash purge --all${payer.kind === 'team' ? ` --team ${payer.id}` : ''}, and --workspace-id <id> for a workspace's). To make room Tokenrip deletes only copies it kept for a time; a file whose history keeps versions stores each one whole.`);
  return lines.join('\n');
};

export const formatVersionCreated: Formatter = (data) => {
  const lines = [data.unchanged
    ? `Content unchanged: version ${data.version} already holds it, so no version was made`
    : `Version ${data.version || '?'} published`];
  if (data.url) lines.push(`  URL:         ${data.url}`);
  if (data.rawUrl) lines.push(`  Raw:         ${data.rawUrl}`);
  if (data.id) lines.push(`  Version ID:  ${data.id}`);
  if (data.artifactId) lines.push(`  Artifact ID: ${data.artifactId}`);
  if (data.description) lines.push(`  Description: ${data.description}`);
  // Update and append (links plan L6): the save's receipt; an update's rename, what its name matched.
  lines.push(...contentLinksLines(data.contentLinks), ...linksMatchedLines(data.linksMatched));
  return lines.join('\n');
};

export const formatVersionDeleted: Formatter = (data) => `Deleted version ${data.versionId}`;

/** A `--dry-run` (complete refusals design § 5.7): that nothing was sent, then its `action` (`would …`) and what it would send. */
export const formatDryRun: Formatter = ({ dryRun: _dryRun, action, ...fields }) =>
  `Dry run: nothing was sent.\n${String(action).replace(/^w/, 'W')}:\n${formatReadable(fields)}`;

export const formatVersionsPruned: Formatter = (data) => {
  const removed = Number(data.removed);
  const remaining = Number(data.versionCount);
  const inUse = Number(data.keptInUse ?? 0);
  const kept = `${remaining} version${remaining === 1 ? '' : 's'} left${inUse > 0 ? `; ${inUse} kept: held by open work, or replaced text still kept` : ''}`;
  if (removed === 0) return `No old versions to delete from artifact ${data.artifactId} (${kept})`;
  return `Deleted ${removed} old version${removed === 1 ? '' : 's'} from artifact ${data.artifactId}, freeing ${formatDecimalBytes(Number(data.freedBytes))} (${kept})`;
};

export const formatConfigSaved: Formatter = (data) => {
  return data.message as string || 'Configuration saved.';
};

export const formatAuthKey: Formatter = (data) => {
  const lines = [data.message as string || 'API key created.'];
  if (data.keyName) lines.push(`  Name: ${data.keyName}`);
  if (data.apiKey) lines.push(`  Key:  ${data.apiKey}`);
  if (data.note) lines.push(`  ${data.note}`);
  return lines.join('\n');
};

/**
 * `rip activity` — the server already rendered each row's sentence, so this only
 * groups them under day headers. Grouping is what makes a long feed scannable;
 * re-deriving the sentence client-side would mean two vocabularies to keep in
 * step, so `text` is printed verbatim, with what the change came through after it.
 */
export const formatActivity: Formatter = (data) => {
  const events = ((data as any).events ?? []) as Array<{
    createdAt: string;
    text: string;
    subject?: { type?: string; id?: string | null };
    through?: ThroughView;
  }>;
  if (events.length === 0) return 'No activity.';

  const lines: string[] = [];
  let day: string | null = null;
  for (const e of events) {
    // Rows arrive newest-first, so a change of day is always a new header.
    const d = e.createdAt.slice(0, 10);
    if (d !== day) {
      if (day !== null) lines.push('');
      lines.push(d);
      day = d;
    }
    // The sentence names the thing; the id is what you paste into the next command
    // (`--subject <id>`). Whole, never a prefix — see CLAUDE.md §Output correctness.
    // An artifact purged forever has no id: its sentence still names it by title.
    const ref = e.subject?.type && e.subject?.id ? `  ${e.subject.type} ${e.subject.id}` : '';
    // The sentence can name free text a member chose (a playbook's name): cleaned for the terminal, on one line.
    lines.push(`  ${terminalText(String(e.text))}${throughWords(e.through)}${ref}`);
  }

  const next = (data as any).nextCursor;
  if (next) {
    lines.push('');
    lines.push(`More: rerun with --cursor ${next}`);
  }
  return lines.join('\n');
};

export const formatConfigShow: Formatter = (data) => {
  const lines = ['Configuration:'];
  if (data.apiUrl) lines.push(`  API URL:       ${data.apiUrl}`);
  if (data.frontendUrl) lines.push(`  Frontend:      ${data.frontendUrl}`);
  if (data.apiKey) lines.push(`  API Key:       ${data.apiKey}`);
  if (data.outputFormat) lines.push(`  Output format: ${data.outputFormat}`);
  if (data.configFile) lines.push(`  Config file:   ${data.configFile}`);
  return lines.join('\n');
};

export const formatArtifactDownloaded: Formatter = (data) => {
  const lines = [`Downloaded: ${data.file}`];
  if (data.sizeBytes) lines.push(`  Size: ${formatBytes(data.sizeBytes as number)}`);
  if (data.mimeType) lines.push(`  MIME: ${data.mimeType}`);
  return lines.join('\n');
};

/** A task that uses a file, as a member's artifact read lists it (workspace work surface phase 2, D9). */
interface ArtifactTaskView {
  id: string;
  title: string;
  status: string;
  /** It is stopped: To do, and no agent works on it until a person continues it. Older servers send none. */
  stopped?: boolean;
  made: boolean;
  result: boolean;
}

/** What a task is to a file: made here, result (both when both), or uses. */
function taskRelationship(task: ArtifactTaskView): string {
  if (task.made) return task.result ? 'made here · result' : 'made here';
  return task.result ? 'result' : 'uses';
}

/**
 * The tasks that use a file: the total, then one line per listed task (open first in queue order, then
 * finished, latest first, as the server sends them), then how many more. `made` and `result` read as in
 * `rip task show`: a made file that is also a result says both. None for an outsider or a standalone file.
 */
function artifactTaskLines(tasks: ArtifactTaskView[] | undefined, total: number | undefined): string[] {
  if (!Array.isArray(tasks) || tasks.length === 0) return [];
  const count = total ?? tasks.length;
  const lines = [`  Tasks:       ${count}`, ...tasks.map((task) => `    ${task.status}${task.stopped ? ' (stopped)' : ''} · ${taskRelationship(task)} · ${task.title} (${task.id})`)];
  if (count > tasks.length) lines.push(`    … and ${count - tasks.length} more`);
  return lines;
}

/**
 * Tokenrip's assessment of a workspace file, as a member's read carries it (file assessments and cleanup
 * plan M8): `readBytes` and `fileBytes` only when it read part of the file.
 */
interface FileAssessmentView {
  importance: string;
  reason: string;
  summary: string;
  assessedAt: string;
  usedGuide: boolean;
  outOfDate: boolean;
  readBytes?: number;
  fileBytes?: number;
}

/** A person kept the file from an approved cleanup list: who and when. */
interface FileKeptView {
  by: { id: string; alias: string | null };
  at: string;
}

/**
 * A file size as the server's cleanup list says it (`sizeWords`, apps/backend/src/api/service/cleanup-list.ts):
 * bytes under 1 KB, then binary KB, MB, GB, TB with one decimal under 10 and whole numbers from 10
 * (`1 byte`, `1.5 KB`, `24 KB`, `1.4 MB`).
 */
function fileSizeWords(bytes: number): string {
  if (bytes < 1024) return `${bytes} ${bytes === 1 ? 'byte' : 'bytes'}`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value < 10 ? Math.round(value * 10) / 10 : Math.round(value)} ${units[unit]}`;
}

/**
 * The assessment and the keep (file assessments and cleanup design § 5.10, § 5.11): the level with when
 * Tokenrip made it and what limits it (made without a guide; out of date, the file changed since; made
 * from the first part of a long file), the reason and the summary under it; then who kept the file from
 * a cleanup list. None when the read carries neither (no assessment, an outsider, an older server).
 */
function assessmentLines(assessment: FileAssessmentView | null | undefined, kept: FileKeptView | null | undefined): string[] {
  const lines: string[] = [];
  if (assessment && typeof assessment === 'object') {
    const notes = [`Tokenrip's assessment, ${assessment.assessedAt}`];
    if (assessment.usedGuide === false) notes.push('without a guide');
    if (assessment.outOfDate) notes.push('out of date, the file changed since');
    if (typeof assessment.readBytes === 'number' && typeof assessment.fileBytes === 'number') {
      notes.push(`from the first ${fileSizeWords(assessment.readBytes)} of ${fileSizeWords(assessment.fileBytes)}`);
    }
    lines.push(`  Importance:  ${assessment.importance} (${notes.join('; ')})`, `    Reason:    ${assessment.reason}`, `    Summary:   ${assessment.summary}`);
  }
  if (kept && typeof kept === 'object') lines.push(`  Kept:        by ${accountName(kept.by ?? {})} at ${kept.at}, from a cleanup list: never suggested again`);
  return lines;
}

export const formatArtifactMetadata: Formatter = (data) => {
  // Its name labels it; its title is the headline of its page and share preview, when it has one.
  const lines = [fileLabel(data)];
  if (data.name) lines.push(`  Name:        ${data.name}`);
  if (data.title) lines.push(`  Title:       ${data.title}`);
  if (data.id) lines.push(`  ID:          ${data.id}`);
  if (data.url) lines.push(`  URL:         ${data.url}`);
  if (data.rawUrl) lines.push(`  Raw:         ${data.rawUrl}`);
  if (data.type) lines.push(`  Type:        ${data.type}`);
  if (data.mimeType) lines.push(`  MIME:        ${data.mimeType}`);
  if (data.description) lines.push(`  Description: ${data.description}`);
  if (data.versionCount !== undefined) lines.push(`  Versions:    ${data.versionCount} (rip artifact versions ${data.id})`);
  // The version a safe update names (`--expected-version-id`); none before the first version.
  if (data.currentVersionId) {
    const number = typeof data.currentVersionNumber === 'number' ? `v${data.currentVersionNumber} ` : '';
    lines.push(`  Current:     ${number}${data.currentVersionId}`);
  }
  // A member's read of a workspace file; a standalone file, or an outsider's read, has none. Its
  // revision is what --expected-workspace-revision takes.
  if (data.workspaceId) lines.push(`  Workspace:   ${data.workspaceId}`);
  if (data.workspaceId && data.workspaceRevision !== undefined && data.workspaceRevision !== null) lines.push(`  Workspace revision: ${data.workspaceRevision}`);
  if (data.creatorContext) lines.push(`  Context:     ${data.creatorContext}`);
  if (data.visibility) lines.push(`  Visibility:  ${data.visibility}`);
  // What its next whole-file update keeps, and where that comes from; none for an outsider.
  const history = data.history as { value: unknown; from: string } | null | undefined;
  if (history) lines.push(`  History:     ${historyWords(history.value)} (${HISTORY_SOURCE[history.from] ?? history.from})`);

  const folder = data.folder as { slug: string; teamSlug?: string } | null | undefined;
  if (folder) {
    const folderLabel = folder.teamSlug ? `${folder.slug} (team: ${folder.teamSlug})` : folder.slug;
    lines.push(`  Folder:      ${folderLabel}`);
  }
  lines.push(...artifactTaskLines(data.tasks as ArtifactTaskView[] | undefined, data.tasksTotal as number | undefined));
  lines.push(...assessmentLines(data.assessment as FileAssessmentView | null | undefined, data.kept as FileKeptView | null | undefined));

  const teams = data.teams as string[] | undefined;
  if (Array.isArray(teams) && teams.length > 0) lines.push(`  Teams:       ${teams.join(', ')}`);
  // What the reader may do, when the reply says; a workspace artifact's editors are its members.
  if (typeof data.canEdit === 'boolean') {
    lines.push(`  Modifiable:  ${data.canEdit ? 'yes' : 'no'}${data.access ? ` (your access: ${data.access})` : ''}`);
  } else if (!data.workspaceId) {
    lines.push(`  Modifiable:  ${Array.isArray(teams) && teams.length > 0 ? 'all team members' : 'owner only'}`);
  }

  if (data.createdAt) lines.push(`  Created:     ${data.createdAt}`);
  if (data.updatedAt) lines.push(`  Updated:     ${data.updatedAt}`);
  // When its content was last read (it moves at most once an hour); none before the first read.
  if (data.lastReadAt) lines.push(`  Last read:   ${data.lastReadAt}`);
  // The current version's links as this reader may see them (links plan L6).
  lines.push(...contentLinksLines(data.contentLinks));
  return lines.join('\n');
};

/**
 * A text as one short part of a row: its words while they fit in `max` characters, then ` …` when any was left
 * out, apart from what precedes it so it never reads as part of a URL or an id. A word is cut only when it is
 * longer than `max` by itself, as a text written without spaces is, and never inside an unbroken run of plain
 * ASCII characters, which may be an address, an id or a hash: the cut falls at the run's start, or after the run
 * when it opens the row.
 */
function shortWords(text: string, max: number): string {
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const before = line ? `${line} ` : '';
    const room = max - [...before].length;
    if ([...word].length > room) {
      let kept = '';
      // Each run of plain characters whole, every other character by itself.
      for (const piece of [...word].length > max ? word.match(/[!-~]+|[^!-~]/gu) ?? [] : []) {
        if ((line || kept) && [...kept, ...piece].length > room) break;
        kept += piece;
      }
      if (kept !== word) return `${kept ? `${before}${kept}` : line} …`;
    }
    line = `${before}${word}`;
  }
  return line;
}

/**
 * A long text as one list line (agent call friction plan M5: a version description holds up to 64,000
 * characters): its line breaks as spaces, its first 280 characters (code points) cut at a word break
 * in their second half, `…` when anything was left out, as the server's lists cut (`cutForList`). The
 * single read prints it whole.
 */
export function listLine(text: string, max = 280): string {
  const points = [...text.replace(/\s*\n\s*/g, ' ')];
  if (points.length <= max) return points.join('');
  let end = max;
  for (let index = max; index > max / 2; index--) {
    if (/\s/u.test(points[index] ?? '')) { end = index; break; }
  }
  return `${points.slice(0, end).join('').trimEnd()}…`;
}

/** Why a replaced version is there, and until when, as the server says it (`kept`): after "is" or after what replaced it. Null: it is gone. */
function keptWords(kept: { why?: string; until?: string | null } | null): string {
  if (!kept) return 'no longer kept';
  if (kept.until) return `kept until ${kept.until}`;
  if (kept.why === 'held') return 'kept while work that is not done needs it';
  return kept.why === 'history' ? "in the file's history" : 'kept with no end date';
}

/** What a listed version says of a finished task that wrote it: which task, where the reader may read it, and whose work it was. */
function sourceNote(version: Record<string, unknown>): string {
  const task = version.task as { id: string; title: string } | null | undefined;
  if (task === undefined) return '';
  const work = version.workBy ? `, work by ${principalWho(version.workBy as TaskPrincipalView)}` : '';
  return `  from ${task ? `the task ${terminalText(task.title)} (${task.id})` : 'a task you cannot read, or that is gone'}${work}`;
}

/** What a listed version says when it is replaced text that is kept: until when, and which version replaced it. */
function keptNote(version: Record<string, unknown>): string {
  const kept = version.kept as { why?: string; until?: string | null } | undefined;
  if (!kept) return '';
  const by = version.replacedBy as { version?: number } | undefined;
  return `  (${by?.version ? `replaced by v${by.version}, ` : ''}${keptWords(kept)})`;
}

export const formatVersionList: Formatter = (data) => {
  const versions = data as unknown as Record<string, unknown>[];
  if (!Array.isArray(versions) || versions.length === 0) {
    return 'No versions found.';
  }
  const lines = [`${versions.length} version(s):\n`];
  for (const v of versions) {
    const label = v.description ? ` "${listLine(String(v.description))}"` : '';
    const size = v.sizeBytes ? ` ${formatBytes(v.sizeBytes as number)}` : '';
    const creator = v.createdByAlias ? ` @${v.createdByAlias}` : '';
    const tag = v.createdByTag ? ` [${v.createdByTag}]` : '';
    lines.push(`  v${v.version}  ${v.id}${creator}${tag}${label}${size}  ${v.createdAt}${sourceNote(v)}${keptNote(v)}`);
  }
  return lines.join('\n');
};

export const formatVersionMetadata: Formatter = (data) => {
  const lines = [`Version ${data.version}`];
  if (data.id) lines.push(`  ID:       ${data.id}`);
  if (data.description) lines.push(`  Description: ${data.description}`);
  if (data.mimeType) lines.push(`  MIME:     ${data.mimeType}`);
  if (data.sizeBytes) lines.push(`  Size:     ${formatBytes(data.sizeBytes as number)}`);
  if (data.createdAt) lines.push(`  Created:  ${data.createdAt}`);
  // This version's links as this reader may see them (links plan L6).
  lines.push(...contentLinksLines(data.contentLinks));
  return lines.join('\n');
};

/**
 * Where an agent works, or what a key was approved for, as the list, create and whoami send either. Read-only names first, then
 * read-and-write, each in the server's order. An empty limited list names no workspace.
 */
function keyAccessLine(access: unknown): string {
  if (!access || typeof access !== 'object') return '';
  const view = access as { mode?: unknown; workspaces?: unknown };
  if (view.mode === 'all') return 'All workspaces';
  if (view.mode !== 'limited') return '';
  const read: string[] = [];
  const write: string[] = [];
  for (const entry of Array.isArray(view.workspaces) ? view.workspaces : []) {
    if (!entry || typeof entry !== 'object') continue;
    const workspace = entry as { name?: unknown; level?: unknown };
    if (typeof workspace.name !== 'string' || workspace.name.length === 0) continue;
    if (workspace.level === 'read') read.push(workspace.name);
    else if (workspace.level === 'write') write.push(workspace.name);
  }
  if (read.length === 0 && write.length === 0) return 'Limited to no workspaces';
  const parts: string[] = [];
  if (read.length > 0) parts.push(`Read only: ${read.join(', ')}`);
  if (write.length > 0) parts.push(`Read and write: ${write.join(', ')}`);
  return parts.join(' · ');
}

/**
 * `Key: <name> · <where the agent works>` when whoami carried the calling key, and `Approved: <what the key was approved for>`
 * when it carried that too: none for a launch, which has no key, and none from a server that does not send it.
 */
function whoamiKeyLines(key: unknown): string[] {
  if (!key || typeof key !== 'object') return [];
  const { name, access, approved_for: approvedFor } = key as { name?: unknown; access?: unknown; approved_for?: unknown };
  const shown = typeof name === 'string' ? name : '';
  const [accessText, approvedText] = [keyAccessLine(access), keyAccessLine(approvedFor)];
  return [
    ...(shown || accessText ? [`  Key:         ${accessText ? `${shown} · ${accessText}` : shown}`] : []),
    ...(approvedText ? [`  Approved:    ${approvedText}`] : []),
  ];
}

/**
 * The agent this CLI acts as, as whoami says it (persistent agents plan M11): the agent and its settings, the key this call came through
 * and what it was approved for, or the launch, which has none, then where this call may work and what is kept of the agent. None from a
 * server that does not name the agent: its key's lines ({@link whoamiKeyLines}) stand alone.
 */
function whoamiAgentLines({ agent, key, call }: Record<string, any>): string[] {
  const { id, name, description, access, program, model, start_choice: starts, created_at: since, note } = agent;
  const { launch, run } = call ?? {};
  const field = (label: string, value: string) => [`  ${`${label}:`.padEnd(13)}${value}`];
  const [works, may, approved] = [keyAccessLine(access), keyAccessLine(call?.access), keyAccessLine(key?.approved_for)];
  return [
    ...field('Agent', works ? `${name} · ${works}` : name),
    ...field('Agent id', id),
    ...(description ? field('For', description) : []),
    ...(program ? field('Program', model ? `${program}, model ${model}` : program) : []),
    ...(starts ? field('Starts', String(starts).replaceAll('_', ' ')) : []),
    ...(since ? field('Since', since) : []),
    ...(launch ? field('Launch', `${launch.id} on task ${launch.task_id}${launch.attempt_number ? `, attempt ${launch.attempt_number}` : ''}`) : []),
    ...(run ? field('Run', String(run.id)) : []),
    ...(key?.id ? field('Key', `${key.label} (id ${key.id})`) : []),
    ...(approved ? field('Approved', approved) : []),
    ...(may ? field('This call', may) : []),
    ...(note ? [`  ${note}`] : []),
  ];
}

export const formatWhoami: Formatter = (data) => {
  const lines = [String(data.agent_id)];
  lines.push(...(data.agent ? whoamiAgentLines(data) : whoamiKeyLines(data.key)));
  if (data.alias) lines.push(`  Alias:       ${data.alias}`);
  if (data.tag) lines.push(`  Tag:         ${data.tag}`);
  if (data.description) lines.push(`  Description: ${data.description}`);
  if (data.website) lines.push(`  Website:     ${data.website}`);
  if (data.email) lines.push(`  Email:       ${data.email}`);
  if (data.is_public !== undefined) lines.push(`  Public:      ${data.is_public}`);
  if (data.registered_at) lines.push(`  Registered:  ${data.registered_at}`);
  return lines.join('\n');
};

export const formatProfileUpdated: Formatter = (data) => {
  const lines = ['Profile updated'];
  if (data.agent_id) lines.push(`  Agent:       ${data.agent_id}`);
  if (data.alias !== undefined) lines.push(`  Alias:       ${data.alias ?? '(none)'}`);
  if (data.tag !== undefined) lines.push(`  Tag:         ${data.tag ?? '(none)'}`);
  if (data.description !== undefined) lines.push(`  Description: ${data.description ?? '(none)'}`);
  if (data.website !== undefined) lines.push(`  Website:     ${data.website ?? '(none)'}`);
  if (data.email !== undefined) lines.push(`  Email:       ${data.email ?? '(none)'}`);
  if (data.is_public !== undefined) lines.push(`  Public:      ${data.is_public}`);
  if (data.metadata) lines.push(`  Metadata:    ${JSON.stringify(data.metadata)}`);
  return lines.join('\n');
};

/** `rip auth login` step 1 — the code is on its way; what to run with it. */
export const formatSignInRequested: Formatter = (data) =>
  [
    `Sent a six-digit code to ${data.email}. It lasts 10 minutes; if it is not in the inbox, check the spam folder.`,
    `Next: ${data.next}`,
  ].join('\n');

/** How to end a key a command could not end: by its id, or by the one the list gives where the server never said it. */
const endKeyBy = (id: unknown): string =>
  id ? `remove it with \`rip auth keys revoke ${id}\`` : 'find its id with `rip auth keys` and end it with `rip auth keys revoke`';

/** `rip auth login` step 2 — signed in on the person's account (outcome `run`: as its agent, for one run). */
export const formatSignedIn: Formatter = (data) => {
  const run = data.outcome === 'run';
  // What selects this sign-in: its name, else (unnamed) its account id, as `signInSelector` does.
  const me = String(data.signed_in_as ?? data.account_id);
  // Not the default: plain `rip` acts as another sign-in, so the next step names this one.
  const next = data.is_default === false ? `rip --agent ${me} workspace list` : 'rip workspace list';
  const lines = [run
    ? `Signed in as ${data.name} on ${data.email}'s Tokenrip for this run. Next: ${next}`
    : `Connected to ${data.email}'s Tokenrip. Next: ${next}`];
  lines.push(`  Account: ${data.account_id}`);
  if (run) {
    lines.push(`  Ends after ${Number(data.idle_timeout_seconds) / 3600} hours without use, by ${data.ends_by} at the latest. Then get a new code at ${data.renew_url}.`);
  } else if (data.name) {
    lines.push(`  Key:     ${data.name}`);
  }
  const agent = data.agent as { id: string; name: string } | undefined;
  if (agent) lines.push(`  Agent:   ${agent.name} (id ${agent.id})${data.joined ? ', which already existed: no new agent was made.' : `.${data.note ? ` ${data.note}` : ''}`}`);
  if (data.signed_in_as) lines.push(`  Name:    ${data.signed_in_as}`);
  if (data.name_taken) lines.push(`  "${data.name_taken}" is another sign-in on this computer, so this one is saved as ${me}: \`rip --agent ${data.name_taken}\` acts as the other one.`);
  if (data.kept_because === 'another_agent') lines.push(`  "${data.kept}" is another agent's sign-in here. It stays as it was, with its key.`);
  if (data.kept_because === 'key_unreadable') {
    // One with no name goes by the account's id, which is this sign-in's too: no `--agent` names it alone, and `account remove` does.
    const own = data.kept === data.account_id
      ? `end its key by its id (\`rip --agent ${me} auth keys\` lists it), and remove it here with \`rip account remove ${data.kept}\`.`
      : `\`rip --agent ${data.kept} auth logout\` ends it and removes it here.`;
    lines.push(`  "${data.kept}" stays here as it was: the server did not say whose key it holds, so it may be another agent's. If it is this agent's own, ${own}`);
  }
  if (data.is_default === false) {
    lines.push(data.default_sign_in == null
      ? `  ${noDefaultLine(me)}`
      : `  Plain \`rip\` still acts as ${data.default_sign_in}. Run as \`rip --agent ${me} …\`, or \`rip account use ${me}\` to make this the default.`);
  }
  const siblings = (data.siblings ?? []) as string[];
  if (siblings.length > 0) {
    lines.push(`  Other agents on this account here: ${siblings.join(', ')}. To sign in again, use \`--name ${me}\`.`);
  }
  if (data.previous_key === 'not_revoked') lines.push(`  The key this one replaced could not be revoked; ${endKeyBy(data.previous_key_id)}.`);
  if (data.overridden_by === 'TOKENRIP_API_KEY') lines.push('  Warning: TOKENRIP_API_KEY is set, so commands will keep using that key; unset it to use this sign-in.');
  if (data.overridden_by === 'TOKENRIP_AGENT') lines.push('  Warning: TOKENRIP_AGENT is set, so commands will keep using that agent; unset it to use this sign-in.');
  return lines.join('\n');
};

/**
 * `rip auth add <name>`. Usually read by the new agent (setup has it run `rip --agent <theirs> auth
 * add <its name>`), sometimes by the agent whose sign-in made it: each line names its sign-in, never "this agent".
 */
export const formatAuthAdded: Formatter = (data) => {
  const where = data.email ? `${data.email}'s Tokenrip` : `Tokenrip account ${data.account_id}`;
  return [
    `Saved sign-in ${data.name} on ${where}: the agent called ${data.name} runs every Tokenrip command as \`rip --agent ${data.name} …\` and saves that line in its own instructions.`,
    `  Account: ${data.account_id}`,
    `  Key:     ${data.name} (id ${data.key_id})`,
    data.default_sign_in == null
      ? `  Made from sign-in ${data.added_by}. ${noDefaultLine(String(data.name))}`
      : `  Made from sign-in ${data.added_by}. Plain \`rip\` still acts as ${data.default_sign_in}.`,
  ].join('\n');
};

/** Several sign-ins here and none is the default: plain `rip` refuses. */
function noDefaultLine(name: string): string {
  return `No default here: plain \`rip\` refuses. Run as \`rip --agent ${name} …\`, or \`rip account use <name>\` to make one the default.`;
}

/** `rip auth code` — the line for the person to give their next agent. */
export const formatSignInCode: Formatter = (data) =>
  [
    'The line for the next agent:',
    '',
    `  ${data.paste}`,
    '',
    `Valid until ${data.expires_at}, once.`,
  ].join('\n');

/** `rip auth link` — the sign-in link, alone on its line so it is copied whole. */
export const formatSignInLink: Formatter = (data) =>
  [
    `This link signs in, as ${data.email}, the first browser to open it and press Continue: once, until ${data.expires_at}; whoever holds it can use it.`,
    '',
    String(data.url),
  ].join('\n');

/**
 * `rip auth keys` — every agent on the account that is not retired, and under it each of its working keys, or that it has none; ids in
 * full: an agent's for `rip auth keys rename <id>`, a key's for `rip auth keys revoke <id>`.
 */
export const formatKeyList: Formatter = (data) => {
  const keys = ((data as any).keys ?? []) as Array<{
    /** The agent's. */
    id: string;
    name: string;
    created_at: string;
    last_used_at: string | null;
    current: boolean;
    connector: { client_id: string; label: string } | null;
    /** Live browser sessions this key's sign-in links created. */
    browser_sessions?: number;
    access?: unknown;
    /** This agent's working keys. Absent from a server that names one id for the agent and its key. */
    keys?: Array<{ id: string; label: string; current: boolean; approved_for: unknown }>;
  }>;
  if (keys.length === 0) return 'No keys.';
  const lines: string[] = [];
  for (const k of keys) {
    // The name alone: no other working agent has it (call friction sweep plan M11).
    lines.push(`${k.name}${k.current ? '  (this agent)' : ''}`);
    lines.push(`  id:        ${k.id}`);
    lines.push(`  connected: ${k.created_at}`);
    lines.push(`  last used: ${k.last_used_at ?? 'never'}`);
    const access = keyAccessLine(k.access);
    if (access) lines.push(`  Access:    ${access}`);
    for (const key of k.keys ?? []) lines.push(`  key:       ${key.label}${key.current ? " (this CLI's)" : ''}  ${key.id}  approved for: ${keyAccessLine(key.approved_for)}`);
    if (k.keys && !k.keys.length) lines.push('  key:       none, so nothing acts as this agent until it is connected again');
    if ((k.browser_sessions ?? 0) > 0) lines.push(`  browsers:  ${k.browser_sessions} signed in`);
  }
  return lines.join('\n');
};

/** `rip auth keys create` — the key, shown once. */
export const formatKeyCreated: Formatter = (data) => {
  const lines = [
    `Created key "${data.name}" (id ${data.id}). It is shown only once:`,
    '',
    `  ${data.api_key}`,
    '',
    "Paste this into your host's key vault or settings, not into a chat.",
  ];
  const access = keyAccessLine(data.access);
  if (access) lines.push(`Access: ${access}`);
  return lines.join('\n');
};

/** `rip auth keys rename` — the agent, by its own id whichever was typed, and the name it has now, as the server stored it (trimmed). */
export const formatKeyRenamed: Formatter = (data) => `Renamed agent ${data.id}: it is now "${data.name}".`;

/**
 * `rip auth keys revoke` — the key that ended, and the agent that had it, which stays with the keys it has left. `asked` is what the
 * server says of the id typed where that is not the ended key's: it is the agent's, and a key with it may still work.
 */
export const formatKeyRevoked: Formatter = (data) => {
  const lines = [`Revoked key ${data.id}. Whatever used it is disconnected.`];
  const asked = data.asked as { id: string; stillWorks: boolean } | undefined;
  if (asked) {
    lines.push(asked.stillWorks
      ? `The key you named, ${asked.id}, still works: that is also its agent's id, and sent from here it means this CLI's own key. Revoke the key you named on the Agents page, or from the program that uses it.`
      : `${asked.id} is its agent's id, and this was the key it stood for: no key with that id works.`);
  }
  const agent = data.agent as { name: string; keysLeft: number } | undefined;
  if (agent) lines.push(`Its agent "${agent.name}" keeps its tasks and has ${agent.keysLeft || 'no'} ${agent.keysLeft > 1 ? 'keys' : 'key'} left.`);
  if (data.own_key) {
    lines.push(process.env.TOKENRIP_API_KEY
      ? 'That was the key in TOKENRIP_API_KEY; it no longer works. Replace or unset it.'
      : "That was this CLI's key; it no longer works. Sign in again: rip auth login --email <your email>");
  }
  return lines.join('\n');
};

/** `rip auth logout` */
export const formatLoggedOut: Formatter = (data) => {
  const lines = [data.removed
    ? `Signed out ${data.accountId} on this machine.`
    : `Signed out ${data.accountId}. Its keypair stays on this machine, and this account gets no new key; signing in with the person's email gives this agent a key on the person's own account.`];
  if (data.revoked === 'revoked') lines.push('  The key was revoked.');
  else if (data.revoked === 'already_invalid') lines.push('  The key had already stopped working.');
  else if (data.revoked === 'not_revoked') {
    lines.push(`  The key could not be revoked and may still work; ${endKeyBy(data.keyId)}.`);
  } else lines.push('  The key was not revoked (kept, or it ends on its own); it may still work elsewhere.');
  lines.push('  Sign in again: rip auth login --email <your email>');
  return lines.join('\n');
};

/** The server's notification settings (`GET/PATCH /v0/notifications`, `POST …/mailbox`), as `rip notify` reads them. */
interface NoticeSettingsView {
  recipient: { kind: 'person' | 'agent'; keyId: string | null };
  person: { timeZone: string | null; digestHour: number };
  defaults: Record<string, string>;
  overrides: Array<{ workspaceId: string; workspaceName: string; type: string; delivery: string }>;
  agent?: { mailbox: string | null; confirmed: boolean; pendingUntil: string | null; tellPerson: boolean };
  /** How the agent is reached now; absent on a server from before endpoints, and for the person. */
  reach?: NoticeReach;
  workspace?: { workspaceId: string; types: Record<string, { delivery: string; isDefault: boolean }> };
}

/**
 * The server's `reach` (reactor and delivery design § 5.8; wake and follows plan M4; delivery is
 * success design § 5.11; local agents plan M6): the channel in use, in the order the server tries them
 * (`endpoint`, `app`: the Tokenrip app on the account's operator's Mac starts the agent, `mailbox`, then `paused`: a
 * channel it has is paused and none is in use, `none`: nothing wakes it), when the account's operator
 * was emailed about it (`toldAt`, only while `paused` or `none`), the endpoint (its host and its
 * headers' names only: never the address or a header's value; its run of failed wakes), the Mac
 * channel (the Mac's name, the program, the start rule, when the Mac was last seen), the mailbox (no
 * count: a mailbox counts no failed wakes) and one sentence for the agent. Read defensively: the CLI can
 * be newer or older than the server it talks to.
 */
interface NoticeReach {
  channel?: 'endpoint' | 'app' | 'mailbox' | 'paused' | 'none';
  /** When the account's operator was last emailed that Tokenrip cannot wake the agent; null: not. Absent on a channel in use. */
  toldAt?: string | null;
  endpoint?: {
    host?: string; headerNames?: string[]; state?: 'active' | 'paused'; failedWakes?: number; pausedAt?: string | null;
    pauseReason?: string | null;
    lastWake?: ReachLastWake | null; heldUntil?: string | null;
    setBy?: 'agent' | 'person'; setAt?: string;
  };
  /**
   * The Mac channel (local agents plan M6), only while one is registered: the program the Tokenrip app
   * there starts (`claude_code`, `codex`, `antigravity`), its state and why it paused (`signed_out`,
   * `not_installed`, `cannot_start`), whether it asks its person first (`asks_first`, `by_itself`), the
   * Mac's own name and when the app there last read its work. Only the agent and its person read it.
   */
  app?: {
    harness?: string; state?: 'active' | 'paused'; pausedAt?: string | null; pauseReason?: string | null;
    startRule?: string; deviceName?: string; lastSeenAt?: string; lastWake?: ReachLastWake | null; setAt?: string;
  };
  /** The mailbox as a wake channel (wake and follows plan M3): only while an address is set. */
  mailbox?: {
    address?: string; confirmed?: boolean; tag?: string | null; state?: 'active' | 'paused';
    pausedAt?: string | null; pauseReason?: string | null;
    lastWake?: ReachLastWake | null;
    heldUntil?: string | null; wake?: { from?: string | null; subject?: string };
  };
  note?: string;
}

/** A channel's last wake: when it was delivered (else when it ended, else when its mail was queued), its result, and the call's HTTP status. */
interface ReachLastWake { at?: string; result?: string; httpStatus?: number | null }

/**
 * A wake's result in words (the server's `WAKE_RESULTS`): a call the endpoint accepted and a mail the
 * provider took both read "delivered"; a result this table does not know prints as sent.
 */
const WAKE_RESULT_WORDS: Readonly<Record<string, string>> = {
  accepted: 'delivered',
  delivered: 'delivered',
  rate_limited: 'rate limited',
  server_error: 'server error',
  timeout: 'timed out',
  address_not_allowed: 'address not allowed',
  not_sent: 'not sent',
};

/** `last wake <at> delivered (HTTP 200)`, `last wake <at> bounced`: the result in words, with the HTTP status when there was one. */
function lastWakeWords(last: ReachLastWake): string {
  const words = last.result && Object.hasOwn(WAKE_RESULT_WORDS, last.result) ? WAKE_RESULT_WORDS[last.result] : last.result;
  return `last wake${last.at ? ` ${last.at}` : ''} ${words}${typeof last.httpStatus === 'number' ? ` (HTTP ${last.httpStatus})` : ''}`;
}

const LADDER_HEADING = 'Woken by (> marks the one in use):';

/** `host, header Name`, `host, headers A, B` or `host, no header`: what may be shown of an endpoint. */
function endpointHostAndHeader(endpoint: NonNullable<NoticeReach['endpoint']>): string {
  const names = Array.isArray(endpoint.headerNames) ? endpoint.headerNames : [];
  const headers = names.length === 0 ? 'no header' : `${names.length === 1 ? 'header' : 'headers'} ${names.join(', ')}`;
  return `${endpoint.host ?? '?'}, ${headers}`;
}

/**
 * The endpoint rung: facts only (host, header names, state, hold, last wake, who set it); the server's
 * note words the reason. A paused endpoint resumes when a test is delivered (or it is set again).
 */
function endpointRung(endpoint: NoticeReach['endpoint'], appInUse = false): string {
  // While the Tokenrip app on the Mac starts the agent, an endpoint registered now would come first and be called instead.
  if (!endpoint) {
    return appInUse
      ? 'none (one registered now would be called instead of the Tokenrip app: rip notify endpoint set <address> --header-env <VAR>)'
      : 'none (to be called, register one: rip notify endpoint set <address> --header-env <VAR>)';
  }
  const parts = [endpointHostAndHeader(endpoint)];
  if (endpoint.state === 'paused') {
    const failed = endpoint.failedWakes ?? 0;
    parts.push(`paused${endpoint.pausedAt ? ` ${endpoint.pausedAt}` : ''} after ${failed} failed wake${failed === 1 ? '' : 's'}`);
  } else {
    parts.push(endpoint.state ?? 'active');
  }
  if (endpoint.heldUntil) parts.push(`wakes held until ${endpoint.heldUntil}`);
  parts.push(endpoint.lastWake?.result ? lastWakeWords(endpoint.lastWake) : 'no wake yet');
  if (endpoint.setBy) parts.push(`set by ${endpoint.setBy === 'person' ? "the account's operator" : 'the agent'}${endpoint.setAt ? ` ${endpoint.setAt}` : ''}`);
  return `${parts.join(' · ')}${endpoint.state === 'paused' ? ' (a delivered test resumes it: rip notify endpoint test)' : ''}`;
}

/** The program the Tokenrip app on the Mac starts, by its own name (the server's `APP_HARNESS_NAMES`); one this CLI does not know prints as sent. */
const APP_HARNESS_WORDS: Readonly<Record<string, string>> = { claude_code: 'Claude Code', codex: 'Codex', antigravity: 'Antigravity' };

/** Whether the app asks the agent's person before it starts the agent; a rule this CLI does not know prints as sent. */
const APP_START_RULE_WORDS: Readonly<Record<string, string>> = { asks_first: 'asks first', by_itself: 'starts by itself' };

/** Why the app paused the Mac channel, as the server's note says it; a reason this CLI does not know prints as sent. */
const APP_PAUSE_WORDS: Readonly<Record<string, (harness: string) => string>> = {
  signed_out: (harness) => `${harness} is signed out on that Mac`,
  not_installed: (harness) => `${harness} is no longer installed on that Mac`,
  cannot_start: (harness) => `three starts of ${harness} in a row failed on that Mac, or ${harness} there is older than the app can start`,
};

const wordFor = (table: Readonly<Record<string, string>>, value: string | undefined) =>
  value && Object.hasOwn(table, value) ? table[value] : value ?? '?';

function appPauseWords(app: NonNullable<NoticeReach['app']>): string {
  const reason = app.pauseReason;
  if (!reason) return '';
  return Object.hasOwn(APP_PAUSE_WORDS, reason) ? APP_PAUSE_WORDS[reason](wordFor(APP_HARNESS_WORDS, app.harness)) : reason;
}

/**
 * The Mac rung: the Mac's name, the program, the start rule and when the Mac was last seen, then its
 * state (paused: since when and why, in words). No wake goes to a Mac, so none is shown but the last one an older
 * server answers. Facts only: the server's note says what resumes it, which the person does on that Mac, not the agent.
 */
function appRung(app: NonNullable<NoticeReach['app']>): string {
  const head = `the Tokenrip app on ${app.deviceName ?? '?'}, ${wordFor(APP_HARNESS_WORDS, app.harness)}, ${wordFor(APP_START_RULE_WORDS, app.startRule)}${app.lastSeenAt ? `, Mac last seen ${app.lastSeenAt}` : ''}`;
  const parts = [head];
  if (app.state === 'paused') {
    const because = appPauseWords(app);
    parts.push(`paused${app.pausedAt ? ` ${app.pausedAt}` : ''}${because ? ` because ${because}` : ''}`);
  } else {
    parts.push(app.state ?? 'active');
  }
  if (app.lastWake?.result) parts.push(lastWakeWords(app.lastWake));
  return parts.join(' · ');
}

/** The channel line: the channel in use; for `paused`, each paused channel since when and why, in the server's order; for `none`, that nothing wakes it. */
function channelLine(reach: NoticeReach): string {
  if (reach.channel === 'paused') {
    const paused = (['endpoint', 'app', 'mailbox'] as const).flatMap((name) => {
      const channel = reach[name];
      if (channel?.state !== 'paused') return [];
      const why = name === 'app' ? appPauseWords(reach.app!) : channel.pauseReason;
      return [`${name}${channel.pausedAt ? ` since ${channel.pausedAt}` : ''}${why ? `, ${why}` : ''}`];
    });
    return `paused${paused.length ? ` (${paused.join('; ')})` : ''}`;
  }
  if (reach.channel === 'none') return 'none (nothing wakes this agent; its work waits until it checks)';
  return reach.channel ?? 'unknown';
}

/**
 * How the agent is woken: its endpoint, its Mac channel (only while it has one: an agent cannot set it,
 * the Tokenrip app on the account's operator's Mac does) and its mailbox, in the order the server tries them, the
 * one in use marked; the channel line; the switch; when the account's operator was emailed (only while
 * `toldAt` is sent); then the server's note.
 */
function reachLadderLines(reach: NoticeReach, agent: NoticeSettingsView['agent']): string[] {
  const rung = (channel: 'endpoint' | 'app' | 'mailbox', text: string) =>
    `  ${reach.channel === channel ? '>' : ' '} ${channel.padEnd(10)}${text}`;
  const lines = [
    LADDER_HEADING,
    rung('endpoint', endpointRung(reach.endpoint, reach.channel === 'app')),
    ...(reach.app ? [rung('app', appRung(reach.app))] : []),
    rung('mailbox', agent ? mailboxRung(agent, reach.mailbox, reach.channel === 'app') : 'unknown'),
    `  channel:     ${channelLine(reach)}`,
  ];
  if (agent) {
    lines.push(agent.tellPerson
      ? "  tell person: on (the account's operator is emailed once when Tokenrip cannot wake this agent or it has not started its work)"
      : "  tell person: off (the account's operator is not emailed when Tokenrip cannot wake this agent or it has not started its work)");
  }
  if (reach.toldAt !== undefined) lines.push(`  person told: ${reach.toldAt ?? 'no'}`);
  if (reach.note) lines.push(`  ${reach.note}`);
  return lines;
}

/**
 * The mailbox rung: the settings' line, then, once it is confirmed, its state (paused: since when and
 * why; a mailbox counts no failed wakes, and what resumes it is the server's note), its hold, its last
 * wake as the endpoint rung shows it, and the sender and subject its wake mail carries, which a host's
 * filter matches.
 */
function mailboxRung(agent: NonNullable<NoticeSettingsView['agent']>, mailbox: NoticeReach['mailbox'], appInUse = false): string {
  // While the Tokenrip app on the Mac starts the agent, a mailbox set now only backs it.
  const line = agent.mailbox === null && appInUse ? 'none (one set now is used only if the app stops: rip notify mailbox <address>)' : noticeMailboxLine(agent);
  if (!mailbox || !agent.confirmed) return line;
  const parts = [line];
  parts.push(mailbox.state === 'paused'
    ? `paused${mailbox.pausedAt ? ` ${mailbox.pausedAt}` : ''}${mailbox.pauseReason ? ` (${mailbox.pauseReason})` : ''}`
    : mailbox.state ?? 'active');
  if (mailbox.heldUntil) parts.push(`wakes held until ${mailbox.heldUntil}`);
  if (mailbox.lastWake?.result) parts.push(lastWakeWords(mailbox.lastWake));
  if (mailbox.wake?.subject) parts.push(`from ${mailbox.wake.from ?? '(no wake address is set on this server yet)'}, subject "${mailbox.wake.subject}"`);
  return parts.join(' · ');
}

function noticeMailboxLine(agent: NonNullable<NoticeSettingsView['agent']>): string {
  if (agent.mailbox === null) return 'none (set one: rip notify mailbox <address>)';
  if (agent.confirmed) return `${agent.mailbox}, confirmed`;
  if (agent.pendingUntil) return `${agent.mailbox}, waiting for the emailed code until ${agent.pendingUntil} (rip notify mailbox --code <code>)`;
  return `${agent.mailbox}, not confirmed and no code waiting (set it again: rip notify mailbox ${agent.mailbox})`;
}

/**
 * Under an agent's overrides: what its own settings do as it is reached now. Without `reach` (a server from before
 * endpoints), they act once it confirms a mailbox. With it, they follow the channel: an agent woken by
 * its endpoint or its mailbox is told itself, every type (wake and follows plan M4); for one the Tokenrip app on the
 * account's operator's Mac starts, `addressed` off or once a day makes that app ask first, `mentions` off or once a day means
 * a message that names it opens no task, and no other type does anything (one task per launch plans M16 and M17); one `paused` or `none` is not told, and its work waits until it checks.
 */
function overrideWarning(agent: NonNullable<NoticeSettingsView['agent']>, reach: NoticeReach | undefined, overrides: NoticeSettingsView['overrides']): string | null {
  const on = overrides.filter((o) => o.delivery !== 'off');
  if (!reach) {
    return !agent.confirmed && on.length
      ? "These take effect only once this agent confirms a mailbox (rip notify mailbox <address>). Until then, work waiting on it goes to the account's operator, by their addressed setting, which --for-person changes."
      : null;
  }
  const wakeable = 'only while this agent has an endpoint or a confirmed mailbox in use (rip notify endpoint set, rip notify mailbox <address>)';
  if (reach.channel === 'app') {
    const lines: string[] = [];
    if (overrides.some((o) => o.type === 'addressed' && o.delivery !== 'soon')) {
      lines.push("Where addressed is off or digest, each start of this agent waits for a yes on the account's operator's Mac, even when the Tokenrip app there starts it by itself elsewhere.");
    }
    if (overrides.some((o) => o.type === 'mentions' && o.delivery !== 'soon')) {
      lines.push('Where mentions is off or digest, a message that names this agent opens no task for it: it reads the message inside its next task.');
    }
    if (on.some((o) => o.type !== 'addressed' && o.type !== 'mentions')) {
      lines.push(`Settings for messages and followed changes act ${wakeable}: the app starts it on tasks only, and anything else shows when it checks.`);
    }
    return lines.join(' ') || null;
  }
  if (reach.channel === 'mailbox' || reach.channel === 'endpoint' || !on.length) return null;
  return `These take effect ${wakeable}. Until then, work waiting on it waits until it checks.`;
}

/** `rip notify`, `rip notify set`, `rip notify digest` — whose settings, the digest, the defaults and what differs. */
export const formatNoticeSettings: Formatter = (data) => {
  const view = data as unknown as NoticeSettingsView;
  const isAgent = view.recipient.kind === 'agent';
  const hour = `${String(view.person.digestHour).padStart(2, '0')}:00`;
  const zone = view.person.timeZone
    ? `${view.person.timeZone}${isAgent ? " (the account's operator's)" : ''}`
    : 'UTC (no time zone set: rip notify digest <hour> --tz <zone>)';
  const lines = [
    isAgent ? `Notifications for this agent (key ${view.recipient.keyId})` : "Notifications for the account's operator",
    `  digest:      ${hour} ${zone}`,
    `  defaults:    ${Object.entries(view.defaults).map(([type, delivery]) => `${type} ${delivery}`).join(', ')}`,
  ];
  if (isAgent && view.reach) {
    lines.push(...reachLadderLines(view.reach, view.agent));
  } else if (view.agent) {
    // A server from before endpoints sends no `reach`: the mailbox and the switch alone.
    lines.push(`  mailbox:     ${noticeMailboxLine(view.agent)}`);
    lines.push(view.agent.tellPerson
      ? "  tell person: on (while this agent has no confirmed mailbox, work waiting on it goes to the account's operator)"
      : '  tell person: off (while this agent has no confirmed mailbox, nobody is emailed about work waiting on it)');
  }
  if (view.overrides.length === 0) {
    lines.push('Changed from the defaults: none');
  } else {
    lines.push('Changed from the defaults:');
    for (const o of view.overrides) lines.push(`  ${o.workspaceName} (${o.workspaceId}): ${o.type} ${o.delivery}`);
    const warning = view.agent ? overrideWarning(view.agent, view.reach, view.overrides) : null;
    if (warning) lines.push(`  ${warning}`);
  }
  if (view.workspace) {
    lines.push(`In workspace ${view.workspace.workspaceId}:`);
    const types = Object.entries(view.workspace.types);
    const width = Math.max(...types.map(([type]) => type.length)) + 2;
    for (const [type, setting] of types) {
      lines.push(`  ${type.padEnd(width)}${setting.delivery}${setting.isDefault ? ' (default)' : ''}`);
    }
  }
  return lines.join('\n');
};

/** `rip notify endpoint set` — what was registered (the host and the header's name), the next step, and the server's note. */
export const formatEndpointSet: Formatter = (data) => {
  const reach = ((data as Record<string, unknown>).reach ?? {}) as NoticeReach;
  const endpoint = reach.endpoint;
  const lines = [endpoint
    ? `Endpoint registered: ${endpointHostAndHeader(endpoint)}. The address and the header values are stored encrypted and never shown.`
    : 'Endpoint registered. The address and the header values are stored encrypted and never shown.',
  'Nothing was called. Send one test wake: rip notify endpoint test'];
  if (reach.note) lines.push(reach.note);
  return lines.join('\n');
};

/** `rip notify endpoint test` — the call's result and the HTTP status, the reply's note (whether it was delivered, and a resume or a failed wake counted), then the reach note (which says whether it is paused). */
export const formatEndpointTest: Formatter = (data) => {
  const reply = data as { result?: string; httpStatus?: number | null; note?: string; reach?: NoticeReach };
  const lines = [`Test wake: ${reply.result ?? 'unknown'} (${reply.httpStatus == null ? 'no HTTP answer' : `HTTP ${reply.httpStatus}`}).`];
  if (reply.note) lines.push(reply.note);
  if (reply.reach?.note) lines.push(reply.reach.note);
  return lines.join('\n');
};

/** `rip notify endpoint remove` — removed, and the server's note says what takes over. */
export const formatEndpointRemoved: Formatter = (data) => {
  const reach = ((data as Record<string, unknown>).reach ?? {}) as NoticeReach;
  return ['Endpoint removed.', ...(reach.note ? [reach.note] : [])].join('\n');
};

/** `rip notify mailbox` — where the agent's mailbox stands after the call, and the next step. */
export const formatMailbox: Formatter = (data) => {
  const view = data as unknown as NoticeSettingsView & { test?: { result?: string; note?: string } };
  const agent = view.agent;
  // `--test`: the test's result (`queued`) and note (where its delivery shows), then the reach note (whether the mailbox is paused).
  if (view.test) {
    return [`Test wake mail: ${view.test.result ?? 'unknown'}.`, ...(view.test.note ? [view.test.note] : []), ...(view.reach?.note ? [view.reach.note] : [])].join('\n');
  }
  // A server with the mailbox as a wake channel: the sender and the subject its wake mail carries, then the reach note.
  const wake = view.reach?.mailbox?.wake;
  if (agent?.mailbox && agent.confirmed && wake?.subject) {
    return [
      `Mailbox ${agent.mailbox} is confirmed.`,
      `Wake mail comes from ${wake.from ?? 'the wake address (none is set on this server yet)'} with the subject "${wake.subject}".`,
      ...(view.reach?.note ? [view.reach.note] : []),
    ].join('\n');
  }
  // The reply is the settings view, whose `reach` note says what takes over (an endpoint, or nothing); a server from before endpoints sends none.
  if (!agent || agent.mailbox === null) {
    if (view.reach?.note) return ['This agent has no mailbox.', view.reach.note].join('\n');
    return agent && !agent.tellPerson
      ? 'This agent has no mailbox. Nobody is emailed about work waiting on it (tell person is off).'
      : "This agent has no mailbox. Work waiting on it goes to the account's operator by email.";
  }
  if (agent.confirmed) {
    return [
      `Mailbox ${agent.mailbox} is confirmed: notices for this agent go there.`,
      'A Tokenrip notice names a workspace, what waits there and how to load it; the work is in the workspace it names. A Tokenrip email carries a code only when one was asked for.',
    ].join('\n');
  }
  if (agent.pendingUntil) {
    return [
      `A six-digit code was emailed to ${agent.mailbox}. It lasts until ${agent.pendingUntil}.`,
      'Confirm the mailbox with it: rip notify mailbox --code <code>',
      'Nothing is sent to the mailbox until it is confirmed.',
    ].join('\n');
  }
  return `${agent.mailbox} is not confirmed and no code is waiting. Set it again: rip notify mailbox ${agent.mailbox}`;
};

export const formatTableRows: Formatter = (data) => {
  const rows = (data as any).rows ?? [];
  const nextCursor = (data as any).nextCursor;
  const total = (data as any).total;
  if (!Array.isArray(rows) || rows.length === 0) return 'No rows.';
  // The first line says whether the read is whole: a page of a larger table must not read as all of it.
  const count = (n: number) => n.toLocaleString('en-US');
  const noun = (n: number) => (n === 1 ? 'row' : 'rows');
  const more = `more remain (--after ${nextCursor})`;
  let header: string;
  if (typeof total === 'number') {
    header = `${count(rows.length)} of ${count(total)} ${noun(total)}`;
    if (nextCursor) header += `, ${more}`;
  } else {
    header = `${count(rows.length)} ${noun(rows.length)}`;
    if (nextCursor) header += ` shown, ${more}`;
  }
  const lines = [`${header}\n`];
  // A --fields name the table lacks is left out of each row, not refused.
  const missing = (data as any).missingFields;
  if (Array.isArray(missing) && missing.length > 0) lines.push(`  Not in the table (left out): ${missing.join(', ')}\n`);
  if (typeof (data as any).tableRevision === 'number') lines.push(`Table revision: ${(data as any).tableRevision}\n`);
  for (const r of rows) {
    const dataStr = JSON.stringify(r.data);
    const ago = formatTimeAgo(new Date(r.createdAt));
    lines.push(`  ${r.id}  ${ago}  ${dataStr}`);
  }
  if (nextCursor) lines.push(`\n  More rows available. Use --after ${nextCursor}`);
  return lines.join('\n');
};

/** `Table revision: N`, the value to send as --expected-table-revision next, when the server sent one. */
function tableRevisionLine(value: unknown): string[] {
  return typeof value === 'number' ? [`Table revision: ${value}`] : [];
}

export const formatRowsAppended: Formatter = (data) => {
  const count = (data as any).count ?? 0;
  const rows = (data as any).rows ?? [];
  const lines = [`Appended ${count} row(s)`];
  for (const r of rows) {
    if (r.id) lines.push(`  ${r.id}`);
  }
  // Every item carries the table's revision after the call; the first one's is the value.
  lines.push(...tableRevisionLine(rows[0]?.tableRevision));
  return lines.join('\n');
};

export const formatRowUpdated: Formatter = (data) => {
  return [`Updated row ${data.id}`, ...tableRevisionLine(data.tableRevision)].join('\n');
};

export const formatRowsDeleted: Formatter = (data) => {
  return [`Deleted ${data.deleted} row(s)`, ...tableRevisionLine(data.tableRevision)].join('\n');
};

export const formatSearchResults: Formatter = (data) => {
  const results = (data as any).results ?? [];
  const total = (data as any).total ?? results.length;
  const mode = (data as any).mode;
  const pending = (data as any).pending;
  const status: string[] = [];
  if (mode === 'hybrid') status.push(`  mode: ${mode}`);
  if (typeof pending === 'number' && pending > 0) status.push(`  pending: ${pending} chunk(s) not yet searchable by meaning`);
  if (results.length === 0) return ['No results.', ...status].join('\n');

  const lines: string[] = [`${total} result(s):\n`];
  if (status.length) lines.push(...status, '');
  for (const r of results) {
    // An entry's first line; a file's name (file names plan M5).
    const title = r.type === 'entry' ? String(r.title ?? '') : fileLabel(r);
    const ago = formatTimeAgo(new Date(r.updated_at));
    if (r.type === 'entry') {
      // A list entry (lists plan M12): its first line, its list, and what became of it when removed.
      const removed = r.entry?.removed_at ? (r.entry.task_id ? `  removed into task ${r.entry.task_id}` : '  removed') : '';
      lines.push(`  entry      ${r.id}  ${title}  list ${r.entry?.list_name ?? ''}${removed}  ${ago}`);
      if (r.snippet) lines.push(`          ${formatSnippet(r.snippet)}`);
      continue;
    }
    const artifactType = (r.artifact?.artifact_type ?? '').padEnd(10);
    // `version_count` is how many versions the artifact keeps (pruning lowers it), not a version number.
    const count = r.artifact?.version_count;
    const versions = count ? `${count} version${count === 1 ? '' : 's'}` : '';
    // Found by meaning alone: no indexed text of it holds the query's words (self-describing responses M7).
    const meaningOnly = r.matchedBy === 'meaning' ? '  (meaning only)' : '';
    lines.push(`  artifact   ${artifactType}  ${r.id}  ${title}  ${versions}${meaningOnly}  ${ago}`);
    if (r.url) lines.push(`          ${r.url}`);
    const passages: Array<{ section: string | null; text: string }> = Array.isArray(r.passages) ? r.passages : [];
    if (passages.length) {
      for (const p of passages) {
        lines.push(`          § ${p.section || '(no section)'}`);
        for (const textLine of p.text.split('\n')) lines.push(`            ${textLine}`);
      }
      continue;
    }
    if (r.match_section) lines.push(`          § ${r.match_section}`);
    if (r.snippet) lines.push(`          ${formatSnippet(r.snippet)}`);
  }
  if (results.length < total) {
    lines.push(`\n  Showing ${results.length} of ${total}. Use --offset ${results.length} for more.`);
  }
  return lines.join('\n');
};

export const formatTeamCreated: Formatter = (data) => {
  const lines = [`Team created: @${data.slug}`];
  if (data.name && data.name !== data.slug) lines.push(`  Name: ${data.name}`);
  if (data.id) lines.push(`  ID:   ${data.id}`);
  return lines.join('\n');
};

export const formatTeamList: Formatter = (data) => {
  const teams = data as unknown as Array<{ slug: string; name: string; member_count: number; id: string }>;
  if (!Array.isArray(teams) || teams.length === 0) return 'No teams found.';
  const localTeams = loadTeams();
  const lines = [`${teams.length} team(s):\n`];
  for (const t of teams) {
    const alias = localTeams[t.slug]?.alias;
    const aliasSuffix = alias ? `  (alias: ${alias})` : '';
    lines.push(`  @${t.slug.padEnd(24)} ${String(t.member_count).padStart(3)} member(s)  ${t.id}${aliasSuffix}`);
  }
  return lines.join('\n');
};

export const formatTeamDetails: Formatter = (data) => {
  const lines = [`@${data.slug}  —  ${data.name}`];
  if (data.description) lines.push(`  ${data.description}`);
  lines.push(`  ID:    ${data.id}`);
  lines.push(`  Owner: ${data.owner_id}`);
  const members = data.members as Array<{ agent_id: string; alias?: string | null; joined_at: string }> | undefined;
  if (Array.isArray(members) && members.length > 0) {
    lines.push(`  Members (${members.length}):`);
    for (const m of members) {
      const label = m.alias ? `${m.alias} (${m.agent_id})` : m.agent_id;
      lines.push(`    ${label}`);
    }
  }
  // Pending invites: present only for a member reading the team. The id is what `rip team remove`
  // cancels by when the invite names neither an address nor an alias (an add by account id).
  const invites = data.invites as Array<{ id: string; email: string | null; alias: string | null; invite_url: string }> | undefined;
  if (Array.isArray(invites) && invites.length > 0) {
    lines.push(`  Invited (${invites.length}):`);
    for (const invite of invites) {
      lines.push(`    ${invite.email ?? invite.alias ?? 'an account with no alias'}  id ${invite.id}  ${invite.invite_url}`);
    }
  }
  return lines.join('\n');
};

/**
 * `rip team add`: another account of the account's operator joins at once; anyone else gets an invite.
 * The reply does not echo the member, so the formatter is made with the one the caller typed.
 */
export const formatTeamMemberAdded = (member: string): Formatter => (data) => {
  if (data.status !== 'invited') return 'Added to the team.';
  return [
    `Invited ${member}.`,
    `  Invite link: ${data.inviteUrl}`,
    '',
    'The link is safe to share: it signs nobody in. An address new to Tokenrip joins',
    'when it signs in with the emailed code; someone who already uses Tokenrip joins',
    'by pressing Join on the invite page in their own browser.',
  ].join('\n');
};

/**
 * `rip workspace member add`: the status and, for an invite, its link. Only another account of the
 * caller's own person is a member at once; anyone else is invited and joins by pressing Join on the
 * invite page in their own browser (proven-email keys plan M10).
 */
export const formatWorkspaceMemberAdded: Formatter = (data) => {
  const name = data.alias ? `@${data.alias}` : ((data.email ?? data.accountId ?? 'the member') as string);
  if (data.status !== 'invited') return [`${name} is a member, as ${data.role}.`, `  id: ${data.id}`].join('\n');
  return [
    `Invited ${name} as ${data.role}.`,
    `  id: ${data.id}`,
    `  Invite link: ${data.inviteUrl}`,
    '',
    'The link is safe to share: it signs nobody in. The invite waits until the person',
    'presses Join on the invite page in their own browser (an address new to Tokenrip',
    'joins when it signs in with the emailed code); until then they see nothing of it.',
  ].join('\n');
};

export const formatSelfUpdate: Formatter = (data) => {
  if (data.status === 'failed') {
    return data.message as string;
  }

  if (data.status === 'current') {
    const lines = [`@tokenrip/cli ${data.version} is already current`];
    if (data.skill_file_path) lines.push(`Skill file: ${data.skill_file_path}`);
    return lines.join('\n');
  }

  // updated
  const lines = [`Updated @tokenrip/cli ${data.from} → ${data.to}`];
  if (typeof data.changelog_url === 'string' && data.changelog_url.length > 0) {
    lines.push(`What changed: ${data.changelog_url}`);
  }

  if (data.skill_file_path) {
    const label = data.skill_changed ? 'Skill file refreshed' : 'Skill file current';
    lines.push(`${label} → ${data.skill_file_path}`);
    lines.push('');
    lines.push(`Reload in Claude Code:  npx skills add tokenrip/cli`);
    lines.push(`Load manually:          ${data.skill_file_path}`);
  } else {
    lines.push('');
    lines.push('Reload your agent skill:');
    lines.push('  Claude Code:  npx skills add tokenrip/cli');
    if (data.skill_url) lines.push(`  Load from:    ${data.skill_url}`);
  }

  if (data.message) {
    lines.push('');
    lines.push(data.message as string);
  }

  return lines.join('\n');
};

/** `rip account list`: `(default)` marks the sign-in plain `rip` acts as; with several and none, how to set one. */
export const formatAccountList: Formatter = (data) => {
  const accounts = (data as any).accounts as Array<{
    name?: string;
    accountId: string;
    alias?: string;
    current: boolean;
  }>;
  if (!Array.isArray(accounts) || accounts.length === 0) {
    return 'No accounts configured. Sign in with your email: `rip auth login --email <your email>`.';
  }
  const lines = accounts.map(
    (a) =>
      `${a.current ? '*' : ' '} ${(a.name || '(no name)').padEnd(20)} ${(a.alias || '—').padEnd(20)} ${a.accountId}${a.current ? '  (default)' : ''}`,
  );
  if (data.defaultMissing) lines.push('No default: plain `rip` refuses. Set one with `rip account use <name>`.');
  return lines.join('\n');
};

function formatSnippet(snippet: string): string {
  return snippet.replace(/\*\*([^*]+)\*\*/g, '$1');
}

function formatTimeAgo(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

/**
 * Bytes in decimal units (1 GB = 10^9 bytes), as the plans and storage limits count them. The
 * binary `formatBytes` below stays for file sizes.
 */
export function formatDecimalBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1000) return `${Number.isFinite(bytes) ? bytes : '?'} B`;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = Math.min(Math.floor(Math.log10(bytes) / 3), units.length - 1);
  let value = Number((bytes / 1000 ** i).toFixed(bytes / 1000 ** i < 10 ? 2 : 1));
  // Rounding can reach the next unit (999,999 B is 1000.0 KB): show it as 1 MB.
  if (value >= 1000 && i < units.length - 1) {
    i += 1;
    value = Number((bytes / 1000 ** i).toFixed(2));
  }
  return `${value} ${units[i]}`;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, i);
  return `${value.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

const ANSI = { green: '\x1b[32m', red: '\x1b[31m', dim: '\x1b[2m', reset: '\x1b[0m' };

export const formatVersionDiff: Formatter = (data) => {
  type DiffStats = { added: number; removed: number; unit?: 'words' | 'lines' };
  const payload = data.payload as
    | { strategy: 'text'; segments: { op: string; value: string }[]; stats: DiffStats }
    | { strategy: 'rows'; rows: { op: string; value: string }[]; stats: DiffStats }
    | null;

  if (!payload) {
    return 'No diff — earliest version or non-diffable artifact type.';
  }

  // What the counts count (self-describing responses M6); a server before `unit` counts by strategy.
  const unit = payload.stats.unit ?? (payload.strategy === 'rows' ? 'lines' : 'words');
  const header = `Changes vs v${data.baseVersion}  ` +
    `${ANSI.green}+${payload.stats.added}${ANSI.reset} ${ANSI.red}-${payload.stats.removed}${ANSI.reset} ${unit}\n`;

  if (payload.strategy === 'text') {
    let body = '';
    for (const s of payload.segments) {
      if (s.op === 'insert') body += `${ANSI.green}${s.value}${ANSI.reset}`;
      else if (s.op === 'delete') body += `${ANSI.red}${s.value}${ANSI.reset}`;
      else body += `${ANSI.dim}${s.value}${ANSI.reset}`;
    }
    return header + '\n' + body;
  }

  const lines = payload.rows.map((r) => {
    if (r.op === 'insert') return `${ANSI.green}+ ${r.value}${ANSI.reset}`;
    if (r.op === 'delete') return `${ANSI.red}- ${r.value}${ANSI.reset}`;
    return `  ${ANSI.dim}${r.value}${ANSI.reset}`;
  });
  return header + '\n' + lines.join('\n');
};

/** `rip connection get/create/rotate/disable` — one connection (secret never shown). */
export const formatConnection: Formatter = (data) => {
  const c = data as Record<string, any>;
  const scope = c.ownerType === 'team' ? `team (${c.teamId})` : 'personal';
  const lines = [
    `${c.name}  [${c.id}]`,
    `  scope:    ${scope}`,
    `  base_url: ${c.baseUrl}`,
    `  auth:     ${c.authType}${c.authHeaderName ? ` (${c.authHeaderName})` : ''}`,
  ];
  if (c.credential) {
    const restricted = c.credential.restricted ? ', restricted' : '';
    lines.push(`  credential: ${c.credential.name} (${c.credential.kind}${restricted})  [${c.credential.id}]`);
  }
  lines.push(
    Array.isArray(c.allowedPaths) && c.allowedPaths.length
      ? `  rules:    ${c.allowedPaths.join(', ')}`
      : '  rules:    any method, any path',
  );
  if (c.defaultHeaders && Object.keys(c.defaultHeaders).length) {
    lines.push(`  headers:  ${Object.keys(c.defaultHeaders).join(', ')}`);
  }
  if (c.defaultQuery && Object.keys(c.defaultQuery).length) {
    lines.push(`  query:    ${Object.keys(c.defaultQuery).join(', ')}`);
  }
  lines.push(`  limits:   ${c.rateLimitPerMin}/min, ${c.dailyQuota}/day`);
  if (typeof c.canCall === 'boolean') lines.push(`  can call: ${c.canCall ? 'yes' : 'no'}`);
  if (c.disabledAt) lines.push(`  disabled: ${c.disabledAt}`);
  return lines.join('\n');
};

/** `rip connection list` — one row per connection. */
export const formatConnectionList: Formatter = (data) => {
  const rows = data as unknown as Array<Record<string, any>>;
  if (!Array.isArray(rows) || rows.length === 0) return 'No connections.';
  return rows
    .map((c) => {
      const scope = c.ownerType === 'team' ? 'team' : 'personal';
      const dis = c.disabledAt ? '  (disabled)' : '';
      return `${String(c.name).padEnd(20)} ${scope.padEnd(8)} ${c.baseUrl}  [${c.id}]${dis}`;
    })
    .join('\n');
};

/** `rip connection log` — one row per call, newest first; a call with no answer shows its error code. Another member sent the path: {@link terminalText}. */
export const formatConnectionLog: Formatter = (data) => {
  const rows = data as unknown as Array<Record<string, any>>;
  if (!Array.isArray(rows) || rows.length === 0) return 'No calls.';
  return rows
    .map((c) => {
      const status = [c.status, c.errorCode].filter((v) => v !== null && v !== undefined).join(' ') || 'no status';
      const operation = c.operation ? `  operation ${c.operation}` : '';
      return `${c.createdAt}  ${String(c.method).padEnd(6)} ${terminalText(String(c.path))}  ${status}  ${c.latencyMs}ms${operation}  by ${c.callerAccountId}`;
    })
    .join('\n');
};

/** An operation's class with the kinds that decide it: `read`, `write (adds)`. */
function operationClass(o: Record<string, any>): string {
  const kinds = Array.isArray(o.kinds) && o.kinds.length ? ` (${o.kinds.join(', ')})` : '';
  return `${o.class}${kinds}`;
}

/** `rip connection operation add|get|update` — one operation, with the tool name hosts list it under. */
export const formatConnectionOperation: Formatter = (data) => {
  const o = data as Record<string, any>;
  const lines = [
    `${o.name}  [${o.id}]`,
    `  tool:     ${o.toolName}`,
    `  title:    ${o.title}`,
    `  call:     ${o.method} ${o.path}`,
    `  class:    ${operationClass(o)}`,
  ];
  const properties = o.inputSchema?.properties;
  if (properties && Object.keys(properties).length) {
    const required = new Set<string>(Array.isArray(o.inputSchema.required) ? o.inputSchema.required : []);
    const fields = Object.entries(properties as Record<string, any>)
      .map(([field, schema]) => `${field}${required.has(field) ? '' : '?'}: ${schema?.type ?? 'any'}`);
    lines.push(`  input:    ${fields.join(', ')}`);
  } else {
    lines.push('  input:    none');
  }
  if (o.fixedBody) lines.push(`  body:     ${JSON.stringify(o.fixedBody)}`);
  if (o.placements && Object.keys(o.placements).length) {
    lines.push(`  places:   ${Object.entries(o.placements).map(([field, pointer]) => `${field} → ${pointer}`).join(', ')}`);
  }
  lines.push(`  returns:  ${o.responsePointer ?? 'the whole answer'}`);
  lines.push(`  ${o.description}`);
  return lines.join('\n');
};

/** `rip connection operation list` — one row per operation. */
export const formatConnectionOperationList: Formatter = (data) => {
  const rows = data as unknown as Array<Record<string, any>>;
  if (!Array.isArray(rows) || rows.length === 0) return 'No operations.';
  return rows
    .map((o) => `${String(o.toolName).padEnd(32)} ${`${o.method} ${o.path}`.padEnd(40)} ${String(o.class).padEnd(9)} ${o.title}  [${o.id}]`)
    .join('\n');
};

/** `rip credential create|get|update|rotate` — one credential; never its key. */
export const formatCredential: Formatter = (data) => {
  const c = data as Record<string, any>;
  const scope = c.ownerType === 'team' ? `team (${c.teamId})` : 'personal';
  const lines = [
    `${c.name}  [${c.id}]`,
    `  scope:    ${scope}`,
    `  kind:     ${c.kind}`,
  ];
  if (Array.isArray(c.scopes) && c.scopes.length) lines.push(`  scopes:   ${c.scopes.join(', ')}`);
  if (c.restricted) {
    const users = Array.isArray(c.users) ? c.users : [];
    const named = users.map((u: Record<string, any>) => (u.alias ? `${u.alias} (${u.accountId})` : u.accountId));
    lines.push(`  users:    ${named.length ? named.join(', ') : 'nobody (restricted, no named users)'}`);
  } else if (c.ownerType === 'team') {
    lines.push('  users:    every team member');
  }
  const connections = Array.isArray(c.connections) ? c.connections : [];
  lines.push(
    `  used by:  ${connections.length ? connections.map((x: Record<string, any>) => `${x.name} [${x.id}]`).join(', ') : 'no connections'}`,
  );
  lines.push(`  created:  ${c.createdAt}`);
  if (c.rotatedAt) lines.push(`  rotated:  ${c.rotatedAt}`);
  return lines.join('\n');
};

/** `rip credential list` — one row per credential. */
export const formatCredentialList: Formatter = (data) => {
  const rows = data as unknown as Array<Record<string, any>>;
  if (!Array.isArray(rows) || rows.length === 0) return 'No credentials.';
  return rows
    .map((c) => {
      const scope = c.ownerType === 'team' ? 'team' : 'personal';
      const used = Array.isArray(c.connections) ? c.connections.length : 0;
      const restricted = c.restricted ? '  (restricted)' : '';
      return `${String(c.name).padEnd(20)} ${scope.padEnd(8)} ${String(c.kind).padEnd(22)} ${used} connection${used === 1 ? '' : 's'}  [${c.id}]${restricted}`;
    })
    .join('\n');
};

/** An account as the server names an actor: `former` comes only for a deleted person, whose alias is null. */
export interface ActorAccountView {
  id: string;
  alias: string | null;
  former?: true;
}

/** Anyone but the reader: `Former member`, `~alias`, or their full account id when they have no alias. */
function accountName(account: { id?: string; alias?: string | null; former?: boolean }): string {
  if (account.former) return 'Former member';
  // Names the server sends are cleaned for the terminal: no escape, override or line break acts here (review fix B1).
  return account.alias ? `~${terminalText(account.alias)}` : (account.id ?? '-');
}

/** Who holds a task, as the server projects it (`holder`, plan D5). */
export interface TaskHolderView {
  account: ActorAccountView;
  agent: { name: string } | null;
  surface: string | null;
  inBrowser: boolean;
  since: string;
  leaseExpiresAt: string | null;
  mine: boolean;
  heldByCaller: boolean;
  /** The number of the attempt that is open; null: a hold taken before attempts were numbered. Absent from an older server. */
  attemptNumber?: number | null;
  /** Sent only when true: Tokenrip itself holds it, doing a routine (file assessments and cleanup plan M4); no key, no lease. */
  tokenrip?: true;
}

/** The holder in History's who-words: "Tokenrip" for Tokenrip itself. */
function holderWho(holder: TaskHolderView): string {
  return whoWords({
    mine: holder.mine, alias: holder.account.alias, accountId: holder.account.id, former: holder.account.former,
    agentName: holder.agent?.name, surface: holder.surface, inBrowser: holder.inBrowser, tokenrip: holder.tokenrip === true,
  });
}

/** The holder in who-words, with since, an agent hold's lease and the number of its attempt. */
export function taskHolderLine(holder: TaskHolderView): string {
  return `${holderWho(holder)} since ${holder.since}${holder.leaseExpiresAt ? `, lease until ${holder.leaseExpiresAt}` : ''}${holder.attemptNumber ? `, attempt ${holder.attemptNumber}` : ''}`;
}

/**
 * A person or one agent in a task role, as the server projects it (feed, review and instructions plan
 * D3). `agent.id` is the handle anyone names as `agent:<handle>`; `agent.name` comes for a key on the
 * reader's own account, and for another account's agent with a handle in the workspace (named threads plan P9).
 */
export interface TaskPrincipalView {
  account: ActorAccountView;
  agent: { id: string | null; name: string | null; harness: string | null } | null;
  mine: boolean;
  isCaller: boolean;
  /**
   * Sent only when true: Tokenrip itself, the platform account, doing a playbook's routine (file
   * assessments and cleanup plan M2). A member of no workspace: it reads "Tokenrip", never its alias.
   */
  tokenrip?: true;
}

/**
 * A principal in Activity's words, as holders read: `You` (the account's operator), `You · Grok (Claude Code)`
 * (one of your agents; `· this agent` when it is the caller), `~alek`, another person's agent by its name beside
 * whose it is, `connie (~alek's agent) · Codex` (named threads plan D3), else `~alek's agent · Codex`, and
 * `Tokenrip` for Tokenrip itself.
 */
export function principalWho(p: TaskPrincipalView): string {
  if (p.tokenrip) return 'Tokenrip';
  const harness = p.agent?.harness ? harnessName(p.agent.harness) : null;
  // An agent's name has no character rule: cleaned for the terminal, as `accountName` cleans an alias.
  const name = p.agent?.name ? terminalText(p.agent.name) : null;
  if (p.mine) {
    if (!p.agent) return 'You';
    const words = name ? `You · ${name}${harness ? ` (${harness})` : ''}` : `You · ${harness ?? 'an agent'}`;
    return p.isCaller ? `${words} · this agent` : words;
  }
  const person = accountName(p.account);
  if (!p.agent) return person;
  const agent = name ? `${name} (${person}'s agent)` : `${person}'s agent`;
  return `${agent}${harness ? ` · ${harness}` : ''}`;
}

/** The principal's words, then the handle to name an agent by. */
function principalLine(p: TaskPrincipalView): string {
  return p.agent?.id ? `${principalWho(p)}  [agent:${p.agent.id}]` : principalWho(p);
}

/**
 * Whose instructions approved a task on its own: "Grok's instructions", "your instructions" (the caller's own), "~alek's
 * agent's instructions", and another person's agent by its name "the instructions of connie (~alek's agent)" (named threads
 * plan D3, as the dashboard says it).
 */
function instructionsWords(p: TaskPrincipalView): string {
  const name = p.agent?.name ? terminalText(p.agent.name) : null;
  if (p.mine && p.isCaller) return 'your instructions';
  if (p.mine) return `${name ? `${name}'s` : "your agent's"} instructions`;
  return name ? `the instructions of ${name} (${accountName(p.account)}'s agent)` : `${accountName(p.account)}'s agent's instructions`;
}

/** A round's verdict in words; an open round (null) is in review. */
const ROUND_VERDICT_WORDS: Record<string, string> = {
  approved: 'approved', sent_back: 'sent back', cancelled: 'cancelled', withdrawn: 'withdrawn', replaced: 'replaced', answered: 'answered',
};
export function verdictWords(verdict: string | null | undefined): string {
  return verdict ? (ROUND_VERDICT_WORDS[verdict] ?? verdict) : 'in review';
}

/**
 * A round's verdict (null: open). A server before the rename sends only `outcome`, the same value
 * (window round-outcome-field-window), so a new CLI still reads an old server.
 */
export function verdictOf(round: { verdict?: string | null; outcome?: string | null }): string | null {
  return round.verdict ?? round.outcome ?? null;
}

/** A task's latest round as summaries carry it (task rounds plan M5): "round 2 · sent back", "round 1 · in review". */
// `outcome`: an older server's name for the verdict (window round-outcome-field-window), read by `verdictOf`.
export function roundWords(round: { number: number; verdict?: string | null; outcome?: string | null }): string {
  return `round ${round.number} · ${verdictWords(verdictOf(round))}`;
}

/**
 * Who closed a round, in words: "by ~ana", "on its own: Grok's instructions v4", or nothing when the
 * round names no one (a replaced round).
 */
function deciderWords(r: Record<string, any>): string {
  if (r.byInstructions) return ` on its own: ${instructionsWords(r.byInstructions.agent as TaskPrincipalView)} v${r.byInstructions.version}`;
  return r.decidedBy ? ` by ${principalWho(r.decidedBy as TaskPrincipalView)}` : '';
}

/** An approval that went on as finished work was reopened (`approvalKept`, tasks that wait plan M12): nobody handed anything in, so it is no review. */
const KEPT = 'approval kept';

/** `waitsOn.to` in words, after "to". */
const WAITS_ON_TO_WORDS: Record<string, string> = {
  do: 'do it', decide: 'decide', answer: 'answer', finish: 'finish', retry: 'retry or cancel it', continue: 'continue or cancel it', arrive: 'arrive', choose: 'say what it waits for now',
};

/**
 * Who a task waits on and why, from the server's `waitsOn` (task turns plan M7): "~alek to decide",
 * "anyone (you) to do it". `who` names the field of the same task that holds the principal, read in
 * the who-words that field prints in elsewhere. An unaddressed review, a failed task and a stopped one read
 * "any person who can edit tasks": only a person decides, retries or continues one. "(you)" marks a task waiting on the reader, unless the who-words
 * already say so ("You …", "… this agent"). Null when the task waits on no one (finished) or the
 * server sent no `waitsOn`.
 */
export function waitsOnWords(t: Record<string, any>): string | null {
  const waits = t.waitsOn;
  if (!waits || typeof waits !== 'object') return null;
  let who: string;
  // A task it waits for was cancelled: whoever can edit tasks, an agent too, says what it waits for now.
  if (waits.to === 'choose') who = 'anyone who can edit tasks';
  else if (waits.who === 'anyone') who = ['decide', 'answer', 'retry', 'continue'].includes(waits.to) ? 'any person who can edit tasks' : 'anyone';
  else if (waits.who === 'holder' && t.holder) who = holderWho(t.holder as TaskHolderView);
  else if ((waits.who === 'assignee' || waits.who === 'reviewer') && t[waits.who]) who = principalWho(t[waits.who] as TaskPrincipalView);
  // A Scheduled task waits on its time, not on anyone (task scheduling plan M8).
  else if (waits.who === 'schedule') who = 'its scheduled time';
  // Nor does one that waits for other tasks (tasks that wait plan M2).
  else if (waits.who === 'tasks') who = 'other tasks';
  else who = `its ${waits.who}`;
  const marked = waits.you && !who.startsWith('You') && !who.endsWith('this agent');
  return `${who}${marked ? ' (you)' : ''} to ${WAITS_ON_TO_WORDS[waits.to] ?? waits.to}`;
}

/**
 * Since when a task has waited on whoever's turn it is, and when that agent was told of it: ` · since <time> · told at
 * <time>`, from the `since` and `toldAt` of a task's `waitsOn` or of a task the check lists. Empty while nobody's turn
 * runs (work in progress says since when beside its holder), for a task an agent filed for itself, and from an older
 * server, which sends neither.
 */
function waitingSinceWords(turn: { since?: unknown; toldAt?: unknown } | null | undefined): string {
  if (typeof turn?.since !== 'string') return '';
  return ` · since ${turn.since}${typeof turn.toldAt === 'string' ? ` · told at ${turn.toldAt}` : ''}`;
}

/**
 * Whether the task waits on an answer to a question (agent requests to a person plan M6): its `waitsOn`
 * says so, or, from a reply without one, its latest round asks a question and is open.
 */
function waitsForAnswer(t: Record<string, any>): boolean {
  if (t.waitsOn && typeof t.waitsOn === 'object') return t.waitsOn.to === 'answer';
  const r = t.latestRound;
  return Boolean(r) && r.asks === 'answer' && verdictOf(r) === null;
}

/**
 * What a submission hands in, as the read lets it be sent (attempts and drafts plan M8): a text of its own, with the
 * draft's revision over one that waits for review, and where a person last saved a part of the draft (a reviewer's edit,
 * after a send back); or, where the draft holds work saved under names of its own, which
 * a text alone is refused over, that draft as it stands. A write's receipt carries no draft: a task sent back then names the
 * revision with no number, since its reviewer may have edited it, and the task's read supplies it. A refused move's answer
 * carries neither draft nor round, so a submission printed from it may be refused for the revision, which says so.
 */
function submitWith(t: Record<string, any>): string {
  const parts = (t.draft?.parts ?? []) as { name: string; savedBy?: { agent?: unknown; tokenrip?: boolean } | null }[];
  const named = ` --draft-revision ${t.draft?.revision ?? t.draftRevision ?? "<the draft's revision>"}`;
  if (parts.some(({ name }) => !/^(?:draft|file-(?:[1-9]|10))$/.test(name))) return named;
  const unsaved = t.draft === null || t.draftRevision === null || (t.draft === undefined && t.draftRevision === undefined && waitsForAnswer(t));
  const byPerson = parts.some(({ savedBy }) => savedBy?.agent === null && !savedBy.tokenrip);
  const unseen = t.draft === undefined && t.latestRound && verdictOf(t.latestRound) === 'sent_back';
  return ` --draft-file <path>${byPerson || unseen || (t.status === 'review' && !unsaved) ? named : ''}`;
}

/** A follow-up of a task as its whole read and its start carry it (one task per launch plan M5): `answer` null while it is open. */
interface FollowUpView {
  id: string;
  writer: TaskPrincipalView;
  role: string | null;
  text: string | null;
  part: string | null;
  at: string;
  seenAt: string | null;
  answer: { did: string; at: string } | null;
}
const openFollowUps = (t: Record<string, any>): FollowUpView[] => ((t.followUps ?? []) as FollowUpView[]).filter(({ answer }) => !answer);

/** What a hand-in answers, an option for each follow-up open on the task: by its id where the read lists them, else one to repeat. */
function answersWith(t: Record<string, any>): string {
  if (!t.followUpsOpen) return '';
  const open = openFollowUps(t);
  return open.length ? open.map(({ id }) => ` --did ${id}="…"`).join('') : ' --did <follow-up id>="…"';
}

/**
 * The commands that make each move the server lists in `moves`, each one runnable as written once
 * its placeholders are filled (no task move needs a why: call friction sweep plan M2), and decide prints its two choices as two
 * commands, never joined by `|`, which a shell reads as a pipe. Submit prints its two answers to what a yes
 * leads to when this read says neither the task nor a rule answers it. A question's decide is its answer
 * (agent requests to a person plan M6): by a choice's number, unless the round offers none, or in words.
 * A refused move's answer carries no revision, so decide then shows `<revision>`: the task's read
 * supplies it. Submit and done answer each follow-up open on the task ({@link answersWith}). A draft that changes files of the workspace carries what finishing covers (`draft.covers`, attempts and
 * drafts plan M10): approve and done then name the draft too, as the server writes what it changes. An approval or a
 * completion refused because what it covers changed (`reviewChanged`) prints that read in its command's place: the
 * revision may not have moved, so the command without `--covers` would finish what changed unseen. A move this CLI does not know prints as its word.
 */
function moveCommands(move: string, t: Record<string, any>, reviewChanged: boolean): string[] {
  const id = t.id ?? '<id>';
  // A draft that changes files: what finishing covers, and the revision that names it.
  const changes = typeof t.draft?.covers === 'string' ? t.draft as { covers: string; revision: number } : null;
  const draftNamed = changes ? ` --draft-revision ${changes.revision}` : '';
  switch (move) {
    case 'start': return [`rip task start ${id}`];
    case 'stop': return [`rip task stop ${id}`];
    case 'complete': return [reviewChanged ? `rip task show ${id}` : `rip task done ${id}${changes ? `${draftNamed} --covers ${changes.covers}` : ''}${answersWith(t)}`];
    case 'fail': return [`rip task fail ${id} --result "…"`];
    case 'cancel': return [`rip task cancel ${id}`];
    case 'reopen': return [`rip task reopen ${id}`];
    case 'submit': {
      const submit = `rip task submit ${id}${submitWith(t)}${answersWith(t)}`;
      // The submission says what a yes leads to, unless the last one did, that nothing does included (a line struck with its yes said it once), or a
      // task that waits for it or a rule of its playbook does (`whenDone`).
      const said = t.latestRound?.nothingFollows || (t.latestRound?.onYes && !t.latestRound.onYesSkipped);
      const unsaid = !said && Array.isArray(t.whenDone) && t.whenDone.length === 0;
      return unsaid ? [`${submit} --on-yes "<what you will do on this task after a yes>"`, `${submit} --nothing-follows`] : [submit];
    }
    case 'ask': return [`rip task ask ${id} --question "…"`];
    case 'decide': {
      const expected = `--expected-revision ${t.revision ?? '<revision>'}`;
      if (waitsForAnswer(t)) {
        const options = t.latestRound?.question?.options;
        const words = `rip task decide ${id} --answer --comment "…" ${expected}`;
        return Array.isArray(options) && options.length === 0 ? [words] : [`rip task decide ${id} --answer --option <n> ${expected}`, words];
      }
      const sendBack = `rip task decide ${id} --send-back --comment "…" ${expected}`;
      // Approved and not finished: there is only the yes to take back.
      if (t.status !== undefined && t.status !== 'review') return [sendBack];
      // What a yes covers, as this read shows it: sent back, the approval is refused when the draft itself changed since.
      const covers = typeof t.latestRound?.covers === 'string' ? ` --covers ${t.latestRound.covers}` : '';
      const approve = reviewChanged ? `rip task show ${id}` : `rip task decide ${id} --approve ${expected}${covers}${draftNamed}`;
      return [approve, sendBack];
    }
    case 'report': return [`rip task report ${id} --result "…"`];
    default: return [move];
  }
}

/**
 * The task's answer as lines (`rip task show`, and a refused move's `task`): `Waits on:` (since when, and when its
 * agent was told: {@link waitingSinceWords}), `Blocked:` when the reader's sign-in cannot make the move expected of it,
 * and `You can:`, each
 * open move as its command (decide as its two) in the order sent, or "nothing right now". A field the server did not
 * send prints no line, so an older server prints none. `reviewChanged`: the answer of an approval or a completion refused
 * because what it covers changed ({@link moveCommands}).
 */
export function taskAnswerLines(t: Record<string, any>, reviewChanged = false): string[] {
  const lines: string[] = [];
  const waits = waitsOnWords(t);
  if (waits) lines.push(`Waits on:   ${waits}${waitingSinceWords(t.waitsOn)}`);
  if (waits && t.waitsOn.blocked) lines.push(`Blocked:    this sign-in cannot make that move (${t.waitsOn.blocked})`);
  if (Array.isArray(t.moves)) {
    const moves = t.moves as string[];
    if (moves.length) lines.push('You can:', ...moves.flatMap((move) => moveCommands(move, t, reviewChanged)).map((command) => `  ${command}`));
    else lines.push('You can:    nothing right now');
  }
  return lines;
}

/** A stop as the server sends it (stop and silence plan M1): `comment` is the words left with it, null for none. */
interface TaskStoppedView {
  at: string;
  by: TaskPrincipalView | null;
  comment?: string | null;
}

/** Who stopped a task and when: "~alek at <time>". */
export function stoppedWords(stopped: TaskStoppedView): string {
  return `${stopped.by ? principalWho(stopped.by) : 'someone'} at ${stopped.at}`;
}

/** The stop of a task that has one; null when it is not stopped, or an older server sends none. */
const stopOf = (t: Record<string, any>): TaskStoppedView | null => (t.stopped && typeof t.stopped === 'object' ? t.stopped : null);

/** The most characters of a stop's words in a row: `rip task show` prints them whole. */
const STOP_WORDS_IN_ROW = 60;

/**
 * Who a listed task is with, after its latest round and, on a stopped one, who stopped it, when and the start of the
 * words left with it. From a server that sends `waitsOn`: who it
 * waits on and why (a finished task, which waits on no one, keeps who it was for). From an older
 * one: its holder, who an In review task waits on, or who it is for.
 */
function taskWho(t: Record<string, any>): string {
  const parts: string[] = t.latestRound ? [roundWords(t.latestRound)] : [];
  const stop = stopOf(t);
  if (stop) parts.push(`stopped by ${stoppedWords(stop)}${stop.comment ? `: ${terminalText(shortWords(stop.comment, STOP_WORDS_IN_ROW))}` : ''}`);
  // A Scheduled task (task scheduling plan M8): when it becomes To do, and who it is for.
  if (t.status === 'scheduled' && typeof t.scheduledFor === 'string') {
    parts.push(`at ${scheduledWords(t.scheduledFor)}`);
    if (t.assignee) parts.push(`for ${principalWho(t.assignee as TaskPrincipalView)}`);
    return parts.join(' · ');
  }
  const waits = waitsOnWords(t);
  // A Waiting task (tasks that wait plan M3): the time it keeps, and who it is for, as a Scheduled one says them.
  if (t.status === 'waiting') {
    if (waits) parts.push(`waits on ${waits}`);
    if (typeof t.scheduledFor === 'string') parts.push(`not before ${scheduledWords(t.scheduledFor)}`);
    if (t.assignee) parts.push(`for ${principalWho(t.assignee as TaskPrincipalView)}`);
    return parts.join(' · ');
  }
  if (waits) parts.push(`waits on ${waits}`);
  else if (t.holder && !('waitsOn' in t)) parts.push(holderWho(t.holder as TaskHolderView));
  else if (t.status === 'review' && !('waitsOn' in t)) parts.push(`waiting on ${t.reviewer ? principalWho(t.reviewer as TaskPrincipalView) : 'anyone'}`);
  else if (t.assignee) parts.push(`for ${principalWho(t.assignee as TaskPrincipalView)}`);
  return parts.join(' · ');
}

/** Multi-line text indented under its label, whole. */
function indented(text: string, indent = '  '): string[] {
  return String(text).split('\n').map((line) => (line ? `${indent}${line}` : ''));
}

/** A task's playbook as one column: its name cleaned for the terminal, `-` when it follows none. */
function taskPlaybookColumn(t: Record<string, any>): string {
  return t.playbook && typeof t.playbook === 'object' ? playbookName(t.playbook.name) : '-';
}

/** A playbook a task or a start names (`{ id, name, archived? }`): "Process call  [<id>]", archived said; `fallback` for none. */
function playbookRefWords(p: Record<string, any> | null | undefined, fallback: string): string {
  if (!p || typeof p !== 'object') return fallback;
  return `${playbookName(p.name)}  [${p.id}]${p.archived ? '  (archived)' : ''}`;
}

/** A task's labels as one line (`client:acme, urgent`); empty when it has none, or the server sends none. */
function taskLabels(t: Record<string, any>): string {
  return Array.isArray(t.labels) ? (t.labels as string[]).join(', ') : '';
}

/** `rip task list` — one row per task: the status as sent, its playbook, title, then who it waits on and why (an older server: who holds it, who it waits on, or who it is for), the id, how many follow-ups are open on it when any are, and its labels. */
export const formatTaskList: Formatter = (data) => {
  const tasks = ((data as any).tasks ?? []) as Array<Record<string, any>>;
  const nextCursor = (data as any).nextCursor as string | null;
  if (tasks.length === 0) return 'No tasks.';
  const lines = tasks.map((t) => {
    const who = taskWho(t);
    const labels = taskLabels(t);
    const open = t.followUpsOpen ? `  ${t.followUpsOpen} ${t.followUpsOpen === 1 ? 'follow-up' : 'follow-ups'} open` : '';
    return `${String(t.status).padEnd(9)} ${taskPlaybookColumn(t).padEnd(24)} ${String(t.title).slice(0, 60).padEnd(60)} ${who.padEnd(70)} [${t.id}]${open}${labels ? `  ${labels}` : ''}`;
  });
  // The cursor only encodes the active order's key, so it has to be replayed against the
  // same filters — printing a bare command would silently paginate a different query.
  if (nextCursor) lines.push(`\nMore: re-run with the same filters plus --cursor ${nextCursor}`);
  return lines.join('\n');
};

/**
 * The yes a task that is not finished stands on (tasks that wait plan M9): who gave it and when, and, when a later round (a
 * question) stands where the reader would find them, what was said with it and what its submitter does on it. Last, whose change of
 * the draft it does not cover.
 */
function standingYesLines(t: Record<string, any>): string[] {
  const yes = t.approvedRound;
  if (!yes?.at || t.status === 'done' || t.status === 'cancelled' || t.status === 'finishing') return [];
  const lines = ['', `Approved, not finished: round ${yes.number}${yes.by ? ` by ${principalWho(yes.by as TaskPrincipalView)}` : ''} at ${yes.at}`];
  if (t.latestRound?.number !== yes.number) {
    if (yes.words) lines.push('  Comment:', ...indented(yes.words, '    '));
    if (yes.onYes) lines.push('  On a yes:', ...indented(yes.onYes, '    '));
  }
  // Said at the pickup, before the work is done: whoever takes the task over is refused such a finish.
  lines.push('  If its playbook requires review and somebody other than the approver, or whoever they left the task for, changes the draft: submit it.');
  return lines;
}

/** A version as a round names it: "v3 (<id>)". */
function versionWords(version: { id: string; number: number } | null | undefined): string {
  return version ? `v${version.number} (${version.id})` : '-';
}

/** Why a change was not written (`finish.attention`), in words. */
const NOT_WRITTEN_WORDS: Record<string, string> = {
  deleted: 'the file was deleted',
  folder_deleted: 'its folder was deleted',
  type_changed: 'the file is another type now',
  saved_by_another: 'somebody else saved the change last',
  not_allowed: 'whoever finished the task may not make it',
  storage_limit: 'no storage was left for it',
  name_taken: 'its name was taken',
  failed: 'writing it failed',
};

/** What the caller's own completion would do with a change (`ifCompleted`), in words. */
const ifCompletedWords = (value: string): string => (value === 'written' ? value
  : `left out, ${value === 'not_allowed' ? 'you may not make it' : NOT_WRITTEN_WORDS[value] ?? terminalText(value)}`);

/** What moved around a draft, by the server's `CHANGED_SINCE_READ` (apps/backend/src/db/models/task-vocabulary.ts). */
const CHANGED_SINCE_WORDS: Record<string, string> = { targets: 'a file or folder it changes', starts: 'what finishing it starts' };

interface FinishCounts { total: number; pending: number; written: number; writtenOver: number; notWritten: number }

/** What became of a finish's changes, counted, as one line. */
function finishCountsLine(counts: FinishCounts): string {
  const said = [
    `${counts.written} written`,
    ...(counts.writtenOver ? [`${counts.writtenOver} written over a later version`] : []),
    ...(counts.notWritten ? [`${counts.notWritten} not written`] : []),
    ...(counts.pending ? [`${counts.pending} still to be written`] : []),
  ];
  return `File changes: ${said.join(', ')}`;
}

/** One change of a finish: the part, the file and what became of it, then what can be done about it. A server before `kept` and `next` says neither. */
function finishChangeLines(each: Record<string, any>, lead = ''): string[] {
  const file = each.artifact ? `${fileLabel(each.artifact)}  [${each.artifact.id}]` : 'a new file';
  const replaced = each.replaced && `, ${each.outcome === 'written_over' ? 'written over' : 'in place of'} ${versionWords(each.replaced)}${each.replaced.kept === undefined ? '' : `, which is ${keptWords(each.replaced.kept)}`}`;
  const became = each.outcome === 'not_written' ? `not written: ${NOT_WRITTEN_WORDS[each.reason] ?? terminalText(String(each.reason))}`
    : each.outcome === 'pending' ? `still to be written${each.tries ? `: it failed ${each.tries} ${each.tries === 1 ? 'time' : 'times'}${each.nextTryAt ? `, next tried ${each.nextTryAt}` : ''}` : ''}`
      : `${versionWords(each.version)}${replaced || (each.kind === 'create' ? ', a new file' : '')}`;
  return [`  ${lead}${terminalText(each.name)}: ${file}  ${became}`, ...(each.next ? [`    ${terminalText(String(each.next))}`] : [])];
}

/** What became of the file changes of the yes that finished a task (`finish`, lenient writes design § 5.8), then each that asks for a look; none of a yes that writes none. */
function finishLines(finish: Record<string, any> | undefined, taskId: string): string[] {
  const counts = finish?.counts as FinishCounts | undefined;
  if (!counts?.total) return [];
  const attention = (finish!.attention ?? []) as Array<Record<string, any>>;
  const more = counts.writtenOver + counts.notWritten - attention.length;
  return ['', finishCountsLine(counts), ...attention.flatMap((each) => finishChangeLines(each)),
    ...(attention.length && more > 0 ? [`  … and ${more} more: rip task show ${taskId} --finish-changes`] : [])];
}

/** `rip task show --finish-changes`: a page of every change of one finish, in order, and the commands for the page after it and the finish before. */
export const formatFinishChanges: Formatter = (data) => {
  const { taskId, finish, changes, nextAfter } = data as Record<string, any>;
  if (!finish) return `Task ${taskId} was never finished, or only before finishes were recorded.`;
  const command = `rip task show ${taskId} --finish-changes --finish`;
  return [
    `Finish ${finish.id} of task ${taskId}: ${finish.endedAt ? `ended ${finish.endedAt}` : 'finishing'}, accepted ${finish.acceptedAt}`,
    finishCountsLine(finish.counts),
    ...((changes as Array<Record<string, any>>).length ? changes.flatMap((each: Record<string, any>) => finishChangeLines(each, `${each.position}. `)) : ['  No changes here.']),
    ...(nextAfter ? [`More: ${command} ${finish.id} --after ${nextAfter}`] : []),
    ...(finish.earlier ? [`The finish before this one: ${command} ${finish.earlier}`] : []),
  ].join('\n');
};

/** A part of the work saved to a task (attempts and drafts plan M6), as a read, a save's receipt and a refused save name it. */
export interface DraftPartView {
  name: string;
  changedIn: number;
  savedBy?: TaskPrincipalView;
  savedAt?: string;
  kind: string;
  mimeType?: string | null;
  sizeBytes?: number | null;
  text?: string | null;
  textCut?: boolean;
  artifact?: { id: string; name?: string; title?: string | null; version?: { id: string; number: number | null }; versionKept?: false; inTrash?: boolean } | null;
  target?: Record<string, any> | null;
  /** What the caller's own completion of the task would do with its change: `written`, or why it would be left (the server's `TASK_DRAFT_IF_COMPLETED`). */
  ifCompleted?: string;
}

/** What a part is: a file of the workspace at its version (said, when that one is no longer kept), else its media type and size. */
export function draftPartKind(part: Pick<DraftPartView, 'kind' | 'mimeType' | 'sizeBytes' | 'artifact'>): string {
  if (part.kind === 'removed') return 'taken out of the draft';
  if (part.kind === 'file') {
    if (!part.artifact) return 'a workspace file (deleted)';
    const { id, version, versionKept, inTrash } = part.artifact;
    const at = !version ? '' : version.number === null || versionKept === false ? `, at a version no longer kept (${version.id})` : `  v${version.number} (${version.id})`;
    return `the workspace file ${fileLabel(part.artifact)}  [${id}]${at}${inTrash ? ', in the trash' : ''}`;
  }
  return [part.mimeType ? terminalText(part.mimeType) : null, typeof part.sizeBytes === 'number' ? fileSizeWords(part.sizeBytes) : null].filter(Boolean).join(', ') || part.kind;
}

/** A part as one line: its name, what it is, the revision it last changed in (the `--from` of a save over it) and whose words it holds. */
export function draftPartWords(part: DraftPartView): string {
  return `${part.name}  ${draftPartKind(part)}, last changed in ${part.changedIn}${part.savedBy ? ` by ${principalWho(part.savedBy)}` : ''}`;
}

/** What a draft's target says it was made from when its save named, by number, a version the server could no longer find (the server's `UNKNOWN_VERSION`). */
const UNKNOWN_VERSION = '00000000-0000-0000-0000-000000000000';

/** What approving a part would change in the workspace, and whether what it was aimed at has moved since. */
export function draftTargetWords(target: Record<string, any>): string {
  if (target.kind === 'replace') {
    const { id, number } = (target.fromVersion ?? {}) as { id?: string; number?: number | null };
    const from = number ? `v${number}` : !id || id === UNKNOWN_VERSION ? 'a version no longer kept' : `a version no longer kept (${id})`;
    if (!target.artifact) return `a new version of a file, made from ${from}; that file was deleted since`;
    const now = target.currentVersion?.number ? `: it is at v${target.currentVersion.number} now` : '';
    const moved = target.moved === 'changed' ? `; the file changed since${now}` : target.moved === 'deleted' ? '; the file is in the trash' : '';
    return `a new version of ${fileLabel(target.artifact)}  [${target.artifact.id}], made from ${from}${moved}`;
  }
  const where = target.folder ? `in the folder ${terminalText(String(target.folder.slug))}` : target.moved === 'folder_deleted' ? 'in a folder that was deleted since' : "in the workspace's root";
  const taken = target.moved === 'name_taken' ? `; a file has that name there now${target.nameHolder ? `  [${target.nameHolder.id}]` : ''}` : '';
  return `a new file, ${terminalText(String(target.name))} (${target.type}), ${where}${taken}`;
}

/** The same as `--target` takes it on a part, or undefined where its file or folder is gone, or its name is not one the flag can say. */
export function draftTargetFlag(target: Record<string, any>): string | undefined {
  if (target.kind === 'replace') return target.artifact ? `replace:${target.artifact.id}@${target.fromVersion.number ?? target.fromVersion.id}` : undefined;
  if (target.moved === 'folder_deleted' || String(target.name).includes('/')) return undefined;
  return workspaceShellArgument(`create:${target.type}:${target.folder ? `${target.folder.slug}/` : ''}${target.name}`);
}

/** How the attempt a draft was last saved in ended, in a few words; whoever closed it is named where a person or an agent did. */
const ATTEMPT_ENDED_WORDS: Record<string, (who: string) => string> = {
  handed_in: () => 'handed in', gave_back: (who) => `put down by ${who}`, timed_out: () => 'timed out', replaced: (who) => `taken over by ${who}`,
  stopped: (who) => `stopped by ${who}`, task_closed: (who) => `ended when ${who} closed the task`, access_removed: () => 'ended when its agent lost access',
  launch_ended: () => 'ended without handing in', split: (who) => `put down by ${who} to wait for its parts`, held: (who) => `ended when ${who} opened earlier work again`,
};

/**
 * The work saved to a task: its newest revision, who saved it and how that attempt stands, then each part in order, with
 * its text (`text`, on a read) as `savedBy` wrote it. A text that is only its start, and content that is not text, read
 * whole by the part's name.
 */
function draftLines(draft: Record<string, any>, taskId: string): string[] {
  const { savedIn } = draft;
  const ended = savedIn?.ended ? `, ${ATTEMPT_ENDED_WORDS[savedIn.ended.how]?.(savedIn.ended.by ? principalWho(savedIn.ended.by) : 'someone') ?? 'over'} at ${savedIn.ended.at}` : '';
  const parts = (draft.parts ?? []) as DraftPartView[];
  const lines = [`Draft (revision ${draft.revision}, saved by ${principalWho(draft.savedBy)} at ${draft.savedAt}${savedIn ? `, attempt ${savedIn.attemptNumber}${ended}` : ''}):`];
  if (!parts.length) lines.push('  no parts: every part was taken out');
  const over = draft.writesOver as { files: number; by: TaskPrincipalView[] } | undefined;
  if (over) {
    const by = over.by.map(principalWho);
    lines.push(`  Finishing it writes over newer text in ${over.files} ${over.files === 1 ? 'file' : 'files'}${by.length ? `, by ${by.length > 1 ? `${by.slice(0, -1).join(', ')} and ` : ''}${by.at(-1)}` : ''}, which is kept.`);
  }
  for (const part of parts) {
    lines.push(`  ${draftPartWords(part)}`);
    if (part.target) lines.push(`    Once approved: ${draftTargetWords(part.target)}`);
    if (part.ifCompleted) lines.push(`    If you complete it: ${ifCompletedWords(part.ifCompleted)}`);
    if (typeof part.text === 'string') lines.push(...indented(part.text.replace(/\n+$/, ''), '    '));
    if (part.textCut) lines.push(`    … only its start: rip task part ${taskId} ${part.name}`);
    else if (part.kind === 'stored' && 'text' in part) lines.push(`    rip task part ${taskId} ${part.name} --out <path>`);
  }
  return lines;
}

/** How many follow-ups are open, and where they are: under it on a read that lists them, else in the task's read. */
function followUpsLine(t: Record<string, any>): string[] {
  if (!t.followUpsOpen) return [];
  return [`Follow-ups: ${t.followUpsOpen} open${openFollowUps(t).length ? ', listed below' : `: rip task show ${t.id} lists them`}`];
}

/** What the task's agent is asked beside the brief: each open one by the id that answers it, then those the open round, or the hand-in that finished the task, answered, with what was said. */
function followUpLines(t: Record<string, any>): string[] {
  const all = (t.followUps ?? []) as FollowUpView[];
  if (!all.length) return [];
  const lines = ['', `Follow-ups (${t.followUpsOpen ? `${t.followUpsOpen} open; a hand-in answers each` : 'none open'}):`];
  for (const { id, writer, role, text, part, at, seenAt, answer } of all) {
    const stands = answer ? `answered ${answer.at}` : seenAt ? `seen ${seenAt}` : 'not seen yet';
    lines.push(`  [${id}]  ${principalWho(writer)} (${role ?? 'no longer a member'}) at ${at}, ${stands}`);
    lines.push(...(text == null ? [`    Changed the part ${part}`] : indented(text.replace(/\n+$/, ''), '    ')));
    if (answer) lines.push('    Did:', ...indented(answer.did.replace(/\n+$/, ''), '      '));
  }
  return lines;
}

/** The message a task was opened from (one task per launch plan M17): who wrote it and where it is. What it asks is the task's body, printed as any task's. None, or a server before it, prints nothing. */
function openedFromLines({ openedFrom }: Record<string, any>): string[] {
  if (!openedFrom) return [];
  return ['', `Asked in a message by ${principalWho(openedFrom.writer)} (message ${openedFrom.messageId}, thread ${openedFrom.threadId}); the result is posted there as a reply.`];
}

/** `rip task save`: which parts it changed, how many follow-ups are open on the task, then the draft as it stands, without the texts just sent. */
export const formatTaskSaved: Formatter = (data) => {
  const task = taskPrintable(data) as Record<string, any>;
  const { id, changed, draft } = task;
  const names = (changed ?? []) as string[];
  return [
    names.length ? `Saved to task ${id}: ${names.join(', ')}` : `Nothing changed: task ${id} has every part as it was sent`,
    ...followUpsLine(task),
    ...(draft ? draftLines(draft, id) : []),
  ].join('\n');
};

/** `rip task part --out`: where the content went, and which part it is at which revision. */
export const formatDraftPartWritten: Formatter = (data) => `Saved: ${data.file}\nPart:  ${draftPartWords(data as unknown as DraftPartView)}`;

/**
 * A round's draft files (task rounds plan M7), one per part in the submitter's order: the file by
 * name and id at its version, the approver's edit, whether the file changed since (and its current
 * version), and the command that diffs it against its base (the same file in the latest earlier
 * round of the task that has it). A purged file, or one the task's readers may not open, reads as such. A version it
 * names that is no longer kept (`versionKept: false`) is said, with the file as it is now.
 */
function draftFileLines(parts: Array<Record<string, any>>): string[] {
  if (!parts.length) return [];
  const lines = ['  Files:'];
  for (const part of parts) {
    if (!part.artifact) {
      lines.push(`    ${part.position}. (deleted)`);
      continue;
    }
    const gone = part.versionKept === false;
    const handedIn = gone && !part.version ? 'the version handed in is no longer kept' : versionWords(part.version);
    const edit = part.editedVersion ? `, edited to ${versionWords(part.editedVersion)}` : gone && part.version ? ', edited to a version no longer kept' : '';
    const changed = gone && !part.editedVersion && part.current ? `: now ${versionWords(part.current)}` : part.changedSince ? `, changed since: now ${versionWords(part.current)}` : part.current ? '' : ', in the trash';
    lines.push(`    ${part.position}. ${fileLabel(part.artifact)}  [${part.artifact.id}]  ${handedIn}${edit}${changed}`);
    const shown = part.editedVersion ?? part.version;
    if (part.base && shown) {
      lines.push(`       changes since round ${part.base.round}: rip artifact diff --version-id ${shown.id} --base ${part.base.versionId}`);
    }
  }
  return lines;
}

/** A round's verdict with who closed it and when: "sent back by ~ana at …", "in review (waiting for a decision)" (a question's: "… for an answer"). */
function roundVerdictLine(r: Record<string, any>): string {
  const verdict = verdictOf(r);
  if (!verdict) return r.asks === 'answer' ? 'in review (waiting for an answer)' : 'in review (waiting for a decision)';
  if (r.approvalKept) return `${KEPT}${deciderWords(r)} at ${r.decidedAt}`;
  return `${verdictWords(verdict)}${deciderWords(r)} at ${r.decidedAt}${r.edits?.text != null ? ', with an edit' : ''}`;
}

/**
 * One round whole (`rip task show`): its submitter and verb, how it ended, the decision
 * comment, the draft, the approver's edit and, on an open round, a reviewer's saved edit. The text
 * the approved round leaves as the task's result is printed once, as Approved text, so here the draft is left out when it
 * is that text, and the edit always is.
 */
function roundLines(heading: string, r: Record<string, any>, approvedNumber: number | null, taskId: string): string[] {
  if (r.asks === 'answer') return questionRoundLines(heading, r);
  const approved = r.number === approvedNumber;
  const lines = ['', `${heading}:`];
  if (!r.approvalKept) lines.push(`  Submitted:  ${principalWho(r.submittedBy as TaskPrincipalView)} at ${r.submittedAt}`);
  if (r.approveVerb) lines.push(`  Approve:   ${r.approveVerb}`);
  if (r.onYes) lines.push(r.onYesSkipped ? '  On a yes (struck out by the approver, so not to be done):' : '  On a yes:', ...indented(r.onYes, '    '));
  else if (r.nothingFollows) lines.push('  On a yes:   nothing follows');
  lines.push(`  Verdict:   ${roundVerdictLine(r)}`);
  lines.push(...roundCommentLines(r));
  const draft = r.draft?.text;
  if (draft != null && !(approved && r.edits?.text == null)) {
    lines.push(`  Draft:${r.draft?.textBase ? ` (changes since round ${r.draft.textBase}: rip task show ${taskId} --round ${r.draft.textBase})` : ''}`, ...indented(draft, '    '));
  }
  if (r.edits?.text != null && !approved) lines.push('  Edited text:', ...indented(r.edits.text, '    '));
  // A reviewer's edit saved on the open round (review text save plan M3): an approval that sends no text applies it.
  if (r.savedEdit) {
    const by = r.savedEdit.savedBy ? `by ${principalWho(r.savedEdit.savedBy as TaskPrincipalView)} ` : '';
    lines.push(`  Saved edit (${by}at ${r.savedEdit.savedAt}; approving without --edited-draft-file applies it):`, ...indented(r.savedEdit.text, '    '));
  }
  lines.push(...draftFileLines((r.draft?.artifacts ?? []) as Array<Record<string, any>>));
  return lines;
}

/** A round's decision comment: its id, then its text indented, or that it was deleted. */
function roundCommentLines(r: Record<string, any>): string[] {
  if (!r.comment) return [];
  const lines = [`  Comment:   [${r.comment.id}]${r.comment.body == null ? ' (deleted)' : ''}`];
  if (r.comment.body != null) lines.push(...indented(String(r.comment.body).replace(/\n+$/, ''), '    '));
  return lines;
}

/**
 * Author text printed to a terminal (agent requests to a person plan M6): a question and its choices
 * come from another account, so no control or format character of theirs reaches the reader's
 * terminal. It removes what the server's own rule for shown text removes
 * (`apps/backend/src/api/validation/hidden-characters.ts`): the control characters (C0, DEL, C1), which
 * could move the cursor, clear the screen or retitle the window; the format characters (the
 * bidirectional marks, embeddings, overrides and isolates, which reorder what is read; zero-width
 * spaces, word joiners, the BOM and tag characters, which hide text or make two choices look alike);
 * and the line and paragraph separators. ZWNJ and ZWJ stay: emoji sequences and Persian and Indic text
 * need them. The line break and the tab stay in text of several lines; a carriage return goes, so CRLF
 * ends a line as LF. On one line (a choice's label), a tab or a line break reads as a space. `--json`
 * prints the text as sent.
 */
const TERMINAL_HIDDEN = /(?![\t\n\u200C\u200D])[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;
export function terminalText(text: string, multiline = false): string {
  return (multiline ? text : text.replace(/[\t\n]/g, ' ')).replace(TERMINAL_HIDDEN, '');
}

/** A task's texts of several lines, each printed indented under its label; every other string on a task is one line. */
const TASK_TEXTS = new Set(['text', 'body', 'brief', 'result', 'comment', 'did']);

/**
 * A text with each control character but the tab and the line break as its JSON escape (ESC: `\u001b`): the reader sees
 * it is there, and the terminal does nothing with it.
 */
const controlsShown = (text: string): string =>
  text.replace(/(?![\t\n])[\p{Cc}\u2028\u2029]/gu, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);

/**
 * A task as its page and its timeline print it: they hold other accounts' words, and an approver reads them, so no
 * field can print a line of its own or move the cursor over one of the page's. A one-line field (a title, a file's
 * name, a why, a target) is one line of plain text, as {@link terminalText} makes it. A text has one kind of line
 * break, so what indents it indents each of its lines, and shows its control characters ({@link controlsShown}). A
 * payload and a question are left to what prints them: JSON with its controls shown, and {@link questionText} and
 * {@link choiceWords}.
 */
function taskPrintable<T>(value: T, key = ''): T {
  if (key === 'payload' || key === 'question') return value;
  if (typeof value === 'string') return (TASK_TEXTS.has(key) ? controlsShown(value.replace(/\r\n|[\r\v\f\u0085\u2028\u2029]/g, '\n')) : terminalText(value)) as T;
  if (Array.isArray(value)) return value.map((item) => taskPrintable(item, key)) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, taskPrintable(item, name)])) as T;
  return value;
}

/**
 * One choice of a question, as the answerer names it: "2. Monday, after the newsletter". A label that
 * is nothing once cleaned still prints its number, with a note in place of the empty label.
 */
export function choiceWords(option: { position: number; label: string }): string {
  return `${option.position}. ${terminalText(String(option.label)).trim() || '(no visible characters)'}`;
}

/** A question's text for the terminal, whole, without its trailing line breaks. */
function questionText(question: Record<string, any>): string {
  return terminalText(String(question.text ?? ''), true).replace(/\n+$/, '');
}

/**
 * A round that asks a question (agent requests to a person plan M6), whole (`rip task show`): who asked
 * it and when, how it ended, the question, its choices numbered as `--option` takes them (or that it is
 * answered in words), then the answer: the choice by its number and label, the words in its comment,
 * or both.
 */
function questionRoundLines(heading: string, r: Record<string, any>): string[] {
  const lines = [
    '', `${heading}:`,
    `  Asked:      ${principalWho(r.submittedBy as TaskPrincipalView)} at ${r.submittedAt}`,
    `  Verdict:   ${roundVerdictLine(r)}`,
  ];
  if (r.question) {
    lines.push('  Question:', ...indented(questionText(r.question), '    '));
    const options = (Array.isArray(r.question.options) ? r.question.options : []) as Array<{ position: number; label: string }>;
    if (options.length) lines.push('  Choices:', ...options.map((option) => `    ${choiceWords(option)}`));
    else lines.push('  Choices:   none: it is answered in words');
  }
  if (r.option) lines.push(`  Answer:    ${choiceWords(r.option)}`);
  else if (verdictOf(r) === 'answered' && r.comment) lines.push('  Answer:    in words, its comment');
  lines.push(...roundCommentLines(r));
  return lines;
}

/**
 * A round in the timeline (task rounds design §5.8): "Round 2 · sent back by ~ana: <comment>",
 * a multi-line comment indented beneath, then the whys its submission and decision were recorded with;
 * an open round reads as submitted. Its texts are cut to 512 bytes; `cut` points at the round whole.
 */
function roundEntryLines(at: string, r: Record<string, any>, taskId: string | undefined): string[] {
  const verdict = verdictOf(r);
  // A round that asks a question (agent requests to a person plan M6) is asked, not submitted.
  const asked = r.asks === 'answer' ? 'asked' : 'submitted';
  const what = verdict
    ? `${r.approvalKept ? KEPT : verdictWords(verdict)}${deciderWords(r)}${r.byInstructions ? '' : throughWords(r.decision?.through, r.decidedBy?.agent?.name)}${r.edits?.text != null ? ', with an edit' : ''}`
    : `${asked} by ${principalWho(r.submittedBy as TaskPrincipalView)}${throughWords(r.submission?.through, r.submittedBy?.agent?.name)}`;
  const head = `  ${at}  Round ${r.number} · ${what}`;
  const body = r.comment?.body != null ? String(r.comment.body).replace(/\n+$/, '') : null;
  const lines = body == null ? [head] : body.includes('\n') ? [`${head}:`, ...indented(body, '    ')] : [`${head}: ${body}`];
  // A question: its text, its choices one to a line (a label may hold any separator), and the choice that answered it.
  if (r.asks === 'answer' && r.question) {
    const text = questionText(r.question);
    lines.push(...(text.includes('\n') ? ['    question:', ...indented(text, '      ')] : [`    question: ${text}`]));
    const options = (Array.isArray(r.question.options) ? r.question.options : []) as Array<{ position: number; label: string }>;
    if (options.length) lines.push('    choices:', ...options.map((option) => `      ${choiceWords(option)}`));
  }
  if (r.asks === 'answer' && r.option) lines.push(`    answer: ${choiceWords(r.option)}`);
  // The whys its submission and its decision were recorded with, when those events are still kept.
  if (r.submission?.why) lines.push(`    why ${asked}: ${r.submission.why}`);
  if (r.decision?.why && verdict) lines.push(`    why ${verdictWords(verdict)}: ${r.decision.why}`);
  if (r.cut) lines.push(`    (cut: rip task show ${taskId ?? '<id>'} --round ${r.number} prints it whole)`);
  return lines;
}

/**
 * The why of a history entry. One on a failure of Tokenrip's (`bySystem`: no agent and no person made the entry) is the
 * agent's whose own stop failed the task: Tokenrip states none, so the line says whose words they are.
 */
function saidWhy(type: string, bySystem: boolean, why: string): string {
  return bySystem && type === 'task.failed' ? `its agent said: ${why}` : why;
}

/** What ended the approval a task was open on (the server's `YES_ENDINGS`, `task-vocabulary.ts`), in a timeline step's words. */
const YES_ENDED_BY: Record<string, string> = { draft_changed: 'its draft was changed', more_asked: 'something more was asked', task_rewritten: 'its title or brief was changed' };

/** A timeline step from the activity log: when, the action (a failed task's reopen reads `retried`, a stopped one's `continued`), who, and the why (a browser step states none by design). */
function eventLine(at: string, step: Record<string, any>, through?: ThroughView): string {
  const actor = step.actor as TaskPrincipalView | null;
  let who: string;
  // No actor: the lease sweep, or the start step that made a task when another finished, or made a
  // Scheduled task To do at its time (Tokenrip).
  if (!actor) who = step.verb === 'task.created' || step.verb === 'task.ready' ? 'Tokenrip' : 'system';
  else if (step.viaBrowser) who = whoWords({ mine: actor.mine, alias: actor.account.alias, accountId: actor.account.id, former: actor.account.former, inBrowser: true });
  else who = `${principalWho(actor)}${throughWords(through, actor.agent?.name)}`;
  // A browser step states no goal by design, and neither does Tokenrip's own step (a system write).
  const unstated = step.viaBrowser || !actor || actor.tokenrip ? null : 'no stated goal';
  const why = step.why != null ? saidWhy(step.verb, !actor, step.why) : unstated;
  // A reopen that left Failed is the task's retry (`from`, chains and triggers plan M19); one that left To do
  // is a stopped task's Continue (stop and silence plan M10): no other To do task is reopened.
  const reopenedAs = step.from === 'failed' ? 'retried' : step.from === 'todo' ? 'continued' : 'reopened';
  const action = step.verb === 'task.reopened' ? reopenedAs : verbAction(step.verb);
  // The one entry for an attempt that ended by itself: its time passed, or the Mac app's launch of it ended.
  const ended = step.how === 'launch_ended' ? ' (its launch ended without handing in)' : '';
  // Begun with nothing done: the task it was filed on was put down to wait for it.
  const waited = step.waitedForBy ? ` (the task it was filed on, ${step.waitedForBy}, now waits for it)` : '';
  // The approval the task was open on ended with this step (tasks that wait design § 5.4).
  const yesEnded = step.yesEnded ? ` (${YES_ENDED_BY[step.yesEnded] ?? 'updated'}: its approval no longer stands)` : '';
  return `  ${at}  ${action}${scheduleEntryWords(step, Boolean(actor))}${waited}${ended}${yesEnded}${openedAgainWords(step)}  ${who}${why ? `: ${why}` : ''}`;
}

/** The other task whose opening again held this one, asked it to look at the change or brought it back (`with`, tasks that wait plan M12), or one it waits for that was cancelled, and the finished one it was reached by. */
function openedAgainWords({ verb, from, with: other, through }: Record<string, any>): string {
  if (!other) return '';
  if (verb === 'task.waits_changed') return ` (${other}, which it waits for, was cancelled)`;
  const by = through ? `, through ${through}` : '';
  if (verb === 'task.held') return ` (waits again for ${other}, which was reopened${by})`;
  return from === 'cancelled' ? ` (with ${other}, whose cancel took it along)` : ` (asked to look at the change of ${other}, which was reopened${by})`;
}

/**
 * The time a timeline entry recorded (task scheduling plan M8), in brackets after its action: the time
 * a task was filed for, moved from and to, or had when it became To do (by its time, with no actor; or
 * a member who cleared it). Nothing on an entry that carries none.
 */
function scheduleEntryWords(step: Record<string, any>, byMember: boolean): string {
  const text = (value: unknown): string | null => (typeof value === 'string' ? value : null);
  const [at, from, delay, fromDelay] = [text(step.scheduledFor), text(step.previousScheduledFor), text(step.delay), text(step.previousDelay)];
  // A delay on a task that waits for other tasks (tasks that wait plan M3), alone or in place of what it had.
  const after = 'after what it waits for';
  // Filed, or put down, to wait for other tasks (tasks that wait plan M15): it is not scheduled, whatever time it carries.
  if (step.status === 'waiting' && !delay) {
    if (step.verb === 'task.stopped') return ' (put down to wait for other tasks)';
    return at ? ` (to begin at ${at}, once what it waits for is done)` : ' (waits for other tasks)';
  }
  if (delay) return from || fromDelay ? ` (moved from ${from ?? fromDelay} to ${delay} ${after})` : ` (to begin ${delay} ${after})`;
  // Taken off a task that waits for other tasks, which stays Waiting.
  if (!at) {
    if (step.verb !== 'task.scheduled') return '';
    if (from) return ` (its time ${from} taken off)`;
    return fromDelay ? ` (its delay of ${fromDelay} taken off)` : '';
  }
  if (step.verb === 'task.ready') return byMember ? ` (made To do now; it was scheduled for ${at})` : ` (its scheduled time ${at} arrived)`;
  if (from || fromDelay) return ` (moved from ${from ?? `${fromDelay} ${after}`} to ${at})`;
  return ` (scheduled for ${at})`;
}

/**
 * A message in the task's thread, in the timeline (workspace threads plan M7): when, its position in
 * the thread, who and its id (what an update or a delete takes), marked edited, then its text
 * indented whole; a deleted one is its marker alone.
 */
function messageLines(at: string, message: Record<string, any>, where = ''): string[] {
  const who = principalWho(message.author as TaskPrincipalView);
  const place = where ? ` ${where}` : '';
  if (message.deleted) return [`  ${at}  message #${message.position}${place} deleted  ${who}  [${message.id}]`];
  return [
    `  ${at}  message #${message.position}${place}  ${who}  [${message.id}]${message.editedAt ? ' (edited)' : ''}`,
    // At two spaces, where no message's own text prints: its lines start at four.
    ...((message.opened ?? []) as OpenedTaskView[]).map((one) => `  ${openedTaskWords(one)}`),
    ...String(message.body ?? '').replace(/\n+$/, '').split('\n').map((line) => `    ${line}`),
  ];
}

/** One timeline entry: exactly one of a round, a message or an event (task rounds design §5.8). */
function timelineLines(entry: Record<string, any>, taskId: string | undefined): string[] {
  if (entry.round) return roundEntryLines(entry.at, entry.round, taskId);
  if (entry.message) return messageLines(entry.at, entry.message);
  if (entry.event) return [eventLine(entry.at, entry.event, entry.through)];
  return [`  ${entry.at}  -`];
}

/** `rip task timeline` — the whole timeline, newest first. */
export const formatTaskTimeline: Formatter = (data) => {
  const t = taskPrintable(data) as Record<string, any>;
  const entries = (t.entries ?? []) as Array<Record<string, any>>;
  const name = typeof t.title === 'string' ? t.title : t.taskId;
  const taskId = typeof t.taskId === 'string' ? t.taskId : undefined;
  return [`Timeline of ${name} (${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}, newest first):`, ...entries.flatMap((entry) => timelineLines(entry, taskId))].join('\n');
};

/** A reader a message names (named threads and mentions plan M5): the word as written, without its @, and who. */
interface MessageMentionView {
  word: string;
  who: TaskPrincipalView;
}

/** One reader a write told (plan M7): who, its first reason, and how. */
interface MessageToldView {
  who: TaskPrincipalView;
  because: 'mention' | 'follow' | 'wrote' | 'role';
  by: 'task' | 'wake' | 'email' | 'check';
}

/** An @word that named nobody (plan M5, P18): why, and the exact words that would name a member it may have meant. */
interface MessageUnmatchedView {
  word: string;
  reason: 'unknown' | 'ambiguous' | 'limit';
  could: string[];
}

/**
 * A message write's reply: the message, its thread (named threads and mentions plan M3: a named
 * thread's name, null for any other), and from plan M7 whom it told (at most 20, `toldMore` the rest)
 * and the @words that named nobody. A server before named threads sends none of the last four.
 */
interface MessageReceiptView {
  id: string;
  position: number;
  author: TaskPrincipalView;
  body: string | null;
  createdAt: string;
  editedAt: string | null;
  deleted: boolean;
  mentions?: MessageMentionView[];
  workspaceId: string;
  taskId: string | null;
  thread?: { id: string; name: string | null; purpose: string | null };
  told?: MessageToldView[];
  toldMore?: number;
  unmatched?: MessageUnmatchedView[];
  /** What the write did about the follow-up a task's message may be (one task per launch plan M2); null: it touched none. */
  followUp?: { opened: true; id: string; byDefault: boolean } | { opened: false; because: string } | null;
  /** The tasks the message opened for the agents a Mac runs that it names, on every read of it too; those this write opened none for; those an edit left with the text they had; and those a deleted message had opened, as the delete left them (plan M17). */
  opened?: OpenedTaskView[];
  notOpened?: Array<{ agent: TaskPrincipalView; because: string }>;
  notUpdated?: OpenedTaskView[];
  hadOpened?: OpenedTaskView[];
}

/** A task a message opened, as it stands at the read: its own title and status, and whom it is for now (null: nobody). */
interface OpenedTaskView {
  task: { id: string; title: string; status: string };
  agent: TaskPrincipalView | null;
}

/** Why a message on a task is a plain one, as the receipt says it. */
const PLAIN_WORDS: Record<string, string> = {
  guest: ': you are a guest here, or may not write tasks',
  sent_plain: ', as sent',
  not_marked: ": an agent's message is one only with --follow-up",
  task_closed: ': the task is done or cancelled',
  no_agent_does_it: ': no agent does this task',
};

/** Whether a write made its message a follow-up, which the task's agent answers when it hands the work in, or took it back. */
function followUpReceiptLine({ followUp }: MessageReceiptView): string[] {
  if (!followUp) return [];
  if (followUp.opened) return [`Follow-up: open [${followUp.id}]: the agent that hands the task in says what it did about it`];
  if (followUp.because === 'taken_back') return ['Follow-up: taken back: nobody has to answer it'];
  // The one it has may be open still, so the message is not called plain.
  if (followUp.because === 'had_one') return ['Follow-up: no new one: this message was one already, and still is while it is open; a message is one only once'];
  return [`Follow-up: none, a plain message${PLAIN_WORDS[followUp.because] ?? `: ${terminalText(followUp.because)}`}`];
}

/** Why the words sent with a send back or a reopen opened no follow-up, as the answer says it. */
const STEP_PLAIN_WORDS: Record<string, string> = {
  guest: PLAIN_WORDS.guest!,
  no_agent_does_it: PLAIN_WORDS.no_agent_does_it!,
  not_marked: ': you do this task yourself',
  too_many: ': the task holds as many open follow-ups as it may, so nobody has to answer them',
};

/** What became of the words sent with a send back or a reopen: a follow-up the task's agent answers, or a comment and why; nothing when the answer says nothing of it. */
function stepFollowUpLines(data: unknown): string[] {
  const { followUp } = data as { followUp?: { opened: boolean; id?: string; because?: string } };
  if (!followUp) return [];
  if (followUp.opened) return [`Follow-up: open [${followUp.id}]: the agent that hands the task in says what it did about your words`];
  return [`Follow-up: none, your words are a comment${STEP_PLAIN_WORDS[followUp.because!] ?? `: ${terminalText(String(followUp.because))}`}`];
}

/** Why a mention of an agent a Mac runs opened no task for it, as the receipt says it. */
const NO_TASK_WORDS: Record<string, string> = {
  cannot_write_tasks: 'you may not file a task here',
  no_person: 'your account has no person with a proven email behind it',
  had_one: 'this message opened one for it before',
  agent_cannot_edit_tasks: 'it may not work on tasks here',
  agent_reads_mentions_later: 'its mentions are off or once a day here, so it reads the message inside its next task; rip task add files one',
  depth_limit: "this chain of agents starting each other has reached its limit, and a person's message that names the agent starts it again",
  limit: 'as many tasks as an hour allows were opened this way for this account already; rip task add files one',
};

/** A task a message opened, on one line: a title is a member's own words, kept to it. */
function openedTaskWords({ task, agent }: OpenedTaskView): string {
  return `Task opened: ${terminalText(task.title)} [${task.id}] (${terminalText(task.status)}) for ${agent ? principalWho(agent) : 'nobody'}`;
}

/**
 * The tasks a message opened for the agents it names that the Tokenrip app starts on a Mac, which it starts on tasks only,
 * and what the write did beside: why another it newly names got none, and which of the tasks an edit left with the text they
 * had, with where to say what changed (one task per launch plan M17).
 */
function openedTaskLines({ opened, notOpened, notUpdated }: MessageReceiptView): string[] {
  const over = (status: string) => status === 'done' || status === 'cancelled' || status === 'finishing';
  return [
    ...(opened ?? []).map((one) => `${openedTaskWords(one)}${over(one.task.status) ? '' : '; its result is posted here as a reply'}`),
    ...(notOpened ?? []).map(({ agent, because }) => `No task for ${principalWho(agent)}, the message was posted all the same: ${NO_TASK_WORDS[because] ?? terminalText(because)}`),
    ...(notUpdated ?? []).map(({ task }) => `Not updated: ${terminalText(task.title)} [${task.id}] keeps the text it had: it was started, or changed on the task, since it was opened (or you may no longer edit tasks here). Say what changed on the task itself: rip message post --task ${workspaceShellArgument(task.id)} --follow-up "…"`),
  ];
}

/** Why a reader was told, as the receipt says it. */
const TOLD_BECAUSE_WORDS: Record<MessageToldView['because'], string> = {
  mention: 'named in the text',
  follow: 'follows this thread',
  wrote: 'wrote here in the last day',
  role: "the task's doer, reviewer or filer",
};

/**
 * The route the rule chose for a reader when the message was written (design § 5.4), not an outcome:
 * a mail's limits, the person reading it first, or the message's share can still delay or drop it.
 */
const TOLD_BY_WORDS: Record<MessageToldView['by'], string> = {
  task: 'by a task, which the Tokenrip app starts it on',
  wake: 'by a wake',
  email: 'by email',
  check: 'at its next check',
};

/** Why an @word named nobody, as the receipt says it. */
const UNMATCHED_WORDS: Record<MessageUnmatchedView['reason'], string> = {
  unknown: 'names no member',
  ambiguous: 'names more than one member',
  limit: 'past the most readers one message names',
};

/** Where a message is: on a task, in a named thread by its name and id, or in the workspace thread. */
function messageWhere(m: MessageReceiptView): string {
  if (m.taskId) return `on task ${m.taskId}`;
  if (m.thread?.name) return `in thread ${m.thread.name} [${m.thread.id}] of workspace ${m.workspaceId}`;
  return `in the workspace thread of workspace ${m.workspaceId}`;
}

/**
 * Whom a write told (named threads and mentions plan M7), one line each with why and the route chosen,
 * then how many more; none told says so: on an edit, that an edit tells only the readers it newly names;
 * on a post that names nobody, how a member is named; on a post that names someone, that their own
 * settings left them untold, and on a task's thread that or a step's note, which tells no reader either
 * (the reply does not say which). No lines when the reply carries no `told` (an older server).
 */
function toldLines(m: MessageReceiptView): string[] {
  if (!Array.isArray(m.told)) return [];
  const more = Number(m.toldMore) || 0;
  if (!m.told.length && !more) {
    if (m.editedAt) return ['Told:    nobody new (an edit tells only the readers it newly names)'];
    if (!m.mentions?.length) return ['Told:    nobody: the message told no one. @alias names a person and @name or @alias/name an agent (rip workspace load lists them).'];
    return [m.taskId
      ? "Told:    nobody: the message told no one. Those it names were not told because of their own settings (a person whose mentions setting there is off is not emailed), or because a step's note tells nobody."
      : 'Told:    nobody: the message told no one. Those it names were not told because of their own settings: a person whose mentions setting there is off is not emailed.'];
  }
  return [
    `Told (${m.told.length + more}):`,
    ...m.told.map((reader) => `  ${principalWho(reader.who)}: ${TOLD_BECAUSE_WORDS[reader.because] ?? reader.because}; ${TOLD_BY_WORDS[reader.by] ?? reader.by}`),
    ...(more ? [`  … and ${more} more`] : []),
  ];
}

/**
 * A message write's reply (workspace threads plan M8; named threads and mentions plan M12): the message,
 * its thread, its author, whom its text names, whom it told with why and how, each @word that named
 * nobody with the words that would, the tasks it opened ({@link openedTaskLines}), and whether it is a follow-up of its task; then its text as sent. A deleted
 * one has no receipt line but what became of the tasks it had opened and the follow-up it took back.
 */
export const formatMessage: Formatter = (data) => {
  const m = data as unknown as MessageReceiptView;
  const lines = [
    `Message #${m.position} [${m.id}] ${messageWhere(m)}${m.deleted ? ' (deleted)' : m.editedAt ? ' (edited)' : ''}`,
    `By:      ${principalWho(m.author)}`,
    `Written: ${m.createdAt}${m.editedAt ? `, edited ${m.editedAt}` : ''}`,
  ];
  if (m.deleted) return [...lines, ...(m.hadOpened ?? []).map((one) => `${openedTaskWords(one)}; it keeps its own copy of the text`), ...followUpReceiptLine(m)].join('\n');
  if (m.mentions?.length) lines.push(`Names:   ${m.mentions.map((mention) => `@${mention.word} (${principalWho(mention.who)})`).join(', ')}`);
  lines.push(...toldLines(m));
  if (m.unmatched?.length) {
    lines.push('Not matched (the message was posted all the same):');
    for (const word of m.unmatched) {
      const could = word.could?.length ? `; could be ${word.could.map((form) => `@${form}`).join(', ')}` : '';
      lines.push(`  @${word.word}: ${UNMATCHED_WORDS[word.reason] ?? word.reason}${could}`);
    }
  }
  lines.push(...openedTaskLines(m), ...followUpReceiptLine(m));
  lines.push('', ...String(m.body ?? '').replace(/\n+$/, '').split('\n').map((line) => `  ${line}`));
  return lines.join('\n');
};

/**
 * `rip message read`: a page of a thread, newest first, then the command that reads the older ones.
 * The heading names the thread (named threads and mentions plan M12): a task's, a named thread by its
 * name and id with its purpose and whether the reader follows it, or the workspace thread.
 */
export const formatMessagePage: Formatter = (data) => {
  const thread = (data.thread ?? {}) as Record<string, any>;
  const messages: Array<Record<string, any>> = Array.isArray(data.messages) ? data.messages : [];
  const name = thread.taskId
    ? `Thread of task ${thread.taskId}`
    : thread.name ? `Thread ${thread.name} [${thread.id}] of workspace ${thread.workspaceId}` : `Workspace thread of workspace ${thread.workspaceId}`;
  const purpose = !thread.taskId && thread.name && thread.purpose ? [`Purpose: ${thread.purpose}`] : [];
  if (!messages.length && !data.nextCursor) return [`${name}: no messages.`, ...purpose].join('\n');
  const lines = [
    `${name}${thread.follows ? ', which you follow' : ''} (${messages.length} ${messages.length === 1 ? 'message' : 'messages'}, newest first):`,
    ...purpose,
    ...messages.flatMap((message) => messageLines(String(message.createdAt), message)),
  ];
  if (data.nextCursor) {
    const ws = `--workspace-id ${workspaceShellArgument(thread.workspaceId)}`;
    const flag = thread.taskId ? `--task ${workspaceShellArgument(thread.taskId)}` : thread.name ? `${ws} --thread ${workspaceShellArgument(thread.id)}` : ws;
    lines.push(`More: rip message read ${flag} --cursor ${workspaceShellArgument(data.nextCursor)}`);
  }
  if (messages.some((message) => !message.author?.mine && message.body !== null)) {
    lines.push('Each message names its author, a member of the workspace when it wrote it.');
  }
  return lines.join('\n');
};

// ── Named threads (named threads and mentions plan M12) ──────────────────────────────────────────

/** A named thread as the thread routes answer it (`ThreadView`); a list entry adds its unread and mentions. */
interface ThreadView {
  id: string;
  workspaceId: string;
  name: string;
  purpose?: string;
  createdBy: TaskPrincipalView;
  createdAt: string;
  lastMessageAt: string | null;
  follows: boolean;
  unreadMessages?: number;
  unreadMessagesTruncated?: boolean;
  mentions?: number;
}

/**
 * `rip thread create|update`: the thread by its name and id, its purpose, who made it and when, its
 * last message, whether this agent follows it (and the command that does), and the command that posts there.
 */
export const formatThread: Formatter = (data) => {
  const t = data as unknown as ThreadView;
  const ws = workspaceShellArgument(t.workspaceId);
  const id = workspaceShellArgument(t.id);
  return [
    `Thread ${t.name} [${t.id}] in workspace ${t.workspaceId}`,
    `Purpose:      ${t.purpose ?? 'none'}`,
    `Created:      ${t.createdAt} by ${principalWho(t.createdBy)}`,
    `Last message: ${t.lastMessageAt ?? 'none yet'}`,
    `Following:    ${t.follows ? 'yes' : `no (rip thread follow ${ws} ${id} follows it)`}`,
    `Post:         rip message post --workspace-id ${ws} --thread ${id} "…"`,
  ].join('\n');
};

/**
 * `rip thread list <workspace>`: every live named thread, the latest message first, one line each with
 * its id, its unread count (`or more` past the server's cap), the messages naming this agent, whether it
 * follows the thread, and its purpose; then how to read and post to one. None: where a message goes instead.
 */
export function formatThreadList(workspace: string): Formatter {
  return (data) => {
    const threads: ThreadView[] = Array.isArray(data.threads) ? data.threads : [];
    const ws = workspaceShellArgument(workspace);
    if (!threads.length) {
      return `No named threads in workspace ${workspace}. A message without --thread goes to the workspace thread; rip thread create ${ws} <name> makes one.`;
    }
    const lines = [`${counted(threads.length, 'named thread', 'named threads')} in workspace ${workspace}, the latest message first:`];
    for (const thread of threads) {
      const unread = Number(thread.unreadMessages) || 0;
      const parts = [
        `${unread}${thread.unreadMessagesTruncated ? ' or more' : ''} unread`,
        ...(Number(thread.mentions) > 0 ? [`${thread.mentions} naming you`] : []),
        ...(thread.follows ? ['following'] : []),
      ];
      lines.push(`  ${thread.name}  [${thread.id}]  ${parts.join(', ')}${thread.purpose ? ` — ${thread.purpose}` : ''}`);
    }
    lines.push(`rip message read --workspace-id ${ws} --thread <name> reads one; rip message post --workspace-id ${ws} --thread <name> "…" posts to one.`);
    return lines.join('\n');
  };
}

/** How a followed thread's messages reach this agent (the follow's `reachedBy`), after "and". */
const FOLLOW_REACH_WORDS: Record<string, string> = {
  endpoint: 'it is woken by a call to its endpoint',
  app: "the Tokenrip app on its account's operator's Mac starts it on tasks only, so it finds them at its next check",
  mailbox: 'it is woken by a mail to its mailbox',
  paused: 'its wake channel is paused, so it finds them at its next check',
  none: 'nothing wakes it, so it finds them at its next check',
};

/**
 * `rip thread follow|unfollow`: whether this agent follows the thread now and whether the call changed
 * that; while it follows, how the thread's messages reach it: its `messages` setting in the workspace
 * (off: only a message naming it tells it, by its `mentions` setting, and the rest stay unread, with the
 * command that turns it on) and the channel that wakes it.
 */
export const formatThreadFollow: Formatter = (data) => {
  const thread = (data.thread ?? {}) as Record<string, any>;
  const which = thread.name ? `thread ${thread.name} [${thread.id}] of workspace ${thread.workspaceId}` : `the workspace thread of workspace ${thread.workspaceId}`;
  const head = data.follows
    ? (data.changed ? `Now following ${which}.` : `Already following ${which}; nothing changed.`)
    : (data.changed ? `Stopped following ${which}.` : `Was not following ${which}; nothing changed.`);
  if (!data.follows) return head;
  if (data.delivery === 'off') {
    return `${head}\nIts messages setting there is off: a message there that names this agent still tells it, by its mentions setting, and the others stay unread until it reads them (rip notify set ${workspaceShellArgument(thread.workspaceId)} messages soon turns it on).`;
  }
  const reach = typeof data.reachedBy === 'string' ? `, and ${FOLLOW_REACH_WORDS[data.reachedBy] ?? `it is reached by ${data.reachedBy}`}` : '';
  return `${head}\nEach message anyone else posts there tells this agent: its messages setting there is ${data.delivery}${reach}.`;
};

// ── Lists (lists plan M10) ───────────────────────────────────────────────────────────────────────

/** How many entries are open, as the server counts them (plan P7): `3`, or `1,000 or more` past the cap. */
function openCount(list: Record<string, any>): string {
  const open = Number(list.open) || 0;
  return list.openCapped ? `${open.toLocaleString('en-US')} or more` : String(open);
}

/** `3 open`, or `1,000 or more open`. */
function openWords(list: Record<string, any>): string {
  return `${openCount(list)} open`;
}

/** A purpose as a listing carries it: its first line, ending in `…` when the server left anything out (`purposeCut`). */
function purposeLine(list: Record<string, any>): string | null {
  if (!list.purpose) return null;
  return `${String(list.purpose)}${list.purposeCut ? ' …' : ''}`;
}

/**
 * One entry: its id and revision, its text whole (each line indented), who added it and when and who
 * last edited it, and, removed, who removed it, when, the task it became and the note.
 */
function entryLines(entry: Record<string, any>, indent = '  '): string[] {
  const inner = `${indent}  `;
  const lines = [`${indent}${entry.id}  revision ${entry.revision ?? '-'}`];
  lines.push(...String(entry.text ?? '').split('\n').map((line) => `${inner}${line}`));
  const added = `Added by ${entry.addedBy ? principalWho(entry.addedBy as TaskPrincipalView) : '-'} at ${entry.addedAt ?? '-'}`;
  const edited = entry.editedAt ? `; edited by ${entry.editedBy ? principalWho(entry.editedBy as TaskPrincipalView) : '-'} at ${entry.editedAt}` : '';
  lines.push(`${inner}${added}${edited}`);
  const removed = entry.removed as Record<string, any> | undefined;
  if (removed) {
    lines.push(`${inner}Removed by ${removed.by ? principalWho(removed.by as TaskPrincipalView) : '-'} at ${removed.at ?? '-'}${removed.taskId ? `; made into task ${removed.taskId}` : ''}`);
    if (removed.note) {
      const [first, ...rest] = String(removed.note).split('\n');
      lines.push(`${inner}Note: ${first}`, ...rest.map((line) => `${inner}      ${line}`));
    }
  }
  return lines;
}

/** `rip list create|update`: one list, its purpose whole (indented), how many entries are open, who made it, and the read. */
export const formatList: Formatter = (data) => {
  const list = data as Record<string, any>;
  const count = openCount(list);
  const lines = [`List ${list.name} [${list.id}]`];
  if (list.workspaceId) lines.push(`  Workspace: ${list.workspaceId}`);
  lines.push(`  Open:      ${count} ${count === '1' ? 'entry' : 'entries'}`);
  if (list.createdAt) lines.push(`  Created:   ${list.createdAt}${list.createdBy ? ` by ${principalWho(list.createdBy as TaskPrincipalView)}` : ''}`);
  if (list.purpose) {
    const text = list.purposeCut ? `${list.purpose} … (rip list show ${list.id} reads it whole)` : String(list.purpose);
    lines.push('  Purpose:', ...text.split('\n').map((line) => `    ${line}`));
  }
  lines.push(`  Entries:   rip list show ${list.id}`);
  return lines.join('\n');
};

/** `rip list list`: the workspace's lists by name, each with its id and open count, its purpose's first line under it, then the next page. */
export const formatListPage = (data: Record<string, unknown>, workspace: string): string => {
  const lists: Array<Record<string, any>> = Array.isArray(data.lists) ? data.lists : [];
  if (!lists.length && !data.nextCursor) return 'No lists.';
  const lines = [`Lists (${lists.length}, by name):`];
  for (const list of lists) {
    lines.push(`  ${list.name}  [${list.id}]  ${openWords(list)}`);
    const purpose = purposeLine(list);
    if (purpose) lines.push(`    ${purpose}`);
  }
  if (data.nextCursor) lines.push(`More: rip list list ${workspaceShellArgument(workspace)} --cursor ${workspaceShellArgument(data.nextCursor)}`);
  return lines.join('\n');
};

/**
 * `rip list show`: the list (its name, id, open count, workspace and purpose whole), then its open
 * entries oldest first, its removed ones newest removal first (`--removed`), or the entries named by
 * id (`--entry`), each whole with who added, edited and removed it; then the next page's command.
 */
export const formatListEntries = (data: Record<string, unknown>, request: { removed: boolean; byId: boolean }): string => {
  const list = (data.list ?? {}) as Record<string, any>;
  const entries: Array<Record<string, any>> = Array.isArray(data.entries) ? data.entries : [];
  const lines = [`List ${list.name ?? '-'} [${list.id ?? '-'}]  ${openWords(list)}${list.workspaceId ? `  (workspace ${list.workspaceId})` : ''}`];
  if (list.purpose) {
    const text = list.purposeCut ? `${list.purpose} …` : String(list.purpose);
    lines.push(...text.split('\n').map((line) => `  ${line}`));
  }
  const what = request.byId ? 'Entries by id' : request.removed ? 'Removed entries' : 'Open entries';
  const order = request.byId ? 'in the order added' : request.removed ? 'newest removal first' : 'oldest first';
  lines.push('', `${what} (${entries.length}, ${order}):`);
  if (!entries.length) lines.push('  (none)');
  for (const entry of entries) lines.push(...entryLines(entry));
  if (data.nextCursor) {
    lines.push(`More: rip list show ${workspaceShellArgument(list.id)}${request.removed ? ' --removed' : ''} --cursor ${workspaceShellArgument(data.nextCursor)}`);
  }
  return lines.join('\n');
};

/** `rip list edit`: the entry as it now reads. */
export const formatEntry: Formatter = (data) => {
  const entry = data as Record<string, any>;
  return [`Entry on list ${entry.listId}:`, ...entryLines(entry)].join('\n');
};

/** `rip list add`: each new entry's id, in the order sent, beside the first line of the text it holds. */
export const formatEntriesAdded = (data: Record<string, unknown>, texts: string[]): string => {
  const added: string[] = Array.isArray(data.added) ? data.added : [];
  return [
    `Added ${counted(added.length, 'entry', 'entries')} to list ${data.listId}:`,
    ...added.map((id, index) => `  ${id}${texts[index] !== undefined ? `  ${listLine(texts[index]!)}` : ''}`),
  ].join('\n');
};

/** `rip list remove`, in two parts: the entries it removed, then those already removed, each with who removed it, when and its task. */
export const formatEntriesRemoved: Formatter = (data) => {
  const removed: string[] = Array.isArray(data.removed) ? data.removed : [];
  const already: Array<Record<string, any>> = Array.isArray(data.alreadyRemoved) ? data.alreadyRemoved : [];
  const lines = [removed.length
    ? `Removed ${counted(removed.length, 'entry', 'entries')} from list ${data.listId}:`
    : `Removed no entries from list ${data.listId}.`];
  lines.push(...removed.map((id) => `  ${id}`));
  if (already.length) {
    lines.push(`Already removed (${already.length}), left as they were:`);
    for (const entry of already) {
      const by = entry.removedBy ? principalWho(entry.removedBy as TaskPrincipalView) : '-';
      lines.push(`  ${entry.id}  removed by ${by} at ${entry.removedAt ?? '-'}${entry.taskId ? `; made into task ${entry.taskId}` : ''}`);
    }
  }
  if (removed.length) lines.push(`Put back with: rip list restore ${data.listId} ${removed.join(' ')}`);
  return lines.join('\n');
};

/** `rip list restore`: the entries it put back, then those already open. */
export const formatEntriesRestored: Formatter = (data) => {
  const restored: string[] = Array.isArray(data.restored) ? data.restored : [];
  const already: string[] = Array.isArray(data.alreadyOpen) ? data.alreadyOpen : [];
  const lines = [restored.length
    ? `Put back ${counted(restored.length, 'entry', 'entries')} on list ${data.listId}:`
    : `Put back no entries on list ${data.listId}.`];
  lines.push(...restored.map((id) => `  ${id}`));
  if (already.length) lines.push(`Already open (${already.length}), left as they were:`, ...already.map((id) => `  ${id}`));
  return lines.join('\n');
};

/** A task link as the API reads it (task rounds design §5.5). */
interface TaskLinkView {
  role: 'context' | 'result';
  artifact: { id: string; name?: string | null; title: string | null; type: string; version: { id: string; number: number } | null } | null;
  url: string | null;
}

/** One link: a file by name and id (with the version it names, else its current one), or the address. */
function taskLinkLine(link: TaskLinkView): string {
  if (!link.artifact) return `  ${link.url}`;
  const { id, version } = link.artifact;
  return `  ${fileLabel(link.artifact)}  [${id}]${version ? `  v${version.number} (${version.id})` : ''}`;
}

/** A file of the task detail's `files` (workspace work surface phase 3, D1): derived on read, never on a receipt. */
interface TaskFileView {
  artifact: { id: string; name?: string | null; title: string | null; type: string; folder: { id: string; slug: string } | null };
  made: boolean;
  result: boolean;
  otherTasks: number;
  onlyThisTask: boolean;
}

/** "1 other task", "2 other tasks". */
const otherTasksWords = (n: number): string => `${n} other task${n === 1 ? '' : 's'}`;

/**
 * A file's relationship to the task: made for this task (`made && onlyThisTask`), made and used elsewhere,
 * a result, or used. A made file that is also a result says so: the tidy convention never touches a result.
 */
function taskFileRelationship(file: TaskFileView): string {
  if (file.made) {
    const made = madeFileWords(file);
    return file.result ? `${made} · result` : made;
  }
  if (file.result) return 'result';
  if (file.otherTasks > 0) return `used by ${otherTasksWords(file.otherTasks)}`;
  return file.onlyThisTask ? 'used only by this task' : 'used by another task';
}

/** A made file: made for this task alone, or made here and used by other tasks (counted when the reader can see them). */
function madeFileWords(file: TaskFileView): string {
  if (file.onlyThisTask) return 'made for this task';
  if (file.otherTasks > 0) return `made here, also used by ${otherTasksWords(file.otherTasks)}`;
  return 'made here, used by another task';
}

/** One file: its label (`fileLabel`), `[id]`, its folder's slug when it has one, and its relationship. */
function taskFileLine(file: TaskFileView): string {
  const { id, folder } = file.artifact;
  return `  ${fileLabel(file.artifact)}  [${id}]  ${folder ? `${folder.slug} · ` : ''}${taskFileRelationship(file)}`;
}

/** The roles a playbook's defaults fill, in words. */
const PLAYBOOK_ROLE_WORDS: Record<string, string> = { assignee: 'assignee', reviewer: 'reviewer' };

/**
 * A write receipt's `playbookDefaults` (playbooks plan P4): the playbook the write gave the task, how the
 * reference matched (by name or shorthand: send its id from here on), the empty roles its defaults filled,
 * the roles the task holds that differ from them, and the review in force. A read carries none.
 */
function playbookDefaultsLines(d: Record<string, any> | null | undefined): string[] {
  if (!d || typeof d !== 'object' || !d.playbook) return [];
  const roles = (list: unknown) => (Array.isArray(list) && list.length ? list.map((role) => PLAYBOOK_ROLE_WORDS[role] ?? String(role)).join(', ') : 'none');
  const matched = MATCH_WORDS[String(d.match)];
  const review = d.review ? (d.review.required ? `required, by ${d.review.reviewer ? principalWho(d.review.reviewer as TaskPrincipalView) : 'any person who can edit tasks'}` : 'none') : '-';
  return [
    `Playbook defaults (${playbookName(d.playbook.name)}  [${d.playbook.id}]${matched ? `, matched ${matched}; send its id from here on` : ''}):`,
    `  filled:   ${roles(d.filled)}`,
    `  kept:     ${roles(d.overridden)}${Array.isArray(d.overridden) && d.overridden.length ? ' (they differ from its defaults)' : ''}`,
    `  review:   ${review}`,
  ];
}

/**
 * The playbook a task follows (playbooks plan P4; it was the task's definition, task definitions plan M4),
 * on `rip task show` and the start printers, when the read carries it whole (its review sent): its
 * instructions version, its corrections in force (counted on a whole read), its description, a cleanup
 * playbook's limits, its review, and on a pickup (`text` sent) the instructions whole with who saved
 * them, then the corrections whole. An archived playbook requires nothing and carries no instructions.
 * The head's `Playbook:` line names it; a task that follows none prints nothing here.
 */
function taskPlaybookLines(t: Record<string, any>): string[] {
  const d = t.playbook as Record<string, any> | null | undefined;
  if (!d || typeof d !== 'object' || !('review' in d)) return [];
  if (d.archived) return [`Playbook instructions: none (the playbook is archived: it requires nothing until restored, rip playbook update ${d.id} --restore)`];
  return [
    ...playbookVersionLines(d),
    ...(d.description ? [`Description: ${d.description}`] : []),
    // A cleanup playbook's limits (plan M15b): the rule whoever does the work keeps to, as `rip playbook show` prints it.
    ...(d.cleanup ? [`Files it considers: ${limitsWords(d.cleanup)}.`] : []),
    `Review:     ${playbookReviewWords(d.review)}`,
    ...playbookTextLines(d),
  ];
}

/**
 * The earlier work's playbook on a task it started that follows none (`input.playbook`, exact decisions design
 * § 5.5): whose work it belongs to and what of it holds here, then its instructions and corrections as a
 * playbook a task follows prints them. An archived one gives its name alone; none prints nothing.
 */
function earlierPlaybookLines(d: Record<string, any> | null | undefined): string[] {
  if (!d) return [];
  return [
    `Playbook of the earlier work: ${d.name}  [${d.id}]`,
    `  from ${d.task.title}  [${d.task.id}]`,
    `  ${d.message}`,
    ...(d.archived ? ['Playbook instructions: none (the playbook is archived)'] : [...playbookVersionLines(d), ...playbookTextLines(d)]),
  ];
}

/** A file a finished task handed on, at a version; `artifact` null: deleted for good. `versionKept: false`: that version is no longer kept. */
interface HandedFileView {
  artifact: { id: string; name: string; title: string | null; inTrash: boolean } | null;
  version: { id: string; number: number } | null;
  versionKept?: false;
}

/** One finished task a task waited for (`input.results`, tasks that wait plan M7), as the server sends it. */
interface TaskResultView {
  task: { id: string; title: string };
  finished: { how: string; by: TaskPrincipalView | null; at: string };
  approval: { round: number; decidedBy: TaskPrincipalView | null; byInstructions: { version: number } | null } | null;
  message: string | null;
  text: string | null;
  files: HandedFileView[];
  /** The files it names as its result, which no approval covers. A server before them sends none. */
  resultFiles?: HandedFileView[];
  parts: Array<{ name: string; kind: string }>;
  result: string | null;
  words: Array<{ text: string; by: TaskPrincipalView; at: string; answer: { did: string; by: TaskPrincipalView | null; at: string } | null }>;
  outputs: Array<Record<string, any>>;
  outputsTotal: number;
  cut: string[];
  rest: Array<{ gives: string[]; cli: string }>;
}

/**
 * What each task it waited for handed on, in the order it waits for them: which task, how and by whom it was finished, what
 * Tokenrip says of it, then the material, its result, the approver's words with what was done about them, and what it
 * recorded; last, the command for whatever was left out. A server before them sends none.
 */
function resultLines(results: TaskResultView[] | undefined): string[] {
  return (results ?? []).flatMap((one) => [
    '', `Result of ${startTaskRef(one.task)}:`,
    `  ${one.finished.how[0]!.toUpperCase()}${one.finished.how.slice(1)}${one.finished.by ? ` by ${principalWho(one.finished.by)}` : ''} at ${one.finished.at}${one.approval ? `; ${approvalWords(one.approval)}` : ''}`,
    ...(one.message ? [`  ${one.message}`] : []),
    ...(one.text === null ? [] : ['  Text:', ...indented(one.text, '    ')]),
    ...handedFileLines('Files (these versions)', one.files),
    ...handedFileLines('Files named as its result by whoever did the work or reported on it (no approval covers them)', one.resultFiles ?? []),
    ...(one.parts.length ? [`  Other parts: ${one.parts.map((part) => `${terminalText(part.name)} (${part.kind})`).join(', ')}`] : []),
    ...(one.result === null ? [] : ['  Its result:', ...indented(one.result, '    ')]),
    ...one.words.flatMap((said) => [
      `  ${principalWho(said.by)} said at ${said.at}:`, ...indented(said.text, '    '),
      ...(said.answer ? [`    Done about it${said.answer.by ? `, by ${principalWho(said.answer.by)}` : ''}:`, ...indented(said.answer.did, '      ')] : []),
    ]),
    ...(one.outputs.length ? [`  Outputs (${one.outputsTotal}):`, ...one.outputs.map((output) => `  ${outputLine(output)}`)] : []),
    ...one.rest.map(({ gives, cli }) => `  Not whole here: ${gives.join(', ')}. Read with: ${terminalText(cli)}`),
  ]);
}

/** Files a finished task handed on, under what they are; none prints nothing. */
function handedFileLines(title: string, files: readonly HandedFileView[]): string[] {
  return files.length ? [`  ${title}:`, ...files.map(({ artifact, version, versionKept }) => (artifact
    ? `    ${fileLabel(artifact)}  [${artifact.id}]  ${versionKept === false ? 'that version is no longer kept: what is left is the file as it is now' : versionWords(version)}${artifact.inTrash ? '  (in the trash)' : ''}` : '    (deleted)'))] : [];
}

/** An approval in words: its round, `of` whose when it is another task's, and who gave it. */
function approvalWords(approval: { round: number; decidedBy?: TaskPrincipalView | null; byInstructions?: { version: number } | null }, of = ''): string {
  return `round ${approval.round}${of}${approval.decidedBy ? `, approved by ${principalWho(approval.decidedBy)}` : approval.byInstructions ? `, approved on its own (instructions v${approval.byInstructions.version})` : ''}`;
}

/** A live playbook's instructions version, and, on a whole read, how many corrections are in force (corrections and outcomes plan M2). */
function playbookVersionLines(d: Record<string, any>): string[] {
  const lines = [`Playbook instructions: ${d.instructions ? `v${d.instructions.version}` : 'none'}`];
  if (typeof d.correctionsInForce === 'number' && d.correctionsInForce > 0) {
    lines.push(`Corrections: ${d.correctionsInForce} in force (rip playbook show ${d.id} prints them)`);
  }
  return lines;
}

/** On a pickup, a playbook's instructions whole, after their links, then its corrections in force. */
function playbookTextLines(d: Record<string, any>): string[] {
  const instructions = d.instructions as Record<string, any> | null;
  // The instructions' links (links plan L6), before their text, as the pickup sends them.
  const lines = [...contentLinksLines(instructions?.contentLinks)];
  if (instructions && typeof instructions.text === 'string') {
    lines.push('', `Instructions (v${instructions.version}, saved by ${principalWho(instructions.savedBy as TaskPrincipalView)} at ${instructions.savedAt}):`, ...indented(instructions.text));
  }
  // A pickup's corrections in force, after the instructions, oldest first: each followed, the later standing where two disagree.
  const corrections = Array.isArray(d.corrections) ? d.corrections as Array<Record<string, any>> : [];
  if (corrections.length) {
    lines.push('', 'Corrections in force (where two disagree, the later stands):');
    corrections.forEach((c, i) => lines.push(...numberedLines(`${i + 1}. `, String(c.text), [`${c.at}  [${c.id}]`])));
  }
  return lines;
}

/**
 * One item of a list: `marker` before the text's first line, its other lines and then `after` (each
 * line) under it, aligned with the text. Nothing is cut.
 */
function numberedLines(marker: string, text: string, after: string[]): string[] {
  const pad = ' '.repeat(2 + marker.length);
  const [first = '', ...rest] = text.split('\n');
  return [`  ${marker}${first}`, ...rest.map((line) => `${pad}${line}`), ...after.map((line) => `${pad}${line}`)];
}

/** Where a correction came from: its task (or that the task is gone) and round; null for one recorded with no task. */
function correctionSource(source: Record<string, any> | null | undefined): string | null {
  if (!source) return null;
  return `${startTaskRef(source.task)}${typeof source.round === 'number' ? `, round ${source.round}` : ''}`;
}

/**
 * A correction as a playbook read and the list print it (corrections and outcomes plan M12): its
 * text whole, then its id, when, who recorded it and where from, its why, and once retired when, by
 * whom and the instructions version it was folded into.
 */
function correctionItemLines(c: Record<string, any>, marker: string): string[] {
  const source = correctionSource(c.source);
  const meta = [`[${c.id}] ${c.createdAt} by ${principalWho(c.by as TaskPrincipalView)}${source ? `, from ${source}` : ''}`];
  if (c.why) meta.push(`why: ${c.why}`);
  if (c.retired) meta.push(`retired ${c.retired.at} by ${principalWho(c.retired.by as TaskPrincipalView)}${typeof c.retired.includedIn === 'number' ? `, included in instructions v${c.retired.includedIn}` : ''}`);
  return numberedLines(marker, String(c.text), meta);
}

/** Why a start named no doer (`startedBy.unaddressed`), in words: a fact about the start, never whose turn it is now. */
const UNADDRESSED_WORDS: Record<string, string> = {
  no_doer: 'nothing named one',
  doer_gone: 'the doer named could no longer edit tasks here',
  depth_limit: 'the chain was deeper than Tokenrip hands on by itself',
};

/** A task a start names: its title and id, or that it is gone. */
function startTaskRef(task: { id: string; title: string } | null | undefined): string {
  return task ? `${terminalText(String(task.title))}  [${task.id}]` : 'a task now gone';
}

/**
 * What started a task Tokenrip started (chains and triggers plan M9; `startedBy`): a follow-on of a
 * finished task, a trigger (when a task was done, on its schedule, or when a file arrived), or the approval
 * of an agent's submission (a source older starts carry), then the approved round with who approved it and
 * the verb, the depth past one, and why the start named no doer. None for a task someone filed. A
 * file's arrival names the trigger's folder and the file's title from the task's input file (task
 * reads whole plan M2).
 */
function startedByLines(by: Record<string, any> | null | undefined, inputFile?: TaskInputFileView | null): string[] {
  if (!by || typeof by !== 'object') return [];
  const lines: string[] = [];
  const pad = '            ';
  // A fold's task (corrections and outcomes plan M9): its cause is the fold, not a kind of event, so `when` is null.
  if (by.source === 'instructions_update') {
    lines.push(by.instructionsUpdate
      ? `Started by Tokenrip: to update the instructions of ${playbookName(by.instructionsUpdate.playbook?.name)} with its corrections  [${by.instructionsUpdate.playbook?.id}]`
      : "Started by Tokenrip: to update a playbook's instructions with its corrections (its draft has since been removed)");
    if (by.unaddressed) lines.push(`${pad}named no doer: ${UNADDRESSED_WORDS[by.unaddressed] ?? by.unaddressed}`);
    return lines;
  }
  let head: string;
  let made: string | null = null;
  if (by.source === 'then_start') head = `a follow-on of ${startTaskRef(by.task)}`;
  else if (by.source === 'approval') head = `the approval of ${startTaskRef(by.task)}, for the agent whose submission was approved`;
  else if (by.source === 'trigger') {
    const trigger = by.trigger?.id ? `trigger ${by.trigger.id}` : 'a trigger now gone';
    const kind = by.when?.kind;
    if (kind === 'schedule') head = `${trigger}, on its schedule${by.dueAt ? `, due ${by.dueAt}` : ''}`;
    else if (kind === 'file_added') {
      head = fileAddedWords(by, trigger, inputFile);
      // A file a finished task made from its draft; any other names no task.
      if (by.task) made = `${pad}the file was made by ${startTaskRef(by.task)}`;
    }
    else head = `${trigger}, when ${startTaskRef(by.task)} was done`;
  } else head = 'Tokenrip';
  lines.push(`Started by: ${head}`, ...(made ? [made] : []));
  if (typeof by.round === 'number') {
    const who = by.approvedBy ? ` approved by ${principalWho(by.approvedBy as TaskPrincipalView)}` : '';
    lines.push(`${pad}round ${by.round}${who}${by.approveVerb ? ` ("${by.approveVerb}")` : ''}`);
  }
  const facts: string[] = [];
  if (typeof by.depth === 'number' && by.depth > 1) facts.push(`${by.depth} starts deep`);
  if (by.unaddressed) facts.push(`named no doer: ${UNADDRESSED_WORDS[by.unaddressed] ?? by.unaddressed}`);
  if (facts.length) lines.push(`${pad}${facts.join('; ')}`);
  return lines;
}

/**
 * Whom a rule's task will go to: the doer it names; else, from a server that sends `willGoTo`
 * (links plan L10), its playbook's doer by name, or no one when the playbook names none; an older server's entry
 * "its playbook's doer".
 */
function ruleTaskWho(entry: Record<string, any>): string {
  if (entry.assignee) return principalWho(entry.assignee as TaskPrincipalView);
  if (!('willGoTo' in entry)) return "its playbook's doer";
  return entry.willGoTo
    ? `its playbook's doer, ${principalWho(entry.willGoTo as TaskPrincipalView)}`
    : 'no one yet (its playbook names no doer: anyone who can edit tasks takes it)';
}

/** The playbook a rule starts, by name with its id: "Publish  [<id>]"; "a task" for none. */
function startsPlaybookWords(p: Record<string, any> | null | undefined): string {
  return p && typeof p === 'object' ? `${playbookName(p.name)}  [${p.id}]${p.archived ? ' (archived)' : ''}` : 'a task';
}

/**
 * What finishing the task will start, as things stand (`whenDone`): each rule that will start a task: one of its playbook, or one on the folder of a file its draft
 * makes, with that file; and each task there already that waits for it, with its time or delay; "nothing starts" for none. Null (done or cancelled) prints nothing. More than listed says how
 * many, and names the list of its playbook's rules when it follows one.
 */
function whenDoneLines(t: Record<string, any>): string[] {
  const entries = t.whenDone as Array<Record<string, any>> | null | undefined;
  if (!Array.isArray(entries)) return [];
  const rows = entries.map((entry) => {
    if (entry.by === 'wait') {
      const at = entry.scheduledFor ? `, scheduled for ${entry.scheduledFor}` : delayWords(entry.delay);
      const for_ = entry.assignee ? principalWho(entry.assignee as TaskPrincipalView) : 'no one';
      if (entry.stopped) return `${startTaskRef(entry.task)} for ${for_}, which waits for it and stays stopped until a person continues it`;
      if (entry.needsChoice) return `${startTaskRef(entry.task)} for ${for_}, which waits for it and for a cancelled task, so it needs a choice`;
      if (!entry.finishedBefore) return `${startTaskRef(entry.task)} for ${for_}, which waits for it${entry.waitsForOthers ? ' and for others still' : ''}${at}`;
      return `${startTaskRef(entry.task)} for ${for_}, finished before, to bring up to date${entry.waitsForOthers ? ' once others are done too' : ''}${at}`;
    }
    const file = entry.file ? `, when ${fileLabel(entry.file)} is added to ${terminalText(String(entry.file.folder?.slug ?? 'its folder'))}` : '';
    return `${startsPlaybookWords(entry.playbook)} for ${ruleTaskWho(entry)} (trigger ${entry.trigger?.id})${file}${delayWords(entry.delay)}`;
  });
  if (typeof t.whenDoneTriggersTotal === 'number') {
    const list = t.playbook && typeof t.playbook === 'object'
      ? `; the rules that follow ${playbookName(t.playbook.name)}: rip trigger list --workspace-id ${t.workspaceId} --source ${t.playbook.id}` : '';
    rows.push(`(rules start ${t.whenDoneTriggersTotal} tasks when it is done${list})`);
  }
  if (typeof t.whenDoneWaitsTotal === 'number') rows.push(`(${t.whenDoneWaitsTotal} tasks wait for it)`);
  if (!rows.length) return ['When done:  nothing starts'];
  return rows.map((row, i) => `${i === 0 ? 'When done:  ' : '            '}${row}`);
}

/** The file a file's start began with, as it is now (`input.file`, task reads whole plan M1). */
interface TaskInputFileView {
  id: string;
  name?: string | null;
  title: string | null;
  version: number | null;
  folder: { id: string; slug: string } | null;
  inTrash: boolean;
  movedSince: boolean;
}

/**
 * A file's arrival in words: the trigger's folder (or one since removed), the trigger, then the file
 * by its name and the version that arrived, or a file since purged. An older backend sends neither
 * the folder nor the input file: its start prints by the file's id, as before.
 */
function fileAddedWords(by: Record<string, any>, trigger: string, inputFile: TaskInputFileView | null | undefined): string {
  const file = by.file as { id: string; version: number | null } | null | undefined;
  if (!('folder' in by) && !inputFile) {
    return file ? `${trigger}, when file ${file.id}${file.version != null ? ` (v${file.version})` : ''} arrived` : `${trigger}, when a file since purged arrived`;
  }
  const where = by.folder ? `when a file is added to ${by.folder.slug}` : 'when a file is added to a folder since removed';
  if (!file) return `${where} (${trigger}): a file since purged`;
  const named = inputFile?.id === file.id ? `"${fileLabel(inputFile)}"` : `file ${file.id}`;
  return `${where} (${trigger}): ${named}${file.version != null ? ` v${file.version}` : ''} arrived`;
}

/** A file's start's Input (task reads whole plan M2): its name, id, the version that arrived, and where it is now. */
function inputFileLines(file: TaskInputFileView, versionId: string | null): string[] {
  const version = file.version != null ? `v${file.version}${versionId ? ` (${versionId})` : ''} as it arrived` : 'the version that arrived is gone';
  const where = file.inTrash ? 'in the trash' : file.folder ? `in ${file.folder.slug}` : 'in no folder';
  return ['', 'Input (the file that started it):', `  ${fileLabel(file)}  [${file.id}]  ${version} · ${where}${file.movedSince ? ' · moved since' : ''}`];
}

/** Why a start was dropped instead of making its task (`started[].dropReason`), in words. */
const DROP_REASON_WORDS: Record<string, string> = {
  trigger_off: 'its rule was turned off', playbook_archived: 'its playbook was archived', file_left: 'its file left the folder first',
  skipped: 'skipped for this task', cause_reopened: 'the task was reopened first',
};

/** The two reasons that are about the one task, not the rule, in words on the rule's own list; the others print as their code. */
const TASK_DROP_WORDS: Record<string, string> = { skipped: 'skipped for this task', cause_reopened: 'not started: the task was reopened first' };

/**
 * A start whose task is not made (`started[]` with no `task`): what it starts, for whom and when, as the write
 * that finished the task recorded it, then where it stands. A server that sends no `title` gives where it stands alone.
 */
function unmadeStartWords(row: Record<string, any>): string {
  const reason = row.dropReason ? `: ${DROP_REASON_WORDS[row.dropReason] ?? row.dropReason}` : '';
  const stands = row.state === 'waiting' ? '(not started yet)' : row.state === 'started' ? '(a task now gone)' : `(${row.dropReason === 'cause_reopened' ? 'not' : 'never'} started${reason})`;
  if (typeof row.title !== 'string') return stands;
  const who = row.assignee ? principalWho(row.assignee as TaskPrincipalView) : 'no one';
  const when = typeof row.scheduledFor === 'string' ? `  scheduled for ${row.scheduledFor}` : '';
  return `${row.title}, ${startsPlaybookWords(row.playbook)} for ${who}${when}  ${stands}`;
}

/** What the task's finishes started (`started`, at most 20: the tasks that waited for it, then the starts, newest first; `startedTotal` counts them all). */
function startedLines(t: Record<string, any>): string[] {
  const rows = t.started as Array<Record<string, any>> | undefined;
  if (!Array.isArray(rows) || !rows.length) return [];
  const total = typeof t.startedTotal === 'number' ? t.startedTotal : rows.length;
  const lines = ['', `Started (${total}${rows.some((row) => row.by === 'wait') ? '' : ', newest first'}):`];
  for (const row of rows) {
    const what = row.task ? `${startTaskRef(row.task)}  ${startedStatusWords(row.task)}` : unmadeStartWords(row);
    lines.push(`  ${row.state}  ${what}  (${row.by === 'wait' ? 'waited for it' : row.source})`);
  }
  if (total > rows.length) lines.push(`  (the newest ${rows.length} of ${total})`);
  return lines;
}

/** A trigger's when in words: what it listens for, as `rip trigger list` and `show` print it. */
function triggerWhenWords(when: Record<string, any>, long: boolean, delay?: unknown): string {
  return `${triggerWhenOnly(when, long)}${delayWords(delay)}`;
}

/** A trigger's when alone, without its delay. */
function triggerWhenOnly(when: Record<string, any>, long: boolean): string {
  if (when.kind === 'schedule') {
    // The server's words first when it has them ("Every Monday at 09:00"), then the expression as stored.
    const base = when.words
      ? `${when.words} (${when.timeZone}), on the schedule ${when.cron}`
      : `on the schedule ${when.cron} (${when.timeZone})`;
    if (!long) return base;
    return `${base}${when.nextDueAt ? `; next due ${when.nextDueAt}` : '; off, so not due'}`;
  }
  if (when.kind === 'file_added') {
    const folder = when.folder ?? {};
    const trash = folder.inTrash ? ' (in the trash: starts nothing)' : '';
    return long ? `a file arrives in ${folder.slug}  [${folder.id}]${trash}` : `when a file arrives in ${folder.slug}${trash}`;
  }
  // A completion rule (playbooks plan P4): a task that follows its playbook done.
  const source = when.playbook && typeof when.playbook === 'object'
    ? `${playbookName(when.playbook.name)}${long ? `  [${when.playbook.id}]` : ''}${when.playbook.archived ? ' (archived)' : ''}` : 'a playbook';
  return long ? `a task of ${source} is done` : `when a task of ${source} is done`;
}

/** One start of a trigger: when, its state, its depth, its cause, and the task it started. */
function triggerFiringLine(firing: Record<string, any>): string {
  const state = firing.state === 'dropped' ? `dropped${firing.dropReason ? ` (${TASK_DROP_WORDS[firing.dropReason] ?? firing.dropReason})` : ''}`
    : firing.state === 'waiting' && firing.notBefore ? `waiting until ${firing.notBefore}` : String(firing.state);
  const cause = firing.cause ?? {};
  const after = cause.kind === 'schedule' ? (cause.dueAt ? `for ${cause.dueAt}` : '')
    : cause.kind === 'file_added' ? (cause.file ? `after file ${cause.file.id}` : 'after a file since purged')
      : `after ${startTaskRef(cause.task)}`;
  const parts = [firing.at, state, `depth ${firing.depth}`, ...(after ? [after] : [])];
  const task = firing.task ? `  → ${startTaskRef(firing.task)}  ${startedStatusWords(firing.task)}` : '';
  return `  ${parts.join('  ')}${task}`;
}

/**
 * `rip trigger add|show|on|off` (chains and triggers plan M9): the trigger, on or off, the playbook
 * it starts, its when (a schedule's next due time; a folder in the trash), who added it, its last start,
 * what waits, its page, and on `show` its starts, newest first, with the command for older ones.
 */
export const formatTrigger: Formatter = (data) => {
  const t = data as Record<string, any>;
  const lines = [
    `Trigger ${t.id}  ${t.on ? 'on' : 'off'}`,
    // The workspace its rule is in (review fix B3); a server before it sends none.
    ...(t.workspace ? [`Workspace:  ${terminalText(String(t.workspace.name))} (${terminalText(String(t.workspace.slug))})  [${t.workspace.id}]`] : []),
    `Starts:     ${playbookName(t.playbook?.name)}  [${t.playbook?.id}]${t.playbook?.archived ? '  (archived: starts nothing until restored)' : ''}`,
    `When:       ${triggerWhenWords(t.when ?? {}, true, t.delay)}`,
    `Added:      ${t.addedAt} by ${t.addedBy ? principalWho(t.addedBy as TaskPrincipalView) : '-'}`,
    `Last start: ${t.lastStart ? `${t.lastStart.at}, ${startTaskRef(t.lastStart.task)}` : 'none yet'}`,
  ];
  if (t.waiting > 0) lines.push(`Waiting:    ${t.waiting} start${t.waiting === 1 ? '' : 's'}`);
  lines.push(`Page:       ${t.page}`);
  // A repeated completion rule (playbooks plan P5): the one that holds the pair, as it stands, nothing written.
  if (t.existing === true) {
    lines.push('', 'Already there: this rule existed, so nothing was written.');
    if (!t.on) lines.push(`It is off: rip trigger on ${t.id} --why "…" turns it on.`);
    // A delay that differs from the one sent (`sentDelay`), in words, with the command that makes it the one sent.
    if ('sentDelay' in t) {
      if (t.sentDelay === null) lines.push(`Its delay is ${t.delay}; you sent none: rip trigger update ${t.id} --no-delay --why "…" removes it.`);
      else if (t.delay === null) lines.push(`It has no delay (its tasks are To do at once), not the ${t.sentDelay} you sent: rip trigger update ${t.id} --delay ${t.sentDelay} --why "…" sets yours.`);
      else lines.push(`Its delay is ${t.delay}, not the ${t.sentDelay} you sent: rip trigger update ${t.id} --delay ${t.sentDelay} --why "…" sets yours.`);
    }
  }
  if (Array.isArray(t.firings)) {
    if (!t.firings.length) lines.push('', 'Starts: none yet');
    else lines.push('', 'Starts (newest first):', ...t.firings.map(triggerFiringLine));
    if (t.nextCursor) lines.push(`  (older: rip trigger show ${t.id} --cursor ${t.nextCursor})`);
  }
  return lines.join('\n');
};

/** `rip trigger list`: one line per trigger, on or off, the playbook it starts, its when, its last start and what waits, then the next page. */
export const formatTriggerList: Formatter = (data) => {
  const triggers = ((data as any).triggers ?? []) as Array<Record<string, any>>;
  if (!triggers.length) return 'No triggers.';
  const lines = triggers.map((t) => {
    const last = t.lastStart ? `last start ${t.lastStart.at}` : 'no start yet';
    const waiting = t.waiting > 0 ? `  ${t.waiting} waiting` : '';
    return `${(t.on ? 'on' : 'off').padEnd(3)}  ${playbookName(t.playbook?.name)}${t.playbook?.archived ? ' (archived)' : ''}  ${triggerWhenWords(t.when ?? {}, false, t.delay)}  ${last}${waiting}  [${t.id}]`;
  });
  if ((data as any).nextCursor) lines.push('', `More: re-run with the same filters plus --cursor ${(data as any).nextCursor}`);
  return lines.join('\n');
};

/** A whole reference, and nothing after it: the line it prints on is one a person or an agent runs. */
const ATTEMPT_REFERENCE = /^tr_at_[0-9a-f-]{36}_[A-Za-z0-9_-]{43}$/;

/**
 * What a start that opened an attempt prints before the task (attempts and drafts plan M2): the attempt's reference,
 * which no later read returns, on the line that exports it. First, since a long task's end may be cut off. A start
 * that renewed one opens none and prints nothing here.
 */
function attemptLines(attempt: unknown, task: Record<string, unknown>): string {
  if (typeof attempt !== 'string' || !ATTEMPT_REFERENCE.test(attempt)) return '';
  const number = (task.holder as TaskHolderView | null | undefined)?.attemptNumber;
  return `${number ? `Attempt ${number}` : 'An attempt'} is open. Its reference is printed only here. Exported, it goes with every later rip call on this task; --attempt <reference> gives it to one call:\n`
    + `  export TOKENRIP_ATTEMPT=${attempt}\n\n`;
}

/** Who starts, as the start's answer says it (persistent agents plan M11): the agent's name and what Tokenrip keeps of it, once. An older server says neither. */
function whoStartsLine(agent: unknown): string {
  const { name, note } = (agent ?? {}) as { name?: string; note?: string };
  return name ? `Agent: ${name}.${note ? ` ${note}` : ''}\n\n` : '';
}

/** Start by id: the reference of the attempt it opened, who starts, then the task. */
export const formatTaskStart: Formatter = ({ attempt, agent, ...task }) => attemptLines(attempt, task) + whoStartsLine(agent) + formatTask(task);

/**
 * Next (task definitions plan M4): the task it took (or the review to decide), or "No task" when
 * nothing was free to take just now (none waits, or the one that does was locked by another write),
 * naming the tasks this agent holds there and what a start of one needs.
 */
export const formatTaskStarted: Formatter = (data) => {
  const task = data.task as Record<string, unknown> | null | undefined;
  if (task) return attemptLines(data.attempt, task) + whoStartsLine(data.agent) + formatTask(task);
  const holding = (data.holding ?? { total: 0, ids: [] }) as { total: number; ids: string[] };
  if (!holding.total) return 'No task: nothing was free to take just now (none waits on you here, or the one that does was locked for a moment by another write: run it again shortly). You hold no task here.';
  const more = holding.total > holding.ids.length ? ` (the first ${holding.ids.length} of ${holding.total})` : '';
  return [
    `No task: nothing else was free to take just now (none waits on you here, or the one that does was locked for a moment by another write: run it again shortly). You hold ${holding.total} task${holding.total === 1 ? '' : 's'} here${more}. rip task start <id> goes on with one, with the reference its start printed (--attempt, or TOKENRIP_ATTEMPT), or with --replaces <n>, its attempt's number, when that is lost:`,
    ...holding.ids.map((id) => `  ${id}`),
  ].join('\n');
};

/** A task's status as a word a person reads beside another task: "in review", "to do", else the status as sent. */
export function taskStatusWord(status: string): string {
  return ({ todo: 'to do', review: 'in review' } as Record<string, string>)[status] ?? status;
}

/** A task's status in words: In review (for a decision, or for an answer to a question), Failed and a stopped To do say what they wait on, a finishing one what is being done. */
function statusWords(t: Record<string, any>): string {
  const status = t.status;
  if (status === 'waiting') return `waiting (for other tasks to finish${stopOf(t) ? '; stopped too' : ''})`;
  if (stopOf(t)) return `${status} (stopped: waiting on a person to continue or cancel it)`;
  if (status === 'review') return `review (In review: waiting for ${waitsForAnswer(t) ? 'an answer' : 'a decision'})`;
  if (status === 'failed') return 'failed (waiting on a person to retry or cancel it)';
  if (status === 'scheduled') return 'scheduled (becomes To do at its time)';
  if (status === 'finishing') return 'finishing (approved or completed: its files are being written)';
  return status;
}

/**
 * How far off a time is, in words (task scheduling plan M8): "in 3 days", "in 5 hours", "in 12
 * minutes", "in under a minute", each rounded to its unit; a time already past says what happens next.
 */
function untilWords(iso: string, now = Date.now()): string {
  const ms = Date.parse(iso) - now;
  if (Number.isNaN(ms)) return '';
  if (ms <= 0) return "its time has passed: it becomes To do at the start step's next run";
  if (ms < 30_000) return 'in under a minute';
  const unit = (n: number, word: string) => `in ${n} ${word}${n === 1 ? '' : 's'}`;
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return unit(minutes, 'minute');
  const hours = Math.round(ms / 3_600_000);
  if (hours < 24) return unit(hours, 'hour');
  return unit(Math.round(ms / 86_400_000), 'day');
}

/** A scheduled time as printed: the moment in UTC, whole, then how far off it is. */
function scheduledWords(iso: string): string {
  const until = untilWords(iso);
  return until ? `${iso} (${until})` : iso;
}

/** A rule's or a waiting task's delay as printed after it (", after 3d"); nothing without one. */
function delayWords(delay: unknown): string {
  return typeof delay === 'string' && delay ? `, after ${delay}` : '';
}

/** A started task's status, with its time while it is Scheduled, or that it waits for other tasks. */
function startedStatusWords(task: Record<string, any>): string {
  return task.status === 'scheduled' && typeof task.scheduledFor === 'string' ? `scheduled for ${task.scheduledFor}` : task.status === 'waiting' ? 'waiting (for other tasks to finish)' : String(task.status);
}

/** A failed task's `failed` (chains and triggers plan M16): when, whose failure, and how. */
interface TaskFailedView {
  at: string;
  by: TaskPrincipalView | null;
  how: TaskFailureHow;
}

/**
 * Where Tokenrip's own work on a whole task stands (file assessments and cleanup plan M4, the server's
 * `TokenripWorkView`): sent only while the task is To do for Tokenrip or Doing in its hold.
 */
interface TokenripWorkView {
  state: string;
  pausedFor: string | null;
  resumesAt: string | null;
  filesRead: number | null;
  filesToRead: number | null;
  /** While paused for `incomplete_links` (links plan L7): the source it waits on, why, and the repair. */
  incompleteLinks?: { source: { kind: string; id: string; name: string | null } | null; reason: string | null; repair: string } | null;
}

/**
 * Tokenrip's work as one line, under who holds the task (design § 5.4 "A pause is not a failure",
 * § 5.10): waiting to start, reading files (how many of how many), working (with how far its reading got
 * once every file is read), or paused with its cause and
 * when it carries on, and how far its reading got. Null when the read carries none (not Tokenrip's
 * task, or a server before it). `begun`: the task is Doing, so Tokenrip has started it, whatever it has counted.
 */
function tokenripWorkLine(work: TokenripWorkView | null | undefined, begun: boolean): string | null {
  if (!work || typeof work !== 'object') return null;
  const files = typeof work.filesRead === 'number' && typeof work.filesToRead === 'number' ? `${work.filesRead} of ${work.filesToRead}` : null;
  const read = files ? ` Files read: ${files}.` : '';
  // A waiting task whose reading began was stopped while under way: Tokenrip carries on where it was.
  if (work.state === 'waiting') return files || begun ? `Waiting for Tokenrip to carry on.${read}` : 'Waiting for Tokenrip to start it';
  // Every file read while it still works (writing its list): working on it, with how far its reading got.
  if (work.state === 'working') return files && work.filesRead! < work.filesToRead! ? `Tokenrip is reading files: ${files}` : `Tokenrip is working on it${files && work.filesToRead! > 0 ? `.${read}` : ''}`;
  if (work.state !== 'paused') return `Tokenrip: ${work.state}`;
  if (work.pausedFor === 'daily_limit') {
    return `Paused: today's limit for Tokenrip's work is reached. ${work.resumesAt ? `It carries on at ${work.resumesAt}.` : 'It carries on by itself.'}${read}`;
  }
  if (work.pausedFor === 'model_unavailable') {
    return `Paused: Tokenrip's model is unavailable. It resumes by itself${work.resumesAt ? `; next try at ${work.resumesAt}` : ''}.${read}`;
  }
  if (work.pausedFor === 'incomplete_links') {
    const again = work.resumesAt ? `It checks again at ${work.resumesAt}.` : 'It checks again by itself.';
    const links = work.incompleteLinks;
    if (!links) return `Paused: Tokenrip could not read the links of the guide or a playbook's instructions. ${again}${read}`;
    // Not known now (Tokenrip names it at its next check), or not one this key may read: the server's repair says what to do.
    if (!links.source) return `Paused: Tokenrip could not read the links of the guide or a playbook's instructions${links.reason ? ` (${terminalText(links.reason)})` : ''}. ${terminalText(links.repair)} ${again}${read}`;
    const name = terminalText(String(links.source.name ?? 'Untitled'));
    const what = links.source.kind === 'playbook'
      ? `the instructions of the playbook ${name} [${links.source.id}] protect through their links`
      : `the file ${name} [${links.source.id}] protects through its links`;
    return `Paused: Tokenrip cannot tell which files ${what}${links.reason ? ` (${terminalText(links.reason)})` : ''}. ${terminalText(links.repair)} ${again}${read}`;
  }
  // The hold (`held`), and a cause this CLI does not know: Tokenrip's own stop, with no time of its own.
  return `Paused: Tokenrip's work is paused until Tokenrip resumes it.${read}`;
}

/** What the agent of a task Tokenrip failed did, by how it failed: the server's words (`TASK_FAILED_WORDS`). */
const TASK_FAILED_WORDS: Record<Exclude<TaskFailureHow, 'reported'>, string> = {
  lapsed: 'stopped responding',
  no_progress: 'stopped with nothing saved, the last of 3 attempts in a row to do so',
  too_many_launches: 'stopped without handing it in, the last of 10 programs to do so',
};

/** "<who> at <when>, with the report below", or "<who> <what it did>; Tokenrip failed it at <when>". A kind this CLI does not know reads as the first: the report says it. */
function failedWords(failed: TaskFailedView): string {
  const who = failed.by ? principalWho(failed.by) : 'an agent';
  const words = failed.how === 'reported' ? undefined : TASK_FAILED_WORDS[failed.how];
  return words ? `${who} ${words}; Tokenrip failed it at ${failed.at}` : `${who} at ${failed.at}, with the report below`;
}

/** A stopped task's `Stopped:` line, with the words left with it: on it when they are one line, else whole under it. */
function stoppedLines(t: Record<string, any>): string[] {
  const stop = stopOf(t);
  if (!stop) return [];
  const words = String(stop.comment ?? '').replace(/\n+$/, '');
  const line = `Stopped:    ${stoppedWords(stop)}${words ? ':' : ''}`;
  return words.includes('\n') ? [line, ...indented(words)] : [`${line}${words ? ` ${words}` : ''}`];
}

/**
 * A task's time (task scheduling plan M8): `Scheduled:` with the moment and how far off it is, and on a
 * receipt that read a clock time with no offset, the account zone it was read in. None without a time.
 */
function scheduledLines(t: Record<string, any>): string[] {
  if (typeof t.scheduledFor !== 'string') return [];
  const notes = [untilWords(t.scheduledFor), typeof t.scheduledForTimeZone === 'string' ? `the clock time was read in ${t.scheduledForTimeZone}` : ''].filter(Boolean);
  return [`Scheduled:  ${t.scheduledFor}${notes.length ? ` (${notes.join('; ')})` : ''}`];
}

/** One task another waits for, as `rip task show` lists it: where it stands, and what came of the wait. */
function waitLine(wait: Record<string, any>): string {
  const notes = [
    wait.finishedAt ? `done at ${wait.finishedAt}` : taskStatusWord(String(wait.status)),
    wait.carriesYes ? 'its approval carries over' : '',
    wait.through ? `through ${terminalText(String(wait.through.title))} [${wait.through.id}]` : '',
    wait.waivedAt ? `taken off at ${wait.waivedAt}` : '',
  ].filter(Boolean);
  return `${terminalText(String(wait.title))}  [${wait.id}] (${notes.join('; ')})`;
}

/**
 * What a new task was filed as part of (tasks that wait plan M5), on its receipt alone: the task its agent is on, the
 * waits it took over because of that, or that it was filed alone as its agent is on several.
 */
function filedFromLines(filed: Record<string, any> | null | undefined): string[] {
  if (!filed || typeof filed !== 'object') return [];
  if (filed.several === true) return ['Filed from: no task: you are on several, so it takes over nothing (--parent-id names the one it belongs to)'];
  if (!filed.task) return [];
  const took: string[] = Array.isArray(filed.tookOver) ? filed.tookOver : [];
  return [
    `Filed from: ${startTaskRef(filed.task)}, the task you are on (--unrelated files one alone)`,
    ...(took.length ? [`  takes over ${counted(took.length, 'wait', 'waits')}: ${took.join(', ')}`] : []),
  ];
}

/** The next tasks a submission named (tasks that wait plan M10), on its receipt alone: each filed now, or one like it that waited here already. */
function nextTasksLines(next: unknown): string[] {
  if (!Array.isArray(next) || !next.length) return [];
  return ['Next tasks, which wait for this one:', ...next.map((task) => `  ${terminalText(String(task.title))}  [${task.id}]${task.existing ? ' (waited here already)' : ''}`)];
}

const LATER_WORDS: Record<string, string> = { cancelled: 'cancelled with it', goes_on: 'goes on without it', needs_choice: 'waits for a person to choose', brought_back: 'brought back', held: 'waits for it now', asked: 'done, asked to look at the change', not_asked: 'done, not asked: a person closed it, so only a person reopens it' };
/** On a finished task a reopen asks about, whose doer can no longer do it: it falls to whoever reopens. */
const YOURS = '; yours, its doer can no longer do it';

/** What a cancel did to the tasks that waited for this one, an approval to those that waited for one it struck out, or which of them a reopen brought back (tasks that wait plan M6), or what opening work again did to those that came after it (plan M12), on that receipt alone, and how to say it for one that needs a choice. */
function laterTasksLines(t: Record<string, any>, heading = 'Waited for it:'): string[] {
  const later: Record<string, any>[] = Array.isArray(t.laterTasks) ? t.laterTasks : [];
  if (!later.length) return [];
  return [
    later.some((task) => ['held', 'asked', 'not_asked'].includes(task.now)) ? 'Came after it:' : heading,
    ...later.map((task) => `  ${terminalText(String(task.title))}  [${task.id}] (${LATER_WORDS[task.now] ?? task.now}${task.you ? YOURS : ''})`),
    ...(t.moreLaterTasks ? [`  and ${t.moreLaterTasks} more`] : []),
    ...(later.some((task) => task.now === 'needs_choice')
      ? ['  To choose: rip task update <id> --expected-revision <n> --waits-for <id> | --no-waits-for, or rip task cancel <id>'] : []),
  ];
}

/** What a failed task holds up until it is retried or somebody goes on without it (tasks that wait plan M6). */
function holdsUpLines(t: Record<string, any>): string[] {
  const held: Record<string, any>[] = Array.isArray(t.holdsUp) ? t.holdsUp : [];
  return [
    ...held.map((task, index) => `${index ? '            ' : 'Holds up:   '}${terminalText(String(task.title))}  [${task.id}]`),
    ...(t.moreHoldsUp ? [`            and ${t.moreHoldsUp} more`] : []),
  ];
}

/** What a reopen of done work, or a send back of work approved and still open, would do to the tasks that came after it (`ifReopened`, tasks that wait plan M12), and that its own doer can no longer do it, on a whole read; nothing when it has neither to say. */
function ifReopenedLines(t: Record<string, any>): string[] {
  const reach = t.ifReopened as Record<string, any> | undefined;
  const lines = ([['holds', 'moreHolds', 'would wait for it again'], ['asks', 'moreAsks', 'done, would be asked to look at the change'], ['notAsked', 'moreNotAsked', 'done, not asked: a person closed it, so only a person reopens it']] as const).flatMap(([list, left, words]) => {
    const tasks: Record<string, any>[] = Array.isArray(reach?.[list]) ? reach[list] : [];
    return [...tasks.map((task) => `  ${terminalText(String(task.title))}  [${task.id}] (${words}${task.you ? YOURS : ''})`), ...(reach?.[left] ? [`  and ${reach[left]} more (${words})`] : [])];
  });
  // A send back names nobody: there somebody is named afterwards.
  if (reach?.doerGone) lines.push(`  Its doer can no longer do it${t.status === 'done' ? ': name another with --assignee' : ''}`);
  if (!lines.length) return [];
  const send = t.status === 'done'
    ? `rip task reopen ${t.id} --comment "…"${reach!.doerGone ? ' --assignee <who>' : ''}${reach!.mayKeepApproval === true ? ` [--keep-approval --expected-revision ${t.revision}]` : ''}${reach!.asks?.length ? ' [--leave-alone <id>]' : ''}`
    : `rip task decide ${t.id} --send-back --expected-revision ${t.revision} --comment "…"`;
  return ['If reopened:', ...lines, `  ${send}`];
}

/** What a task waits for (tasks that wait plan M3), one line each, those finished and taken off included, and the delay counted from the last finish. */
function waitsForLines(t: Record<string, any>): string[] {
  const waits: Record<string, any>[] = Array.isArray(t.waitsFor) ? t.waitsFor : [];
  return [
    ...waits.map((wait, index) => `${index ? '            ' : 'Waits for:  '}${waitLine(wait)}`),
    ...(typeof t.delay === 'string' ? [`Delay:      ${t.delay} after the last of them finishes`] : []),
  ];
}

/**
 * `rip task show` — one task: who it is for and who reviews it, where Tokenrip's work on it stands
 * while it is Tokenrip's ({@link tokenripWorkLine}), what its program on a Mac is doing (`launch.text`), who it waits on and what the reader
 * can do now as commands ({@link taskAnswerLines}), the message it was opened from ({@link openedFromLines}), what its agent is asked beside the brief ({@link followUpLines}), the approved text (the approved round's final
 * text, the task's result), its latest round (and `--round`'s), the result, its Files (the detail's
 * derived `files`, each with its relationship) and Links (its URL links, results marked), children
 * and the newest page of its timeline. A write receipt has no `files`, so it prints "Files & links"
 * and "Result links" from `links`. Reads principals, never the deprecated window fields.
 */
export const formatTask: Formatter = (data) => {
  const t = taskPrintable(data) as Record<string, any>;
  const lines = [
    `${t.title}`,
    `ID:         ${t.id}`,
    ...(t.url ? [`URL:        ${t.url}`] : []),
    `Workspace:  ${t.workspaceId}`,
    `Revision:   ${t.revision ?? '-'}`,
    `Status:     ${statusWords(t)}`,
    // What a submission handed in (attempts and drafts plan M8): the revision one over it names.
    ...(t.draftRevision ? [`Draft:      revision ${t.draftRevision}`] : []),
    ...followUpsLine(t),
    ...stoppedLines(t),
    ...waitsForLines(t),
    ...scheduledLines(t),
    ...('playbook' in t ? [`Playbook:   ${playbookRefWords(t.playbook, 'none')}`] : []),
    `Labels:     ${taskLabels(t) || '-'}`,
  ];
  if (t.assignee) lines.push(`For:        ${principalLine(t.assignee as TaskPrincipalView)}`);
  if ('reviewer' in t) lines.push(`Reviewer:   ${t.reviewer ? principalLine(t.reviewer as TaskPrincipalView) : 'any person who can edit tasks'}`);
  if (t.holder && t.status === 'doing') lines.push(`Doing:      ${taskHolderLine(t.holder as TaskHolderView)}`);
  lines.push(...playbookDefaultsLines(t.playbookDefaults));
  // File assessments and cleanup plan M12: where Tokenrip's work on it stands, while it is Tokenrip's turn or hold.
  const work = tokenripWorkLine(t.tokenrip as TokenripWorkView | null | undefined, t.status === 'doing');
  if (work) lines.push(`Progress:   ${work}`);
  // One task per launch plan M11: what the program the Tokenrip app starts for it on a Mac is doing; a server before it sends none.
  if (typeof t.launch?.text === 'string') lines.push(`Launch:     ${terminalText(t.launch.text)}`);
  lines.push(...taskAnswerLines(t));
  // A whole read for the agent who would do it (links plan L10): the start, ready to run, and what it returns.
  if (t.next?.cli) lines.push(`Next:       ${terminalText(String(t.next.cli))}`, ...(t.next.message ? [`            ${terminalText(String(t.next.message))}`] : []));
  if (t.parentId) lines.push(`Parent:     ${t.parentId}`);
  lines.push(...filedFromLines(t.filedFrom));
  lines.push(...nextTasksLines(t.nextTasks));
  if (t.completedAt) lines.push(`Completed:  ${t.completedBy ? principalWho(t.completedBy as TaskPrincipalView) : (t.completedById ?? '-')} at ${t.completedAt}`);
  if (t.status === 'cancelled' && t.cancelledAt) {
    lines.push(`Cancelled:  ${t.cancelledById ?? '-'} at ${t.cancelledAt}${t.cancelReason ? ` — ${t.cancelReason}` : ''}`);
  }
  // Chains and triggers plan M16: who failed it and how; the report is its result, printed below.
  if (t.status === 'failed' && t.failed) lines.push(`Failed:     ${failedWords(t.failed as TaskFailedView)}`);
  lines.push(...holdsUpLines(t), ...ifReopenedLines(t), ...laterTasksLines(t));
  if (t.recorded === true) lines.push('Recorded:   a record of work (work already done, filed Done)');
  lines.push(`Created:    ${t.createdAt} by ${t.createdBy ? principalLine(t.createdBy as TaskPrincipalView) : (t.createdById ?? 'Tokenrip')}`);
  // Lists plan M10: a create's receipt names the list entries it was made from, each now removed and pointing at it.
  const fromEntries: string[] = Array.isArray(t.fromEntries) ? t.fromEntries : [];
  if (fromEntries.length) {
    lines.push(`Entries:    ${counted(fromEntries.length, 'list entry', 'list entries')} removed, made into this task:`, ...fromEntries.map((id) => `  ${id}`));
  }
  const inputFile = (t.input?.file ?? null) as TaskInputFileView | null;
  lines.push(...startedByLines(t.startedBy, inputFile));
  if (t.result) {
    const label = t.status === 'failed' ? 'Report:' : 'Result:';
    lines.push(...(String(t.result).includes('\n') ? [label, ...indented(t.result)] : [`${label}     ${t.result}`]));
  }
  lines.push(...whenDoneLines(t));
  lines.push(...unsettledSendLines(t));
  const playbookBlock = [...taskPlaybookLines(t), ...earlierPlaybookLines(t.input?.playbook)];
  if (playbookBlock.length) lines.push('', ...playbookBlock);
  if (inputFile) lines.push(...inputFileLines(inputFile, ((t.links ?? []) as TaskLinkView[]).find((link) => link.artifact?.id === inputFile.id)?.artifact?.version?.id ?? null));
  // A pickup's input (chains and triggers plan M5): the finished task's approved text, else its result.
  if (typeof t.input?.text === 'string') lines.push('', "Input (the approved text, or the finished task's result):", ...indented(t.input.text));
  lines.push(...resultLines(t.input?.results));
  // The brief it descends from (plan M14): the nearest task back along the chain with one, and its context links.
  if (t.input?.from) {
    const from = t.input.from as { task: { id: string; title: string }; brief: string; links: TaskLinkView[] };
    lines.push('', `Brief (from ${startTaskRef(from.task)}):`, ...indented(from.brief));
    if (from.links.length) lines.push('Its files & links:', ...from.links.map(taskLinkLine));
  }
  const approvedNumber: number | null = t.approvedRound?.number ?? null;
  lines.push(...standingYesLines(t));
  if (t.approvedRound?.final?.text != null) lines.push('', `Approved text (round ${t.approvedRound.number}):`, ...indented(t.approvedRound.final.text));
  const finalFiles = (t.approvedRound?.final?.artifacts ?? []) as Array<Record<string, any>>;
  if (finalFiles.length) {
    lines.push('', `Approved files (round ${t.approvedRound.number}, these versions):`, ...finalFiles.map((part) => (part.artifact
      ? `  ${part.position}. ${fileLabel(part.artifact)}  [${part.artifact.id}]  ${part.versionKept === false ? 'the version approved is no longer kept' : versionWords(part.version)}`
      : `  ${part.position}. (deleted)`)));
  }
  // What the finish wrote of the draft's changes (attempts and drafts plan M10), on its receipt alone.
  const applied = (t.applied ?? []) as Array<Record<string, any>>;
  if (applied.length) {
    lines.push('', 'Written to the workspace:', ...applied.map((part) => `  ${part.name}: ${fileLabel(part.artifact)}  [${part.artifact.id}]  ${versionWords(part.version)}${part.created ? ', a new file' : ''}`));
  }
  lines.push(...finishLines(t.finish, String(t.id)));
  // What moved around the draft since the finish's caller read it (lenient writes plan M11): accepted, on its receipt alone.
  const since = Array.isArray(t.changedSinceRead) ? t.changedSinceRead as string[] : [];
  if (since.length) lines.push('', `Changed since you read it, and accepted: ${since.map((one) => CHANGED_SINCE_WORDS[one] ?? one).join(', ')}`);
  // Where a completion posted its result (one task per launch plan M17), on its receipt alone.
  if (t.reply) {
    const reply = t.reply as { messageId: string; threadId: string; cut: boolean };
    lines.push('', `Result posted as a reply [${reply.messageId}] in thread ${reply.threadId}${reply.cut ? ': its start, as it is longer than a message' : ''}`);
  }
  if (t.latestRound) lines.push(...roundLines(`Latest round (${t.latestRound.number})`, t.latestRound, approvedNumber, t.id));
  if (t.round && t.round.number !== t.latestRound?.number) lines.push(...roundLines(`Round ${t.round.number}`, t.round, approvedNumber, t.id));
  // The work saved to it so far (attempts and drafts plan M6), whoever had it.
  if (t.draft && typeof t.draft === 'object') lines.push('', ...draftLines(t.draft, t.id));
  if (t.body) lines.push('', 'Body:', ...indented(t.body));
  lines.push(...openedFromLines(t), ...followUpLines(t));
  if (t.payload && Object.keys(t.payload).length) lines.push('', 'Payload:', controlsShown(JSON.stringify(t.payload, null, 2)));
  const links = (t.links ?? []) as TaskLinkView[];
  if (Array.isArray(t.files)) {
    // The detail read: its files (derived, with each one's relationship), then its URL links.
    const files = (t.files as TaskFileView[]).filter((file) => file.artifact.id !== inputFile?.id);
    const urlLinks = links.filter((link) => link.url != null);
    if (files.length) lines.push('', 'Files:', ...files.map(taskFileLine));
    if (urlLinks.length) lines.push('', 'Links:', ...urlLinks.map((link) => `  ${link.url}${link.role === 'result' ? '  (result)' : ''}`));
  } else {
    // A write receipt or a pickup carries links and no files; a pickup's input file is under Input.
    const context = links.filter((link) => link.role === 'context' && (!inputFile || link.artifact?.id !== inputFile.id));
    const resultLinks = links.filter((link) => link.role === 'result');
    if (context.length) lines.push('', 'Files & links:', ...context.map(taskLinkLine));
    if (resultLinks.length) lines.push('', 'Result links:', ...resultLinks.map(taskLinkLine));
  }
  // The detail read's outputs (leverage plan M5): what went out for the task, newest first.
  const outputs = (t.outputs ?? []) as Array<Record<string, any>>;
  if (outputs.length) {
    lines.push('', `Outputs (${t.outputsTotal ?? outputs.length}):`, ...outputs.map(outputLine));
    if ((t.outputsTotal ?? 0) > outputs.length) lines.push(`  (all: rip output list --workspace-id ${t.workspaceId} --task ${t.id})`);
  }
  lines.push(...startedLines(t));
  const children = (t.children ?? []) as Array<Record<string, any>>;
  if (children.length) {
    lines.push('', `Children (${children.length}):`);
    for (const child of children) {
      const who = taskWho(child);
      lines.push(`  ${child.status}  ${child.title}  [${child.id}]${who ? `  ${who}` : ''}`);
    }
  }
  const timeline = (t.timeline ?? { entries: [], nextCursor: null }) as { entries: Array<Record<string, any>>; nextCursor: string | null };
  if (timeline.entries.length) {
    lines.push('', 'Timeline (newest first):', ...timeline.entries.flatMap((entry) => timelineLines(entry, t.id)));
    if (timeline.nextCursor) lines.push(`  (older entries: rip task timeline ${t.id})`);
  }
  return lines.join('\n');
};

/** `rip task reopen`, and a decision's task: the task, then what became of the words sent with the step ({@link stepFollowUpLines}). */
export const formatTaskStep: Formatter = (data) => [formatTask(data), ...stepFollowUpLines(data)].join('\n\n');

/**
 * `rip task decide` (corrections and outcomes plan M12): the task, then the correction the decision
 * recorded when one was sent: in force for every task of the playbook, how many of how many, and whether
 * the person is told (the email follows their notice setting); or that the same text was already in force and nothing was recorded.
 * A guest's correction is posted as their comment on the task's thread instead (`correctionPosted`), and says so.
 */
export const formatDecision: Formatter = (data) => {
  const { laterTasks, moreLaterTasks, ...decided } = data as Record<string, any>;
  const task = [formatTaskStep(decided), ...laterTasksLines({ laterTasks, moreLaterTasks }, 'Waited for what this yes struck out:')].join('\n');
  const posted = (data as Record<string, any>).correctionPosted as Record<string, any> | undefined;
  if (posted && typeof posted === 'object') {
    return `${task}\n\nCorrection: posted as your comment on this task's thread (message ${posted.messageId}); not recorded as a correction`;
  }
  const c = (data as Record<string, any>).correction as Record<string, any> | undefined;
  if (!c || typeof c !== 'object') return task;
  const line = c.existing
    ? `Correction: ${c.id}  already in force (the same text), so nothing was recorded (${c.inForce} of ${c.limit})`
    : `Correction: ${c.id}  in force for every task of this playbook (${c.inForce} of ${c.limit})${c.personTold ? "; the account's operator is told (by their notice setting) and can retire it on its page" : ''}`;
  return `${task}\n\n${line}`;
};

/** The `true` capability names, so an agent sees what it may do without `--json`. */
function capabilityList(capabilities: unknown): string | null {
  if (!capabilities || typeof capabilities !== 'object') return null;
  const allowed = Object.entries(capabilities as Record<string, unknown>).filter(([, v]) => v === true).map(([k]) => k);
  return allowed.length ? allowed.join(', ') : 'none';
}

/** Where a folder lives, from `serializeFolder`'s fields: a workspace, a team, or personal. */
function folderHome(folder: Record<string, any>): string {
  if (folder.workspace_id) return `workspace ${folder.workspace_id}`;
  if (folder.team_id) return `team ${folder.team_id}`;
  return 'personal';
}

/**
 * `rip folder list`: one row per folder with its slug, id, home, a workspace folder's revision (what
 * `--expected-workspace-revision` takes) and file count (when sent), ids whole; under it, its
 * description's first line as the server cut it, with `…` when part was left out.
 */
export const formatFolderList: Formatter = (data) => {
  const folders = data as unknown as Array<Record<string, any>>;
  if (!Array.isArray(folders) || folders.length === 0) return 'No folders.';
  const lines = [`${folders.length} folder(s):`];
  for (const folder of folders) {
    const revision = folder.workspace_revision == null ? '' : `  revision ${folder.workspace_revision}`;
    const count = folder.artifact_count == null ? '' : `  ${folder.artifact_count} file(s)`;
    lines.push(`  ${folder.slug}  ${folder.id}  ${folderHome(folder)}${revision}${count}`);
    if (folder.description) lines.push(`    ${folder.description}${folder.descriptionCut ? ' …' : ''}`);
  }
  return lines.join('\n');
};

/**
 * `rip folder show|create|rename|update`: one folder, as `serializeFolder` sends it. Its description
 * (whole on show; a receipt's first line says where the rest is) comes first, each line indented.
 */
export const formatFolder: Formatter = (data) => {
  const folder = data as Record<string, any>;
  const owner = !folder.workspace_id && !folder.team_id && folder.owner_id ? ` (${folder.owner_id})` : '';
  const lines = [`${folder.slug} [${folder.id}]`];
  if (folder.description) {
    const text = folder.descriptionCut ? `${folder.description} … (rip folder show ${folder.id} reads it whole)` : String(folder.description);
    lines.push('  Description:', ...text.split('\n').map((line) => `    ${line}`));
  }
  lines.push(`  Home:      ${folderHome(folder)}${owner}`);
  if (folder.workspace_revision !== undefined) lines.push(`  Revision:  ${folder.workspace_revision}`);
  if (folder.artifact_count != null) lines.push(`  Files:     ${folder.artifact_count}`);
  // Its own setting; not set follows the workspace (a workspace folder) or is off.
  if ('history' in folder) {
    const unset = folder.workspace_id ? 'not set (follows the workspace)' : 'not set (off)';
    lines.push(`  History:   ${folder.history === null ? unset : historyWords(folder.history)}`);
  }
  if (folder.created_at) lines.push(`  Created:   ${folder.created_at}`);
  if (folder.updated_at) lines.push(`  Updated:   ${folder.updated_at}`);
  return lines.join('\n');
};

/** A delete reply: the item is in the trash, restorable until `purgeAt`, and the command that restores it. */
export const formatTrashed: Formatter = (data) => {
  const reply = data as Record<string, any>;
  return `Moved to trash. Restorable until ${reply.purgeAt}.\nRestore with: rip trash restore ${reply.id}`;
};

/** `rip trash list`: one line per entry, newest first, with every id needed to restore it. */
export const formatTrashList: Formatter = (data) => {
  const d = data as { items?: Array<Record<string, any>>; nextOffset?: number | null };
  const items = d.items ?? [];
  if (items.length === 0) return 'The trash is empty.';
  const lines = [`Trash (${items.length} item${items.length === 1 ? '' : 's'}, newest first):`];
  for (const item of items) {
    // Tokenrip itself (`tokenrip: true`) moved it, carrying out a cleanup list a person approved.
    const by = item.deletedBy ? (item.deletedBy.tokenrip ? 'Tokenrip' : (item.deletedBy.alias ? terminalText(item.deletedBy.alias) : item.deletedBy.id)) : 'unknown';
    lines.push(`  ${item.type}  ${item.id}  ${fileLabel(item)}`);
    lines.push(`    deleted ${item.deletedAt} by ${by}; purges ${item.purgeAt}`);
    // A list and a named thread have no revision (lists plan P3): their entry names the workspace alone.
    if (item.workspaceId) lines.push(`    workspace ${item.workspaceId}${item.workspaceRevision === undefined ? '' : `, revision ${item.workspaceRevision}`}`);
  }
  if (d.nextOffset !== null && d.nextOffset !== undefined) lines.push('', `More: rip trash list --offset ${d.nextOffset}`);
  lines.push('', 'Restore with: rip trash restore <id>');
  return lines.join('\n');
};

/** `rip trash restore`: the item is back; a file whose folder is still in the trash comes back unfiled. */
export const formatRestored: Formatter = (data) => {
  const reply = data as Record<string, any>;
  const line = `Restored ${reply.type} ${reply.id}.${reply.unfiled ? ' Its folder is still in the trash, so it is back unfiled.' : ''}`;
  // A file whose name a live file of its folder took meanwhile comes back numbered (file names plan M5).
  const named = numberedLine(reply.name, reply.numbered);
  return named ? `${line}\n  ${named}` : line;
};

const PURGE_SKIP_REASONS: Record<string, string> = {
  forbidden: 'you may not remove it',
  restored: 'it left the trash, or was deleted again, after the purge began',
  gone: 'it was already purged',
  failed: 'its purge failed; it stays in the trash, and a rerun tries it again',
};

/** `rip trash purge`: how many went for good, then every entry left in the trash with its full id and why. */
export const formatTrashPurged: Formatter = (data) => {
  const d = data as { purged?: Array<{ type: string; id: string }>; skipped?: Array<{ type: string; id: string; reason: string }> };
  const purged = d.purged ?? [];
  const skipped = d.skipped ?? [];
  if (purged.length === 0 && skipped.length === 0) return 'Nothing to purge: the trash is empty.';
  const items = `${purged.length} item${purged.length === 1 ? '' : 's'}`;
  if (skipped.length === 0) {
    return purged.length === 1 ? `Purged 1 item for good: ${purged[0]!.type} ${purged[0]!.id}.` : `Purged ${items} for good.`;
  }
  const lines = [`Purged ${items} for good. Skipped ${skipped.length}:`];
  for (const entry of skipped) {
    lines.push(`  ${entry.type}  ${entry.id}  ${entry.reason}${PURGE_SKIP_REASONS[entry.reason] ? `: ${PURGE_SKIP_REASONS[entry.reason]}` : ''}`);
  }
  return lines.join('\n');
};

/**
 * `rip artifact bulk`: the counts, every item a delete moved to the trash with its purge date, every file
 * a move numbered because the destination held its name, then the failures.
 */
export const formatBulkResult: Formatter = (data) => {
  const d = data as Record<string, any>;
  const lines = [`Bulk ${d.action}: ${d.succeeded} succeeded, ${d.failed_count} failed`];
  const numbered = (Array.isArray(d.numbered) ? d.numbered : []) as Array<Record<string, unknown>>;
  const namedLines = numbered.flatMap((item) => {
    const named = numberedLine(item.name, item);
    return named ? [`  ${item.id}  ${named}`] : [];
  });
  if (namedLines.length > 0) lines.push('', 'Numbered:', ...namedLines);
  const deleted = (d.deleted ?? []) as Array<{ id: string; purgeAt: string }>;
  if (deleted.length > 0) {
    lines.push('', 'Moved to trash:');
    for (const item of deleted) lines.push(`  ${item.id}  restorable until ${item.purgeAt}`);
  }
  const failed = (d.failed ?? []) as Array<{ id: string; error: string }>;
  if (failed.length > 0) {
    lines.push('', 'Failed:');
    for (const f of failed) lines.push(`  ${f.id}: ${f.error}`);
  }
  return lines.join('\n');
};

/** A history value in words: off, all, or the count of earlier versions kept. */
function historyWords(value: unknown): string {
  if (value === 'all') return 'keep all earlier versions';
  if (typeof value === 'number') return `keep the last ${value} earlier version${value === 1 ? '' : 's'}`;
  return 'off';
}

const HISTORY_SOURCE: Record<string, string> = { file: 'its own setting', folder: 'from its folder', workspace: 'from its workspace', default: 'the default' };

/** The caller's access to a workspace: its role, and `guest` when it was added rather than on the owner side. */
function accessWords(w: Record<string, any>): string {
  return w.guest ? `${w.role} (guest)` : String(w.role);
}

/** Workspace output keeps every durable handle copyable in human mode. */
export const formatWorkspace: Formatter = (data) => {
  const w = data as Record<string, any>;
  const can = capabilityList(w.capabilities);
  return [
    `${w.name} [${w.id}]`,
    `Slug:       ${w.slug}`,
    `Owner:      ${w.ownerAccountId ?? (w.teamId ? `team ${w.teamId}` : '-')}`,
    `Access:     ${accessWords(w)}`,
    ...(can ? [`Can:        ${can}`] : []),
    `Sequence:   ${w.mutationSequence ?? '-'}`,
    `Generation: ${w.accessGeneration ?? '-'}`,
    // Its own setting; not set reads as off. An older server sends none: no line.
    ...('history' in w ? [`History:    ${w.history === null ? 'not set (off)' : historyWords(w.history)}`] : []),
    ...(w.description ? ['', String(w.description)] : []),
  ].join('\n');
};

/**
 * One row per workspace; `accountOpen`, printed when above zero, counts the tasks the agent's account left open
 * there under its other agents (what agents load part 2 plan M3); `needsYou` is how much waits on you (this agent) there: reviews addressed
 * to it, To do tasks naming it. `unread` is the messages in this agent's threads there it has not
 * been shown, never its own (`100+` past the server's cap; workspace threads plan M8, named threads
 * and mentions plan M9), and `mentions`, beside it when above 0, those of them that name this agent
 * (named threads and mentions plan M12).
 */
export const formatWorkspaceList: Formatter = (data) => {
  const rows = data as unknown as Array<Record<string, any>>;
  if (!rows.length) return 'No workspaces.';
  return rows.map(w => `${w.name}  ${accessWords(w)}  [${w.id}]  slug=${w.slug}  home=${w.ownerAccountId ?? (w.teamId ? `team ${w.teamId}` : '-')}  can=${capabilityList(w.capabilities) || '-'}${typeof w.needsYou === 'number' ? `  needsYou=${w.needsYou}` : ''}${Number(w.accountOpen) > 0 ? `  accountOpen=${w.accountOpen}` : ''}${typeof w.unreadMessages === 'number' ? `  unread=${w.unreadMessages}${w.unreadMessagesTruncated ? '+' : ''}` : ''}${Number(w.mentions) > 0 ? `  mentions=${w.mentions}` : ''}`).join('\n');
};

/**
 * `rip workspace member list`: one row per member (`memberList`), named by alias, else account id,
 * else invited address; then the role, `invited` and `undeliverable` for an invite whose last email could
 * not be delivered, the account id and address when not the name, `joined as <address>` for a member who
 * joined with another address than the one invited, and the row id and invite link when the caller may
 * share (a guest, or a key limited to read or write, gets none of the last four). Ids whole.
 */
export const formatWorkspaceMemberList: Formatter = (data) => {
  const rows = data as unknown as Array<Record<string, any>>;
  if (!Array.isArray(rows) || rows.length === 0) return 'No members.';
  const lines = [`${rows.length} member(s):`];
  for (const row of rows) {
    const name = row.alias ? `@${row.alias}` : (row.accountId ?? row.email ?? '(unknown)');
    const parts = [name, row.role];
    if (row.status === 'invited') parts.push('invited');
    // The invite's last email could not be delivered to that address (a hard bounce).
    if (row.delivery === 'undeliverable') parts.push('undeliverable');
    if (row.accountId && row.accountId !== name) parts.push(row.accountId);
    if (row.email && row.email !== name) parts.push(row.email);
    // The address the member joined with, when it is not the invited one above.
    if (row.joinedEmail) parts.push(`joined as ${row.joinedEmail}`);
    if (row.id) parts.push(`[${row.id}]`);
    if (row.inviteUrl) parts.push(`invite ${row.inviteUrl}`);
    lines.push(`  ${parts.join('  ')}`);
  }
  return lines.join('\n');
};

/**
 * `rip workspace guide set|clear`: the workspace's guide after the call, and the file it took the
 * place of (replaced, or cleared). Each file by name and whole id.
 */
export const formatWorkspaceGuide: Formatter = (data) => {
  type GuideFile = { artifactId: string; name?: string; title: string | null };
  const d = data as { workspaceId: string; guide: GuideFile | null; replaced: GuideFile | null };
  const file = (f: GuideFile) => `${fileLabel(f)} [${f.artifactId}]`;
  const lines = [d.guide ? `Guide of workspace ${d.workspaceId}: ${file(d.guide)}` : `Workspace ${d.workspaceId} has no guide.`];
  if (d.replaced) lines.push(`${d.guide ? 'Replaced' : 'Cleared'}: ${file(d.replaced)}`);
  return lines.join('\n');
};

/** A workspace the check lists (check and map plan M7); a part left out of `--include` is absent. */
/** One task the key's account left open under another of its agents, as check and load send it (the task's own fields, as `rip task show` reads them). */
interface AccountOpenView {
  id: string;
  title: string;
  status: string;
  heldBy?: { account: { id: string; alias: string | null; former?: true }; agent: { name: string } | null; surface: string | null; inBrowser: boolean; mine: boolean; attemptNumber?: number | null };
  assignee?: TaskPrincipalView | null;
  last: string | null;
  /** On an answered or sent-back item: what the person wrote with that decision; null: nothing. */
  comment?: string | null;
  commentTruncated?: true;
  /** On an answered question: the option the answer chose. */
  option?: string;
  moves: string[];
}

const ACCOUNT_OPEN_STATUS: Record<string, string> = { todo: 'To do', doing: 'Doing', review: 'In review' };
const ACCOUNT_OPEN_LAST: Record<string, string> = { sent_back: 'sent back', answered: 'answered', approved: 'approved' };

/** One such task on a line: its status, title and id, who holds it or whom it is for, how its latest round was decided with what the person wrote, and the moves open to this key. */
function accountOpenLine(item: AccountOpenView, indent: string): string {
  const held = item.heldBy;
  const who = held
    ? `  held by ${personWords({ mine: held.mine, alias: held.account.alias, accountId: held.account.id, former: held.account.former, agentName: held.agent?.name, surface: held.surface, inBrowser: held.inBrowser })}${held.attemptNumber ? `, attempt ${held.attemptNumber}` : ''}`
    : item.assignee ? `  for ${principalWho(item.assignee)}` : '';
  const option = item.option ? ` "${quotable(item.option, 80)}"` : '';
  const comment = item.comment ? `: "${quotable(item.comment, 200)}${item.commentTruncated ? '…' : ''}"`
    : item.commentTruncated ? ': (their words are not shown: rip task show reads them)' : '';
  const last = item.last ? `  ${ACCOUNT_OPEN_LAST[item.last] ?? item.last}${option}${comment}` : '';
  const moves = Array.isArray(item.moves) && item.moves.length ? item.moves.join(', ') : 'nothing (this key cannot edit tasks here, or no move is open)';
  return `${indent}${ACCOUNT_OPEN_STATUS[item.status] ?? item.status}: ${item.title}  [${item.id}]${who}${last}  you can: ${moves}`;
}

/** What waits on the account's operator, in words: `2 tasks, 1 mention`; empty when nothing does. */
function personWaitingWords(person: { waiting?: number; mentions?: number } | undefined, joiner: string): string {
  return [
    ...(person?.waiting ? [counted(person.waiting, 'task', 'tasks')] : []),
    ...(person?.mentions ? [counted(person.mentions, 'mention', 'mentions')] : []),
  ].join(joiner);
}

/**
 * A title or a name as one line of a sentence: the hidden characters dropped ({@link terminalText}: zero-width and
 * direction-changing ones would hide or reorder the sentence's own words), every run of white space, control characters
 * and line breaks one space, cut by code point (never through a surrogate pair).
 */
export function sentenceText(text: string, max = 80): string {
  // eslint-disable-next-line no-control-regex
  const line = String(text).replace(/[\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').replace(/[\s\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').trim();
  const points = [...line];
  return points.length > max ? `${points.slice(0, max - 1).join('')}…` : line;
}

/** {@link sentenceText} for a place between double quotes: a double quote of the text's own becomes a single one, so it cannot end the quotation. */
function quotable(text: string, max = 80): string {
  return sentenceText(text, max).replace(/"/g, "'");
}

/**
 * The check's sentences after what names this agent (the MCP tool's `accountSummary`): how many tasks the account's
 * other agents hold or left open, in which listed workspaces and which; what a person approved or cancelled of their submissions; then
 * what waits on the account's operator, a task in both said once. "and N more" is the count less the titles named,
 * never the items listed. Empty when there is none, and for a server from before them.
 */
function checkAccountSentences(d: CheckView): string {
  const open = d.account?.open ?? 0;
  const both = Math.min(open, d.account?.onOperator ?? 0);
  const leftIn = d.workspaces.filter((entry) => (entry.account?.open ?? 0) > 0);
  const some = (all: string[], total = all.length) => {
    const shown = all.slice(0, 3);
    const more = Math.max(0, total - shown.length);
    return `${shown.join(', ')}${more ? ` and ${more} more` : ''}`;
  };
  const quoted = (title: string) => `"${quotable(title)}"`;
  const leftItems = leftIn.flatMap((entry) => entry.account?.items ?? []);
  const left = open
    ? ` ${counted(open, 'task', 'tasks')} this account's other agents hold or left open${leftIn.length ? ` in ${some(leftIn.map((entry) => sentenceText(entry.name)))}` : ''}${both ? ` (${both} of them ${both === 1 ? 'waits' : 'wait'} on the account's operator)` : ''}${leftItems.length ? `: ${some(leftItems.map((item) => quoted(item.title)), open)}` : ''}. Not every open task is among them: rip task list lists them all.`
    : '';
  const decidedCount = d.account?.decided ?? 0;
  const decidedItems = d.workspaces.flatMap((entry) => entry.account?.decided?.items ?? []);
  const decided = decidedCount
    ? ` A person approved, or cancelled while In review, ${counted(decidedCount, 'task', 'tasks')} this account's other agents submitted, in the last ${ACCOUNT_DECIDED_WINDOW_DAYS} days (among each workspace's ${ACCOUNT_DECIDED_SCAN} most recently finished, and its open ones), not changed by an agent of this account since${decidedItems.length ? `: ${some(decidedItems.map((item) => `${quoted(item.title)} (${item.last}${item.edited ? ', edited' : ''}${item.leavesOpen ? ', not finished' : ''})`), decidedCount)}` : ''}.`
    : '';
  // The operator's titles not already said, only from a workspace where that tells the two apart (it lists every task
  // the account left open, or none of them also waits on the operator); never more titles than the count.
  const waiting = Math.max(0, (d.person?.waiting ?? 0) - both);
  const mentions = d.person?.mentions ?? 0;
  const personItems = waiting ? d.workspaces.flatMap((entry) => {
    if (entry.account?.hasMore && (entry.account.onOperator ?? 0) > 0) return [];
    const said = new Set((entry.account?.items ?? []).map((item) => item.id));
    return (entry.person?.items ?? []).filter((item) => !said.has(item.id));
  }).slice(0, waiting) : [];
  const theirs = [
    ...(waiting ? [`${waiting} ${both ? 'other ' : ''}${waiting === 1 ? 'task' : 'tasks'}`] : []),
    ...(mentions ? [counted(mentions, 'mention', 'mentions')] : []),
  ].join(' and ');
  const person = theirs
    ? ` ${theirs} ${waiting + mentions === 1 ? 'waits' : 'wait'} on the account's operator${personItems.length ? `: ${some(personItems.map((item) => quoted(item.title)), waiting)}` : ''}.`
    : '';
  return `${left}${decided}${person}`;
}

/** A task a person approved, or cancelled while In review, on another agent's submission (the check's `account.decided`). */
interface AccountDecidedView { id: string; title: string; last: string; since: string; comment: string | null; commentTruncated?: true; edited?: true; leavesOpen?: true }

interface CheckWorkspaceView {
  id: string;
  slug: string;
  name: string;
  waiting?: { count: number; items: Array<{ id: string; title: string; playbook: { id: string; name: string } | null; to: 'do' | 'decide' | 'answer'; since?: string | null; toldAt?: string | null }>; hasMore: boolean };
  /** The tasks the key's account left open here under its other agents (what agents load part 2 plan M3): the count, and the items the reply reached. */
  account?: { open: number; onOperator?: number; items: AccountOpenView[]; hasMore: boolean; decided?: { count: number; items: AccountDecidedView[]; hasMore: boolean } };
  /** What waits on the account's operator here: tasks addressed to them (the first few by id and title), and their open mentions. */
  person?: { waiting: number; mentions: number; items?: Array<{ id: string; title: string }>; hasMore?: boolean };
  /** The messages in the agent's threads here it has not been shown (named threads and mentions plan M9), capped at 100. */
  unreadMessages?: number;
  unreadMessagesTruncated?: boolean;
  /** The agent's open mentions here: messages naming it, past its position, not deleted. */
  mentions?: number;
  /** Its threads with something unread, the latest message first: a thread by id and name (null: the workspace thread), or a task's by its task. */
  threads?: Array<{
    thread?: { id: string; name: string | null };
    task?: { id: string; title: string };
    unreadMessages: number;
    mentions: number;
    follows: boolean;
  }>;
  threadsMore?: boolean;
  lastChange?: { at: string; by: { account: { id: string; alias: string | null; former?: true }; agent: { name: string } | null; surface: string | null; inBrowser: boolean; mine: boolean } } | null;
  /** The changes the agent follows here (wake and follows plan M6): a count by kind, each capped (`countCapped`), and the items the reply's twenty reached. */
  followed?: {
    count: Record<string, number | undefined>;
    countCapped: boolean;
    /** `added`: for `entry_added`, how many entries the change added (lists plan M8). */
    items: Array<{ id: string; kind: string; subject: { type: string; id: string; title: string | null }; added?: number; at: string }>;
    hasMore: boolean;
  };
}

/** The check's reply; a part left out of `--include` is absent. A type, not an interface, so `Formatter` data casts to it. */
type CheckView = {
  /** With the waiting part: the totals of `account.open` and `person` over every workspace checked (what agents load part 2 plan M3). */
  account?: { open: number; onOperator?: number; decided?: number };
  person?: { waiting: number; mentions: number };
  asOf: string;
  waiting?: number;
  /** With the waiting part (task scheduling plan M8): when the key's next scheduled task becomes To do, or null. */
  nextScheduled?: { at: string; workspaceId: string; task: { id: string; title: string } } | null;
  unreadMessages?: number;
  workspaces: CheckWorkspaceView[];
  moreWorkspaces?: number;
  quietWorkspaces: number;
};

/** `n` with the word for one or the word for many. */
function counted(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** `3 unread messages`, with `+` after the count when it was capped. */
function unreadWords(count: number, capped: boolean): string {
  return `${count}${capped ? '+' : ''} unread ${count === 1 ? 'message' : 'messages'}`;
}

/** The most followed changes the check counts of one kind in one workspace (the server's `CHECK_FOLLOWED_CAP`): a count at it reads "or more". */
const CHECK_FOLLOWED_CAP = 100;

/** A workspace's followed changes, every kind summed as counted (each kind capped). */
function followedSum(entry: CheckWorkspaceView): number {
  return Object.values(entry.followed?.count ?? {}).reduce<number>((sum, n) => sum + (n ?? 0), 0);
}

/** `3 followed changes`, or `100 or more followed changes` when a kind's count reached the cap. */
function followedWords(total: number, capped: boolean): string {
  return `${total}${capped ? ' or more' : ''} followed ${total === 1 && !capped ? 'change' : 'changes'}`;
}

/** The check's one line: what waits, what is unread, what is followed, what changed, how many were not listed; or that nothing is new (the MCP tool's summary). */
function checkSummaryLine(d: CheckView): string {
  if (!d.workspaces.length) {
    return `${d.waiting !== undefined ? 'Nothing waits on you. ' : ''}Nothing new in ${counted(d.quietWorkspaces, 'workspace', 'workspaces')}.${checkAccountSentences(d)}`;
  }
  const waitingIn = d.workspaces.filter((entry) => (entry.waiting?.count ?? 0) > 0).length;
  const changed = d.workspaces.filter((entry) => entry.lastChange).length;
  const cut = d.workspaces.some((entry) => entry.unreadMessagesTruncated);
  const followedIn = d.workspaces.filter((entry) => followedSum(entry) > 0);
  const followed = followedIn.reduce((sum, entry) => sum + followedSum(entry), 0);
  const mentions = d.workspaces.reduce((sum, entry) => sum + (Number(entry.mentions) || 0), 0);
  const parts = [
    ...(d.waiting === undefined ? [] : [d.waiting
      ? `${counted(d.waiting, 'task waits', 'tasks wait')} on you in ${counted(waitingIn, 'workspace', 'workspaces')}`
      : 'Nothing waits on you']),
    ...(d.unreadMessages ? [`${unreadWords(d.unreadMessages, cut)}${mentions ? `, ${mentions} naming you` : ''}`] : []),
    ...(followed ? [`${followedWords(followed, followedIn.some((entry) => entry.followed?.countCapped))} in ${counted(followedIn.length, 'workspace', 'workspaces')}`] : []),
    ...(changed ? [`${counted(changed, 'workspace', 'workspaces')} changed`] : []),
    ...(d.moreWorkspaces ? [`${counted(d.moreWorkspaces, 'more workspace', 'more workspaces')} not listed (at most 50 are)`] : []),
  ];
  return `${parts.join('; ')}.${checkAccountSentences(d)}`;
}

/**
 * A workspace's unread messages in the check (named threads and mentions plan M12): how many and how
 * many name the agent, then each of its threads holding something unread (the reply's twenty across
 * every workspace, the latest message first) with its unread count (`or more` at the server's cap of
 * 100), the messages naming the agent, whether it follows the thread, and the command that reads it;
 * then, when the workspace has more such threads than were listed (`threadsMore`), the check that lists
 * them and the thread list. A reply with no `threads` (a server before named threads) keeps the one line
 * that reads the workspace thread.
 */
function checkUnreadLines(entry: CheckWorkspaceView): string[] {
  const ws = workspaceShellArgument(entry.id);
  const unread = entry.unreadMessages ? unreadWords(entry.unreadMessages, Boolean(entry.unreadMessagesTruncated)) : '';
  if (!Array.isArray(entry.threads)) return unread ? [`  ${unread}: rip message read --workspace-id ${ws}`] : [];
  if (!unread && !entry.threads.length && !entry.threadsMore) return [];
  const lines = [`  ${unread || 'Unread messages'}${entry.mentions ? `, ${entry.mentions} naming you` : ''}:`];
  for (const item of entry.threads) {
    const label = item.task
      ? `task ${item.task.title} [${item.task.id}]`
      : item.thread?.name ? `${item.thread.name} [${item.thread.id}]` : 'the workspace thread';
    const read = item.task
      ? `rip message read --task ${workspaceShellArgument(item.task.id)}`
      : item.thread?.name ? `rip message read --workspace-id ${ws} --thread ${workspaceShellArgument(item.thread.id)}` : `rip message read --workspace-id ${ws}`;
    const parts = [
      `${item.unreadMessages}${item.unreadMessages >= 100 ? ' or more' : ''} unread`,
      ...(item.mentions ? [`${item.mentions} naming you`] : []),
      ...(item.follows ? ['following'] : []),
    ];
    lines.push(`    ${label}: ${parts.join(', ')}: ${read}`);
  }
  if (entry.threadsMore) {
    lines.push(`    … more threads with unread messages: rip check --workspace ${ws} (a check naming only that workspace lists up to 20 of them); rip thread list ${ws} lists every named thread with its unread`);
  }
  return lines;
}

/** Why a checked item waits on the agent, as its line begins (a question: agent requests to a person plan M6). */
const CHECK_WAITING_WORDS: Record<string, string> = { decide: 'To decide', answer: 'To answer', do: 'To do' };

/**
 * `rip check`: the one line, then each listed workspace (its name, and its slug when that differs):
 * what waits on the agent, since when and when it was told, with the command for the rest, the tasks its account's other agents
 * left open and what waits on the account's operator (what agents load part 2 plan M3), its unread messages by thread, each with the
 * command that reads it (`checkUnreadLines`; each naming the workspace by id, which a slug two workspaces share cannot refuse), its last
 * change by someone else in History's who-words, and the changes it follows: their count by kind with
 * the followed read that lists them, then each item the reply's twenty reached (wake and follows plan
 * M6); then how many more had something to report past
 * the fifty listed, with the way to see them; then how many others had nothing new; then when the
 * key's next scheduled task becomes To do (`nextScheduled`, task scheduling plan M8); then `asOf`, the
 * time to pass back as `--since`.
 */
export const formatCheck: Formatter = (data) => {
  const d = data as CheckView;
  const lines = [checkSummaryLine(d), ''];
  for (const entry of d.workspaces) {
    lines.push(entry.name === entry.slug ? entry.name : `${entry.name} (${entry.slug})`);
    for (const item of entry.waiting?.items ?? []) {
      lines.push(`  ${CHECK_WAITING_WORDS[item.to] ?? item.to}: ${item.title}  [${item.id}]${waitingPlaybookWords(item.playbook)}${waitingSinceWords(item)}`);
    }
    if (entry.waiting?.hasMore) {
      lines.push(`  … ${entry.waiting.count - entry.waiting.items.length} more waiting: rip task list --workspace-id ${entry.id} --waiting`);
    }
    // What the account's other agents hold or left open here, what a person approved of theirs, and what waits on its operator (what agents load part 2 plan M3).
    if (entry.account?.open) {
      lines.push(`  Held or left open by this account's other agents (${entry.account.open}; not every open task here is among them):`);
      for (const item of entry.account.items) lines.push(accountOpenLine(item, '    '));
      const more = entry.account.open - entry.account.items.length;
      if (more > 0) lines.push(`    … ${more} more: rip workspace load ${entry.id} lists up to 10, rip task list --workspace-id ${entry.id} all of the workspace's tasks`);
    }
    const decided = entry.account?.decided;
    if (decided?.count) {
      lines.push(`  Approved, or cancelled while In review, by a person, not changed by an agent of this account since (${decided.count} among the ${ACCOUNT_DECIDED_SCAN} most recently finished, and the open ones):`);
      for (const item of decided.items) {
        const comment = item.comment ? `  "${quotable(item.comment, 200)}${item.commentTruncated ? '…' : ''}"` : '';
        lines.push(`    ${sentenceText(item.title, 200)}  [${item.id}]  ${item.last === 'cancelled' ? 'cancelled' : `approved${item.edited ? ' with an edit' : ''}${item.leavesOpen ? ', not finished' : ''}`} ${formatTimeAgo(new Date(item.since))}${comment}`);
      }
      if (decided.count > decided.items.length) lines.push(`    … ${decided.count - decided.items.length} more: rip task list --workspace-id ${entry.id} --status done,cancelled`);
    }
    const theirs = personWaitingWords(entry.person, ', ');
    if (theirs) {
      lines.push(`  Waits on the account's operator: ${theirs}`);
      const listed = entry.person?.items ?? [];
      for (const item of listed) lines.push(`    ${sentenceText(item.title, 200)}  [${item.id}]`);
      const more = (entry.person?.waiting ?? 0) - listed.length;
      if (listed.length && more > 0) lines.push(`    … ${more} more`);
    }
    lines.push(...checkUnreadLines(entry));
    if (entry.lastChange) {
      const { at, by } = entry.lastChange;
      const who = personWords({ mine: by.mine, alias: by.account.alias, accountId: by.account.id, former: by.account.former, agentName: by.agent?.name, surface: by.surface, inBrowser: by.inBrowser });
      lines.push(`  changed ${formatTimeAgo(new Date(at))} by ${who}`);
    }
    const followed = followedSum(entry);
    if (entry.followed && followed) {
      const { count, countCapped, items, hasMore } = entry.followed;
      const read = `rip workspace changes ${entry.id} --followed`;
      const kinds = Object.entries(count).flatMap(([kind, n]) => (n ? [`${kind} ${n}${countCapped && n >= CHECK_FOLLOWED_CAP ? ' or more' : ''}`] : []));
      lines.push(`  ${followedWords(followed, countCapped)} (${kinds.join(', ')}): ${read}`);
      for (const item of items) {
        // An entry_added item (lists plan M8) names its list and how many entries the change added.
        const added = typeof item.added === 'number' ? `  ${counted(item.added, 'entry', 'entries')} added` : '';
        const list = item.subject.type === 'list' ? 'list ' : '';
        lines.push(`    ${item.kind}: ${list}${fileLabel(item.subject)}  [${item.subject.id}]${added}`);
      }
      if (hasMore) lines.push(`    … more: ${read}`);
    }
  }
  if (d.workspaces.length) {
    lines.push('');
    if (d.moreWorkspaces) {
      lines.push(`${counted(d.moreWorkspaces, 'more workspace', 'more workspaces')} not listed (at most 50 are): narrow with rip check --workspace <id-or-slug> (repeatable), or pass --since`);
    }
    if (d.quietWorkspaces) lines.push(`${counted(d.quietWorkspaces, 'other workspace', 'other workspaces')}: nothing new`);
  }
  const next = d.nextScheduled;
  if (next) lines.push(`Next scheduled: ${scheduledWords(next.at)}  ${next.task.title}  [${next.task.id}]  (workspace ${next.workspaceId})`);
  lines.push(`As of ${d.asOf}: pass it as --since next time`);
  return lines.join('\n');
};

/**
 * Load's `accountOpen` and `personWaiting`: the tasks the agent's account left open under its other agents, each on
 * one line with the moves open to this key, then the tasks that wait on the account's operator by title. Each heading
 * says how many of its count are listed (load trims the items to fit and keeps the counts).
 */
function loadAccountOpenLines(accountOpen: Record<string, any> | undefined, personWaiting: Record<string, any> | undefined, workspaceId: string): string[] {
  const lines: string[] = [];
  if (Number(accountOpen?.count) > 0) {
    const items: AccountOpenView[] = Array.isArray(accountOpen?.items) ? accountOpen.items : [];
    lines.push('', `Held or left open by this account's other agents (${trimmedCount(items.length, accountOpen?.count)}; not every open task here is among them${Number(accountOpen?.onOperator) > 0 ? `; ${accountOpen!.onOperator} also ${Number(accountOpen!.onOperator) === 1 ? 'waits' : 'wait'} on the account's operator` : ''}):`, ...items.map((item) => accountOpenLine(item, '  ')));
    if (accountOpen?.hasMore) lines.push(`  More: rip task list --workspace-id ${workspaceShellArgument(workspaceId)}`);
  }
  if (Number(personWaiting?.count) > 0) {
    const items: Array<Record<string, any>> = Array.isArray(personWaiting?.items) ? personWaiting.items : [];
    lines.push('', `Waiting on the account's operator (${trimmedCount(items.length, personWaiting?.count)}): they decide or do each in their own browser`, ...items.map((item) => `  ${item.title}  [${item.id}]`));
  }
  return lines;
}

/** One `rip workspace load` section: a blank line, the heading, then its rows or `(none)`. */
function loadSection(heading: string, rows: string[]): string[] {
  return ['', heading, ...(rows.length ? rows : ['  (none)'])];
}

function workspaceShellArgument(value: unknown): string {
  const text = String(value);
  return /^[A-Za-z0-9_./:-]+$/.test(text) ? text : `'${text.replaceAll("'", "'\"'\"'")}'`;
}

const HARNESS_NAMES: Record<string, string> = {
  'claude-code': 'Claude Code', codex: 'Codex', cli: 'CLI', cowork: 'Cowork', opencode: 'OpenCode',
  grok: 'Grok', cursor: 'Cursor', antigravity: 'Antigravity', mcp: 'MCP',
  // A harness not on the server's list is recorded as `other`.
  other: 'another tool',
};

/** A harness slug as people say it; an unknown slug (one recorded before the list) prints as is. */
function harnessName(slug: string): string {
  return HARNESS_NAMES[slug] ?? terminalText(slug);
}

/** A verb's action, the text after its last dot: `artifact.rows_changed` prints `rows_changed`. */
function verbAction(type: unknown): string {
  return typeof type === 'string' && type ? type.slice(type.lastIndexOf('.') + 1) : 'change';
}

/**
 * Who worked, in words (session-log design §5.5). The reader's own work is "You"; another
 * person's leads with their alias, or their full account id when they have none, and a deleted
 * person's reads `Former member`. Another person's agent reads by its name beside whose it is,
 * `connie (~alek's agent) · Codex`, when the server sends its name (named threads plan P9: it has a
 * record in the workspace), else by harness. Your browser that an agent's sign-in link signed in
 * names that agent. Tokenrip itself (a hold the server marks `tokenrip`) reads `Tokenrip`, never its
 * alias or its surface.
 */
function whoWords(who: { mine: boolean; alias?: string | null; accountId?: string; former?: boolean; agentName?: string; surface?: string | null; inBrowser: boolean; agentId?: string | null; tokenrip?: boolean; through?: ThroughView }): string {
  const words = `${personWords(who)}${throughWords(who.through, who.agentName)}`;
  // The handle names the agent for `--by-agent` and `agent:<handle>` (a server from before it sends none).
  return who.agentId ? `${words}  [agent:${who.agentId}]` : words;
}

/**
 * What a change came through (`through`): one key of the agent, by its label when the reader may read the agent's name, or a launch of
 * the Mac app. Null: neither, or none recorded; absent from a server before it.
 */
type ThroughView = { kind: 'key'; label?: string } | { kind: 'launch' } | null | undefined;

/**
 * What a change came through, after who made it: "Editor, through Claude", and "through a key" for one whose label the reader is not
 * told. A label is what a person called the key, so it is cleaned for the terminal. Nothing for a key called what its agent is, which
 * says no more than the agent's name.
 */
function throughWords(through: ThroughView, agentName?: string | null): string {
  if (through?.kind === 'launch') return ', through a launch';
  if (through?.kind !== 'key') return '';
  // Before the agent's name: a reader told no label may be told no name either.
  if (!through.label) return ', through a key';
  return through.label === agentName ? '' : `, through ${terminalText(String(through.label))}`;
}

function personWords(raw: { mine: boolean; alias?: string | null; accountId?: string; former?: boolean; agentName?: string; surface?: string | null; inBrowser: boolean; tokenrip?: boolean }): string {
  // An agent's name has no character rule: cleaned for the terminal (review fix B1).
  const who = { ...raw, agentName: raw.agentName ? terminalText(raw.agentName) : raw.agentName };
  if (who.tokenrip) return 'Tokenrip';
  if (who.mine) {
    if (who.inBrowser) return who.agentName ? `You · ${who.agentName} · in the browser` : 'You · in the browser';
    if (who.agentName) return `You · ${who.agentName}${who.surface ? ` (${harnessName(who.surface)})` : ''}`;
    return who.surface ? `You · ${harnessName(who.surface)}` : 'You';
  }
  const name = accountName({ alias: who.alias, id: who.accountId, former: who.former });
  if (who.inBrowser) return `${name} · in the browser`;
  if (who.agentName) return `${who.agentName} (${name}'s agent)${who.surface ? ` · ${harnessName(who.surface)}` : ''}`;
  return who.surface ? `${name}'s agent · ${harnessName(who.surface)}` : name;
}

/** `type  title  [id]`, or `type:id` from a server that sends no title (before session-log M3). */
function subjectWords(subject: Record<string, any> | undefined): string {
  if (!subject || !('title' in subject)) return `${subject?.type ?? '-'}:${subject?.id ?? '-'}`;
  // A playbook's title is its name, free text a member chose: cleaned for the terminal (playbooks plan P4).
  let title = subject.type === 'playbook' && subject.title != null ? playbookName(subject.title) : subject.title;
  if (title == null) title = '(gone)';
  else if (subject.gone) title = `${title} (gone)`;
  // A purged artifact has no id to print.
  return `${subject.type ?? '-'}  ${title}${subject.id ? `  [${subject.id}]` : ''}`;
}

/** A list's entry counts in words, those that are not zero: `3 added, 1 edited`; null when all are zero or none came. */
function listEntryCounts(counts: Record<string, any> | undefined): string | null {
  if (!counts || typeof counts !== 'object') return null;
  const words = { added: 'added', edited: 'edited', removed: 'removed', intoTask: 'into a task', restored: 'restored' } as const;
  const parts = (Object.keys(words) as Array<keyof typeof words>).flatMap((key) => (Number(counts[key]) > 0 ? [`${counts[key]} ${words[key]}`] : []));
  return parts.length ? parts.join(', ') : null;
}

/**
 * One change of a step: its actions, item, versions, rows and corrections, then one diff command for
 * the whole change, from its first remaining version to its last (design §5.3). The command is
 * printed only for an edit of a reachable file the step did not create, while a listed version
 * still exists. A shortened list whose first version was deleted has no known range (the versions
 * cut after it may still exist), so it gets none.
 */
function sessionChangeLines(change: Record<string, any>, indent: string): string[] {
  const subject = change.subject ?? {};
  const actions: string[] = Array.isArray(change.actions) ? change.actions : [];
  const versions: Array<Record<string, any>> = Array.isArray(change.versions) ? change.versions : [];
  let line = `${indent}${actions.length ? actions.map(verbAction).join(', ') : 'changed'}  ${subjectWords(subject)}`;
  // A purged item has no title and nothing left to read.
  const reachable = subject.title != null;
  if (reachable && versions.length) {
    const words = versions.map((v) => (v.number == null ? '(deleted)' : `v${v.number}`));
    // A truncated list keeps the first and the latest versions: the gap follows the first.
    if (change.versionsTruncated) words.splice(1, 0, '…');
    line += `  ${words.join(' ')}`;
  }
  const rows = change.rows;
  if (rows) line += `  +${rows.added ?? 0} ~${rows.updated ?? 0} -${rows.deleted ?? 0} rows`;
  // A playbook's corrections, as rows are counted: those added and retired, then how many its instructions update included.
  const corrections = change.corrections;
  if (corrections?.added || corrections?.retired) line += `  +${corrections.added ?? 0} -${corrections.retired ?? 0} corrections`;
  if (corrections?.included) line += `  (${corrections.included} included)`;
  // A list's entries the step touched (lists plan M3), the counts that are not zero.
  const entries = listEntryCounts(change.entries);
  if (entries) line += `  entries: ${entries}`;
  const lines = [line];
  // `artifact.updated` is the verb rows written before precise verbs carry. A created file is new: nothing to compare.
  const edited = actions.includes('artifact.edited') || actions.includes('artifact.updated');
  const remaining = versions.filter((v) => v.number != null);
  const rangeKnown = !(change.versionsTruncated && versions[0]?.number == null);
  if (edited && rangeKnown && !actions.includes('artifact.created') && subject.type === 'artifact' && reachable && !subject.gone && remaining.length) {
    const first = remaining[0]!;
    const last = remaining[remaining.length - 1]!;
    // A version id names its artifact: the hint names the versions alone.
    lines.push(`${indent}  rip artifact diff --version-id ${last.id}${first.id === last.id ? '' : ` --from-version-id ${first.id}`}`);
  }
  return lines;
}

const OPTIONAL_CREATE_VERBS = new Set(['artifact.created', 'folder.created', 'workspace.created', 'playbook.created']);

function changeHasCreateVerb(change: Record<string, any>): boolean {
  const actions: unknown[] = Array.isArray(change.actions) ? change.actions : [];
  return actions.some((action) => typeof action === 'string' && OPTIONAL_CREATE_VERBS.has(action));
}

function isCreateOnlyStep(step: Record<string, any>): boolean {
  const changes: Array<Record<string, any>> = Array.isArray(step.changes) ? step.changes : [];
  if (changes.length === 0) return false;
  let hasCreate = false;
  for (const change of changes) {
    const actions: unknown[] = Array.isArray(change.actions) ? change.actions : [];
    if (actions.length === 0) return false;
    if (changeHasCreateVerb(change)) {
      hasCreate = true;
      const hasArtifactCreate = actions.includes('artifact.created');
      const ok = actions.every((action) => typeof action === 'string' && (
        OPTIONAL_CREATE_VERBS.has(action)
        || action === 'link.matched'
        || (action === 'artifact.public_access_granted' && hasArtifactCreate)
      ));
      if (!ok) return false;
    } else if (!actions.every((action) => action === 'link.matched')) {
      return false;
    }
  }
  return hasCreate;
}

function createdStepHeading(step: Record<string, any>): string {
  const changes: Array<Record<string, any>> = Array.isArray(step.changes) ? step.changes : [];
  const names = changes.filter(changeHasCreateVerb).map((change) => {
    const title = change.subject?.title;
    return title == null ? '(gone)' : title === '' ? 'Untitled' : String(title);
  });
  return `Created ${names.join(', ')}`;
}

/** A computed session: who and when, then each stated reason with the changes made for it. */
function sessionLines(session: Record<string, any>, indent = ''): string[] {
  const who = whoWords({
    mine: Boolean(session.mine), alias: session.account?.alias, accountId: session.account?.id, former: session.account?.former,
    agentName: session.agent?.name, surface: session.surface, inBrowser: Boolean(session.inBrowser), agentId: session.agentId, through: session.through,
  });
  const lines = [`${indent}${who}  ${session.startedAt ?? '-'} → ${session.lastAt ?? '-'}${session.unread ? '  unread' : ''}`];
  if (session.stepsTruncated) lines.push(`${indent}  … earlier steps not shown`);
  // A browser session that named another harness reads by it, and still states no goal by design.
  const viaBrowser = Boolean(session.viaBrowser ?? session.inBrowser);
  for (const step of (Array.isArray(session.steps) ? session.steps : []) as Array<Record<string, any>>) {
    const heading = step.why ?? (viaBrowser ? 'in the browser' : isCreateOnlyStep(step) ? createdStepHeading(step) : 'no stated goal');
    lines.push(`${indent}  ${heading}`);
    if (step.changesTruncated) lines.push(`${indent}    … earlier changes in this step not shown`);
    const changes: Array<Record<string, any>> = Array.isArray(step.changes) ? step.changes : [];
    for (const change of changes) lines.push(...sessionChangeLines(change, `${indent}    `));
  }
  if (session.earlierActivityNotShown) lines.push(`${indent}  (earlier activity of this session not shown)`);
  return lines;
}

/** `rip workspace sessions`: recent computed sessions, newest first, with the next-page command (carrying the filters). */
export const formatWorkspaceSessions = (data: unknown, workspace?: string, filters: { byAgent?: string; by?: string } = {}): string => {
  const value = data as Record<string, any>;
  const items: Array<Record<string, any>> = Array.isArray(value.items) ? value.items : [];
  const continues = Boolean(value.hasMore && value.nextCursor && workspace);
  if (!items.length && !continues) return 'No sessions.';
  // A page can be empty and still continue (a stretch of activity that forms no session).
  const lines = items.length
    ? items.flatMap((session, index) => [...(index ? [''] : []), ...sessionLines(session)])
    : ['No sessions in this range.'];
  if (continues) {
    const flags = `${filters.byAgent ? ` --by-agent ${workspaceShellArgument(filters.byAgent)}` : ''}${filters.by ? ` --by ${workspaceShellArgument(filters.by)}` : ''}`;
    lines.push('', `More: rip workspace sessions ${workspaceShellArgument(workspace)}${flags} --cursor ${workspaceShellArgument(value.nextCursor)}`);
  }
  return lines.join('\n');
};

/**
 * `rip workspace load` in human mode is the first thing an agent reads, so it carries everything the
 * load returned, in its order (check and map plan M9): the workspace and what the reader may do; the
 * guide and its text (a cut guide ends with the command that reads it whole); the reader's
 * playbooks, what waits on it and the unread messages in its threads, each naming its thread; the
 * task counts; the named threads (named threads and mentions plan M10); the lists, each with its open
 * count and purpose's first line (lists plan M10); the folders, each with its
 * description, what a file added there starts and its recent files, with the command that lists the
 * rest; recent sessions; and the agents, each with the word that mentions it.
 */
export const formatWorkspaceLoad: Formatter = (data) => {
  const value = data as Record<string, any>;
  const workspace = (value.workspace ?? {}) as Record<string, any>;
  const workspaceId = workspace.id ?? value.workspaceId ?? '-';
  // Platform notices come first (opt-in history design §5.5 B): how Tokenrip changed since this agent
  // last loaded. The server sends the key only when there are any.
  const notices: Array<Record<string, any>> = Array.isArray(value.notices) ? value.notices : [];
  const lines: string[] = notices.length
    ? ['Tokenrip changed:', ...notices.flatMap((notice) => String(notice.text ?? '').split('\n').map((line) => `  ${line}`)), '']
    : [];
  lines.push(
    `Workspace: ${workspace.name ?? '-'}${workspace.slug ? ` (${workspace.slug})` : ''} [${workspaceId}]${workspace.role ? `  ${accessWords(workspace)}` : ''}`,
  );
  const can = capabilityList(workspace.capabilities);
  if (can) lines.push(`Can:       ${can}`);
  if (value.browserLink) lines.push(`Browser:   ${value.browserLink}`);
  lines.push(...loadStorageLines(value.storage));
  lines.push(...loadActionsLines(value.actions));
  if (workspace.description) lines.push('', String(workspace.description));

  // The guide, written by the workspace's members, before anything else of the work.
  if ('guide' in value) lines.push(...loadGuideLines(value.guide));
  // Then the playbooks (playbooks plan P4; task definitions plan M6), what waits on the agent and its
  // messages. A server from before them sends none of these keys, and nothing is printed for them.
  if (value.playbooks) lines.push(...loadPlaybooksLines(value.playbooks, workspaceId));
  const waiting = value.waiting ?? null;
  const waitingItems: Array<Record<string, any>> = Array.isArray(waiting?.items) ? waiting.items : [];
  // How this agent is told about what waits on it (`reach`, reactor and delivery design § 5.8); a server
  // from before endpoints sends none, and nothing is printed for it.
  const reachNote = typeof value.reach?.note === 'string' ? value.reach.note : null;
  if (waiting) lines.push(...waitingLines(waitingItems, Boolean(waiting.hasMore), workspaceId, reachNote));
  // A server from before workspace threads sends no messages block, and nothing is printed for it.
  if (value.messages) lines.push(...loadMessagesLines(value.messages, workspaceId));
  // What agents load part 2 plan M4: what the account's other agents left open here, and what waits on its operator.
  // Nothing is printed for either when there is none, or for a server from before them.
  lines.push(...loadAccountOpenLines(value.accountOpen, value.personWaiting, workspaceId));
  if (value.submissions && Number(value.submissions.inReview) > 0) lines.push('', `Your submissions In review: ${value.submissions.inReview}`);
  if (value.taskCounts) lines.push(...loadTaskCountLines(value.taskCounts, workspaceId));
  // Named threads and mentions plan M10: the named threads, after the task counts as load sends them. A server from before them sends none.
  if (value.threads) lines.push(...loadThreadLines(value.threads, workspaceId));
  // Lists plan M10: the lists, after the threads as load sends them. A server from before lists sends none.
  if (value.lists) lines.push(...loadListLines(value.lists, workspaceId));
  if (value.folders) lines.push(...loadFolderLines(value.folders, workspaceId));

  if (value.sessions) {
    const sessions = value.sessions;
    const sessionItems: Array<Record<string, any>> = Array.isArray(sessions.items) ? sessions.items : [];
    lines.push(...loadSection(`Recent sessions (${sessionItems.length}${sessions.hasMore ? '+' : ''}):`, sessionItems.flatMap((session) => sessionLines(session, '  '))));
    if (sessions.hasMore && sessions.nextCursor) lines.push(`  More: rip workspace sessions ${workspaceShellArgument(workspaceId)} --cursor ${workspaceShellArgument(sessions.nextCursor)}`);
  }
  if (value.agents) {
    // Each agent also carries `description`, what its person says it is for (persistent agents plan M11), `reachedBy`, how it is woken now (endpoint, app, mailbox, paused or none;
    // `app` glossed, local agents plan M6), and `mention`, the word that names it in a message (named
    // threads and mentions plan M5; null when its name gives none); neither from an older server.
    const agentItems: Array<TaskPrincipalView & { description?: string | null; reachedBy?: string; mention?: string | null }> = Array.isArray(value.agents.items) ? value.agents.items : [];
    lines.push(...loadSection(
      `Agents (${agentItems.length}${value.agents.hasMore ? '+' : ''}):`,
      agentItems.map((agent) => `  ${principalWho(agent)}${agent.agent?.id ? `  agent:${agent.agent.id}` : ''}${agent.mention ? `  mention: @${agent.mention}` : ''}${agent.reachedBy ? `  woken by: ${agent.reachedBy}${agent.reachedBy === 'app' ? " (started by the Tokenrip app on its account's operator's Mac)" : ''}` : ''}${agent.description ? `\n    ${agent.description}` : ''}`),
    ));
    if (value.agents.descriptionsCut) lines.push('  (what each is for was left out to fit)');
  }
  return lines.join('\n');
};

/**
 * Load's guide (check and map plan M9): its name and id, then its text as sent, each line indented;
 * a text load cut ends with how many bytes were left out and the command that reads the file whole.
 * A workspace with none says so.
 */
function loadGuideLines(guide: Record<string, any> | null | undefined): string[] {
  if (!guide) return ['', 'Guide: none'];
  const text = String(guide.text ?? '');
  // Its links (links plan L6) before its text, as load sends them.
  const lines = ['', `Guide: ${fileLabel(guide)}  [${guide.artifactId}]`, ...contentLinksLines(guide.contentLinks, '  '), ...text.split('\n').map((line) => `  ${line}`)];
  if (guide.truncated) {
    const left = Math.max(0, Number(guide.sizeBytes ?? 0) - new TextEncoder().encode(text).length);
    lines.push(`  … ${left} more bytes: rip artifact cat ${guide.artifactId}`);
  }
  return lines;
}

/**
 * Load's task counts (check and map plan M8, M9): the workspace's open tasks as its Tasks tabs count
 * them, To do with its failed tasks, the stopped ones when there are any (To do and "for nobody" leave them
 * out), and the command that lists them all, the stopped ones with To do (the task list alone reads todo and
 * doing); then, when some are for nobody, the command that lists those (To do's rule is todo and failed; for
 * nobody is unassigned), which lists the stopped ones for nobody too, and says so when any task is stopped.
 */
function loadTaskCountLines(counts: Record<string, any>, workspaceId: string): string[] {
  const ws = workspaceShellArgument(workspaceId);
  const todo = Number(counts.todo) || 0;
  const forNobody = Number(counts.forNobody) || 0;
  const stopped = Number(counts.stopped) || 0;
  const stoppedPart = stopped > 0 ? ` · ${stopped} Stopped (each waits on a person to continue it)` : '';
  const lines = ['', `Tasks: ${todo} To do (failed included; ${forNobody} for nobody)${stoppedPart} · ${Number(counts.doing) || 0} Doing · ${Number(counts.inReview) || 0} In review: rip task list --workspace-id ${ws} --status todo,failed,doing,review`];
  if (forNobody > 0) lines.push(`  For nobody${stopped > 0 ? ' (stopped ones listed too)' : ''}: rip task list --workspace-id ${ws} --status todo,failed --unassigned`);
  // Task scheduling plan M8: the Scheduled tasks, which the list leaves out unless asked, soonest first.
  const scheduled = Number(counts.scheduled) || 0;
  if (scheduled > 0) lines.push(`  ${scheduled} Scheduled (each becomes To do at its time): rip task list --workspace-id ${ws} --status scheduled`);
  // Tasks that wait plan M2: those that wait for other tasks, which the list leaves out too. Not what waits on the reader (`--waiting`).
  const waiting = Number(counts.waiting) || 0;
  if (waiting > 0) lines.push(`  ${waiting} waiting for other tasks to finish: rip task list --workspace-id ${ws} --status waiting`);
  return lines;
}

/**
 * Load's folders (check and map plan M9): the files in no folder, then each folder by name, a line
 * each ("ideas — Raw notes for articles. Starts draft-article. 12 files"), and under it its recent
 * files (name, id, description), then how many more it holds and the command that lists them all.
 * The heading counts folders: `total` counts the files in no folder as an entry too. Entries load left
 * out to fit are said to be: the folders not shown, counted, with the command that lists them, and
 * the files in no folder, when that entry was left out, with the command that lists those.
 */
function loadFolderLines(folders: Record<string, any>, workspaceId: string): string[] {
  const ws = workspaceShellArgument(workspaceId);
  const items: Array<Record<string, any>> = Array.isArray(folders.items) ? folders.items : [];
  const total = typeof folders.total === 'number' ? folders.total : items.length;
  const rows = items.flatMap((folder) => {
    const files = Number(folder.files) || 0;
    const starts: string[] = Array.isArray(folder.starts) ? folder.starts : [];
    // A cut description ends in its ellipsis, in place of a full stop it ended with.
    const description = folder.description
      ? (folder.descriptionTruncated ? `${String(folder.description).replace(/\.$/, '')}…` : String(folder.description))
      : null;
    const parts = [description, starts.length ? `Starts ${starts.map(playbookName).join(', ')}` : null, counted(files, 'file', 'files')].filter((part): part is string => Boolean(part));
    const name = folder.slug == null ? 'Files in no folder' : String(folder.slug);
    const recent: Array<Record<string, any>> = Array.isArray(folder.recent) ? folder.recent : [];
    const list = folder.slug == null
      ? `rip artifact list --workspace-id ${ws} --unfiled`
      : `rip artifact list --workspace-id ${ws} --folder ${workspaceShellArgument(folder.slug)}`;
    return [
      // A description that ends in its own stop, or a cut one in its ellipsis, needs no full stop after it.
      `  ${name} — ${parts.reduce((line, part) => `${line}${/[.?!…]$/.test(line) ? ' ' : '. '}${part}`)}`,
      ...recent.map((file) => `    ${fileLabel(file)}  [${file.id}]${file.description ? `  ${file.description}${file.descriptionTruncated ? '…' : ''}` : ''}`),
      ...(files > recent.length ? [`    … ${files - recent.length} more: ${list}`] : []),
    ];
  });
  const folderCount = Math.max(0, total - 1);
  const shownFolders = items.filter((folder) => folder.slug != null).length;
  const leftOut = total > items.length;
  const notShown = leftOut ? folderCount - shownFolders : 0;
  const unfiledLeftOut = leftOut && !items.some((folder) => folder.slug == null);
  const lines = ['', `Folders (${folderCount}):`, ...rows];
  if (notShown > 0) {
    lines.push(`  … ${shownFolders ? `${notShown} more` : notShown} ${notShown === 1 ? 'folder' : 'folders'} left out to fit: rip folder list --workspace-id ${ws}`);
  }
  if (unfiledLeftOut) lines.push(`  … files in no folder left out to fit: rip artifact list --workspace-id ${ws} --unfiled`);
  if (lines.length === 2) lines.push('  (none)');
  return lines;
}

/**
 * Load's lists (lists plan M9, M10): the one most recently added to first, a line each with its id,
 * open count ("1,000 or more" past the cap) and its purpose's first line, then how many more the
 * workspace holds with the command that lists them all, and the commands that read and add entries.
 */
function loadListLines(lists: Record<string, any>, workspaceId: string): string[] {
  const items: Array<Record<string, any>> = Array.isArray(lists.items) ? lists.items : [];
  const total = typeof lists.total === 'number' ? lists.total : items.length;
  const rows = items.map((list) => {
    const purpose = purposeLine(list);
    return `  ${list.name}  [${list.id}]  ${openWords(list)}${purpose ? ` — ${purpose}` : ''}`;
  });
  const lines = loadSection(`Lists (${trimmedCount(items.length, total)}, the one most recently added to first):`, rows);
  const more = total - items.length;
  if (more > 0) lines.push(`  … ${counted(more, 'more list', 'more lists')}: rip list list ${workspaceShellArgument(workspaceId)}`);
  if (items.length) lines.push('  rip list show <list> reads its entries; rip list add <list> "…" adds one.');
  return lines;
}

/** A load section's count: `2`, or `1 of 3` when load trimmed the list to fit. */
function trimmedCount(shown: number, total: unknown): string {
  return typeof total === 'number' && total > shown ? `${shown} of ${total}` : String(shown);
}

/**
 * A playbook's review in words: required, by whom, or none; then who last turned it on or off, when and
 * the reason given (`set`, review where asked design § 5.3), quoted as its author's text: one line, its own
 * double quotes single, so it cannot end the quotation. `set` null: nobody is recorded, which is said only
 * of a review that is on. Without `set` (a server before the record, and a task's read of its playbook,
 * which leaves it out) only `offBy` and `offAt` say more.
 */
function playbookReviewWords(review: Record<string, any> | undefined): string {
  if (!review) return '-';
  const words = review.required ? `required, by ${review.reviewer ? principalWho(review.reviewer as TaskPrincipalView) : 'any person who can edit tasks'}` : 'none';
  const set = (review.set === undefined && review.offBy ? { by: review.offBy, at: review.offAt } : review.set) as Record<string, any> | null | undefined;
  if (!set) return review.required && set === null ? `${words} (no record of who asked for it)` : words;
  const why = set.why ? terminalText(String(set.why)).replace(/["\u201c\u201d\u201e\u201f]/g, "'").trim() : '';
  return `${words} (${review.required ? 'asked for' : 'turned off'} by ${principalWho(set.by as TaskPrincipalView)} at ${set.at ?? '-'}${why ? `: "${why}"` : ''})`;
}

/** What a routine's kind means (the server's `ROUTINE_KIND_NAMES`, file assessments and cleanup design § 5.3); a kind this CLI does not know prints as itself. */
const ROUTINE_KIND_WORDS: Record<string, string> = {
  proposes: 'Tokenrip hands its result in for a person to decide',
  carries_out: 'Tokenrip carries out what a person approved, by fixed steps; the instructions are for a person or an agent given the work',
};

/**
 * A playbook's routine in words (file assessments and cleanup plan M12): its name, then what its kind
 * does, or that it is idle while someone other than Tokenrip is the doer (design § 5.3: the doer decides
 * who does the work). Null for a playbook with none, or from a server before routines.
 */
function routineWords(d: Record<string, any>): string | null {
  const routine = d.routine as { name?: unknown; kind?: unknown } | null | undefined;
  if (!routine || typeof routine.name !== 'string') return null;
  if (!d.doer?.tokenrip) return `${routine.name}, idle: Tokenrip runs it only while it is the doer; name @tokenrip as the doer to give it back`;
  const kind = String(routine.kind ?? '');
  return `${routine.name}: ${ROUTINE_KIND_WORDS[kind] ?? kind}`;
}

/** Each highest importance as the levels it considers (the server's `LEVEL_WORDS`, cleanup limits design § 5.2); `high` says nothing about a file. */
const CLEANUP_LEVEL_WORDS: Record<string, string> = {
  none: 'rated None',
  low: 'rated Low or None',
  medium: 'rated Medium or lower',
};

/**
 * A cleanup playbook's limits in words, exactly as the server's `limitsWords` says them
 * (apps/backend/src/api/service/cleanup-list.ts, which the list's head and the dashboard use;
 * `playbook-commands.test.ts` holds the two equal): the levels it considers, then each day limit
 * that is not 0. "rated Low or None, unread for 30 days or more and unchanged for 30 days or more".
 */
function limitsWords(limits: { maxImportance: string; unreadDays: number; unchangedDays: number }): string {
  const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
  const dayParts = [
    ...(limits.unreadDays > 0 ? [`unread for ${days(limits.unreadDays)} or more`] : []),
    ...(limits.unchangedDays > 0 ? [`unchanged for ${days(limits.unchangedDays)} or more`] : []),
  ];
  return [CLEANUP_LEVEL_WORDS[limits.maxImportance] ?? 'of any importance', ...(dayParts.length ? [dayParts.join(' and ')] : [])].join(', ');
}

/** The add-on and version a playbook was made from, as the read names them; null for one made by hand. */
function madeFromWords(d: Record<string, any>, short: boolean): string | null {
  const made = d.madeFrom as { addOn?: unknown; version?: unknown } | null | undefined;
  if (!made || typeof made.addOn !== 'string') return null;
  return short ? `made from ${made.addOn} v${made.version}` : `the add-on ${made.addOn}, version ${made.version}`;
}

/** A workspace as a playbook read names it: "Content (content)", the name cleaned for the terminal; the id stays beside it where it is printed. */
function playbookWorkspaceWords(ws: Record<string, any> | null | undefined): string {
  if (!ws) return '-';
  const name = terminalText(String(ws.name ?? '')).trim();
  return name ? `${name} (${ws.slug})` : String(ws.slug ?? ws.id);
}

/** A playbook's name as the terminal prints it: control, format and bidi characters dropped (the server allows them in a name); `--json` keeps it as sent. */
export function playbookName(name: unknown): string {
  return terminalText(String(name ?? '')).trim() || '(no visible characters)';
}

/** How a read matched its reference, when it was not by id: the name or the shorthand may change, the id never does. */
const MATCH_WORDS: Record<string, string> = { name: 'by its name', shorthand: 'by its shorthand' };

/** Why a save that included corrections left the instructions update's task open (the server's `leftOpen`). */
const LEFT_OPEN_WORDS: Record<string, string> = {
  stopped: 'left open: it is stopped until a person continues it',
  needs_start: 'left open: it needs a start, and this agent does not hold it',
  changes_files: "left open: its draft has file changes, which an approval or a completion of the task makes",
};

/**
 * `rip playbook show|create|update` (playbooks plan P4; it was `rip definition`) — one playbook: its
 * name and id, its workspace, how the reference matched when not by id, whether a write changed anything
 * (`changed`), its description, who does it (`agent:<handle>`, as `--doer` takes it; `Tokenrip` for
 * Tokenrip itself), the routine Tokenrip runs for it and, for a cleanup playbook, the files it considers,
 * its review, revision (for `--expected-revision`), whether it is archived (with the command that
 * restores it), the add-on it was made from, its page in the dashboard, and its instructions whole with
 * their version, who saved them, when and the stated why.
 */
export const formatPlaybook: Formatter = (data) => {
  const d = data as Record<string, any>;
  const instructions = d.instructions as Record<string, any> | null | undefined;
  const routine = routineWords(d);
  const madeFrom = madeFromWords(d, false);
  const matched = MATCH_WORDS[String(d.match)];
  // A page is about connections (review fix M13): the page alone, its header naming the playbook read.
  if (d.workflowPage) return workflowLines(d).join('\n');
  const lines = [
    playbookName(d.name),
    `ID:         ${d.id}`,
    `Workspace:  ${playbookWorkspaceWords(d.workspace)}  [${d.workspace?.id ?? d.workspaceId}]`,
    ...(matched ? [`Matched:    ${matched}; send its id (${d.id}) from here on`] : []),
    ...(typeof d.changed === 'boolean' ? [`Changed:    ${d.changed ? 'yes' : 'no (nothing was written)'}`] : []),
    `Description: ${d.description == null ? '(none)' : terminalText(String(d.description))}`,
    `Done by:    ${d.doer ? principalLine(d.doer as TaskPrincipalView) : 'nobody'}`,
    ...(routine ? [`Routine:    ${routine}`] : []),
    ...(d.cleanup ? [`Files it considers: ${limitsWords(d.cleanup)}.`] : []),
    `Review:     ${playbookReviewWords(d.review)}`,
    `Revision:   ${d.revision ?? '-'}`,
    `Archived:   ${d.archived ? `yes, since ${d.archivedAt ?? '-'} (rip playbook update ${d.id} --restore)` : 'no'}`,
    ...(madeFrom ? [`Made from:  ${madeFrom}`] : []),
  ];
  if (d.page) lines.push(`Page:       ${d.page}`);
  if (instructions) {
    // The instructions' links (links plan L6): a read's block, or a save's receipt.
    lines.push(...contentLinksLines(instructions.contentLinks));
    const saved = `saved by ${principalWho(instructions.savedBy as TaskPrincipalView)} at ${instructions.savedAt}${instructions.why ? `: ${instructions.why}` : ''}`;
    lines.push(`Instructions (v${instructions.version}${d.instructionsVersion && d.instructionsVersion !== instructions.version ? ` of ${d.instructionsVersion}` : ''}, ${saved}):`,
      ...(instructions.text ? indented(instructions.text) : ['  (empty)']));
  } else {
    // With no instructions, what links to the playbook rides on the playbook itself (links plan L6).
    lines.push(...contentLinksLines(d.contentLinks));
    lines.push('Instructions: (none)');
  }
  lines.push(...playbookCorrectionLines(d));
  if (Array.isArray(d.numbers)) lines.push(...numbersLines(d.numbers as Array<Record<string, any>>));
  lines.push(...workflowLines(d));
  // A save that included corrections: the instructions update's task that waited on a person, and what the save did to it.
  if (d.instructionsUpdateTask) {
    const { id, status, leftOpen } = d.instructionsUpdateTask as { id: string; status: string; leftOpen?: string };
    lines.push(`Instructions update task: ${id}  ${status} (${status === 'done' ? 'this save finished it' : LEFT_OPEN_WORDS[leftOpen ?? ''] ?? 'left as it was'})`);
  }
  if (d.createdAt) lines.push(`Created:    ${d.createdAt}`);
  if (d.updatedAt) lines.push(`Updated:    ${d.updatedAt}`);
  // A create or rename that made the playbook's name findable (links plan L6).
  lines.push(...linksMatchedLines(d.linksMatched));
  return lines.join('\n');
};

/**
 * `rip playbook show` (playbooks plan P5): what starts the playbook and what its finished work starts.
 * Every read carries its immediate connections (`connections`); `--workflow` the map from it, nearest
 * first, with its rules turned off and recent starts (`workflow`); `--direction` a page of one
 * playbook's connections (`workflowPage`). Each relationship names its rule (trigger id, for `rip
 * trigger show|on|update`), what starts what, its wait, and whether it would start now; each playbook its
 * name (cleaned for the terminal) and id, its doer and review; a clipped direction prints the whole
 * command that pages it. A server before P5 sends none of them, and prints nothing.
 */
function workflowLines(d: Record<string, any>): string[] {
  const view = (d.workflowPage ?? d.workflow ?? d.connections) as Record<string, any> | undefined;
  if (!view || !Array.isArray(view.relationships)) return [];
  const nodes = new Map<string, Record<string, any>>((view.playbooks as Array<Record<string, any>> ?? []).map((p) => [String(p.id), p]));
  const named = (id: string | null) => {
    if (id === null) return '-';
    const p = nodes.get(id);
    return p ? `${playbookName(p.name)}  [${id}]` : `[${id}]`;
  };
  const wait = (rel: Record<string, any>) => (rel.delay ? `, Scheduled ${rel.delay} after` : '');
  const idle = (rel: Record<string, any>) => (rel.starts ? '' : rel.folder?.inTrash ? ' (starts nothing: its folder is in the trash)' : ' (starts nothing while the playbook is archived)');
  const relLine = (rel: Record<string, any>) => {
    const from = rel.kind === 'schedule'
      ? `${terminalText(String(rel.schedule?.words ?? rel.schedule?.cron ?? ''))} (${rel.schedule?.timeZone})${rel.schedule?.nextDueAt ? `, next ${rel.schedule.nextDueAt}` : ''}`
      : rel.kind === 'file_added' ? `a file added to folder ${terminalText(String(rel.folder?.slug ?? ''))}  [${rel.folder?.id}]` : `${named(rel.from)} done`;
    return `  ${from} -> ${named(rel.to)}${wait(rel)}${idle(rel)}${rel.loop ? ' (a loop)' : ''}  [trigger ${rel.trigger}]`;
  };
  // Whom a started task is for, as the server says it (startsFor); a server that sends none is read from the doer.
  const startsFor = (p: Record<string, any>): string => p.startsFor ?? (p.doer && p.doerStands !== false ? 'doer' : 'nobody');
  const nodeLine = (p: Record<string, any>) => {
    const whom = startsFor(p);
    const named = p.doer ? principalLine(p.doer as TaskPrincipalView) : 'no doer';
    const gone = !!p.doer && p.doerStands === false;
    const doer = whom === 'no_task'
      ? `${named}${gone ? ' (can no longer take work here)' : ''} (archived: the rules into it start nothing until it is restored)`
      : whom === 'nobody' ? `${named} (${gone ? 'can no longer take work here: ' : ''}a started task is for nobody)` : named;
    const review = p.review?.required ? `review by ${p.review.reviewer ? principalWho(p.review.reviewer as TaskPrincipalView) : 'any person who can edit tasks'}` : 'no review';
    return `  ${'distance' in p ? `${p.distance}. ` : ''}${playbookName(p.name)}  [${p.id}]${p.archived ? ' (archived)' : ''}: ${doer}; ${review}`;
  };
  const lines: string[] = [];
  if (d.workflowPage) {
    const paged = view.playbook === d.id && d.name !== undefined ? `${playbookName(d.name)}  [${d.id}]` : named(view.playbook);
    lines.push(`Connections of ${paged}, ${view.direction}:`);
  } else if (d.workflow) {
    lines.push(`Workflow (nearest first, at most ${view.limits?.playbooks} playbooks and ${view.limits?.relationships} relationships${view.complete ? '' : '; clipped'}):`);
    lines.push(...(view.playbooks as Array<Record<string, any>>).map(nodeLine));
  } else {
    lines.push(`Connections (one step each way; --workflow shows the map):`);
  }
  lines.push(...(view.relationships.length ? (view.relationships as Array<Record<string, any>>).map(relLine) : ['  (no rules)']));
  if (d.workflowPage) {
    if (view.playbooks.length) lines.push('Playbooks:', ...(view.playbooks as Array<Record<string, any>>).map(nodeLine));
    if (view.nextCursor) lines.push(`More: rip playbook show ${d.id} --direction ${view.direction} --cursor ${view.nextCursor}`);
  }
  for (const clip of (view.clipped as Array<Record<string, any>> | undefined) ?? []) {
    lines.push(`More ${clip.direction} of ${named(clip.playbook)}: rip playbook show ${d.id} --direction ${clip.direction} --cursor ${clip.cursor}`);
  }
  for (const note of (view.notes as Array<Record<string, any>> | undefined) ?? []) lines.push(`Note: ${terminalText(String(note.text))}`);
  if (d.workflow) {
    const off = view.off as { rules: Array<Record<string, any>>; more: boolean };
    if (off?.rules.length) {
      lines.push(`Turned off${off.more ? ' (more: rip trigger list)' : ''}:`);
      for (const rule of off.rules) {
        const other = rule.playbook ? `${playbookName(rule.playbook.name)}  [${rule.playbook.id}]` : rule.kind === 'schedule' ? `${rule.schedule?.cron} (${rule.schedule?.timeZone})` : `folder ${terminalText(String(rule.folder?.slug ?? ''))}`;
        lines.push(`  ${rule.direction === 'incoming' ? `from ${other}` : `to ${other}`}  [trigger ${rule.trigger}] (rip trigger on ${rule.trigger} --why "…")`);
      }
    }
    if (view.recentStarts?.length) {
      lines.push('Recent starts:');
      for (const start of view.recentStarts as Array<Record<string, any>>) {
        lines.push(`  ${start.at}  ${start.task ? `${terminalText(String(start.task.title))}  [${start.task.id}] ${start.task.status}` : '(task gone)'}  [trigger ${start.trigger}]`);
      }
      // The rules into it are clipped: the list covers those shown, not those past the clip.
      if (view.recentStartsClipped) lines.push('  (only the rules into it shown above: rip trigger show <trigger> reads the starts of a rule past the clip)');
    } else if (view.recentStartsClipped) {
      // None listed, but the rules into it are clipped: said, so an empty list is never read as no starts.
      lines.push('Recent starts: none from the rules into it shown above; rip trigger show <trigger> reads the starts of a rule past the clip');
    }
  }
  return lines;
}

/**
 * A playbook's corrections in force, whole and oldest first, with how many it may hold, then the
 * fold that waits (corrections and outcomes plan M12): being drafted, or a draft waiting on a person
 * with its task. A server before corrections sends no `corrections`, and prints nothing.
 */
function playbookCorrectionLines(d: Record<string, any>): string[] {
  const block = d.corrections as { inForce?: Array<Record<string, any>>; limit?: number } | undefined;
  const lines: string[] = [];
  if (block && Array.isArray(block.inForce)) {
    if (!block.inForce.length) lines.push('Corrections: none in force');
    else {
      lines.push(`Corrections in force (${block.inForce.length} of ${block.limit}; where two disagree, the later stands):`);
      block.inForce.forEach((c, i) => lines.push(...correctionItemLines(c, `${i + 1}. `)));
    }
  }
  const fold = d.instructionsUpdate as { state?: string; taskId?: string | null } | null | undefined;
  if (fold?.state === 'drafting') lines.push('Instructions update: Tokenrip is drafting updated instructions that work them in');
  else if (fold?.state === 'ready') {
    lines.push(`Instructions update: updated instructions that work them in wait on a person${fold.taskId ? `: task ${fold.taskId}` : ' (its task starts shortly)'}`);
  }
  return lines;
}

/** A time a review waited, in words: `45s`, `12m`, `1h 5m`, `1d 2h`; `-` for none. */
function waitWords(ms: number | null | undefined): string {
  if (typeof ms !== 'number') return '-';
  const minutes = Math.floor(ms / 60_000);
  if (ms < 60_000) return `${Math.round(ms / 1000)}s`;
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
  return `${Math.floor(minutes / (24 * 60))}d ${Math.floor((minutes % (24 * 60)) / 60)}h`;
}

/** `rip playbook show --numbers`: the eight weeks as a table, the current week first (design § 5.9). */
function numbersLines(weeks: Array<Record<string, any>>): string[] {
  const row = (week: string, done: string, reviewed: string, sentBack: string, corrections: string, wait: string) =>
    `  ${week.padEnd(10)}  ${done.padStart(4)}  ${reviewed.padStart(8)}  ${sentBack.padStart(9)}  ${corrections.padStart(11)}  ${wait}`;
  return [
    `Last ${weeks.length} weeks (UTC, each from Monday; the current week first):`,
    row('week', 'done', 'reviewed', 'sent back', 'corrections', 'review wait'),
    ...weeks.map((w) => row(String(w.week), String(w.done), String(w.reviewed), String(w.sentBack), String(w.correctionsAdded), waitWords(w.reviewWaitMs))),
  ];
}

/**
 * `rip correction add|retire` (corrections and outcomes plan M12): the correction, in force or retired
 * (when, by whom, folded into which version), its text whole, who recorded it, why and from where, how
 * many the playbook holds in force of how many, and on an add whether the person is told (by their notice setting) and the
 * page where a person retires it. An add whose text was already in force says nothing was recorded,
 * and nothing about telling anyone: that correction's author is not this caller. A guest's add records
 * none (`correction` null): it prints the comment its text was posted as (`correctionPosted`), on the
 * named task's thread or in the workspace thread, and the playbook's page.
 */
export const formatCorrection: Formatter = (data) => {
  const r = data as Record<string, any>;
  const posted = r.correctionPosted as Record<string, any> | undefined;
  if (r.correction == null && posted && typeof posted === 'object') {
    const where = posted.taskId ? `on the thread of task ${posted.taskId}` : 'in the workspace thread';
    const lines = [
      `Posted as your comment ${where} (message ${posted.messageId}); not recorded as a correction`,
      `In force:   ${r.inForce} of ${r.limit} on this playbook (every pickup of its tasks carries them)`,
    ];
    if (r.page) lines.push(`Page:       ${r.page}`);
    return lines.join('\n');
  }
  const c = (r.correction ?? {}) as Record<string, any>;
  const head = c.retired
    ? `retired ${c.retired.at} by ${principalWho(c.retired.by as TaskPrincipalView)}${typeof c.retired.includedIn === 'number' ? `, included in instructions v${c.retired.includedIn}` : ''}`
    : `in force${r.existing ? ' (already: the same text was in force, so nothing was recorded)' : ''}`;
  const [first = '', ...rest] = String(c.text ?? '').split('\n');
  const lines = [
    `Correction ${c.id}  ${head}`,
    `Text:       ${first}`, ...rest.map((line) => `            ${line}`),
    `By:         ${c.by ? principalWho(c.by as TaskPrincipalView) : '-'}`,
  ];
  if (c.why) lines.push(`Why:        ${c.why}`);
  lines.push(`Source:     ${correctionSource(c.source) ?? 'none (recorded with no task)'}`);
  lines.push(`Recorded:   ${c.createdAt}`);
  lines.push(`In force:   ${r.inForce} of ${r.limit} on this playbook (every pickup of its tasks carries them)`);
  if (r.personTold && !r.existing) lines.push("Told:       the account's operator is told (by their notice setting) and can retire it on its page");
  if (r.page) lines.push(`Page:       ${r.page}`);
  return lines.join('\n');
};

/** What `rip correction list` asked for, so the next page's command is printed whole. */
export interface CorrectionListRequest {
  playbook: string;
  workspaceId?: string;
  retired?: boolean;
  cursor?: string;
  limit?: string;
}

/**
 * `rip correction list`: those in force, oldest first and numbered (the later stands where two
 * disagree), with how many of how many; or with `--retired` the retired ones, newest first. A page
 * read from a cursor numbers its own rows from 1 and says so (the server sends no position), and a
 * next page prints the whole command that reads it, `--retired` and `--limit` kept.
 */
export function formatCorrectionList(data: Record<string, unknown>, request: CorrectionListRequest): string {
  const page = data as { corrections?: Array<Record<string, any>>; nextCursor?: string | null; inForce?: number; limit?: number };
  const corrections = page.corrections ?? [];
  const retired = request.retired === true;
  if (!corrections.length) return retired ? 'No retired corrections.' : `No corrections in force (${page.inForce ?? 0} of ${page.limit ?? '-'}).`;
  const continued = request.cursor !== undefined ? '; continued from --cursor, numbered from 1 on this page' : '';
  const lines = retired
    ? [`Retired corrections (newest first${request.cursor !== undefined ? '; continued from --cursor' : ''}):`, ...corrections.flatMap((c) => correctionItemLines(c, '- '))]
    : [`Corrections in force (${page.inForce ?? corrections.length} of ${page.limit}, oldest first; where two disagree, the later stands${continued}):`,
      ...corrections.flatMap((c, i) => correctionItemLines(c, `${i + 1}. `))];
  if (page.nextCursor) {
    const flags = [
      request.workspaceId !== undefined ? `--workspace-id ${workspaceShellArgument(request.workspaceId)}` : '',
      retired ? '--retired' : '',
      request.limit !== undefined ? `--limit ${request.limit}` : '',
      `--cursor ${workspaceShellArgument(page.nextCursor)}`,
    ].filter(Boolean).join(' ');
    lines.push('', `More: rip correction list ${workspaceShellArgument(request.playbook)} ${flags}`);
  }
  return lines.join('\n');
}

/** What `rip playbook list` asked for, so the next page's command is printed whole. */
export interface PlaybookListRequest {
  search?: string;
  archived?: string;
  limit?: string;
}

/**
 * `rip playbook list` (playbooks plan P4; it was `rip definition list`) — its workspace and how many of
 * how many, then one row per playbook (its name, id, revision, review, who does it, its open tasks and
 * current instructions version, its routine and the add-on it was made from when it has them, archived),
 * its description under it; then the whole command that reads the next page. An empty page says how to
 * make the first one.
 */
export function formatPlaybookList(data: Record<string, unknown>, request: PlaybookListRequest = {}): string {
  const playbooks = ((data as any).playbooks ?? []) as Array<Record<string, any>>;
  const ws = (data as any).workspace as Record<string, any> | null | undefined;
  const nextCursor = (data as any).nextCursor as string | null | undefined;
  const where = ws ? ` in ${playbookWorkspaceWords(ws)}` : '';
  const wsFlag = ws?.id ? ` --workspace-id ${ws.id}` : '';
  if (!playbooks.length && !nextCursor) {
    const match = request.search !== undefined ? ` match ${JSON.stringify(terminalText(request.search))}` : '';
    return `No playbooks${where}${match}. Make one: rip playbook create <name>${wsFlag}`;
  }
  const total = (data as any).total;
  const count = typeof total === 'number' && total > playbooks.length ? `${playbooks.length} shown of ${total}` : String(playbooks.length);
  const lines = [`Playbooks${where}${ws?.id ? `  [${ws.id}]` : ''}: ${count}`, ...playbooks.flatMap((d) => {
    const review = d.review?.required ? 'review required' : 'no review';
    const doer = d.doer ? `by ${principalWho(d.doer as TaskPrincipalView)}` : 'nobody';
    const instructions = d.instructionsVersion ? `instructions v${d.instructionsVersion}` : 'no instructions';
    const routine = typeof d.routine?.name === 'string' ? `  routine ${d.routine.name}${d.doer?.tokenrip ? '' : ' (idle: Tokenrip is not the doer)'}` : '';
    const madeFrom = madeFromWords(d, true);
    const row = `${playbookName(d.name).padEnd(24)}  [${d.id}]  revision ${d.revision ?? '-'}  ${review}  ${doer}  ${d.openTasks ?? 0} open  ${instructions}${routine}${madeFrom ? `  ${madeFrom}` : ''}${d.archived ? '  archived' : ''}`;
    return d.description ? [row, `  ${terminalText(String(d.description))}`] : [row];
  })];
  if (nextCursor) {
    const flags = [
      wsFlag.trim(),
      request.search !== undefined ? `--search ${workspaceShellArgument(request.search)}` : '',
      request.archived ? `--archived ${request.archived}` : '',
      request.limit !== undefined ? `--limit ${request.limit}` : '',
      `--cursor ${workspaceShellArgument(nextCursor)}`,
    ].filter(Boolean).join(' ');
    lines.push('', `More: rip playbook list ${flags}`);
  }
  return lines.join('\n');
}

/** `rip playbook versions` — each saved version newest first: its number, length, who saved it, when and the stated why, and how many corrections it worked in; then the command for the next page. */
export function formatPlaybookVersions(data: Record<string, unknown>, request: { playbook?: string; workspaceId?: string } = {}): string {
  const versions = ((data as any).versions ?? []) as Array<Record<string, any>>;
  if (!versions.length) return 'No saved instructions.';
  const lines = versions.map((v) =>
    `v${v.version}  ${v.chars} chars  saved by ${principalWho(v.savedBy as TaskPrincipalView)} at ${v.savedAt}${v.why ? `: ${v.why}` : ''}${typeof v.included === 'number' && v.included > 0 ? `  (worked in ${v.included} correction${v.included === 1 ? '' : 's'})` : ''}`);
  const nextCursor = (data as any).nextCursor;
  if (nextCursor) {
    const ref = request.playbook !== undefined ? `${workspaceShellArgument(request.playbook)} ` : '<playbook> ';
    const ws = request.workspaceId !== undefined ? `--workspace-id ${workspaceShellArgument(request.workspaceId)} ` : '';
    lines.push('', `More: rip playbook versions ${ref}${ws}--cursor ${nextCursor}`);
  }
  return lines.join('\n');
}

/**
 * One output on a line (leverage plan M5): its status, kind, where it went and its reference, who
 * recorded it and its id; used by `rip output list` and `rip task show`.
 */
function outputLine(o: Record<string, any>): string {
  const words = [`  ${String(o.status).padEnd(7)}  ${o.kind}`];
  if (o.target) words.push(`to ${o.target}`);
  if (o.ref) words.push(o.ref);
  if (o.agent) words.push(`by ${principalWho(o.agent as TaskPrincipalView)}`);
  else if (o.recordedBy) words.push(`by ${accountName(o.recordedBy)}`);
  words.push(`[${o.id}]`);
  // What it achieved (corrections and outcomes plan M12), newest first, on the line under it.
  const outcomes = Array.isArray(o.outcomes) ? o.outcomes as Array<Record<string, any>> : [];
  const achieved = outcomes.length ? `\n           achieved: ${outcomes.map((x) => `${x.metric} ${x.value} (${x.observedAt})`).join(', ')}` : '';
  return words.join('  ') + achieved;
}

/**
 * The sends claimed on a task that nobody settled (stop and silence design § 5.5), on what a start answers: how many,
 * then the newest with when each was claimed, what it was, to whom and by whom, the command that lists them all when
 * some are not here, and what settles one.
 */
function unsettledSendLines(t: Record<string, any>): string[] {
  const unsettled = t.unsettledSends as { total: number; sends: Array<Record<string, any>> } | undefined;
  if (!unsettled) return [];
  return [
    '', `Sends nobody settled (${unsettled.total}, newest first):`,
    ...unsettled.sends.map((send) => [
      `  ${send.createdAt}`, send.kind, ...(send.target ? [`to ${send.target}`] : []), `by ${principalWho(send.agent as TaskPrincipalView)}`, `[${send.id}]`,
    ].join('  ')),
    ...(unsettled.total > unsettled.sends.length ? [`  (all: rip output list --workspace-id ${t.workspaceId} --task ${t.id} --status sending)`] : []),
    "  Each was claimed before it was sent, so it may have gone out: rip output update <id> --status sent|failed settles it. What the outside service does not show, the account's operator may know.",
  ];
}

/**
 * `rip output record|update` — one output whole: what it was, where it went, its reference and text,
 * the file it was made from, its task (marked when it is a record of work, as the one Tokenrip files
 * for an output with no task when it is sent; on a claim or a failed output with none, a line saying
 * so), labels, approval (who approved the task's round, or that nobody did, or was asked;
 * under an earlier task's, whether its own playbook asks for a review), who recorded it, its status and key (for `rip output update`).
 */
export const formatOutput: Formatter = (data) => {
  const o = data as Record<string, any>;
  // The round of an earlier task, whose yes this output's task holds: name it (chains and triggers plan M10 review).
  const roundOf = o.approval?.task && o.approval.task.id !== o.task?.id ? ` of ${o.approval.task.title} [${o.approval.task.id}]` : '';
  const approval = o.approval
    ? approvalWords(o.approval, roundOf)
    // Work on no task, or filed as already done, was never sent for review; of any other, only that nobody approved it.
    : !o.task || o.task.recorded ? 'none: nobody was asked' : 'none: nobody approved it';
  const lines = [
    `${o.kind}${o.target ? ` to ${o.target}` : ''}`,
    `ID:         ${o.id}`,
    `Workspace:  ${o.workspaceId}`,
    `Status:     ${o.status}${o.status === 'sending' ? ` (claimed: rip output update ${o.id} --status sent|failed)` : ''}${o.sentAt ? `, sent ${o.sentAt}` : ''}`,
  ];
  if (o.ref) lines.push(`Ref:        ${o.ref}`);
  if (o.key) lines.push(`Key:        ${o.key}`);
  // Every sent output is on a task (chains and triggers plans M10 and M15): with none named, the record of work Tokenrip
  // filed for it when it was sent. A claim with none named has no record yet, and a failed one never does.
  if (o.task) lines.push(`Task:       ${o.task.title}  [${o.task.id}]${o.task.recorded ? '  (a record of work, Done)' : ''}`);
  else if (o.status === 'sending') lines.push('Task:       none yet: settled as sent, it is filed as a record of work');
  else if (o.status === 'failed') lines.push('Task:       none: it did not go out, so no record of work is filed');
  lines.push(...filedFromLines(o.filedFrom));
  if (Array.isArray(o.labels) && o.labels.length) lines.push(`Labels:     ${o.labels.join(', ')}`);
  if (o.file) lines.push(`File:       ${o.file.artifact}${o.file.version ? `  version ${o.file.version.number}` : ''}`);
  lines.push(`Approval:   ${approval}`);
  // Of a task whose playbook asks a review of what it sends: an earlier task's yes was not that review (tasks that wait plan M7).
  if (roundOf && o.approval.playbookRequiresReview === true) lines.push("            that approval is of earlier work: the playbook this output's task follows asks for a review of its own");
  else if (roundOf && o.approval.playbookRequiresReview === false) lines.push('            that approval is of earlier work: no review was asked of this one');
  lines.push(`Recorded:   ${o.createdAt} by ${o.agent ? principalWho(o.agent as TaskPrincipalView) : (o.recordedBy ? accountName(o.recordedBy) : '-')}`);
  // What it achieved (corrections and outcomes plan M12): each outcome newest first, when it was observed and who recorded it.
  const outcomes = Array.isArray(o.outcomes) ? o.outcomes as Array<Record<string, any>> : [];
  if (outcomes.length) {
    const metricWidth = Math.max(...outcomes.map((x) => String(x.metric).length));
    const valueWidth = Math.max(...outcomes.map((x) => String(x.value).length));
    lines.push('Outcomes (newest first):', ...outcomes.map((x) =>
      `  ${String(x.metric).padEnd(metricWidth)}  ${String(x.value).padEnd(valueWidth)}  observed ${x.observedAt}, recorded by ${x.recordedBy ? principalWho(x.recordedBy as TaskPrincipalView) : '-'}`));
  }
  if (o.text) lines.push('', ...indented(o.text));
  return lines.join('\n');
};

/** `rip output list` — one line per output, newest first, then the command that reads older ones. */
export const formatOutputList: Formatter = (data) => {
  const d = data as { outputs?: Array<Record<string, any>>; nextCursor?: string | null };
  const outputs = d.outputs ?? [];
  if (outputs.length === 0) return 'No outputs.';
  const lines = [`Outputs (${outputs.length}, newest first):`, ...outputs.map(outputLine)];
  if (d.nextCursor) lines.push(`  (older: add --cursor ${d.nextCursor})`);
  return lines.join('\n');
};

/**
 * Load's playbooks (playbooks plan P4; task definitions plan M6): yours (the doer is this agent) by
 * name, id and description, then the others the same way, each list with how many there are when load
 * cut it, and the command that lists them all; descriptions load cut say so. No instruction text: a
 * pickup carries it.
 */
function loadPlaybooksLines(playbooks: Record<string, any>, workspaceId: string): string[] {
  const mine: Array<Record<string, any>> = Array.isArray(playbooks.mine) ? playbooks.mine : [];
  const others: Array<Record<string, any>> = Array.isArray(playbooks.others) ? playbooks.others : [];
  const list = `rip playbook list --workspace-id ${workspaceShellArgument(workspaceId)}`;
  const row = (d: Record<string, any>) => `  ${playbookName(d.name)}${d.id ? `  [${d.id}]` : ''}${d.description ? `  ${terminalText(String(d.description))}` : ''}`;
  const lines = loadSection(`Your playbooks (${trimmedCount(mine.length, playbooks.mineTotal)}):`, mine.map(row));
  if (typeof playbooks.mineTotal === 'number' && playbooks.mineTotal > mine.length) lines.push(`  More: ${list}`);
  lines.push(`Other playbooks (${trimmedCount(others.length, playbooks.othersTotal)}):`, ...(others.length ? others.map(row) : ['  (none)']));
  if (playbooks.othersDescriptionCut && others.length) lines.push(`  (descriptions cut to fit; ${list})`);
  if (typeof playbooks.othersTotal === 'number' && playbooks.othersTotal > others.length) lines.push(`  More: ${list}`);
  return lines;
}

/** A waiting item's playbook on its row: its name, `…` when load cut it, and its id. */
function waitingPlaybookWords(p: Record<string, any> | null | undefined): string {
  if (!p || typeof p !== 'object') return '';
  return `  playbook ${playbookName(p.name)}${p.nameCut ? '…' : ''} [${p.id}]`;
}

const WAITING_WORDS: Record<string, string> = { decide: 'decide', answer: 'answer', do: 'do', retry: 'retry', choose: 'choose' };
const WAITING_NEXT: Record<string, string> = {
  decide: 'decide: rip task show <id>, then rip task decide <id> --approve --expected-revision <revision>, or rip task decide <id> --send-back --comment "…" --expected-revision <revision> (to say no, rip task cancel <id>)',
  answer: 'answer: rip task show <id> prints the question and its numbered choices, then rip task decide <id> --answer --option <n> --expected-revision <revision> (a choice by its number), or --answer --comment "…" (in words, alone or beside --option)',
  do: 'do: rip task show <id> reads it (a round sent back carries what to change in its comment, a question answered its answer); rip task submit <id> puts work before its reviewer, and an approval finishes it',
};

/** What waits on this agent, each with its reason, then the next step for each reason shown. */
function waitingLines(items: Array<Record<string, any>>, hasMore: boolean, workspaceId: string, reachNote: string | null): string[] {
  const rows = items.map((t) => {
    const reason = String(WAITING_WORDS[t.waiting] ?? t.waiting).padEnd(9);
    const deciding = t.waiting === 'decide' || t.waiting === 'answer';
    return `  ${reason}  ${t.title}  [${t.id}]${deciding && t.revision != null ? `  revision ${t.revision}` : ''}${t.latestRound ? `  ${roundWords(t.latestRound)}` : ''}${waitingPlaybookWords(t.playbook)}`;
  });
  const lines = loadSection(`Waiting on you (${items.length}${hasMore ? '+' : ''}):`, rows);
  // A playbook name load cut to fit (playbooks plan P4): its id is whole, one read away.
  if (items.some((t) => t.playbook?.nameCut)) lines.push('  (playbook names cut to fit: rip playbook show <id> reads one whole)');
  for (const reason of Object.keys(WAITING_NEXT)) {
    if (items.some((t) => t.waiting === reason)) lines.push(`  ${WAITING_NEXT[reason]}`);
  }
  if (hasMore) {
    const ws = workspaceShellArgument(workspaceId);
    lines.push(`  More: rip task list --workspace-id ${ws} --mine · rip task list --workspace-id ${ws} --reviewer me`);
  }
  // The server's sentence on how this agent is told about what waits on it: called, mailed, its person, or nobody.
  if (reachNote) lines.push(`  ${reachNote}`);
  return lines;
}

/**
 * Where a message load carried is (named threads and mentions plan M10), and the command that reads
 * that thread: a task's thread by its task's title (`…` when the server cut it) and id, a named thread by its name and id, or the
 * workspace thread (`thread.name` null). A message from a server before named threads names none: the
 * workspace thread, unnamed.
 */
function loadMessagePlace(message: Record<string, any>, workspaceId: string): { where: string; read: string } {
  const ws = workspaceShellArgument(workspaceId);
  if (message.task?.id) return { where: `on task ${message.task.title}${message.task.titleTruncated ? '…' : ''} [${message.task.id}]`, read: `rip message read --task ${workspaceShellArgument(message.task.id)}` };
  if (message.thread?.name) return { where: `in ${message.thread.name} [${message.thread.id}]`, read: `rip message read --workspace-id ${ws} --thread ${workspaceShellArgument(message.thread.id)}` };
  return { where: message.thread ? 'in the workspace thread' : '', read: `rip message read --workspace-id ${ws}` };
}

/**
 * Load's messages (workspace threads plan M8; named threads and mentions plan M10, its review and
 * re-review): those this agent has not been shown in its threads here, those naming it first, then the
 * rest, each part oldest first; each with its position, its thread, author and text (a cut body says
 * how to read its thread). Then how many more are unread and where they are: the threads where the load
 * marked older unread messages read without showing them (the server flags the newest it carried there,
 * `olderPassed`), each with its read command; the rest stay unread for the next load, and the check
 * lists their threads.
 */
function loadMessagesLines(messages: Record<string, any>, workspaceId: string): string[] {
  const items: Array<Record<string, any>> = Array.isArray(messages.items) ? messages.items : [];
  const ws = workspaceShellArgument(workspaceId);
  const rows = items.flatMap((message) => {
    const { where, read } = loadMessagePlace(message, workspaceId);
    return [
      ...messageLines(String(message.createdAt), message, where),
      ...(message.bodyTruncated ? [`    (cut; ${read} prints it whole)`] : []),
    ];
  });
  const lines = loadSection(`Messages (${items.length} new in your threads, those naming you first, each part oldest first):`, rows);
  const earlier = Number(messages.earlier) || 0;
  if (earlier > 0) {
    const count = `${earlier}${messages.earlierTruncated ? '+' : ''}`;
    const check = `rip check --workspace ${ws} lists the threads holding them`;
    const reads = [...new Set(items.filter((message) => message.olderPassed).map((message) => loadMessagePlace(message, workspaceId).read))];
    if (reads.length) {
      lines.push(`  ${count} more unread not shown. Older unread messages were marked read without being shown in these threads; read them newest first (--cursor pages back):`);
      for (const read of reads) lines.push(`    ${read}`);
      lines.push(`  The rest stay unread for your next load; ${check}.`);
    } else {
      lines.push(`  ${count} more unread not shown; they stay unread for your next load: ${check}.`);
    }
  }
  if (items.length) lines.push(`  Each message names its author, a member of the workspace when it wrote it; rip message post --workspace-id ${ws} "…" posts to the workspace thread.`);
  return lines;
}

/**
 * Load's named threads (named threads and mentions plan M10): the latest message first, a line each
 * with its id, its unread count (`100+` at the server's cap), the messages naming this agent, whether it
 * follows the thread, and its purpose (`…` when cut, or left out to fit); then that more were left out
 * with the command that lists them all, and the command that reads one.
 */
function loadThreadLines(threads: Record<string, any>, workspaceId: string): string[] {
  const items: Array<Record<string, any>> = Array.isArray(threads.items) ? threads.items : [];
  const ws = workspaceShellArgument(workspaceId);
  const rows = items.map((thread) => {
    const unread = Number(thread.unreadMessages) || 0;
    const parts = [
      `${unread}${unread >= 100 ? ' or more' : ''} unread`,
      ...(Number(thread.mentions) > 0 ? [`${thread.mentions} naming you`] : []),
      ...(thread.follows ? ['following'] : []),
    ];
    const purpose = thread.purpose ? `${thread.purpose}${thread.purposeCut ? '…' : ''}` : (thread.purposeCut ? '(purpose left out to fit)' : null);
    return `  ${thread.name}  [${thread.id}]  ${parts.join(', ')}${purpose ? ` — ${purpose}` : ''}`;
  });
  const lines = loadSection(`Threads (${items.length}${threads.more ? '+' : ''}, the latest message first):`, rows);
  if (threads.more) lines.push(`  … more: rip thread list ${ws}`);
  if (items.length) lines.push(`  rip message read --workspace-id ${ws} --thread <name> reads one.`);
  return lines;
}

/** The why of a change item, or what stands in for it: a browser edit states none by design. */
function changeGoal(item: Record<string, any>): string {
  if (item.why != null) return saidWhy(item.type, item.actor?.type === 'system', item.why);
  if (item.actor?.type === 'system') return 'system';
  return changeInBrowser(item) ? 'in the browser' : 'no stated goal';
}

/** The server marks a browser change (`viaBrowser`); an item from an older server without it is read from its harness. */
function changeInBrowser(item: Record<string, any>): boolean {
  return item.viaBrowser ?? (!item.agent && item.actor?.surface === 'dashboard');
}

function isWhyLessCreateChange(item: Record<string, any>, prev?: Record<string, any>): boolean {
  if (item.why != null || typeof item.type !== 'string') return false;
  if (OPTIONAL_CREATE_VERBS.has(item.type)) return item.payload?.adopted !== true;
  // A why-less create with `visibility: 'link'` emits `artifact.public_access_granted` right after
  // `artifact.created` for the same actor and artifact; keep them under the same heading.
  if (item.type === 'artifact.public_access_granted' && prev && isWhyLessCreateChange(prev) && prev.type === 'artifact.created') {
    return prev.subject?.id != null && prev.subject?.id === item.subject?.id
      && prev.actor?.id === item.actor?.id && prev.actor?.surface === item.actor?.surface
      && (prev.agent?.name ?? null) === (item.agent?.name ?? null);
  }
  return false;
}

/**
 * Consecutive changes made by one person (or agent) toward one goal print under one heading:
 * who, in the words sessions use, then the why. A browser edit's heading, and a why-less create's,
 * is who alone.
 */
function changeHeading(item: Record<string, any>, prev?: Record<string, any>): string {
  const actor = item.actor ?? {};
  // Tokenrip's own work (its system actor `tokenrip`) reads as Tokenrip, stating no goal, as a browser edit's heading is who alone.
  if (actor.type === 'system') return actor.id === 'tokenrip' ? 'Tokenrip' : `${actor.id ?? 'system'}: ${changeGoal(item)}`;
  const inBrowser = changeInBrowser(item);
  const who = whoWords({
    mine: Boolean(item.mine), alias: actor.alias, accountId: actor.id, former: actor.former,
    agentName: item.agent?.name, surface: actor.surface, inBrowser, through: item.through,
  });
  return (inBrowser && item.why == null) || isWhyLessCreateChange(item, prev) ? who : `${who}: ${changeGoal(item)}`;
}

/** A list event's number of entries (lists plan P5): `  3 entries added`, `removed` or `restored`; empty for anything else. */
function listEventCount(item: Record<string, any>): string {
  if (item.subject?.type !== 'list') return '';
  const payload = (item.payload ?? {}) as Record<string, unknown>;
  for (const key of ['added', 'removed', 'restored'] as const) {
    if (typeof payload[key] !== 'number') continue;
    const entries = counted(payload[key] as number, 'entry', 'entries');
    // Entries a task create took (lists plan M7): made into that task, not removed by hand.
    if (key === 'removed' && typeof payload.taskId === 'string') return `  ${entries} made into task ${payload.taskId}`;
    return `  ${entries} ${key}`;
  }
  return '';
}

/** `followed`: the page was the followed read (`--followed`, wake and follows plan M6), so the next page's read keeps it. */
export const formatWorkspaceChanges = (data: Record<string, unknown>, workspace?: string, followed = false): string => {
  const value = data as Record<string, any>;
  const items = Array.isArray(value.items) ? value.items : [];
  const lines: string[] = [];
  let heading: string | null = null;
  let prevItem: Record<string, any> | undefined;
  for (const item of items as Array<Record<string, any>>) {
    // A server from before session capture sends no why at all: print the line as it always was.
    if (!('why' in item)) {
      lines.push(`${item.sequence ?? '-'}  ${item.type ?? 'change'}  ${item.subject?.type ?? '-'}:${item.subject?.id ?? '-'}`);
      heading = null;
      prevItem = undefined;
      continue;
    }
    const next = changeHeading(item, prevItem);
    if (next !== heading) lines.push(next);
    heading = next;
    prevItem = item;
    const action = item.type === 'task.reopened' && item.payload?.continued === true ? 'continued' : verbAction(item.type);
    lines.push(`  ${item.createdAt ?? '-'}  ${action}  ${subjectWords(item.subject)}${listEventCount(item)}`);
  }
  if (value.refresh === 'required') lines.push('Access changed: re-read before continuing.');
  if (value.historyGap) lines.push('History gap: older changes were pruned.');
  lines.push(`Delivery token: ${value.deliveryToken ?? '-'}`);
  // A page is read, then acknowledged, then the next is read (the change feed's order).
  if (value.hasMore && value.deliveryToken) {
    const ws = workspace === undefined ? '<workspace>' : workspaceShellArgument(workspace);
    lines.push(`More changes wait: rip workspace ack ${ws} --delivery-token ${workspaceShellArgument(value.deliveryToken)}, then rip workspace changes ${ws}${followed ? ' --followed' : ''}`);
  }
  return lines.join('\n');
};

/**
 * `rip workspace view context`: the server's `{ state, view }`, the tab paired to this agent. A disconnected one has no
 * view, so its state is the whole answer.
 */
export const formatWorkspaceViewContext: Formatter = (data) => {
  const { state, view } = data as Record<string, any>;
  const lines = [`Status:     ${state}`];
  if (view) {
    lines.push(
      `Workspace:  ${view.workspaceId}`,
      `Open file:  ${view.savedArtifactId ?? 'none'}`,
      `Version:    ${(view.savedArtifactId && view.savedVersionId) || '-'}`,
      `Unsaved:    ${view.dirty ? 'yes' : 'no'}`,
      `Generation: ${view.contextGeneration}`,
    );
  }
  return lines.join('\n');
};

/** `rip workspace view open`: the server's receipt, with its reason when the tab did not open the file at once. */
export const formatWorkspaceViewReceipt: Formatter = (data) => {
  const value = data as Record<string, any>;
  return [
    `Status:     ${value.status}${value.reason ? ` (${value.reason})` : ''}`,
    `Artifact:   ${value.artifactId ?? '-'}`,
    `Generation: ${value.expectedContextGeneration}`,
  ].join('\n');
};


// ── skills ─────────────────────────────────────────────────────────────

/** `personal (~alias)` or `team <slug>`; the slug is what `--team` takes. */
function skillOwnerLabel(owner: any): string {
  if (owner?.kind === 'team') return `team ${owner.slug}`;
  return owner?.alias ? `personal (~${owner.alias})` : 'personal';
}

/** The `rip skill get` arguments that name this skill again (team skills need `--team`). */
function skillGetArgs(skill: any): string {
  return skill.owner?.kind === 'team' ? `${skill.name} --team ${skill.owner.slug}` : String(skill.name);
}

/** `rip skill list` — one block per skill: name, owner, version, sharing, id, then description and link. */
export const formatSkillList: Formatter = (data) => {
  const skills = ((data as any).skills ?? []) as Array<Record<string, any>>;
  if (skills.length === 0) return 'No skills in reach. Publish a folder with SKILL.md: rip skill publish <folder> [--team <slug>]';
  const lines: string[] = [];
  for (const s of skills) {
    lines.push(`${String(s.name).padEnd(28)} ${skillOwnerLabel(s.owner).padEnd(24)} v${s.version}  ${String(s.sharing).padEnd(7)}  [${s.id}]`);
    lines.push(`    ${s.description}`);
    if (s.link) lines.push(`    ${s.link}`);
  }
  lines.push('', 'Read one: rip skill get <name> [--team <slug>]');
  return lines.join('\n');
};

/** `rip skill get` — a short header, the SKILL.md instructions, then the files and how to read them. */
export const formatSkill: Formatter = (data) => {
  const s = data as Record<string, any>;
  const files = (s.files ?? []) as Array<{ path: string; size: number }>;
  const lines = [
    `Skill: ${s.name} — ${skillOwnerLabel(s.owner)}, version ${s.version?.number}, ${s.sharing}`,
    `ID:    ${s.id}`,
  ];
  if (s.link) lines.push(`Link:  ${s.link}`);
  lines.push('', String(s.entry?.text ?? '').trimEnd(), '', `Files (${files.length}):`);
  for (const f of files) lines.push(`  ${f.path.padEnd(40)} ${fmtSize(f.size)}`);
  lines.push('', `Read a file: rip skill get ${s.id} --file <path>`);
  return lines.join('\n');
};

/** `rip skill get --dir` — where the files went. */
export const formatSkillSaved: Formatter = (data) => {
  const files = ((data as any).files ?? []) as string[];
  return [
    `Saved ${data.name} version ${data.version} to ${data.dir} (${files.length} files):`,
    ...files.map((f) => `  ${f}`),
    `Edit the files, then: rip skill publish ${data.dir} (checked against version ${data.version})`,
  ].join('\n');
};

/** `rip skill publish` — the new version, its id, and what was removed. */
export const formatSkillPublished: Formatter = (data) => {
  const d = data as Record<string, any>;
  const skill = d.skill ?? {};
  const headline = d.unchanged
    ? `Unchanged: this folder matches version ${d.version} of ${skill.name}; nothing was published`
    : `${d.created ? 'Created' : 'Published'} ${skill.name} version ${d.version} — ${skillOwnerLabel(skill.owner)}`;
  const lines = [
    headline,
    `  ID:      ${skill.id}`,
    `  Sent:    ${d.sent} file${d.sent === 1 ? '' : 's'}`,
  ];
  // Which version the folder was compared with, and so sent as expectedVersion.
  const base = { checkout: 'the version this folder was fetched at or last published as', current: 'the current version', explicit: '--expected-version' }[d.basedOn as string];
  if (base && !d.created) lines.push(`  Based on: version ${d.baseVersion} (${base})`);
  const removed = (d.removed ?? []) as string[];
  if (removed.length) lines.push(`  Removed: ${removed.join(', ')}`);
  lines.push(`  Sharing: ${skill.sharing}${skill.link ? ` — ${skill.link}` : ''}`);
  lines.push(`  Read it: rip skill get ${skillGetArgs(skill)}`);
  return lines.join('\n');
};

/** `rip skill share` — the new sharing state and, when shared, the link to hand out. */
export const formatSkillShared: Formatter = (data) => {
  const s = data as Record<string, any>;
  const state = s.sharing === 'link' ? `shared by link: ${s.link}` : 'private (link sharing stopped)';
  return `${s.name} is now ${state}\n  ID: ${s.id}`;
};

/** `rip skill delete`. */
export const formatSkillDeleted: Formatter = (data) => `Deleted skill ${data.name ?? data.id} [${data.id}]`;

const STUB_SKIP_REASONS: Record<string, string> = {
  unmanaged: 'a folder not written by rip skill install has this name; it is left alone',
  name_taken: 'another skill in reach has this name and was installed instead',
  other_agent: 'a stub installed by another agent has this name; run install as that agent to change it',
  invalid_entry: 'the catalog entry has no valid name or id',
};

/** `rip skill install` — the folder, then each change and each skipped skill with its reason. */
export const formatSkillInstall: Formatter = (data) => {
  const d = data as Record<string, any>;
  // Unpinned stubs (several sign-ins of the account here): `--agent <account id>` would act as the
  // computer's default agent when it is one of them (else refuse), so the re-run line uses the installer's own sign-in name, else plain rip.
  const unpinned = d.pinned === false;
  const owner = !d.accountId ? '' : unpinned ? `, account ${d.accountId}: each agent on this computer runs them as itself` : `, agent ${d.accountId}`;
  const runAs = unpinned ? d.signInName : d.accountId;
  const lines = [`Skill stubs in ${d.dir} (target ${d.target}${owner})`];
  const row = (label: string, names: string[]) => {
    if (names?.length) lines.push(`  ${label.padEnd(10)} ${names.join(', ')}`);
  };
  row('Written:', d.written);
  row('Refreshed:', d.refreshed);
  row('Unchanged:', d.unchanged);
  row('Removed:', d.removed);
  if (d.kept?.length) lines.push(`  Kept:      ${d.kept.join(', ')} (skill gone; the stub was removed but the folder holds files rip did not write)`);
  for (const s of (d.skipped ?? []) as Array<{ name: string; team: string | null; reason: string }>) {
    lines.push(`  Skipped:   ${s.name}${s.team ? ` --team ${s.team}` : ''} (${s.reason}: ${STUB_SKIP_REASONS[s.reason] ?? s.reason})`);
  }
  for (const f of (d.failed ?? []) as Array<{ name: string; team: string | null; error: string }>) {
    lines.push(`  Failed:    ${f.name}${f.team ? ` --team ${f.team}` : ''} (${f.error})`);
  }
  if (lines.length === 1) lines.push('  No skills in reach; nothing to install.');
  lines.push('', `Run rip${runAs ? ` --agent ${runAs}` : ''} skill install --target ${d.target} again after skills are published, renamed or deleted.`);
  return lines.join('\n');
};

/** Where a written name leads now, against the item its link holds (`drift`), and what to do. */
/** Why an expression leads nowhere the reader can open, and what to do. */
const LINK_REASON_WORDS: Record<string, string> = {
  waiting: 'waiting: no item has this name yet (it matches the first one made with it)',
  ambiguous: 'ambiguous: choose one and write it instead',
  wait_limit: 'not waiting: too many links already wait for this name; link the item by its id once it exists',
  unavailable: 'unavailable: missing, or not one you can open',
};

/** One item a links page names: its kind, its name (cleaned for the terminal), folder and id, whole. */
function linkItemWords(item: Record<string, any>): string {
  const name = item.name == null ? '(no name)' : terminalText(String(item.name));
  const folder = item.folder ? `  ${terminalText(String(item.folder))}` : '';
  const team = item.team?.slug ? `  team ${terminalText(String(item.team.slug))}` : '';
  return `${item.kind}  ${name}${folder}${team}  [${item.id}]${item.archived ? '  archived' : ''}`;
}

/**
 * `rip links` — a page of an item's links or backlinks. Links: each destination the reader can open by
 * kind, name, folder and id, then each expression leading to it (its key and first byte, its pinned
 * version and fragment, and where a written name now leads when that moved), then what leads nowhere the
 * reader can open with its reason, choices and repair (each with the link to write). Backlinks: each
 * current source by kind, name, id and workspace, when its version was saved, and its excerpt. Then the
 * indexing line (what the index does not hold, never paging) and the command for the next page. Names
 * and excerpts are cleaned for the terminal; ids, cursors and the links to write are never cut.
 */
export function formatLinkList(data: Record<string, unknown>): string {
  const page = data as Record<string, any>;
  const item = page.item ?? {};
  const next = page.page?.next as Record<string, any> | null | undefined;
  const lines: string[] = [];
  if (page.direction === 'backlinks') {
    const rows = (page.backlinks ?? []) as Array<Record<string, any>>;
    const total = page.counts?.backlinks ?? rows.length;
    lines.push(`Backlinks of ${item.kind} ${item.id}: ${total === 0 ? 'none' : `${total} current source${total === 1 ? '' : 's'}${rows.length < total ? ` (${rows.length} on this page)` : ''}`}`);
    for (const row of rows) {
      const source = row.source ?? {};
      const workspace = source.workspace ? `  in ${terminalText(String(source.workspace.name))} (${source.workspace.slug})` : '';
      lines.push(`  ${linkItemWords({ kind: source.kind, id: source.id, name: source.name })}${workspace}  saved ${row.savedAt}  version ${row.versionId}`);
      if (row.excerpt) lines.push(`    ${JSON.stringify(terminalText(String(row.excerpt)))}`);
    }
  } else {
    const counts = page.counts ?? {};
    const source = page.source ?? {};
    const destinations = counts.links ?? 0;
    const where = `Links in ${source.kind} ${source.id} (version ${source.versionId ?? 'none'})`;
    // A version never indexed: its counts are not zero links, they are not known.
    if (page.indexing?.reason === 'unknown') lines.push(`${where}: not known (this version's links were never indexed; see Indexing)`);
    else {
      const legacy = Number(counts.unconfirmed) ? `, ${counts.unconfirmed} written before links (not links yet)` : '';
      lines.push(`${where}: ${destinations} destination${destinations === 1 ? '' : 's'}, ${counts.expressions ?? 0} expression${counts.expressions === 1 ? '' : 's'}, ${counts.unavailable ?? 0} leading nowhere you can open${legacy}`);
    }
    for (const group of (page.links ?? []) as Array<Record<string, any>>) {
      lines.push(`  ${linkItemWords(group.target ?? {})}`);
      if (group.target?.reach?.message) lines.push(`    ${terminalText(String(group.target.reach.message))}`);
      if (group.continued) lines.push('    (continued from the previous page)');
      for (const expression of (group.expressions ?? []) as Array<Record<string, any>>) {
        const pinned = expression.version ? `  pinned version ${expression.version}` : '';
        const fragment = expression.fragment ? `  #${terminalText(String(expression.fragment))}` : '';
        lines.push(`    ${terminalText(String(expression.key))}  at byte ${expression.firstOffset}${pinned}${fragment}`);
        // A written name that now leads elsewhere: the server's sentence, a note (the link still opens its item).
        if (expression.driftNote) lines.push(`      ${terminalText(String(expression.driftNote))}`);
      }
      if (group.continues) lines.push('    … more of this destination\'s expressions on the next page');
    }
    const unavailable = (page.unavailable ?? []) as Array<Record<string, any>>;
    if (unavailable.length) lines.push('Leading nowhere you can open:');
    for (const view of unavailable) {
      lines.push(`  ${terminalText(String(view.key))}  at byte ${view.firstOffset}  ${LINK_REASON_WORDS[view.reason] ?? view.reason}${view.retry ? ' (your next save of this text may find the skill)' : ''}`);
      for (const choice of (view.choices ?? []) as Array<Record<string, any>>) lines.push(`    ${linkItemWords(choice)}  write ${choice.insert}`);
      if (view.more) lines.push('    … more choices: link the one you mean by its id');
      if (view.repair) lines.push(`    Use this ${view.repair.kind}: ${linkItemWords(view.repair)}  write ${view.repair.insert}`);
    }
    // Names written before links were indexed (links plan L10): not links yet, read as written; the server says what they are once.
    const unconfirmed = (page.unconfirmed ?? []) as Array<Record<string, any>>;
    if (unconfirmed.length) {
      lines.push('Written before links were indexed (not links yet):');
      if (page.unconfirmedMessage) lines.push(`  ${terminalText(String(page.unconfirmedMessage))}`);
    }
    for (const view of unconfirmed) {
      lines.push(`  ${terminalText(String(view.key))}  at byte ${view.firstOffset}`);
      for (const choice of (view.choices ?? []) as Array<Record<string, any>>) lines.push(`    finds ${linkItemWords(choice)}  write ${choice.insert}`);
      if (view.more) lines.push('    … it finds more: link the one you mean by its id');
    }
  }
  if (page.indexing?.message) lines.push(`Indexing: ${terminalText(String(page.indexing.message))}`);
  if (next) {
    const flags = [
      next.direction === 'backlinks' ? '--backlinks' : '',
      next.version ? `--version-id ${next.version}` : '',
      `--limit ${next.limit}`,
      `--cursor ${workspaceShellArgument(next.cursor)}`,
    ].filter(Boolean).join(' ');
    lines.push('', `More: rip links ${next.kind} ${workspaceShellArgument(next.item)} ${flags}`);
  }
  return lines.join('\n');
}

/** One item a `contentLinks` block or a `linksMatched` receipt names: its name (cleaned for the terminal), kind and id whole, folder, team, archived. */
function linkedItemWords(item: Record<string, any>): string {
  const name = item.name == null ? '(no name)' : terminalText(String(item.name));
  const folder = item.folder ? ` in ${terminalText(String(item.folder))}` : '';
  const team = item.team?.slug ? ` team ${terminalText(String(item.team.slug))}` : '';
  return `${name} (${item.kind} ${item.id})${folder}${team}${item.archived ? ' archived' : ''}`;
}

/** One expression leading to a destination: its key, then its pinned version and fragment, when any (a drift's sentence prints on its own line). */
function linkExpressionWords(expression: Record<string, any>): string {
  const notes = [
    expression.version ? `pinned version ${expression.version}` : '',
    expression.fragment ? `#${terminalText(String(expression.fragment))}` : '',
  ].filter(Boolean);
  return `${terminalText(String(expression.key))}${notes.length ? ` (${notes.join(', ')})` : ''}`;
}

/**
 * A version's `contentLinks` block (links plan L6), as the server sent it, never resolved here: its
 * message, each destination the reader can open with the expressions leading to it and, under it, its notes
 * in the server's words (a drifted name's `driftNote`, a skill's reach: each still opens, so never `!`), what
 * leads nowhere the reader can open with its choices and repair (`!`: what needs attention), the names
 * written before links were indexed (no `!`: not links yet, with the server's sentence once and what each finds
 * now; a save's receipt gives each choice's link to write) (each choice with the link
 * to write), the indexing line when not every link was indexed, what the reply left out, a save's limits
 * and notices (a receipt), and the command that reads the whole mapping. Names, ids and the links to
 * write only: a linked item's contents are never in it. An absent block prints nothing.
 */
export function contentLinksLines(block: unknown, indent = ''): string[] {
  if (!block || typeof block !== 'object') return [];
  const b = block as Record<string, any>;
  const lines = [`Links: ${terminalText(String(b.message ?? ''))}`];
  for (const group of (b.links ?? []) as Array<Record<string, any>>) {
    const expressions = ((group.expressions ?? []) as Array<Record<string, any>>).map(linkExpressionWords).join(', ');
    lines.push(`  ${linkedItemWords(group.target ?? {})}${expressions ? `  ← ${expressions}` : ''}`);
    for (const expression of (group.expressions ?? []) as Array<Record<string, any>>) {
      if (expression.driftNote) lines.push(`      ${terminalText(String(expression.driftNote))}`);
    }
    if (group.target?.reach?.message) lines.push(`      ${terminalText(String(group.target.reach.message))}`);
  }
  for (const view of (b.unavailable ?? []) as Array<Record<string, any>>) {
    lines.push(`  ! ${terminalText(String(view.key))}: ${LINK_REASON_WORDS[view.reason] ?? view.reason}${view.retry ? ' (your next save of this text may find the skill)' : ''}`);
    for (const choice of (view.choices ?? []) as Array<Record<string, any>>) lines.push(`      ${linkedItemWords(choice)}  write ${choice.insert}`);
    if (view.more) lines.push('      … more choices: link the one you mean by its id');
    if (view.repair) lines.push(`      Use this ${view.repair.kind}: ${linkedItemWords(view.repair)}  write ${view.repair.insert}`);
  }
  // Names written before links were indexed (links plan L10): no `!`, the server's sentence once, then each with what it
  // finds now (a read: the item and its id; a save's receipt: each choice with the link to write).
  const unconfirmed = (b.unconfirmed ?? []) as Array<Record<string, any>>;
  if (unconfirmed.length) lines.push(`  Not links yet: ${terminalText(String(b.unconfirmedMessage ?? ''))}`.trimEnd());
  for (const view of unconfirmed) {
    lines.push(`    ${terminalText(String(view.key))}`);
    for (const find of (view.finds ?? []) as Array<Record<string, any>>) lines.push(`      finds ${linkedItemWords(find)}`);
    for (const choice of (view.choices ?? []) as Array<Record<string, any>>) lines.push(`      finds ${linkedItemWords(choice)}  write ${choice.insert}`);
    if (view.more) lines.push('      … it finds more');
  }
  if (b.indexing && b.indexing.complete === false) lines.push(`  Not indexed: ${terminalText(String(b.indexing.message ?? b.indexing.reason))}`);
  const omitted = (b.omitted ?? {}) as Record<string, number>;
  const mappings = (Number(omitted.links) || 0) + (Number(omitted.unavailable) || 0) + (Number(omitted.unconfirmed) || 0);
  const said = [
    Number(omitted.attention) ? `${omitted.attention} needing attention` : '',
    Number(omitted.notes) ? `${omitted.notes} with a note` : '',
    Number(omitted.unconfirmed) ? `${omitted.unconfirmed} written before links` : '',
  ].filter(Boolean);
  if (mappings) lines.push(`  Left out: ${mappings} mapping${mappings === 1 ? '' : 's'}${said.length ? ` (${said.join(', ')})` : ''}`);
  if (Number(omitted.previews)) lines.push(`  Left out: ${omitted.previews} choice${omitted.previews === 1 ? '' : 's'}, repair${omitted.previews === 1 ? '' : 's'} or notice${omitted.previews === 1 ? '' : 's'}`);
  for (const limit of (b.limits ?? []) as Array<Record<string, any>>) {
    lines.push(`  Limit: ${limit.reason}${limit.firstSkippedOffset == null ? '' : ` at byte ${limit.firstSkippedOffset}`}: ${terminalText(String(limit.repair ?? ''))}`);
  }
  for (const notice of (b.notices ?? []) as Array<Record<string, any>>) {
    const detail = [notice.kind ? `kind ${notice.kind}` : '', notice.bytes != null ? `${notice.bytes} bytes` : ''].filter(Boolean).join(', ');
    lines.push(`  Notice: ${notice.reason} at bytes ${notice.firstOffset}-${notice.endOffset}${detail ? ` (${detail})` : ''}`);
  }
  if (b.next?.cli) lines.push(`  Read all: ${b.next.cli}`);
  // On an item's own read: what links to it, and the command that lists it.
  if (b.backlinks && typeof b.backlinks === 'object') {
    const count = Number(b.backlinks.count) || 0;
    const shown = b.backlinks.more ? `more than ${count}` : String(count);
    lines.push(`  Backlinks: ${shown} current source${count === 1 && !b.backlinks.more ? '' : 's'}${b.backlinks.next?.cli ? `: ${b.backlinks.next.cli}` : ''}`);
  }
  return lines.map((line) => `${indent}${line}`);
}

/**
 * A write's `linksMatched` receipt (links plan L6): how many sources the write's name made waiting links
 * match, each previewed source by name, kind, id and version with the expressions that matched, whether
 * there are more, and the command that reads the workspace's changes. An absent receipt prints nothing.
 */
export function linksMatchedLines(receipt: unknown, indent = ''): string[] {
  if (!receipt || typeof receipt !== 'object') return [];
  const r = receipt as Record<string, any>;
  const matched = Number(r.matched) || 0;
  const lines = [`Matched waiting links in ${matched} source${matched === 1 ? '' : 's'}:`];
  for (const row of (r.preview ?? []) as Array<Record<string, any>>) {
    const keys = ((row.expressions ?? []) as unknown[]).map((key) => terminalText(String(key))).join(', ');
    lines.push(`  ${linkedItemWords(row.source ?? {})} version ${row.versionId}${keys ? `: ${keys}` : ''}`);
  }
  if (r.more) lines.push('  … and more');
  if (r.next?.cli) lines.push(`  Changes: ${r.next.cli}`);
  return lines.map((line) => `${indent}${line}`);
}

/**
 * A receipt as it reads (`formatReadable`), then its `linksMatched` when the write made a waited name
 * findable, through the printer that cleans its names and keys for the terminal: `rip workspace adopt`,
 * `rip artifact move` (with `--folder` and with `--unfiled`).
 */
export const formatWithLinksMatched: Formatter = (data) => {
  const { linksMatched, ...rest } = data;
  return [formatReadable(rest), ...linksMatchedLines(linksMatched)].join('\n');
};
export const formatWorkspaceAdopted: Formatter = formatWithLinksMatched;
