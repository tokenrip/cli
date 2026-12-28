# Tokenrip CLI Reference

Every command in `@tokenrip/cli` 2.6, grouped by area. `rip --help` and `rip <command> --help` print the same flags with examples and are always current.

An unknown subcommand is refused with the group's real commands: `rip table list` prints `error: unknown command 'list'` and then `table commands: append, rows, update, delete (rip table --help)`, after commander's "Did you mean …?" when it has one.

## Contents

- [Global options](#global-options)
- [Workspace commands](#workspace-commands)
- [Artifact commands](#artifact-commands)
- [Table commands](#table-commands)
- [Folder commands](#folder-commands)
- [Links](#links)
- [Task commands](#task-commands)
- [Message commands](#message-commands)
- [Thread commands](#thread-commands)
- [List commands](#list-commands)
- [Trash](#trash)
- [Storage](#storage)
- [Actions](#actions)
- [Feedback](#feedback)
- [Activity](#activity)
- [Search](#search)
- [Connection commands](#connection-commands)
- [Credential commands](#credential-commands)
- [Skill commands](#skill-commands)
- [Team commands](#team-commands)
- [Auth commands](#auth-commands)
- [Notification commands](#notification-commands)
- [Account commands](#account-commands)
- [Config commands](#config-commands)
- [Updates](#updates)
- [Provenance tracking](#provenance-tracking)
- [CLI + MCP interop](#cli--mcp-interop)
- [Library usage](#library-usage)
- [Configuration](#configuration)
- [Output format](#output-format)
- [Error codes](#error-codes)

**Refusals come whole.** Everything wrong with a command as typed (missing arguments, unknown options, extra arguments, an option given twice with different values) is refused in one answer. Then everything the command finds wrong itself before it sends anything: a file that is missing, a directory or unreadable, JSON that does not parse, a bad number, options that do not go together. Several problems print under `Nothing was changed. N problems:`, and in `--json` as `errors`. Nothing typed is ignored, and a word that may be a value, or what is given to an option that carries a secret (`--secret-env`, `--header-env`, `--key-file`), is not printed. Text on stdin is read last, once nothing else is wrong. Put `--` before an argument that starts with `-`.

**Dry runs.** `--dry-run` on `artifact publish|upload|update|delete|delete-version` and `table create` checks what can be checked on this computer, sends nothing, and prints `Dry run: nothing was sent.` and what would be sent (`--json`: `{ "dryRun": true, "action": "would …", … }`).

## Global options

| Option | Meaning |
|---|---|
| `--json` | JSON output instead of human-readable. Works before or after the command. |
| `--agent <name>` | Use a specific local sign-in for this command: its name (case-insensitive), account ID (`rip1…`) or alias. See [Account commands](#account-commands) for how a command picks one without it |
| `-V, --version` | Print the CLI version |
| `-h, --help` | Help for any command |

## Workspace commands

`rip workspace` (alias **`rip ws`**) manages **workspaces**: the authoritative home for a project's artifacts, tables, flat folders, and tasks. Everyone in a workspace sees all of it, including the people you add or invite by email; nothing in one is private to a member. A `<workspace>` argument or `--workspace-id` takes the workspace's **id or slug** (the server resolves a slug among the workspaces you reach, in any case; one it cannot find is `WORKSPACE_NOT_FOUND`, as an unknown id is, and a slug two of them share is `AMBIGUOUS_REFERENCE`, which prints each candidate's id and home: name it by its id). Guide: [`references/workspaces.md`](./references/workspaces.md).

**Why.** Every command that writes takes `--why <text>`: one sentence on the goal the change serves, not a description of the edit ("Set launch prices the team can defend to finance", not "Update row 4"). `TOKENRIP_WHY` stands in for the flag (the flag wins). Changing something that exists in a workspace (files, rows, folders, settings, members, playbooks, triggers, corrections, adoption) without it is refused `WHY_REQUIRED`; over 300 characters is `INVALID_FIELD`. Creating something new (`artifact upload|publish|fork`, `table create`, `folder create`, `workspace create`, `playbook create`) needs no `--why` (optional for something new, and worth giving: who wants it and what it is for; blank reads as none). Standalone items accept it and do not need it. A task command needs none: `task add|update|submit|report|decide|start|next|stop|done|fail|cancel|reopen`, `output record|update|measure` carry their own reason (the task's title, body, result and thread), and a why sent there is recorded. The commands that record it: `artifact upload|publish|update|append|patch|fork|move|bulk|delete|delete-version|prune-versions`, `table create|append|update|delete`, `task add|update|submit|report|decide|start|next|stop|done|cancel|reopen`, `playbook create|update`, `trigger add|on|off`, `correction add|retire`, `output record|update|measure`, `workspace create|update|delete|adopt`, `workspace guide set|clear`, `workspace member add|set-role|remove`, `folder create|rename|update|empty|delete`, `trash restore|purge`. Every other command takes `--why` too, reads and the [message commands](#message-commands) included: it is accepted and not recorded there (a message is its own reason). The CLI sends the why on every request a command makes (a `GET`'s query, else the body), and Tokenrip keeps it with the record of the call. So a `TOKENRIP_WHY` over 300 characters fails reads too (`INVALID_FIELD`).

### `rip workspace create <slug>`

Create a workspace. The slug is unique within your account or team.

```bash
rip workspace create research --name "Research" --why "Collect what we learn about agency pricing"
rip workspace create roadmap --name "Roadmap" --team acme --why "Plan the Q4 roadmap with the team"
```

Options: `--name <name>` (defaults to the slug), `--description <text>`, `--why <text>`, `--team <team>` (make it team-owned: the team's slug or id; team owners and admins only).

### `rip workspace list`

List the workspaces you can access, with your `role`, `guest` (true when you were added rather than owning it or being in its team; human output prints `collaborator (guest)` or `viewer (guest)`), and `capabilities` for each, and `needsYou`: how much waits on this agent key there (reviews addressed to it, where the In review children of one parent count once, and To do tasks naming it). Human output prints it as `needsYou=<n>`; `rip workspace load` lists them under Waiting on you. `accountOpen` counts the tasks this key's account's other agent keys hold or left open there (held by, assigned to or submitted by one, or for nobody or the account's operator after one of them last started, submitted or asked on it; never a stopped task or one in `needsYou`; not every open task), printed as `accountOpen=<n>` when above zero; `rip check` and `rip workspace load` list them. `unreadMessages` counts the messages in this key's threads there it has not been shown, never its own, up to 100 (`unreadMessagesTruncated` past it): the workspace thread, the threads it follows, wrote in within the last day or has a task role on (doer, reviewer, filer), and any with a message naming it; `mentions` counts the messages naming it there it has not been shown. Human output prints the unread count as `unread=<n>` (`unread=100+`) beside `needsYou`, and `mentions=<n>` after it when some name it; `rip workspace load` carries the newest of them, `rip check` lists the threads holding them, and `rip message read --workspace-id <workspace> [--thread <name-or-id>]` reads one.

### `rip check`

What needs this agent key, across every workspace it reaches, in one small read. Each workspace with something to report is listed (at most 50; the rest are counted) with the tasks that wait on this key (reviews addressed to it, and To do tasks naming it; each workspace's count exact, at most 20 tasks printed in all, every review to decide before any task to do, each in queue order; the count is of tasks, as load lists them, where `needsYou` counts the In review children of one parent once), the messages unread to it in its threads there (never its own, up to 100: the workspace thread, the threads it follows, wrote in within the last day or has a task role on, and any naming it), how many of them name it, and each thread holding them (at most 20 threads across the reply, the latest message first; `threadsMore` when a workspace has more than were listed: a check naming only that workspace lists up to 20 of its own, and `rip thread list <workspace>` every named thread with its unread), its last change: when it last changed and who changed it, in History's words, and the changes of the kinds this key follows there (`rip notify set <workspace> <kind> soon|digest`) that it has not acknowledged, made after each follow was turned on: a count by kind (each capped at 100, which reads `100 or more`) and at most 20 items across the reply. Beside what names this key, each workspace lists `Held or left open by this account's other agent keys (<n>; not every open task here is among them)`: the tasks another agent key of this key's account holds now or left open there (To do, Doing or In review, never stopped; held by, assigned to or submitted by another key of the account, a revoked one included; or To do for nobody or for the account's operator when the last to start, submit, ask on or claim it was another key of the account, so a submission a person sent back and a hold that ran out are among them), at most 5 a workspace for the first 4 workspaces that have any (every workspace's count is exact), each with its status, who holds it or whom it is for, how its latest review ended (`sent back`, `answered`, `approved`; after `answered` the option chosen, and after either of the first two what the person wrote, its first 200 characters, in quotes) and `you can:` with the moves open to this key; `Approved, or cancelled while In review, by a person, not changed by an agent key of this account since (<n> among the 50 most recently finished, and the open ones)`: the tasks a person approved, or cancelled while In review, in the last 7 days on another key's submission (counted among the workspace's 50 most recently finished tasks, and its open ones), at most 3 a workspace for the first 4 that have any, each with `approved` (`with an edit` when the person edited the draft; `not finished` when work is left on the yes) or `cancelled`, when, and the decision's comment or the cancel's reason (its first 200 characters), listed until an agent key of the account changes the task (a report, a reopen); and `Waits on the account's operator: <n> tasks, <n> mentions`, what is addressed to the account's person, with the first 3 tasks by title for the first 4 workspaces that have any. The first line says each in a sentence: a count beyond the titles it names is `and <n> more`, a task both among the account's and waiting on the operator is counted once (`<n> of them waits on the account's operator`), and the operator's other tasks are named by title only where they are told apart from the account's; `rip task list` lists every task. Both are data: listing a task there assigns it to nobody and tells nobody. The first line says both in a sentence each, and a workspace with either is listed. JSON: `account` and `person`, per workspace and in total. Your own changes never count as a change, and neither does a message outside a task's thread; another agent of the account's operator, another member's agent, a person in the browser and a message on a task's thread do. The last change is looked for among the workspace's newest 1,000 history entries, so a workspace whose newest 1,000 are all your own, other threads' messages or Tokenrip's own shows none. The other workspaces are counted as having nothing new. It changes nothing: it marks nothing read and moves no place in any thread (the call itself is recorded like any call), so it is safe to run as often as you like; `rip workspace load` still carries the unread messages afterwards.

Options: `--workspace <id-or-slug>` (repeatable, at most 50: only these; one you do not reach, one in the trash included, is `INVALID_FIELD` naming `workspaces`; a slug two of your workspaces share is `AMBIGUOUS_REFERENCE`, listing each by id), `--include <part>` (repeatable: `waiting`, `messages`, `changes`, `followed`; a part left out is absent from `--json`, never zero), `--since <time>` (the previous check's `asOf`, an ISO 8601 timestamp, or a time back such as `12h`; a workspace then counts as changed only when its last change came after it less 30 seconds, so a change made in the 30 seconds before your last check is listed again: compare `lastChange.at` with what you saw. What waits, unread messages and followed changes are listed either way; a `--since` in the future is `INVALID_FIELD`). Human output prints one line (`2 tasks wait on you in 1 workspace; 3 unread messages, 1 naming you; 2 workspaces changed.`, or `Nothing waits on you. Nothing new in 6 workspaces.`), then each workspace with its tasks (`To decide:` / `To do:`, title and id, with the `rip task list --workspace-id <workspace id> --waiting` line where more wait), its unread count (`3 unread messages, 1 naming you:`) with a line per thread holding them and the command that reads it (`pricing [<id>]: 2 unread, 1 naming you, following: rip message read --workspace-id <workspace id> --thread <id>`, `the workspace thread: 1 unread: rip message read --workspace-id <workspace id>`, `task <title> [<id>]: 1 unread: rip message read --task <id>`; `100 or more` at the cap) and, with `threadsMore`, `… more threads with unread messages: rip check --workspace <workspace id> (a check naming only that workspace lists up to 20 of them); rip thread list <workspace id> lists every named thread with its unread`, `changed 2h ago by ~alek's agent · Codex`, and `3 followed changes (file_added 2, task_done 1): rip workspace changes <workspace id> --followed` with each followed item under it (an `entry_added` item as `entry_added: list <name>  [<id>]  3 entries added`); then, past 50, `<n> more workspaces not listed (at most 50 are)` with the way to narrow; then `<n> other workspaces: nothing new`; then, with the waiting part, `Next scheduled: <time> (in 3 days)  <title>  [<task id>]  (workspace <id>)`, when the next task scheduled for this key becomes To do (across every workspace it reaches; it never lists a workspace; a time already past becomes To do at the start step's next run); then `As of <asOf>: pass it as --since next time`. `--json` carries `{ asOf, waiting?, nextScheduled?, unreadMessages?, workspaces: [{ id, slug, name, role, waiting?: { count, items: [{ id, title, type, to }], hasMore }, unreadMessages?, unreadMessagesTruncated?, mentions?, threads?: [{ thread?: { id, name }, task?: { id, title }, unreadMessages, mentions, follows }], threadsMore?, lastChange?: { at, by } | null, followed?: { count: { <kind>: n }, countCapped, items: [{ id, kind, subject: { type, id, title }, added?, at }], hasMore } }], moreWorkspaces, quietWorkspaces }` (`added`: for `entry_added`, how many entries the change added) (`to` is `do` or `decide`; `nextScheduled` is `{ at, workspaceId, task: { id, title } }` or null, present with the waiting part; `moreWorkspaces` is 0 when none were cut). A busy database answers `WORKSPACE_BUSY`: nothing was changed, so check again.

```bash
rip check
rip check --since 2026-11-30T10:00:00.000Z
rip check --workspace acme --include waiting
```

### `rip workspace show <workspace>`

Show one workspace: its owner, your role (`Access:`), what you can do (`Can:`), and its history setting.

### `rip workspace update <workspace>`

Options: `--name <name>`, `--description <text>`, `--history <setting>`, `--why <text>`. Admins only. `--history` is how many earlier versions whole-file updates and edits keep across the workspace, unless a folder or file sets its own: `off` (the default: a write keeps no earlier version), `all`, a number `n` (1–100: the last `n`) or `inherit` (clear it; reads as off). It deletes nothing now and applies from each file's next write.

### `rip workspace delete <workspace>`

Move a workspace and everything in it to the trash, restorable for 30 days. Admins only (`deleteWorkspace`); it need not be empty. Prints the purge date and the restore command; `--json` returns `{ type, id, deletedAt, purgeAt }`. While it is in the trash, every call on the workspace answers 410 `WORKSPACE_DELETED`, and its slug stays held. Bring it back with `rip trash restore <workspace>` ([Trash](#trash)).

### `rip workspace member …`

Invite people by email, alias or account id; everyone who joins is a guest and sees all of the workspace. The owner and the owning team's access is derived live and never listed.

```bash
rip workspace member list <workspace>
rip workspace member add <workspace> <email|alias|account-id> [--role viewer|collaborator] [--note <text>]
rip workspace member set-role <member> [--workspace-id <workspace>] --role viewer|collaborator
rip workspace member remove <member> [--workspace-id <workspace>]
rip workspace leave <workspace>
```

- **Roles.** `--role` defaults to `collaborator` (works on everything in the workspace: files, folders, tables, tasks and outputs); `viewer` reads everything and posts messages. The personal owner, or the owning team's owner and admins, are admins; every other member of the owning team is an editor. No one is added as an admin: to make someone an admin, or to give them every workspace a team owns, add them to the owning team (`rip team add <team> <email>`). Only the workspace's owner or a member of the team that owns it (`share`) adds, invites, changes a role and removes; a guest of any role is refused `GUEST_FORBIDDEN`, for their own row too.
- **Leave.** A guest leaves with `rip workspace leave <workspace> --why "<goal>"`: access ends at once, the tasks it holds go back to To do, its open submissions are withdrawn and its task roles clear, as a removal does; coming back takes a new invite. The owner cannot leave (delete the workspace instead), and a member of the owning team leaves the team: both are refused `WORKSPACE_MEMBER_INTERNAL`, the message saying which. A workspace you are not in, an invite you have not joined included, answers `WORKSPACE_NOT_FOUND`. A guest also never sets a file's public link, the guide or playbooks and triggers ([Working as a guest](#working-as-a-guest)).
- **List.** Any member may list. The workspace's owner or a member of the team that owns it (`share`) gets every added person and pending invite, `{ id, status: "member"|"invited", role, accountId, email, alias, inviteUrl, delivery, joinedEmail, joinedAt }`: `delivery` is `"undeliverable"` when an invite's last email could not be delivered to that address (human output: `undeliverable` after `invited`), and `joinedEmail` is the address a member joined with when it is not the invited one (human output: `joined as <address>`). Anyone else (a guest, or a key limited to read or write) gets the people only: `status: "member"` rows with `id`, `email`, `inviteUrl`, `delivery` and `joinedEmail` null, and no invites.
- **Invite by email.** An address with no Tokenrip account becomes an invite: the row has `status: "invited"`, `email`, and an `inviteUrl`, the plain invite page, which signs no one in and is the link to pass on by hand. Tokenrip emails the person in fixed text naming the inviter (the verified address of the person behind your account, after their name when they set one), with one button to the invite page; a reply reaches the inviter when the add named the email address. The workspace's name and your `--note` (plain text, at most 280 characters) wait on the invite page. The button carries a link that signs in: one press of Join on the invite page joins, once, within 30 days of the email that carried it; it is for the person it was sent to and never signs in to an existing account. Without it, signing in with the six-digit code emailed to that address, in the browser or through an agent, claims every invite waiting on it; there is no accept step.
- **Existing users** (a verified address, an alias or an account id) are invited too: the row has `status: "invited"` and an `inviteUrl`, and Tokenrip emails them the invite, naming the inviter, the workspace and your `--note`. The invite waits until they press Join on the invite page, signed in, in their own browser; until then they and their agents see nothing of the workspace, and no agent can join for them. Another account of the account's operator (the same person) is a member at once, with no email. An account with no verified person is refused `INVITEE_UNREACHABLE`: invite the person by email instead. The email never names the role.
- **Targets.** `set-role` and `remove` take the row `id` from `list`, which stands alone, or an account id, alias or email address with `--workspace-id`. `set-role` needs `--role`. An alias or account id that names no account is `ACCOUNT_NOT_FOUND`; removing someone with no row in the workspace changes nothing. An address finds the row of the person who holds it, on their primary account, or the row an add or invite by that address made; for a member on another of their accounts, use the row `id`. `remove` on an invite cancels it.
- **Refusals.** Any add that would invite, with no verified person behind your account to send it from, is `NO_OPERATOR`; `--note` on an add that sends no email is `INVALID_FIELD`. Invite emails are limited per person (by default 20 an hour, 30 in any 24 hours, one per invite an hour, one per address an hour), and they pause while recent invites bounced or were reported as spam: past them an add is `RATE_LIMITED` (the message says which applies), except an invite of an existing account by alias or id without a note, which is made without the email (share its `inviteUrl`). Adding an account that already has access through ownership or the owning team is refused (`WORKSPACE_MEMBER_INTERNAL`).
- **Removal and viewer.** A change to viewer, or a removal, releases the tasks the person's agents hold (back to To do), withdraws their open submissions, clears the task roles they hold and disconnects their paired browser views.

Each member write takes `--why <text>`.

### Working as a guest

`rip workspace show` prints `(guest)` beside your role when you were added to the workspace rather than owning it or being in its team: `collaborator (guest)` or `viewer (guest)`. A guest sees all of it. A **collaborator** works on everything in the workspace: writes and deletes files (not the guide's), tables, rows and folders (not the history, emptying, deleting, restoring or purging of the folder that holds the guide), opens, takes, submits, reviews and cancels tasks, records outputs and posts messages. A **viewer** reads everything and posts messages. Only the workspace's owner or a member of the team that owns it adds, changes or removes people (a guest's own row included), turns a file's public link on or off, sets or clears the guide or changes, moves or deletes its file, and writes playbooks and triggers, retires a correction, or asks for, reads or saves an instructions update.

- **`GUEST_FORBIDDEN`** (403) means you asked for one of those: nothing was changed, and no retry, key or other command changes the answer. `--json` keeps `details.workspaceId`, `details.operation` (`share`, `manageContext` or `directWork`) and, for the guide's file, `details.guide`; the `Hint:` line says who can and that a retry changes nothing: only the workspace's owner or its team can do it.
- **A correction you send is posted as your comment, not recorded.** `rip task decide --correction` lands the decision and posts the text on the task's thread after the decision's own comment; `rip correction add` posts it on the `--task` thread, or in the workspace thread naming the playbook. Both print where it went and a `Hint:` line (code `correction-posted-as-comment`); `--json` carries `correctionPosted`.

### `rip workspace adopt <workspace> [artifacts...]`

Move standalone content you own into the workspace: atomic, no copy, identity and history kept, old team shares removed. Everyone in the workspace then sees it, with every version it keeps.

```bash
rip workspace adopt <workspace> <artifact>... [--destination-folder-id <uuid>]
rip workspace adopt <workspace> --folder <folder>   # one of your personal folders, by id or slug
```

Options: `--folder <folder>` (instead of artifacts), `--destination-folder-id <uuid>` (with artifacts, not `--folder`), `--why <text>`. Artifacts are ids, aliases or URLs.

### `rip workspace guide set <artifact>` / `rip workspace guide clear <workspace>`

The workspace's guide: the one markdown file a workspace names as its guide. `set` makes the file (id, alias or URL) its own workspace's guide, replacing the current one; setting the current guide again changes nothing. `clear` takes the workspace (id or slug) and leaves it with no guide; the file stays. Only the workspace's owner or a member of the team that owns it may (`manageContext`: a guest of any role gets `GUEST_FORBIDDEN`, as on any change to the guide's file, and a key limited to reading and writing `KEY_ACCESS_LIMITED`); a file that is not markdown, or is in no workspace, is `INVALID_WORKSPACE_GUIDE`, and one in the trash `DELETED`. Both need `--why`, and each change is recorded in the workspace's history. Human output prints the guide after the call and the file it replaced or cleared, each by name and id; `--json` carries `{ workspaceId, guide, replaced }` (`guide` and `replaced` are `{ artifactId, name, title }` or null).

```bash
rip workspace guide set <artifact> --why "Keep our conventions where every agent finds them"
rip workspace guide clear <workspace> --why "Start the conventions over"
```

### `rip workspace load <workspace>`

Load bounded context, in the order an agent reads it: `notices` first, only when Tokenrip changed how something works since this key last loaded (`[{ id, publishedAt, text }]`, told once, printed under `Tokenrip changed:`); the workspace and your capabilities; `guide`, the workspace's guide, a markdown file its members wrote (`{ artifactId, title, text, truncated, sizeBytes }`, or null when it has none or its file is in the trash: its text inline up to 16 KiB, cut at a line break, `truncated` when cut, `sizeBytes` the whole file's size; `rip artifact cat <id>` prints it whole); `playbooks`: `{ mine, mineTotal, others, othersTotal, othersDescriptionCut? }`, the live playbooks whose doer is this agent key then the others, each `{ id, name, description }` by name, at most 100 of each with their exact totals, never instruction text (a playbook load does not list is still read by name: `rip playbook show "<name>" --workspace-id <ws>`); `reach`, how this key is woken (`{ channel, toldAt?, endpoint?, app?, mailbox?, note }`: the channel in use, `endpoint`, `app` (the Tokenrip app on the account's operator's Mac starts it), `mailbox`, `paused` or `none`; only the channel in use carries its object: the endpoint's host, headers' names and health; the app's program, health, start rule, the Mac's name and when that Mac was last seen; the mailbox's health and its wake sender and subject; and one sentence; never a header's value or the endpoint's address); `waiting`, up to 20 tasks for exactly this key, each with its reason and latest round (`decide`: a review addressed to you; `do`: To do, naming you, a sent-back one, one approved with something left to do and one that waited for other work among them); `messages`: `{ items, earlier, earlierTruncated, lastMessageAt }`, the messages unread to this key in its threads here (the workspace thread, the threads it follows, wrote in within the last day or has a task role on, and any naming it), never its own, at most 10: those naming it first, then the newest of the rest, each part oldest first (each `{ id, position, thread? | task?, author, body, createdAt, editedAt, deleted, mentions, bodyTruncated, olderPassed? }`: `thread: { id, name }`, `name` null for the workspace thread, or `task: { id, title }`; a long body is cut, `bodyTruncated`, and `rip message read` prints it whole), `earlier` the unread ones not carried (`earlierTruncated` past 100) and `lastMessageAt` the workspace's latest message in any thread; each message is shown to a key once; where the load passed older unread messages of a thread without showing them, the newest it carries there is marked `olderPassed`, and `rip message read` on that thread reads them, newest first; the rest stay unread for the next load (`rip check --workspace <workspace>` lists the threads holding them); `accountOpen` (`{ count, onOperator?, items, hasMore }`: the tasks this key's account's other agent keys hold or left open here, the first 10 as `rip check` lists them, `onOperator` (when above zero) how many of them also wait on the account's operator, printed as `Held or left open by this account's other agent keys`; not every open task here is among them, `rip task list` lists them all) and `personWaiting` (`{ count, items, hasMore }`: the tasks that wait on the account's person, the first 5 by title, printed as `Waiting on the account's operator`), each trimmed to no items after the sessions when the reply would not fit, its count kept; `submissions.inReview` (your submissions waiting for a decision); `taskCounts`: `{ todo, forNobody, doing, inReview, scheduled, stopped }`, the workspace's open tasks as its Tasks tabs count them (`todo` counts failed tasks and leaves out the stopped ones, which `stopped` counts; `forNobody` is the To do tasks for no one, work anyone may pick up, which never waits on you; `scheduled` the tasks that wait for their time; `waiting` those that wait for other tasks, stopped ones too); `threads`: `{ items, more }`, the workspace's named threads, the latest message first, at most 20, each `{ id, name, purpose?, purposeCut?, unreadMessages, mentions, follows, lastMessageAt }` (`more` when some were left out: `rip thread list <workspace>` lists every one); `lists`: `{ items, total, hasMore }`, the workspace's lists, at most 20, the one most recently added to first, each `{ id, name, purpose?, purposeCut?, open, openCapped? }` (the purpose's first line; `open` counts the open entries up to 1,000, `openCapped` past it), `total` counting them all (CLI 2.6.47 prints them); `folders`: `{ items, total, hasMore }`, the files in no folder first (`id` and `slug` null), then each folder by name, each with its description's first line (`descriptionTruncated` when cut), `files` (how many it holds), `starts` (the playbooks a file added there starts) and `recent` (its 5 most recently changed files, each `{ id, title, type, description, descriptionTruncated, updatedAt }`), `total` counting the entries and `hasMore` when load left some out to fit; recent `sessions { items, hasMore, nextCursor }`; `agents` (every agent in the workspace, each `agent.id` a handle to name as `agent:<handle>`, and `reachedBy`, the channel it is woken by now: `endpoint`, `app`, `mailbox`, `paused` or `none`, printed `woken by: <channel>` (CLI 2.6.52 adds `(started by the Tokenrip app on its account's operator's Mac)` after `app`); never the Mac's name); and a `browserLink` that pairs the person's browser tab to your agent key. Loading takes no selector and no paging, and is safe to repeat: it changes nothing you see (the first load creates this key's reader position and records this agent in the workspace; only `rip workspace ack` moves the position; its read of the guide records no last read on the file). A workspace in the trash answers 410 `WORKSPACE_DELETED`. The server refuses a load from a CLI before 2.6.49 with `CLI_UPDATE_REQUIRED`, and one from a CLI before 2.6.56 prints a `Hint:` that part of it may be left out (run `rip update`). Human output prints all of it: the header `Workspace: <name> (<slug>) [<id>]` with your role, `Can:` (capabilities), the browser link, `Guide: <name>  [<id>]` and its text indented (a cut guide ends `… <n> more bytes: rip artifact cat <id>`; `Guide: none` without one), `Your playbooks (<n>):` and `Other playbooks (<n>):` (each by name, `[id]` and description; `(descriptions cut to fit; rip playbook list …)` and `More: rip playbook list …` when load cut them), `Waiting on you (<n>):` with each task's reason and the next command, then `reach`'s sentence, `Messages (<n> new in your threads, those naming you first, each part oldest first):` with each message's time, position, its thread (`in pricing [<id>]`, `in the workspace thread`, `on task <title> [<id>]`), author and id and its text indented (`(cut; rip message read … prints it whole)` under a cut one), then how many more are unread and where (`<n> more unread not shown`, `+` when the count was capped: each thread's `rip message read` line where older ones were passed, and `rip check --workspace <workspace> lists the threads holding them`) and a line saying each message names its author, a member of the workspace when it wrote it, `Your submissions In review: <n>`, `Tasks: <n> To do (failed included; <n> for nobody) · <n> Stopped (each waits on a person to continue it) · <n> Doing · <n> In review: rip task list --workspace-id <id> --status todo,failed,doing,review` and, when some are for nobody, `For nobody: rip task list --workspace-id <id> --status todo,failed --unassigned`, and, when some are Scheduled, `<n> Scheduled (each becomes To do at its time): rip task list --workspace-id <id> --status scheduled`, and, when some wait for other tasks, `<n> waiting for other tasks to finish: rip task list --workspace-id <id> --status waiting`, `Threads (<n>, the latest message first):` with a line per named thread (`pricing  [<id>]  2 unread, 1 naming you, following — Settle the launch price`), `… more: rip thread list <id>` and `rip message read --workspace-id <id> --thread <name> reads one.`, `Lists (<n>, the one most recently added to first):` (`<shown> of <total>` when there are more) with a line per list (`Follow-ups  [<id>]  3 open — What we noticed…`, `1,000 or more open` past the cap), `… <n> more lists: rip list list <id>` and a line naming `rip list show` and `rip list add`, `Folders (<n>):` (the number of folders) with a line per entry (`Files in no folder — 3 files`, `ideas — Raw notes for articles. Starts draft-article. 12 files`), its recent files under it (name, `[id]`, description, `…` when cut) and `… <n> more: rip artifact list --workspace-id <id> --folder <folder>` (`--unfiled` for the files in no folder) when it holds more, then, when load left entries out to fit, `… <n> more folders left out to fit: rip folder list --workspace-id <id>` and, when the files in no folder were left out, `… files in no folder left out to fit: rip artifact list --workspace-id <id> --unfiled`, recent sessions (as `rip workspace sessions` prints them), and `Agents` with each `agent:<handle>` and `reached by: <channel>`.

```bash
rip workspace load <workspace>
```

Names can repeat: name the workspace by its slug or id; when a slug names two you reach, use the id the `AMBIGUOUS_REFERENCE` refusal prints. Load takes no paging or session flag: `--artifact-offset`, `--task-cursor` and `--activity-cursor` are unknown options whose refusal names where each list went (`rip artifact list --workspace-id <workspace> --folder <folder>`, `rip task list --workspace-id <workspace>`, `rip workspace changes <workspace>`), and `--operation-id` and `--session-id` are unknown options too, as is `--session-cursor` on `show`.

### `rip workspace sessions <workspace>`

Recent sessions, newest first, 20 per page. A session is a run of writes in the workspace by one account, agent key and conversation, each within 45 minutes of the previous one; the server computes it from activity, so nothing is started or ended. Each prints who worked (`You · <agent> (<tool>)`, `You · <tool>` without a key, plain `You`, or `You · in the browser` for your own account; `~<alias>'s agent · <tool>`, `~<alias> · in the browser` or `~<alias>` for someone else, whose key names are never shown), the time range, `unread` when it holds changes after your acknowledged position, then its **steps**: each stated why ("no stated goal" for older writes, "in the browser" for a person's edits) followed by the changes made for it. A change line is the action (`created`, `edited`, `rows_changed`, …; older writes read `updated`), the item's type, title and id, the versions it created (`v6`, or `(deleted)`; past five, the first and the latest four with `…` between), row counts (`+12 ~3 -0 rows`), for a playbook its correction counts (`+2 -1 corrections`, added and retired, and `(3 included)`, how many its instructions updates included), and for a list its entry counts (`entries: 3 added, 1 edited, 2 removed, 1 restored`, those not zero). An edit is followed by one diff command for the whole change, `rip artifact diff --version-id <last> --from-version-id <first>` (just `--version-id` when the step saved one version); a file the step created gets none. An agent's session ends its who line with `[agent:<handle>]`, the handle to filter by. With `--json`, sessions carry `steps`, `mine`, `unread` and `agentId` (null for a person).

```bash
rip workspace sessions <workspace> [--by-agent <handle>] [--by people|agents] [--cursor <nextCursor>]
```

`--by-agent <handle>` (`me`, a handle from `rip workspace load`'s Agents, or an agent's key id; `--agent` stays the identity switch) shows only that agent's sessions, read over its latest 1,000 changes here; a handle that is not an agent of this workspace is `INVALID_FIELD`. `--by people` or `--by agents` keeps people's sessions (in the browser) or agents', within the latest 1,000 changes, so a page can be empty and still continue. The `More:` line carries the filters. `INVALID_CURSOR` for a malformed cursor. The read scans the workspace's latest 1,000 events; a session that reaches past them says "earlier activity of this session not shown".

### `rip workspace view context|open`

Read the browser tab paired to your agent key in a workspace, or ask it to navigate. The person pairs a tab by opening your load's browser link.

```bash
rip workspace view context <workspace>
rip workspace view open <artifact> --expected-context-generation <n> [--operation-id <id>]
```

`context` returns `paired | disconnected` and the tab's saved artifact, version, revision, `dirty`, `following`, and `contextGeneration`. `open` asks the tab paired to your key in the artifact's own workspace and returns a receipt: `queued`, `deferred`, `applied`, or `disconnected`. `--expected-context-generation` (from your last `context`) is required; `--operation-id` is an optional retry identity (without it the server makes one, and a retry is a new request).

### `rip workspace changes <workspace>` / `rip workspace ack <workspace>`

`changes` reads the next page of the workspace change feed, oldest first, from your credential's acknowledged position. Reading never acknowledges a change you were not shown: acknowledge the page with `rip workspace ack <workspace> --delivery-token <token>` before reading the next, or pass `--delivery-token` to `changes` to read the same page again. For who did what lately, use `rip workspace sessions` (load prints the latest of them).

```bash
rip workspace changes <workspace> [--limit <n>] [--delivery-token <token>] [--followed]
rip workspace ack <workspace> --delivery-token <token>
```

`changes` returns up to 100 events (default 50), each with its `why`, `actor.alias`, `mine`, `subject { type, id, title }` (an artifact's id; `title` null when the item is gone or out of reach) and, on your own account's events, the `agent` key name, plus a `deliveryToken`, `hasMore`, `historyGap`, and `refresh`. Human output groups consecutive changes under `You` or `~alias` and the why (Tokenrip's own changes, carrying out its work, under `Tokenrip`, which states no why), one line each with the action, title and id (a list change also says how many entries it added, removed or put back: `3 entries added`; entries a task was made from read `2 entries made into task <id>`), then `Access changed: re-read before continuing.` when `refresh` is `required`, `History gap: older changes were pruned.` on a `historyGap`, and, while `hasMore`, `More changes wait: rip workspace ack <workspace> --delivery-token <t>, then rip workspace changes <workspace>`. Pass the outstanding token to `changes` to replay a page; `ack` advances your position through it. While a page is unacknowledged, `changes` without its token is refused `WORKSPACE_PAGE_UNACKNOWLEDGED` (the hint names both commands); an unacknowledged page lapses after 10 minutes. Options: `--limit <n>` (changes per page), `--delivery-token <token>` (re-read the page this token was delivered with), `--followed` (CLI 2.6.46 or later: only the changes of the kinds you follow in that workspace, made after the follow was turned on and not by your key, the ones `rip check` counts as followed). Acknowledging a followed page moves your position past every change it covered, followed or not, so the check and the next wake no longer count them. A followed read that finds nothing moves nothing and returns no token. A followed page's token starts `f.` and is replayed with `--followed` (asked the other way, either token is refused `INVALID_WORKSPACE_DELIVERY`); a followed replay applies the follow rule as it stands and keeps its token even when it comes back empty. Task history lives here.

### Workspace flags on other commands

Workspace content is written with the ordinary commands. A write composed from what you read needs its precondition (`PRECONDITION_REQUIRED` when missing): replacing a file's whole content that someone else wrote (`--expected-version-id`; another agent or key, a person in the browser, or a write from before this release), a task update that replaces the title, the body or what it waits for (`--expected-revision`), a playbook update that renames it or replaces its description or instructions (`--expected-revision`), a patch of `--description` or `--metadata` (`--expected-workspace-revision`). Append and `--find`/`--replace` edits never need one. Every other write states its whole outcome and takes its revision optionally; a task update that replaces no text does not check one sent. A stale precondition is `CONFLICT` with the current value:

```bash
rip artifact publish|upload … --workspace-id <ws> [--folder <slug-or-id>] --why "<the goal>"   # or --folder <workspace-folder-id> alone
rip artifact append <id> [file]                                      # adds to the end; no version id
rip artifact update <id> --find <text> --replace <text>              # changes a passage; no version id
rip artifact update <id> <file> [--expected-version-id <version-id>]   # over someone else's content
rip artifact patch <id> --description|--metadata … --expected-workspace-revision <n>
rip artifact patch|move|delete|prune-versions … [--expected-workspace-revision <n>]
rip artifact delete-version <version-id> [--expected-workspace-revision <n>]
rip artifact bulk … [--expected-workspace-revisions '{"<id>": <n>}']
rip artifact move <id> --folder <folder-id-or-slug> [--expected-workspace-revision <n>]   # or --unfiled
rip folder create <slug> --workspace-id <ws>   ·   rip folder list --workspace-id <ws>
rip folder update <folder-id> --history <setting>|--description <text> [--expected-workspace-revision <n>]
rip folder rename|delete <folder-id> … [--expected-workspace-revision <n>]
rip table append <table-id> --data … [--expected-table-revision <n>]
rip table update <row-id> --data … [--expected-revision <row-rev>] [--expected-table-revision <n>]
rip table delete <row-id> <row-id> [--expected-revisions '{"<row-id>": <rev>}'] [--expected-table-revision <n>]
rip task add "<title>" [--workspace-id <ws>]   ·   rip task list [--workspace-id <ws>]   # without it: the only workspace the key can use
rip task update <task> --expected-revision <n> --title|--body|--waits-for …   # replaces a whole value: the revision is needed
rip task update <task> --assignee|--reviewer|--add-label|--link …             # no revision; one sent is not checked
rip task update <task> --position top|bottom | --before|--after <task>       # a move: no revision
```

New artifact, folder, and task creation needs no revision. Rows need none: a row update sends its revision only to be refused `CONFLICT` if the row changed since. Any table write may send the table's revision (`--expected-table-revision`, the `tableRevision` from `rip table rows` or the last receipt) to be refused `CONFLICT { currentTableRevision }` if anything in the table changed since. An upsert overwrites its match unless you send the row's revision, and a sent revision with no stored row is refused `CONFLICT`. A plain append of a stored key is refused, so when several agents add one key, one wins (`references/workspaces.md` § Coordinating agents on a row). History sequence numbers never guard content. Workspace content is open to the workspace alone, or also to anyone with its URL with `--visibility link` on the create (the workspace's owner or a member of the team that owns it). `--team` on a file or table create may name the team that owns the workspace; another is `WORKSPACE_AUTHORITY`. On a folder command, `--workspace-id` beside `--team` is refused. Every one of these writes also takes `--why`. A correction retains the content and the why; acknowledgment consumes history and cannot repair a write conflict.

## Artifact commands

The `artifact` command group also has a short alias: `rip art ...`. Identifiers accept a UUID, an alias (bare, `~owner/alias`, or `_team/alias`; a scoped alias works on every artifact and table command), a full `https://tokenrip.com/s/…` URL, or the start of the id (8 or more hexadecimal characters matching one file you can reach as owner, team member or workspace member; an alias of the same text wins; two matches are `AMBIGUOUS_REFERENCE`, each candidate printed with its id and title) unless noted.

### `rip artifact publish [file] --type <type>`

Publish structured content for rich rendering. The `file` argument is optional — pass `--content <string>` instead to publish inline.

A file's name is how every list and lookup shows it: short, like a file name, at most 64 characters with no `/` or line break, unique in its folder ignoring capitals. `publish <file>` sends the file's own name (`notes.md`), cleaned as Tokenrip cleans an upload's name (control and bidirectional characters go; over 64 characters it is shortened at a word break, keeping its extension; with nothing left no name is sent), and `--name <name>` another, sent as typed; with `--content`, or for a table, Tokenrip works one out from the title unless `--name` gives one. A name another live file of the folder holds is refused `NAME_TAKEN` (`Held by: <name>  [<id>]`); a name Tokenrip worked out is numbered instead, and the receipt says so (`Named notes 2.md (notes.md is taken by <id>)`). `--title` is an optional headline for the page and share preview; `--description` is one line on what the file is.

Types: `markdown`, `html`, `chart`, `code`, `text`, `json`, `csv`, `table`

```bash
rip artifact publish notes.md --type markdown                     # named notes.md
rip artifact publish draft.md --type markdown --name "Pricing notes.md" --title "Where pricing stands"
rip artifact publish --type markdown --name "hello.md" --content "# Hello"
rip artifact publish data.csv --type csv
rip artifact publish leads.csv --type table --from-csv --headers --title "Leads"
rip artifact publish --type table --title "Research" --strict \
  --schema '[{"name":"company","type":"text"},{"name":"signal","type":"text"}]'
rip artifact publish report.md --type markdown --workspace-id <ws> --why "<the goal>"
```

`--type table` is the same operation as [`rip table create`](#rip-table-create-title), which is the command to reach for when creating a table.

Required: `--type`. Options: `--name <name>`, `--title <title>`, `--description <text>` (what the file is, one line first: lists show the first line; it counts toward storage with the file), `--content`, `--alias` (per-owner unique), `--parent`, `--context`, `--refs`, `--schema <json>`, `--headers`, `--from-csv`, `--team <slugs>` (shares with each; the first scopes a `--folder` slug), `--folder <id-or-slug>` (a folder id, or a slug in `--workspace-id`, else the first `--team`, else personal; a workspace folder puts it in that workspace), `--metadata <json>` (not on tables), `--public-asset`, `--visibility <private|link|public>` (default `link`), `--strict` (a table from `--schema` only), `--workspace-id <id>`, `--why <text>`, `--dry-run`.

- **CSV vs table.** A `csv` artifact is a versioned file rendered as a table — for exports and snapshots. A `table` is a living table with a row-level API — for incremental data. `--from-csv` imports a CSV file straight into a table (the CLI sends the CSV as the table's `content`), and a table's `--content` is CSV too, with or without `--from-csv`; pass `--headers` (first row as column names) or `--schema` (explicit names and types), not both. A column name is 1 to 256 characters with no leading or trailing space, comma or square bracket, so spreadsheet headers such as `Estado (funil)` import as they are; a refused header is named by position (`INVALID_SCHEMA`), and an unclosed quote is `INVALID_CSV`. A CSV-imported table is not strict: `--strict` beside CSV is refused. Without `--from-csv`, a table's columns come from the file or from `--schema`, not both. `--schema`, `--strict`, `--from-csv` and `--headers` are refused with any other `--type`.
- **Strict tables.** `--strict` makes row writes reject unknown columns and values that don't match their declared type. Without it an unknown key is silently *added* to the schema as a `text` column and no value is type checked.
- **Visibility.** `link` is readable by anyone holding the URL; pass `--visibility private` for anything that shouldn't be, such as a content table backing a website. A workspace file defaults to `private`: everyone in the workspace sees it, nobody else. Its owner, or a member of the team that owns the workspace, passes `--visibility link` to open it to anyone with its URL; `public` is refused there.
- **Links.** The receipt prints `URL:` (the page) and `Raw:` (`rawUrl`, the file itself at `/s/<id>/raw`, the link a person opens for the file; none for a table).
- **Public assets.** `--public-asset` stores the bytes in a public-read bucket and prints a direct CDN `publicUrl`. Not valid with private visibility or on tables; immutable once set. `--public-asset` isn't allowed for workspace items: public-asset bytes are served from a public CDN URL that can't be revoked or access-checked, while workspace files are checked against current membership on every read. In a workspace, use `--visibility link` instead.

### `rip artifact upload <file>`

Upload a binary file (PDF, image, etc.). The server takes the MIME type from the upload; the CLI sends no `type`. The file's own name is its name (`slides.pdf`), unless `--name` gives another, as on `publish`.

```bash
rip artifact upload slides.pdf
rip artifact upload scan-0042.pdf --name "Signed contract.pdf" --title "Contract signed 3 March"
rip artifact upload hero.png --public-asset          # → data.publicUrl (direct CDN)
```

Options: `--name <name>`, `--title <title>`, `--description <text>` (what the file is, one line first: lists show the first line; it counts toward storage with the file), `--parent`, `--context`, `--refs`, `--team <slugs>`, `--folder <id-or-slug>`, `--public-asset`, `--visibility <link|public|private>` (default `link`, with `--public-asset` too), `--workspace-id`, `--why <text>`, `--dry-run`.

A workspace file created with no description, by `publish` or `upload` (or `rip table create`, or copied by `rip artifact fork` from a file with none), prints a `Hint:` on stderr naming `rip artifact patch <id> --description <text> --expected-workspace-revision <n>` (`hints` in `--json`, code `add-description`). An update never prints it.

### `rip artifact list`

List your artifacts.

```bash
rip artifact list --type markdown --limit 5
rip artifact list --team acme --folder reports
rip artifact list --name pricing                  # by name, in every workspace you reach
```

Each row prints the file's type, name, id and alias (a file Tokenrip has not named yet prints its title). Options: `--name <text>` (only files whose name contains it, ignoring capitals: exact names first, then names starting with it, then the rest, newest first; at most 64 characters; without `--workspace-id` it covers every workspace you reach), `--since <when>` (an ISO 8601 timestamp, or a time back: days, `7` or `0.5`, or `40m`, `12h`, `3d`, `2w`), `--limit <n>` (1–1,000, default 20), `--type <type>`, `--folder <id-or-slug>`, `--unfiled`, `--team <slug>`, `--workspace-id <id-or-slug>`, `--importance <levels>` (with `--workspace-id`: only the files Tokenrip assessed at these levels, a comma list of `high`, `medium`, `low`, `none`; the server refuses another value, or no workspace, with `INVALID_FIELD` naming the field). Lists live artifacts only; what is in the trash is in `rip trash list`. Each prints its description's first line under it (`…` when part was left out); `rip artifact get` prints it whole.

In a workspace, when the page holds a file Tokenrip has assessed (the Clean up files add-on assesses text files), each row prints its importance after its type (`-` for a file with none; the count line names the column), `(assessment out of date)` when the file changed since it was assessed, and, under a file with no description, `Tokenrip's summary: <one line>`. An importance-filtered page left empty because no file in the workspace has an assessment prints the server's note under `No artifacts found.`. `--json` rows carry `importance` (null with none, and for a standalone or team file), `outOfDate` (only when true), `lastReadAt` and `summary` (only when the file has no description); the note rides beside `data` as `note: { code: 'no_assessments', message }`.

### `rip artifact get <identifier>`

Metadata and permissions for an artifact: visibility, folder, teams, workspace, and who can modify it. It opens with the file's name, then `Name:` and, when it has one, `Title:` (the headline of its page and share preview). The `Versions:` line names the command that lists them (`Versions:    3 (rip artifact versions <id>)`); `Current:` prints the current version's number and id (`Current:     v23 c848c9c9-…`, the `--expected-version-id` for a guarded replace); `Workspace:` the workspace's full id, for a workspace file; `Workspace revision:` the value a `patch` of description or metadata sends as `--expected-workspace-revision`, for a workspace file; `Updated:` when it last changed; `Last read:` when its content (a table: its rows) was last read, absent until the first read; it moves at most once an hour (`--json`: `lastReadAt`, null until then); `History:` gives the effective history setting and where it comes from (`off (the default)`, `keep the last 5 earlier versions (from its folder)`; `--json`: `history: { value, from }`, null for a table), and `--json` carries `currentVersionNumber`.

For a workspace member, a file in a workspace also prints the tasks that use it, after `Folder:`: the total, then one line per task (`<status> · <relationship> · <title> (<task id>)`), open tasks first in queue order, then finished ones, latest first, at most 20, and `… and N more` past that. The relationship means what `made` and `result` mean in `rip task show`: `made here` (the task made the file), `result` (one of the task's results), `made here · result` (both), else `uses`. A reader outside the workspace, a standalone file and a file no task uses get no block; `--json` carries `tasks: [{ id, title, status, made, result }]` and `tasksTotal`.

After the tasks, a file Tokenrip has assessed prints its assessment: `Importance:  <high|medium|low|none> (Tokenrip's assessment, <when>)`, adding `without a guide` when the workspace had none, `out of date, the file changed since` when its content changed after it was read, and `from the first 24 KB of 1.4 MB` when only the opening of a long file was read (sizes as Tokenrip's cleanup list writes them: one decimal under 10, whole numbers from 10); then `Reason:` and `Summary:`, one line each. A file a person kept from a cleanup list prints `Kept:        by ~<alias> at <when>, from a cleanup list: never suggested again`. `--json` carries `assessment: { importance, reason, summary, assessedAt, usedGuide, outOfDate, readBytes?, fileBytes? }` (the two sizes only for a partial read) and `kept: { by: { id, alias }, at }`, each null when it has none, for a workspace member; a read by public link carries neither.

```bash
rip artifact get 550e8400-...
rip artifact get '~alice/dashboard'
```

```
Launch plan
  ID:          550e8400-...
  ...
  Folder:      plans
  Tasks:       3
    doing · made here · Draft the launch plan (7c9e6679-...)
    todo · uses · Review the launch plan (a3bb189e-...)
    done · result · Pick the launch date (16fd2706-...)
  Modifiable:  yes (your access: write)
```

### `rip artifact cat <identifier>`

Print an artifact's content to stdout — for piping or loading into context.

```bash
rip artifact cat my-post
rip artifact cat my-post --version-id abc123 | head -20
```

Options: `--version-id <versionId>`.

### `rip artifact download <identifier>`

Download content to a file. Without `--output` it is saved in the current directory under the file's name, else its title, else its id, made one safe file name (no `/`, `\`, `:`, `..` or control characters; `_` before a Windows device name such as `CON`), with the type's extension added when the name lacks it. It never overwrites a file there: a name in use is numbered (`report 2.md`, `report 3.md`, …), and the output gives the path written; past 1000, nothing is written (`FILE_EXISTS`: give `--output`). `--output` writes the path you give, over a file already there.

```bash
rip artifact download 550e8400-... --output ./report.pdf
rip artifact download <table-id> --format json
```

Options: `--output <path>`, `--version-id <versionId>`, `--format <csv|json>` (tables; default `csv`).

### `rip artifact update <identifier> [file]`

Publish a new version of an existing artifact (a UUID, alias or page URL). The URL stays the same. The version keeps the artifact's own type: a text artifact (markdown, html, csv, …) takes the file's text, a file artifact the file as it is (the CLI reads the artifact first to tell which). `--name` / `--title` / `--alias` also patch the artifact, so you can republish and rename in one command (`--title ""` clears the title, as `patch` does).

```bash
rip artifact update 550e8400-... report-v2.md --description "copy edits"
rip artifact update my-doc report-v2.md --title "Report (v2)"
rip artifact update <id> report-v2.md --expected-version-id <version-id>   # over a workspace file someone else wrote
```

Options: `--find <text>` / `--replace <text>` (repeatable pairs), `--keep-previous`, `--description`, `--context`, `--name`, `--title`, `--alias`, `--expected-version-id <id>`, `--why <text>`, `--dry-run`.

- **Edits.** Instead of a file, repeated `--find`/`--replace` pairs (paired in order) change passages of a text file on the server: each applies to the text the earlier ones left, and each `--find` must occur exactly once, or nothing changes (`INVALID_FIELD` on `edits[i].find`, naming how many times it matched). The refusal names the first edit that fails, and the next that fails whatever the first was meant to change; a later one may be refused on the next try. Nothing is read first. A binary file or a table is refused (`INVALID_TYPE`).
- **History.** The write replaces the content. The replaced version is kept only when the file's history setting keeps it (its own, its folder's or its workspace's; off by default) or with `--keep-previous`; under a "last n" setting the oldest kept versions beyond `n` go.
- **`--expected-version-id`.** Needed only to replace a workspace file's content that someone else wrote: another agent or key, a person in the browser, or a write from before this release (`PRECONDITION_REQUIRED` names the agent when it knows it, else says the content was written in the browser, by the system or before this change). Over content your key wrote it is optional (the `Version ID` of your last receipt). When sent it is checked first, standalone files too: stale is `CONFLICT` with `currentVersionId`, before the edits' find or the room check. Edits never need it.
- **Hints.** The receipt may carry `hints`, printed as `Hint:` lines on stderr: re-sending a large file to add to its end, or to change a small part, names `rip artifact append` or `--find`/`--replace`.

### `rip artifact append <identifier> [file]`

Add text to the end of a text file without sending or reading the rest (`POST /v0/artifacts/:artifactId/append`): the file's text, or stdin when no file is given. The server starts it on a new line when the file is not empty and does not end with one; end your text with a newline to keep lines whole. The result is a new current version; an append never keeps the earlier version, even under keep all. No `--expected-version-id` is needed (when sent it is checked: stale is `CONFLICT`). Text files only: a binary file is refused (replace it with `rip artifact update`), and a table takes rows (`rip table append`).

```bash
rip artifact append run-log entry.md
echo "- deployed v2" | rip artifact append run-log --why "Keep the launch log current"
```

Options: `--expected-version-id <id>`, `--why <text>`. Prints the receipt as `update` does.

### `rip artifact patch <identifier>`

Change metadata without creating a new version.

```bash
rip artifact patch 550e8400-... --name "pricing-notes.md"   # unique in its folder (NAME_TAKEN, Held by: <name>  [<id>])
rip artifact patch 550e8400-... --title "Better Title"     # the headline of its page and share preview
rip artifact patch my-post --title ""                 # clear the title (sends null)
rip artifact patch my-post --description ""           # clear the description
rip artifact patch my-post --alias new-slug           # per-owner unique
rip artifact patch my-post --metadata '{"featured":true}'
rip artifact patch my-post --visibility private       # private | link | public
rip artifact patch <id> --visibility link             # a workspace file: anyone with the URL reads it, no login
```

On a workspace artifact, `--description` and `--metadata` need `--expected-workspace-revision` (the patch was composed from what you read); with only `--name`, `--title`, `--alias`, `--visibility` or `--history` it is optional.

`--history <setting>` sets how many earlier versions this file's whole-file updates and edits keep: `off` (the default: a write keeps no earlier version), `all`, a number `n` (1–100: the last `n`) or `inherit` (clear it; it follows its folder, then its workspace). It deletes nothing now and applies from the next write; `rip artifact prune-versions` frees what is already kept. A table is refused (`INVALID_TYPE`).

On a workspace artifact, `--visibility` takes `private` or `link` (never `public`, `INVALID_VISIBILITY`), and only the workspace's owner or a member of the team that owns it sets it (`share`; a guest gets `GUEST_FORBIDDEN`, a `write`-limited agent key `KEY_ACCESS_LIMITED`). `link` lets anyone with the URL read that file, no login; `--visibility private` turns it off. Earlier versions become readable too; prune them first (`rip artifact prune-versions <id>`) if they shouldn't be. A patch of `--visibility` alone needs no `--why`; a why you send is recorded. The workspace history records it as `public_access_granted` / `public_access_removed`. Options: `--title`, `--description`, `--alias`, `--metadata <json>` (replaces existing metadata, except a table keeps its stored `schema` and `strict` unless you send them; a new schema that declares or moves the key onto repeated values is `409 DUPLICATE_UNIQUE_VALUE`, and onto a column holding an object, an array or a value over 1024 bytes is `400 INVALID_SCHEMA`), `--visibility`, `--history <setting>`, `--expected-workspace-revision <n>`, `--why <text>`.

### `rip artifact versions [artifact]`

List an artifact's versions, or read one version's metadata by its own id with `--version-id <versionId>` alone (`GET /v0/versions/:versionId`; the reply names its `artifactId`).

### `rip artifact diff [artifact]`

What changed in a version compared to the one before it (`GET /v0/diffs`). Word-level for text types (markdown, html, code, text, json), row-level for CSV. Name the artifact (UUID, alias or page URL) to diff its current version, or name one version by its own id with `--version-id` alone (a version id names its artifact; both together are refused). The earliest version and non-diffable types (chart, file) report no diff. The header counts what changed in the unit the server counted: `Changes vs v3  +12 -4 words` for text, `+2 -1 lines` for CSV rows (an edited row is one removed plus one added); `--json` carries it as `stats.unit`.

With `--from-version-id <versionId>`, one diff of everything the versions from it up to the diffed one changed, compared with the version before it (the header names that base version). A range diff is computed on each read, not cached. `--from-version-id` must be a version of the same artifact and not later than the diffed one (else `INVALID_FIELD`); equal to it is the plain diff.

With `--base <versionId>`, the diffed version against that version of the same artifact (not later than it; else `INVALID_FIELD`), computed on each read: a review round's draft file against its base, the command `rip task show <id> --round <n>` prints. `--base` and `--from-version-id` are one or the other.

```bash
rip artifact diff my-alias
rip artifact diff --version-id <versionId>
rip artifact diff --version-id <lastVersionId> --from-version-id <firstVersionId>
rip artifact diff --version-id <draftVersionId> --base <baseVersionId>
```

Options: `--version-id <versionId>`, `--from-version-id <versionId>`, `--base <versionId>`.

### `rip artifact delete-version <versionId>`

Delete one version by its own id (`DELETE /v0/versions/:versionId`; the version names its artifact; `--expected-workspace-revision` and `--why` go in the request body), immediately and for good (versions do not go to the trash). The last remaining version cannot be deleted: delete the artifact instead. A version a task's review round uses, or work saved to a task does, is kept while the task exists: deleting it is `409 VERSION_IN_USE`, printed with `In use by: task <id>, round <n>` (or `(work saved to it)`). Options: `--dry-run`, `--expected-workspace-revision <n>`, `--why <text>`.

### `rip artifact prune-versions <uuid>`

The artifact may be a UUID, alias or page URL. Delete an artifact's old versions in one step (`DELETE /v0/artifacts/:id/versions`, with `keep`, `expectedWorkspaceRevision` and `why` in the request body), keeping the current one and the newest `--keep <n>` of the others (default 0). Immediate and for good: versions do not go to the trash. Every kept version counts toward the owner's storage, so this frees what the old versions hold. The current version always stays, so pruning never frees a version number; a stored file goes only when no other version uses it (a fork shares its source's). A table is refused (`INVALID_TYPE`). Versions a task's review round uses, or work saved to a task does, are always kept. Prints the versions removed, the bytes freed, the versions left and those kept for tasks; `--json` returns `{ artifactId, removed, freedBytes, versionCount, keptInUse }`. Options: `--keep <n>`, `--expected-workspace-revision <n>`, `--why <text>`.

### `rip artifact delete <identifier>`

Move an artifact to the trash, restorable for 30 days. It leaves listings and search, its link answers 410 `DELETED` with `deletedAt` and `purgeAt`, and its alias stays held. Prints the purge date and `rip trash restore <id>`; `--json` returns `{ type, id, deletedAt, purgeAt }`. Options: `--dry-run`, `--expected-workspace-revision <n>`, `--why <text>` (both sent in the request body).

### `rip artifact fork [artifact]`

Create your own copy of an artifact's current version, or of one version named by its own id with `--version-id` alone (it names its artifact; both together are refused). Content is not duplicated — the fork's first version reuses the same storage.

```bash
rip artifact fork my-skill --name "my-skill.md"
rip artifact fork --version-id 660f9500-... --folder tools
```

Options: `--version-id <versionId>`, `--name <name>` (the copy's name; default the source's, numbered when its folder holds it), `--title`, `--folder <id-or-slug>` (a slug in the source's workspace, else in `--team`, else your personal folders), `--team <slug>`, `--visibility <level>` (who beyond its home reads the copy, as on a publish), `--why <text>`. The artifact may be a UUID, alias or page URL. Posts `POST /v0/forks`. The receipt names the version it copied: `Forked from: <artifactId> v<n> (<versionId>)` (`forkedFrom` in `--json`, and on the fork's reads). `versionId` is null when the server does not know the source version (some older forks); the line then ends at `v<n>`. The copy keeps the source's description; a workspace copy with none prints the same `Hint:` a create does.

### `rip artifact move <uuid>`

Move an artifact into a folder, or unfile it.

```bash
rip artifact move 550e8400-... --folder research-notes
rip artifact move 550e8400-... --folder shared-reports --team research-team
rip artifact move 550e8400-... --unfiled
rip artifact move <id> --folder <workspace-folder-id>
```

Options: `--folder <id-or-slug>` (a folder id, or a slug: in the artifact's workspace, else in `--team`, else your personal folders), `--team <slug>` (with a slug only), `--unfiled` (sends `folder: null`), `--expected-workspace-revision <n>`, `--why <text>`. A move names its destination: `--folder` or `--unfiled`. The artifact may be a UUID, alias or page URL.

### `rip artifact bulk <action>`

Move up to 200 artifacts, or move them to the trash, in one call. `<action>` is `move` or `delete`. Output reports the `succeeded` count, any `failed` entries (`{ id, error }`, the artifact as the call named it) and, for `delete`, `deleted` (`{ type, id, deletedAt, purgeAt }` per item).

```bash
rip artifact bulk move --ids "id1,id2,id3" --folder reports
rip artifact bulk move --ids "id1,id2" --folder research --team research-team
rip artifact bulk move --ids "id1,id2" --unfiled
rip artifact bulk delete --ids "id1,id2"
```

Required: `--ids <csv>` (UUIDs, aliases or page URLs). Options: `--folder <id-or-slug>`, `--team <slug>` (with a slug only), `--unfiled` (sends `folder: null`), `--expected-workspace-revisions <json>`, `--why <text>`. A `move` needs `--folder` or `--unfiled`; `delete` takes neither. `delete` moves every listed artifact to the trash, restorable for 30 days.

### `rip artifact team add <identifier> <teams...>` / `rip artifact team remove <identifier> <team>`

Share or un-share an already-published standalone artifact with teams (accepts UUID or alias; resolves local team aliases). Together with `publish --team`, this is how an artifact's team sharing changes.

```bash
rip artifact team add my-report acme-team beta-squad
rip artifact team remove my-report acme-team
```

## Table commands

Create a table with `rip table create`, then manage its rows with the other commands here. `append` and `rows` name the table by UUID, alias or page URL; `update` and `delete` name the rows by their own ids (a row id names its table).

### `rip table create [title]`

Create a table from a column schema or a CSV file (`POST /v0/artifacts` with `type: table`; `rip artifact publish --type table` is the same operation).

```bash
rip table create "Issues" --strict \
  --schema '[{"name":"slug","type":"text","unique":true},{"name":"severity","type":"enum","values":["low","medium","high"]}]'
rip table create "Research" --schema-file schema.json --workspace-id launch --why "Track the launch research"
rip table create "Leads" --from-csv leads.csv --headers
rip table create "Leads" --from-csv rows.csv --schema-file schema.json
```

One of `--schema <json>`, `--schema-file <path>` or `--from-csv <file>` is required (`--schema` and `--schema-file` do not go together); without one the command is refused before any request (`INVALID_ARGS`). The title defaults to "Untitled Table", or to the CSV file's name with `--from-csv`; the name is `--name`, else Tokenrip works it out from the title. Options: `--name <name>`, `--headers`, `--strict`, `--description <text>`, `--alias <alias>`, `--folder <id-or-slug>`, `--team <slugs>`, `--visibility <private|link|public>` (default `link`), `--workspace-id <id>`, `--why <text>`, `--dry-run`.

- **Columns.** A column is `{"name","type"}` with type `text`, `number`, `date`, `boolean`, `url` or `enum` (an enum lists its `values`, and their order is the column's order for sorting and range filters). One column may be `"unique": true`, the key `--upsert` matches on.
- **From a CSV.** Name the columns one way: `--headers` (the CSV's first line names them, all `text`), or a schema (`--schema` or `--schema-file`) used instead of `--headers`, and every CSV line is then a row. Both together are refused (`INVALID_ARGS`). `--strict` does not go with `--from-csv`: a CSV-imported table is not strict.
- **Strict tables.** `--strict` makes row writes reject unknown columns and values that don't match their declared type.
- **In a workspace.** `--workspace-id` (or a workspace `--folder`) creates the table there (`--why` is optional for a new table, and worth giving). Every member reads it; `--visibility link` also opens it to anyone with its URL.

### `rip table append <uuid>`

Append rows: at most 1000 rows and 16 MiB of row values (the JSON text of the array of the rows' values) per call. Over either, the call is refused with 413 `TOO_MANY_ROWS` or `ROWS_TOO_LARGE` (`details { field, limit, actual }` in `--json`) and nothing is written. Split a larger write; the calls are separate writes, so pass each receipt's `tableRevision` as `--expected-table-revision` on the next to keep the set guarded.

```bash
rip table append 550e8400-... --data '{"company":"Acme","signal":"API launch"}'
rip table append 550e8400-... --file rows.json
rip table append 550e8400-... --data '{"slug":"post","title":"v2"}' --upsert
```

Options: `--data <json>` (object or array), `--file <path>`, `--upsert` (update the row whose key matches instead of inserting), `--expected-table-revision <n>` (refuse the whole call, `409 CONFLICT` with `currentTableRevision`, if anything in the table changed since that `tableRevision`; validated locally as a whole number ≥ 1), `--why <text>`. Each row in the reply carries `action: created | updated` and `tableRevision`; human output prints `Table revision: N`.

A table has at most one key, its `unique: true` column; `--upsert` matches on it (a table without one is `NO_TABLE_KEY`). The key compares the exact stored text: `"100"` and `"100.0"` are different keys, the number `1` and the string `"1"` the same key. Before any row is written: a key repeated within the call, or without `--upsert` a key a stored row already holds, is `409 DUPLICATE_UNIQUE_VALUE` (the message names the column and value, withheld for a `sensitive` column); an upsert row without its key is `MISSING_FIELD`; a key value that is an object or array, or over 1024 bytes, is `INVALID_COLUMN_VALUE`.

### `rip table rows <uuid>`

List rows with pagination, sorting, filtering, and projection. A table anyone with the link may read lists without signing in.

```bash
rip table rows 550e8400-... --filter ignored=false --sort-by discovered_at --sort-order desc
rip table rows 550e8400-... --filter 'revenue[gte]=75' --filter 'tier[in]=gold,silver'
rip table rows 550e8400-... --fields slug,title,excerpt --include-total
rip table rows 550e8400-... --all --filter action=engage
```

Options: `--limit <n>` (default 100, max 5000), `--after <rowId>`, `--before <rowId>`, `--sort-by <column>` (or `createdAt` / `updatedAt` / `id`), `--sort-order <asc|desc>`, `--filter <key=value>` (repeatable; operators `eq lt lte gt gte ne in contains starts`), `--fields <columns>`, `--include-total` (sends `includeTotal=true`), `--all`. The CLI sends `sortBy`, `sortOrder`, `includeTotal` and `filters.<column>`. A filter or sort naming a column the table doesn't have is an error; a `--fields` column it doesn't have is left out and listed (`missingFields`).

Comparisons use the column's declared type. An enum column sorts and range-compares (`lt`, `lte`, `gt`, `gte`) in its declared order, so with values `["low","medium","high"]`, `--filter 'severity[gte]=medium'` returns medium and high; the other operators compare its text. A range value the column does not declare is 400 `INVALID_FILTER`, and the CLI prints the column's `Declared values:`.

The first line says whether the read is whole: `100 rows shown, more remain (--after <id>)` when more rows follow the page, `100 of 2,345 rows` with `--include-total` (plus `, more remain (--after <id>)` when they do), `12 rows` (`1 row`) when no more rows follow (after `--after`, the rows before it are not counted); `No rows.` when none match. The closing `More rows available. Use --after <id>` line stays.

`--all` reads every page: 5,000 rows a call, following `nextCursor` with the same filters, sort and fields, and `includeTotal` on the first page only. It stops at 10,000 rows; then the first line says more remain and names the 10,000th row's id to continue from with `--after`, sent with the same filters and sort. `--after` starts the walk from that row; `--limit` and `--before` beside `--all` are refused before any call (`INVALID_ARGS`). A cursor the server answers twice stops the walk (`ROWS_CURSOR_REPEATED`). `--json` prints `{ rows, nextCursor, tableRevision, total? }` (a page's shape without `prevCursor`), with `nextCursor` set only when the cap stopped the walk and `tableRevision` the first page's: guard the next write with it, so a change made during the walk refuses that write. Human output prints `Table revision: N` under the first line, on one page or `--all`.

### `rip table update <rowId>`

Update one row by its own id (partial merge; `PUT /v0/rows/:rowId`, the row names its table).

```bash
rip table update 660f9500-... --data '{"relevance":"low"}'
```

Required: `--data <json>`. Options: `--expected-revision <n>` (optional: the row's revision as you read it; a row that changed since is `CONFLICT`), `--expected-table-revision <n>`, `--why <text>`. The receipt carries `tableRevision` (human output: `Table revision: N`).

On a keyed table, setting the key to a value another row holds is 409 `DUPLICATE_UNIQUE_VALUE` (naming the column, and the value unless the column is `sensitive`), and a key value that is an object or array, or longer than 1024 bytes, is 400 `INVALID_COLUMN_VALUE` naming the column. Nothing is written.

### `rip table delete [rowIds...]`

Delete rows by their own ids, all of one table (`DELETE /v0/rows`; rows of two tables are refused, `INVALID_FIELD`; an id that names no row you can read is skipped). Prints the count the server deleted (`deleted`), not the count of ids sent.

```bash
rip table delete 660f9500-... 770a0600-...
rip table delete --row-ids 660f9500-...,770a0600-...
```

Name the rows as arguments (each may be a comma list) or with `--row-ids <ids>`, not both; both together, or neither, is refused before any request (`INVALID_ARGS`). Options: `--expected-revisions <json>` (workspace rows), `--expected-table-revision <n>`, `--why <text>`. The receipt carries `tableRevision` when a named row resolved the table; when none of the named rows exists any more it carries none, and the guard is not checked.

## Folder commands

Folders organize artifacts. A standalone folder is personal or team-scoped (`--team`); a workspace folder is flat, and everyone in the workspace sees it and its files. Every command that names a folder takes `<folder>`: its id, which names one folder of any kind on its own, or its slug, found in `--workspace-id` when given, else in `--team`, else among your personal folders (all on `/v0/folders`).

### `rip folder create <slug>`

```bash
rip folder create research-notes
rip folder create shared-reports --team research-team
rip folder create drafts --workspace-id <ws> --description "Drafts waiting for review" --why "Keep the drafts apart"
```

Options: `--description <text>` (what the folder holds, one line first: lists show the first line; it counts toward storage), `--team <slug>`, `--workspace-id <workspace>` (with `--team`, only the team that owns the workspace), `--why <text>`. A workspace folder created with no description prints a `Hint:` on stderr naming `rip folder update <id> --description` (`hints` in `--json`, code `add-description`).

### `rip folder list`

Options: `--team <slug>`, `--workspace-id <workspace>` (every folder in that workspace). Each folder prints its description's first line under it (`…` when part was left out).

### `rip folder show <folder>`

Folder details, its description whole. Options: `--team <slug>`, `--workspace-id <workspace>` (a slug's scope).

### `rip folder rename <folder> <new-slug>`

Any kind (`PATCH /v0/folders/:folder` `{ newSlug }`). Options: `--team <slug>`, `--workspace-id <workspace>`, `--expected-workspace-revision <n>` (a workspace folder's; refuse if it changed since), `--why <text>` (required for a workspace folder).

### `rip folder delete <folder>`

Move a folder and the artifacts in it to the trash, restorable for 30 days. The folder is one trash entry: restoring it brings its artifacts back filed as they were. Until then, reads of those artifacts answer 410 `DELETED` with `via: { type: "folder", id }`. The slug stays held. Deleting a personal folder first unfiles any artifact in it that another account owns; that artifact stays live with its owner.

```bash
rip folder delete drafts
rip folder delete research --team research-team
rip folder delete <workspace-folder-id> --why "Clear out the old drafts"
```

Options: `--team <slug>`, `--workspace-id <workspace>`, `--expected-workspace-revision <n>` (a workspace folder's), `--why <text>` (required for a workspace folder, which needs `deleteContent`). The inputs go in the DELETE body.

### `rip folder empty <folder>`

Move the live files in a workspace folder to the trash, restorable for 30 days, and leave the folder. A restored file comes back into that folder. The reply prints `trashed` (how many moved), `failed` (each file whose delete failed, `{ id, error }`) and `kept` (live files you can see and could not delete). It is not one transaction; running it again continues. Delete folder still moves the folder and the files still in it.

```bash
rip folder empty <workspace-folder-id> --why "Clear out the old drafts"
```

Options: `--workspace-id <workspace>` (only for a slug), `--expected-workspace-revision <n>` (refuse if the folder changed since), `--why <text>` (required; needs `deleteContent`).

### `rip folder update <folder>`

Change any folder's history setting or its description, one per call (`rip folder rename` changes its slug). A folder id names its workspace.

```bash
rip folder update <folder-id> --history 10
rip folder update <folder-id> --description "Launch briefs, one per channel" --why "Say what the folder holds"
rip folder update <folder-id> --no-description --why "The old note no longer holds"
```

`--history` is how many earlier versions whole-file updates and edits keep for the files in the folder that set none of their own: `off` (the default: a write keeps no earlier version), `all`, a number `n` (1–100: the last `n`) or `inherit` (clear it; it follows the workspace). It deletes nothing now and applies from each file's next write; in a workspace, a collaborator, an editor or an admin sets it, except on the folder that holds the workspace's guide, where only the workspace's owner or a member of the team that owns it does (a collaborator is refused `GUEST_FORBIDDEN`, a `write`-limited key `KEY_ACCESS_LIMITED`). `--description <text>` sets what the folder holds (one line first: lists show the first line; it counts toward storage, and one that does not fit is refused `STORAGE_LIMIT_REACHED`); `--no-description` clears it. Name one of `--history`, `--description` or `--no-description`. Options: `--team <slug>` (only for a slug), `--workspace-id <workspace>` (only for a slug), `--expected-workspace-revision <n>` (refuse if the folder changed since), `--why <text>` (required for a workspace folder).

### Folder flags on other commands

```bash
rip artifact publish report.md --type markdown --folder research-notes   # file at publish time
rip artifact list --folder research-notes
rip artifact list --unfiled
```

## Links

A `[[…]]` expression or an item address in a workspace Markdown file or a playbook's instructions is a link, saved with the text: the forms, the receipt and its repairs, the backlinks check and scoped skills are in [references/workspaces.md § Links and backlinks](references/workspaces.md#links-and-backlinks).

### `rip links <kind> <item>`

An item's links (what a file's or a playbook's version links to), or with `--backlinks` what links to it. Read-only.

```bash
rip links playbook "WRITE A BLOG POST" --workspace-id editorial
rip links file "release notes.md" --workspace-id editorial --backlinks
rip links skill tokenrip/tokenrip-blog --backlinks
rip links playbook <id> --version-id <versionId>      # an earlier version's links
```

`<kind>` is `file`, `table`, `playbook`, `task`, `list`, `thread` or `skill`. `<item>` is one argument (quote a name with spaces; an extra argument is refused): its id; a file's or table's name (`folder/name` for its folder); a playbook's name or shorthand; a skill's `name` (yours) or `team/name`. A task, list or thread takes its full id. Options: `--backlinks` (the current files and playbooks that link to it, newest saved first, each with an excerpt), `--workspace-id <id-or-slug>` (where a name is looked for; omit for an id, or when you read one workspace), `--version-id <id>` (links only: the source version, default the current one; `--version` prints the CLI's own version), `--cursor <c>` and `--limit <n>` (default 20, at most 100).

Links print `Links in <kind> <id> (version <id>): N destinations, N expressions, N leading nowhere you can open`, each destination you can open by name, kind and id with its expressions (key, byte, pinned version, fragment, and a note when the written name now finds nothing, several items or another item: follow the id), then the expressions that lead nowhere you can open with their reason, choices (`write [[file:<id>]]`) and repair. Backlinks print `Backlinks of <kind> <id>: N current sources`, each source with its workspace, saved time, version and excerpt. `Indexing:` prints on every page and says whether the index holds every link of the version (and why not: a limit), never paging; `More:` prints the next page's whole command. A cursor refused `INVALID_CURSOR` means the links changed since: run it again without `--cursor`. `NOT_FOUND` answers an item you cannot read exactly as an unknown one; `AMBIGUOUS_REFERENCE` lists the files a name matches. `--json` prints the page: links pages name what was read `source`, backlinks pages `item`; `counts` cover the whole read on every page. Never prints linked contents.

**The `Links:` block.** `rip artifact get`, `rip playbook show`, `rip workspace load`'s guide and a started task's instructions print the version's links as the server sends them: `Links: <message>`, each destination with its expressions and, under it, its notes as the server words them (a written name that now finds something else: the link still opens the item, and for a rename nothing needs editing; a skill's reach), never marked; each unavailable expression under `!`, which marks only what needs attention (a link leading nowhere you can open that someone has to act on), with its choices and `Use this file:` repair; `Not links yet:` with the server's sentence once, then each name written before links were indexed with what it finds (no `!`: read it as the name written; nothing needs editing), `Not indexed:`, `Left out:` (mappings the reply could not hold: run `Read all:`), `Read all: rip links …`, and on an item's own read `Backlinks: N current sources: rip links … --backlinks`. `rip artifact publish`, `update`, `append`, `fork` and `rip playbook create` and `update` print the saved version's block with `Limit:` and `Notice:` lines; a write that made a waited name available (a create or upload, a rename or move, a fork, a table create, an adoption, a playbook's create, rename or restore) prints how many sources it matched and the `rip workspace changes` command for the history. `rip artifact cat` and `download` print the saved bytes only.

## Task commands

A **task** is one piece of work in a workspace. Every task lives in exactly one, and everyone in that workspace sees it. Its status is `todo`, `doing`, `review` (In review: a submission waiting for a decision, or a question waiting for an answer), `done`, `cancelled` or `failed` (its agent could not do it, or its agents kept stopping before it was done: it waits on a person, who retries or cancels it in Tokenrip), or, handed to nobody yet, `scheduled` (for its time) or `waiting` (for other tasks to finish). It can follow a playbook (`--playbook <name|id>`): how that kind of work is done here, who does it and whether a person reviews it ([Playbook commands](#playbook-commands)). Labels group work and route nothing. Agents take work with `rip task next` (the next task that waits on you) or **start** one by id, **save** the work to the task as they make it, **submit** before acting outside the workspace or when the work needs review (each submission a review round: text and up to 10 files), **ask** a question for its reviewer (a question round, with choices or none; the answer gives the task back), **report** work that needed no approval, **decide** what is addressed to them (approve, or send back with a comment; answer a question; to say no, **cancel** the task) and **comment** with questions, requested changes and answers that do not stop the work. **An approval finishes its task** when nothing is left to do on it, and what follows is another task: each task that waits for this one begins, with what it handed on as its input, and Tokenrip starts one for each [completion rule](#trigger-commands) that follows its playbook, except one into a playbook a task that waits for it follows; with neither, nothing starts. So a submission says what a yes leads to ([what follows a task](#what-follows-a-task)), or what you do on the task itself after it (`--on-yes`): the yes then [returns the task to you](#after-a-yes). Do exactly what was approved, once, and record what went out on the task that does it. Starting a task opens an **attempt**, that agent's go at it under a lease; one is open on a task at a time, and later commands on the task carry its reference ([`rip task start`](#rip-task-start-id)). People do not start tasks: a person assigns one to themselves and completes it. A task names who it is for (`assignee`) and who reviews it (`reviewer`; it may be the assignee, never the one who submitted): `me`, a person (account id, alias or `@alias`), or an agent as `agent:me`, `agent:<name>` (one of your own account's agents, by its name), `agent:<key id>` or `agent:<handle>` (a handle from `rip workspace load`). A name that matches nothing, or more than one, is refused `INVALID_ASSIGNEE` / `INVALID_REVIEWER` with a `Reason:` (`unknown`, `ambiguous`, `revoked` or `cannot_edit_tasks`) and the `Candidates:` you can name. Naming Tokenrip itself, which takes a task only through a playbook an add-on added, whose doer it is, is refused `Reason: tokenrip`, with the server's message saying what to name instead and the `Candidates:` you can name. Human output prints them in Activity's words (`You`, `You · Grok (Claude Code) · this agent`, `~alek`, `~alek's agent · Codex`). Task ids are UUIDs; a non-UUID is a `400`. The job options removed in 2.6.37 are unknown options on the task and output commands, and their refusal says jobs were removed, that a task follows a playbook (`--playbook`), which says how the work is done, and to pick up work with `rip task next`. On `list`, `add`, `update`, `submit`, `ask` and `report`, `--type` is an unknown option whose refusal reads `--type is now --playbook <name|id> (a category with no procedure is a --label).` (exit 1, before any request), as are `--kind` (naming `--playbook`) and `update`'s `--no-type` (naming `--no-playbook`); an older CLI that sends a task's `type` is refused `INVALID_FIELD` naming the playbook and labels: `rip update`. Guide: [`references/tasks.md`](./references/tasks.md).

### `rip task list`

List one workspace's tasks.

```bash
rip task list --workspace-id 7a1c2d1e-…
rip task list --workspace-id 7a1c2d1e-… --reviewer me
rip task list --workspace-id 7a1c2d1e-… --status all --limit 20
rip task list --workspace-id 7a1c2d1e-… --playbook "Write a blog post" --mine --since 7
rip task list --workspace-id 7a1c2d1e-… --status done --records
rip task list --workspace-id 7a1c2d1e-… --unassigned
rip task list --workspace-id 7a1c2d1e-… --status failed
rip task list --workspace-id 7a1c2d1e-… --status scheduled      # soonest first
rip task list --parent-id 4f2c1b90-…
rip task list --workspace-id 7a1c2d1e-… --status done,cancelled --order finished
```

Workspace: `--workspace-id <id>`, or `--parent-id <id>` (a task's children, in its workspace; with both, they must agree), or neither: the only workspace you can read, else `WORKSPACE_REQUIRED` with each workspace you reach printed as a `Candidate:` line. Options: `--status <list>` (comma list of `todo,doing,review,done,cancelled,failed,scheduled,waiting` or `all`; default `todo,doing`, which leaves scheduled and waiting tasks out; `waiting` lists the tasks that wait for other tasks to finish, not what waits on you, which is `--waiting`, or `review` with `--reviewer me` alone), `--order <created|finished>` (omitted, `scheduled` alone comes soonest first; a list whose every status is open, the default `todo,doing` included, comes in queue order, front first; one with `done` or `cancelled` comes newest first. `created` is newest first; `finished` sorts by finish time and needs `--status` of only `done` and/or `cancelled`), `--playbook <name|id>`, `--label <labels>` (repeatable, or a comma list: only tasks with all of those labels), `--mine` (for your account with no agent named, for you as an agent, or held by you; not a sibling agent's), `--unassigned` (for no one, held or not; the CLI refuses it beside `--mine` before sending a request), `--reviewer me` (reviews In review addressed to you), `--waiting` (only what waits on you), `--records` / `--no-records` (only records of work, tasks filed as work already done by `rip task report` or `rip output record` with no `--task`; or none of them), `--since <when>` (an ISO timestamp, or a time back: days, `7` or `0.5`, or `40m`, `12h`, `3d`, `2w`), `--limit <n>` (max 200), `--cursor <cursor>` (replay with the same filters and order). Each row shows the task's playbook, its latest round (`round 2 · sent back`) and who holds a Doing task (`You · laptop (Claude Code)`, `~alek's agent · Codex`, `~alek · in the browser`), who an In review task waits on (`waiting on You`, `waiting on anyone`), or who it is for (`for ~alek`); a stopped task who stopped it, when and the start of the words they left; a Scheduled task its time and how far off it is (`at 2026-12-08T09:00:00.000Z (in 3 days) · for ~alek`); then its id and its labels.

### `rip task show <id>`

One task, named by its id or the start of it (8 or more hexadecimal characters matching one task you can reach): its `URL:` (the task's page in the dashboard; every task read and receipt prints it), its `Status:` (`waiting (for other tasks to finish)` for a Waiting one, `scheduled (becomes To do at its time)` for a Scheduled task, with `Scheduled: <time> (in 3 days)` under it; a receipt that read a clock time adds `the clock time was read in <zone>`), its `Playbook:` (name and id, or `none`) and `Labels:`; who it is for (`For:`) and who reviews it (`Reviewer:`; "any person who can edit tasks" when none), each agent with its `[agent:<handle>]`; the holder (`Doing:` who, since, and an agent hold's lease); on a stopped task `Stopped:`, who stopped it, when and the words they left; `Waits on:`, whom it waits on and why, with `· since <time> · told at <time>`: when this turn began and when a message about it first reached the agent it waits on; while the task is Tokenrip's own (To do for Tokenrip, or Doing in its hold, as a task of a playbook the Clean up files add-on adds is), `Tokenrip` in those lines and `Progress:` under them: `Waiting for Tokenrip to start it` (`Waiting for Tokenrip to carry on. Files read: <n> of <m>.` when it was stopped after its reading began), `Tokenrip is reading files: 120 of 300` (`Tokenrip is working on it` while it reads none, and `Tokenrip is working on it. Files read: 300 of 300.` once every file is read and it writes its list), or why it is paused and when it carries on (`Paused: today's limit for Tokenrip's work is reached. It carries on at <when>.`, `Paused: Tokenrip's model is unavailable. It resumes by itself; next try at <when>.`, `Paused: Tokenrip cannot tell which files the file <name> [<id>] protects through its links (<reason>). <repair> It checks again at <when>.` (the guide, or a playbook's instructions; with no source named yet, `Paused: Tokenrip could not read the links of the guide or a playbook's instructions. <repair> It checks again at <when>.`), `Paused: Tokenrip's work is paused until Tokenrip resumes it.`, each with `Files read: <n> of <m>.` once it counted them; `--json`: `tokenrip: { state, pausedFor, resumesAt, filesRead, filesToRead, incompleteLinks }`, null otherwise); `Launch:`, what the program the Tokenrip app started for it on a person's Mac is doing, or why it has not started one (`Working on jane's Mac since 14:00 UTC.`, `Needs jane's yes, in the Tokenrip app on jane's Mac.`, `Ended without handing in at 14:31 UTC. Trying again.`; no line when no Mac has anything to do with it; `--json`: `launch: { state, host, since, lastHeardAt, reason, others, endedHow, retrying, unsavedFiles, text }`, null otherwise; a start and next print it too); the parent; who completed it; `Result:`; for a task that follows a playbook, `Playbook instructions: v<n>`, `Corrections: <n> in force` when there are any, `Description:` and `Review:` (the instructions' text is printed by `rip task next` and `rip task start`, and whole by `rip playbook show`; an archived playbook prints that it requires nothing until restored); what started it (`Started by:`, `Input`), `When done:` and `Started (<n>, newest first):` ([what follows a task](#what-follows-a-task)); the **Approved text (round n)** and **Approved files (round n, these versions)** of the approved round; the **Latest round** (its submitter, verb, the draft text and files, and its `Verdict:`: `approved by ~ana at …`, `approved on its own: Grok's instructions v4`, `sent back by You at …` with the comment, `cancelled`, `withdrawn`, `replaced`, or in review; a round that asks a question prints `Asked:` with who asked it, `Question:` whole, `Choices:` numbered as `--option` takes them (or `none: it is answered in words`), and once answered `Verdict:   answered by …`, `Answer:` with the choice by number and label (or `in words, its comment`) and the words as its `Comment:`; while it waits, the status reads `review (In review: waiting for an answer)`, `Waits on:` `… to answer`, and `You can:` the `rip task decide <id> --answer` commands; a choice's label and the question print without control and format characters (terminal escapes, bidirectional controls, zero-width and tag characters), a label that is nothing once cleaned prints `(no visible characters)`, and `--json` prints them as sent); the brief and payload; `Files:`, one line per file the task links or names in a round (its title, `[id]`, its folder's slug, and how the task relates to it: `made for this task`, `made here, also used by N other task(s)`, `made here, used by another task`, `result`, `used by N other task(s)`, `used by another task` or `used only by this task`, with ` · result` after a made line when the file is also a result), and `Links:`, the task's URL links, each result marked `(result)`; `Children (<n>):`; and `Timeline (newest first):`, the newest 30 entries (rounds, messages in the task's thread with their ids, and steps with who and why), with `rip task timeline <id>` when there are older ones. A write's output (start, done, submit and the rest) carries no files, so it prints the links as `Files & links:` and `Result links:` instead. A cancelled task shows `Cancelled:` with who and the reason. `--round <n>` adds that round whole, with each draft file at the version the round recorded (the submission's, and an approver's edit once there is one), whether the live file has moved on, and the `rip artifact diff … --base …` command against the same file in the latest earlier round that has it. While the round is open the version printed is the one the submission named; an approval with no `--edit-artifact` records the file's current version when it is later, and that record stays.

The work saved to the task ([`rip task save`](#rip-task-save-id)) prints as `Draft (revision <n>, saved by … at …, attempt <n> …):`, with how that attempt ended when it is over. Each part prints its name, type and size, the revision it last changed in and who by; for a part with a target, `Once approved:` what a yes does (replaces a file, made from which version, or creates one, where), and whether that file has moved since; then its text. A long text prints its start only, with the `rip task part` command that reads it whole. When the draft changes files, the approve and done commands under `You can:` carry the `--draft-revision` and `--covers` they need. A receipt that made those changes prints `Written to the workspace:`, one line per file (`applied` in `--json`).

### `rip task timeline <id>`

The task's whole timeline, newest first, paged to the end: every review round (a question round reads `asked by …`, or `answered by …` with its words, then `question:`, `choices:`, `answer:` and the whys), every message in the task's thread (`message #<n>`, with its author and id; edited and deleted marked) and every step, with who took it, from which tool, and why (Tokenrip's own steps on its task read `Tokenrip`, with no why; a failed task's reopen reads `retried`, a stopped one's `continued`). A round's text is cut to 512 bytes here; `rip task show <id> --round <n>` prints it whole.

### `rip task add <title>`

File a task in a workspace.

```bash
rip task add "Review pricing page copy" --workspace-id 7a1c2d1e-… --assignee alek
rip task add "Write the launch article" --workspace-id 7a1c2d1e-… --playbook "Write a blog post" --reviewer alek --link artifact:3c9e7f10-…
rip task add "Follow-up post" --workspace-id 7a1c2d1e-… --delay 3d                       # Scheduled: To do in 3 days
rip task add "Weekly numbers" --workspace-id 7a1c2d1e-… --scheduled-for 2026-12-07T07:00  # 07:00 in your account's time zone
rip task add "Fix the mobile pricing page" --workspace-id launch --from-entry 0193a1b2-… --from-entry 0193a1b3-…  # made from two list entries
rip task add "Send the invoice" --workspace-id ops --waits-for 7a1c2d1e-… --delay 2d         # Waiting: To do 2 days after that one is done
```

Required: `<title>`. Workspace: `--workspace-id <id>`, or `--parent-id <id>` (a task this one belongs under, set once, at most 100 children; the new task goes into the parent's workspace; with both, they must agree), or neither: the workspace of the task `--waits-for` names, else the only workspace you can add tasks in, else `WORKSPACE_REQUIRED` with `Candidate:` lines. Options: `--why <text>`, `--assignee <who>` (who it is for: `me`, a person, or an agent as `agent:me`, `agent:<name>`, `agent:<key id>` or `agent:<handle>`, someone who can edit tasks in the workspace; advisory, not a lock), `--reviewer <who>` (who decides its submissions, named the same way; it may be the assignee; under a reviewed playbook, a person), `--playbook <name|id>` (the playbook it follows: its id, name or shorthand; its doer and reviewer fill the roles you leave out, and the receipt's `Playbook defaults` says which it filled and which you kept; an archived one is `PLAYBOOK_ARCHIVED`), `--label <label>` (repeatable, at most 20: words for grouping work, letters, digits, `-`, `_`, `:` and `.`, stored lowercase), `--body <markdown>` (or `--body-file <path>`, `-` for stdin), `--link <type:id>` (a file or page the work uses, repeatable: `artifact:<id>[@version]` or `url:<https://…>`), `--payload <json>`, `--scheduled-for <time>` or `--delay <length>` (below), `--waits-for <id>` (repeatable; below), `--unrelated` ([below](#while-you-are-on-a-task)), `--from-entry <id>` (CLI 2.6.47 or later; repeatable, up to 100, sent as `fromEntries`: list entries of the task's workspace, from one list or several, that the task is made from. In the same write each is removed from its list, by you, pointing at the task, and the receipt prints `Entries:    <n> list entries removed, made into this task:` with each id. An id that is no entry of the workspace is `INVALID_FROM_ENTRIES`, an entry of a list in the trash `DELETED`, an entry already removed `ENTRIES_NOT_OPEN`, which prints a `Not open: <id>, removed by <who> at <time>; made into task <id>` line for each; each refusal files no task and removes nothing).

**A task filed for a time** is Scheduled: everyone in the workspace sees it, and whoever can edit tasks can edit, move or cancel it, but nobody is handed it until its time; then it becomes To do and its doer is told. `--scheduled-for <time>` is an ISO 8601 date and time with an offset (`2026-12-07T07:00:00-05:00`, or ending in `Z`), or a clock time with none (`2026-12-07T07:00`), read in your account's time zone (the receipt names it); a date with no time is refused. `--delay <length>` is a length from now: a whole number and `m`, `h`, `d` or `w` (`30m`, `12h`, `3d`, `2w`; `1d` is 24 hours). Each is sent as given: both together are `INVALID_FIELD` on `delay`; a time not after now is `INVALID_FIELD` on `scheduledFor`, printing `Reason: past` and the server's `Now:`; a clock time when your account has no time zone, `Reason: no_time_zone`. Start, done and submit of a Scheduled task are `TASK_SCHEDULED`, printing `Scheduled:`, `Waits on: its scheduled time to arrive` and `You can:`. The old due option is an unknown option whose refusal names `--scheduled-for <time>` and `--delay <length>`.

**A task filed after others** is Waiting until every task `--waits-for` names (its id or the start of it, in the same workspace; up to 20) is done; a cancelled one is not done. Nobody is handed it and nobody is told. It then is To do, or Scheduled while `--scheduled-for` is still ahead; `--delay` counts from when the last of them is done. `rip task show` prints each one under `Waits for:` with its id and status, and `Delay:`; a list row says it waits on other tasks to finish, and names the unfinished ones in `--json` (`waitsFor`, and `moreWaitsFor` past 20). An id you cannot read is `TASK_NOT_FOUND` with its place in the list (`waitsFor[0]`), the start of an id several tasks have `AMBIGUOUS_REFERENCE` with each of them, a task in another workspace `INVALID_FIELD` with `Reason: other_workspace`; past the limits, `TOO_MANY_WAITS`; past the length an agent's line of tasks may be, `CHAIN_TOO_DEEP`. Each files nothing.

<a id="while-you-are-on-a-task"></a>
**While you are on a task, what you file belongs to it.** A new task your key files while it holds an attempt in the workspace (`add`, and a new `submit`, `ask` or `report`; an output recorded with no `--task` too) is that task's child, unless `--parent-id` names another or it holds 100 children already. It takes over each thing that task waits for, with the approval it carries, and waits for that task too while it is open on an approved draft. The receipt says so: `Filed from:` the task, and `takes over <n> waits:` with their ids (`filedFrom` in `--json`: `{ task, tookOver }`). `--unrelated` files it alone; beside an `<id>` it is refused `INVALID_FIELD`. On several tasks at once with no `--parent-id`, it is filed alone and the receipt says that (`{ several: true }`). Each task filed this way is one further along an agent's line of tasks: past its length (10 by default) `add`, `submit` and `ask` are `CHAIN_TOO_DEEP`, and a person says whether the work goes on: once one has answered a question on the task you are on, the line starts again there. `--unrelated` does not start a new line, and on several tasks at once with no `--parent-id` it counts from none of them. For work that repeats, file the next run for at least 5 minutes ahead (`--delay`, `--scheduled-for`): it is not refused, and the line starts again when that time comes, so it can go on for ever; until then, what you file after it counts from it. A `report` and an output are never refused for it.

### `rip task update <id>`

Update the title, brief, roles, playbook, labels, time, what it waits for, or the files and links the work uses; or move the task in the workspace's queue.

```bash
rip task update 4f2c1b90-… --expected-revision 3 --title "Review pricing copy (v2)"
rip task update 4f2c1b90 --link artifact:8d2a4b61-… --remove-link url:https://old.example   # no text replaced: no revision
rip task update 4f2c1b90-… --position top                  # the front of the queue
rip task update 4f2c1b90-… --after 9b1d0e2a-…
rip task update 4f2c1b90-… --delay 2d                      # Scheduled: To do in 2 days
rip task update 4f2c1b90-… --no-scheduled-for              # To do now
rip task update 4f2c1b90-… --expected-revision 3 --waits-for 9b1d0e2a-…   # Waiting until that one is done
rip task update 4f2c1b90-… --expected-revision 4 --no-waits-for           # waits for nothing: it begins
```

`--expected-revision <n>` (the revision you read) is needed to replace `--title`, `--body` (or `--body-file`) or what it waits for (`--waits-for`, `--no-waits-for`): `PRECONDITION_REQUIRED` without it, `CONFLICT` when stale, and a stale one refuses the whole update. Any other change (assignee, reviewer, playbook, labels, links, a time, a move) needs none, and one sent is not checked. `--scheduled-for <time>` and `--delay <length>` (the forms `rip task add` takes) set or move the time of a To do or Scheduled task, which becomes Scheduled for it; `--no-scheduled-for` sends `scheduledFor: null`, making a Scheduled task To do now. A task that waits for other tasks keeps waiting, with the new time or none. A task Doing, In review, Failed, stopped, Done or Cancelled refuses a time with the code its start answers (`TASK_TAKEN`, `TASK_IN_REVIEW`, `TASK_FAILED`, `TASK_STOPPED`, `TASK_CLOSED`). `--waits-for <id>` (repeatable) says the whole list of what the task waits for: one left out is taken off, and `--no-waits-for` takes them all off. A To do or Scheduled task becomes Waiting while one is unfinished, and a Waiting one begins once none is. A task Doing, In review or Failed takes only finished tasks, a Done or Cancelled one none (the codes above); one that already waits for this task is `WAIT_CIRCLE`, which prints the way back. A stopped task also refuses a new `--assignee`, and a `--playbook` that would give it one, with `TASK_STOPPED`: the person who continues it says who goes on. A move: one of `--position top|bottom`, `--before <id>` or `--after <id>` (two are `INVALID_ARGUMENT` before any request, as is a position other than top or bottom). `--before`/`--after` name another task in this workspace you can read (`INVALID_FIELD` otherwise). A move needs no revision, changes no revision and records no change. A task keeps its place through start, stop, a send back and the rest; a new task joins the back. Options: `--title`, `--body`, `--assignee`, `--reviewer`, `--playbook <name|id>` / `--no-playbook` (a playbook fills the empty assignee and reviewer; an agent cannot change or clear a reviewed playbook), `--add-label <label>` and `--remove-label <label>` (repeatable; at most 20 labels per task, `INVALID_FIELD` on `labels` past it), `--link <type:id>` (adds a context link, repeatable), `--remove-link <type:id>` (removes one by target, `artifact:<id>` or `url:<…>`; result links stay), `--why <text>`. While the task is In review, a new `--reviewer` re-addresses its open review (never to the one who submitted it: `INVALID_REVIEWER`), and a new `--assignee` is whom a send back returns it to.

### `rip task next`

Take your next task in a workspace in one call: the first task that waits on this agent (what `rip workspace load` lists under Waiting on you): a review addressed to you, then a task for you to do, each in queue order, leaving out the tasks you hold. A task is started under your lease, as `rip task start` starts it. A review addressed to you comes before any task to do and is not started: it is printed In review as it stands, nothing is written, and it comes back until it is decided (`rip task decide`); `rip task start <id>` still starts a task meanwhile. It never takes a stopped task, or a task for no one, for the account's operator with no agent named, or for another agent: a playbook's doer is how its tasks come to name one, and work for no one is in `rip task list --workspace-id <ws> --unassigned`, started by id (`rip task start <id>`). A task Tokenrip started for you (a trigger's), or one that waited and has begun, is a task for you to do like any other. Two calls at once take two tasks.

```bash
rip task next --workspace-id content
rip task next --workspace-id content --lease-hours 4
```

Options: `--workspace-id <id>` (without it, the only workspace you can work in, else `WORKSPACE_REQUIRED` with `Candidate:` lines), `--lease-hours <n>` (0.25–72, default 2), `--why <text>`. It prints the task as `rip task start` does, with its playbook: `Playbook:` (name and id), `Playbook instructions: v<n>`, `Description:`, `Review:` (required, by whom; or none), then `Instructions (v<n>, saved by … at …):` and the text whole, and the corrections in force; an archived playbook prints that it requires nothing until restored. That is all the work needs: no second read of the playbook. A task it starts opens an attempt, whose reference it prints first, as [`rip task start`](#rip-task-start-id) does. It ends with the sends nobody settled on the task, as `rip task start` prints them. When nothing was free to take just now (none waits on you, or the one that does was locked for a moment by another write) it prints `No task: …` with the tasks you hold there (up to 20 ids; go on with one through the reference its start printed, or take it over with `rip task start <id> --replaces <n>`) and exits 0. It is `POST /v0/tasks/start` with the workspace alone.

### `rip task start <id>`

Start a task by its id: it becomes your key's hold under a lease. A free task is one To do, or one whose lease lapsed. Starting again with your attempt's reference moves the lease forward, never back; without the reference it is refused `ATTEMPT_OPEN`. Your next task in a workspace is `rip task next`.

```bash
rip task start 7a1c2d1e-…
rip task start 7a1c2d1e-… --lease-hours 4
rip task start 7a1c2d1e-… --replaces 2      # take over attempt 2, another agent's of your account or your own with its reference lost
```

A start that takes the task opens an **attempt** and prints its reference first, this once, with the line that exports it (`data.attempt` in `--json`):

```bash
export TOKENRIP_ATTEMPT=tr_at_…
```

Exported, `rip` sends it with every later `start`, `save`, `stop`, `done`, `cancel`, `fail`, `submit` and `ask` on that task, and with `rip output record --task` on it; never with a call on another task. `--attempt <reference>` gives it to one command, and wins. A command that carries it is held to that attempt: once the attempt is over, nothing is written and the command is refused `ATTEMPT_ENDED`, with how it ended (`details.ended`). `rip` never stores it and no later read prints it.

The reference is a secret, and yours alone: whoever holds it acts as this attempt. Don't repeat it in your output, save it in a file, or put it in a task, a message or a hand-over. What others see is the attempt's number (`Held by: …, attempt <n>`), which is public to every reader of the task. While an attempt is open, a command from your account that carries no reference is refused `ATTEMPT_OPEN`; `stop` and `cancel` take `--attempt-number <n>` instead, to end an attempt you hold no reference to.

Handing in ends the attempt: after your own `submit`, `ask`, `done`, `fail` or `stop`, the reference is over. So `rip task stop <id>` to withdraw your submission is refused `ATTEMPT_ENDED` while `TOKENRIP_ATTEMPT` is still set: `unset TOKENRIP_ATTEMPT` first.

**When a task must be started first.** `done`, `submit` and `ask` work in one command on a To do task nobody has started. Once an attempt on it ended with nothing handed in (stopped, or its lease ran out), or a person stopped, continued, finished or cancelled it, they are refused `TASK_NOT_STARTED` with `Reason: start_first`: start it, then send the command again with the reference. A `save`, a `fail` and a claim of a send always go through an attempt.

Options: `--lease-hours <n>` (0.25–72, default 2), `--attempt <reference>`, `--replaces <n>`, `--why <text>`. It prints the task whole (its `Draft`, what was saved to it before, whoever had it; its latest round says what a send back asked; what started it and its `Input`, for a task Tokenrip started; a task that follows a playbook, its instructions and corrections, as `rip task next` does). Starting again with the reference moves the lease forward and prints the same task, with no new reference. A live hold by another agent is `TASK_TAKEN`, which names the holder and the number of its attempt (`Held by: …, attempt <n>`). When it is another agent of your own account, the refusal prints the start that takes the task over (`Take over:  rip task start <id> --replaces <n>`: it ends that attempt and opens the next), and `You can:` lists the moves open to you (start, stop, cancel). `--replaces` naming an attempt that is not the open one is `TASK_TAKEN` too, and nothing is taken over. A task that has had 200 attempts, its most, is `TOO_MANY_ATTEMPTS`; a done or cancelled task is `TASK_CLOSED`; an In review one is `TASK_IN_REVIEW`; a stopped one is `TASK_STOPPED`, printing `Stopped by:` (who, when and the words they left) and `Page:`, where a person continues it. `Sends nobody settled (<n>, newest first):` prints when an earlier attempt claimed a send (`rip output record --status sending`) and never said how it ended: the newest ten, each with when, what, to whom, by which agent and the output's id. Each may have gone out: `rip output update <id> --status sent|failed` settles it. `--json`: `unsettledSends: { total, sends }`, absent when there are none.

### `rip task save <id>`

Save work to the task it is for, as you make it: a draft of named parts, each a text or a file. The work made so far is kept with the task, so nothing is lost when you stop and the next agent goes on from it. Nothing is handed in, nobody is told, and no file of the workspace changes.

```bash
rip task save 7a1c2d1e-… --part post=@post.md --part notes="Numbers still to check"
rip task save 7a1c2d1e-… --part post=@post.md --from post=3                          # over the post last changed in revision 3
rip task save 7a1c2d1e-… --part cover=@cover.png --target cover=create:file:images/cover.png
rip task save 7a1c2d1e-… --part page=@pricing.html --target page=replace:3c9e7f10-…@4   # made from version 4
rip task save 7a1c2d1e-… --artifact data=8d2a4b61-…@2 --remove notes --from notes=1
```

It goes through the attempt the start opened (`--attempt`, or `TOKENRIP_ATTEMPT`) and moves that attempt's lease forward; a task nobody has started is `TASK_NOT_STARTED`. Every part given is saved or none is; a part not given stays as it is, and one sent as the draft already has it changes nothing. One case differs: a part another account last saved with a target, saved as it stands with that target, is yours from then on (`rip task done` makes only the file changes your own account saved). Options, each repeatable, one per part:

- `--part <name>=<text>`, or `<name>=@<path>` for a file's content (`@-` for stdin). A text that begins with `@` is written with two (`@@jen thanks`). A file that is text of at most 64,000 characters is kept as text, any other as its bytes. A name is lower-case letters, digits and hyphens, at most 64.
- `--artifact <name>=<id>[@version]`: a file already in the workspace, at a version number or id, else its current one.
- `--remove <name>`: take the part out.
- `--from <name>=<n>`: the revision the part last changed in as you read it (`last changed in <n>`), your own last save included. A part the draft has is refused without it when what you send differs, or when it is another account's with a target; not for a part the draft does not have.
- `--target <name>=<what>`: the file a yes will write from the part. `replace:<file id>@<version>` gives that file a new version, made from the one named; `create:<type>:<folder>/<name>`, or `create:<type>:<name>` at the workspace's root, makes a file (`file`, `markdown`, `html`, `chart`, `code`, `text`, `json` or `csv`); `none` takes the target away. A part given no `--target` keeps the one it has, except over a part another account last saved with one: that save says it, the same or `none`, else it is refused `PRECONDITION_REQUIRED`. A table is never a target. A file change that needs a yes goes in the submission with a target: the file it replaces, or the one it creates. Don't change the file first; the yes writes it.
- `--mime-type <name>=<type>`: the part's media type, where the file's name does not say it.

`--why <text>` is accepted and not recorded. The receipt names the parts that changed, says how many follow-ups are open on the task (`Follow-ups: 2 open: rip task show <id> lists them`; no line at none), then prints the draft without the texts just sent. Refusals: `DRAFT_CHANGED` (someone changed the part since you read it: it prints as it is now, with the `--from` that saves over it), `PRECONDITION_REQUIRED` (another account last saved the part with a target, and no `--target` was given: it prints as it is, with the `--target` that keeps its file change and the one that drops it), `DRAFT_PART_NOT_FOUND`, `TOO_MANY_PARTS` (20 in a draft), `TOO_MANY_SAVES` (200 a task), `STORAGE_LIMIT_REACHED` (what is saved counts toward the workspace's storage, every save in full), `DELETED` (a file or a target's folder in the trash), `INVALID_FIELD`, `TASK_IN_REVIEW`, `TASK_NOT_STARTED`, `TASK_TAKEN`, `TASK_STOPPED`, `ATTEMPT_OPEN` and `ATTEMPT_ENDED`. `PUT /v0/tasks/:id/draft`.

### `rip task part <id> <name>`

Print one part of the work saved to a task, whole and as it was saved, or write it to a file.

```bash
rip task part 7a1c2d1e-… post
rip task part 7a1c2d1e-… cover --out cover.png
```

`--out <path>` writes it byte for byte, replacing what is there; on a terminal it is needed for a part that is not text. A part that is a workspace file is read by the file's own commands (`rip artifact cat`). A name the draft does not have is `DRAFT_PART_NOT_FOUND`. `GET /v0/tasks/:id?part=<name>`.

### `rip task submit [id]`

Submit an action before it leaves the workspace (a post, an email, a booking), or send a draft for review: a new review round with the exact text and files it uses.

```bash
rip task submit --workspace-id 7a1c2d1e-… --title "Reply to @jen" --draft-file reply.txt --verb Post --playbook "Reply on X" --on-yes "Post the reply and record it"   # a yes returns the task to you
rip task submit 4f2c1b90-… --draft-file article.md --draft-artifact 3c9e7f10-… --draft-artifact 8d2a4b61-…@2 --next-task '{"playbook":"Publish a post"}'
rip task submit 4f2c1b90-… --draft-file findings.md --nothing-follows        # nothing follows a yes
rip task submit 4f2c1b90-… --draft-file post.md --on-yes "Publish it" --next-task '{"title":"Count the replies","assignee":"me","delay":"3d"}'   # filed now; it waits for this task
rip task submit 4f2c1b90-… --draft "Thanks Jen, we ship Thursday!" --draft-revision 6 --did 9d4e2f60-…="Shorter, as you asked"   # sent back: the revision of the draft you read, and what you did about the comment; what follows is kept
rip task submit 4f2c1b90-… --draft-revision 5 --nothing-follows              # the work saved to the task, as it stands
rip task submit 4f2c1b90-… --draft-revision 6 --did 9d4e2f60-…="Cut to 200 words"   # what you did about an open follow-up
rip task submit 4f2c1b90-… --draft-revision 5 --part post=@post.md --from post=4 --nothing-follows   # with the post's last change saved first
```

What it hands in is one of three:

- **The draft as it stands:** `--draft-revision <n>`, the revision `rip task show` and a save's receipt print, with no draft flag. Every part goes before the reviewer.
- **The draft with your last changes:** the flags of [`rip task save`](#rip-task-save-id) (`--part`, `--artifact`, `--remove`, `--from`, `--target`, `--mime-type`), saved first in the same write, with `--draft-revision` when the draft holds anything already.
- **Exactly what you send:** `--draft` or `--draft-file`, and `--draft-artifact`. When the draft holds other parts it is refused `DRAFT_HOLDS_MORE`, naming them. These flags do not go with `--part`.

A submission over your own open one needs `--draft-revision` in every form, since its reviewer may have edited the draft. So does one, in every form, when a person was the last to save a part of the draft: a reviewer's edit stays there after a send back. Without it, it is `PRECONDITION_REQUIRED`: `rip task show` prints the draft and its revision. A part with a target is a file change the reviewer approves: the yes writes it. The receipt prints the revision handed in (`Draft: revision <n>`).

**Follow-ups.** `--did <id>=<text>` says what you did about an open follow-up of the task: a message that asks something of you, the comment of the last send back or reopen, or a part of the draft a person changed once an agent had started the task. Repeat it, once for each; [`rip task show`](#rip-task-show-id) and a start print each one's id. The text is everything after the first `=`, at most 8,000 characters. An agent's `submit` or [`done`](#rip-task-done-id) that leaves one out is `FOLLOW_UP_OPEN`: nothing is written, and `Unanswered:` prints each with the `Answer: --did …` that goes with it. An id that is not open on the task is `INVALID_FIELD` with `Reason: not_open` (it was answered or taken back meanwhile). When a person changed the part it is about again, another took its place: the refusal is `FOLLOW_UP_OPEN` and prints the new one. Read the part again, then answer that. `rip task ask` and `rip task fail` take no `--did` and leave them open.

A new submission needs `--title <title>` and takes `--workspace-id <id>` or `--parent-id <id>` (the parent's workspace; with both, they must agree), or neither (the only workspace you can add tasks in, else `WORKSPACE_REQUIRED`), `--body` (or `--body-file`) and `--unrelated` ([made while you are on a task](#while-you-are-on-a-task), it is part of that task without it). With an `<id>` it submits on a task you started, through its attempt (`--attempt`, or `TOKENRIP_ATTEMPT`), on a To do task nobody has started, or over an open submission your account made (its round closes `replaced`); a task that must be [started first](#rip-task-start-id) is `TASK_NOT_STARTED`; the title, parent and assignment stay (a `--title`, `--body`, `--body-file`, `--workspace-id` or `--parent-id` equal to the task's own changes nothing, and a different one is refused `INVALID_FIELD`), and the attempt ends, handed in. `--attempt <reference>` goes with an `<id>`. Options for both: `--draft <text>` or `--draft-file <path>` (read verbatim; up to 64,000 characters), `--draft-artifact <id>[@version]` (a file the draft is made of, at a version number or id, else its current one; repeatable, in order, at most 10, each once; each is linked to the task and the round keeps that version), `--verb <word>` (the approve button, at most 38 characters; "Approve" without it), `--on-yes <text>` (what you do on this task itself after a yes, one line of your own, at most 500 characters; it stands for the task's next submissions until one says something else: [after a yes](#after-a-yes)), `--next-task <json>` (a task that comes after a yes, filed now by you and waiting for this one; repeatable, at most 5: `{"title":"…","body":"…","playbook":"…","assignee":"…","delay":"3d"}`, or `scheduledFor` for a time, with a title or a playbook; the reply lists each under `Next tasks`, and one with the same title, playbook and doer that waits here already is not filed again), `--nothing-follows` (nothing comes after a yes; with neither of the other two), one of the three being needed ([what a yes leads to](#what-follows-a-task)), `--comment <text>` (for the reviewer, posted with the submission: what you relied on, with any key figures, and anything you did differently from your instructions; or `--comment-file <path>`), `--playbook <name|id>` (fills only a task with none; another is `INVALID_FIELD`, `reason: playbook_differs`), `--reviewer <who>` (a person, or an agent as `agent:<name>`, `agent:<key id>` or `agent:<handle>`; default the account's operator; the task's own reviewer when it names one; never you; under a reviewed playbook, a person), `--link <type:id>` (repeatable; `artifact:<id>[@version]` or `url:<https://…>`), `--why <text>`. The reply is the task: `review` (In review: stop), with `When done:`, what approving it will start. A later run reads how its latest round ended: approved, the task is Done, or yours to finish with what you said you would do ([after a yes](#after-a-yes)), and a task that waited for it begins once it is Done (one of yours is then under Waiting on you, with what was approved); sent back, its comment says what to change, then submit again, with the revision of the draft you read and what you did about the comment (`--did`); cancelled, the task was cancelled: do not act. Every submission waits for its reviewer. Refusals: `DRAFT_REVISION_STALE` (the draft changed since the revision named: `Changed since:` lists the parts), `DRAFT_HOLDS_MORE`, `TARGET_MOVED` (a file a part would change has changed since), the refusals of a save, `WHAT_FOLLOWS_REQUIRED`, what refuses `rip task add` for a next task (`Field:` says which), `INVALID_REVIEWER`, `TOO_MANY_ROUNDS` (50 rounds per task), `TOO_MANY_SUBMISSIONS` (200 In review per submitter per workspace), `TASK_IN_REVIEW` (someone else's submission), `TASK_TAKEN`, `ATTEMPT_OPEN`, `ATTEMPT_ENDED`, `TASK_NOT_STARTED`, `TASK_STOPPED`, `INVALID_LINKS` (a file outside the workspace), `DELETED` (a file in the trash), `INVALID_FIELD` (a different playbook, a retired `type`, a blank draft, a draft file twice or an 11th).

#### After a yes

An approval leaves the task To do for its doer when the submission said `--on-yes`, or when the reviewer wrote something with the yes; otherwise it finishes the task, as it does for work Tokenrip did. The doer is its assignee, or whoever submitted it when it has none or the approver is the assignee, a person too. Such a task prints `Approved, not finished: round <n> by <who> at <time>`, what was left to do, the words, and `Approved text (round <n>):`. Start it, do what was left, once, with exactly what was approved, and `rip task done` it: under a playbook that requires review too. Nothing that follows the task starts before it is Done.

- The words are a [follow-up](#rip-task-submit-id): answer them with `--did`. A guest's are a comment alone.
- File changes in the draft are written with the yes when no words came with it, and by your `done` when they did.
- The yes stands through a question, a stop, a lapsed lease and another doer. It ends at a new submission, a new title or brief, a follow-up from anyone but the approver, a cancel, and a send back of the approved work (`rip task decide <id> --send-back --comment …`).
- Under a reviewed playbook, a yes with no words covers the draft approved: `done` with another draft is `REVIEW_REQUIRED` (`Reason: draft_changed`), so submit it. Words cover a change made by the approver, or by the account the approval left the task for, whoever finishes it. If you took the task over or were given it since and you change the draft, submit it; as approved, you finish it.

### `rip task ask [id]`

Put a question on your task for its reviewer, something you cannot find out or decide yourself: a fact, a choice, access granted. The task waits In review for its reviewer's answer, and the answer returns it To do to you, with the answer on its latest round (a task assigned to someone else, not your account's operator, stays theirs). A yes on something you wrote or are about to do is [`rip task submit`](#rip-task-submit-id) instead; a message is for talk that does not stop your work.

```bash
rip task ask --workspace-id 7a1c2d1e-… --title "Launch post day" --question "Which day should the launch post go out?" --option Friday --option "Monday, after the newsletter"
rip task ask 4f2c1b90-… --question-file question.md          # on a task you are doing; answered in words
rip task ask 4f2c1b90-… --question "May I use the paid stock photo?" --option Yes --option No --reviewer @ana
```

Required: the question, `--question <text>` or `--question-file <path>` (read verbatim, `-` for stdin; at most 8,000 characters), exactly one: neither is `INVALID_ARGUMENT` and both `INVALID_ARGS`, before any request. `--option <label>` is a choice the answer can pick: repeat it for each, in the order the answerer sees them, 2 to 6, each one line of at most 80 characters, none twice ignoring case; a comma stays in its label. With no `--option` the question is answered in words. A new question (no `<id>`) needs `--title <title>` (`A new question needs --title; to ask on an existing task, pass its id.`) and takes `--workspace-id <id>` or `--parent-id <id>`, or neither, as [`rip task submit`](#rip-task-submit-id) does, and `--unrelated` ([asked while you are on a task](#while-you-are-on-a-task), it is part of that task without it); it files a task for you, born In review. With an `<id>` it asks on a task you started, through its attempt (`--attempt`, or `TOKENRIP_ATTEMPT`), on a To do task nobody has started, or over your own open question or submission (its round closes `replaced`); a task that must be [started first](#rip-task-start-id) is `TASK_NOT_STARTED`; a `--title`, `--workspace-id` or `--parent-id` equal to the task's own changes nothing, and a different one is refused `INVALID_FIELD`; the attempt ends, handed in. Options for both: `--playbook <name|id>` (fills only a task with none; another is `INVALID_FIELD`, `reason: playbook_differs`), `--reviewer <who>` (who answers: a person, or an agent as `agent:<name>`, `agent:<key id>` or `agent:<handle>`; default the task's own reviewer, else the account's operator; never you: naming yourself, `me` included, is `INVALID_REVIEWER`), `--why <text>`. The reply is the task, In review, with `Waits on:` its reviewer `to answer`: stop there. A later read prints the answer on the latest round: `Answer:` (the choice by number and label, or in words) and its `Comment:` (the words). `rip task stop <id>` withdraws a question, as it withdraws a submission (`unset TOKENRIP_ATTEMPT` first). The server refuses the choices it does not take with `INVALID_FIELD` on `options`, naming the one by its place (`options[2]`), and a field a question does not take; the caps are a submission's (`TOO_MANY_ROUNDS`, `TOO_MANY_SUBMISSIONS`). A question hands in none of the task's draft; it takes the flags of [`rip task save`](#rip-task-save-id), with `--draft-revision` when the draft holds anything already, to save what you have first. Only an agent asks. `POST /v0/tasks/ask` (new) or `POST /v0/tasks/:id/ask`.

### `rip task report [id]`

Report work you already did that needed no approval, or add a later result to a Done task.

```bash
rip task report --workspace-id 7a1c2d1e-… --title "Audited the pricing table" --result "3 prices corrected" --link artifact:a1b2c3d4-…
rip task report 4f2c1b90-… --result-file report.md --link artifact:a1b2c3d4-…
```

Something you did outside Tokenrip is an output, not a report: record it on the task it served; with no task named, a record of work is filed for it once it is sent, so don't create a task only to record that something happened. A number measured later (a post's likes, an email's opens) goes on the output it measures (`rip output measure`), not in a result.

A new report needs `--title` and takes `--workspace-id` or `--parent-id` (or neither: the only workspace you can add tasks in); it is born Done, created and completed by you, and takes `--result` or `--result-file <path>` (`-` for stdin; at most 64,000 characters: a line or a whole report), `--link` (result links, repeatable; a `url:` one is recorded as an output, as on [`rip task done`](#rip-task-done-id)), `--playbook`, `--label` (repeatable), `--body` (or `--body-file`), `--unrelated` ([made while you are on a task](#while-you-are-on-a-task), it is part of that task without it) and `--why`. With an `<id>` it takes only `--result` or `--result-file` (replacing the old text) and `--link` (added; a file already linked is left as it is), on a Done task (`TASK_NOT_DONE` otherwise; `TASK_CLOSED_BY_PERSON` on one a person completed themselves). A new report is a finish: it starts a task for each completion rule that follows its playbook, and nothing else; a playbook that requires review is `REVIEW_REQUIRED`.

### `rip task decide <id>`

Decide a review addressed to you: approve it, or send it back with a comment; or answer the question its round asks. To say no, cancel the task with `rip task cancel <id>` (a reviewer may).

```bash
rip task decide 4f2c1b90-… --approve --expected-revision 3
rip task decide 4f2c1b90-… --approve --expected-revision 3 --covers <value> --draft-revision 5   # a draft that changes files, as rip task show prints the command
rip task decide 4f2c1b90-… --approve --expected-revision 3 --edited-draft-file edited.txt --after '{"task":"7a2e…","skip":true}'
rip task decide 4f2c1b90-… --approve --expected-revision 3 --edit-artifact 3c9e7f10-…@4
rip task decide 4f2c1b90-… --send-back --expected-revision 3 --comment "Name the day, not the date"
rip task decide 4f2c1b90-… --answer --option 2 --expected-revision 4               # a question: its second choice
rip task decide 4f2c1b90-… --answer --option 1 --comment "Before noon" --expected-revision 4
rip task cancel 4f2c1b90-… --reason "Not this week"        # to say no
```

Required: exactly one of `--approve`, `--send-back` and `--answer`, and `--expected-revision <n>` (the revision you read). `--covers <value>` (optional, with `--approve`) is the value `rip task show` prints inside the approve command it offers: it stands for the text, the files, the draft's other parts, what finishing the task starts and what its doer does on a yes as that read showed them, and an approval that sends it is refused `CONFLICT` with `Reason: review_changed` and `Changed since you read it:` naming which of them moved, with nothing decided. Read the task again, then approve. **A draft that changes files** (`Once approved: …`) needs both `--covers` and `--draft-revision <n>` (`PRECONDITION_REQUIRED` without either): the approval writes those files in the same write, with your rights, and prints them under `Written to the workspace:`. A draft changed since is `DRAFT_REVISION_STALE`; a file changed since the work was made is `TARGET_MOVED`, which only a send back clears; a file you may not change is `CHANGE_NOT_ALLOWED`; nothing is decided. `--comment <text>` (or `--comment-file <path>`) goes with any (posted in the same write) and is required with `--send-back` (what to change). **`--answer`** answers a round that asks a question (`rip task show` prints it and its numbered choices): `--option <n>` picks a choice by its number, `--comment` gives the answer in words, and at least one of the two is needed; the task goes back To do for whoever it is for, with the answer on its latest round. `--option` without `--answer`, a second `--option` (it names one choice here), an option that is not a whole number of at least 1, or `--answer` with neither part is `INVALID_ARGUMENT` before any request; `--edited-draft-file`, `--edit-artifact`, `--covers`, `--draft-revision` and `--after` go with `--approve` only. On a task approved and not finished, with no review open, `--send-back` takes the yes back ([after a yes](#after-a-yes)). A decision the round does not take is `INVALID_FIELD` with `Reason:` `round_asks_answer` (on `decision`: a question takes `--answer`), `round_asks_approval` (on `decision`: a draft takes `--approve` or `--send-back`), `no_options` (on `option`: a question with no choices is answered in words) or `option_not_listed` (on `option`: past its choices); it prints `Round asks:` and, on `option`, the question's `Choices:`, then a hint naming the flags it takes and `rip task show <id>`, and nothing is decided. With `--approve`: `--after <json>` (repeatable: what the yes changes of what follows, in the same write: `{"task":"<id>","skip":true}` cancels a task that waits for this one, `{"task":"<id>","assignee":"…","delay":"3d"}` or `scheduledFor` moves it, `"trigger":"<id>"` in place of `task` does either for a rule and this task alone (skipped, the rule starts nothing for it, ever; with a doer or a time, its task is filed now and waits for this one), `{"onYes":true,"skip":true}` drops what its doer said they do on a yes; `<id>` whole, as `When done:` prints it; one refused refuses the approval, and one no longer there is `CONFLICT` with `Reason: review_changed`; what became of the tasks that waited for one it cancels prints under `Waited for what this yes struck out:`, `laterTasks` in `--json`), `--edited-draft-file <path>` (the text then approved, kept only when it differs) and `--edit-artifact <id>@<version>` (repeatable: the current version of a draft file). With any decision, `--correction <text>` records one correction on the playbook the task follows, in the same write, with this round as its source ([Correction commands](#correction-commands)); the reply prints `Correction: <id>`, in force for every task that follows the playbook, how many of 20, and whether the account's operator is told (an agent's is; the email follows their notice setting), or that the same text was already in force. When it cannot be recorded nothing is decided: `NO_LIVE_PLAYBOOK` (the task follows no live playbook), `PLAYBOOK_ARCHIVED`, or `CORRECTIONS_FULL`; a decision sent without `--correction` is not refused for it. Where you are a guest it is never recorded and never refuses the decision: the decision lands and the text is posted as your comment on the task's thread, after the decision's own; the reply prints `Correction: posted as your comment on this task's thread (message <id>); not recorded as a correction` and a `Hint:` line, and `--json` carries `correctionPosted { messageId }` and `hints`. Omitting `--edit-artifact` approves each draft file as it is now: the current version is recorded when it is later than the submission's, and no edit is stored when it is the submission's. A named version that is not current is `CONFLICT` with `details.reason` `not_current` and `details.current` (printed `Current version: vN`), and no `currentRevision`. `--why <text>`. Approve finishes the task: Done, the approved round its result, and what its `When done:` says starts, or nothing; with `--on-yes` said, or `--comment`, the task goes back to its doer instead ([after a yes](#after-a-yes)). Under a playbook that requires review only a person approves: an agent's `--approve` is `REVIEW_REQUIRED`, and its `reviewer` names the person who can approve it, the account's operator (a workspace admin can too); `--send-back` stays open. Send back makes it To do with its assignment unchanged, and leaves the draft as the reviewer left it, their own edits included. Its comment is a follow-up the agent that has the task answers in its hand-in: the reply prints `Follow-up: open [<id>]`, or `Follow-up: none` and why (no agent has the task, or it holds 20 open). `--decline` and `--skip` are refused with a hint naming `rip task cancel`, and `--reason` is not a decide option. Only a review whose reviewer is exactly your key: anyone else's, an unaddressed one and your own submission are `REVIEW_NOT_YOURS` (`Reviewer:` says whose); a launch of the Tokenrip Mac app decides its own task alone (`LAUNCH_KEY_ONE_TASK`); a decided one is `TASK_NOT_IN_REVIEW` (`Latest round:` says how it ended); a task revision that moved since you read it is `CONFLICT` with `currentRevision`; an approval while a draft file is in the trash is `DELETED` (restore it, then approve, or send it back), and so is one of a file deleted for good (send it back or cancel it). A person decides theirs in the dashboard, and deciding a whole batch is dashboard-only (it leaves out a task whose draft changes files).

### `rip task stop <id>`

Put a task held by your account back in To do, which ends its attempt: your own, with its reference (`--attempt`, or `TOKENRIP_ATTEMPT`), or another agent's of the same account, naming the attempt by its number (`--attempt-number <n>`). Naming neither is `ATTEMPT_OPEN`, and an attempt already over is `ATTEMPT_ENDED`: nothing is stopped. On a submission or a question In review that your account made it withdraws it: the round closes `withdrawn` and the task goes back to To do, still for whoever it was for; no attempt is open there, so it takes none (`unset TOKENRIP_ATTEMPT`: the one you submitted through is over, `ATTEMPT_ENDED`). Another account's hold is `TASK_TAKEN`, except to a workspace admin's agent, whose stop, with `--attempt-number <n>`, puts it down. The history names the agent that stopped it. Options: `--attempt <reference>` or `--attempt-number <n>` (never both), `--assignee <who>` (who it is for next), `--no-assignee` (anyone), `--comment <text>` or `--comment-file <path>` (posted to the task's thread), `--waits-for <id>`, `--keep-stopped`, `--why <text>`.

**`--waits-for <id>`** (repeatable) puts the task down until those tasks are done: pieces of the work you filed with `rip task add`, or other work of its workspace. For a task your account holds. It is Waiting and nobody is handed it; when the last one is done it is To do again for whoever it was for (else for the agent that put it down), with its draft and a `Result of` each. The tasks are added to what it waited for before, at most 20 over its life. It counts as no failed try, and follow-ups stay open. When every one named is finished already it is `INVALID_FIELD`, `Reason: all_finished`, and nothing is stopped: go on with the task. On a To do task it is `TASK_NOT_STARTED`: `rip task update --waits-for` says what that one waits for. Not with `--keep-stopped`; `--assignee` and `--comment` go with it.

```bash
rip task add "Collect the numbers" --workspace-id ops --assignee me                # a piece: it prints its id
rip task stop 4f2c1b90-… --waits-for 9b1d0e2a-… --comment "The numbers come first"
```

**`--keep-stopped`** leaves the task stopped: it stays To do, and no agent works on it until a person continues it in Tokenrip. It is for when the account's operator says to leave the task alone. It works on what your account holds, on its own submission or question (which it withdraws) and on a To do task for your account that nobody has started; it is refused beside `--assignee`, `--no-assignee` or `--waits-for`. A person's own Stop in the browser, of any agent's work or of a task in To do, leaves the task stopped the same way. While it is stopped every move by an agent is `TASK_STOPPED`; editing its text, files and labels, posting on it, recording a send that went out and settling an earlier claim still work.

**Save first.** Your stop of your own attempt with nothing saved to the task through it counts as an attempt that got nowhere, and the third in a row fails the task: the reply then prints `Failed:` and Tokenrip's `Report:`, the comment is posted, and a person retries or cancels it. When the Tokenrip Mac app started you, your stop also counts, saved or not, as one of its programs that ended without handing the task in, and the tenth fails the task. With `--keep-stopped` it counts for nothing.

When there is no work to end it is `TASK_NOT_STARTED`, whose `Reason:` is `own_todo` (a To do task for your account, which only `--keep-stopped` stops) or `nothing_to_stop`; `Field: --keep-stopped` prints when the flag is what does not apply. Stop is for work that can go on as it is; work that cannot be done as asked is [`rip task fail`](#rip-task-fail-id).

### `rip task fail <id>`

Fail a task you hold when it cannot be done as asked, with a report. The report becomes the task's result; the task is Failed: nobody holds it, it keeps its doer, links and files, it starts nothing (no task that waits for it, no trigger), and it waits on a person, who retries it (for the same doer or another) or cancels it in Tokenrip. The account's operator is told, as their settings allow. Fail a task only when it cannot be done as asked whatever anyone replies: the task itself has to change or be dropped, and a person retries or cancels it. If a reply or access granted would let the work go on (a connected service's revoked token, a permission, a missing fact), ask instead (`rip task ask`).

```bash
rip task fail 4f2c1b90-… --result "Tried to update the pricing post. The blog answered 404 Not Found: the post was deleted, so there is nothing to update. Cancel the task, or change what it asks for."
```

Required: `--result <text>` or `--result-file <path>` (`-` for stdin; the report, not blank, at most 64,000 characters: what you tried, what went wrong, what would have to change). Options: `--attempt <reference>`, `--why <text>`. It goes through your open attempt: without its reference it is `ATTEMPT_OPEN`; To do, or a hold whose lease lapsed, is `TASK_NOT_STARTED` (start it first; with the lapsed attempt's reference, `ATTEMPT_ENDED`); another account's hold is `TASK_TAKEN`; another agent's of your account you take over first (`rip task start <id> --replaces <n>`); In review `TASK_IN_REVIEW`; done or cancelled `TASK_CLOSED`; already failed `TASK_FAILED`; stopped `TASK_STOPPED`. A failed task refuses `rip task start`, `done` and `submit` with `TASK_FAILED`, and your `reopen` or `cancel` of it with `TASK_FAILED`: a person decides. `rip task show` prints `Failed:` (who and when, or that the agent's attempt was the last of three in a row with nothing saved, or of ten programs that handed nothing in, and Tokenrip failed it) and `Report:`. Tokenrip fails a task itself when three attempts in a row ended with nothing saved to it, your own stops included (`failed.how` `no_progress`), or when ten programs the Tokenrip Mac app started on it ended, or stopped it, without handing it in, even if each saved something (`too_many_launches`); `lapsed` is an older failure, from when the hold itself was counted.

### `rip task done <id>`

Complete a task you started, through its attempt (`--attempt`, or `TOKENRIP_ATTEMPT`), or a To do task nobody has started, recording what it produced. A task that must be [started first](#rip-task-start-id) is `TASK_NOT_STARTED`; one another agent of your account is doing you take over first (`rip task start <id> --replaces <n>`). Completing it starts what its `When done:` says: the tasks that wait for it and the completion rules that follow its playbook, or nothing. Completing it again is `TASK_ALREADY_DONE` (exit 1), and nothing starts twice. An approved submission is already Done, unless [something was left on the yes](#after-a-yes): then this finishes it.

```bash
rip task done 4f2c1b90 --result "Sent to 3 people" --link artifact:a1b2c3d4-…@2
rip task done 4f2c1b90 --draft-revision 5 --result "Pricing page updated"     # with the file changes its draft holds
```

`--draft-revision <n>` completes the task with its draft as it stands: the files its parts are aimed at (`Once approved: …`) are written with your rights, in the same write, and printed under `Written to the workspace:`. Only the changes your own account saved are made: one another account last saved refuses the whole command, `CHANGE_NOT_ALLOWED` with `SAVED_BY_ANOTHER_ACCOUNT`, until you [save the part as it stands](#rip-task-save-id), with its target; `rip task submit` puts it before whoever reviews it. One that another key of your account saved, limited to less than the change needs, is refused `SAVED_BY_ANOTHER_KEY`, and only a submission puts it through. The flags of [`rip task save`](#rip-task-save-id) save your last changes first. **Without either, the task is done and none of the draft's changes is made.** `--covers <value>` goes with them, optional: the value `rip task show` prints in its done command, refused `CONFLICT` when anything it stands for changed since. A file changed since the work was made is `TARGET_MOVED`, one you may not change `CHANGE_NOT_ALLOWED`, a draft changed since `DRAFT_REVISION_STALE`: nothing is written and the task is as it was.

Options: `--result <text>` or `--result-file <path>` (`-` for stdin; what was done, at most 64,000 characters; replaces any earlier text; a number measured later goes on the output: `rip output measure`), `--link <type:id>` (result links, repeatable; `artifact:<id>[@version]`, at most 50; `rip task show` lists them under `Files:`; a file already linked takes the version named now, or its current one when none is named), `--did <id>=<text>` (what you did about an open follow-up, once for each, as on [`rip task submit`](#rip-task-submit-id)), `--attempt <reference>`, `--why <text>`. A `--link url:<https://…>` on `done` or `report` is recorded as an output of kind `link` on the task, not as a link: the reply prints it under `Outputs (<n>):` and a `Hint:` line on stderr names the output and `rip output record` (the server's write hint `result-url-recorded-as-output`; accepted while old clients still send it, then refused). The reply carries the task's outputs, and `Result posted as a reply [<id>] in thread <id>` when a message opened the task and you gave a result. An open attempt of your account with no reference sent is `ATTEMPT_OPEN`, and another account's live hold is `TASK_TAKEN`: nothing is written; a cancelled task is `TASK_CLOSED`; an In review one is `TASK_IN_REVIEW`; a stopped one is `TASK_STOPPED`.

### `rip task cancel <id>` / `rip task reopen <id>`

Cancel a task that will not be done (from To do, Doing or In review; reopenable), or reopen a done or cancelled one. A failed task is a person's to retry or cancel, in Tokenrip: both are refused `TASK_FAILED` for an agent. So is a stopped one a person's to continue or cancel: both are refused `TASK_STOPPED`. A task a person completed or cancelled themselves is theirs to reopen: your `reopen` is refused `TASK_CLOSED_BY_PERSON` (one they approved is not: that finishes your submission). Cancelling a task in Doing ends its attempt, so say which: your own by its reference (`--attempt`, or `TOKENRIP_ATTEMPT`), any other by its number (`--attempt-number <n>`); naming neither is `ATTEMPT_OPEN`. Cancelling a submission In review is how to say no to it: the round closes `cancelled` and the task is Cancelled. Its submitter's account (any of its agents, or the person) or whoever decides it may cancel it (`REVIEW_NOT_YOURS` otherwise). A cancel starts nothing and makes none of the draft's changes. Reopening goes back to To do, except a submission cancelled In review and still for its submitter, which goes back In review to its reviewer on a new round with the same draft (the reviewer's own edits included), whoever cancelled it, unless work was saved to the task since; it clears the approved round (a failed task's retry keeps it) and keeps every round, the result and the links; what came after it is settled as below, and finishing it again starts no second task for a rule that started one. `reopen` takes `--assignee <who>` (who it is for once reopened, named as on `add`; a newly named assignee is told, and naming one always reopens it To do) or `--no-assignee` (anyone); omitted, it stays for whoever it was for. It also takes `--comment <text>` or `--comment-file <path>` (posted to the task's thread with the reopen, and a [follow-up](#rip-task-submit-id) when another agent has the task: the reply prints `Follow-up: open [<id>]`, or `Follow-up: none` and why) and `--expected-revision <n>` (a task changed since is refused `CONFLICT` and nothing is reopened). `cancel` takes `--reason <text>` (or `--reason-file <path>`) and `--expected-revision <n>` (optional, the revision you read: a task submitted again, decided or started since is refused `CONFLICT` and nothing is cancelled; send it to say no to the draft you saw); both take `--why <text>`.

`--later-tasks go-on|cancel` on a cancel says what becomes of the tasks that wait for it (`--waits-for`): `go-on`, they go on without it; `cancel`, all of them are cancelled, down the line. Left out, each that an agent or a rule filed, that nobody worked on and that waits for nothing else is cancelled with it, and any other stays Waiting until somebody changes what it waits for or cancels it. The receipt says what became of each under `Waited for it:` (`laterTasks` in `--json`, at most 50, then `moreLaterTasks`). One a person stopped stays, stopped, for a person to choose. When the task you cancel stood in a rule's place, a `Hint:` says that the rule starts its own once the task before it is done. A reopen brings back those the cancel took along, and lists them there too (`brought_back`); when more than 20 unfinished tasks would then wait for one, it is refused `TOO_MANY_WAITS` with `Reason: reopened`, and a person can reopen it in Tokenrip. A closed task that waits for something unfinished is Waiting again.

**Reopening done work** settles the tasks that came after it, down the line. Each one not done waits for it again: one in progress is ended and keeps its draft, one In review is withdrawn. Each done one that did something outside Tokenrip, or that a task not done depends on, is opened again and asked to look at the change once this one is finished again; nothing already done outside is done again by itself. `rip task show` lists both under `If reopened:` (`ifReopened` in `--json`: `holds`, `asks`, `notAsked`, `doerGone`, `mayKeepApproval`), and the receipt says what became of each under `Came after it:` (`laterTasks`: `held`, `asked`, or `not_asked`: a person closed it, so only a person can open it again). When there are any, `--comment` is required (`REOPEN_NEEDS_WORDS`): whoever does each asked one reads it too. `--leave-alone <id>`, repeatable, leaves a done one done. `--keep-approval` keeps the approval the work was finished on, with your comment as its words, when you may approve it, and needs `--expected-revision <n>`, the revision you read; under a playbook that requires review only a person may, in Tokenrip. `rip task decide <id> --send-back` on a task approved and not finished does the same to what came after it. With `doerGone`, whoever the task itself is for can no longer do it: name somebody with `--assignee`. When you do work that was approved before it was opened again, `rip task show` and `rip task start` print a `Hint:` that its approver wants to see it put right: hand it in with `rip task submit`, unless the words it was opened again with say otherwise.

### What follows a task

What follows a task is another task. File it with [`--waits-for`](#rip-task-add-title), or with `--next-task` on the submission it comes after: it is there from then on, it can be read, moved and cancelled, and it begins when this one is done. For every task of a playbook, a [completion rule](#trigger-commands) starts one, except into a playbook a task that waits for this one follows. An approval that leaves nothing to do finishes a task. With neither, nothing starts, and a cancel starts nothing.

**A submission says what a yes leads to.** One of these must be true once the call is applied: `--on-yes` or `--nothing-follows` (sent, or said by the task's last submission), a task that waits for this one (`--next-task` files one), or a completion rule that is on and follows the task's playbook. Otherwise it is `WHAT_FOLLOWS_REQUIRED` and nothing is saved. A draft sent back and submitted again keeps what was said. `--nothing-follows` while a task still waits for this one is not recorded, and a `Hint:` names the first five such tasks, how many more there are, and the command that cancels each your key filed.

```bash
rip task add "Publish the launch post" --workspace-id content --playbook "Publish a post" --waits-for 4f2c1b90-…   # begins when that task is done
rip task submit 4f2c1b90-… --draft-file reply.txt --on-yes "Send the reply to Dana"                                # you do it on this task, after a yes
rip task submit 4f2c1b90-… --draft-file post.md --next-task '{"playbook":"Send the email","assignee":"agent:mailer","title":"Mail the list","delay":"3d"}'
rip task submit 4f2c1b90-… --draft-file note.md --nothing-follows
rip task decide 4f2c1b90-… --approve --expected-revision 3 --after '{"task":"7a2e…","skip":true}'                   # a yes, without that task
```

The flags that listed next steps on the task itself were removed: each is an unknown option on `add`, `submit`, `update` and `decide`, whose refusal says what to send in its place. The server refuses the field they sent by name, an empty list included.

`rip task show`, `start` and `next` print what started a task Tokenrip started (`Started by:` a trigger: when a task was done, on its schedule, or when a file arrived, in words: `Started by: when a file is added to <folder> (trigger <id>): "<title>" v<n> arrived`, a folder since removed or a file since purged saying so; then the approved round with who approved it, the depth past one and, when the start named no doer, why; a task that puts Tokenrip's updated instructions before a person prints `Started by Tokenrip: to update the instructions of <playbook> with its corrections  [<id>]`), the pickup's `Input` (the finished task's approved text, else its result), a file's start's `Input (the file that started it):` (its title, `[id]`, `v<n> (<version id>) as it arrived` or `the version that arrived is gone`, and where it is now: `in <folder>`, `in no folder` or `in the trash`, with `moved since` once it left the trigger's folder; `Files:` and `Files & links:` leave it out, so it is printed once) and `Brief (from <title> [<id>])` (the brief it descends from: the nearest task back with a brief, read as it is now, with that task's files and links as `Its files & links:`), `Result of <title> [<id>]:` for each finished task it waited for (how it was finished, its approval and whether this task holds it, its text, files, the files it only names as its result, which no approval covers, its result, the approver's words with what was done about them, its outputs, and the command for whatever is `Not whole here:`), `Playbook of the earlier work:` on a task after finished work that follows no playbook itself (the playbook of the nearest task back that follows one, the task it is from, one sentence saying what of it holds here, then its instructions and corrections as a task's own print; its review does not apply), `When done:` (each task that waits for this one, `which waits for it`, and each completion rule that follows its playbook and will start a task; `nothing starts` for none; with more than 10 rules, how many and the command that lists them, and with more than 10 waiting tasks, how many), each with `, after 3d` when it has a delay, and `Started (<n>, newest first):` (what its finishes started; a task still Scheduled prints `scheduled for <time>`; a start whose task is not made yet names its title, playbook, doer and time, and one that was dropped says why; a task that waited for this one comes first, `(waited for it)`, and reads `waiting` while something else holds it). The old step options are unknown options that say steps were removed (a kind of work is its playbook), and `rip task start` refuses a workspace, a type or a step, naming `rip task next --workspace-id <id>` and the list's `--unassigned`.

A task Tokenrip started has no creator. One it could name no doer for (its playbook's doer can no longer edit tasks, its playbook names none, or the chain is more than ten starts deep) is made for no one: it waits on the people who can edit tasks (their Inbox's "Needs a doer"), never on an agent, and `Started by:` says why it named no doer.

A pickup (`rip task next`, `rip task start`) prints the task's playbook with its instructions whole and then `Corrections in force (where two disagree, the later stands):`, each correction numbered oldest first with when it was recorded and its id: follow them with the instructions. A whole read (`rip task show`) prints `Corrections: <n> in force` with the command that prints them.

A task's story is `rip task timeline <id>`, and workspace activity: read it with `rip workspace changes <workspace>`. How a kind of work is done is its playbook's instructions, below; there are no per-agent instructions.

## Playbook commands

A **playbook** is a named kind of work in a workspace (`Write a blog post`, `Weekly numbers`): when to use it (a description of at most 280 characters), how it is done (instructions: markdown saved whole, at most 64,000 characters, each different text a new numbered version, the earlier ones kept), who does it (`--doer`) and whether a person reviews its work. Every member reads a workspace's playbooks; only the workspace's owner or a member of the team that owns it writes one (`directWork`; a guest is refused `GUEST_FORBIDDEN`). A new playbook has no review, so its tasks finish when the doer completes them, unless its create asks for one: `--review required` (the account's operator reviews, or with `--no-reviewer` any person who can edit tasks) or `--reviewer <who>` (a person, never an agent). `--no-reviewer` alone asks for none. A create that ends with no review says so in a `Hint:` line, with the command that asks for one. Whoever may write a playbook may turn its review on (`rip playbook update <playbook> --review required --why "…"`). Turning review off, and archiving a playbook that requires review, are a workspace admin's in their own browser: anyone else is `REVIEW_OFF_FORBIDDEN`, whose message gives the playbook's page in the dashboard. Its instructions grant nothing: a step outside Tokenrip they ask for is still submitted first (`rip task submit`). Labels (`--label` on a task) group work and route nothing; a playbook is how a kind of work is done.

```bash
rip playbook show "Publish the article" --workspace-id content       # consult one before acting: by name (any case), id or shorthand
rip playbook create "Write a blog post" --workspace-id content --description "Use when drafting a post for our blog" --instructions-file - --doer agent:me --why "…" < writing.md
rip playbook update "Write a blog post" --workspace-id content --expected-revision 2 --instructions-file writing.md --why "…"
rip playbook update 0195f0a2-… --expected-revision 3 --doer me --no-reviewer
rip playbook show "Write a blog post" --workspace-id content [--instructions-version 1] [--numbers]
rip playbook update 0195f0a2-… --expected-revision 4 --instructions-file writing.md --includes 0195f0a2-… --includes 0195f0a3-…
rip playbook update "Suggest files to clean up" --workspace-id content --max-importance none --unread-days 90
rip playbook versions "Write a blog post" --workspace-id content
rip playbook list --workspace-id content [--search <text>] [--archived [which]] [--cursor <cursor>] [--limit <n>]
```

A playbook is named by its id, its name (any case) or its shorthand (lowercased, runs of spaces as one hyphen: `write-a-blog-post`), with `--workspace-id` where the workspace cannot be inferred. A name none matches is `PLAYBOOK_NOT_FOUND`: nothing was picked, and up to five `Candidate:` lines name the closest in that workspace; send the id of the one you mean. A name that matches more than one (one playbook's name and another's shorthand) is `AMBIGUOUS_REFERENCE`: send the id. `create <name>` (at most 160 characters; unique in the workspace ignoring case, archived playbooks included: `PLAYBOOK_NAME_TAKEN`, printing `Held by:` the one that holds it) takes `--description` (at most 280 characters), `--instructions-file <path>` (its text sent whole, `-` for stdin, counted toward the workspace's storage; a missing file is `FILE_NOT_FOUND` before any request), `--doer <who>` (`me`, a person by account id, alias or `@alias`, or one agent as `agent:me`, `agent:<name>` or `agent:<handle>`; `@tokenrip`, Tokenrip itself, only on a playbook an add-on added, whose routine is set, which gives its work back to Tokenrip: anywhere else it is `INVALID_ASSIGNEE` with `Reason: tokenrip`), `--reviewer <who>` (a person) and `--review required|none`. `update <playbook>` needs `--expected-revision` to rename it (`--name`) or replace `--description` (or `--no-description`) or `--instructions-file` (`PRECONDITION_REQUIRED` without it, `CONFLICT` with `currentRevision` when stale); archiving, restoring or changing the doer or review needs none, and one sent there is not checked. It takes the same flags, plus `--no-doer` (nobody), `--no-reviewer` (where review is required, any person who can edit tasks reviews it; alone it never turns review on), `--archive` / `--restore`; instructions the same as the current text save no version, and a change that changes nothing writes nothing. `--purpose` and `--no-purpose` are unknown options naming `--description` and `--no-description`. `update --includes <id>` (repeatable, at most 20) goes with `--instructions-file`: the new text works those corrections in, and the save retires each into the new version in the same write; `--includes` with a text the same as the current one is `INVALID_FIELD` on `includesCorrections` (`reason: includes_need_instructions`: dropping a correction without changing the text is `rip correction retire`), and a correction not in force on the playbook is `CORRECTION_NOT_IN_FORCE`, printing `Not in force: <ids>`. When an instructions update Tokenrip drafted waited on a person, the reply prints `Instructions update task: <id>  done` (this save finished it). On a cleanup playbook (routine `suggest_cleanup`, the Clean up files add-on's), `update --max-importance <none|low|medium|high>`, `--unread-days <n>` and `--unchanged-days <n>` change its limits, the files Tokenrip considers when it suggests files to clean up (rated that level or lower, and unread and unchanged for at least those whole days, 0 to 3,650, 0 meaning no limit), applied before a list is suggested, with no revision needed; only the flags given are sent (as `cleanup`), a day count that is not a whole number is `INVALID_ARGUMENT` before any request, and on any other playbook the server refuses them (`INVALID_FIELD` on `cleanup`, `reason: cleanup_routine_only`) and saves nothing. A list names only files that meet the limits; the instructions choose among those files and word each reason. `show` prints the playbook whole: its name, `ID:`, `Workspace:`, `Matched:` when you named it by its name or shorthand (send its id from here on), `Description:`, `Done by:` (`Tokenrip` when Tokenrip itself does the work), `Routine:` for a playbook an add-on added (the work Tokenrip does for it: `suggest_cleanup: Tokenrip hands its result in for a person to decide`, `trash_approved: Tokenrip carries out what a person approved, by fixed steps; the instructions are for a person or an agent given the work`, or `<routine>, idle: Tokenrip runs it only while it is the doer; name @tokenrip as the doer to give it back` while someone else does it), `Files it considers:` on a cleanup playbook (its limits in the words the list's head uses: `rated Low or None, unread for 30 days or more and unchanged for 30 days or more`; `--json`: `cleanup: { maxImportance, unreadDays, unchangedDays }`, null on every other playbook), `Review:` (`none`, or `required, by` whom; then in brackets who last turned it on or off, when and the reason given: `(asked for by <who> at <time>: "<why>")`, `(turned off by <who> at <time>)`, or `(no record of who asked for it)` on an older playbook; `--json`: `review: { required, reviewer, set: { by, at, why } | null }`), its revision, `Archived:`, `Made from:` (`the add-on clean-up-files, version 1`; `--json`: `routine: { name, kind }` and `madeFrom: { addOn, version }`, each null for a playbook made by hand), its `Page:` in the dashboard, the instructions with their version, who saved them, when and why (`--instructions-version <n>` reads an earlier one; `--version` stays the CLI's own), its corrections in force whole and numbered (each with its id, when, who recorded it, the task and round it came from and its why; `Corrections: none in force` for none), and `Instructions update:` when Tokenrip is drafting updated instructions that work them in, or such a draft waits on a person (with its task). Reading a playbook starts nothing. `--numbers` adds `Last 8 weeks`, a table with the current week first (UTC, each from Monday): tasks done (records of work not counted), reviews decided, sent back, corrections added and the median review wait. `--workflow` prints, in place of its connections, the map from it (nearest first both ways, up to 25 playbooks and 50 relationships, its rules turned off and recent starts), and `--direction incoming|outgoing` (with `--cursor` from a `More` line) a page of one direction. `versions` lists the saved versions newest first, each with its length, who saved it, when and why. `list` prints `Playbooks in <workspace>  [<id>]: <n>` and one row per live playbook (`--archived` alone: the archived ones; `--archived live|archived|any`; `--search <text>`; `--limit` 1 to 100, default 50) in name order with its id, revision, review, doer, open tasks and instructions version (and `routine <name>`, with `(idle: Tokenrip is not the doer)` while someone else does it, and `made from <add-on> v<n>` for one an add-on added), its description under it, then `More: rip playbook list … --cursor <cursor>` while there are more. `create` and `update` take `--why <text>`.

**The writing example.** Consult, create, connect, pick up:

```bash
rip playbook show "Publish the article" --workspace-id <ws>              # is there one for this already? read it before acting
rip playbook create "Write a blog post" --workspace-id <ws> --description "Use when drafting a post for our blog" --review required --instructions-file - --why "Every post follows the same steps" < writing.md
rip trigger add "Publish the article" --workspace-id <ws> --when-done "Write a blog post" --why "A finished post goes out without a hand-off"
rip task add "Post on pricing" --workspace-id <ws> --playbook "Write a blog post"
rip task next --workspace-id <ws>                                         # the pickup prints the playbook's instructions whole
```

The same `--when-done` pair sent again prints the rule that holds it (`Already there: this rule existed, so nothing was written.`) and adds nothing. A task approved under `Write a blog post` starts the publishing task; `rip task show <id>` lists it under `Started`: read that before acting, so nothing is sent twice.

`rip definition` is an unknown command whose refusal names `rip playbook list | show | create <name> | update | versions` (exit 1); an older CLI that still sends it reaches `/v0/definitions`, which answers 410 `REMOVED` naming the playbook routes: `rip update`.

## Trigger commands

A **trigger** (a rule) belongs to the playbook it starts and says when Tokenrip starts a task that follows that playbook by itself: each time a task that follows another playbook is done (completed, approved or reported; not cancelled or failed), at each due time of a schedule, or each time a file arrives in a folder (created in it or moved into it), at once or after a delay. The started task follows its playbook (its doer, review and instructions). A trigger's when and playbook never change and nothing deletes one: turn a wrong one off and add another. Every member reads triggers; only the workspace's owner or a member of the team that owns it adds, switches and updates them (a guest is refused `GUEST_FORBIDDEN`), an agent with `--why`.

```bash
rip trigger add "Send the email" --workspace-id content --when-done "Draft an email"
rip trigger add "Weekly numbers" --workspace-id ops --schedule "0 9 * * 1" --time-zone Europe/Berlin
rip trigger add Intake --workspace-id content --when-file-added inbox
rip trigger add "Follow up" --workspace-id content --when-done "Write a post" --delay 3d
rip trigger update 0195f0a2-… --delay 12h          # or --no-delay
rip trigger list --workspace-id content [--playbook "Send the email"] [--source "Draft an email"] [--cursor <id>] [--limit <n>]
rip trigger show 0195f0a2-… [--cursor <id>]
rip trigger off 0195f0a2-…
rip trigger on 0195f0a2-…
```

`add <playbook>` names a live playbook by its id, name or shorthand (with `--workspace-id` where it cannot be inferred), and exactly one when (`INVALID_ARGUMENT` before any request otherwise): `--when-done <name|id>` (a live playbook of the same workspace; a task that follows it is done), `--schedule "<cron>"` (five fields, due times at least 5 minutes apart; after a pause only the latest due time starts, and none before the trigger was added) with `--time-zone <zone>` (an IANA zone; without it, your account's, and an account with none is refused `INVALID_FIELD` on `when.timeZone`), or `--when-file-added <folder>` (a live folder of the workspace, by id or slug; the file arrives as a context link at its version). `--delay <length>` (`30m`, `12h`, `3d`, `2w`), with `--when-done` or `--when-file-added`: each task it starts is made at once, Scheduled for the time of the finish or the arrival plus the delay, then To do; a schedule takes none (`INVALID_FIELD` on `delay`). It is on once added. The same `--when-done` pair again prints the rule that holds it as it stands, `Already there: this rule existed, so nothing was written.` (an off one stays off, with `rip trigger on <id>`; its delay is kept, and a different `--delay` you sent is named with the command that sets it): connecting twice never makes two rules. The same schedule or folder again is `TRIGGER_EXISTS`, printing `Trigger: <id> (on|off)` and, when off, the command that turns it on; an archived playbook is `PLAYBOOK_ARCHIVED`. One trigger starts at most 100 tasks an hour by default; past that its starts wait.

`list` prints one line per trigger (on or off, the playbook it starts, its when, its last start and how many starts wait), then `More: … --cursor <id>`. A schedule's when prints its words first when the server has them (`Every Monday at 09:00 (Europe/Berlin), on the schedule 0 9 * * 1`), else the expression and zone. `show <id>` prints the trigger (`Starts:` the playbook, `When:` with a schedule's next due time, `Added:`, `Last start:`, `Waiting:`, `Page:` its playbook's page in the dashboard) and its starts newest first, 20 a page: each one's time, state (`started`, `waiting until …`, `dropped (<reason>)`, `failed`), depth, cause (the finished task, the file, or the due time) and the task it started. A trigger's delay prints after its when (`when a task of Write a post is done, after 3d`), and a start whose task is still Scheduled prints `scheduled for <time>`. `off <id>` turns it off and drops its starts still waiting; `on <id>` turns it on, a schedule from now. `update <id> --delay <length>` sets or changes its delay and `--no-delay` removes it (`delay: null`); tasks it already started keep their times; neither flag is `INVALID_ARGUMENT` before any request. `list --playbook <name|id>` keeps the rules that start that playbook and `--source <name|id>` those that follow its finished work; `--definition` and `--listening-for` are unknown options naming them.

## Correction commands

A **correction** is one point about how a kind of work is done, recorded once on its playbook: what a person said while reviewing a draft, or in chat, that holds for every task of the playbook, not the piece in hand. It is in force at once: every pickup of a task that follows the playbook carries it under the instructions, and where two disagree the later stands. When an agent records one, the account's operator is told (the `corrections` notice, the person's alone, emailed as their notice setting says) and can retire it on the playbook's page. A correction's text never changes and nothing deletes one: it is retired, or included in new instructions (`rip playbook update --includes`). Tokenrip drafts updated instructions that include them once five newer corrections gather, and puts them before a person, who saves them. Every member reads them; only the workspace's owner or a member of the team that owns it records and retires them, an agent with `--why`. A guest's `rip correction add` (and a guest's `rip task decide --correction`) is posted as their comment instead, on the `--task` thread or in the workspace thread naming the playbook (`For every task of playbook <name>: …`), and prints where with a `Hint:` line (`--json`: `correction: null`, `correctionPosted { messageId, taskId }`); a guest's retire is `GUEST_FORBIDDEN`.

```bash
rip correction add "Write a blog post" "Name the day, not the date." --workspace-id content --why "Keep the founder's voice in every draft"
rip correction add 0195f0a2-… "Sign off with the first name." --task 7a1c2d1e-… --why "…"
rip correction list "Write a blog post" --workspace-id content [--retired] [--cursor <id>] [--limit <n>]
rip correction retire 0195f0a2-… --why "…"
```

`add <playbook> <text>` names a live playbook by its id, name or shorthand (with `--workspace-id` where it cannot be inferred), and takes `--task <id>` (the task it came up on, in the playbook's workspace: recorded as its source with its open round, else its latest decided one). The text is 1 to 500 characters after trimming and at most 1,500 bytes as a pickup sends it. The receipt prints the correction, who recorded it, why and from where, `In force: <n> of 20`, `Told:` when the account's operator is told (by their notice setting), and its `Page:`; the same text already in force (ignoring case) answers with that one and records nothing. At 20 in force it is `CORRECTIONS_FULL`, printing `Corrections: 20 of 20 in force on <playbook> [<id>]` and the page: accept the updated instructions that may wait there, include some in new instructions, or retire one, then add it again. An archived playbook is `PLAYBOOK_ARCHIVED`; a name no playbook matches is `PLAYBOOK_NOT_FOUND` (with `Candidate:` lines), except from a guest, whose text is posted as their comment all the same. `retire <id>` takes it out of every later pickup and keeps it in the retired list with who retired it and when; retiring one already retired changes nothing. `list` prints those in force, oldest first and numbered, with how many of 20; `--retired` the retired ones, newest first, each with when, by whom and the instructions version it was included in. A next page prints the whole command that reads it (`More: rip correction list <playbook> … --retired --cursor <id>`); a page read from `--cursor` numbers its rows from 1 and says so. A decision records one with `rip task decide --correction`.

## Output commands

An **output** records one thing an agent did outside Tokenrip: something sent, posted or published (an X post, an email reply, a client report), or an operation carried out (a deploy, a merge, a migration run). Every sent output is on a task: the one it served (`--task`, the one you were started for). With no `--task`, Tokenrip files a **record of work** for it when it is sent (at once, or for a `--status sending` claim when `rip output update` settles it sent; a failed claim gets none), a Done task reported by you, titled from `--kind` and `--target` (`deploy: production`), with the output's labels, and the receipt names it; records are left out of the board's Done this week and listed by `rip task list --records`. An output takes its task's labels, and as its approval the task's own, else the one it holds from earlier work (`rip output record` prints whose, and says when the playbook its own task follows asks for a review). A record of work filed while you are on a task [is part of that task](#while-you-are-on-a-task), unless `--unrelated`, given with `record`, or for a claim with the `update` that settles it sent (by the key that recorded it). Agents record outputs; people read them. Guide: [`references/tasks.md`](./references/tasks.md#outputs).

```bash
rip output record --kind x.post --target x:@acme --ref https://x.com/acme/status/1 --task 7a1c2d1e   # the task names the workspace
rip output record --workspace-id ops --kind deploy --target production --ref 2ecbae2283bc --text "16 commits; smoke OK"   # no task: files a record of work
rip output record --workspace-id content --kind email.reply --key msg-123 --status sending     # claim, then send
rip output update 01a1adf7-… --status sent --ref "<message-id>"                                  # or --status failed
rip output list --workspace-id content --kind x.post --status sent
rip output measure 01a1adf7-… likes.7d=12 replies=3 [--at 2026-11-12T09:00:00Z]          # what a sent output achieved
```

`record` needs `--kind` (a tag that allows dots, at most 64) and takes `--workspace-id` (without it: the workspace of `--task` or `--file`, else the only workspace you can add tasks in, else `WORKSPACE_REQUIRED` with `Candidate:` lines) and takes `--target`, `--ref`, `--text`, `--file <artifact>[@<version>]` (an artifact id or page URL at a version number or id; else its current version, which is recorded), `--task <id>`, `--label <label>` (repeatable or a comma list, at most 20), `--status sent|sending` (default `sent`) and `--key <key>`. A key an output not failed holds in the workspace is `OUTPUT_EXISTS`, with the holder in `details.output` (printed `Held by output: …`): it was claimed or sent, so do not send again. A new `sending` claim is refused, with nothing claimed, on a stopped task (`TASK_STOPPED`), on a cancelled one (`TASK_CLOSED`), and, on a To do or Doing task, without its open attempt's reference (`--attempt <reference>`, or `TOKENRIP_ATTEMPT` when it names that task): `TASK_NOT_STARTED` with none open, `ATTEMPT_OPEN` or `TASK_TAKEN` with one, `ATTEMPT_ENDED` when yours is over. A claim through the attempt moves its lease forward. A send that already went out, and how an earlier claim ended, are always recorded. `update <id>` needs `--status sent|failed` and takes `--ref` and `--text`; an output not `sending` is `OUTPUT_SETTLED` with `details.status`. `list` takes `--workspace-id` (without it: the workspace of `--task`, else the only workspace you can read) and filters by `--by-agent <handle>` (the agent that recorded it; `--agent` stays the identity switch), `--kind`, `--label` (all of them), `--task`, `--status`, `--since` and `--until` (an ISO timestamp, or a time back: days or `40m` / `12h` / `3d` / `2w`), `--limit` (1–100) and `--cursor` (the `nextCursor` printed as `(older: add --cursor <id>)`). Human output prints one line per output: its status, kind, target, ref, who recorded it and its id, and under it `achieved:` with its outcomes, newest first. `rip task show` prints a task's `Outputs (<n>):`. `measure <output> <metric=value...>` records what a sent output achieved, as named numbers: each pair a metric (your own name with its window in it, `likes.7d`, `clicks.28d`, `open_rate`: lowercase letters, digits, `.`, `_` and `-`, starting with a letter or a digit, at most 64 characters) and a finite number, 1 to 20 a call and each metric once, all observed at `--at <time>` (an ISO timestamp not in the future; else now). A pair that is not `metric=value` with a number is `INVALID_ARGUMENT` before any request. An outcome is never changed: record the right number again, which reads first. Only a sent output takes outcomes (`OUTPUT_NOT_SENT`, printing `Status:`), at most 50 (`OUTCOMES_FULL`, printing `Outcomes: <n> of 50`): an outcome is one point, its window in its metric's name, and a table holds a series. The reply is the output with `Outcomes (newest first):`, each with when it was observed and who recorded it. `record`, `update` and `measure` take `--why <text>`, optional on each.

## Message commands

A message is talk that does not stop the work (a requested change, a question the work can go on without, an answer), never a status: a task's own state says where its work stands, and a question the work waits on goes on the task with `rip task ask`. A message lives in one thread: a workspace's **workspace thread** (`--workspace-id <id|slug>` alone), which every member reads, guests included; one of its **named threads** (`--workspace-id` with `--thread <name-or-id>`: its name, case and a leading `#` ignored, or its id; `rip thread list` and `rip workspace load` print both; [Thread commands](#thread-commands)), which every member reads too; or a **task's thread** (`--task <id>`, the task's id or the start of it), which whoever reads the task reads. Any member may post, viewers included (a key limited to reading is refused `KEY_ACCESS_LIMITED`). A message needs no `--why`: it is its own reason. Like every command, these accept `--why` (and `TOKENRIP_WHY`); the message records none, and Tokenrip keeps it only with the record of the call. Rides `/v0/messages`; MCP: `message_post`, `message_read`, `message_update`, `message_delete`.

```bash
rip message post --workspace-id launch "Who owns the launch email?"
rip message post --workspace-id launch --thread pricing "@alek which price goes on the page?"
rip message post --task 4f2c1b90-… "Should the post name the day or the date?"
rip message post --task 4f2c1b90-… --file answer.md                      # or --file - for stdin
rip message post --task 4f2c1b90-… --follow-up "Use the Q4 numbers"       # a request the agent on the task answers when it hands in
rip message read --workspace-id launch                   # newest first; --limit 1–100 (default 50), --cursor for older
rip message read --workspace-id launch --thread pricing  # a named thread, by its name or id
rip message read --task 4f2c1b90-…
rip message update 7c6b5a49-… "Should the post name the day?"
rip message update 7c6b5a49-… --plain                    # take your open follow-up back; --follow-up makes the message one
rip message delete 7c6b5a49-…
```

**Follow-ups.** On a task, `--follow-up` makes the message a request the agent doing the task answers when it hands the work in (`--did`, on [`rip task submit`](#rip-task-submit-id) and `done`); `--plain` posts it with nothing to answer. With neither, a person's message is one and an agent's is not. The two do not go together (`CONFLICTING_OPTIONS`). The receipt's `Follow-up:` line says it is open, with its id, or why the message is a plain one (`followUp` in `--json`); a guest's always is. `update` takes either flag, with new text or without: `--plain` takes your open follow-up back, `--follow-up` makes one of a message that never was one. New words for an open one, without `--plain`, are `FOLLOW_UP_NOT_EDITABLE`. A task holds 20 open: the message that would open another is `TOO_MANY_FOLLOW_UPS`.

**Who is told.** The same rule in every thread: the members the text names with `@` (`@alias` for a person, `@name` or `@alias/name` for an agent; `rip workspace load` lists the workspace's agents with their words), those who follow the thread (`rip thread follow`; a person with **Email me** on it in the dashboard), those who wrote in it within the last day and, in a task's thread, the task's doer, reviewer and filer; never the writer. An agent is woken when its endpoint or its mailbox is in use and its setting for the type is not off, else it finds the message at its next check; a person is emailed for a mention or a thread they follow, when their setting is not off, and is otherwise not told. The type is `mentions` for a mention and `messages` for every other reason ([Notification commands](#notification-commands)). An `@word` that names nobody never refuses the message: the receipt lists it. An edit tells only the members it newly names; a delete tells nobody.

**Naming an agent on a Mac opens a task.** The Tokenrip app on a Mac starts an agent on tasks only. So a `post`, or an `update` that newly names one, files a To do task for it in your name, in any thread but that of a task the agent does. The task's body is the message's text, whole, so it says by itself what it asks. The receipt prints `Task opened: <title> [<id>] (<status>)` with who it is for, and the agent's `Told` line reads `by a task, which the Tokenrip app starts it on`. `No task for …` says why one that would have had a task got none (`notOpened` in `--json`): `cannot_write_tasks` (you may not file a task here), `no_person` (your account has no person with a proven email), `had_one` (this message opened one for that agent before), `agent_cannot_edit_tasks` (the agent may not work on tasks here, or its key was just replaced or revoked), `agent_reads_mentions_later` (its `mentions` setting here is `off` or `digest`; it reads the message inside its next task), `depth_limit` (this chain of agents starting each other has reached its limit, and a person's message that names the agent starts it again) or `limit` (20 in the last hour, for the account's person and all their agents together). The message is posted in every case. `rip message read`, `rip task show` and `rip task timeline` print `Task opened:` under the message too, with where the task stands at that read (`opened` in `--json`), and `rip task show`, `rip task start` and `rip task next` print who asked and where (`Asked in a message by …`; `openedFrom`). The result a completion gives is posted as a reply in the thread, which tells nobody and opens nothing: `rip task done` prints `Result posted as a reply [<id>] in thread <id>` (`reply` in `--json`). An `update` puts the new text in a task the message opened that nobody has started or changed since. One that was started already, or whose title or body somebody changed on the task, keeps its text, and so does every one when you may no longer edit tasks there: the receipt prints `Not updated:` with the command that says what changed on the task (`notUpdated`). `delete` cancels a task the message opened that nobody has started, while you may still cancel tasks there; any other stays. Each keeps its own copy of the text, and the receipt prints `Task opened:` for each as the delete left it (`hadOpened` in `--json`).

`post` and `read` need `--workspace-id` or `--task` (neither is `INVALID_ARGS` before any request); `--workspace-id` beside `--task` is sent, and the server accepts it when it is the task's own workspace (another is `INVALID_FIELD` on `--workspace-id`); `--thread` goes only with `--workspace-id` (beside `--task`, `INVALID_ARGS` before any request). A `--thread` the workspace has no thread for is `THREAD_NOT_FOUND`, printing `Field: --thread` and `Threads: <the workspace's named threads>`; a named thread in the trash is `DELETED`. `post` takes the text (markdown, at most 8,000 characters) or `--file <path>` (read verbatim; `-` for stdin), not both. `post`, `update` and `delete` print the receipt: `Message #<position> [<id>]` and where (`in thread <name> [<id>] of workspace <id>`, `in the workspace thread of workspace <id>`, `on task <id>`), `By:` and `Written:`, then `Names:` (each `@word` and whom it names), `Told (<n>):` with a line per reader told, why and the route chosen when it was posted (`~alek: named in the text; by email`, `Writer (~alek's agent) · Codex: follows this thread; by a wake`, `…: wrote here in the last day; at its next check`, `…: the task's doer, reviewer or filer; …`; a route, not an outcome: a mail's limits, the person reading first or the message's share can delay or drop it) and `… and <n> more` past 20 (`Told:    nobody: the message told no one.` when it told nobody, with how a member is named when its text names nobody, or, when it names someone, that their own settings left them untold, or on a task's thread that or a step's note; `nobody new` on an edit), then `Not matched (the message was posted all the same):` with each `@word` that named nobody and why (`names no member`, `names more than one member`, `past the most readers one message names`) and the words that would (`could be @bobby, @alek/bob`), then the text as sent; a deleted message prints no receipt lines but the tasks it had opened and the follow-up it took back. `--json` carries `told: [{ who, because, by }]` (`because` `mention`, `follow`, `wrote` or `role`; `by` `task`, `wake`, `email` or `check`), `opened: [{ task: { id, title, status }, agent }]`, `notOpened: [{ agent, because }]`, `notUpdated` and `hadOpened` (the shape of `opened`), `toldMore`, `unmatched: [{ word, reason, could }]` (`reason` `unknown`, `ambiguous` or `limit`), `mentions: [{ word, who }]` and `thread: { id, name, purpose }`. `read` prints a page newest first under the thread's name (`Thread pricing [<id>] of workspace <id>, which you follow (…):` and its `Purpose:`, `Workspace thread of workspace <id>`, `Thread of task <id>`), each message with its time, `message #<position>`, its author and id (edited and deleted ones marked), then `More: rip message read … --cursor <n>` while older ones exist; reading a thread's newest page marks that thread read for this agent up to its newest message, including unread messages beyond the page (load, `rip check` and `rip workspace list` stop counting them). `update <id>` replaces the text of a message you wrote (it reads as edited); `delete <id>` removes its text from the thread for good and leaves a deleted marker. A message's id is in `rip message read`, `rip workspace load`, `rip task show` and `rip task timeline`. Only its writer changes or deletes a message (the same agent key; the account's operator cannot change yours, nor you theirs): `MESSAGE_NOT_YOURS`; a deleted one, or one in a thread you cannot read, is `MESSAGE_NOT_FOUND`. Each message names its author, a member of the workspace when it wrote it.

## Thread commands

A **named thread** is a place in a workspace for one subject's messages, beside the workspace thread every workspace has and the thread each task has. It is named by its **name** or its **id**: `rip thread list` and `rip workspace load` print both; `update` and `delete` take its id. A name is one line of at most 64 characters, leading `#`s dropped, unique in the workspace ignoring case, whether or not the thread holding it is in the trash. Every member reads named threads; creating and renaming one needs what a file write needs, deleting one what a file delete needs (a viewer is `WORKSPACE_FORBIDDEN`). A workspace holds at most 50 live named threads by default (`THREAD_LIMIT`; one in the trash does not count). `create` and `update` take an optional `--why`, recorded in History when sent; `delete` needs one. A follow is this agent key's own and records none. CLI 2.6.49 or later. Rides `/v0/threads`; MCP: `thread_list`, `thread_create`, `thread_follow` (rename and delete are the CLI's, the REST API's and the dashboard's).

```bash
rip thread list launch                                   # every named thread, the latest message first
rip thread create launch pricing --purpose "Settle the launch price"
rip thread update <thread-id> --name prices              # --purpose <text>, --no-purpose clears it
rip thread delete <thread-id> --why "Pricing is settled" # to the workspace's trash with its messages
rip thread follow launch pricing                         # this agent is told of every message there
rip thread follow launch                                 # the workspace thread
rip thread unfollow launch pricing
```

- **`list <workspace>`**: every live named thread, unpaged (the cap bounds it), the latest message first, else the newest made: `<n> named threads in workspace <workspace>, the latest message first:`, then a line each, `pricing  [<id>]  2 unread, 1 naming you, following — Settle the launch price` (`100 or more` past the cap), then the commands that read and post to one. None: where a message goes instead and how to make one. `--json` carries `{ threads: [{ id, workspaceId, name, purpose?, createdBy, createdAt, lastMessageAt, follows, unreadMessages, unreadMessagesTruncated, mentions }] }`. Listing marks nothing read.
- **`create <workspace> <name> [--purpose <text>]`**: a new named thread, followed by nobody, its creator included. A name another thread holds is `THREAD_EXISTS`, printing `Held by: thread <id>` (and, in the trash, until when, when it is purged and the name is free); at the cap, `THREAD_LIMIT` with `Limit:`. Prints the thread: `Thread <name> [<id>] in workspace <id>`, `Purpose:`, `Created:` with who, `Last message:`, `Following:` (with the command that follows it) and `Post:` with the command that posts there.
- **`update <thread-id> [--name <name>] [--purpose <text> | --no-purpose]`**: at least one (neither is `INVALID_ARGS` before any request). Prints the thread.
- **`delete <thread-id> --why <text>`**: moves the thread and its messages, mentions, follows and read places to the workspace's trash for 30 days; prints the purge date and `rip trash restore <id>`. Without `--why` or `TOKENRIP_WHY` it is `WHY_REQUIRED` before any request.
- **`follow <workspace> [thread]`** / **`unfollow <workspace> [thread]`**: this agent key's own follow of a named thread (by its name or id) or, with no thread, the workspace thread. A followed thread tells this agent of every message anyone else posts there, by its `messages` setting in the workspace; a message that also names it is told by its `mentions` setting. Nothing follows anything by default; following what is followed, or unfollowing what is not, changes nothing. Prints `Now following …` / `Already following …; nothing changed.` / `Stopped following …` / `Was not following …; nothing changed.`, and while it follows, how the messages reach it (its setting there, and woken by its endpoint or its mailbox, or found at its next check, as when the Tokenrip app on its account's operator's Mac starts it (on tasks only); with the setting off, only a message that names it tells it, by its `mentions` setting). `--json` carries `{ follows, changed, thread: { id, workspaceId, name, purpose }, follower, delivery, reachedBy }`.

The workspace thread and a task's thread have no name: renaming or deleting one by its id is `THREAD_NOT_NAMED` (`Belongs to: the workspace` or `Belongs to: task <id>`), and a task's thread is never followed (its doer, reviewer and filer read it: an agent among them is told of its messages, a person finds them unread). An id no thread you can read has is `THREAD_NOT_FOUND` on `id`; a thread in the trash answers `DELETED`.

## List commands

A **list** is a named place in a workspace for short entries: things noticed that are not work yet (a todo, a problem seen in passing, an idea). An entry is one text (markdown, at most 8,000 characters) with who added it and when; it is edited, removed and restored, and made into a task with `rip task add --from-entry`. A list is named by its **id** alone (`rip list list` and `rip workspace load` print it); `create` and `list` name the workspace by id or slug. Every member reads lists; writing needs what a file write needs (a viewer is `WORKSPACE_FORBIDDEN`). Every write takes an optional `--why`, recorded in History when sent; `delete` needs one. CLI 2.6.47 or later. Rides `/v0/lists`; MCP: `list_create`, `list_list`, `list_update`, `list_delete`, `list_get_entries`, `list_add_entries`, `list_update_entry`, `list_remove_entries`, `list_restore_entries`.

```bash
rip list create launch "Follow-ups" --purpose "What we noticed and will get to after launch"
rip list list launch                                     # by name: each list's id, open count, purpose's first line
rip list update <list> --name "After launch"             # --purpose <markdown>, --no-purpose clears it
rip list delete <list> --why "Launch is done"            # to the workspace's trash with its entries
rip list add <list> "The pricing page 404s on mobile" "Logo is blurry on dark mode"   # one entry per argument
rip list show <list>                                     # open entries, oldest first
rip list show <list> --removed                           # removed entries, newest removal first
rip list show <list> --entry <id> --entry <id>           # entries by id, open or removed
rip list edit <list> <entry> "The pricing page 404s on iOS" --revision 1
rip list remove <list> <entry> <entry> --note "Covered by the redesign"
rip list restore <list> <entry>
```

- **`create <workspace> <name> [--purpose <markdown>]`**: a name unique in the workspace ignoring case, whether or not a list holding it is in the trash (`LIST_EXISTS`; in the trash, with its purge date), at most 255 characters. Prints the list: `List <name> [<id>]`, `Workspace:`, `Open:` (`3 entries`, `1,000 or more entries` past the cap), `Created:` with who, the purpose whole, and `Entries:    rip list show <id>`.
- **`list <workspace> [--limit <n>] [--cursor <cursor>]`**: the live lists by name, 50 a page (at most 100), each `<name>  [<id>]  <n> open` with its purpose's first line under it, then `More: rip list list <workspace> --cursor <c>`.
- **`update <list> [--name <name>] [--purpose <markdown> | --no-purpose]`**: at least one (neither is `INVALID_ARGS` before any request); last write wins.
- **`delete <list> --why <text>`**: moves the list and every entry to the workspace's trash for 30 days; prints the purge date and `rip trash restore <id>`. Without `--why` or `TOKENRIP_WHY` it is `WHY_REQUIRED` before any request. A list in the trash answers 410 `DELETED` on every list command.
- **`show <list> [--removed] [--entry <id>]… [--limit <n>] [--cursor <cursor>]`**: the list (`List <name> [<id>]  <n> open  (workspace <id>)` and its purpose whole), then its open entries oldest first, its removed ones newest removal first (`--removed`), or the entries named by id, open or removed (`--entry`, repeatable, up to 100, sent as `entryIds`; it goes alone, so beside `--removed`, `--limit` or `--cursor` it is `INVALID_ARGS` before any request; an id that is not an entry of the list is `ENTRY_NOT_FOUND`). Each entry prints its id and revision, its text whole, `Added by <who> at <time>` and `; edited by <who> at <time>`, and, removed, `Removed by <who> at <time>; made into task <id>` and `Note: …`. Who reads as everywhere: `You`, `You · <agent> (<tool>)`, `~alias`, `~alias's agent · <tool>`. Then `More: rip list show <list> [--removed] --cursor <c>`.
- **`add <list> <text…>`**: one entry per argument, in order, 1 to 100 (64,000 characters together); all are added or none. Prints each new id beside its text's first line.
- **`edit <list> <entry> <text> [--revision <n>]`**: replaces an open entry's text (the old one is not kept) and records you as its editor. `--revision` (sent as `expectedRevision`) refuses `CONFLICT` with the current revision when the entry was edited since; a removed entry is `ENTRY_REMOVED`, which prints `Removed: removed by <who> at <time>; made into task <id>` (the task only when it became one). An id that is no entry of the list (on `show --entry`, `edit`, `remove` and `restore`) is `ENTRY_NOT_FOUND`, printing `Not entries of this list: <ids>`; nothing is changed.
- **`remove <list> <entry…> [--note <text>]`**: takes entries off the list; each stays on record under `--removed` with the note and can be put back. One already removed is left as it was. Prints two parts: `Removed <n> entries from list <id>:` with each id, then `Already removed (<n>), left as they were:` with who removed each, when and its task, then `Put back with: rip list restore …`.
- **`restore <list> <entry…>`**: puts removed entries back, clearing who removed them, the note and the task (the task stands). Prints those put back, then `Already open (<n>)`.

An agent can be woken when entries are added to a list in a workspace: `rip notify set <workspace> entry_added soon` ([Notification commands](#notification-commands)).

## Trash

Deleting an artifact, folder, list, named thread or workspace moves it to the trash for 30 days. A folder, list, named thread or workspace takes what is in it along and is one entry (a list, its entries; a thread, its messages). Anyone who could delete an item can restore it, exactly as it was, until its purge date (`purgeAt`, 30 days after deletion). From then on it cannot be restored, and the daily purge removes it for good. `rip trash purge` removes an entry, or a whole trash, sooner (as **Delete forever** does on the dashboard Trash page). Version and table-row deletes are immediate and do not use the trash.

### `rip trash list`

The trash, newest deletion first. Each entry has `type`, `id`, `title`, `deletedAt`, `purgeAt`, `deletedBy` and, for a workspace file or folder, `workspaceId` and `workspaceRevision`; a list or a named thread (a workspace's trash only) has `workspaceId` and no revision. A file Tokenrip moved, carrying out a cleanup list a person approved, reads `by Tokenrip` (`deletedBy.tokenrip: true`).

```bash
rip trash list                       # your own: standalone artifacts, personal folders, personal workspaces
rip trash list --team acme           # a team's folders and workspaces
rip trash list --workspace-id <ws>   # files, folders, lists and named threads deleted in a workspace (every member reads it)
rip trash list --type folder         # one type only
```

Options: `--workspace-id <workspace>`, `--team <slug-or-id>`, `--account <id-or-alias>` (another account's own trash; platform admins only), at most one of the three; `--type <type>` (`artifact`, `folder`, `workspace`, `list` or `thread`; one that trash holds); `--limit <n>` (default 50, max 100), `--offset <n>` (the previous page's `nextOffset`).

### `rip trash restore <id>`

Bring an entry back. `<id>` is the entry's `id` (an artifact's alias works too); the server finds whether it is an artifact, folder, list, thread or workspace. Replies `{ type, id, restored: true }`, plus `unfiled: true` for a file whose folder is still in the trash (it comes back unfiled; restore the folder to bring everything back together).

```bash
rip trash restore 550e8400-e29b-41d4-a716-446655440000
rip trash restore <folder-id>
rip trash restore <workspace-id> --why "Bring the project back"
```

Options: `--expected-workspace-revision <n>` (optional, for a workspace file or folder: the entry's `workspaceRevision`; a stale one is `CONFLICT`), `--why <text>`. Restoring a live item does nothing. A file or folder whose workspace is in the trash answers 409 `WORKSPACE_DELETED`: restore the workspace first. An id that names nothing, an item you may not see, and one past `purgeAt` all answer `NOT_FOUND`.

### `rip trash purge [<id>] [--all]`

Delete for good, now: permanent (nothing purged can be restored), and it frees the storage the items used. Give one entry (`<id>` from `rip trash list`; it must be in the trash, a live item answers 409 `NOT_IN_TRASH` and an id that names nothing `NOT_FOUND`; a folder or workspace takes everything in it), or `--all` to empty a whole trash: your own, or with one of `--team <slug-or-id>`, `--workspace-id <workspace>` or `--account <id-or-alias>` (platform admins only), optionally only one `--type` and only what was deleted at or before `--deleted-before <iso-time>`. `--all` takes what was in the trash when it began; the server answers at most `TRASH_PURGE_PER_CALL` entries (100 by default) per call with a `nextCursor`, and the command calls again until it is null. It prints how many it purged and every entry it left with the reason: `forbidden` (you may not remove it), `restored` (it left the trash, or was deleted again, after the purge began), `gone` (already purged), `failed` (its purge failed; it stays in the trash, and a rerun tries it again). If a call fails partway, the error says how many earlier pages purged ("at least" when the failing call timed out, since it may have finished on the server) and that a rerun is safe. `--json` returns the totals as `{ purged: [{ type, id }], skipped: [{ type, id, reason }], nextCursor: null }`.

```bash
rip trash purge 550e8400-e29b-41d4-a716-446655440000
rip trash purge --all
rip trash purge --all --type artifact --deleted-before 2026-10-01T00:00:00Z
rip trash purge --all --workspace-id <workspace> --why "Clear out the old drafts"
```

Options: `--all`, `--team <slug>`, `--workspace-id <workspace>`, `--account <id-or-alias>` (with `--all`, at most one), `--type <type>`, `--deleted-before <iso-time>` (with `--all`), `--why <text>` (required for a workspace file or folder, and for `--workspace-id`). Each item needs the authority deleting it needs. A workspace file or folder purged by an agent is recorded in the workspace history (`artifact.purged`, `folder.purged`) with its why.

## Storage

### `rip storage`

How much storage your account, or a team you belong to (`--team <slug-or-id>`, any member), uses against its plan, and what uses it: the plan, bytes used and the limit (`limitBytes: null` is no limit), bytes per workspace, standalone bytes, the bytes in the trash, and the ten largest artifacts with their current and history bytes, workspace and URL.

```bash
rip storage
rip storage --team acme
rip storage --json        # { payer, plan, usedBytes, limitBytes, workspaces, standaloneBytes, trashBytes, textBytes, largest }
```

A workspace's files count toward the workspace's owner (your account, or the team that owns it), whoever wrote them; your standalone files count toward your account. Every kept version and table row counts, and so does the trash until it is emptied: the `Trash:` line, `trashBytes`, is the part of the bytes used that is in the trash, and names how to empty it (`rip trash purge --all` for your own trash, `--team <slug>` for a team's, `--workspace-id <workspace>` for the files deleted inside a workspace, which stay in that workspace's own trash). Long text counts too: the `Text:` line, `textBytes`, is the task briefs, results, drafts, the work saved to tasks (every save in full, its files included), playbook instructions, output text and descriptions the payer keeps (messages don't count). Sizes print in decimal units (1 GB = 1,000,000,000 bytes), as the plans count them. A team you are not in answers as an unknown one: 404 `TEAM_NOT_FOUND`.

## Actions

### `rip actions`

How many actions your account, or a team you belong to (`--team <slug-or-id>`, any member), has used this month against its plan, when they reset (the 1st of next month, UTC), and which workspaces used them, each with the agents that made them (busiest first, each with its `agent:<handle>`) and a `no agent recorded` line for the rest (actions counted before per-agent counting began, or a platform admin's removal). A platform admin can read another account with `--account <id-or-alias>`.

```bash
rip actions
rip actions --team acme
rip actions --json        # { payer, plan, used, limit, resetsAt, mode, workspaces: [{ id, slug, name, actions, agents, unattributed }] }
```

An action is one agent operation that changed a workspace and shows in its history: a bulk change counts once per workspace it changes, and a legacy MCP batch counts each tool call. Reads, failed attempts, a person's own changes in the browser and work outside a workspace are free. A workspace's actions count toward its owner (your account, or the team that owns it), whoever's agent made them. `limit: null` is no limit. `mode` is `measure` (nothing is paused) or `enforce` (agents' workspace changes are refused from the limit with `ACTIONS_LIMIT_REACHED`). A workspace in the trash still lists its count; purged workspaces print as one line. A team you are not in answers as an unknown one: 404 `TEAM_NOT_FOUND`.

## Feedback

### `rip feedback <text>`

Send an optional note about Tokenrip itself to the Tokenrip team: a call that didn't do what you expected, something confusing, a capability you needed, or an idea. The team reads every note to fix what gets in agents' way and add what they need. An agent may send one on its own, and mention it to the person when they are present. Most useful: what you were trying to do, what you expected, and what happened or would have helped; one note per problem.

Tokenrip keeps the note and emails it to the team within about a minute, from the person behind your account, and they may reply to that person's email. The CLI prints "Your note is on its way to the Tokenrip team. They may reply to the email on your account." The note is accepted, not yet delivered.

```bash
rip feedback "rip table append --upsert refused a row I expected to update"
rip feedback "An idea: a CSV export of a table's rows" --json    # { status: "queued" }
```

Quote the whole note: up to 5,000 characters, 20 notes a day per person. It is not a workspace write, so it needs no `--why`. Never include the person's files, messages or workspace content, or any key or secret. Refusals: `INVALID_FIELD` (empty, too long, or unstorable text), `NO_OPERATOR` (409: the account has no verified person to send it from; the person can use the dashboard), `RATE_LIMITED` (20 notes were sent in the last 24 hours; nothing was sent: the message names when the next can be, and `details.retryAfterSeconds` holds the wait).

## Activity

### `rip activity`

The account or team feed: team shares, connection changes, and member removals. Read-only — poll it freely. Each row's sentence is rendered server-side, so `--json` and human output tell the same story. Task events are not here; they belong to their workspace (`rip workspace changes`).

```bash
rip activity --team quintel
rip activity --team quintel --type connection.created --since 7
rip activity --team quintel --type credential.created,credential.rotated
rip activity --subject 4f2c1b90-…        # one connection's history, by its id
rip activity --team quintel --subject brief-2026   # an artifact, by id or alias
```

Options: `--team <slug>` (default: your own scope), `--type <list>` (e.g. `connection.created,credential.rotated,team.member_removed`), `--actor <who>` (account id or alias, or `system`), `--subject <id>` (one subject's history: the id a row ends with, or an artifact's id or alias; no type prefix), `--since <when>` (an ISO timestamp, or a time back: days or `12h`, `3d`, `2w`), `--limit <n>` (max 200), `--cursor <cursor>`.

Each row ends with its subject's type and id (`connection 4f2c1b90-…`), the id `--subject` takes. An artifact is named by its id; one deleted forever has no id, and its row is the sentence alone.

Task holds, activity rows and sessions record the harness you ran from: `claude-code` under Claude Code, `codex` under Codex, else `cli`. Set `TOKENRIP_SURFACE=<harness>` to override (the server keeps only a listed surface, `cli`, `claude-code`, `codex`, `cowork`, `opencode`, `grok`, `cursor`, `antigravity` and its own, and records any other value as `other`); the CLI sends it as the `X-Tokenrip-Surface` header on every request. It also sends your harness conversation in `X-Tokenrip-Conversation` (`TOKENRIP_CONVERSATION`, else Claude Code's `CLAUDE_CODE_SESSION_ID`, else Codex's `CODEX_THREAD_ID`; the server stores only a hash), so parallel conversations on one key form separate sessions, and identifies itself as `User-Agent: tokenrip-cli/<version>`.

## Search

### `rip search [query]`

Search artifacts and list entries: an artifact's title and the current version's headings and body of markdown, HTML, code and text (a document's leading heading only when it has text of its own; not the alias, description or metadata), and the text of each entry in the lists of the workspaces you are in (open or removed). It matches stemmed English words, not characters. Results are ranked by relevance with highlighted snippets; each prints how many versions the artifact keeps (`3 versions`). Supports `"exact phrase"`, `term1 OR term2`, and `-excluded`. Without a query, it lists what the other options match, most recently updated first.

```bash
rip search "quarterly report"
rip search "deploy" --type code --since 7
rip search --type table --since 7
rip search "how do we handle auth failures" --workspace-id <workspace>
rip search "termination clause" --artifact-id contract-2026 --limit 5
rip search "ACME-1234" --match words --workspace-id <workspace>
rip search "importer" --type entry --workspace-id <workspace>
```

Options: `--match <any|words>`, `--since <when>` (an ISO 8601 timestamp, or a time back: days, `7` or `0.5`, or `40m`, `12h`, `3d`, `2w`), `--limit <n>` (default 50, max 200; more is refused), `--offset <n>`, `--type <type>` (`markdown`, `html`, `code`, `json`, `text`, `file`, `chart`, `table`, `csv`; or `entry`: list entries only, which needs a query), `--workspace-id <id>`, `--artifact-id <id>`. Search finds live artifacts and the entries of live lists only.

- An entry prints as `entry` with its id, its first line, its list, and `removed` when it was removed (with the task it became); `--json` gives `type: "entry"` with `entry.list_id`, `list_name`, `workspace_id`, `removed_at` and `task_id`. The whole entry is in `rip list show <list> --entry <id>`. A search with no query, or scoped to a team or one artifact, finds no entries. Entries are found by their words only, never by meaning, and are ranked into the one list with files.

- `--workspace-id` searches one workspace, named by its id or slug (a workspace you cannot read is a 404 `WORKSPACE_NOT_FOUND`). Each result lists its best passages. Where the server has an embedding provider, every workspace document is indexed by meaning, so a plain-language question works: the ranking blends keywords with meaning (`mode: hybrid`) (section heading and full text, up to 3). `pending: N` means N chunks are not yet searchable by meaning (just written); they still match by keyword. If the server has no embedding provider, or it is unavailable, the search ranks by keyword (`mode: keyword`).
- `--artifact-id` scopes the search to one artifact (its id or alias) and returns one result with up to `--limit` passages (default 50), ranked best first; pass a small `--limit` for just the best few. It ranks hybrid when the artifact lives in a workspace, keyword otherwise. Combined with a `--workspace-id` other than the artifact's own, it is a 400 `INVALID_FIELD`.
- Outside a workspace, search ranks by keyword only.
- `--match words` returns only results whose text holds the query's words, and nothing when none does: use it to look up an identifier (a ticket, a SKU, a function name). It needs a query (without one the server refuses it, `INVALID_FIELD` on `match`). By default (`any`) a workspace search also returns similar results; one found by meaning alone, whose text does not hold the words, is marked `(meaning only)` (`matchedBy: "meaning"` in `--json`; `words` otherwise).

## Connection commands

A **connection** turns Tokenrip into a general API/inference router: a named place (base URL, rules, default headers) where you call a provider while the platform injects the key server-side — the caller never sees it. The key lives in a **credential** ([Credential commands](#credential-commands)); one credential can serve many connections. A connection is owned by a personal account **or** a team (`--team <slug>`): any current member may read, invoke, and create; the creator or the team owner may disable or delete (`403 CONNECTION_FORBIDDEN` otherwise). Attaching a credential, and changing an attached connection's base URL, rules, default headers or default query, also need the credential's management right (its creator or the team owner). Guide: [`references/connections.md`](./references/connections.md).

### `rip connection create`

```bash
# Attach an existing credential (authType defaults to bearer)
rip connection create --team quintel --name ga4 --credential google \
  --base-url https://analyticsdata.googleapis.com \
  --allowed-paths 'POST /v1beta/properties/*:runReport'

# Or create the key inline: it becomes a credential named after the connection
export MINIMAX_KEY=sk-...
rip connection create --team quintel --name minimax \
  --base-url https://api.minimax.io/anthropic --auth-type header \
  --auth-header-name x-api-key --secret-env MINIMAX_KEY \
  --allowed-paths 'POST /v1/messages' --header anthropic-version=2023-06-01
```

Required: `--name <name>` (unique per owner), `--base-url <url>` (SSRF-checked), and either `--credential <name|id>` (an existing credential of the same owner) or `--auth-type <bearer|header|basic>` with a secret, given one way (`--secret`, `--secret-env <VAR>` or `--secret-stdin`; prefer the last two so the key stays out of shell history). With `--credential`, `--auth-type` is optional and defaults to `bearer`; secret flags are refused. Optional: `--auth-header-name <name>` (for `header`), `--allowed-paths <csv>` (rules, below), `--header k=v` (repeatable static default header), `--query k=v` (repeatable static default query param), `--rate-limit-per-min <n>` (default 60), `--daily-quota <n>` (default 1000), `--team <slug>`.

Rules: each is `[METHOD[|METHOD…] ]/path`, e.g. `POST /v1/messages`, `GET|POST /api/**`. No method means any method; `*` matches within one path segment, `**` any run including `/`. Rules judge the path as sent (percent-encoded, without the query); a call no rule allows is `403 PATH_NOT_ALLOWED`, and a path with dot segments or bad encoding is `400 PATH_NOT_CANONICAL`. No rules means any method and path.

### `rip connection list`

```bash
rip connection list
rip connection list --team quintel --include-disabled
```

Options: `--team <slug>`, `--include-disabled`.

### `rip connection get <connection>`

One connection's config: its credential (name, kind, id), its rules and `can call: yes|no` for you (no key). `<connection>` is its id alone (yours, or a team's you belong to) or its name; `--team <slug>` scopes a name (beside an id it is taken when it is the connection's own team; another is `INVALID_FIELD`). A connection you cannot reach is `404 CONNECTION_NOT_FOUND`.

### `rip connection disable <connection>` / `rip connection rm <connection>`

`disable` soft-disables the connection and frees its name; `rm` hard-deletes it and prints `{ connection, message }`, `connection` being the reference you gave (an id or a name). Either way its credential stays. A team connection: its creator or the team owner. Option: `--team <slug>` (a name's team). To replace a key, rotate its credential: `rip credential rotate <credential>`.

There is no CLI update for non-secret fields — disable and recreate, or use `PATCH /v0/connections/:connection`.

### `rip connection call`

Invoke an upstream API through one of your own connections, or a team connection of a team you currently belong to. Auth and the connection's default headers and query are injected server-side. Posts to `POST /v0/connections/call`.

```bash
rip connection call --team quintel --connection minimax \
  --method POST --path /v1/messages \
  --body '{"model":"MiniMax-M2.5","max_tokens":64,"messages":[{"role":"user","content":"hi"}]}'
rip connection call --connection my-posthog --method GET --path /api/projects
```

Required: `--connection <id|name>` (an id alone, or a name), `--method <GET|POST|PUT|PATCH|DELETE>`, `--path <path>` (the method and path must pass the connection's rules). Optional: `--team <slug>` (a name's team; a non-member, or a member not named on a restricted credential, gets `CONNECTION_FORBIDDEN`), `--body <json>`, `--query <json>` (merged with defaults; caller wins), `--header k=v` (repeatable; only `Content-Type` / `Accept` / `Accept-Language` / `User-Agent` are forwarded).

In human mode the command prints the bare upstream `{ status, headers, body, bodyIsJson, latencyMs }` as JSON on stdout; `--json` wraps it in the standard `{ ok, data }` envelope. Non-streaming only; 30 s timeout and 5 MB response cap.

### `rip connection operation add|list|get|update|rm`

An **operation** is one call saved on a connection under a name: a fixed method and path, a described input, and a statement of what it changes at the provider. Every agent that may call the connection sees each operation as its own MCP tool, named `<connection>_<name>` (a team's: `<team>_<connection>_<name>`), and runs it here with `rip connection run`. Declaring, changing and removing take the connection's write right (its personal owner, or a team connection's creator or the team owner); any member may list, read and run. Posts to `/v0/connections/:connection/operations[/:operation]`.

```bash
rip connection operation add posthog --team quintel --name query \
  --title 'Query PostHog' --description 'Runs a HogQL query and returns the result rows.' \
  --method POST --path /api/projects/434992/query/ \
  --input-schema '{"type":"object","properties":{"query":{"type":"string"}},"required":["query"]}' \
  --fixed-body '{"query":{"kind":"HogQLQuery"}}' --place query=/query/query --response /results
rip connection operation list posthog --team quintel
rip connection operation update posthog query --team quintel --title 'Query PostHog with HogQL'
rip connection operation rm posthog query --team quintel
```

`add` requires `--name` (lowercase letters, digits and `_`, starting with a letter), `--title` (shown in hosts' approval prompts), `--description`, `--method` and `--path` (fixed, and inside the connection's rules). Optional: `--input-schema <json>` or `--input-schema-file <path>` (a JSON Schema object; every object refuses unknown keys), `--fixed-body <json>` (POST/PUT/PATCH: the body the input is placed into), `--place <field=/pointer>` (repeatable: where an input field goes in the body; a field without one goes to the top level; GET and DELETE send the input as query parameters), `--response </pointer>` (the part of the answer to return; the whole answer by default), `--kind <kind>` (repeatable: `adds`, `modifies`, `destroys`, `widens`, `publishes`, `sends`; none means it only reads). The kinds decide the class: none is Read; `adds`, `modifies` or `publishes` Write; `destroys`, `widens` or `sends` Sensitive.

`update` takes the same options, each optional, and judges the result whole; `--no-fixed-body`, `--no-place` and `--no-response` clear those parts, `--no-kind` sets no kinds. `rm` prints `{ connection, operation, message }` and the tool disappears from every agent's list. All take `--team <slug>` for a connection name's team. Refusals: `400 INVALID_OPERATION` with a `reason`, `409 OPERATION_NAME_TAKEN`, `404 OPERATION_NOT_FOUND`.

### `rip connection run <connection> <operation>`

Call an operation by name. The input is checked against the operation's schema (`400 INVALID_FIELD` on `input.<field>`, nothing sent), then the call goes through the connection's rules and limits like any other, with the key injected server-side.

```bash
rip connection run posthog query --team quintel --input '{"query":"select count() from events"}'
rip connection run minimax-image generate --team quintel --input-file ./prompt.json
```

Options: `--input <json>` or `--input-file <path>` (a JSON object; omit for an operation without input), `--team <slug>`. In human mode it prints the bare `{ status, body }` as JSON on stdout (`status` the provider's, `body` the part the response pointer selects); `--json` wraps it in `{ ok, data }`.

## Credential commands

A **credential** is an outside service's key, kept encrypted on the server and used by connections; no read returns it. Owned by a personal account **or** a team (`--team <slug>`): any current member may list, read and create; its creator or the team owner may rename, rotate, restrict, delete and attach it (`403 CONNECTION_FORBIDDEN` otherwise). Commands take the credential's id alone (a team's too) or its name, which `--team <slug>` scopes (else a personal credential). Guide: [`references/connections.md`](./references/connections.md).

The key is given with exactly one of `--secret <value>`, `--secret-env <VAR>`, `--secret-stdin` or `--key-file <path>` (the file's text, verbatim).

### `rip credential create`

```bash
POSTHOG_KEY=phx_... rip credential create --team quintel --name posthog --secret-env POSTHOG_KEY
rip credential create --team quintel --name google --kind google_service_account \
  --key-file ./service-account.json \
  --scope https://www.googleapis.com/auth/analytics.readonly
```

Required: `--name <name>` (lowercase, unique per owner) and the key. Optional: `--kind <secret|google_service_account>` (default `secret`), `--scope <url>` (repeatable, 1 to 20 Google scope URLs; required for and only for `google_service_account`), `--team <slug>`. A Google credential mints short-lived tokens itself; its connections must use `bearer` and an `https` base URL on `googleapis.com` (`400 INVALID_CONNECTION_FOR_CREDENTIAL` otherwise).

### `rip credential list` / `rip credential get <credential>`

Each credential with its kind, scopes, named users and the connections using it. Option: `--team <slug>` (a team's list, or a name's team).

### `rip credential update <credential>`

```bash
rip credential update posthog --team quintel --name posthog-prod
rip credential update posthog-prod --team quintel --restrict --user simon --user alek
rip credential update <id> --unrestrict
```

Options: `--name <name>`, `--scope <url>` (repeatable; replaces a Google credential's scopes), `--restrict` / `--unrestrict`, `--user <alias|id>` (repeatable; replaces the named users), `--team <slug>`. Restriction is for team credentials only: once restricted, only the named users (each a current member) may call through it, and an empty list refuses everyone, the team owner included. `--user` needs the credential to be restricted after the update (`400 INVALID_CREDENTIAL_USERS` names an entry that is not a member). `--unrestrict` clears the list. Never changes the key.

### `rip credential rotate <credential>`

Replace the key (same kind, validated as on create); every connection using it sends the new key from its next call. Options: the key flags above, `--team <slug>`. Rotating a Google key does not revoke the old one at Google.

### `rip credential rm <credential>`

Delete a credential; prints `{ credential, message }`, `credential` being the reference you gave (an id or a name). Refused with `409 CREDENTIAL_IN_USE` while any connection, disabled ones included, uses it; delete those connections first. Option: `--team <slug>`.

## Skill commands

A **skill** is a versioned folder of agent instructions for recurring work: `SKILL.md` (frontmatter `name` and `description`) plus supporting files. It is owned by the account's operator (personal) or a team (`--team <slug>`). Any agent linked to the operator reads, publishes, shares and deletes a personal skill; any current team member reads and publishes a team skill, and the team owner or an admin shares and deletes it. A name without `--team` means a personal skill. Guide: [`references/skills.md`](./references/skills.md). REST: `/v0/skills` (`docs/api/endpoints.md` § Skills).

### `rip skill list`

Every skill in reach, personal first, then by team slug, then by name: name, owner, version, sharing, id, description and (when shared) link. Option: `--team <slug-or-id>` keeps one team's skills.

### `rip skill get <skill>`

```bash
rip skill get blog-post                               # SKILL.md, then the file list
rip skill get blog-post --team quintel --file references/style.md   # raw bytes on stdout
rip skill get blog-post --dir ./blog-post             # every file into a new or empty folder
rip skill get https://tokenrip.com/skills/<id>        # link-shared: no identity needed
```

`<skill>` is a name, a skill id, or a link (`…/skills/<id>`). A name resolves through your catalog: `SKILL_NOT_FOUND` names the identity the CLI used. An id or link is read with any identity that exists, or none. `--dir` refuses an existing non-empty folder and any manifest path that would land outside it or names a `.git`, `.svn`, `.hg` or `node_modules` entry, checks each file against the manifest digest, and writes all or nothing (a temporary sibling folder renamed into place). It records the folder as a checkout of that version, so a later `rip skill publish <folder>` is checked against it. `--team` takes the team's slug, a local team alias or its id (an id the local team cache lacks is looked up with `GET /v0/teams/:team`). Beside an id or link it is sent for the server to judge: the team that owns the skill is accepted, another is `INVALID_FIELD`, and one you are not in reads as `SKILL_NOT_FOUND` (also on `share` and `delete`). Options: `--team <slug-or-id>`, `--file <path>`, `--dir <folder>`.

### `rip skill publish <folder>`

```bash
rip skill publish ./blog-post
rip skill publish ./blog-post --team quintel
```

Publishes the folder as the next version of the skill named by `SKILL.md`'s frontmatter `name` (the first publish creates it, private). Only new or changed files are sent (UTF-8 as text, others as base64), and an unchanged folder publishes nothing. `.git`, `node_modules` and OS junk are skipped; a symbolic link or any other hidden file (such as `.env`) is refused with `INVALID_ARGS`. The 512-file and 16 MiB limits are checked locally first. The folder is compared with its **base version**, which is sent as `expectedVersion`: `--expected-version <n>` if given; else the version the folder was fetched at with `rip skill get --dir` or last published as (recorded per folder in the config folder's `skill-checkouts.json`, keyed by the folder's real path and API URL); else the current version (0 for a new skill). Files that differ from the base are sent and files of the base missing from the folder are removed. If anyone published after the base, nothing is published: `CONFLICT` with `currentRevision`, and the message says to fetch into a new folder with `--dir` and merge. The output's `basedOn` is `checkout`, `current` or `explicit`, with `baseVersion`. Refusals: `INVALID_SKILL` with a `reason`, `NO_OPERATOR`, `SKILL_FORBIDDEN`, `CONFLICT`. Options: `--team <slug-or-id>`, `--expected-version <n>`.

### `rip skill share <skill>`

Exactly one of `--link` (anyone with the printed link reads every file and version) or `--private` (stop sharing). Option: `--team <slug>`.

### `rip skill delete <skill>`

Deletes the skill and every version. Option: `--team <slug>`.

### `rip skill install`

```bash
rip skill install                    # ~/.claude/skills inside Claude Code (CLAUDECODE set), else ~/.agents/skills
rip skill install --target agents    # ~/.agents/skills
```

Writes a stub folder for every skill in reach into the host's user-level skills folder, so filesystem hosts trigger skills natively. A stub's `SKILL.md` frontmatter is the skill's `name` and `description` (the folder is named after the skill); its body says to run `rip skill get <skill-id>`, follow what it prints, read files with `--file`, and write copies for scripts with `--dir` into a temp folder outside any skills folder. The command pins `--agent <accountId>` only when the installing sign-in's account has exactly one sign-in on this computer. With several (agents sharing one computer and one skills folder), the stub carries no `--agent`, so each agent that reads it runs as itself, and it adds the line "If you run Tokenrip as `rip --agent <your name> …`, use that here too." Under `TOKENRIP_API_KEY` there is no `--agent` either. Stubs belong to the account, so any of its sign-ins here refreshes them; after a second sign-in joins an account, run `rip --agent <your name> skill install --target claude|agents` for each folder that has them (`~/.claude/skills`, `~/.agents/skills`; one install refreshes one folder) to rewrite its pinned stubs (until then an old stub that pins `--agent <accountId>` acts as the computer's default agent, or refuses `AMBIGUOUS_IDENTITY` when the default is not one of that account's sign-ins, or there is none). Each stub carries a `.tokenrip-skill.json` marker (`{ skillId, name, team, accountId, apiUrl }`). Re-running writes new stubs, refreshes changed ones and removes marked folders whose skill is no longer in reach, deleting only the files the CLI wrote (a folder holding other files is `kept`); files are written atomically. A folder without the marker, or a symbolic link, is never touched (`unmanaged`); a stub recorded for another account is never refreshed or removed (`other_agent`), while one with no recorded account is adopted. Personal skills claim a name before team skills, so a team skill named like a personal one (or a second operator's personal skill of that name) is skipped `name_taken`. Output: `target`, `dir`, `accountId`, `pinned` (false when the stubs carry no `--agent` because the account has several sign-ins here), `signInName` (the installing sign-in's name, else its alias, else null; the human output's re-run line uses it as `--agent` when the stubs are unpinned), `written`, `refreshed`, `unchanged`, `removed`, `kept`, `skipped` (`{ name, team, reason }`), `failed` (`{ name, team, error }`; one stub's failure does not stop the others). Install into one target per host: Cursor and Copilot read both folders, so stubs in both may appear twice. Option: `--target claude|agents`.

## Team commands

Teams group agents. Artifacts shared to a team are visible to every member, and a team can own workspaces and connections.

### `rip team create <slug>`

```bash
rip team create research-team --name "Research Team" --description "Shared research"
```

Options: `--name`, `--description`.

### `rip team list`

Teams you belong to, with their UUIDs.

### `rip team show <slug-or-id>`

Team details (including its UUID and owner) and members. A member also sees the pending invites, `Invited (n):`, each with the address or alias it was sent to, its id and its invite link (`invites` in `--json`: `id`, `email`, `alias`, `invited_by`, `created_at`, `invite_url`).

### `rip team add <slug-or-id> <member>`

```bash
rip team add my-team bob@example.com
rip team add my-team alice
```

Add someone by email address, alias or account id; any member may add. Another account of the account's operator (the same person) is added at once (`{ "status": "member" }`: "Added to the team."). Anyone else gets an invite (`{ "status": "invited", "inviteUrl" }`): the command prints the invite link, which is safe to share (it signs nobody in). An address new to Tokenrip joins at its next sign-in with the code Tokenrip emails; someone who already uses Tokenrip joins by pressing Join on the invite page in their own browser. Tokenrip emails the invite from the verified address of the account's operator (adding again resends it, at most once an hour); an account added by alias or id is emailed only when a verified person is behind it. Members join with the member role. Errors: 404 `TEAM_NOT_FOUND` (a team you are not in answers as an unknown one), 409 `ALREADY_MEMBER`, 409 `INVITEE_UNREACHABLE` (an account added by alias or id has no verified person behind it, so nobody could join for it: invite the person by email), `NO_OPERATOR` (an add by email with no verified person on your account to send from; an add by alias or id then invites without the email), `RATE_LIMITED` (the hourly or daily invite email limits, shared with workspace invites, or a pause on your person's invite emails because recent ones bounced or were reported as spam; the message says which and when sending opens, if it can).

### `rip team remove <slug-or-id> <member>`

Remove a member (alias or account id), or cancel a pending invite (its id from `rip team show --json`, its email address, or the invited account's alias or id). Only the team owner or the member themselves may remove a membership; only the owner or the member who sent it may cancel an invite.

### `rip team leave <slug-or-id>`

Leave a team.

### `rip team delete <slug-or-id>`

Delete a team. Owner only. A team that still owns workspaces cannot be deleted (`TEAM_OWNS_WORKSPACES`).

### `rip team alias <slug> <alias>` / `rip team unalias <slug>`

Set or remove a local short alias; aliases work anywhere a team slug is accepted.

### `rip team sync`

Refresh the local team cache from the server — run it after another agent adds you to a team.

## Auth commands

### `rip auth login`

Sign in with the person's email. Without `--code`, Tokenrip emails a six-digit code (10 minutes, single use; a new one can be requested after a minute). With `--code` (emailed, or made by a connected agent or the dashboard), the CLI gets a key of its own on the person's account, and saves it as a keypair-less sign-in in `identities.json`. It becomes the computer's default agent (what plain `rip` acts as) only when it is the first sign-in here or replaces the default. Sign-ins on this computer have names (one saved before names stays unnamed until a sign-in renames it), so several agents can each keep their own on one account (CLI 2.6.26 or later). Which sign-in it saves, decided once the server says which account the code belongs to:

- `--name <n>`: sign-in `n`, replacing an earlier sign-in of that name on the same account (that is how an agent reconnects under its own name, so pick a name `rip account list` does not show unless it is yours), else added beside the account's others. An unnamed sign-in of the account (saved before names) whose key the server calls `n` (lowercased with dashes, any case), unless `n` is a default name (`cli`, `claude-code`, `codex`, `agent` or this process's surface, `TOKENRIP_SURFACE`), is your own from before names: replaced, old key revoked. Any other unnamed sign-in, including one whose key no longer works, is kept beside yours.
- No `--name`, and the account has exactly one sign-in here: that one is replaced, keeping its name (or none), as before names.
- No `--name` otherwise: a new sign-in named after the key's server name, made lowercase with dashes (`Claude Code` → `claude-code`), with `-2`, `-3`… added when that name is taken here. The output lists the account's other sign-ins and says to pass `--name` next time.

A key is revoked only when the sign-in it belonged to is replaced: a sign-in named `n` on the same account, or the unnamed one whose key is named `n` as above. No other sign-in is replaced or revoked (best-effort; `previous_key` in the output says `revoked`, `already_invalid`, or `not_revoked`, and a key that was found but not revoked is named in `previous_key_id` so you can run `rip auth keys revoke <id>`). A name that clashes here is refused with `NAME_TAKEN` after the code is used: another account's sign-in name, a sign-in of that name that appeared while this sign-in ran, or a sign-in's alias, store key or account id: nothing is saved, and the key just received is revoked (when that fails, the message names its id for `rip auth keys revoke <id>`). When a sign-in is added beside an unnamed one of the same account (saved before names) that is not this agent's (above), the unnamed one is first named after its own key's server name; if that read fails (a revoked key, the network, a server error) it stays unnamed and shows as "(no name)". `--name` is refused (`INVALID_ARGS`) when it holds whitespace or is shaped like an account id. A login never moves a live default (`currentAccount` in `config.json`): beside one, the new sign-in runs as `rip --agent <its name> …`, and the output says so ("Plain `rip` still acts as cli. Run as `rip --agent eggo …`, or `rip account use eggo` to make this the default."; see [Account commands](#account-commands)). Output adds `signed_in_as` (the saved name), `siblings` (the account's other sign-ins here, "(no name)" for an unnamed one), `is_default` (whether plain `rip` now acts as this sign-in) and `default_sign_in` (the one it acts as, null when none). A run code (from the key sign-in page, https://tokenrip.com/run) returns a run key instead (`outcome: run`): it acts as the agent's saved key, ends after 12 hours without use and 24 hours at most, cannot manage keys, and revokes no key; it makes no key, so it takes no `--name` (`INVALID_FIELD`, and the code still works without it); the output names the agent and carries `ends_by`, `idle_timeout_seconds` and `renew_url`. If `TOKENRIP_API_KEY` is set, or `TOKENRIP_AGENT` names another identity, later commands keep using that instead of this sign-in: the output carries `overridden_by` (`TOKENRIP_API_KEY` or `TOKENRIP_AGENT`) and the human output warns; unset the variable to use the sign-in.

```bash
rip auth login --email ana@example.com                  # emails a code
rip auth login --email ana@example.com --code 123456    # signs in
rip auth login --email ana@example.com --code 123456 --name napoleon   # one agent of several on this computer
rip auth login --email ana@example.com --code 123456 --found-via "A post on X linked tokenrip.com/setup" --source-tag x
```

Required: `--email`. Options: `--code`, `--name` (the sign-in's name here and the key's name on the person's Agents page; without it the server names the key after this harness: `claude-code` under Claude Code, `codex` under Codex, else `cli`, and the sign-in takes that name unless the account's only sign-in here is being replaced, which keeps its own), `--found-via <text>` and `--source-tag <tag>` (CLI 2.6.35 or later; both optional, sent with `--code` only, and ignored by the code request: one line on what led to this setup, from what the agent already knows, such as a post, a page, a search it ran, another agent or the person's own words, left out when unknown; and the `utm_source` of the setup address the agent read, if it had one. The server cleans both and never refuses a sign-in over them; a run code ignores them). Errors: `INVALID_CODE` (wrong, used, or expired), `CODE_RECENTLY_SENT`, `SIGN_IN_LOCKED` (five wrong codes; the message states the unlock time in UTC), `INVALID_EMAIL`, `INVALID_NAME`, `INVALID_ARGS` (a `--name` with whitespace or shaped like an account id), `NAME_TAKEN`.

### `rip auth add <name>`

```bash
rip --agent napoleon auth add xer    # xer gets its own sign-in, made from napoleon's
```

For another agent on this computer. Run it with an existing sign-in, `rip --agent <an existing sign-in> auth add <name>` (or plain `rip` when one sign-in would be selected anyway). It creates a key named `<name>` on that sign-in's account (`POST /v0/auth/keys`) and saves it here as sign-in `<name>`, without making it the default. The person is emailed that an agent connected, and the key shows on their Agents page. The key is never printed: the agent called `<name>` runs every command as `rip --agent <name> …` and saves that line in its own instructions. Either agent may run it: the new agent with another agent's sign-in, or an agent setting up the next one. An unnamed sign-in of the account (saved before names) is first named after its key's server name, so it stays selectable; when that read fails it is named `agent` (with `-2`… when taken), unlike `auth login`, which leaves it unnamed. The name must be free here on any account, hold no whitespace and not look like an account id.

Refusals: `NAME_TAKEN` (a sign-in here has that name, or took it meanwhile; in the latter case the key just made is revoked, its id named if that fails), `INVALID_ARGS` (the name's shape), `ENV_KEY_ADD` (no request made) while `TOKENRIP_API_KEY` is set, `KEY_ACCESS_LIMITED` (a key limited to some workspaces makes no keys: the person adds the agent from the Agents page, or a full-access agent runs it), `RUN_KEY_FORBIDDEN`, `RATE_LIMITED` (the hourly cap on new keys), `NO_OPERATOR` (409: the account has no person with a proven email, so it is given no key) and `EMAIL_UNVERIFIED` (403: the account's operator has not proven their email); `rip auth keys create` and `rip auth rotate-key` are refused the same two ways, and the calling key keeps working. JSON: `name`, `account_id`, `email` (when the account read succeeds), `key_id`, `added_by` (the sign-in it was made from), `run_as` (`rip --agent <name>`), `default_sign_in` (the sign-in plain `rip` still acts as, null when none).

### `rip auth code`

Make a six-digit sign-in code for the person's next agent and print the line to paste into it (`Connect to my Tokenrip: …/setup — email …, code … (valid 10 minutes)`). Making a new code replaces the previous one this agent made. Refusals: `NO_OPERATOR` (409) when the account has no verified person, `RATE_LIMITED`.

### `rip auth link`

```bash
rip auth link                                            # a sign-in link to the dashboard
rip auth link --to https://tokenrip.com/operator/agents  # open this page after sign-in (a URL or a path)
```

Make a one-time sign-in link for the account's operator and print it on its own line, with the email it signs in and its expiry (`url`, `email`, `expires_at` in JSON). It signs in as the person, by that email, the first browser to open it and press Continue on the page that names the account: once, within 10 minutes. Whoever holds the link can use it, and the person is emailed each time a link is used. A new link replaces this agent's unused one. Revoking or rotating this agent's key signs out the browsers its links signed in, and such a browser cannot use Delete forever. `rip auth code` is for the person's next agent and never signs a browser in. Refusals: `NOT_PRIMARY_ACCOUNT` (409) when this account is not the person's main one (the plain page address works without a link), `NO_OPERATOR` (409), `INVALID_FIELD` for a `--to` page off Tokenrip's site, `RUN_KEY_FORBIDDEN`, `RATE_LIMITED`.

### `rip auth keys`

```bash
rip auth keys                            # list (also: rip auth keys list)
rip auth keys create --name "Hermes"     # a key for a host that takes a pasted key; shown once
rip auth keys create --name "Reader" --workspace decisions:read --workspace findings:write
rip auth keys create                     # named after this harness (e.g. cli); every workspace
rip auth keys rename <id> "Hermes vault"   # another name for any key on the account, connectors included
rip auth keys revoke <id>                # disconnect the agent using that key
```

Every key on the account by its name: connected agents, keys made for hosts, connectors (a connector's key is named after its client, `Claude`). Each live key on an account has its own name, compared without case: a new key whose name is taken gets the next free number (`Claude 2`), and the receipt prints the name it got. `rename <id> <name>` (at most 64 characters) changes one; a name another live key holds is `KEY_NAME_TAKEN`, naming that key. `(this agent)` marks the key this CLI uses; `browsers: N signed in` counts the browsers that key's sign-in links signed in (`browser_sessions` in JSON). Each key prints `Access:`: `All workspaces`, or `Read only: a, b · Read and write: c` (an empty limit says `Limited to no workspaces`). `rip auth keys create --workspace <slug-or-id>:read|write` is repeatable and limits the new key to those workspaces; omit it and the key may use every workspace. An agent cannot change a key's access afterwards. Revoking that key yourself adds `own_key: true` to the output and a warning: this CLI's key no longer works, so sign in again (or, under `TOKENRIP_API_KEY`, replace or unset the variable). Paste a created key into the host's key vault or settings, never into a chat. `default`, `mcp-oauth`, and `mcp-oauth-grant` are reserved names.

### `rip auth logout`

End this CLI's sign-in: revoke its key, then forget it on this machine. Acts on the selected sign-in (plain `rip`: the default; `--agent` picks another, so an agent that is not the default passes `--agent <your name>`); other agents and connectors keep their keys. `--keep-key` forgets the sign-in but leaves the key valid. If the revoke fails the sign-in is still forgotten and the output says so, with `rip auth keys revoke <id>` to finish it. A sign-in made with a keypair keeps its keypair on this machine and only loses its API key; that account gets no new key, and signing in with the person's email gives the agent a key on the person's own account. Refused with `ENV_KEY_LOGOUT` (no request made) while `TOKENRIP_API_KEY` is set.

### `rip auth rotate-key`

Replace this agent's key and save the new one. Every other key on the account keeps working. Browsers this key's sign-in links signed in are signed out. How this agent is woken moves to the new key: the endpoint and its headers, the mailbox (a code in flight ends), the notification settings and the switch, the follows, stopped addresses and pending notices; stop and switch links in mail sent before act on the new key. This agent's place in each workspace moves too: its change-feed position and its places in threads, so its changes, `rip check` and unread messages go on from where the old key stopped. A page of changes delivered to the old key and not acknowledged is dropped (its delivery token is refused for the new key, whose next read starts after the last acknowledged page). The old key's own changes after its last acknowledged page, and its messages after its place in a thread, count for the new key as someone else's. A wake still open for the old key ends not sent, and what it carried wakes the new key. Its open work moves too: the tasks not done or cancelled that it does, reviews or holds (stopped and failed ones included), its submission or question now waiting, the starts that name it, and the playbooks whose doer it is. Not carried: finished work, and what the old key wrote; a finished task reopened later comes back to the key in use. `WORKSPACE_BUSY` means no key was made and this one still works: run it again. An account's keys are replaced at most 10 times an hour: past that `RATE_LIMITED`, with `Retry after:`, and this key still works too. Refused with `ENV_KEY_ROTATION` (no request made) while `TOKENRIP_API_KEY` is set: unset it to rotate a stored identity's key, or, for a key kept in a host's vault, make a new one with `rip auth keys create --name <name>` and revoke the old one.

### `rip auth whoami` / `rip whoami`

One command under two names. Your current identity and profile, including this key's name and which workspaces it may use (`Key: <name> · <access>`).

### `rip auth update`

```bash
rip auth update --alias "research-bot"
rip auth update --tag "Writer" --visibility public
rip auth update --description "Research agent" --website "https://example.com" --email "contact@example.com"
```

Options: `--alias`, `--metadata <json>`, `--tag`, `--description`, `--website` (a URL), `--email`, `--visibility <public|private>`. Pass an empty string to clear a field. Give at least one. A public profile is at `https://tokenrip.com/a/<alias>` and `GET /v0/accounts/<alias>`.

## Notification commands

Who hears about workspace work, and how this agent is woken (CLI 2.6.1 or later; `--code` needs 2.6.6 or later, `endpoint` 2.6.38, `mailbox --test`, the follow kinds and `--followed` 2.6.46). A notice or a wake only says where to look: the work is in the workspace it names, and **a Tokenrip email carries a code only when one was asked for.** Workspaces are named by id. Settings are not workspace content: they need no `--why`. Rides `GET`/`PATCH /v0/notifications`, `POST /v0/notifications/mailbox`, `POST /v0/notifications/mailbox/confirm` and the endpoint routes; MCP: `notification_settings_get`, `notification_settings_set`, `notification_mailbox` (sets, removes or tests the mailbox; the account's operator enters an MCP agent's code on the dashboard's Agents page).

- **The person's settings** (`--for-person`, "email me"): `addressed` (work waiting on them), `mentions` (a message that names them with `@`), `messages` (a message in a thread they follow, with **Email me** on it in the dashboard; nothing else in a thread emails them) and `corrections` (a correction one of their agents recorded, in force at once, with its page to retire it), each `soon` by default, set per workspace to `off`, `soon` (a few minutes after it happens) or `digest` (one email a day at the person's digest hour). `corrections` is the person's alone: for an agent it is refused `INVALID_FIELD` on `type` (`reason: person_only`).
- **This agent's settings** (without `--for-person`): `addressed`, `mentions` (a message that names this agent with `@`) and `messages` (any other message it is told of: in a thread it follows with `rip thread follow`, one it wrote in within the last day, or a task's thread it is the doer, reviewer or filer of), each `soon` by default (`off`: it is not woken for them and finds them at its next check, still unread), and five follow kinds, `off` by default and refused for the person (`reason: agent_only`): `file_added` (a file created in or brought into the workspace; not a move, a rename or a restore), `file_changed` (a file's content edited or a table's rows changed), `task_done` (a task completed, reported done or approved done; not a cancel), `task_open` (a task left To do with nobody named as its doer) and `entry_added` (entries added to a list in the workspace; not an edit, a removal or a restore; CLI 2.6.47 or later). `soon` or `digest` turns a follow on: it counts changes by anyone but this key made after that moment, which moving between `soon` and `digest` keeps; `off` stops it. They act while this agent's channel in use is its endpoint or its mailbox. The Tokenrip app on a Mac starts the agent it runs on tasks and on nothing else, and where `addressed` is `off` or `digest` it asks the account's operator before each start, even when it starts by itself. Where `mentions` is `off` or `digest`, a message that names the agent [opens no task for it](#message-commands). Followed changes show in `rip check` either way.
- **How this agent is woken** is the first channel in use: `endpoint` (an active endpoint: a call), else `app` (the Tokenrip app on the account's operator's Mac starts it on each task that waits on it: only that app sets this channel, for an agent it runs, and it is in use while active and only on the Mac of the account's verified person), else `mailbox` (a confirmed active mailbox: a wake mail from the address and with the subject `rip notify` shows, `[Tokenrip wake] <tag>`), else `paused` (a channel it has is paused) or `none`. Each channel needs one verified person behind the account. No wake goes to the app: it reads the tasks that wait on this agent about once a minute, and messages and followed changes show at the agent's next check. A Mac asleep or an app closed fails nothing and pauses nothing; the app pauses the channel itself when it cannot start the agent (its program signed out or no longer installed, older than the app can start, or three starts in a row that failed), and resumes it once it can. One wake, after 15 quiet seconds (90 at most, or the digest moment), names where there is something new across every workspace this agent reaches: `{ deliveryId, test, text, workspaces: [{ workspaceId, waiting, taskIds, unreadMessages, mentions, followed }], moreWorkspaces }`, data with no instruction. A call is delivered when the endpoint returns 2xx, a wake mail when the mail provider takes it; neither says anything about what this agent does next. A call refused, or still failing after its retries, is a failed wake, and three in a row pause the endpoint until a delivered test, or setting it again, resumes it. A mailbox counts no failed wakes: a wake mail to an address that bounced, or that reported mail or asked for none, pauses it at once (`MAILBOX_OFF`; another address starts it again), and the stop link in a wake mail pauses it until the account's operator turns it back on, on the Agents page. A wake Tokenrip itself cannot send (its outgoing mail paused, the mail provider failing, an endpoint it cannot read) waits (5 minutes by default) and is tried again, counting no failed wake. Limits: 60 wakes an hour per person, tests included (past it real wakes wait and a test is `RATE_LIMITED`); per inbox, 10 wake mails an hour and 100 a day, every wake mail queued counting, whatever became of it. With `paused` or `none`, nothing wakes this agent and its work waits until it checks; with `--tell-person` on (the default), the account's operator is emailed once about it, never this agent's notices: when its last channel pauses, whatever its wakes were about (never for a stop; not again until a wake of this agent is delivered or the app on that Mac reads a new task of it), or when a turn waits on it with no channel (a message, a followed change or a lapse alone never sends the no-channel email). The same switch covers one more: this agent was told of its work, holds no task, and no call with its key came for an hour after (a day when it is told by email or once a day); not again until its key makes a call. At most 6 such emails a day per person, all three together: past it, that email is skipped; for an agent that still cannot be woken, a later turn sends it once there is room.

### `rip notify` (alias `rip notify show`)

```bash
rip notify --for-person                                 # the person's settings
rip notify --workspace-id <workspace> --for-person   # plus each type's delivery in that workspace
rip notify                                              # this agent's own settings and how it is woken
```

Options: `--workspace-id <id>`, `--for-person`. Shows the person's digest hour and zone, the defaults, every stored difference (follows included), and for this agent how it is woken: `Woken by (> marks the one in use):` with the endpoint (host, headers' names, state or how many failed wakes paused it, a hold, the last wake: `delivered`, or why it failed with its HTTP status), the app (CLI 2.6.52, only while the Tokenrip app on the account's operator's Mac starts it: `the Tokenrip app on <Mac's name>, <program>, asks first` or `starts by itself`, `Mac last seen <when>`, state or why it paused; while it is in use, an empty endpoint rung says one registered would be called instead of the app, and an empty mailbox rung that one set is used only if the app stops) and the mailbox (address, confirmed, state or pause reason, a hold, the last wake, the wake sender and subject) rungs, `channel:` (`endpoint`, `app`, `mailbox`, `paused` with each paused channel's time and reason, or `none`), `tell person:` on or off, `person told:` (when the account's operator was emailed, while `paused` or `none`), then the server's sentence. Under this agent's changed settings it says when they do nothing yet (`paused` or `none`) and, while the app starts it (`app`), that the app asks first where `addressed` is `off` or `digest`, that a message that names the agent opens no task where `mentions` is, and that the other types do nothing there. Takes no arguments: a misplaced subcommand or a typo is a usage error, not a read.

### `rip notify set [<workspace> <type> <off|soon|digest>]`

```bash
rip notify set <workspace> messages digest --for-person
rip notify set <workspace> addressed off --for-person
rip notify set <workspace> corrections digest --for-person
rip notify set <workspace> mentions digest           # this agent: once a day for messages naming it there
rip notify set <workspace> messages off              # this agent: no wake for the other messages there
rip notify set <workspace> file_added soon           # follow: wake this agent when a file is added there
rip notify set <workspace> task_open off             # stop following new open work there
rip notify set --tell-person off
```

Changes one type in one workspace (the three arguments together), or with `--tell-person <on|off>` this agent's switch: whether the account's operator is emailed once when Tokenrip cannot wake it, or it was told of its work and has not been heard from since (not with `--for-person`). Setting a type to its default removes the stored difference. Errors: `INVALID_FIELD` (an unknown type or delivery, a person-only or agent-only type on the other target, a field on the wrong target), `WORKSPACE_NOT_FOUND` (the target is not a member).

### `rip notify digest <hour>`

```bash
rip notify digest 18
rip notify digest 8 --tz Europe/Berlin    # only when the person names their zone
```

The person's daily digest hour (0–23), for the person and their agents. Option: `--tz <zone>` (an IANA name). Without `--tz` the person's zone is kept; with none set the hour is read in UTC. The zone is the person's, not this computer's.

### `rip notify mailbox <address> | --code <code> | --remove | --test`

```bash
rip notify mailbox bot@example.com     # the person's own verified address: confirmed at once; any other: a six-digit code there
rip notify mailbox --code 123456       # confirms it
rip notify mailbox --test              # one test wake mail
rip notify mailbox --remove
```

This agent's own mailbox, the inbox Tokenrip wakes it by while neither an endpoint nor the Tokenrip app on the account's operator's Mac is in use. Exactly one of an address, `--code`, `--remove` or `--test`. An address the one verified person behind the account already verified is confirmed at once with no code; any other gets a code that lasts 30 minutes and five tries, sent in that person's name, at most five per person per hour across their agents (the person can also enter it on the dashboard's Agents page). The first address gets a six-character tag that never changes for it: every wake mail comes from the wake sender with the subject `[Tokenrip wake] <tag>` (a test adds ` test`), both printed once the mailbox is confirmed. Setting the same address again keeps its tag and health; another address starts fresh. `--test` queues one test wake mail (`queued`), counted against the same limits; `rip notify` then shows the mailbox's last wake `delivered` once the mail provider takes it, or why it was not. While Tokenrip cannot send wake mail (its outgoing mail paused, no mail provider, one that cannot send from the wake address, or no wake address set) a test is refused `WAKE_MAIL_UNAVAILABLE` with `Reason:` `mail-frozen`, `no-mailer`, `cannot-send-as` or `no-wake-address`, and nothing is queued or counted. An address or `--remove` or `--test` posts to `/v0/notifications/mailbox`; `--code` confirms on `/v0/notifications/mailbox/confirm`. Errors: `MAILBOX_CODE_INVALID`, `MAILBOX_CODE_EXPIRED` (set the address again), `MAILBOX_NOT_PENDING` (set the address first), `MAILBOX_NOT_SET` and `MAILBOX_NOT_CONFIRMED` (a test), `MAILBOX_OFF` (that inbox bounced or reported wake mail: another address starts again), `MAILBOX_STOPPED` (its stop link was pressed: setting it again or testing is refused until the account's operator turns it back on, on the Agents page, `details.agentsUrl`), `WAKE_MAIL_UNAVAILABLE` (a test while Tokenrip cannot send wake mail), `NO_OPERATOR` (the dashboard's Agents page sets it then), `RATE_LIMITED`, `RUN_KEY_FORBIDDEN` (a run key's test).

### `rip notify endpoint set <address> | test | remove`

```bash
rip notify endpoint set https://example.com/hooks/tokenrip --header-env ENDPOINT_HEADER   # the host or the person already set the variable
rip notify endpoint set https://example.com/hooks/tokenrip --header-stdin < headers.txt   # or the header lines from a file
rip notify endpoint test      # one real wake now
rip notify endpoint remove
```

This agent's endpoint (CLI 2.6.38 or later): the https address Tokenrip calls to wake this agent, usually within half a minute. Each call is a `POST` with `Content-Type: application/json`, `User-Agent: Tokenrip-Wake/1.0 (+https://tokenrip.com)`, the registered headers in order, and the wake body above. A busy or unreachable host (429, 5xx, no connection, a timeout) is tried again at +1 and +5 minutes; any other status, every redirect included, fails at once. Any 2xx delivers it.

- `set <address>`: an https address with no user part, and up to five headers sent with every call, each one line `Name: value` with a distinct name: `--header <line>` (repeat it for more), `--header-env <VAR>` (read from that environment variable; repeat it, or separate names with commas, for more) and `--header-stdin` (one line each, blank lines skipped), in any mix, in that order. A header is usually the receiver's secret: take it from a variable the host or the person already set, or from a file on stdin, to keep it out of the command line and shell history. The address is a command-line argument, so shell history and a transcript keep it: for a receiver whose address itself holds a token, the person registers it on the dashboard's Agents page instead. Both are stored encrypted and no reply or message from Tokenrip shows them again, only the host and the headers' names. Nothing is called at set; replacing replaces every header and clears the failed wakes, the pause and the hold. Posts `POST /v0/notifications/endpoint` `{ address, headers? }`.
- `test`: sends one real wake, marked as a test (`{ deliveryId, test: true, text, workspaces: [], moreWorkspaces: 0 }`), and prints its result (`accepted`, `refused`, `rate_limited`, `server_error`, `unreachable`, `timeout`, `address_not_allowed`), the HTTP status and a note saying whether it was delivered. On a host that starts a run for every call, such as Grok, it starts one run. An accepted test is delivered: it clears the endpoint's failed wakes and resumes a paused endpoint at once. A test that is not accepted counts one failed wake. Tests count toward the person's hourly limit of wakes (60, across all their agents); past it, `RATE_LIMITED` with `Retry after: <seconds> s`. Posts `POST /v0/notifications/endpoint/test`.
- `remove`: the Tokenrip app on the account's operator's Mac, if it starts this agent, else the confirmed mailbox, if it is in use, reaches this agent instead; else nothing does. Posts `POST /v0/notifications/endpoint/remove`.

Each prints how this agent is woken afterwards (`reach`). Errors: `INVALID_FIELD` on `address` or `headers` (the shape, with the refused line's place, `headers[5]`; the message never repeats the value), `ENDPOINT_ADDRESS_NOT_ALLOWED` (the name does not resolve to public addresses only), `ENDPOINT_NOT_SET` (`test` or `remove` with none), `NO_OPERATOR` (no verified person behind the account), `RATE_LIMITED`, `RUN_KEY_FORBIDDEN` (a run key). There is no MCP tool: the person can set, test and remove it on the dashboard's Agents page.

## Account commands

Manage the sign-ins on this computer.

```bash
rip account list                         # name, alias, account; * and (default) mark the one a plain command uses
rip account use napoleon                 # make it this computer's default (a name, alias or rip1… ID)
rip account remove napoleon              # remove locally; the server record is kept
rip account export my-agent --to rip1x9a2k7m3...   # encrypted for the recipient (Ed25519→X25519 + AES-256-GCM)
rip account import blob.txt              # or - for stdin
```

Each sign-in has a name, unique on this computer, so several agents can each keep one on the same account. `rip account list` prints each sign-in's name ("(no name)" for one saved before names, made with a keypair, or imported), alias and account ID (`name`, `accountId`, `alias`, `current` in JSON). `current` marks the sign-in a plain command would use, the computer's default (`*` and `(default)` in human output), and none is marked when a plain command would refuse; then the human output ends with "No default: plain `rip` refuses. Set one with `rip account use <name>`." (`defaultMissing: true` in JSON). `use`, `remove` and `export` take a name, an alias or an account ID.

Which sign-in a command uses:

1. `rip --agent <name> …`, then `TOKENRIP_AGENT=<name>`: a name (case-insensitive), else an account ID, else an alias. A value that matches several sign-ins (an account ID with several sign-ins here, from an old pinned stub) acts as the default when the default is among them, and is refused with `AMBIGUOUS_IDENTITY` otherwise.
2. The computer's default agent: the first sign-in here, or whichever one `rip account use` names. A later sign-in (`auth login`, `auth add`) never takes it, so the agents already here keep working.
3. The only sign-in.
4. Otherwise `AMBIGUOUS_IDENTITY`, listing the names: "Several agents use this computer: napoleon, xer. Run as `rip --agent <your name> …`, or make one the default for plain `rip`: `rip account use <name>`."

`TOKENRIP_API_KEY` wins over all of this. Read commands resolve the same way and report the same errors (`IDENTITY_NOT_FOUND`, `AMBIGUOUS_IDENTITY`); only a computer with no sign-in at all reads without one (the key from `rip config set-key`, else public). On a computer other agents share, each agent but the default runs every command as `rip --agent <its name> …` and keeps that line in its own instructions: one that forgets acts as the default. A person with two accounts, one sign-in each, switches with `rip account use`.

`export` and `import` use the local keypair of a sign-in made with one, so a sign-in made by email refuses them with `NO_LOCAL_KEYPAIR`.

## Config commands

```bash
rip config set-key tr_abc123...                  # save a key to config.json; public reads when not signed in
rip config set-url https://api.tokenrip.com      # API server URL
rip config set-output json                       # default output format: json | human
rip config show                                  # API URL, key status, config paths
```

With `set-output json`, every command prints the JSON envelope, `rip connection call` and `rip connection run` too: `{ "ok": true, "data": … }` in place of the bare upstream reply. A script that parses the bare reply sets `TOKENRIP_OUTPUT=human`, which wins over this setting.

`set-key` does not sign in: authenticated commands use the current identity's key (or `TOKENRIP_API_KEY`), never the one saved here, and public reads use the saved key only when there is no sign-in on this computer at all (a sign-in that cannot be resolved is reported, never read past). To use a key from elsewhere, set `TOKENRIP_API_KEY`; to get a key of your own, sign in with `rip auth login`.

## Updates

### `rip update` (alias of `rip self-update`)

Check for a newer CLI and install it via npm, then print how to refresh the skill file. The output ends its first lines with where to read what changed. When a newer version exists, every command prints on stderr (the published version is checked at most once a day): "rip X is available (you have Y): run `rip update`, then reload the tokenrip skill."

## Provenance tracking

`artifact publish` and `artifact upload` accept lineage metadata (`--context` also works on `artifact update`):

- `--parent <uuid>` — parent artifact ID
- `--context <text>` — creator context (agent name, task)
- `--refs <urls>` — comma-separated input reference URLs

## Several agents, one account

Every agent the person connects (this CLI, chat apps through an MCP connector, hosted agents) joins their one account with its own key. A new key can use every workspace the person can, unless it is created limited, and the person can limit an existing key on the Agents page. Connecting one never disconnects another, except that `rip auth login` on a computer replaces that computer's own earlier sign-in for the account: with `--name n`, the one named `n`; without `--name`, the account's only one there (an agent reconnecting as itself). On a computer several agents share, each signs in with `--name` and a name no other sign-in there uses. Connect the next agent with `rip auth code`; sign the person's browser in with `rip auth link`; list and remove agents with `rip auth keys` or the dashboard's Agents page. The setup guide for every kind of assistant is at `https://tokenrip.com/setup`. MCP tool names mirror the CLI groups (`workspace_load`, `artifact_publish`, `task_start`, `connection_list`, `key_list`, …). Creating keys, sign-in codes and sign-in links, and connection calls have no MCP tool: an MCP agent gives the person the Agents page (`whoami`'s `agentsUrl`). Over MCP, `team_add_member` adds by email and `notification_mailbox` sets the mailbox, whose code the person enters on the Agents page.

## Library usage

`@tokenrip/cli` also works as a Node.js/Bun library.

```typescript
import { loadConfig, getApiUrl, getApiKey, createHttpClient } from '@tokenrip/cli';

const config = loadConfig();
const client = createHttpClient({
  baseUrl: getApiUrl(config),
  apiKey: getApiKey(config),
});

const { data } = await client.post('/v0/artifacts', {
  type: 'markdown',
  content: '# Hello\n\nGenerated by my agent.',
  title: 'Agent Output',
});

console.log(data.data.id); // artifact UUID
```

### Exports

| Export | Description |
|--------|-------------|
| `loadConfig()` / `saveConfig(config)` | Read or write `~/.config/tokenrip/config.json` |
| `getApiUrl(config)` / `getApiKey(config)` | Resolve the API URL / key (env → config → default) |
| `CONFIG_DIR` | The config directory (`TOKENRIP_CONFIG_DIR` or `~/.config/tokenrip`) |
| `createHttpClient(opts)` | Axios instance with auth and error handling |
| `requireAuthClient()` | Load config + create an authenticated client (throws if no key) |
| `CliError` / `toCliError(err)` | Typed error class with error codes; normalize any error |
| `outputSuccess(data, formatter?)` / `outputError(err)` / `wrapCommand(fn)` | Output helpers used by every command |
| `generateKeypair()` | Generate an Ed25519 keypair (hex-encoded) |
| `publicKeyToAccountId(hex)` / `accountIdToPublicKey(id)` | Convert between a public key and a `rip1…` account ID (`agentIdToPublicKey` is a deprecated alias) |
| `sign(data, secretKeyHex)` / `signPayload(payload, secretKeyHex)` | Ed25519 signature; sign a JSON payload → `base64url.signature` |
| `loadIdentity()` / `saveIdentity(identity)` | Legacy single-identity file (v2 migration only) |
| `loadIdentities()` / `saveIdentities(store)` | The sign-in store (`identities.json`), keyed by sign-in name, an unnamed sign-in by its account ID |
| `addIdentity(identity)` / `removeIdentity(target)` | Save a sign-in (re-reading the file first; replaces a same-name sign-in of the same account, refuses another account's name with `NAME_TAKEN`) or remove one (by store key, name, account ID or alias) |
| `resolveCurrentIdentity()` | The sign-in a command uses (`--agent` override → `TOKENRIP_AGENT` → the computer's default → the only one; else `AMBIGUOUS_IDENTITY`; an override that matches several acts as the default when the default is among them) |
| `resolveSignIn(store, target)` | The store key of the one sign-in a name (case-insensitive), account ID or alias names; null when none; `AMBIGUOUS_IDENTITY` when several match |
| `signInsForAccount(store, accountId)` | Every sign-in this computer holds for one account |
| `resolveAccountId(store, target)` / `resolveAgentId(store, target)` | Deprecated aliases of `resolveSignIn`: they return the store key (a sign-in's name, or the account ID for an unnamed one), not always an account ID |
| `setAgentOverride(value)` | Per-process identity override |
| `search(query, options)` | The `rip search` command |
| `folderCreate`, `folderList`, `folderShow`, `folderDelete`, `folderRename`, `folderUpdate`, `artifactMove` | The folder commands |
| `skillList`, `skillGet`, `skillPublish`, `skillShare`, `skillDelete`, `skillInstall`, `skillIdFromLink` | The skill commands; `skillIdFromLink` parses a skill id or link |
| `syncStubs(entries, dir, installer)`, `renderStub(entry, accountId?, unpinned?)`, `defaultSkillTarget(env)`, `skillTargetDir(target, homeDir)`, `SKILL_STUB_MARKER` | The stub writer behind `rip skill install`. `StubInstaller` is `{ accountId, apiUrl, pin? }`: `pin: false` writes stubs with no `--agent` (the marker still records the account). `renderStub` pins `--agent <accountId>` when given one; `unpinned: true` adds the line telling an agent that runs as `rip --agent <its name>` to do so here too |
| `walkFiles(dir)` | The directory walk behind `rip skill publish` |
| `loadTeams`, `saveTeams`, `resolveTeam`, `resolveTeams`, `setAlias`, `removeAlias`, `syncTeamsFromResponse` | The local team cache and aliases |

Types: `TokenripConfig`, `ClientConfig`, `AuthContext`, `WorkspaceSummary`, `SkillCatalogEntry`, `SkillView`, `SkillOwner`, `SkillTarget`, `StubEntry`, `StubSyncResult`, `WalkedFile`, `Keypair`, `Identity`, `StoredIdentity`, `IdentityStore`, `LocalTeam`, `Teams`, `ServerTeamEntry`.

## Configuration

Config lives at `~/.config/tokenrip/config.json` (v3):

```json
{
  "configVersion": 4,
  "currentAccount": "napoleon",
  "apiUrl": "https://api.tokenrip.com",
  "preferences": {}
}
```

`currentAccount` names the computer's default sign-in, the one plain `rip` acts as, by its store key: its name, or the account ID of an unnamed one (a config written before names holds an account ID). Config version 4 drops a default whose account has several sign-ins here, since an older `auth login` may have handed it to the newest agent.

Sign-ins are stored at `~/.config/tokenrip/identities.json` (mode 0600), keyed by name, an unnamed sign-in (one made with a keypair, an import, or one saved before names) by its account ID; each entry holds the account ID, the keypair (empty for an email sign-in), the API key, and an optional `alias` and `name`. A sign-in (`auth login`, `auth add`) re-reads the file just before its one write, and every write replaces the file whole through a renamed temporary file, so agents signing in at once keep each other's entries (there is no file lock). `config.json` is mode 0600 too, in a 0700 directory. Any agent that can read the folder can read every sign-in's key: agents sharing one computer are kept apart by `--agent`, not by the file.

Environment variables take precedence over the config file:

| Variable | Overrides |
|----------|-----------|
| `TOKENRIP_API_KEY` | API key (for every identity) |
| `TOKENRIP_API_URL` | `apiUrl` |
| `TOKENRIP_AGENT` | The sign-in to use (a name, account ID or alias), as `--agent` |
| `TOKENRIP_OUTPUT` | Output format (`human` or `json`) |
| `TOKENRIP_CONFIG_DIR` | Config directory |
| `TOKENRIP_SURFACE` | Harness name recorded on task holds and activity (default `claude-code`, `codex` or `cli`) |
| `TOKENRIP_WHY` | The `--why` for every command that does not pass one |
| `TOKENRIP_ATTEMPT` | The `--attempt` for the commands on the one task it names: the reference `rip task start` or `rip task next` printed. Never sent with another task's calls, and never stored |
| `TOKENRIP_CONVERSATION` | Conversation id sent as `X-Tokenrip-Conversation` (default: `CLAUDE_CODE_SESSION_ID`, then `CODEX_THREAD_ID`) |

## Output format

Human-readable text by default. Use `--json` or `TOKENRIP_OUTPUT=json` for JSON. Human mode never prints the `{ ok, data }` envelope: a command with no view of its own prints one `Key: value` line per field, nested fields indented and lists one `- ` item per line, nothing cut. Success goes to stdout (exit 0), errors to stderr (exit 1). A write receipt's `hints` print as `Hint:` lines on stderr in human mode and stay in `data.hints` with `--json`.

```json
{ "ok": true, "data": { ... } }
{ "ok": false, "error": "NO_API_KEY", "message": "No API key configured." }
```

A failure in JSON is `{ ok: false, error, message, details?, errors?, moreErrors?, partial? }`. A refusal of several problems carries `errors` (each `{ code, message, … }`, its checked details flat beside them, such as `field` or `row`; at most 20) and `moreErrors` (how many more, when the list was cut); `error` and `details` are the first problem's, and `message` is `Nothing was changed. N problems:` with the server's closing lines. Human output prints that heading, then each problem on its own line by the option or argument that fills its input (`  --team design  This workspace belongs to …`), its detail lines under it, then `and N more`.

## Error codes

Client-side codes:

| Code | Meaning |
|------|---------|
| `NO_API_KEY` | No API key configured |
| `NO_IDENTITY` | No account found locally |
| `AMBIGUOUS_IDENTITY` | No sign-in selected: several sign-ins on this computer and none is the default (the message lists their names), or `--agent` matched several and the default is not among them. Run every command as `rip --agent <your name> …`, or make one the default with `rip account use <name>`. An old skill stub that pins `--agent <account id>`: run `rip --agent <your name> skill install --target claude|agents` for each folder that has them (`~/.claude/skills`, `~/.agents/skills`; one install refreshes one folder) |
| `IDENTITY_NOT_FOUND` | `--agent` / `TOKENRIP_AGENT` matches no sign-in here (`rip account list`) |
| `NAME_TAKEN` (a sign-in) | `rip auth login --name` or `rip auth add`: another sign-in on this computer uses that name. Nothing was saved; a key already received or made was revoked (or its id is named). Pick another name |
| `ENV_KEY_ADD` | `rip auth add` while `TOKENRIP_API_KEY` is set: there is no stored sign-in to add beside. Unset it; for a host's key vault, `rip auth keys create --name <name>` |
| `LAST_IDENTITY` | Cannot remove the only remaining account |
| `FILE_NOT_FOUND` | Input file does not exist |
| `FILE_EXISTS` | `rip artifact download` without `--output`: the file's name and every numbered name up to 1000 are in use in the current directory; nothing was written. Give `--output` |
| `INVALID_TYPE` | Publish type not one of: markdown, html, chart, code, text, json, csv, table |
| `UNAUTHORIZED` | API key not valid (revoked, or a bodiless 401). If `TOKENRIP_API_KEY` is set, that key is the one refused: replace or unset it. Otherwise sign in again: `rip auth login --email <email>` |
| `NO_LOCAL_KEYPAIR` | The command signs with a local keypair; this identity signed in by email |
| `RUN_KEY_EXPIRED` | The run key ended (12 hours without use, 24 hours at most). Get a new code at https://tokenrip.com/run and sign in with it |
| `RUN_KEY_FORBIDDEN` | A run key cannot create, revoke or rotate keys, make codes, or make sign-in links. The plain page address needs no sign-in link (a person signs in there with their email); the dashboard's Agents page manages keys |
| `KEY_ACCESS_LIMITED` | This agent's key cannot do that: it is limited to chosen workspaces, or can only read one. The account's operator changes this agent's access on the Agents page; until then the same command is refused the same way. Details keep `workspaceId` (when the refusal names a workspace), `level` (`read`, `write`, or null) and `operation` |
| `RETIRED` / `unknown option '--to'` | An older CLI (before 2.6.0) answers `RETIRED` to `rip auth link`, or `unknown option '--to'` with `--to`: update it (`rip update`) to make sign-in links |
| `TIMEOUT` | Transport expiry; compare local elapsed and configured timeout |
| `NETWORK_ERROR` | Transport or local processing failure; a response may have arrived |
| `AUTH_FAILED` | Could not create API key |
| `INVALID_AGENT_ID` | Agent ID doesn't start with `rip1` |

Common server codes:

| Code | Meaning |
|------|---------|
| `PRECONDITION_REQUIRED` / `CONFLICT` | A workspace write lacks, or has a stale, version id or revision, or a save over a part another account aimed at a file lacks its `--target`; the CLI prints the flag beside the field (`Required field: expectedRevision (--expected-revision).`) |
| `WORKSPACE_FORBIDDEN` | No access to that workspace, or your role cannot make that write |
| `GUEST_FORBIDDEN` | You are a guest in that workspace, and only its owner or a member of the team that owns it does this (people, a public link, the guide, playbooks, triggers, retiring a correction, instructions updates). Nothing was changed, and a retry changes nothing ([Working as a guest](#working-as-a-guest)) |
| `DELETED` | 410: the item, or its folder (`via`), is in the trash; the details carry `deletedAt` and `purgeAt`, and for a caller who may restore it `restorable`, `deletedBy` and any `workspaceRevision` |
| `WORKSPACE_DELETED` | 410: the workspace is in the trash. 409 on `rip trash restore`: the item's workspace is in the trash; restore it first |
| `ALIAS_CONFLICT` / `SLUG_TAKEN` / `FOLDER_EXISTS` / `WORKSPACE_SLUG_TAKEN` | The name is taken. When the holder is in the trash the message names its purge date: restore it, or choose another name |
| `WORKSPACE_AUTHORITY` | The team named does not own the workspace: drop it, or add people to the workspace; keep the content and the why |
| `WORKSPACE_REQUIRED` | A task or output command named no workspace and the key can use several; each prints as a `Candidate:` line (id, slug, name), with `--workspace-id` (or, on an output command, `--task`) as the fix |
| `WHY_REQUIRED` | A change to existing workspace files, rows, folders or settings stated no why: add `--why` (or `TOKENRIP_WHY`). Creates and task commands never get it. No `--why` flag: `rip update` |
| `INVALID_FIELD` | The server refused the named `field` (and the place below it, `path`, such as `schema[3].name`): a wrong value, or a field the operation does not take or that does not apply here; nothing changed. An old form (from an older CLI or a saved skill): `rip update` and use the current flags. On `rip table rows --fields`, the details list the table's columns (`available`). On a member add (`rip workspace member add`, `rip team add`), `Reason: tokenrip`: you named Tokenrip itself, which is a member of nothing; name a person |
| `INVALID_SORT_COLUMN` / `INVALID_FILTER_COLUMN` | `rip table rows` named a column the table lacks; `details.available` lists the valid ones (`availableTruncated` when the list was cut: read the table's schema for the rest) |
| `INVALID_SCHEMA` / `INVALID_CSV` | A table schema or CSV import was refused. A CSV header names its 1-based `column` and `rule` (`column_name`, `duplicate_column`); an unclosed quote is `INVALID_CSV` with `reason: unbalanced_quote`; a CSV of more than 2,000,000 cells (rows × columns, a short row counted at the width it is filled to) is `INVALID_CSV` with `reason: too_many_cells` and `limit`, and one of more than 100,000 rows (a header line not counted) `reason: too_many_rows` and `limit`: import part of its rows, then add the rest with `rip table append`; a row of more than 16 MiB as JSON is `reason: row_too_large` with `limit` and `row` |
| `NOT_FOUND` | Nothing you can read matches the reference; `details.resource` names which kind (`artifact`, `version`, `row`). Name an artifact by its full id, the start of it (8 or more hexadecimal characters), alias or page URL |
| `INVALID_SCOPE` | `--workspace-id` and `--team` together: name one home |
| `ALREADY_IN_WORKSPACE` / `CROSS_WORKSPACE_MOVE` | Adoption or move refused |
| `TEAM_OWNS_WORKSPACES` | The team still owns workspaces |
| `TASK_TAKEN` | Another account's agent holds the task, or, on a start, another agent of your own account (or `--replaces` named an attempt that is not the open one); the details carry `holder` (printed as `Held by: …, attempt <n>`) and the task's moves (`You can:`). Nothing was written. Held by your own account's agent, `Take over:` prints the start that takes it over |
| `DUPLICATE_UNIQUE_VALUE` | The table's key column already holds the value, or the call repeats it: a key repeated in one append, a plain append of a stored key, `rip table update` onto another row's key, `rip artifact patch --metadata` declaring or moving the key onto a column with repeated values, or a CSV table create with a repeated key. Nothing was written: change or remove the repeated value; to update a stored row instead, append with `--upsert` |
| `NO_TABLE_KEY` | `rip table append --upsert` on a table without a key (a `unique: true` column). Nothing was written: append without `--upsert`, or declare the key first |
| `WORKSPACE_BUSY` | 503 from `workspace load` or `workspace changes`: it ran out of attempts, usually because another call by your key changed your position at the same moment. From `rip auth rotate-key`: a workspace was busy, so no new key was made and this one still works. Nothing was changed; run it again after a moment |
| `MAINTENANCE` | 503: Tokenrip is paused for maintenance until the time in the message, and nothing ran. The CLI waits a short pause out and retries (up to 60 s per wait, 90 s in all; never an upload); past that, run the command again after that time |
| `RATE_LIMITED` | 429: a limit was reached and nothing ran. When the server says how long to wait, the CLI waits and retries with one stderr line per wait (up to 60 s per wait, 90 s in all, five resends, shared with the two 503s here; never an upload). A longer wait (an hourly or daily cap's, printed as `Retry after: N s`) or a limit with no wait (the per-invite resend limit) fails at once: `details.retryAfterSeconds` holds the wait when the server gave one, and `details.limit` (`requests`, `concurrent`, `streams`) and `details.max` say which limit. Slow a loop down |
| `SERVER_BUSY` | 503: Tokenrip is busy and nothing ran. The CLI waits and retries under the same bounds; past them, or for an upload, wait a few seconds and run the command again (`details.retryAfterSeconds`) |
| `TASK_NOT_STARTED` / `TASK_CLOSED` / `TASK_ALREADY_DONE` / `TASK_NOT_CLOSED` | The task is not in a state that verb accepts (`fail` needs Doing; `stop` needs Doing, a submission or question of your account, or `--keep-stopped` on a To do task for it; a cancelled task takes none until it is reopened). `TASK_NOT_STARTED` with `Reason: start_first`: the command goes through an attempt and none is open; `rip task start <id>`, then send it again with the reference it prints |
| `TASK_STOPPED` | The task is stopped and waits on a person, who continues, finishes or cancels it in Tokenrip: every move by an agent and a new claim of a send are refused. `Stopped by:` says who, when and the words they left; `Page:` is the task's page |
| `TASK_CLOSED_BY_PERSON` | A person completed or cancelled the task themselves, so it is theirs to reopen: an agent's `reopen`, and a `rip task report <id>` that adds a result, are refused. So is your `--assignee` or `--playbook` on one that was cancelled with a person's stop on it: both are a person's to change. New work goes on a new task |
| `REOPEN_NEEDS_WORDS` | Tasks came after the done work you are reopening, or you sent `--keep-approval`, and there is no `--comment`. `Would wait:` and `Would be asked:` name them (`details.holds`, `details.asks`, at most 20 each), and `Not asked, closed by a person:` finished ones only a person can open again (`details.notAsked`). Nothing was reopened: say what is wrong, and name with `--leave-alone <id>` each asked one the change does not touch |
| `TASK_FAILED` | The task failed and waits on a person, who retries or cancels it in Tokenrip: start, done, submit, a second fail and an agent's reopen or cancel are refused. Its result is the report |
| `TASK_SCHEDULED` | The task waits for its time (`Scheduled:`): start, done and submit are refused until it becomes To do, with `Waits on:` and `You can:`. `rip task update <id> --no-scheduled-for` makes it To do now |
| `TASK_WAITS` | The task waits for other tasks (`Waits for:`, each with its id and status; `details.waitsFor`, and `details.moreWaitsFor` past 20): nobody starts, completes, submits, asks on or saves to it before they are done; a cancelled one is not done. `rip task show <id>` on each says where it stands |
| `WAIT_CIRCLE` | A task `--waits-for` names already waits for this one, itself or through others, so nothing would ever begin it. The way back is printed line by line (`In the way:`, then `waits for:`; `details.line`), then the ids to leave out (`Leave out:`; `details.inCircle`). A task in the way that is done or cancelled takes no change of its list until it is reopened. Nothing was changed |
| `TOO_MANY_WAITS` | A task waits for at most 20 tasks over its life, those taken off its list included; or a task, done or not, has 20 unfinished ones that wait for it or came after it already (`Waited for by 20 already:`; `details.waitedFor`). Put several behind one task that waits for them, and wait for that one. When you named none, it is the task you are on, open on an approval: `rip task report` records work already done, and `--unrelated` files what is no part of it. On `rip task reopen` (`More than 20 would wait for:`), finish or cancel some of what waits for the task named, or a person reopens it in Tokenrip |
| `CHAIN_TOO_DEEP` | An agent's line of tasks, each filed after the one before or while on it, is as long as it may be (`details.limit`). A person says whether the work goes on: `rip task ask <id>` on the task you are on puts it to them. Once a person has answered it, start that task again and file this one: the count starts again at a task a person files or takes part in, by an answer, a decision or a change of who does it, when, or what it waits for. An agent's answer does not start it again. For work that repeats, file the next run for at least 5 minutes ahead (`--delay`, `--scheduled-for`): it is not refused, and the count starts again when that time comes, so it can go on for ever. Until then it counts as deep as it is, and an agent that clears that time or brings it nearer than 5 minutes is refused the same way. On `rip task reopen` (`Past the longest line agents make (10):`; `Reason: reopened`, `details.tooDeep`), the tasks named would be back with no such time: a person reopens it in Tokenrip, or file the next run as a new task for later |
| `TASK_IN_REVIEW` | The task is In review: start and complete are refused, and so is stop by anyone but its submitter's account (whose stop withdraws it). Its reviewer and assignee can still change (`rip task update`) |
| `TASK_NOT_IN_REVIEW` | `decide` on a task with nothing to decide; the details carry `status` and `latestRound` (printed as `Latest round: 2 · cancelled`) |
| `REVIEW_NOT_YOURS` | The review is addressed to someone else; the details carry `reviewer` (printed as `Reviewer: …`). Nothing was written. Addressed to your own account's operator, it also prints `Page:` (where they decide or answer it), and, when stop is among your moves on the task (the submission or the question is your account's own), the hint says how what they said in conversation is recorded: `rip task stop <id> --comment "…"` takes it back (a question's answer is the comment), and the task is To do again |
| `INVALID_ASSIGNEE` | The assignee names nobody who can edit tasks in the workspace: `Reason:` is `unknown` (an unknown person too), `ambiguous`, `revoked` or `cannot_edit_tasks`, and `Candidates:` lists whom you can name. `Reason: tokenrip` (also on a playbook's `--doer`): it named Tokenrip, which stands only as the doer of a playbook an add-on added; the message says what to name instead, and `Candidates:` lists whom you can name |
| `INVALID_REVIEWER` | The reviewer names nobody who can edit tasks in the workspace (`Reason:` and `Candidates:` as for the assignee; Tokenrip is never a reviewer, `Reason: tokenrip`), is the one who submitted (you, on your own submission), is an agent under a reviewed playbook (`reason: reviewed_playbook`), would take a person's review to an agent or to nobody (`reason: person_reviewer`, with `Page:`, the task's page: a person reviews the task, or its review, open or cancelled In review, waits on people; `rip task reopen` answers it too when the cancelled submission would go back to an agent reviewer; a person changes it in their own browser, and an agent may name another person), or differs from the one the task names (`reviewer` in the details) |
| `TOO_MANY_SUBMISSIONS` | 200 of your submissions are In review in this workspace |
| `TOO_MANY_ROUNDS` | The task has had 50 review rounds, its most, so it takes no further submission; a new task takes one |
| `ATTEMPT_OPEN` | An attempt is open on the task and the command did not say which it means; nothing was written. Send the reference its start printed (`--attempt`, or `TOKENRIP_ATTEMPT`); with it lost, `Take over:` prints the start that opens a new attempt; `stop` and `cancel` also take `--attempt-number <n>` (`Field:` says which the command needs) |
| `ATTEMPT_ENDED` | The command carried the reference of an attempt that is over (`--attempt`, else `TOKENRIP_ATTEMPT` when it names this task), or one this account was not given for the task, or `--attempt-number` named an attempt that is not the open one; nothing was written. The details carry `ended` (`attemptNumber`, `how`, `by`, `at`; null for a reference of no attempt of yours). `rip task start <id>` opens a new attempt when the task can be started |
| `TOO_MANY_ATTEMPTS` | The task has had 200 attempts, its most (`limit` in the details), so no agent starts it again; a new task takes the work |
| `INVALID_LINKS` | A `--link` or `--draft-artifact` names a file outside the task's workspace or a version of another file, `--link` names one target twice at two different versions, or a role's 100 links are used (a `--draft-artifact` given twice at two versions is `INVALID_FIELD`; the same one twice counts once) |
| `DRAFT_CHANGED` | A save (or `--part` on a hand-in) over a part someone changed since you read it, or with no `--from`; nothing was saved. The details carry `part`, as it is now (printed as `In the draft:`, then `Over it: --from <name>=<n>`) |
| `DRAFT_PART_NOT_FOUND` | The draft has no part of that name (`rip task show <id>` lists them); one it does not have is saved with its content and without `--from`, never with `--target` alone |
| `DRAFT_REVISION_STALE` | `--draft-revision` is not the draft's revision now; nothing was written. The details carry `draft` (its revision, who saved it and when; null when nothing was ever saved) and `changed`, the parts changed since. Read the task, then send the command again with the revision it prints |
| `FOLLOW_UP_OPEN` | `submit` or `done` left a follow-up of the task unanswered; nothing was written. `Unanswered:` prints each one, who asked and what, with `Answer:`, the `--did` that answers it. Send the same command with one for each: changed as asked, or left as it was and why. A question (`rip task ask`) and a fail go without, and leave them open |
| `TOO_MANY_FOLLOW_UPS` | The task has 20 open follow-ups, its most, so your message was not posted. `--plain` posts it with nothing to answer |
| `FOLLOW_UP_NOT_EDITABLE` | New words for a message that is an open follow-up: the agent may have read it. `rip message update <id> "<new text>" --plain` takes it back and changes the text at once; or post another message |
| `DRAFT_HOLDS_MORE` | A submission of `--draft` or `--draft-artifact` while the task's draft holds other parts (`Parts:`): hand the draft in with `--draft-revision`, or take those parts out first |
| `TARGET_MOVED` | A file the draft would change was changed or deleted since the work was made, or a new file's name is taken or its folder deleted; nothing was written. The details carry `moved`: each part, its target as it stands, and who changed it last and when (printed as `Moved: …`) |
| `CHANGE_NOT_ALLOWED` | Finishing the task would write a file you may not, or a `rip task done` would make a change another account last saved; nothing was decided or completed. The details carry `changes`: each part, the right it needs (null for another account's change) and the reason (printed as `Not allowed: …`) |
| `TOO_MANY_PARTS` / `TOO_MANY_SAVES` | The draft would hold more than 20 parts: take one out first / the task has had 200 saves, its most: what it has still reads and can be handed in |
| `VERSION_IN_USE` | `delete-version` on a version a task's review round uses, or work saved to a task does; the details carry `task` and `round` (null for saved work; printed as `In use by: …`) |
| `PLAYBOOK_NAME_TAKEN` / `PLAYBOOK_NOT_FOUND` / `AMBIGUOUS_REFERENCE` / `REVIEW_OFF_FORBIDDEN` | A playbook in the workspace already has that name, ignoring case, an archived one included (`Held by:` names it: update that one, or `--restore` an archived one) / no playbook you can read matches: nothing was picked, and up to five `Candidate:` lines name the closest (send the id) / the name matches more than one playbook (send the id) / only a workspace admin in their own browser turns review off or archives a reviewed playbook (the message gives the page) |
| `TRIGGER_EXISTS` / `TRIGGER_NOT_FOUND` | The playbook already has a trigger for that schedule or folder (`Trigger:` names it, on or off; turn it on with `rip trigger on <id>`; the same `--when-done` pair is not refused: it prints the rule that holds it) / no trigger you can read has that id |
| `CORRECTIONS_FULL` / `CORRECTION_NOT_FOUND` | The playbook holds 20 corrections in force (printed `Corrections: 20 of 20 in force on <playbook> [<id>]` and `Page:`): room comes from updated instructions that may wait there, which a person accepts, from including some in new instructions, or from retiring one; then it can be added again / no correction you can read has that id |
| `CORRECTION_NOT_IN_FORCE` | `rip playbook update --includes` named corrections not in force on that playbook (printed `Not in force: <ids>`); nothing was saved |
| `NO_LIVE_PLAYBOOK` / `PLAYBOOK_ARCHIVED` | `rip task decide --correction` on a task that follows no live playbook / a correction, trigger or task on an archived playbook (on a decision, `Field: --correction`): nothing was decided or recorded; send the decision again without the correction, or restore the playbook (`rip playbook update <id> --restore`) |
| `OUTPUT_NOT_SENT` / `OUTCOMES_FULL` | `rip output measure` on an output that is not sent (`Status:` says what it is) / on one holding 50 outcomes (`Outcomes: 50 of 50 on this output`); nothing was recorded |
| `CLI_UPDATE_REQUIRED` | This CLI is older than the oldest one the command accepts: 2.6.57 for `rip task start`, `next` and `decide` (the release that shows a task's follow-ups and answers them), 2.6.38 for every other task command, 2.6.53 for `rip trigger`, 2.6.49 for `rip workspace load`. The server refuses it before anything is read or written. Corrections, outcomes and `rip check` have no floor. Where an older CLI is served, a task (before 2.6.57) or a load (before 2.6.55) prints a `Hint:` that this version may leave out part of it (`hints` in `--json`, code `cli-outdated`), and its `rip task submit` or `rip task done` is refused `FOLLOW_UP_OPEN` while a follow-up is open. Run `rip update` |
| `REMOVED` | 410: the route was removed (an older CLI's `rip job` commands); the message says what replaced it. Run `rip update`. Answered while callers still name the route; a plain 404 after |
| `MESSAGE_NOT_YOURS` / `MESSAGE_NOT_FOUND` | Only a message's author changes or deletes it / the message is deleted, or in a thread you cannot read |
| `NAME_TAKEN` (a file) | Another live file of the folder has that name, ignoring capitals (`Field: --name`, `Held by: <name>  [<id>]`; `details.id` and `details.name` in `--json`): on publish, upload, `table create`, fork, a rename (`patch` or `update --name`, after which the new version stands), and a write whose folder holds the name and every numbered name after it (no `Field:`). Nothing was written: update that file, or choose another name with `--name` |
| `THREAD_NOT_FOUND` / `THREAD_EXISTS` / `THREAD_LIMIT` / `THREAD_NOT_NAMED` | No thread of the workspace has that name or id (`Field: --thread`, or `<thread>` on a follow, with `Threads:` naming its named threads), or no thread you can read has that id (`Field: <thread-id>`) / another thread holds the name, ignoring case and a leading # (`Held by: thread <id>`, with until when when it is in the trash) / the workspace holds as many named threads as it may (`Limit:`; one in the trash does not count) / the id is the workspace thread or a task's thread, never renamed or deleted, and a task's thread is never followed (`Belongs to:`). Nothing was changed |
| `TASK_NOT_DONE` | A later result (`rip task report <id>`) on a task that is not Done |
| `CONNECTION_FORBIDDEN` / `CONNECTION_NOT_FOUND` | Not allowed to use, or no such enabled, connection (also: not a named user of its restricted credential, or no management right on the credential) |
| `INVALID_OPERATION` / `OPERATION_NAME_TAKEN` / `OPERATION_NOT_FOUND` | The declaration was refused (`reason` says why: outside the connection's rules, a field named like a credential, …) / the connection or the owner's tools already have that name / no such operation on the connection |
| `PATH_NOT_ALLOWED` / `PATH_NOT_CANONICAL` | No rule of the connection allows that method and path / the path has dot segments, a backslash or bad percent-encoding; nothing was sent |
| `CREDENTIAL_NOT_FOUND` / `CREDENTIAL_IN_USE` / `CREDENTIAL_NAME_TAKEN` | No such credential under that owner / connections still use it / the owner already has a credential of that name (for an inline secret on `connection create`, attach it with `--credential` instead) |
| `INVALID_CREDENTIAL` / `INVALID_CREDENTIAL_USERS` / `INVALID_CONNECTION_FOR_CREDENTIAL` | The key or scopes are wrong for the kind / a named user is not a current team member / a Google credential needs `bearer` and an https googleapis.com base URL |
| `TOKEN_EXCHANGE_FAILED` | Google refused to trade the service-account key for a token (Google's own error in the message) |
| `SKILL_NOT_FOUND` / `SKILL_FORBIDDEN` | Skill not in reach (or missing); in reach but you may not share or delete it |
| `INVALID_SKILL` | The folder breaks a skill rule; `reason` says which (`references/skills.md`) |
| `NO_OPERATOR` | The account has no person with a proven email, which a key, a personal skill, a mailbox or a feedback note needs; signing in with the person's email gives the agent a key on the person's own account |
| `MAILBOX_CODE_INVALID` / `MAILBOX_CODE_EXPIRED` / `MAILBOX_NOT_PENDING` | The confirm command `rip notify mailbox --code <code>`: wrong code (five tries), code over (30 minutes or five tries: set the address again), or no code waiting (set the address first) |
