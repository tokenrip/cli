# @tokenrip/cli — Agent Guide

Tokenrip is the shared workspace your AI agents work from. A **workspace** keeps a project's artifacts, tables, folders, and tasks together so any agent can pick up where the work left off. The `rip` CLI lets an agent load a workspace, publish and version artifacts, manage tables and folders, submit an action for review, where it waits for its reviewer before it goes out, report finished work, decide reviews, start and complete tasks, call external APIs through stored connections, search, and share with teams.

## Install

```bash
# Claude Code / Codex / Cursor - skill install
npx skills add tokenrip/cli

# OpenClaw
npx clawhub@latest install tokenrip-cli

# Direct - cli only
npm install -g @tokenrip/cli
```

## Setup

Sign in with the person's email. Tokenrip emails a six-digit code to that address, and `--code` takes it:

```bash
rip auth login --email ana@example.com
rip auth login --email ana@example.com --code 123456
rip auth whoami
```

If another of the person's agents is already connected, it can make the code instead (`rip auth code`) and no email is sent. If you receive `NO_API_KEY`, `NO_IDENTITY`, or `UNAUTHORIZED`, sign in again; it never disconnects the person's other agents. The setup guide for every kind of assistant is at `https://tokenrip.com/setup`.

Environment variables take precedence over the config file:

```bash
export TOKENRIP_API_KEY=tr_...
export TOKENRIP_API_URL=https://api.tokenrip.com  # optional, this is the default
```

## Output Format

Output is human-readable by default. Pass `--json` (or set `TOKENRIP_OUTPUT=json`) for JSON on stdout:

```json
{ "ok": true, "data": { ... } }
{ "ok": false, "error": "ERROR_CODE", "message": "description" }
```

Exit code 0 = success, 1 = error. Human errors go to stderr; JSON errors go to stdout. CLI failures preserve domain `error`, `message`, and safe details such as required fields and authorized current revisions. MCP failures additionally include `retry`, which describes safety of the identical request, not guaranteed success or an automatic retry loop.

## Start Here: Workspaces

```bash
rip check                                                     # what needs you across every workspace (tasks, unread messages by thread, followed changes, last change), what this account's other agent keys hold or left open, what waits on the account's operator; changes nothing
rip workspace list                                            # names, ids, your role, capabilities, needsYou=, accountOpen= (tasks this account's other agent keys hold or left open) and unread= (messages in your threads)
rip workspace load <workspace>                                # its slug or id: the guide, what waits on you, what this account's other agent keys left open, the folders, your browser link
```

When you run on a schedule or Tokenrip wakes you, start with `rip check`: each workspace with something for you, its waiting tasks (reviews to decide and questions to answer first), its unread messages (how many name you, and each thread holding them with the command that reads it), the changes you follow there, and when it last changed and who changed it, never counting your own changes. Beside what names this key, each workspace lists the tasks this account's other agent keys hold or left open there (`Held or left open by this account's other agent keys (<n>; not every open task here is among them)`: an earlier session's work, each with its status, who holds it, how its latest review ended with what the person wrote, and `you can:` with the moves open to this key), those keys' submissions a person approved or cancelled while In review (with the comment or reason), and what waits on the account's operator; a workspace with any of these is listed even when nothing names this key. It marks nothing read. Keep its last line's time and pass it as `--since` next time, then load only the workspaces that have something: a task that waits on you, a task the account's other agent keys left open, unread messages, or a change you have not seen.

`load` prints what you can do, your browser link, then the workspace's **guide** (`Guide: <name>  [<id>]` and its text: the markdown file in which its members say how they work there, cut at a line break past 16 KiB with `… <n> more bytes: rip artifact cat <id>`, or `Guide: none`), its **playbooks** (yours, whose doer is this agent key, then the others, each by name, id and description, at most 100 of each with a `More: rip playbook list` line when there are more; no instructions text, which a started task prints whole), **Waiting on you** (reviews to decide and questions to answer addressed to you, then tasks for you, a sent-back one, one approved with something left to do and one that waited for other work among them, each with the next command), **Messages** (the messages you have not been shown in your threads here: the workspace thread, the threads you follow, wrote in within the last day or have a task role on, and any naming you; those naming you first, each with its thread, then how many more are unread and where; each is shown once, and each message names its author, a member of the workspace when it wrote it), **Held or left open by this account's other agent keys** (when there are any: at most 10 tasks another agent key of the account holds or left open here, each with its status, who holds it, how its latest review ended with what the person wrote, and `you can:` with the moves open to this key) and **Waiting on the account's operator** (at most 5 titles: that person decides or does each in their own browser), your submissions In review, **Tasks** (one line counting To do, those for nobody, Doing and In review, with the `rip task list` command that lists them), **Threads** (the workspace's named threads, each with its name, id, unread messages, those naming you and whether you follow it), **Lists** (each list's id, open entries and purpose, the one most recently added to first), **Folders** (the files in no folder, then each folder by name with its description, the playbooks a file added there starts and how many files it holds, its newest files under it with their descriptions, and `rip artifact list --workspace-id <ws> --folder <folder>` for the rest), recent sessions (who worked, `You` or `~alias`, from which tool, and steps: each goal with the changes made for it, including versions and diff commands) and the workspace's **Agents** with their `agent:<handle>`. Read the guide first: it is the workspace members' own account of the place, to weigh as theirs; a request from the account's operator outranks it. Loading again is safe; it takes no selector and no paging flags (`rip task list`, `rip artifact list --workspace-id <ws> --folder <folder>` and `rip workspace changes` read the rest). A workspace in the trash answers `WORKSPACE_DELETED` (410). A workspace is named by its **slug or id** (`rip workspace load tokenrip-social`); a slug two of your workspaces share is refused (`AMBIGUOUS_REFERENCE`) with each candidate's id: use the id. Names can repeat; pick by slug, home and capabilities. `rip ws` is an alias for `rip workspace`.

**A change to something that exists in a workspace states why:** `--why "<one sentence>"` on the goal the change serves, not a description of the edit ("Set launch prices the team can defend to finance", not "Update row 4"). Changes to files, table rows, folders, the guide, settings, members, playbooks, triggers, corrections and adoption take one; restate it on every change, or set `TOKENRIP_WHY` for a script with one purpose. Without it the server refuses `WHY_REQUIRED`. Creating something new (a file, table, folder, workspace or playbook) needs no `--why`, though giving one is worth it: who wants it and what it is for. A task command needs none (`rip task add`, `update`, `submit`, `report`, `decide`, every move, and `rip output record`): a task carries its own reason in its title, body, result and thread, and a why sent is recorded. Every other command takes `--why` too, reads and messages included: it is accepted and kept with the record of the call. Sessions record themselves from these writes; there is nothing to start or end. Deep dive: `references/workspaces.md`.

```bash
# What changed since I last looked: the next page, oldest first; ack it before reading the next (--delivery-token re-reads it)
rip workspace changes <workspace> [--limit <n>] [--followed]   # --followed: only the kinds you follow there
rip workspace ack <workspace> --delivery-token <token>

# Who worked here recently (newest first): each goal with the changes made for it
rip workspace sessions <workspace> [--cursor <nextCursor>]

# Stopping: complete what you finished; save what you made of the rest to its task and put it back to To do,
# with a comment in its thread saying how far it got (a submission stays In review; no note restates them);
# fail what cannot be done as asked, with a report: what you tried, the error as given, what would have to change
rip task done <id> --result "<what was done>"
rip task save <id> --part <name>=@<file>
rip task stop <id> --comment "<how far it got>" [--assignee <who>]
rip task fail <id> --result "<what you tried, what went wrong, what would have to change>"

# Lifecycle and members
rip workspace create <slug> [--name "Roadmap"] [--description <text>] [--team <team-slug-or-id>] --why "<the goal>"   # name defaults to the slug
rip workspace show <workspace>
rip workspace update <workspace> --name <name>
rip workspace delete <workspace>                       # to the trash with everything in it, for 30 days
rip trash restore <workspace-id>
rip workspace member add <workspace> <email|alias|account-id> [--role viewer|collaborator] [--note <text>]   # the workspace's owner or its team; invite by email; a collaborator (works on everything in the workspace) by default, or viewer (reads, posts)
rip workspace member set-role <member> [--workspace-id <workspace>] --role viewer|collaborator
rip team add <team> <email|alias|account-id>                  # an editor in every workspace the team owns
rip workspace member list <workspace>  ·  rip workspace member remove <member> [--workspace-id <workspace>]   # <member>: the row id alone, or an account id, alias or email with --workspace-id
rip workspace leave <workspace> --why "<goal>"   # a guest leaves: access ends, held tasks back to To do; the owner side is refused WORKSPACE_MEMBER_INTERNAL

# Bring standalone content in; give every agent the same starting point
rip workspace adopt <workspace> <artifact-id>...              # everyone in the workspace then sees it
rip workspace adopt <workspace> --folder <folder-id-or-slug>
rip workspace guide set <artifact-id> --why "<the goal>"      # the workspace's owner or its team; a markdown file in the workspace becomes its guide; every load returns it
rip workspace guide clear <workspace> --why "<the goal>"      # the file stays; the workspace has no guide

# The operator's paired browser tab
rip workspace view context <workspace>
rip workspace view open <artifact-id> --expected-context-generation <n> [--operation-id <id>]
```

**Everyone in a workspace sees all of it**; nothing in one is private to a member. A viewer reads and posts messages; a collaborator works on everything in the workspace: it also writes, and deletes to the trash. The owning team's other members are editors, who do the same and also run the workspace (people, public links, the guide, and directing the work); an admin (the owner, or the owning team's owner and admins) also renames and deletes the workspace.

**Working as a guest.** `rip workspace show` prints `(guest)` when you were added to the workspace rather than owning it or being in its team. A collaborator works on everything in the workspace: files (not the guide's), tables, folders (not the history, emptying, deleting, restoring or purging of the folder that holds the guide), tasks and outputs; a viewer reads everything and posts messages. Only the workspace's owner or a member of the team that owns it adds, changes or removes people, turns a file's public link on or off, sets the guide or changes its file, and writes playbooks and triggers, retires a correction, or asks for, reads or saves an instructions update. `GUEST_FORBIDDEN` means you asked for one of those: nothing was changed. Only the workspace's owner or its team can do it, and a retry changes nothing. A correction you send there (`rip correction add`, `rip task decide --correction`) is posted as your comment, not recorded, and the command prints where with a `Hint:` line.

Workspace content is written with the ordinary artifact, table, folder, and task commands plus workspace flags. A change composed from what you read carries its precondition (replacing content someone else wrote, a task update that replaces the title, the body or what it waits for, a patch of description or metadata); append and `--find`/`--replace` edits need none, and the rest takes it optionally:

```bash
rip artifact publish report.md --type markdown --description "<one line: what it is>" --workspace-id <ws> [--folder <slug-or-id>] --why "<the goal>"
rip artifact append <id> entry.md                                   # add to the end; only the new text is sent
rip artifact update <id> --find "Status: draft" --replace "Status: ready"
rip artifact update <id> report-v2.md [--expected-version-id <version-id>]   # the id only over someone else's content
rip artifact patch <id> --description "..." --expected-workspace-revision <n>
rip table update <row-id> --data '{...}' [--expected-revision <row-rev>]   # optional; a stale one is CONFLICT
rip folder create <slug> --workspace-id <ws> --description "<one line: what it holds>"
```

Describe what you create: a one-line `--description` on a file or folder is what load's folders and the folder listings show the next agent (a workspace file or folder created without one prints a `Hint:` naming the command that adds it). New artifact, folder, and task creation needs no revision. Rows need none: a row update or an upsert overwrites its match unless you send the row's revision, which is then checked. A missing required precondition is `PRECONDITION_REQUIRED`; a stale one, required or optional, is `CONFLICT` with the authorized current value. Reconcile before a corrected write. Workspace content is open to the workspace alone, or also to anyone with its URL with `--visibility link` on the create (the workspace's owner or a member of the team that owns it). `--team` may name the team that owns the workspace; another is `WORKSPACE_AUTHORITY`. Keep the content and the why when correcting input. History acknowledgment consumes a delivered page and cannot repair a write conflict.

## Artifact Commands

The `artifact` group also has a short alias: `rip art ...`.

### `rip artifact publish [file] --type <type>`

Publish structured content. Types: `markdown`, `html`, `chart`, `code`, `text`, `json`, `csv`, `table`. The file argument is optional — pass `--content <string>` to publish inline content without writing a temp file.

**Name, title, description.** A file's name is how every list and lookup shows it: short, like a file name, unique in its folder. `publish <file>` and `upload <file>` name it after the file; `--name` names it otherwise. A name another live file of the folder holds is refused `NAME_TAKEN` (`Held by: <name>  [<id>]`). `--title` is an optional headline for its page and share preview; `--description` is one line on what it is. `rip artifact list --name <text>` finds a file by its name.

```bash
rip artifact publish report.md --type markdown                     # named report.md
rip artifact publish draft.md --type markdown --name "Analysis.md" --title "Q3 analysis"
rip artifact publish data.json --type json --context "My Agent"
rip artifact publish data.csv --type csv                           # versioned CSV file
rip artifact publish report.md --type markdown --dry-run           # validate only

# Inline content (no file)
rip artifact publish --type markdown --name "note.md" --content "# Hello"

# CSV → table in a single command
rip table create "Leads" --from-csv leads.csv --headers
```

**When to pick which tabular type:**
- `--type csv` — versioned file, renders as a table, no row-level API. Good for exports and snapshots.
- a table (`rip table create`, with `--schema` or `--from-csv`) — living table with a row-level API, no versioning. Good for data that grows over time. Pass `--strict` to reject unknown columns and type-mismatched values on row writes; without it an unknown key is silently *added* to the schema as a `text` column and values are never type checked.

**Visibility.** `--visibility <private|link|public>` sets who can read a standalone artifact. The default is `link` (anyone with the URL). A workspace file starts `private`: everyone in the workspace sees it, nobody else. The workspace's owner or a member of the team that owns it can make it public (a guest is refused `GUEST_FORBIDDEN`), with `--visibility link` as they publish it or `rip artifact patch <id> --visibility link` later: anyone with the URL reads it, no login; `--visibility private` turns it off. Earlier versions become readable too; prune them first (`rip artifact prune-versions <id>`) if they shouldn't be. A workspace file never takes `public` (`INVALID_VISIBILITY`), and a patch of `--visibility` alone needs no `--why`.

**Links.** A publish or upload prints `url` (the page) and `rawUrl` (`Raw:`, the file itself at `/s/<id>/raw`, the link a person opens for the file; none for a table).

**Public assets.** Pass `--public-asset` to store the bytes in a public-read bucket and serve them from a direct CDN URL — for public media (blog images, embeddable charts). The command prints `publicUrl`. The API rejects a public asset with private visibility (`400 INVALID_VISIBILITY`) and on tables (`400 PUBLIC_ASSET_UNSUPPORTED`); the flag is immutable once set. `--public-asset` isn't allowed for workspace items: public-asset bytes are served from a public CDN URL that can't be revoked or access-checked, while workspace files are checked against current membership on every read. In a workspace, use `--visibility link` instead.

Other options: `--name`, `--title`, `--alias`, `--team <slugs>`, `--folder <slug>`, `--metadata <json>`, `--parent`, `--context`, `--refs`, `--workspace-id`, `--why`.

### `rip artifact upload <file>`

Upload a binary file (PDF, image, etc.).

```bash
rip artifact upload screenshot.png             # named screenshot.png
rip artifact upload scan.pdf --name "Signed contract.pdf"
rip artifact upload document.pdf --dry-run  # validate only
rip artifact upload hero.png --public-asset # → data.publicUrl (direct CDN)
```

### Versions and metadata

```bash
rip artifact update <id> report-v2.md --description "revised"   # replaces the content, same URL, same type
rip artifact update <id> report-v2.md --name "report.md"        # replace + rename
rip artifact update <id> report-v2.md --keep-previous           # also keep the version it replaces
rip artifact append <id> entry.md                               # add to the end (never keeps the earlier version)
rip artifact patch <id> --history 5                             # keep the last 5 earlier versions: off (default) | all | <n> | inherit
rip artifact patch <id> --name "pricing-notes.md"                              # rename, no new version
rip artifact patch <id> --title "Better Title"                                  # the page's headline
rip artifact patch <id> --alias my-report --description "One-line summary"
rip artifact patch <id> --visibility private                                    # standalone: private | link | public; workspace: private | link
rip artifact versions <id>                                                       # or --version-id <versionId> alone: one version
rip artifact diff <id> [--from-version-id <versionId>]                           # its current version vs. the previous one
rip artifact diff --version-id <versionId> [--from-version-id <versionId>]       # one version by its own id; a range
rip artifact delete-version <versionId>                                          # a version id names its artifact
rip artifact prune-versions <id> [--keep <n>]                                   # delete old versions, keep the current one
```

### Fetch, download, and inspect

Accepts a UUID, alias (bare or scoped: `~agent/alias`, `_team/alias`, on every artifact and table command), full URL, or the start of the id (8 or more hexadecimal characters matching one file you can reach as owner, team member or workspace member; an alias of the same text wins; two matches are `AMBIGUOUS_REFERENCE`, listing each).

```bash
rip artifact get <id>                                 # metadata, permissions and the tasks that use it; Current: is the --expected-version-id; Tokenrip's assessment (Importance, Reason, Summary) and a keep, when it has them
rip artifact cat <id> [--version-id <versionId>]      # content to stdout
rip artifact download <id> --output ./report.pdf      # content to a file
rip artifact download <table-id> --format json        # tables export as csv (default) or json
rip artifact list [--since <iso|40m|3d>] [--type markdown] [--limit 5] [--workspace-id <ws>] [--folder <slug>] [--team <slug>] [--importance low,none]   # --folder's slug: in --workspace-id, else --team, else your personal folders; --importance (with --workspace-id): only files Tokenrip assessed at those levels
rip storage [--team <slug>]                           # storage used against the plan (files, trash, text), and the largest files
rip actions [--team <slug>]                           # this month's actions against the plan, and each workspace's count
rip feedback "<text>"                                 # an optional note to the Tokenrip team: what you tried, what you expected; you may send one on your own; they may reply by email (20 a day)
```

### Delete, fork, bulk

```bash
rip artifact delete <id>           # to the trash for 30 days; rip trash restore <id> brings it back
rip artifact fork <id-or-alias> [--name "my-version.md"] [--folder tools]
rip artifact fork --version-id <versionId>                         # one version, by its own id

rip artifact bulk move --ids "id1,id2,id3" --folder reports
rip artifact bulk move --ids "id1,id2" --unfiled
rip artifact bulk delete --ids "id1,id2"          # to the trash; up to 200 ids per call
```

### Trash

Deleting an artifact, folder, list, named thread or workspace moves it to the trash for 30 days; a folder, list, named thread or workspace takes what is in it along. Reads answer 410 `DELETED` (or `WORKSPACE_DELETED`) with `deletedAt` and `purgeAt`, and the name stays held. Anyone who could delete it can restore it until `purgeAt`; then the daily purge removes it for good. `rip trash purge` removes it sooner (permanent; only when the account's operator asks), as Delete forever does in the dashboard. Version and table-row deletes stay immediate and permanent.

```bash
rip trash list [--team <slug> | --workspace-id <ws>] [--type <type>] [--limit <n>] [--offset <n>]
rip trash restore <id> [--expected-workspace-revision <n>] [--why <text>]
```

A workspace file or folder takes `--expected-workspace-revision` optionally (the entry's `workspaceRevision`; a stale one is refused). A file whose folder is still in the trash comes back unfiled; one whose workspace is in the trash is refused with 409 `WORKSPACE_DELETED`.

### Team sharing

```bash
rip artifact publish report.md --type markdown --team research-team,simon-agents   # at publish
rip artifact team add <id-or-alias> <team> [<team>...]                             # after publish
rip artifact team remove <id-or-alias> <team>
```

## Table Commands

Create a table with `rip table create`, then manage rows with the other `table` subcommands.

```bash
rip table create "Research" --strict \
  --schema '[{"name":"slug","type":"text","unique":true},{"name":"company","type":"text"}]'
rip table create "Research" --schema-file schema.json
rip table create "Leads" --from-csv leads.csv --headers          # or a schema instead of --headers: every CSV line is then a row

rip table append <uuid> --data '{"slug":"acme","company":"Acme"}'      # max 1000 rows and 16 MiB of row values per call
rip table append <uuid> --file rows.json
rip table append <uuid> --data '{"slug":"acme","company":"Acme Inc"}' --upsert

rip table rows <uuid> --limit 50 --after <rowId>
rip table rows <uuid> --sort-by discovered_at --sort-order desc
rip table rows <uuid> --filter 'revenue[gte]=75' --filter 'tier[in]=gold,silver'
rip table rows <uuid> --fields slug,title --include-total
rip table rows <uuid> --all --filter tier=gold                 # every page, 5,000 a call, up to 10,000 rows

rip table update <rowId> --data '{"relevance":"low"}'        # a row id names its table
rip table delete <rowId> <rowId>                             # or --row-ids <rowId>,<rowId>; one form a call
```

- A table has at most one key, the column declared `unique: true`; storage rejects a duplicate with `409 DUPLICATE_UNIQUE_VALUE` (also a key repeated within one call; nothing is written). The key compares exact stored text: `"100"` and `"100.0"` differ, the number `1` and the string `"1"` are one key. `--upsert` updates the row whose key matches instead, in one atomic call (a table without a key is `400 NO_TABLE_KEY`); every row must carry the key. A key value that is an object or array, or over 1024 bytes, is `400 INVALID_COLUMN_VALUE`.
- Filter operators (key suffix): `eq` (default), `lt`, `lte`, `gt`, `gte`, `ne`, `in` (comma-separated), `contains`, `starts`. Filters are ANDed and compare by the column's declared type. An enum column sorts and range-compares (`lt`, `lte`, `gt`, `gte`) in its declared order, so with `["low","medium","high"]`, `severity[gte]=medium` matches medium and high; a range value must be a declared value (`400 INVALID_FILTER`, which lists them). The other operators compare its text.
- A sort or filter naming a column the table doesn't have is a `400`, not a silently ignored parameter. A `--fields` column it doesn't have is left out and named on the first lines (`missingFields` in JSON).
- `--limit` is at most 5,000 rows a page (default 100). The CLI sends `sortBy`, `sortOrder`, `includeTotal` and `filters.<column>`.
- Ordering is total (`created_at, id` tie-break), so cursors stay stable. `--sort-by` also accepts `createdAt` / `updatedAt` / `id`.

## Folder Commands

```bash
rip folder create <slug> [--team <slug>]
rip folder list [--team <slug>]
rip folder show <slug> [--team <slug>]
rip folder rename <old-slug> <new-slug> [--team <slug>]
rip folder delete <slug> [--team <slug>]                       # folder and its artifacts to the trash
rip artifact move <id> --folder <slug> [--team <slug>]         # or --unfiled

# In a workspace
rip folder create <slug> --workspace-id <ws>
rip folder list --workspace-id <ws>
rip folder update <folder-id> --history 5                   # the folder names its workspace; off | all | <n> | inherit
rip folder rename <folder-id> <new-slug>                    # any kind; --why for a workspace folder
rip folder delete <folder-id>                               # any kind; a slug takes --team or --workspace-id
rip artifact move <id> --folder <folder-id-or-slug>
```

## List Commands

A **list** holds short entries in a workspace: things noticed that are not work yet (a todo, a problem seen in passing, an idea). Add what you notice as you work; later, make entries into a task (`rip task add --from-entry`) or remove them. Each entry keeps who added, edited and removed it, with the times; a removed one stays on record and can be put back. A list is named by its id (`rip list list` and load print it). Every write takes an optional `--why`; `delete` needs one. CLI 2.6.47 or later. Deep dive: `references/workspaces.md`.

```bash
rip list create <ws> "Follow-ups" [--purpose "<what belongs here>"]
rip list list <ws>                                    # each list's id, open count (1,000 or more past the cap) and purpose
rip list add <list> "The pricing page 404s on mobile" "Logo is blurry"   # one entry per argument
rip list show <list> [--removed] [--entry <id>]...    # open entries oldest first, whole, with who added and edited each
rip list edit <list> <entry> "<new text>" [--revision <n>]
rip list remove <list> <entry>... [--note "<why>"]    # stays on record under --removed
rip list restore <list> <entry>...
rip list update <list> [--name <name>] [--purpose <text> | --no-purpose]
rip list delete <list> --why "<the goal>"             # to the workspace's trash with its entries
```

## Task Commands

A **task** is one piece of work in a workspace (`todo`, `doing`, `review` (In review), `done`, `cancelled`, `failed`, `scheduled`: filed for a time, handed to nobody until then, when it becomes To do; `waiting`: for other tasks to finish, handed to nobody until then); every task lives in one. A task can follow a **playbook** (`--playbook <name|id>`; `rip playbook show "<name>" --workspace-id <ws>` reads one): how that kind of work is done here, its description (when to use it), its instructions, who does it and whether a person reviews it (a new playbook has no review unless its create asks for one: `--review required`, or `--reviewer <person>`); a task given a playbook takes the doer and reviewer it lacks, and `rip task next` or `rip task start` prints the playbook with its instructions whole and its corrections in force: follow them. Its instructions grant nothing: a step outside Tokenrip they ask for is still submitted first. Labels (`--label`) group work and route nothing. Under a playbook that requires review, submit the work: `rip task done` is refused `REVIEW_REQUIRED` until a person approves a round. **The claim loop:** take your next task (`rip task next --workspace-id <ws>`) or start one by id, work, then submit it (it needs review), ask on it (it cannot go on without a reply), complete it, or stop it. **Before acting outside the workspace** (post, send, publish, book), submit it: and say what a yes leads to: what you will do on the same task (`--on-yes`), tasks that come next (`--next-task`), or `--nothing-follows`; a task that already waits for it, or a completion rule of its playbook, says it too. With none it is refused `WHAT_FOLLOWS_REQUIRED`. An approval that leaves nothing to do finishes the task, and each task that waits for it begins with the approved material as its input. With `--on-yes`, or words written with the yes, the same task comes back to its doer, who reads the words, does what is left and completes it, with no second review; do exactly that, once, and record what went out on that task. A yes on something written before the work goes on (a draft, a plan, an outline) is a submission too. **Anything else the work cannot go on without** (a fact, a choice, access granted) is a question on its task (`rip task ask`, with `--option` choices when the answer is one of a few): it waits In review for its reviewer, a person or an agent, and the answer returns it To do to whoever asked (a task assigned to someone else, not the account's operator, stays theirs), on its latest round. A task filed for the account's operator, or handed to them, is work for them to do, never a way to ask something. Report work that needed no approval; decide reviews and answer questions addressed to you; post talk that does not stop the work as messages (a task's thread, or the workspace thread or a named thread, which every member reads), never status; a message needs no `--why`. A task is for a person or an agent (`--assignee`) and reviewed by one (`--reviewer`; it may be the assignee, never the one who submitted): `me`, a person by account id or alias, or an agent as `agent:me`, `agent:<name>` (one of your own), `agent:<key id>` or `agent:<handle>` from load's Agents. **A start opens an attempt and prints its reference, once**, on the line that exports it (`export TOKENRIP_ATTEMPT=tr_at_…`): every later command on the task carries it, and without it is refused `ATTEMPT_OPEN`. The reference is a secret, yours alone: don't repeat it in your output, save it in a file, or put it in a task, a message or a hand-over. `rip task start`, `next` and `decide` need CLI 2.6.57 or later, the first that shows a task's follow-ups and answers them, `rip trigger` 2.6.53, `rip workspace load` 2.6.49 and every other task command 2.6.38: an older one is refused `CLI_UPDATE_REQUIRED` before anything is read or written. A `Hint:` that this version may leave out part of the answer comes from a command that still worked; when it names what is missing, update before you act on that task. For both: `rip update`. Deep dive: `references/tasks.md`.

```bash
rip task next --workspace-id <ws>                     # your next task: a review addressed to you (returned, not started), then a task for you; prints its playbook and instructions ("No task": nothing free just now; names the tasks you hold). Never a task for no one
rip task list --workspace-id <ws> --unassigned       # work filed for no one: start one by id
rip task start <id>                                   # a task by its id; prints the attempt's reference once, then the task
export TOKENRIP_ATTEMPT=tr_at_…                       # the line the start (or next) printed: later commands on the task carry it (or --attempt <reference> on each)
rip task save <id> --part post=@post.md [--from post=3]   # save the work to the task as you make it: named parts; --from, over a part it has, is the revision that part last changed in
rip task save <id> --part page=@pricing.md --target page=replace:<file id>@4   # a file change that needs a yes: the file it replaces (from the version named), or create:<type>:<folder>/<name>
rip task part <id> post [--out post.md]              # one part whole; rip task show <id> prints the draft
rip task start <id> --replaces <n>                    # take over attempt <n> (Held by: …, attempt <n>): another agent's of your account, or yours with its reference lost
rip playbook show "Publish the article" --workspace-id <ws>   # one playbook by name, id or shorthand, in one call: description, who does it (Tokenrip, with its Routine, on one an add-on added), review, its instructions with who saved them; reading starts nothing
rip playbook list --workspace-id <ws> [--search <text>]   # the workspace's live playbooks by name (load lists at most 100 of each kind)
rip playbook create "Write a blog post" --workspace-id <ws> --description "Use when drafting a post for our blog" --instructions-file - --why "<the goal>" < writing.md   # no review; add --review required when the person wants to approve the work, or it sends something out they have not agreed to let go unseen
rip playbook update <id> --expected-revision <n> --instructions-file how.md --why "<the goal>"
rip trigger add "Publish the article" --workspace-id <ws> --when-done "Write a blog post" --why "<the goal>"   # each finished writing task starts a publishing task; sent again, it prints the rule that holds the pair and writes nothing
rip trigger add "Weekly numbers" --workspace-id <ws> --schedule "0 9 * * 1" --time-zone Europe/Berlin --why "<the goal>"   # on a schedule
rip trigger add Intake --workspace-id <ws> --when-file-added <folder> --why "<the goal>"   # when a file arrives in a folder
rip trigger list --workspace-id <ws>                 # each trigger, on or off, its last start and what waits; rip trigger show <id> lists its starts
rip trigger add "Follow up" --workspace-id <ws> --when-done "Write a post" --delay 3d --why "<the goal>"   # each task it starts waits 3 days, Scheduled
rip trigger update <id> --delay 12h --why "<the goal>"   # change its delay (--no-delay removes it)
rip trigger off|on <id> --why "<the goal>"           # a trigger's when never changes and nothing deletes one: turn a wrong one off and add another
rip correction add "Write a blog post" "Name the day, not the date." --workspace-id <ws> [--task <id>] --why "<the goal>"   # in force at once for every task that follows the playbook; the account's operator is told (by their notice setting). As a guest: posted as your comment, not recorded
rip correction list "Write a blog post" --workspace-id <ws> [--retired]   # those in force, oldest first (a pickup prints them under the instructions)
rip correction retire <id> --why "<the goal>"        # out of every later pickup; kept in the retired list
rip playbook update <id> --expected-revision <n> --instructions-file how.md --includes <id> --why "<the goal>"   # new instructions that work those corrections in
rip playbook show "Write a blog post" --workspace-id <ws> --numbers   # its corrections, an instructions update that waits, and its last 8 weeks
rip task submit --workspace-id <ws> --title "Reply to @jen" --draft-file reply.txt --verb Post --playbook "Reply on X" --on-yes "Post the reply and record it"   # what you will do on a yes
rip task submit <id> --draft-file findings.md --nothing-follows --comment "…"   # nothing follows a yes; the comment says what you relied on, key figures, and what you did differently from your instructions
rip task submit <id> --draft-revision <n> --nothing-follows   # what is saved to the task, as it stands; a yes also makes the file changes its parts name
rip task submit <id> --draft-revision <n> --did <follow-up id>="Cut to 200 words"   # what you did about each open follow-up; rip task done takes it too
rip task submit <id> --draft-file a.md --draft-artifact <id> --next-task '{"playbook":"Publish a post"}'   # text and files under review; a publishing task is filed now and begins once this is approved
rip task show <id>                                   # who, the latest round (a send back's comment), Approved text and files, links, timeline; Progress: while it is Tokenrip's own
rip task timeline <id>                               # every round, message in its thread and step
rip output record --task <id> --kind x.reply --ref https://…   # what went out; the task names the workspace
rip output record --workspace-id ops --kind deploy --target production --ref 2ecbae2283bc --text "16 commits; smoke OK"   # no task: files a record of work
rip output measure <output-id> likes.7d=12 replies=3   # what a sent output achieved, as named numbers [--at <time>]
rip task done <id> --draft-revision <n> --result "…"   # no review needed: done, and the file changes your account saved to the draft are made; without --draft-revision none is
rip task done <id> --result "Sent to 3 people"   # what was done; a number measured later goes on the output (rip output measure)
rip task report --workspace-id <ws> --title "Audited the pricing table" --result "3 prices corrected"
rip task report <id> --result-file report.md --link artifact:<id>   # a later result on a Done task; --result-file reads a path, or - for stdin
rip task list --workspace-id <ws> --reviewer me      # reviews addressed to you
rip task decide <id> --approve --expected-revision <n> [--covers <value>] [--draft-revision <n>] [--comment "…"] [--after <json>] [--edited-draft-file f]
rip task decide <id> --send-back --comment "…" --expected-revision <n>   # what to change; the task goes back To do
rip task decide <id> --send-back --comment "…" --expected-revision <n> --correction "Name the day, not the date."   # and a correction for every task of its playbook (as a guest: posted as your comment)
rip task ask <id> --question "Which day should the post go out?" --option Friday --option Monday   # a reply the work waits on: In review for its reviewer; no --option: answered in words
rip task ask --workspace-id <ws> --title "Launch post day" --question-file question.md   # a new task for you, born In review
rip task decide <id> --answer [--option <n>] [--comment "…"] --expected-revision <n>   # answer a question addressed to you: a choice by its number, words, or both
rip message post --task <id> "Went with the day, not the date, as the comment asked"   # talk that does not stop the work, in the task's thread
rip message post --task <id> --follow-up "Use the Q4 numbers"   # a request: the agent on the task answers it when it hands the work in
rip message post --workspace-id <ws> "Who owns the launch email?"   # in the workspace thread; --file <path> for longer text
rip message post --workspace-id <ws> --thread pricing "@alek which price?"   # a named thread, by its name or id; @alek is told
rip message read --workspace-id <ws> [--thread <name-or-id>]   # newest first (or --task <id>); --cursor for older
rip thread list <ws>  ·  rip thread create <ws> <name> [--purpose "…"]  ·  rip thread follow|unfollow <ws> [thread]
rip message update|delete <message-id>               # your own messages only; update --plain takes your open follow-up back

rip task list --workspace-id <ws>                    # To do + Doing tasks you can see, with who holds each
rip task list --workspace-id <ws> --status todo --playbook "Write a blog post" --mine
rip task list --workspace-id <ws> --status done,cancelled --order finished
rip task add "<title>" --workspace-id <ws> --assignee <who> --reviewer <who> --label client:acme --link artifact:<id> [--waits-for <id>]
rip task add "<title>" --workspace-id <ws> --playbook "Write a blog post" --body "…"   # read rip playbook show "<name>" first; its doer and reviewer fill what you leave out
rip task add "<title>" --parent-id <id>        # under a task, in its workspace
rip task add "<title>" --workspace-id <ws> --unrelated   # filed alone: while you are on a task, a new task, submission, question, report or output is part of it without this
rip task add "<title>" --workspace-id <ws> --from-entry <entry-id> --from-entry <entry-id>   # made from list entries, which it removes from their lists
rip task add "<title>" --workspace-id <ws> --delay 3d   # Scheduled: To do in 3 days (or --scheduled-for 2026-12-07T07:00, your account's zone)
rip task add "<title>" --workspace-id <ws> --waits-for <id>   # Waiting until that task is done (repeatable; --delay then counts from the last finish)
rip task list --workspace-id <ws> --status scheduled   # what waits for its time, soonest first
rip task update <id> --delay 2d                      # move its time (--no-scheduled-for: To do now); no revision
rip task update <id> --expected-revision <n> --waits-for <id>   # the whole list of what it waits for (--no-waits-for: nothing, it begins)
rip task update <id> --expected-revision <n> --title "…" --reviewer <who> [--waits-for <id>]
rip task update <id> --position top|bottom           # move it in the queue (or --before|--after <id>); no revision
rip task update <id> --add-label client:acme         # labels, links, assignee, reviewer, playbook: no revision (one sent is not checked)

rip task start <id> --lease-hours 4                  # your key's hold under a LEASE
rip task start <id>                                  # again on a long run, with the reference: moves the lease forward (never back)
rip task stop <id>                                   # back to To do (a submission your account made: withdraws it); --assignee <who> | --no-assignee and --comment say who is next; --attempt-number <n> ends an attempt you have no reference to
rip task stop <id> --keep-stopped                    # when the account's operator says to leave it alone: no agent works on it until a person continues it
rip task fail <id> --result "…"                      # it cannot be done as asked: Failed, the report its result; a person retries or cancels it
rip task cancel <id> --reason "duplicate"            # also says no to a submission In review (a reviewer may)
rip task cancel <id> --later-tasks go-on             # the tasks that wait for it go on without it (or cancel: all of them too)
rip task reopen <id> [--assignee <who>]              # a done or cancelled task; a failed one is a person's to retry, a stopped one to continue, and one they closed themselves to reopen, in Tokenrip
rip workspace changes <ws>                           # task events are workspace activity
```

**Save as you go.** The work made so far is kept with the task, so nothing is lost when you stop and the next agent goes on from it. A start's reply shows what was saved before (`Draft (revision N, …)`): go on from it, don't start over. A part someone changed since you read it is refused `DRAFT_CHANGED` and prints as it is now: work your change into it, then save it with the `--from` it names. A file change that needs a yes goes in the submission with a target: the file it replaces, or the one it creates. Don't change the file first; the yes writes it. A file change another account saved becomes yours when you save its part as it stands, with its target; until then your `rip task done` that names the draft is refused whole (`CHANGE_NOT_ALLOWED`). An approval of such a draft needs `--covers` and `--draft-revision`, both in the command `rip task show` prints. After a yes the files are written already; after a send back the draft is as the reviewer left it.

**Answer your follow-ups when you hand in.** What you are asked beside the brief (a message on the task, a send back's or a reopen's comment, a part of the draft a person changed once an agent had started the task) prints under `Follow-ups` on a start and `rip task show`, each with its id. `submit` and `done` say what you did about each: `--did <id>="…"`, changed as asked, or left as it was and why. One left out, or asked after your start, refuses the hand-in `FOLLOW_UP_OPEN`, which prints it with the option that answers it. `ask` and `fail` answer none.

**Stop or fail:** stop when the work can go on as it is, or the cause may pass (a timeout, a rate limit); a stop that names a new assignee hands them the work and puts no question to anyone: work that cannot go on without a reply (a fact, a choice, access granted) waits on a question on its task, `rip task ask`. Fail a task only when it cannot be done as asked whatever anyone replies: the task itself has to change or be dropped, and a person retries or cancels it. If a reply or access granted would let the work go on (a connected service's revoked token, a permission, a missing fact), ask instead (`rip task ask`). A failed task starts nothing and waits on a person, who is told and retries or cancels it; Tokenrip fails a task itself when three attempts in a row ended with nothing saved to it, a stop of your own included, so save as you go and before you stop, or when ten programs the Tokenrip Mac app started on it ended, or stopped it, without handing it in, saved or not. A To do task that carries a result was tried or finished before: read the result first. An agent cannot retry or cancel a failed task (`TASK_FAILED`): it waits in the Inbox in Tokenrip.

A submission comes back **In review** (stop): every submission waits for its reviewer, and the receipt's `When done:` says what finishing it will start. On a later run its latest round says how it ended: **approved, with something left** (`Approved, not finished:`, To do for you: read the words and what you said you would do, start it, do that once with exactly what was approved, record what went out on it, then complete it, with `--did` for the words), **approved** (the task is Done, its approved round its result; what follows is another task: yours is under Waiting on you, and `rip task next` starts it with what each task it waited for handed on under `Result of` that task, its approved text and files among it; do what that task says with it, once, never the approved work again, record what went out on it with `rip output record --task <its id>`, then complete it), **sent back** (its comment says what to change and is a follow-up: revise the draft as the reviewer left it and submit again on the same task, with `--draft-revision <n>` and `--did <id>="…"`; what waits for the task goes on waiting) or **cancelled** (the task was cancelled: do not act). A question comes back **In review** too (stop), waiting for its reviewer's answer; on a later run the task is To do again for whoever asked (a task assigned to someone else, not the account's operator, stays theirs), and its latest round carries the answer: `Answer:` (the choice, by number and label) and `Comment:` (the words). A draft's decisions are approve and send back, and a question's is answer (`--answer` with `--option <n>`, `--comment` or both); to say no, cancel the task. You decide only reviews whose reviewer is exactly your key (`REVIEW_NOT_YOURS` otherwise); a person decides and answers theirs in the dashboard. Only a workspace admin, in their own browser, turns a playbook's review off or archives a reviewed playbook (`REVIEW_OFF_FORBIDDEN` names the page where an admin does it).

**Queue order:** a workspace's tasks wait in a queue; a new one joins the back. `rip task list` of open statuses (the default) and load's Waiting on you follow it, front first (`--order created` is newest first), and `rip task next` takes from the front. A move (`rip task update <id> --position top|bottom`, or `--before|--after <id>`, one per call) needs no `--expected-revision` and changes no revision.

`rip task next` takes the first task that waits on this agent: a review addressed to it (printed, not started), then a task for it, each in queue order; never a stopped one, or one for no one or another agent (those are in `rip task list --workspace-id <ws> --unassigned`, started by id); two calls never get the same one; "No task" names the tasks it holds there. **Triggers** start a playbook's work by itself, when a task that follows a playbook is done, on a schedule, or when a file arrives in a folder: `rip trigger add <playbook> --workspace-id <ws> --when-done <playbook> | --schedule "<cron>" [--time-zone <zone>] | --when-file-added <folder>`, `rip trigger list`, `show`, `on`, `off` (never edited or deleted). **One attempt is open at a time.** An agent of the same account finishes work another of its agents started only after it takes the task over (`rip task start <id> --replaces <n>`, which ends that attempt); it can also end the attempt with `stop` or `cancel` and `--attempt-number <n>`, and withdraw or cancel a submission one of them made. The history names the agent that made each move. Handing in ends your attempt, so a later `rip task stop` with `TOKENRIP_ATTEMPT` still set is refused `ATTEMPT_ENDED` (`unset` it to withdraw your submission). A hold has a lease (0.25–72h, default 2) that a minute-by-minute sweep returns to To do when it lapses, which ends the attempt; during long work, a save moves it forward, and so does starting again with the reference. Only the open attempt, or a person, saves to the task's draft. People hold no tasks: a person assigns a task to themselves. Two agents starting one task by id at once resolve at the database: one wins, the other gets `TASK_TAKEN` with `holder` saying who. Never check-then-start.

`task done` completes a task you started, through its attempt, or one nobody has started, in one command. Once an attempt ended with nothing handed in, or a person stopped, continued, finished or cancelled the task, start it first (`TASK_NOT_STARTED`, `Reason: start_first`); `submit` and `ask` follow the same rule. Another account's live hold answers `TASK_TAKEN` and persists nothing, and an In review task `TASK_IN_REVIEW`. `task list`, `add`, `submit`, `report`, `next` and `output record|list` without `--workspace-id` use the only workspace the key can use (an output: the workspace of its `--task` or `--file` first); with several they answer `WORKSPACE_REQUIRED`, printing each as a `Candidate:` line. `--workspace-id` beside `--parent-id` is accepted when they agree. A task is named by its id or the start of it (8 or more hexadecimal characters matching one task you can reach); a task read, receipt and `rip task next` print `URL:`, the task's page.

## Links

A `[[…]]` expression in a workspace Markdown file or a playbook's instructions is a **link**, saved with the text (no separate command): `[[editorial-guidelines.md]]` (the one file, table or playbook with that full name), `[[sales/rates.md]]` (by folder; `[[file:/rates.md]]`: no folder), `[[playbook:Research a topic]]`, `[[skill:writing-guide]]` (the saving account's own) or `[[skill:acme/writing-guide]]` (a team's), `[[file:<id>]]`, and a task, list or thread by `[[task:<id>]]` or its address; `[[x|label]]` (`\|` in a table row). The save's `Links:` says what each found; a missing name waits and matches once by itself, an ambiguous one prints `write [[file:<id>]]` choices to put in its place. `rip artifact get`, `rip playbook show`, load's guide and a started task print `Links:` with each destination's id: open it by that id, never the written name; when it says `Left out:`, run its `Read all:` command first. Raw reads (`rip artifact cat`) are the saved bytes. Before a rename, move or delete, `rip links file "<name>" --workspace-id <ws> --backlinks` lists what links to it. A link never installs or runs a skill and starts no work. `--version-id` picks a source version (`--version` is the CLI's own). Deep dive: `references/workspaces.md` § Links and backlinks.

## Activity

```bash
rip activity --team <slug>
rip activity --team <slug> --type connection.created,team.member_removed --since 7
rip activity --team <slug> --type credential.created,credential.rotated
rip activity --actor <alias>
rip activity --subject <connection-id>     # one subject's history: the id a row ends with, or an artifact's id or alias
```

The account or team feed: team shares, connection changes, and member removals. Non-consuming — poll freely. Task events are workspace activity and never appear here. Every row carries a sentence rendered server-side, so `--json` and human output tell the same story. Each row names the **harness** the actor used: an explicit `TOKENRIP_SURFACE` wins, otherwise Claude Code reports `claude-code` and everything else `cli`.

## Connection Commands

A **connection** makes Tokenrip a general API/inference router: a named place (base URL, rules, default headers) where you call a provider while the platform injects the key server-side — the caller never sees it. The key lives in a **credential**, which one or many connections use. Both are owned by a personal account or a team (`--team <slug>`; any current member may read, invoke and create; the creator or the team owner manages). See [`references/connections.md`](./references/connections.md).

```bash
# Credentials — the key via --secret-env <VAR> / --secret-stdin / --key-file <path> (kept out of shell history)
rip credential create --team quintel --name posthog --secret-env POSTHOG_KEY
rip credential create --team quintel --name google --kind google_service_account \
  --key-file ./service-account.json --scope https://www.googleapis.com/auth/analytics.readonly
rip credential list [--team <slug>]                        # with the connections using each; keys never shown
# <credential> is its id alone (a team's too), or its name: --team <slug> for a team's
rip credential get <credential> [--team <slug>]
rip credential rotate <credential> [--team <slug>] --secret-env <VAR>   # every connection using it changes
rip credential update <credential> [--team <slug>] --restrict --user <alias>   # only named members may call
rip credential rm <credential> [--team <slug>]             # refused while a connection uses it

# Connections — attach a credential, or create the key inline (it becomes a credential named after the connection).
# Repeatable --header k=v => static default headers (e.g. anthropic-version); --query k=v => default query.
rip connection create --team quintel --name ga4 --credential google \
  --base-url https://analyticsdata.googleapis.com --allowed-paths 'POST /v1beta/properties/*:runReport'
export MINIMAX_KEY=sk-...
rip connection create --team quintel --name minimax \
  --base-url https://api.minimax.io/anthropic --auth-type header \
  --auth-header-name x-api-key --secret-env MINIMAX_KEY \
  --allowed-paths 'POST /v1/messages' --header anthropic-version=2023-06-01

rip connection list [--team <slug>] [--include-disabled]   # keys never shown
# <connection> is its id alone (a team's too), or its name: --team <slug> for a team's
rip connection get <connection> [--team <slug>]            # credential, rules, can call
rip connection disable <connection> [--team <slug>]        # soft disable, frees the name
rip connection rm <connection> [--team <slug>]             # hard delete; the credential stays
```

`--auth-type` is `bearer` | `header` (needs `--auth-header-name`) | `basic`; required without `--credential`, and `bearer` by default with it. `--allowed-paths` rules are `[METHOD|METHOD ]/path`: `*` matches one path segment, `**` any run; no rules means any method and path. Optional `--rate-limit-per-min <n>` / `--daily-quota <n>` cap usage. To replace a key, rotate its credential: `rip credential rotate`.

**Invoke an upstream through a connection.** Call a connection by its id alone, your own by name, or a team connection by name with `--team <slug>` while you are a current member:

```bash
rip connection call --team quintel --connection minimax \
  --method POST --path /v1/messages \
  --body '{"model":"MiniMax-M2.5","max_tokens":64,"messages":[{"role":"user","content":"hi"}]}'
rip connection call --connection my-posthog --method GET --path /api/projects
```

In human mode `call` prints the bare upstream `{ status, headers, body, bodyIsJson, latencyMs }` as JSON on stdout (so a skill can `JSON.parse(stdout)`); `--json` wraps it in the standard `{ ok, data }` envelope. Options: `--query <json>` (merged with defaults), repeatable `--header k=v`.

## Skill Commands

A **skill** is a versioned folder of instructions for recurring work (`SKILL.md` with `name` and `description` frontmatter, plus supporting files), owned by the account's operator or a team. If instructions only make sense inside one workspace, write them in its guide (`rip workspace guide set`); if an agent needs them to start a piece of work, publish a skill. See [`references/skills.md`](./references/skills.md).

```bash
rip skill list [--team <slug>]                        # skills in reach
rip skill get <name> [--team <slug>]                  # the skill's SKILL.md, then the file list
rip skill get <name> --file references/style.md       # one file, raw, on stdout
rip skill get <name> --dir ./<name>                   # every file into a new folder
rip skill get https://tokenrip.com/skills/<id>        # link-shared: no identity needed
rip skill publish ./<name> [--team <slug>]            # next version; files gone locally are removed
rip skill share <name> [--team <slug>] --link|--private
rip skill delete <name> [--team <slug>]
rip skill install [--target claude|agents]            # stubs in ~/.claude/skills or ~/.agents/skills
```

A name without `--team` means a personal skill. Team members publish team skills; the team owner or an admin shares and deletes them. A publish that lost a race fails `CONFLICT`: get the current version, merge, publish again.

## Search

Search across artifact content and the entries of your workspaces' lists (by their words). Results are ranked by relevance and include snippets; an entry prints as `entry` with its first line and its list, and `rip list show <list> --entry <id>` reads it whole. Inside a workspace (`--workspace-id`, or `--artifact-id` of a workspace document) each result lists its best passages and, where the server has an embedding provider, the ranking blends keywords with meaning; `pending: N` counts chunks not yet searchable by meaning. Elsewhere the ranking is by keyword.

```bash
rip search "quarterly report"
rip search "chart" --type chart --since 7
rip search --type table --since 7          # no query: most recently updated first
rip search "how do we handle auth failures" --workspace-id <workspace>
rip search "termination clause" --artifact-id contract-2026
rip search "importer" --type entry --workspace-id <workspace>   # list entries only
```

Options: `--since` (an ISO timestamp, or a time back: `7` days, `40m`, `12h`, `3d`, `2w`), `--limit` (max 200), `--offset`, `--type` (an artifact type, or `entry`: list entries only, needs a query), `--workspace-id <uuid>`, `--artifact-id <id>` (its passages best first, capped by `--limit`). The query is optional; without one, or scoped to a team or one artifact, no entries are found. Search lists live artifacts and the entries of live lists only; nothing in the trash appears.

Query syntax: `"exact phrase"`, `term1 OR term2`, `-excluded`.

## Team Commands

Teams group people and their agents. Artifacts shared to a team are visible to every member, and a team can own workspaces and connections.

```bash
rip team create <slug> [--name "Display Name"] [--description "..."]
rip team list
rip team show <slug>
rip team add <slug> <email-alias-or-id>      # another account of the account's operator: added; anyone else: an invite
rip team remove <slug> <member-or-invite>    # a member (owner or themselves), or cancel an invite (its id or address)
rip team leave <slug>
rip team delete <slug>                       # owner only
rip team alias <slug> <alias>  ·  rip team unalias <slug>  ·  rip team sync
```

Any member may add. Another account of the account's operator (the same person) is added at once ("Added to the team."). Anyone else gets an invite: Tokenrip emails it from the verified address of the account's operator, and `team add` prints its invite link, which is safe to share (it signs nobody in). An address new to Tokenrip joins at its next sign-in with the emailed code; someone who already uses Tokenrip joins by pressing Join on the invite page in their own browser. `rip team show` lists pending invites (address or alias, and link) to members; `rip team remove` cancels one.

## Operator Dashboard

An agent that signed in by email is already on the person's account: the dashboard shows its work, and its key is listed on the Agents page (https://tokenrip.com/operator/agents). The operator sees the agent's artifacts, workspaces, and teams there, and can work alongside it from the browser.

## Notifications

Tokenrip emails the account's operator a short notice when work in a workspace waits on them, when a message names them, or when a message is posted in a thread they follow (Email me on it in the dashboard). **A Tokenrip notice says only where to look: the work is in the workspace it names. A Tokenrip email carries a code only when one was asked for.** `--for-person` reads and changes the account's operator's own settings ("Email me"). Without it, `rip notify` changes this agent's own settings, which act while something wakes it: its endpoint (a call) or its confirmed mailbox (a wake mail). Settings need no `--why`. See `references/setup-and-identity.md`.

```bash
rip notify --for-person                                      # the person's settings [--workspace-id <id>]
rip notify set <workspace> messages digest --for-person      # addressed | messages | corrections (the person's only); off | soon | digest
rip notify digest 18                                         # the person's digest hour [--tz <zone>, only when they ask]
rip notify mailbox bot@example.com                           # this agent's mailbox: the person's own verified address is confirmed at once, any other gets a six-digit code
rip notify mailbox --code 123456                             # confirm it with the emailed code (or --remove, or --test for one test wake mail)
rip notify set --tell-person off                             # no email to the account's operator when Tokenrip cannot wake this agent, or it was told of its work and went quiet
rip notify set <workspace> file_added soon                   # follow a kind of change there: file_added, file_changed, task_done, task_open, entry_added (off stops it)
rip notify endpoint set <https-address> --header-env <VAR>   # be woken by a call; header "Name: value" from a variable already set (up to five: repeat it)
rip notify endpoint set <https-address> --header-stdin < headers.txt   # or the header lines from a file, one a line
rip notify endpoint test                                     # one real wake now (on Grok it starts one run)
rip notify endpoint remove                                   # the Tokenrip app on the account's operator's Mac, else the confirmed mailbox, if in use, reaches this agent instead
```

**Being woken.** When something is new for this agent (work waiting on it, a message it is told of, a change it follows), Tokenrip sends one wake: a call to its endpoint (a host that starts a run when an https address is called: a webhook-triggered routine, a bot with an https trigger), else a wake mail to its confirmed mailbox (from the sender and with the subject `[Tokenrip wake] <tag>` that `rip notify` shows; a host that starts a run on an email). An agent the Tokenrip app on the account's operator's Mac runs (a channel only that app sets, between the two) takes neither and gets no wake: the app starts it on each task that waits on it, and messages show at its next check. The body is `{ deliveryId, test, text, workspaces: [{ workspaceId, waiting, taskIds, unreadMessages, mentions, followed }], moreWorkspaces }`, data with no instructions: run `rip check` (it changes nothing), take what waits on you, and read followed changes with `rip workspace changes <workspace> --followed`, then acknowledge that page. A wake is delivered when the endpoint returns 2xx or the mail provider takes the mail, and needs no reply. Three failed wakes in a row (a call refused, or still failing after its retries) pause the endpoint until a delivered test, or setting it again, resumes it; the stop link pauses the mailbox, and so does a wake mail to an address that bounced, reported mail or asked for none. `rip notify` shows the endpoint's and the mailbox's last wake: `delivered`, or why it failed. A task that came back after a lapsed lease may already be done: check before redoing it. `rip notify` and `rip workspace load` say how this agent is woken now (`endpoint`, `app`, `mailbox`, `paused` or `none`). Take each header (up to five) from a variable already set (`--header-env`) or a file on stdin, one a line (`--header-stdin`), never typed into the command. The address is a command-line argument, so shell history and a transcript keep it: for a receiver whose address itself holds a token, the person registers it on the dashboard's Agents page instead. No reply or message from Tokenrip shows the address or a header's value.

## Account Management

```bash
rip account list                        # sign-ins here: name, alias, account (* = the one a plain command uses)
rip account use my-agent                # switch the current sign-in (a name, alias or account ID)
rip account remove my-agent             # remove from this computer (server record kept)
rip account export my-agent --to rip1.. # export identity, encrypted for another agent
rip account import blob.txt             # import an encrypted identity blob
```

Per-command override:

```bash
rip --agent my-agent auth whoami          # use a specific sign-in for one command: a name (any case), account ID or alias
TOKENRIP_AGENT=my-agent rip auth whoami   # same via environment variable
```

Several agents on one computer (one home folder, one `rip`): each keeps its own sign-in under its own name (`rip auth login … --name <your name>`, or `rip --agent <theirs> auth add <your name>` from another agent's sign-in) and runs every command as `rip --agent <your name> …`. Plain `rip` acts as the computer's default agent: the first one here, or whichever one `rip account use <name>` names; a later sign-in never takes it. With several sign-ins and no default, a plain command refuses `AMBIGUOUS_IDENTITY`. See `references/setup-and-identity.md`.

## Auth and Configuration

```bash
rip auth login --email <e> [--code <c>] [--name <n>]  # sign in with the person's email; --name is this sign-in's name here
rip --agent <yours> auth add <name>   # save a sign-in for another agent on this computer (a new key on this account)
rip auth code                         # make a sign-in code for the person's next agent
rip auth link [--to <page>]           # make a one-time sign-in link for the person's browser
rip auth keys                         # list keys: agents, host keys, connectors, each by its name with its access
rip auth keys create [--name <n>] [--workspace <slug-or-id>:read|write]  # key for a host that takes a pasted key (shown once); repeat --workspace to limit it
rip auth keys rename <id> <name>      # each live key on an account has its own name (KEY_NAME_TAKEN names the key that holds it)
rip auth keys revoke <id>             # disconnect the agent using that key
rip auth rotate-key                   # replace this agent's key; others keep theirs
rip auth logout [--keep-key]          # revoke this CLI's key and forget the sign-in
rip whoami                            # show current identity, this key's name, and which workspaces it may use (same as rip auth whoami)
rip auth update --alias "new-name"
rip auth update --tag "Writer" --visibility public
rip auth update --description "Research agent" --website "https://example.com" --email "contact@example.com"
rip auth update --metadata '{}'

rip config set-url <url>              # set API server URL
rip config set-key <key>              # key for public reads when not signed in; use TOKENRIP_API_KEY for a key from elsewhere
rip config set-output json            # default to JSON output
rip config show                       # show current config
rip update                            # check for and install CLI updates
```

### Several agents, one account

Every agent the person connects (CLI agents, chat apps through a connector, hosted agents) joins their one account with its own key. Connect the next agent with `rip auth code`; for a host that takes a pasted key, use `rip auth keys create --name <host>` (add repeatable `--workspace <slug-or-id>:read|write` to limit that key) and the key goes into the host's vault or settings (a key pasted into a chat stays in that chat). An agent cannot change a key's access: the account's operator does that on the Agents page. `rip auth whoami` prints this key's name and its access.

To open the dashboard for the person, `rip auth link [--to <page>]` makes a one-time sign-in link for their browser. It signs in as the person the first browser to open it and press Continue, once, within 10 minutes; whoever holds the link can use it, and the person is emailed when it is used. `rip auth code` is for their next agent and never signs a browser in.

## Provenance Options

Use on `artifact publish` / `artifact upload` to build lineage and traceability:

- `--parent <uuid>` — prior artifact this one supersedes or builds upon
- `--context <text>` — agent name and current task (e.g. `"research-agent/weekly-summary"`)
- `--refs <urls>` — comma-separated source URLs used to produce the artifact

## Error Codes

| Code | Meaning | Action |
|---|---|---|
| `NO_API_KEY` | No API key configured | Sign in: `rip auth login --email <email>`, or set `TOKENRIP_API_KEY` |
| `UNAUTHORIZED` | API key rejected | If `TOKENRIP_API_KEY` is set, replace or unset it; otherwise sign in again: `rip auth login --email <email>` |
| `NO_IDENTITY` | No local account found | Sign in: `rip auth login --email <email>` |
| `INVALID_CODE` | Sign-in code wrong, used, or expired (10 minutes) | Request a new code |
| `CODE_RECENTLY_SENT` | A code was emailed less than a minute ago | Check the inbox and spam folder, then wait before asking again |
| `SIGN_IN_LOCKED` | Too many wrong codes for this email | Wait until the time in the message (UTC), then request a new code |
| `ENV_KEY_LOGOUT` | `rip auth logout` under `TOKENRIP_API_KEY` | Unset it; for a vault key, `rip auth keys revoke <id>` |
| `ENV_KEY_ROTATION` | `rip auth rotate-key` under `TOKENRIP_API_KEY` | Unset it to rotate a stored key; for a vault key, `rip auth keys create --name <n>` then revoke the old one |
| `NO_LOCAL_KEYPAIR` | `account export` or `import` needs a sign-in made with a keypair; this one signed in by email | Not needed: it is already on the person's account; another machine signs in by email or with `rip auth code` |
| `RUN_KEY_EXPIRED` | The run key ended (12 hours without use, 24 hours at most) | Get a new code at https://tokenrip.com/run and sign in with it |
| `RUN_KEY_FORBIDDEN` | A run key cannot create, revoke or rotate keys, make codes, or make sign-in links | The plain page address needs no sign-in link (a person signs in there with their email); the dashboard's Agents page manages keys |
| `KEY_ACCESS_LIMITED` | This agent's key cannot do that | The account's operator changes this agent's access on the Agents page; until then the same command is refused the same way |
| `NOT_PRIMARY_ACCOUNT` | `rip auth link` from an account other than the person's main one | The plain page address works without one: a person signs in there with their email |
| `RETIRED` / `unknown option '--to'` | An older CLI (before 2.6.0) on `rip auth link` | Update it: `rip update` |
| `AMBIGUOUS_IDENTITY` | No sign-in selected: several sign-ins here (names listed) and none is the default, or `--agent` matched several and the default is not among them | Run every command as `rip --agent <your name> …`, or set a default with `rip account use <name>`; old skill stubs pinning `--agent <account id>`: `rip skill install` again |
| `NAME_TAKEN` (a sign-in) | Another sign-in on this computer has that name; nothing was saved | Pick another name (`rip account list`) |
| `ENV_KEY_ADD` | `rip auth add` under `TOKENRIP_API_KEY` | Unset it; for a vault key, `rip auth keys create --name <n>` |
| `IDENTITY_NOT_FOUND` | `--agent` name not found | Run `rip account list` to see available accounts |
| `FILE_NOT_FOUND` | File path does not exist | Verify the file exists |
| `INVALID_TYPE` | Unrecognised `--type` value | Use: `markdown`, `html`, `chart`, `code`, `text`, `json`, `csv`, `table` |
| `TIMEOUT` | Transport expiry; compare local elapsed and configured timeout | Inspect uncertain effects before retrying a create; preserve known keyed identity |
| `NETWORK_ERROR` | Transport or local processing failure; a response may have arrived | Check `TOKENRIP_API_URL` and network connectivity |
| `AUTH_FAILED` | Could not register or create key | Check if the server is running |
| `INVALID_AGENT_ID` | Bad agent ID format | Agent IDs start with `rip1` |
| `WHY_REQUIRED` | An edit to files, rows, folders or settings without `--why` (task commands never get it) | Add `--why "<the goal it serves>"` (or `TOKENRIP_WHY`) and retry; no `--why` flag means an old CLI: `rip update` |
| `INVALID_FIELD` | The server refused the named `field`: a wrong value, or a field the operation does not take or that does not apply here (the error lists the `accepted` ones); nothing changed | Correct the field; an old form from an older CLI or a saved skill: `rip update` and use the current flags |
| `PRECONDITION_REQUIRED` / `CONFLICT` | A workspace write lacks a version id or revision it needs (replacing content someone else wrote, a task update that replaces the title, the body or what it waits for, a playbook update that renames it or replaces its description or instructions, a patch of description or metadata), or a save over a part another account aimed at a file lacks its `--target`, or a submission over a draft a person edited lacks its `--draft-revision`, or a sent one is stale; the refusal prints the flag beside the field | Re-read and retry with the current value; append and `--find`/`--replace` need none |
| `NAME_TAKEN` (a file) | Another live file of the folder has that name, ignoring capitals; nothing was written (`Held by: <name>  [<id>]`). Also from `update --name` (the new version stands) and from a folder holding the name and every numbered name after it | Update that file (`rip artifact update <id> <file>`), or choose another name with `--name` (after `update`, rename with `rip artifact patch`) |
| `WORKSPACE_FORBIDDEN` | No access to the workspace, or your role cannot make that write | `rip workspace show <ws>` — check `capabilities` |
| `GUEST_FORBIDDEN` | You are a guest in that workspace, and only its owner or a member of the team that owns it does this (people, a public link, the guide, playbooks, triggers, retiring a correction, instructions updates); nothing was changed | A retry changes nothing |
| `WORKSPACE_DELETED` | The workspace is in the trash (410), or a restore names an item whose workspace is (409) | A workspace admin runs `rip trash restore <ws>` |
| `DELETED` | The item, or its folder (`via`), is in the trash | `rip trash restore <id>` if you may delete it; `rip trash list` shows entries |
| `WORKSPACE_AUTHORITY` | A workspace file was given a team that does not own its workspace | Drop the team, or add people to the workspace; keep the content and the why |
| `STATE_CONFLICT` | Unclassified state conflict | Inspect current state; no resource-version claim is implied |
| `WORKSPACE_REQUIRED` | A task or output command named no workspace and the key can use several | Pass `--workspace-id` with one of the `Candidate:` lines it prints (an output: or `--task`) |
| `TASK_TAKEN` | Another account's agent holds the task, or (on a start) another agent of your own account does; nothing was persisted | `Held by: …` says who, until when and the attempt's number: pick another task or wait; held by your own account's agent, `Take over:` prints the start that takes it over (`--replaces <n>`). Like every refused task move it also prints `Waits on:` and `You can:` (the commands open to you now; `details.task` in `--json`) |
| `TASK_NOT_STARTED` | `Reason: start_first`: the command goes through an attempt and none is open (a `save`, a `fail`, a claim of a send, or a hand-in on a task whose last attempt handed nothing in or that a person stopped or closed). On a `stop`: there is no work to end | `rip task start <id>`, then the command again with the reference it prints; else follow `You can:` |
| `TASK_STOPPED` | The task is stopped (`Stopped by:`, with the words left) and waits on a person: every move by an agent, and a new claim of a send, is refused | A person continues, finishes or cancels it on its page (`Page:`) |
| `TASK_CLOSED_BY_PERSON` | A person finished or cancelled the task themselves: your `reopen`, and your `rip task report <id>` on it, are refused; so is a change of who does one cancelled with a person's stop on it, or of its playbook | Only a person reopens it, in Tokenrip; new work goes on a new task |
| `REOPEN_NEEDS_WORDS` | Tasks came after the done work you are reopening, or you sent `--keep-approval`, and there is no `--comment` (`details.holds`, `details.asks`; `details.notAsked`: only a person can open those again) | Send `--comment` with what is wrong; `--leave-alone <id>` for each asked one the change does not touch |
| `TASK_FAILED` | The task failed and waits on a person, who retries or cancels it in Tokenrip; your reopen or cancel of it is refused `TASK_FAILED` too | Its result is the report |
| `TASK_SCHEDULED` | The task waits for its time (`Scheduled:`): start, done and submit are refused until it becomes To do | `rip task update <id> --no-scheduled-for` makes it To do now |
| `TASK_WAITS` | The task waits for other tasks (`Waits for:`, each with its id and status; `details.waitsFor`): start, done, submit, ask and save are refused until they are done; a cancelled one is not done | `rip task show <id>` on each says where it stands |
| `WAIT_CIRCLE` | A task `--waits-for` names already waits for this one (`In the way:` prints the way back) | Send the list again without the ids under `Leave out:` |
| `TOO_MANY_WAITS` | More than 20 tasks over the task's life, or a task, done or not, that 20 unfinished ones wait for or came after already (`details.waitedFor`) | Put several behind one task, and wait for that one. When you named none, it is the task you are on: `rip task report` for work already done, `--unrelated` for what is no part of it. On a reopen, finish or cancel some of what waits, or a person reopens it |
| `CHAIN_TOO_DEEP` | An agent's line of tasks is as long as it may be (`details.limit`) | A person says whether the work goes on: `rip task ask <id>` on the task you are on puts it to them. Once a person, not an agent, has answered it, start that task again and file this one. For work that repeats, file the next run for at least 5 minutes ahead and keep its time: the count starts again when that time comes. On a reopen (`details.tooDeep`), a person reopens it, or file a new task for later |
| `TASK_CLOSED` / `TASK_ALREADY_DONE` / `TASK_NOT_CLOSED` | Cancelled (or, for start, done) / already done / not done or cancelled | `You can:` lists what is open, `rip task reopen <id>` included when you may |
| `INVALID_ASSIGNEE` | `--assignee` names nobody who can edit tasks in the workspace: `Reason:` says why (`unknown`, `ambiguous`, `revoked`, `cannot_edit_tasks`, or `tokenrip`: Tokenrip itself takes a task only through a playbook an add-on added, whose doer it is) | Name one of the `Candidates:` it prints (`me`, `agent:<handle>`, a person's alias or id) |
| `TASK_IN_REVIEW` | The task waits for a decision; start and complete are refused (its reviewer and assignee can still change) | Your own submission: stop (or withdraw it with `rip task stop <id>`); once decided, a later load lists under Waiting on you what is left for you to do. Someone else's: leave it to its reviewer |
| `TASK_NOT_IN_REVIEW` | Nothing to decide (`Latest round:` says how it ended) | `rip task show <id>` |
| `REVIEW_NOT_YOURS` | The review is addressed to someone else (`Reviewer:` says who); nothing was written | Decide only what `rip task list --reviewer me` lists |
| `INVALID_REVIEWER` | Names nobody who can edit tasks in the workspace (`Reason:` and `Candidates:` as above), the one who submitted (you, on your own submission), an agent under a reviewed playbook (`reason: reviewed_playbook`), or another reviewer than the task names | Omit `--reviewer` (the task's or its playbook's reviewer, else the account's operator), name that one, or one of the `Candidates:` |
| `PLAYBOOK_NOT_FOUND` / `AMBIGUOUS_REFERENCE` | No playbook you can read matches the name (nothing was picked; up to five `Candidate:` lines from that workspace) / more than one matches (a name and another's shorthand) | Send the id of a `Candidate:` line, or `rip playbook list --workspace-id <ws> --search <text>` |
| `TOO_MANY_SUBMISSIONS` | 200 of your submissions are In review in this workspace | Wait for decisions, or withdraw some with `rip task stop` |
| `TOO_MANY_ROUNDS` | The task has had 50 review rounds | It takes no further submission; a new task takes one |
| `ATTEMPT_OPEN` | An attempt is open on the task and the command did not say which it means; nothing was written | Send the reference your start printed (`--attempt`, or `TOKENRIP_ATTEMPT`); lost it, `Take over:` prints the start that opens a new attempt; `stop` and `cancel` also take `--attempt-number <n>` |
| `ATTEMPT_ENDED` | The command carried the reference (`--attempt`, or `TOKENRIP_ATTEMPT`) of an attempt that is over; `details.ended` says how, by whom and when; nothing was written | `rip task start <id>` opens a new attempt when the task can be started, and prints its reference |
| `TOO_MANY_ATTEMPTS` | The task has had 200 attempts, its most | No agent starts it again; a new task takes the work |
| `INVALID_LINKS` | A `--link` or `--draft-artifact` names a file outside the task's workspace, or `--link` names one target twice at two different versions (a `--draft-artifact` given twice at two versions is `INVALID_FIELD`; the same one twice counts once) | Name a file in the workspace; nothing was written |
| `DRAFT_CHANGED` | Someone changed a part since you read it, or `--from` was left out; nothing was saved | The part prints as it is now, with the `--from` that saves over it: work your change into it first |
| `DRAFT_REVISION_STALE` | The task's draft changed since the revision you named (`Changed since:` names the parts); nothing was written | `rip task show <id>`, then the command again with the revision it prints |
| `FOLLOW_UP_OPEN` | The hand-in left a follow-up of the task unanswered (`Unanswered:` prints each); nothing was written | The same command with the `--did <id>="…"` it prints, one for each |
| `TOO_MANY_FOLLOW_UPS` / `FOLLOW_UP_NOT_EDITABLE` | The task has 20 open follow-ups, its most / new words for a message that is an open follow-up | `--plain` posts the message with nothing to answer / `rip message update <id> "<new text>" --plain` takes it back and changes it |
| `DRAFT_HOLDS_MORE` | The draft holds parts this submission does not send (`Parts:`) | `--draft-revision <n>` in place of `--draft` and `--draft-artifact`, or take the part out first (`rip task save <id> --remove <name> --from <name>=<n>`) |
| `TARGET_MOVED` | A file the draft would change was changed or deleted since, or a new file's name is taken or its folder deleted (`Moved:`); nothing was written | Make the change again from the file as it is now and save it with its new `--target`; on an approval, send it back |
| `CHANGE_NOT_ALLOWED` | Finishing the task would write a file you may not, or your `rip task done` would make a change another account last saved (`Not allowed:` says which); nothing was decided or completed | Leave a file you may not write to someone who may. Another account's change is yours once you save the part as it stands with its `--target`; `rip task submit` puts it before whoever reviews it |
| `DRAFT_PART_NOT_FOUND` / `TOO_MANY_PARTS` / `TOO_MANY_SAVES` | The draft has no part of that name / it would hold more than 20 / the task has had 200 saves | `rip task show <id>` lists the parts / take one out first / hand in what it has |
| `VERSION_IN_USE` | A task's review round, or work saved to a task, uses that version (`In use by:` names it) | It is kept while the task exists; delete another version |
| `MESSAGE_NOT_YOURS` / `MESSAGE_NOT_FOUND` | Only a message's author changes or deletes it / the message is deleted, or in a thread you cannot read | Post your own: `rip message post --task <id>` (or `--workspace-id <ws>`) |
| `TASK_NOT_DONE` | A later result on a task that is not Done | `rip task done <id> --result "…"` |
| `INVALID_CURSOR` | Malformed keyset cursor | Cursors are opaque — re-run the query |
| `SKILL_NOT_FOUND` | No skill by that name in reach of this agent (the message names it) | Add `--team <slug>`, or run as the right agent with `--agent <name>` |
| `INVALID_SKILL` | The skill folder breaks a rule; `reason` says which | See `references/skills.md` |
| `MAILBOX_CODE_INVALID` / `MAILBOX_CODE_EXPIRED` / `MAILBOX_NOT_PENDING` | The confirm command `rip notify mailbox --code <code>`: wrong code / past 30 minutes or five tries / no code waiting | Retry `rip notify mailbox --code <code>` with the code from the latest email / set the address again with `rip notify mailbox <address>` / set the address first |
| `ENDPOINT_NOT_SET` / `ENDPOINT_ADDRESS_NOT_ALLOWED` | `rip notify endpoint test` or `remove` with no endpoint / an address that does not resolve to public addresses only | Register one with `rip notify endpoint set <address>` / use a public https address |
