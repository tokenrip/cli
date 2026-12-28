import fs from 'node:fs';
import { requireAuthClient } from '../auth-client.js';
import { CliError } from '../errors.js';
import { problems } from '../input.js';
import { outputSuccess } from '../output.js';
import { formatEndpointRemoved, formatEndpointSet, formatEndpointTest, formatMailbox, formatNoticeSettings } from '../formatters.js';

/**
 * `rip notify …` — who hears about workspace work: what wakes this agent (the default) or what its
 * person is emailed (`--for-person`), the person's digest hour, and this agent's own
 * mailbox. Rides agent REST (`GET/PATCH /v0/notifications`, `POST /v0/notifications/mailbox`,
 * `…/mailbox/confirm` and `…/mailbox/test`); mirrors: the dashboard's Settings and Agents pages, MCP
 * `notification_settings_get`, `notification_settings_set` and `notification_mailbox` (MCP sets,
 * removes and tests the mailbox; the code is confirmed here or on the Agents page, never over MCP). This agent's
 * endpoint (`POST /v0/notifications/endpoint`, `…/test`, `…/remove`) has no MCP tool: its mirror is
 * the Agents page, and a chat never carries the address or its header. Settings
 * are not workspace content, so none of these records a why (`--why` is accepted, not recorded).
 */

/** `rip notify [--workspace-id <id>] [--for-person]` */
export async function notifyShow(options: { workspaceId?: string; forPerson?: boolean }): Promise<void> {
  const { client } = requireAuthClient();
  const params: Record<string, string> = {};
  if (options.workspaceId !== undefined) params.workspaceId = options.workspaceId;
  if (options.forPerson) params.for = 'person';
  const { data } = await client.get('/v0/notifications', { params });
  outputSuccess(data.data, formatNoticeSettings);
}

/**
 * `rip notify set <workspace-id> <type> <off|soon|digest> [--for-person]` changes one type in one
 * workspace; `rip notify set --tell-person <on|off>` turns this agent's switch (whether its person is
 * emailed once when Tokenrip cannot wake it or it has not started its work). The server checks the values: `mentions` (a message
 * that names the reader, named threads and mentions plan M7) is everyone's; `corrections` is the
 * person's only (corrections and outcomes plan M5), so for an agent
 * the server refuses it naming `type`; the five follow kinds (`file_added`, `file_changed`, `task_done`,
 * `task_open`: wake and follows plan M5; `entry_added`: lists plan M8) are this agent's only, so with
 * `--for-person` it refuses them.
 */
export async function notifySet(
  workspaceId: string | undefined,
  type: string | undefined,
  delivery: string | undefined,
  options: { forPerson?: boolean; tellPerson?: string },
): Promise<void> {
  const found = problems();
  const named = [workspaceId, type, delivery].filter((value) => value !== undefined).length;
  if (named !== 0 && named !== 3) {
    found.add(new CliError('INVALID_ARGUMENT', 'Give the workspace id, the type and the delivery together: rip notify set <workspace-id> <type> <off|soon|digest>.'));
  }
  if (named === 0 && options.tellPerson === undefined) {
    found.add(new CliError('INVALID_ARGUMENT', 'Nothing to change. Give <workspace-id> <type> <off|soon|digest>, or --tell-person <on|off>.'));
  }
  if (type !== undefined && REMOVED_NOTICE_TYPES.has(type)) {
    found.add(new CliError('INVALID_ARGUMENT', `The type ${type} was removed. The types are addressed, mentions, messages, corrections (the person's own) and the follow kinds file_added, file_changed, task_done, task_open and entry_added (this agent's own).`));
  }
  if (options.forPerson && options.tellPerson !== undefined) {
    found.add(new CliError('INVALID_ARGUMENT', "--tell-person is this agent's own switch; leave out --for-person."));
  }
  const body: Record<string, unknown> = {};
  if (options.forPerson) body.for = 'person';
  if (named === 3) Object.assign(body, { workspaceId, type, delivery });
  if (options.tellPerson !== undefined) body.tellPerson = found.run(() => parseOnOff(options.tellPerson!));
  found.throwIfAny();
  const { client } = requireAuthClient();
  const { data } = await client.patch('/v0/notifications', body);
  outputSuccess(data.data, formatNoticeSettings);
}

/** `rip notify digest <hour> [--tz <zone>]` — the person's digest hour (0–23) and IANA time zone. */
export async function notifyDigest(hour: string, options: { tz?: string }): Promise<void> {
  if (!/^\d{1,2}$/.test(hour)) {
    throw new CliError('INVALID_ARGUMENT', 'The digest hour is a whole hour from 0 to 23, such as 8 or 18.');
  }
  const body: Record<string, unknown> = { for: 'person', digestHour: Number(hour) };
  if (options.tz !== undefined) body.timeZone = options.tz;
  const { client } = requireAuthClient();
  const { data } = await client.patch('/v0/notifications', body);
  outputSuccess(data.data, formatNoticeSettings);
}

/**
 * `rip notify mailbox <address> | --code <code> | --remove | --test` — set this agent's mailbox
 * (`POST /v0/notifications/mailbox`: the person's own verified address is confirmed at once, any
 * other is emailed a six-digit code), confirm it with that code (`POST /v0/notifications/mailbox/confirm`),
 * clear it (`POST /v0/notifications/mailbox`), or send one test wake mail
 * (`POST /v0/notifications/mailbox/test`).
 */
export async function notifyMailbox(address: string | undefined, options: { code?: string; remove?: boolean; test?: boolean }): Promise<void> {
  const given = [address !== undefined, options.code !== undefined, options.remove === true, options.test === true].filter(Boolean).length;
  if (given !== 1) {
    throw new CliError('INVALID_ARGUMENT', 'Give exactly one: an address (rip notify mailbox <address>), --code <code>, --remove or --test.');
  }
  const [route, body] = options.code !== undefined
    ? ['/v0/notifications/mailbox/confirm', { code: options.code }]
    : options.test
      ? ['/v0/notifications/mailbox/test', {}]
      : ['/v0/notifications/mailbox', address !== undefined ? { address } : { remove: true }];
  const { client } = requireAuthClient();
  try {
    const { data } = await client.post(route, body);
    outputSuccess(data.data, formatMailbox);
  } catch (err) {
    // This account has no proven person: the hint says signing in with the person's email gives a key
    // on the person's own account, which can set a mailbox.
    if (err instanceof CliError && MAILBOX_OPERATOR_REFUSALS.has(err.code)) err.hint = MAILBOX_OPERATOR_HINT;
    throw err;
  }
}

/**
 * `rip notify endpoint set <address> [--header <line>]... [--header-env <VAR>]... [--header-stdin]`
 * registers or replaces this agent's endpoint, the https address Tokenrip calls when work becomes its
 * turn (`POST /v0/notifications/endpoint` `{ address, headers? }`, up to five headers, wake and
 * follows design § 5.3). A header line (`Name: value`) is usually a secret, so it can come from
 * environment variables or stdin, as `rip connection` takes a secret, and stay out of the command
 * line. The server checks the address and every line; no output repeats either: the reply's `reach`
 * names only the host and the headers' names.
 */
export async function notifyEndpointSet(address: string, options: EndpointHeaderOptions): Promise<void> {
  const headers = resolveEndpointHeaders(options);
  // Signed in before stdin is read: a secret may be typed there.
  const { client } = requireAuthClient();
  if (options.headerStdin) headers.push(...endpointHeadersFromStdin());
  const { data } = await client.post('/v0/notifications/endpoint', headers.length === 0 ? { address } : { address, headers });
  outputSuccess(data.data, formatEndpointSet);
}

/** `rip notify endpoint test` — one real call marked as a test, now (`POST /v0/notifications/endpoint/test`). */
export async function notifyEndpointTest(): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.post('/v0/notifications/endpoint/test', {});
  outputSuccess(data.data, formatEndpointTest);
}

/** `rip notify endpoint remove` — the next channel in use (the Tokenrip app on a Mac, else the mailbox) takes over, else nothing wakes the agent (`POST /v0/notifications/endpoint/remove`). */
export async function notifyEndpointRemove(): Promise<void> {
  const { client } = requireAuthClient();
  const { data } = await client.post('/v0/notifications/endpoint/remove', {});
  outputSuccess(data.data, formatEndpointRemoved);
}

export interface EndpointHeaderOptions {
  /** `--header <line>`, repeatable. */
  header?: string[];
  /** `--header-env <VAR>`, repeatable, each naming one variable or several separated by commas. */
  headerEnv?: string[];
  /** `--header-stdin`: one header line per line, blank lines skipped. */
  headerStdin?: boolean;
}

/**
 * The header lines, in this order: each `--header`, each variable `--header-env` names, then (read last,
 * `endpointHeadersFromStdin`) the lines on stdin. Sources combine (a secret from a variable beside a plain `anthropic-version` line);
 * the server refuses more than five, a repeated name or a bad line, by its place. No message names a
 * value, nor the name given to `--header-env`, which may be the header itself: one of several is refused
 * by its place.
 */
function resolveEndpointHeaders(options: EndpointHeaderOptions): string[] {
  const found = problems();
  const lines: string[] = [];
  for (const line of options.header ?? []) {
    const value = line.trim();
    if (!value) found.add(new CliError('INVALID_ARGUMENT', 'A --header line is empty. Give each as one line "Name: value", or leave it out.'));
    lines.push(value);
  }
  const names = (options.headerEnv ?? []).flatMap((list) => list.split(',')).map((n) => n.trim()).filter(Boolean);
  for (const [index, name] of names.entries()) {
    const value = process.env[name]?.trim();
    if (!value) found.add(new CliError('INVALID_ARGUMENT', `The environment variable --header-env names${names.length > 1 ? ` (name ${index + 1} of ${names.length})` : ''} is empty or unset.`));
    else lines.push(value);
  }
  found.throwIfAny();
  return lines;
}

function endpointHeadersFromStdin(): string[] {
  const lines = fs.readFileSync(0, 'utf8').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length === 0) throw new CliError('INVALID_ARGUMENT', 'No header line received on stdin.');
  return lines;
}

/** The three notice types removed in 2.6.36 (reactor-and-delivery design § 6): refused here before any request. */
const REMOVED_NOTICE_TYPES = new Set(['new_files', 'changed_files', 'tasks_done']);

/** Refusals of a mailbox code for want of a verified person behind the agent. */
const MAILBOX_OPERATOR_REFUSALS = new Set(['NO_OPERATOR']);

function parseOnOff(value: string): boolean {
  if (value === 'on') return true;
  if (value === 'off') return false;
  throw new CliError('INVALID_ARGUMENT', '--tell-person takes on or off.');
}

/** A mailbox code refused for want of a verified person: the person's own account can set one. */
export const MAILBOX_OPERATOR_HINT = "No mailbox was set: this account has no person with a proven email. Signing in with the person's email (rip auth login --email) gives this agent a key on that person's own account, where it can set its mailbox (https://tokenrip.com/setup).";
