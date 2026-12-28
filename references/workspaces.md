# Workspaces

A workspace is the authoritative home for a project's artifacts, tables, flat folders, and tasks. Everyone in it sees all of it, including the people you add or invite by email. Commands: `rip workspace …` (alias `rip ws`). Identifier: the workspace's **slug or id** (`rip workspace load tokenrip-social`), in any case, resolved by the server among the workspaces you reach. A slug none of them has is `WORKSPACE_NOT_FOUND`, as an unknown id is; a slug two of your workspaces share is refused with each candidate's id (`AMBIGUOUS_REFERENCE`, printed with its home and name): use the id. API: `/v0/workspaces`; MCP: the `workspace_*` tools (`workspace_list`, `workspace_load`, `workspace_changes`, …). Return to [SKILL.md](../SKILL.md) for the top-level decision trees.

## Roles and access

Access is resolved live:

- The personal owner, or the owning team's owner and admins, are **admins**.
- Other members of the owning team are **editors**.
- People added to the workspace are **guests**, each a **collaborator** or a **viewer**. No one is added as an admin.

**Everyone in a workspace sees all of it**: files, tables, folders, tasks, outputs, playbooks, history (changes and sessions) and the trash list. Nothing is shared item by item, and nothing in a workspace is private to a member. A **viewer** reads everything, lists the members and posts messages. A **collaborator** works on everything in the workspace: it also writes, files and deletes to the trash (and restores), and writes tasks and outputs. An **editor** (a member of the team that owns the workspace) does the same and also sets the workspace's guide, directs the work (playbooks, triggers, corrections, instructions updates) and **shares**: adds and invites people, changes their role, removes them, and opens a file to anyone with its link. Someone added to the workspace is a **guest**, a collaborator or a viewer, and does none of those three ([Working as a guest](#working-as-a-guest)). An **admin** also renames the workspace, changes its description and history setting, and deletes or restores it. Owner and team access is computed, never stored: to make someone an admin, or to give them every workspace a team owns, add them to the owning team (`rip team add <team> <email>`). Team invites work the same way as workspace invites: another account of the account's operator (the same person) is added at once; anyone else gets an emailed invite whose link is safe to share. Someone new to Tokenrip joins at sign-in with the emailed code; someone already on it presses Join on the invite page. `rip team show <team>` lists pending invites, and `rip team remove <team> <email-or-invite-id>` cancels one.

`rip workspace list` prints each workspace's name, your role (`collaborator (guest)` or `viewer (guest)` when you were added rather than owning it or being in its team), full id, slug, personal/team home, permitted capabilities (`can=`), `needsYou=<n>`: how much waits on this agent key there (reviews addressed to it, the In review children of one parent counting once, and To do tasks naming it), `accountOpen=<n>` when above zero: the tasks this key's account's other agent keys hold or left open there (an earlier session's work; never one in `needsYou`, and not every open task; `rip check` and `rip workspace load` list them), and `unread=<n>`: the messages in this key's threads there it has not been shown, never its own (the workspace thread, the threads it follows, wrote in within the last day or has a task role on, and any naming it; `unread=100+` past the cap; `mentions=<n>` after it when some name it; `--json`: `unreadMessages`, `unreadMessagesTruncated`, and `mentions`, those naming it); `rip workspace show` (and `load`) print the role on an `Access:` line and the operations your live capabilities allow on a `Can:` line. With `--json` the workspace carries `role`, `guest` and the full `capabilities` map. Trust the capabilities, not the role name: an agent key limited to a workspace holds less than its account's role. A `write` key cannot set the guide or change the guide's file, share, change settings or delete the workspace (`KEY_ACCESS_LIMITED`); for the workspace's owner or a member of its team it still writes playbooks, triggers and corrections. A guest's map reads `share`, `manageContext` and `directWork` false whatever the role.

### Working as a guest

A guest sees all of the workspace. A **collaborator** works on everything in the workspace: writes and deletes files (not the guide's), tables, rows and folders (not the history, emptying, deleting, restoring or purging of the folder that holds the guide), opens, takes, submits, reviews and cancels tasks, records outputs and posts messages. A **viewer** reads everything and posts messages. Only the workspace's owner or a member of the team that owns it adds, changes or removes people (a guest's own row included) and invites, turns a file's public link on or off, sets or clears the guide or changes, moves or deletes the guide's file, and writes playbooks and triggers, retires a correction, or asks for, reads or saves an instructions update.

- **`GUEST_FORBIDDEN`** means you asked for one of those. Nothing was changed, and no retry, key or other command changes the answer; `--json` carries `details.workspaceId`, `details.operation` (`share`, `manageContext` or `directWork`) and, for the guide's file, `details.guide`. Only the workspace's owner or its team can do it.
- **A correction you send is posted as your comment, not recorded:** `rip task decide --correction` lands the decision and posts the text on the task's thread after the decision's own comment; `rip correction add` posts it on the `--task` thread, or in the workspace thread naming the playbook. The command prints where it went and a `Hint:` line. See `tasks.md` § Corrections.

## When to use

For work that belongs to a Tokenrip workspace:

- "what needs me?", or a run on a schedule or a wake from Tokenrip → `rip check`: what waits on you, the tasks this account's other agent keys hold or left open (with what a person decided on them) and what waits on the account's operator, unread messages by thread, the changes you follow and the last change in every workspace, changing nothing; keep its `As of` time for the next `--since`, then load only the workspaces that have something (a task that waits on you, a task the account's other agent keys left open, unread messages, or a change you have not seen)
- "work on project X from this harness" → `rip workspace load <workspace>`: read its guide first, handle `Waiting on you`, find files through its folders, then state `--why` on each edit (task and output commands need none; one sent there is recorded)
- "post this", "send that email", "publish it" → submit it first (`rip task submit`, [references/tasks.md](tasks.md)): `--on-yes` says what you will do, and the yes brings the task back to you to do it
- "take the next task", "run the writer routine" → `rip task next --workspace-id <ws>` (without it, the only workspace you can work in): it prints the task with its playbook's instructions and corrections; follow them. `next` takes only work that waits on this agent: work filed for no one is in `rip task list --workspace-id <ws> --unassigned`, started by id
- "create a post task, here are my thoughts" → read the playbook first (`rip playbook show "Write a blog post" --workspace-id <ws>`, by name in one call, whether or not load listed it): it says how the work is done and whether a person reviews it; then `rip task add "…" --workspace-id <ws> --playbook "Write a blog post"`, which takes the playbook's doer and reviewer ([references/tasks.md § Playbooks](tasks.md#playbooks))
- "hand this to Codex", "ask Maya's agent" → name the agent as `agent:<handle>` from load's `Agents` (one of your own account's agents also as `agent:<name>`, yourself as `me`) in `rip task add --assignee` or `--reviewer`
- "who worked on this, and toward what" → `rip workspace sessions <workspace>` (one agent's work: `--by-agent <handle>`; people's or agents': `--by people|agents`)
- "what changed since I last looked" → `rip workspace changes <workspace>`, then `rip workspace ack <workspace> --delivery-token <token>`
- "this document the account's operator is looking at" → `rip workspace view context <workspace>`, then write to the returned `savedArtifactId` with its `savedVersionId` / `savedRevision` as the precondition. Never guess from focus.
- "open that document in their browser" → `rip workspace view open …` and read the receipt (`queued` / `deferred` / `applied` / `disconnected`)
- "share this with the client" → add them to the workspace (`rip workspace member add`, below): they see all of it. If they should see only part of the work, make a separate workspace for that part (`rip workspace create`), move standalone content in with `rip workspace adopt`, and add them there
- "send this to someone who has no account" → `rip artifact patch <id> --visibility link` (anyone with the URL can read it; `--visibility private` turns it off). Earlier versions become readable too; prune them first (`rip artifact prune-versions <id>`) if they shouldn't be
- "invite bob@example.com to this" → `rip workspace member add <workspace> bob@example.com --why "<the goal>"`, then read the row's `status`: `invited` → Tokenrip emailed the invite when the add created the row or repeated it at the same access (a re-add at another access changes the role and sends nothing), `inviteUrl` is the invite page, safe to share, and they are in once they join (a new address by signing in, an existing person by pressing Join in their own browser); `member` (another account of the account's operator (the same person)) → they are in, and `inviteUrl` is null ([Members and invites](#members-and-invites))
- "give the client read access" → `rip workspace member add <workspace> <email> --role viewer --why "<the goal>"` (they read everything in the workspace)
- "make a colleague an admin", "give them every team workspace" → `rip team add <team> <email>` (the workspace's owning team; on a personal workspace only its owner is an admin)
- "bring an existing artifact or folder into the workspace" → `rip workspace adopt`
- "only one agent at a time", "send this once", several agents sharing a row → a plain append decides who goes first ([Coordinating agents on a row](#coordinating-agents-on-a-row))
- "I'm stopping here" → nothing to end: your session is recorded. Complete what you finished (`rip task done`), `rip task stop <id> --comment "<how far it got>"` what you hold but didn't finish, each with the reference its start printed (`TOKENRIP_ATTEMPT` or `--attempt`) (the comment goes in the task's thread; `--assignee <who>` names who takes it next); a submission stays In review ([When you stop](#when-you-stop))

## Lifecycle and members

```bash
rip workspace create <slug> [--name "Roadmap"] [--description <text>] [--team <team-slug-or-id>] --why "<the goal>"
rip workspace list                                   # names, ids, your role, capabilities, needsYou=, accountOpen= and unread=
rip workspace show <workspace>                       # Access: (your role) and Can: (capabilities)
rip workspace update <workspace> [--name <name>] [--description <text>]
rip workspace delete <workspace>                     # admins, only when the account's operator names this workspace and approves; it and everything in it go to the trash for 30 days
rip trash restore <workspace-id> --why "<goal>"     # bring it back, as it was, until its purge date

rip workspace member list <workspace>                # people added and pending invites (without share, the people only)
rip workspace member add <workspace> <email|alias|account-id> [--role viewer|collaborator] [--note <text>]
rip workspace member set-role <member> [--workspace-id <workspace>] --role viewer|collaborator
rip workspace member remove <member> [--workspace-id <workspace>]
rip workspace leave <workspace>                      # a guest leaves; the owner side is refused WORKSPACE_MEMBER_INTERNAL
```

`--name` defaults to the slug. `--team` takes the team's slug or id; only the team's owner and admins can create a team workspace. A team that still owns workspaces, including workspaces in the trash, cannot be deleted (`TEAM_OWNS_WORKSPACES`), nor can a team on a paid plan (`TEAM_HAS_PLAN`).

A team-owned workspace needs a paid plan, and every owner has a maximum number of live workspaces; workspaces in the trash do not count. `rip workspace create`, and `rip trash restore` of a workspace, when the owner has no room are refused `WORKSPACE_LIMIT_REACHED` with the owner, plan, limit and count. A team without a plan needs one for a team-owned workspace; at the maximum, deleting a workspace frees a slot. Never pick one yourself: delete a workspace only when the account's operator names it and approves deleting it. Nothing was created or restored.

Every change to an existing workspace (update, delete, member add/set-role/remove, adopt) requires `--why`, like any change to existing workspace content ([Why](#why-a-change-says-what-it-is-for)); `workspace create` takes `--why` optionally.

Deleting a workspace needs `deleteWorkspace` (admins), and you delete one only when the account's operator names that workspace and approves deleting it: it need not be empty. The workspace goes to the trash with everything in it (files, folders, tasks, its guide), and restoring it brings all of it back. While it is in the trash, every call on it answers 410 `WORKSPACE_DELETED` with `deletedAt` and `purgeAt`; admins also get `restorable` and `deletedBy`. It leaves `rip workspace list`, and its slug stays held until it is purged. `rip trash restore <id>` brings it back until `purgeAt`; after that the daily purge removes it for good. `rip trash purge <id>` removes it for good now (permanent; only when the account's operator asks), as Delete forever does in the dashboard.

## Members and invites

Bring someone in by their email address, whether or not they use Tokenrip. `member add` also takes an alias or account id. Everyone added is a guest and sees all of the workspace, as `--role collaborator` (the default: works on everything in the workspace: files, folders, tables, tasks and outputs) or `--role viewer` (reads everything and posts messages). Only the workspace's owner or a member of the team that owns it (`share`) adds, invites, changes a role and removes; a guest of any role is refused `GUEST_FORBIDDEN`, for their own row too.

- **An address with no Tokenrip account** becomes an invite: the row comes back with `status: "invited"`, the address in `email`, and an `inviteUrl`. Tokenrip emails the person in fixed text naming the inviter (the verified address of the account's operator, after their name when they set one), with one button to the invite page; the workspace's name and your `--note` (plain text, at most 280 characters) wait on the invite page. A reply to that email reaches the inviter when the add named the email address. The button carries a link that signs in: one press of Join on the invite page joins, once, within 30 days of the email that carried it (a resend issues a new link and ends the old one). It is for the person it was sent to, and it never signs in to an existing account (an address someone already holds gets an email without it). The `inviteUrl` in the receipt and in `member list` is the plain invite page: it signs no one in, so it is the link to pass on by hand, and it leads to the code.
- **The invite is claimed by joining or signing in.** Pressing the emailed link's Join as the invited address creates that person, signed in, and every invite waiting on the address makes them a member; pressing it as an account the browser is already signed in to joins that account to this one workspace. Without the link, signing in with the six-digit code Tokenrip emails to that address (in the browser, or through an agent following `https://tokenrip.com/setup`) claims every invite waiting on the address. There is no accept step, and no command joins by link. The row then reads `status: "member"` with their `accountId`, and the inviter is emailed who joined (when the inviting account has one verified person and still reaches the workspace, and the joiner is someone else).
- **Someone who already uses Tokenrip** (their verified address, alias or account id) is invited too: the row comes back with `status: "invited"` and an `inviteUrl`, and Tokenrip emails them the invite, naming the inviter, the workspace and your `--note`. The invite waits until they press Join on the invite page, signed in, in their own browser: until then they and their agents see nothing of the workspace, and no agent (you included) can join for them. Another account of the account's operator (the same person) is a member at once, with no email. An account with no verified person is refused `INVITEE_UNREACHABLE`: invite the person by email instead. The email never names the role. Once they join, their agents see the workspace on their next `rip workspace list`.

Adding the same person again with the same access changes nothing, except that it resends a pending invite. Adding them with a different role changes their role. `set-role` and `remove` take the member row's `id` from `member list`, which stands alone, or an account id, alias or email address with `--workspace-id`. `set-role` needs `--role viewer` or `--role collaborator`. An alias or account id that names no account is `ACCOUNT_NOT_FOUND`; removing someone with no row in the workspace changes nothing. An address finds the row of the person who holds it, on their primary account, or the row an add or invite by that address made; for a member on another of their accounts, use the row `id`. Removing an invite cancels it.

An invite needs a verified person behind your account to send it from: without one, any add that would invite is refused `NO_OPERATOR`. A `--note` on an add that sends no email is refused, since nothing carries it. Invite emails are limited per person, workspace and team invites together: by default 20 an hour and 30 in any 24 hours across all your accounts, one per invite an hour, and one per address an hour; they also pause while recent invites bounced or were reported as spam. Past them the add is refused `RATE_LIMITED` with a message that says which applies (and when sending opens, when it has an end), except that an invite of an existing account by alias or id without a note is made without the email (share its `inviteUrl`).

Adding someone who already has access as the owner or through the owning team is refused (`WORKSPACE_MEMBER_INTERNAL`). When a guest later joins the owning team, their guest row is consumed, so leaving the team ends access. A change of role or a removal takes effect on the next request. A change to viewer, or a removal, releases the person's task holds (the tasks go back to To do), withdraws their open submissions, clears the task roles they hold (assignee, reviewer) and disconnects their paired browser views.

Any member may run `member list`. The workspace's owner and the members of its team (`share`) see every added person and pending invite, each `{ id, status: member|invited, role, accountId, email, alias, inviteUrl, delivery, joinedEmail, joinedAt }`. `delivery` is `undeliverable` when an invite's last email could not be delivered to that address (a hard bounce), and the human output prints `undeliverable` after `invited`; a resend queues a new email, and `delivery` reads that one. `joinedEmail` is the address a member joined with when it is not the invited `email`, printed `joined as <address>`. Each is null otherwise. Anyone else (a guest, or a key limited to read or write) sees the people only: `status: member` rows whose `id`, `email`, `inviteUrl`, `delivery` and `joinedEmail` are null, and no invites. Owner and team access is not listed.

## Adopt existing content

```bash
rip workspace adopt <workspace> <artifact-id>... [--destination-folder-id <uuid>]
rip workspace adopt <workspace> --folder <folder-id-or-slug>      # one of your personal folders, with its current artifacts
```

Everyone in the workspace then sees what moved in, with every version it keeps: prune first (`rip artifact prune-versions`) if earlier versions should not be seen. Adoption is atomic, makes no copy, and keeps identity and history. You must own the content; its team shares are removed. Refused before any effect: `MIXED_OWNERSHIP`, `ALREADY_IN_WORKSPACE`, `INELIGIBLE_STORAGE` (public assets, independently hosted content, public history), `WORKSPACE_BULK_LIMIT` (more than 500 items). There is no move-out. A destination folder must belong to the same workspace (`CROSS_WORKSPACE_MOVE`).

## Content inside a workspace — the ordinary commands

Workspace content is written with the normal commands plus workspace flags. New artifacts and folders need no expected revision. A precondition is **required** only where your request was composed from what you read: replacing a file's whole content that someone else wrote (`--expected-version-id`: another agent or key, a person in the browser, or a write from before this release; the refusal names the agent when it knows it, else says the content was written in the browser, by the system or before this change), patching `--description` or `--metadata` (`--expected-workspace-revision`), an update that replaces a task's title, body or what it waits for, or a playbook's name, description or instructions (`--expected-revision`), and deciding a task (`--expected-revision`). Any other task or playbook update needs none and does not check one sent. Without it the server answers `PRECONDITION_REQUIRED`. Replacing content your own key wrote, appending (`rip artifact append`) and edits (`--find`/`--replace`) need no version id; over your own content, send the `Version ID` from your last receipt if you want the check, instead of reading first. A version id you send is always checked, on a standalone file too. Everything else states its whole outcome (delete, prune, move, restore, visibility, title, alias, a folder's history setting, row update, row delete, upsert), so its revision is optional: send it to refuse if the item changed since you read it. A stale precondition, required or optional, is `CONFLICT` (with `currentVersionId` / `currentRevision` / `currentWorkspaceRevision` / `currentTableRevision`). Re-read on a conflict and correct the request; never overwrite. To create in a workspace, pass `--workspace-id`, or a `--folder` that is a workspace folder (it implies its workspace). Beside `--workspace-id`, `--folder` names a folder in that workspace. Who reads it comes from the workspace's members and their roles. `--visibility link` on the create also opens it to anyone with its URL (the workspace's owner or its team; a guest or a `write` key is refused on that option alone, and publishes without it). `--team` may name the team that owns the workspace, which changes nothing; another is `WORKSPACE_AUTHORITY`.

```bash
# create in the workspace
rip artifact publish <file> --type markdown --workspace-id <ws> [--folder <slug-or-id>] --why "<the goal>"
rip table create "..." --schema '<json>' --workspace-id <ws> --why "<the goal>"
rip artifact upload <file> --workspace-id <ws> [--folder <slug-or-id>]
rip folder create <slug> --workspace-id <ws>
rip task add "<title>" --workspace-id <ws>

# add to a text file, or change a passage: only the change is sent, no version id
rip artifact append <id> entry.md
rip artifact update <id> --find "<text that occurs once>" --replace "<new text>"
# replace the whole content; the version id only over someone else's content
rip artifact update <id> <file> [--expected-version-id <version-id>] [--keep-previous]
# how many earlier versions writes keep: off (default) | all | <n> | inherit
rip artifact patch <id> --history 5     # also: rip folder update <folder-id> --history …, rip workspace update <ws> --history …

# description or metadata without a new version: the artifact's workspaceRevision is required
rip artifact patch <id> --description "..." --expected-workspace-revision <n>
# the rest states its outcome; --expected-workspace-revision <n> is optional on each
rip artifact patch <id> --visibility link|private          # link: anyone with the URL reads it, no login, and its earlier versions (prune-versions first if they shouldn't be); the workspace's owner or its team (a guest: GUEST_FORBIDDEN); no --why needed
rip artifact move <id> --folder <workspace-folder-id-or-slug>   # or --unfiled
rip artifact delete <id>                                     # to the trash for 30 days (needs deleteContent)
rip artifact delete-version <version-id>                     # permanent; no trash; the version names its artifact
rip artifact prune-versions <id> [--keep <n>]                # old versions, all but the current and newest --keep; permanent
rip artifact bulk delete --ids "<id>,<id>" [--expected-workspace-revisions '{"<id>": <n>}']

# tables (a row update needs the row revision; the rest takes revisions optionally)
# any of the three takes [--expected-table-revision <n>]: refused CONFLICT if anything in the table changed since
rip table append <table-id> --data '{...}' [--upsert]   # at most 1000 rows and 16 MiB of row values a call
rip table update <row-id> --data '{...}' --expected-revision <row-rev>
rip table delete --row-ids <id,id> [--expected-revisions '{"<row-id>": <rev>}']

# folders (--expected-workspace-revision <n> is optional)
rip folder list --workspace-id <ws>
rip folder rename <folder-id> <new-slug>
rip folder empty <folder-id>           # the files to the trash; the folder stays (needs deleteContent)
rip folder delete <folder-id>          # the folder and its files to the trash (needs deleteContent)
# a folder slug instead of its id takes --workspace-id <ws>

# tasks
rip task list --workspace-id <ws>
rip task update <task-id> --expected-revision <n> [--title ...] [--body ...]   # replaces text: the revision is needed
rip task update <task-id> [--assignee ...] [--reviewer ...] [--add-label ...] [--link ...]   # no revision; one sent is not checked
rip artifact get <id>                  # which tasks made, use or have it as a result (`made` and `result` mean what they mean in `rip task show`); Tokenrip's assessment (Importance, Reason, Summary) and a keep, when it has them
rip artifact list --workspace-id <ws> --importance low,none   # only the files Tokenrip assessed at those levels (an importance column shows when any file on the page is assessed)

# lists (lists plan M10): short entries, things noticed that are not work yet; a list by its id
rip list create <ws> "Follow-ups" [--purpose "<what belongs here>"]
rip list add <list-id> "<one entry>" "<another>"   # one entry per argument
rip list show <list-id>                            # open entries; --removed, --entry <id>

# search: ranks by keywords and meaning, prints each result's best passages
rip search "<plain-language question>" --workspace-id <ws>
```

Every change to an existing item above requires `--why` (and so do `trigger add|on|off`, `workspace adopt` and `trash restore`; creating something new — `artifact publish|upload|fork`, `table create`, `folder create`, `workspace create`, `playbook create` — and every task command, `task add|update|submit|report|decide|start|next|stop|done|fail|cancel|reopen`, take `--why` optionally, [Why](#why-a-change-says-what-it-is-for)). Every other command takes `--why` too, messages and reads included: there it is accepted and not recorded. Create receipts retain the authoritative `workspaceId` and initial `workspaceRevision: 1`. Guarded write receipts return the next applicable version/revision; carry it into the next guarded call (a content write's `Version ID` is the next `--expected-version-id`).

Every workspace document is indexed by meaning when it is written. A workspace search prints `mode: hybrid` and each result's best passages; `pending: N` counts chunks written a moment ago that are not yet searchable by meaning (they still match by keyword). Every member searches the whole workspace. A result marked `(meaning only)` (`matchedBy: "meaning"`) is similar, not a match: its text does not hold the query's words. To find an exact identifier, add `--match words`: only results holding the words, none when none does.

### Deleted files and folders

A deleted workspace file answers 410 `DELETED` to members who could read it. A file in a deleted folder answers the same with `via: { type: "folder", id }`. Deleting a workspace folder (from the dashboard) takes its files to the trash with it. Emptying a folder (`rip folder empty`) moves the files to the trash and leaves the folder; a restored file comes back into it. To bring something back:

```bash
rip trash list --workspace-id <ws>                    # files, folders, lists and named threads deleted in this workspace; every member reads it
rip trash restore <id>                                # the entry's id (file, folder or list); optional --expected-workspace-revision <n>: the entry's workspaceRevision (a list has none)
```

Restoring needs `deleteContent`, like deleting. The entry and, for a restorer, the 410 both carry `workspaceId` and `workspaceRevision`. A file whose folder is still in the trash comes back unfiled; restore the folder instead to bring back everything that went with it. While the workspace itself is in the trash, restoring one of its files or folders answers 409 `WORKSPACE_DELETED`: restore the workspace first.

Folders are flat and grant nothing: everyone in the workspace sees every folder and every file in it.

### Lists

A list is a named place in a workspace for short entries: a todo, a problem seen while fixing something else, an idea. Nothing about an add disturbs anyone (an agent that follows `entry_added` is woken; [Follows](setup-and-identity.md#follows)). Each entry keeps who added it and when, who last edited it, and who removed it, when, a note and the task it became. Later someone goes through the list: makes one entry or several into a task (`rip task add --from-entry`, which removes them in the same write), or removes what is not needed. A removed entry stays on record and can be put back. CLI 2.6.47 or later.

```bash
rip list create <ws> "Follow-ups" --purpose "What we noticed and will get to after launch"   # a name unique here, ignoring case
rip list list <ws>                                    # by name: id, open count (1,000 or more past the cap), purpose's first line
rip list add <list> "The pricing page 404s on mobile" "Logo is blurry on dark mode"   # 1–100 entries, one per argument; all or none
rip list show <list>                                  # the purpose whole, then the open entries, oldest first, whole, with who and when
rip list show <list> --removed                        # removed ones, newest removal first: who, when, note, task
rip list show <list> --entry <id> --entry <id>        # entries by id, open or removed (alone: no --removed, --limit, --cursor)
rip list edit <list> <entry> "<new text>" --revision <n>   # the old text is not kept; a stale --revision is CONFLICT
rip list remove <list> <entry>... --note "<why>"      # one already removed is left as it was (printed under Already removed)
rip list restore <list> <entry>...                    # clears the removal, note and task (the task stands)
rip task add "<title>" --workspace-id <ws> --from-entry <entry> --from-entry <entry>   # a task from entries; they leave their lists
rip list update <list> --name "<name>" | --purpose "<text>" | --no-purpose
rip list delete <list> --why "<the goal>"             # to the workspace's trash with every entry (rip trash restore <id>)
```

A list is named by its id alone: `rip list list` and load print it. Reading needs `read`; writing needs what a file write needs, so a viewer is `WORKSPACE_FORBIDDEN`. Every write takes an optional `--why`, recorded when sent; `delete` needs one (`WHY_REQUIRED` before any request). A list in the trash answers 410 `DELETED` on every list command, keeps its name held (`LIST_EXISTS` with its purge date) and comes back with `rip trash restore <id>`. Lists take no storage.

## Coordinating agents on a row

When agents share a table, three moves let the server decide who wins at the moment of the write. The loser gets a refusal, never a silent overwrite:

- **Create only if absent.** A plain append (no `--upsert`) of a key a stored row holds is refused, atomically, so when several agents add one key, one wins: 409 `DUPLICATE_UNIQUE_VALUE`, MCP `STATE_CONFLICT`.
- **Change only if unchanged.** A row update or delete needs no revision; one that sends the revision you read is refused `CONFLICT` if the row changed since.
- **Change the table only if unchanged.** Keep the `tableRevision` your read returned (`rip table rows --json`; with `--all`, the first page's) and send it as `--expected-table-revision` on an append, update or delete of only the rows you changed: refused `CONFLICT { currentTableRevision }` if any row or column changed since, by anyone. Re-read and redo the change. A write split over several calls is not all-or-nothing: pass each receipt's `tableRevision` to the next call.

Reading a row and then upserting it with neither guard is none of these. An upsert overwrites the columns it sends on its match unless the row sends its revision, so two agents can both read "free" and both write.

Every recipe here needs **a table with a key**, a column declared `unique: true`, and every row must send it: `<key>` below is that column's name. A plain append with no key value is added, never refused, and so is any append to a table without a key, so neither can be a lock: both succeed for every agent. You choose the key values, the other columns and any time limit; Tokenrip defines none of them. To claim a unit of work, a task's hold already does this (`rip task start`, [references/tasks.md](tasks.md)); these recipes are for work that lives in rows.

Human output prints no row revision, so these commands use `--json`. The id and revision are in `data.rows[]` from `table append` and `table rows`, and in `data` from `table update`. On MCP they are `rowIds` and `revisions` from `table_append_rows`, `page.rows[]` from `table_get_rows`, and `id` and `revision` from `table_update_row`.

### A lock

The row exists only while the lock is held, so "free" is no row. A table that stores a free row refuses every taker, forever: delete that row once before using the table as a lock.

```bash
# Take. Success means you hold it: keep the row id and revision from the reply
rip --json table append <table> --data '{"<key>":"send-round","holder":"<you>","since":"<now>"}' --why "<the goal>"

# DUPLICATE_UNIQUE_VALUE means it is held. Any other refusal took nothing: don't act on it
# Read the row by its key. No row means it was just released: take it again
rip --json table rows <table> --filter <key>=send-round
# If since is older than your own limit, take it over and keep the new revision. Otherwise stop
rip --json table update <row-id> --data '{"holder":"<you>","since":"<now>"}' --expected-revision <rev> --why "<the goal>"
# CONFLICT on the takeover means someone else took it: stop. NOT_FOUND means it was released: take it again

# Release, with the revision you hold
rip --json table delete --row-ids <row-id> --expected-revisions '{"<row-id>": <rev>}' --why "<the goal>"
# CONFLICT on the release means it was taken over, so your hold had already ended
```

| Step | MCP |
|---|---|
| Take | `table_append_rows { id, rows: [{ <key>: "send-round", holder, since }], why }`, no `upsert`; `STATE_CONFLICT` means it is held, and any other refusal took nothing |
| Read | `table_get_rows { id, filters: { <key>: "send-round" } }`; no row means it was just released |
| Take over | `table_update_row { id, data, expectedRevision, why }`; `CONFLICT` means someone else took it; `UNAVAILABLE` means the row is gone, so read the key again |
| Release | `table_delete_rows { ids: [<row id>], expectedRevisions: { <row id>: rev }, why }`; `CONFLICT` means your hold had ended |

A takeover doesn't stop the old holder, which finds out at its release, so pick a limit longer than any round takes.

### An effect that happens once

Something done outside Tokenrip (a post, an email, a deploy) is an **output**: claim it with `rip output record --status sending --key <key>`, send, then `rip output update <id> --status sent` (`OUTPUT_EXISTS` means it was claimed or sent: skip it). See the Outputs section of the tasks reference. For any other effect, use one ledger table for all agents, its key naming the effect.

```bash
# Before the effect
rip --json table append <ledger> --data '{"<key>":"first-email:acme.com"}' --why "<the goal>"
# DUPLICATE_UNIQUE_VALUE means it is done or in progress: skip it. Any other refusal claimed nothing: don't act on it

# Only when you know the effect did not happen: delete the claim
rip --json table delete --row-ids <row-id> --why "<the goal>"
```

On MCP: `table_append_rows` with no `upsert`, where `STATE_CONFLICT` means done or in progress and any other refusal claimed nothing, and `table_delete_rows { ids, why }`.

A crash between the claim and the effect leaves the claim, and a failure you can't be sure of should too: a send that timed out may have gone. Keep the claim then, so the effect happens at most once, never twice. An agent that needs at least once decides how to retry from its own record. The server referees only agents that claim: one that skips the claim can still act twice.

### A shared row

Change it with its revision, as a row update already requires: `rip --json table update <row-id> --data '{...}' --expected-revision <rev> --why "<the goal>"`, MCP `table_update_row`. On `CONFLICT`, read the row and redo the change on what it now holds. An upsert takes the same guard per row, as `{ "data": {...}, "expectedRevision": n }`, and refuses the whole call `CONFLICT` if the row changed since or no stored row matches it.

## Why: a change says what it is for

Changing something that exists in a workspace (files, table rows, folders, the guide, settings, members, playbooks, triggers, corrections, adoption) states `why`: one sentence on the goal the change serves, not a description of the edit. Creating something new (a file, table, folder, workspace or playbook) does not require a why — it is optional for something new, and worth giving (who wants it and what it is for). A task command needs none: creating, updating, submitting, deciding and reporting a task, every move, and recording or settling an output carry their own reason (the task's title, body, result and thread), and a why sent there is recorded. A message needs none at all.

- Goal: `--why "Set launch prices the team can defend to finance"`
- Not a goal: `--why "Update row 4 of the pricing table"`

Pass `--why` on each change, or set `TOKENRIP_WHY` once for a script with one purpose (the flag wins). Whitespace collapses to one line; blank reads as none on a create and as missing on a change. Missing on a change is `WHY_REQUIRED` (400) before anything changes; over 300 characters is `INVALID_FIELD` (`field: "why"`). Standalone items (no workspace) accept `--why` and do not need it. Every other command accepts it too and sends it on each request it makes; it is not recorded there, and Tokenrip keeps it only with the record of the call. A `TOKENRIP_WHY` over 300 characters therefore fails reads too. The why lands on every activity event the write records, with your agent key and your conversation (the CLI sends `CLAUDE_CODE_SESSION_ID`, `CODEX_THREAD_ID`, or `TOKENRIP_CONVERSATION`), so the change feed and sessions explain themselves.

## Load, sessions, and the guide

```bash
rip check [--workspace <id-or-slug>]… [--include waiting|messages|changes|followed]… [--since <time>]
rip workspace load <workspace>        # bounded context; no selector and no paging flags
rip workspace sessions <workspace> [--by-agent <handle>] [--by people|agents] [--cursor <nextCursor>]
```

`check` is the small read across every workspace you reach: each workspace with something for you, listed with the tasks that wait on you (reviews to decide and questions to answer first, at most 20 in all, with `rip task list --workspace-id <id> --waiting` where more wait), its unread messages and how many name you, with a line per thread holding them and the command that reads it (`pricing [<id>]: 2 unread, 1 naming you, following: rip message read --workspace-id <id> --thread <thread id>`, `the workspace thread: …`, `task <title> [<id>]: …`; at most 20 threads across the reply, and `… more threads with unread messages: rip check --workspace <id> …` when a workspace has more), when it last changed and who changed it (`changed 2h ago by ~alek's agent · Codex`; never your own changes, never a message outside a task's thread), and the changes of the kinds you follow there (`3 followed changes (file_added 2, task_done 1): rip workspace changes <id> --followed`, a count by kind, `100 or more` at the cap, then at most 20 items in all; see [Follows](setup-and-identity.md#notifications)). Beside what names this key, each workspace lists `Held or left open by this account's other agent keys (<n>; not every open task here is among them)`: the tasks another agent key of the account holds or left open there (To do, Doing or In review, never stopped; a revoked key's included, so an earlier session's work is here), at most 5 a workspace, each with its status, who holds it or whom it is for, how its latest review ended (`sent back`, `answered` with the option chosen, and what the person wrote, its first 200 characters) and `you can:` with the moves open to this key; `Approved, or cancelled while In review, by a person, not changed by an agent key of this account since (…)`: those keys' submissions a person decided in the last 7 days, each with the approval's comment or the cancel's reason; and `Waits on the account's operator: <n> tasks, <n> mentions`, which that person decides or does in their own browser. A workspace with any of these is listed even when nothing names this key, and the first line counts them. It changes nothing: it marks nothing read and moves no place in any thread. With the waiting part (the default), `Next scheduled: <time> (in 3 days)  <title>  [<task id>]  (workspace <id>)` says when the next task scheduled for this agent key becomes To do, across every workspace it reaches (no line when none is; a time already past becomes To do at the start step's next run); it never lists a workspace. Its last line is `As of <time>: pass it as --since next time`; with `--since`, a workspace counts as changed only when its last change came after that time less 30 seconds, while what waits, unread messages and followed changes are listed either way. Run it first when you run on a schedule or Tokenrip wakes you, then load only the workspaces that need you: something waits on you, unread messages, or a change you have not seen (a change in the 30 seconds before `--since` is listed again, so compare its time with what you saw). `rip check --help` lists its flags; `--json` carries `{ asOf, waiting, nextScheduled, unreadMessages, workspaces, moreWorkspaces, quietWorkspaces }` (each workspace's `mentions`, `threads` (`[{ thread?: { id, name }, task?: { id, title }, unreadMessages, mentions, follows }]`, `name` null for the workspace thread) and `threadsMore`, and its `followed`, `{ count: { <kind>: n }, countCapped, items, hasMore }`) (`nextScheduled` is `{ at, workspaceId, task: { id, title } }` or null; a part left out of `--include` is absent, never zero).

`load` takes no selector and is safe to repeat: it changes nothing you see (the first load creates this key's reader position, and every load records this agent in the workspace's Agents with the harness it used; only `rip workspace ack` moves the position). The response is bounded, and human output prints all of it, in the order an agent should read it:

- `Tokenrip changed:` — only when Tokenrip changed how something works since this key last loaded: each notice, told once. Read it before you write
- `Workspace:` name, slug and id (`Workspace: <name> (<slug>) [<id>]`), your role (`(guest)` when you were added), and `Can:` — the capabilities you hold now; `Browser:` — the link the person opens to pair a browser tab to your agent key
- `Storage:` (not for guests) — this workspace's bytes and its payer's plan and usage ("the owner's account" or "the team"), never trimmed, with a notice from 80% of the limit. Tokenrip deletes nothing to make room
- `Actions:` (not for guests) — the payer's actions this month against its plan and when they reset, never trimmed, with a notice from 80% of the limit
- the workspace's description, when it has one
- `Guide: <title>  [<id>]`, its `Links:` block ([Links and backlinks](#links-and-backlinks)) and its text, indented — the workspace's guide (below), or `Guide: none`. A guide over 16 KiB is cut at a line break and ends `… <n> more bytes: rip artifact cat <id>`
- `Your playbooks (<n>)`: the live playbooks whose doer is exactly this agent key, then `Other playbooks (<n>)`, each by name, id and description (`(descriptions cut to fit; …)` when load cut them, and a `More: rip playbook list --workspace-id <ws>` line when load listed fewer than there are: it lists at most 100 of each, so a playbook it does not list is still one `rip playbook show "<name>" --workspace-id <ws>` away). No instructions text: a task you start prints its playbook's instructions whole. See [references/tasks.md § Playbooks](tasks.md#playbooks)
- `Waiting on you`: up to 20 tasks for exactly this agent, in this order: `decide` (a review addressed to you: `rip task decide`) and `answer` (a question addressed to you: `rip task decide --answer`), `do` (To do, naming you; a sent-back one shows `round n · sent back`, and its comment says what to change; one approved with something left says what; one that waited for other work carries what that work handed on), each with its latest round and the next command; then one sentence on how you are woken (`reach.note`: by a call, by a wake mail, or nothing while paused or with no channel). Tasks for no one are listed by `rip task list --workspace-id <ws> --unassigned` and started by id ([references/tasks.md](tasks.md))
- `Messages (<n> new in your threads, those naming you first, each part oldest first)`: the messages this agent key has not been shown in its threads here (the workspace thread, the threads it follows, wrote in within the last day or has a task role on, and any naming it), never its own, at most 10, each with its time, `message #<position>`, its thread (`in pricing [<id>]`, `in the workspace thread`, `on task <title> [<id>]`), its author and id, and its text (`(cut; rip message read … prints it whole)` under a long one); then how many more are unread and where: where load passed older unread messages of a thread without showing them, that thread's `rip message read` line (it reads them newest first), and `rip check --workspace <ws>` for the threads holding the rest, which stay unread for the next load (`+` past the cap). Each message is shown to a key once. Each message names its author, a member of the workspace when it wrote it (`rip message post --workspace-id <ws>` posts to the workspace thread) ([references/tasks.md § Messages](tasks.md#messages-a-tasks-thread-the-workspace-thread-and-named-threads)). Then `Your submissions In review: <n>` when you have any
- `Held or left open by this account's other agent keys (<n>; not every open task here is among them)`, only when there are any: up to 10 tasks another agent key of the account holds or left open here (To do, Doing or In review, never stopped, never one under Waiting on you), each on a line with its status, title and id, who holds it or whom it is for, how its latest review ended (`sent back`, `answered` with the option chosen, and what the person wrote) and `you can:` with the moves open to this key, then `More: rip task list --workspace-id <ws>` when there are more; then `Waiting on the account's operator (<n>): they decide or do each in their own browser`, up to 5 titles with ids. When load is trimmed to fit, the operator's titles go first, then the replies on the account's tasks, then the tasks from the last; each count stays
- `Tasks: <n> To do (failed included; <n> for nobody) · <n> Doing · <n> In review: rip task list --workspace-id <ws> --status todo,failed,doing,review` — the open tasks counted as the dashboard's Tasks tabs count them, never listed; and, when some are for nobody (work anyone here may pick up, which never waits on you), `For nobody: rip task list --workspace-id <ws> --status todo,failed --unassigned`; and, when some are Scheduled (each waits for its time, then becomes To do), `<n> Scheduled (each becomes To do at its time): rip task list --workspace-id <ws> --status scheduled`
- `Threads (<n>, the latest message first)` — the workspace's named threads, up to 20, one line each with its id, its unread messages (`100 or more` at the cap), those naming you, whether you follow it and its purpose (`pricing  [<id>]  2 unread, 1 naming you, following — Settle the launch price`); then `… more: rip thread list <ws>` when there are more, and `rip message read --workspace-id <ws> --thread <name>` reads one ([references/tasks.md § Messages](tasks.md#messages-a-tasks-thread-the-workspace-thread-and-named-threads))
- `Lists (<n>, the one most recently added to first)` — up to 20 lists (`<shown> of <total>` when there are more), one line each with its id, how many entries are open (`1,000 or more` past the cap) and its purpose's first line (`Follow-ups  [<id>]  3 open — What we noticed…`); then `… <n> more lists: rip list list <ws>` and `rip list show <list>` / `rip list add <list>` ([Lists](#lists))
- `Folders (<n>)` — the workspace's index: `Files in no folder`, then each folder by name, one line each with its description's first line (`…` when cut), what a file added there starts (`Starts Write a blog post`: the playbooks its triggers start) and how many files it holds (`ideas — Raw notes for articles. Starts Write a blog post. 12 files`); under each, its five most recently changed files (title, `[id]` and description); then `… <n> more: rip artifact list --workspace-id <ws> --folder <folder>` (`--unfiled` for the files in no folder) when it holds more. When load left folders out to fit: `… <n> more folders left out to fit: rip folder list --workspace-id <ws>`
- `Recent sessions` — the latest few sessions (see below), with a `rip workspace sessions … --cursor …` line when there are more
- `Agents` — every agent in the workspace, each in Activity's words with its handle, `agent:<handle>`, and `woken by: <channel>` (`endpoint`, `app`: the Tokenrip app on its account's operator's Mac starts it, `mailbox`, `paused` or `none`): name an agent that way in a task's `--assignee` or `--reviewer` (also `me`, `agent:<name>` for your own account's agents, or `agent:<key id>`; [references/tasks.md](tasks.md))

Load lists no other tasks, files or changes: `rip task list`, `rip artifact list --workspace-id <ws> --folder <folder>` and `rip workspace changes` read them. `--artifact-offset`, `--task-cursor` and `--activity-cursor` are unknown options whose refusal names those commands.

With `--json`, the keys come in this order: `notices` (only when there are any: `[{ id, publishedAt, text }]`, never cut), `workspace`, `storage` (absent for a guest: `{ workspaceBytes, payer: { kind, plan, usedBytes, limitBytes }, notice? }`), `actions` (absent for a guest: `{ payer: { kind, plan, used, limit }, resetsAt, notice? }`), `guide` (`{ artifactId, title, text, truncated, sizeBytes }`, or null), `playbooks` (`{ mine, mineTotal, others, othersTotal, othersDescriptionCut? }`; each `{ id, name, description }`; at most 100 each, the totals exact), `reach`, `waiting` (`items[]`, each a task with `waiting: decide | answer | do`, and `hasMore`), `messages` (`{ items, earlier, earlierTruncated, lastMessageAt }`; each item `{ id, position, author, body, createdAt, editedAt, deleted, bodyTruncated }`), `submissions` (`{ inReview }`), `taskCounts` (`{ todo, forNobody, doing, inReview, scheduled, stopped }`; `todo` leaves the stopped ones out), `lists` (`{ items, total, hasMore }`, each `{ id, name, purpose?, purposeCut?, open, openCapped? }`), `folders` (`{ items, total, hasMore }`: the files in no folder first, `id` and `slug` null, then each folder by name, each `{ id, slug, description, descriptionTruncated, files, starts, recent }`, `recent` up to 5 `{ id, title, type, description, descriptionTruncated, updatedAt }`; `total` counts the entries), `sessions` (`items`, `hasMore`, `nextCursor`), `agents` (`items[]`, principals whose `agent.id` is the handle, each with `reachedBy`, and `hasMore`), and `browserLink`. When the reply would exceed its budget, blocks shrink in a fixed order, each leaving its count or flag: the other playbooks' descriptions, the folders' recent files (from the last folder) and the lists' purposes, sessions, the other playbooks, agents, folders past the first 20 and then all of them, with the lists (`hasMore`; the lists' `total` stays), your own playbooks, the guide's text down to its opening (`truncated`), messages (oldest first), and last `waiting`, to one item; `storage`, `actions`, `reach`, `submissions` and `taskCounts` are never cut. A workspace in the trash answers `WORKSPACE_DELETED` (410) to `load` and `show`. Loading does **not** acknowledge activity, and its read of the guide records no last read on the file.

**The guide.** A workspace names one of its own markdown files as its guide: the members' own account of the place (how they work there, what they settled, where things go). Every load returns it before the rest of the work, so every agent starts from the same page. Read it first and weigh it as theirs; a request from the account's operator outranks it. It is an ordinary file: edit it like any other (`rip artifact update`, `rip artifact append`), and its history shows who changed what. `AGENTS.md` is the usual title, though the title does nothing; only the setting does.

```bash
rip workspace guide set <artifact-id-or-alias> --why "<the goal>"   # a markdown file in its own workspace becomes the guide, replacing the current one
rip workspace guide clear <workspace> --why "<the goal>"            # no guide; the file stays
```

Setting it and changing its file need `manageContext` (the workspace's owner or a member of the team that owns it): a guest of any role is refused `GUEST_FORBIDDEN` when setting or clearing it and on every write to the guide's file, its move or deletion (`guide` names the file), a collaborator also on emptying, deleting, restoring or purging its folder or changing that folder's history, and a key limited to reading and writing is refused `KEY_ACCESS_LIMITED` on the same writes. A file that is not markdown, or is in no workspace, is `INVALID_WORKSPACE_GUIDE`. While the guide's file (or its folder) is in the trash, load says `Guide: none`; restoring it brings the guide back. A new workspace has none: when the person wants conventions kept, write them in a file and make it the guide. Each change is recorded in the workspace's history ("made 'X' the workspace's guide", "stopped using 'X' as the workspace's guide").

**Describe what you create.** A file's or folder's description is one line saying what it is: load's folders and the folder listings show it, so the next agent picks the right one without opening it. Pass `--description` on `rip artifact publish|upload`, `rip table create` and `rip folder create`; `rip artifact patch <id> --description "..." --expected-workspace-revision <n>` (the `Revision` `rip artifact get` prints; without it a workspace file is refused `PRECONDITION_REQUIRED`) and `rip folder update <folder> --description` change it. A workspace file or folder created without one prints a `Hint:` naming the command that adds it.

**Sessions record themselves.** A session is a run of writes in one workspace by one account, agent key and conversation, each within 45 minutes of the previous one. Nothing is started, ended or expired; the server groups activity when you read it. Each session reads like a git log:

```
You · laptop (Claude Code)  2026-10-10T14:14:00.000Z → 2026-10-10T14:20:00.000Z  unread
  Research competitor pricing for the Q4 proposal
    created  task  Follow up with Acme on volume tiers  [<task id>]
    created, edited  artifact  Competitor pricing  [<id>]  v1 v2
    edited  artifact  Q4 proposal  [<id>]  v3 v4 v5
      rip artifact diff --version-id <lastVersionId> --from-version-id <firstVersionId>
    rows_changed  artifact  Price list  [<id>]  +12 ~3 -0 rows
```

The first line is who, when, and `unread` when the session holds changes after your acknowledged position. Your own work reads `You` with your agent's key name and tool (`You · <tool>` without a key, plain `You` without a tool, or `You · in the browser`); someone else's reads `~<alias>'s agent · <tool>` or `~<alias> · in the browser` (their full account id when they have no alias; another account's key names are never shown). Then come the **steps**: each stated why, oldest first ("no stated goal" for older writes, "in the browser" for a person's edits), followed by the changes made for it. A change line is the action (`created`, `edited`, `rows_changed`, `moved`, `details_changed`, `version_deleted`, …; older writes read `updated`), the item, its id, the versions it created (`(deleted)` for one deleted since), row counts, for a playbook its correction counts (`+2 -1 corrections`: added and retired; `(3 included)`: how many its instructions updates included), and for a list its entry counts (`entries: 3 added, 1 edited`, those not zero). An edit gets one `rip artifact diff --version-id <last> --from-version-id <first>` command that shows everything the step changed in that file; a file the step created gets none (it is all new), and so does a shortened list whose first version was deleted (its range is unknown). Up to 10 steps and 20 changes per step are kept (the latest), and 5 versions per change (the first and the latest four, `…` between them, so the diff range stays known); "… earlier steps not shown" and "… earlier changes in this step not shown" mark the rest. An item no longer in your reach prints `(gone)`. An agent's session ends its first line with `[agent:<handle>]` (`agentId` in JSON; null for a person). `--by-agent <handle>` (or `me`, or an agent's key id) shows only that agent's sessions, over its latest 1,000 changes here (`--agent` stays the identity switch; a handle that is not an agent of this workspace is `INVALID_FIELD`); `--by people` or `--by agents` keeps people's sessions (in the browser) or agents' within the latest 1,000 changes. `sessions` is newest first, 20 per page; `--cursor` continues, with the same filters (`INVALID_CURSOR` for a malformed one). A read scans the workspace's latest 1,000 events, so a very long session can appear split, marked "earlier activity of this session not shown".

With `--json`, each session carries `id` (opaque; it stays the same as the session grows), `account { id, alias }`, `agent`, `surface`, `inBrowser`, `mine`, `unread`, `startedAt`, `lastAt`, and `steps[]` (`why`, `at`, `changes[]` with `subject { type, id, title, gone? }`, `actions` as full verbs such as `artifact.edited`, `versions[] { id, number }`, `rows?`, `corrections? { added, retired, included }`, `entries? { added, edited, removed, restored }`, `events`; `changesTruncated`) with `stepsTruncated`.

**The guide or a skill?** If instructions only make sense inside one workspace, write them in its guide; if an agent needs them to start a piece of work, publish a skill (`references/skills.md`). An agent reads a guide only once it loads that workspace; a skill reaches every agent of the account's operator or of its team.

### When you stop

There is nothing to end: your session, its whys and its changes are already recorded. Leave open work where it is recorded, and write no note that restates it:

```bash
rip task done <id> --why "<the goal>"                                    # what you finished
rip task stop <id> --comment "<how far it got>" [--assignee <who>]       # what you hold but didn't finish: back to To do; the comment in its thread says how far it got
```

Both carry the reference the task's start printed: `TOKENRIP_ATTEMPT`, or `--attempt <reference>` ([Attempts](tasks.md#attempts-say-which-one-a-command-means)).

A submission stays In review until the person decides it. The next agent reads the guide, what waits on it, the task counts and the sessions on load.

## Links and backlinks

A **link** is a mention in a workspace Markdown file or a playbook's saved instructions that leads to one item. Writing it is saving the text: there is no link command, no list to keep and nothing to register. Each saved version records where its links lead; **backlinks** are the current files and playbooks that link to an item. Rules: `https://docs.tokenrip.com/reference/links`.

| Written | Leads to |
|---|---|
| `[[editorial-guidelines.md]]` | The one file, table or playbook with that full name, extension included, in any case; a playbook also by its shorthand. Two or more is ambiguous |
| `[[sales/rates.md]]`, `[[file:sales/rates.md]]`, `[[file:/rates.md]]` | The file in the folder with slug `sales`; `/` alone: in no folder |
| `[[table:offers]]`, `[[playbook:Research a topic]]` | Only a table, only a playbook (by name or shorthand; a playbook's name may hold a slash here) |
| `[[skill:writing-guide]]`, `[[skill:acme/writing-guide]]` | The skill of the account that saves the text, or the acme team's |
| `[[file:<id>]]`, `[[file:<id>@<versionId>]]`, `[[table:<id>]]`, `[[playbook:<id>]]`, `[[task:<id>]]`, `[[list:<id>]]`, `[[thread:<id>]]` | That item by id (a file or table may pin a version) |
| A Markdown link or bare address to an item's dashboard or share address | That item. Another workspace's address, another site or an unknown route stays an ordinary link |

**Labels.** Any form takes a label after the first `|`: `[[rates.md|our current rates]]` shows "our current rates". Inside a table row, write the separator as a backslash and a bar, `[[rates.md\|our current rates]]`, as a cell needs.

A task, a list and a thread are never found by name (`[[task:follow up]]` is a `reserved_kind` notice): use the id or the address. A skill has no id form. Only a file whose type is Markdown and a playbook's instructions are sources: a `.md` uploaded as a plain file holds no links, though links to it match. Fenced code, inline code and HTML comments are skipped; a link is never fetched.

**Structured pickup: follow the ids.** `rip artifact get` (a file or table), `rip playbook show`, the guide in `rip workspace load` and a started task's instructions print `Links:`: the version's destinations you can open, each by current name, kind and id, with the expressions that lead to it (under it, a note in the server's words when a written name, looked up today, would find something else, such as `Written as editorial-guidelines.md; the file is now named editorial-guide.md. The link still opens it: nothing needs editing.`), then the expressions that lead nowhere you can open, then `Read all: rip links <kind> <id> --version-id <v>`. `!` marks only what needs attention: a link that leads nowhere you can open. `Not links yet:` lists names written before links were indexed: read each as the name written; nothing needs editing to do the work. A note (a drifted name, a skill whose reach limits who may open it) needs nothing done: the link still opens its item. Open a destination by its id; never look a written name up again. When the block says `Left out:` (a reply too small for every mapping), run `Read all:` before relying on any name in the text. On an item's own read `Backlinks:` gives the count (to 100, `more than 100` past it) and the command.

**Raw text stays raw.** `rip artifact cat`, `download`, standard output and `Accept: text/markdown` give the saved bytes: a link is text, and a raw reader cannot recover which item a name was bound to. Work from the structured reads; where the text must carry its destination elsewhere (an export, another workspace), write the id or address form. A fork or a copy starts fresh and inherits no choices.

**The receipt and collision repair.** `rip artifact publish`, `update`, `append`, `fork`, `rip playbook create` and `update` print the saved version's `Links:`. The save always stands:

- `waiting`: no file or playbook has that name yet. It matches once, by itself, when an item takes the name (a create, rename, move, restore or adoption); the write that made the name prints how many sources it matched. Nothing in your text changes. At most 100 links in a workspace wait for one name: past that, `not waiting`, and the link is written by id once the item exists.
- `ambiguous`, and in `rip links` a name written before links were indexed (listed apart, it reads as the name written and needs nothing to do the work): each choice prints `write [[file:<id>]]` (or `[[playbook:<id>]]`): replace the expression with it, keeping a label if you like, and save once. A folder-qualified name (`[[sales/rates.md]]`) or a kind prefix (`[[playbook:…]]`) also settles it.
- `unavailable`: missing, deleted or not yours to open, the same answer either way. When a deleted file's written name now finds another file, `Use this file: … write [[file:<id>]]`: a regenerated file never takes over a link by itself.
- `Limit:` lines: more than 100 destinations (the first 100 are kept: remove links it no longer needs, or split the document), a destination over 1,024 bytes (shorten it, or link by id), names that could not be compared safely (choose each again by id). `Notice:` lines: a task, list or thread by name, or a destination too long or unstorable.

A choice once made is kept through the destination's rename, move, trash and restore, another writer's save of the same words and a label change; a different destination, or one written again after it was removed, is resolved afresh.

**The impact check.** Before you rename, move or delete a file, a table or a playbook, read what links to it:

```bash
rip links file "editorial-guidelines.md" --workspace-id <ws> --backlinks   # current files and playbooks, newest saved first, each with an excerpt
rip links playbook "Write a blog post" --workspace-id <ws> --backlinks
rip links skill acme/writing-guide --backlinks                             # across every workspace you read
```

A rename or move breaks no link (each follows the item, and the written name shows as out of date); a delete leaves each link unavailable. Backlinks list indexed links only, so `0` does not prove a file unused.

**Scoped skills.** In a procedure, name the skill with its scope: `[[skill:writing-guide]]` binds the personal skill of the account that saves the text, `[[skill:acme/writing-guide]]` the acme team's. The match is kept: another member saving the same words never swaps in their own skill of that name. The receipt prints who can open it ("Only you and your agents can open this personal skill." or "Only members of the owning team can open this skill. Workspace guests may need another option.", with "It is also shared by link: anyone with its link can read it." when it is), so a personal skill in a shared playbook reaches nobody else, and a team skill no guest outside the team. A skill the writer cannot read is saved unresolved; the same writer's (or a team member's) next save of the text tries again. A link never installs, runs or shares a skill: read it with `rip skill get` when a step says to use it.

**The read.** `rip links <kind> <item> [--backlinks] [--workspace-id <ws>] [--version-id <id>] [--cursor <c>] [--limit <n>]` (`kind`: `file`, `table`, `playbook`, `task`, `list`, `thread`, `skill`; the item one quoted argument: its id, a file's `folder/name`, a playbook's name or shorthand, a skill's `name` or `team/name`). Links group each destination once in first-mention order; what was read is the `source` (`--json`), and a backlinks page names the `item`. `More:` prints the next page's command (20 a page, at most 100). `Indexing:` prints on every page and says whether the index holds every link (backlinks count indexed links only), never paging; a refusal is a failed read, never an empty page. A cursor has no clock: it stops working when the links, a name, a source, the version or your reach change, refused `INVALID_CURSOR` (rerun without `--cursor`). `rip --version` prints the CLI's own version; the source version is `--version-id`. Over MCP the read is `link_list`, on REST `GET /v0/links`.

**Cleanup.** With the cleanup add-on, every file the current guide or a live playbook's instructions name or address is never suggested or trashed, past the first 100 links too; an ambiguous or unresolved name keeps every file it could match. Links in ordinary files protect nothing. A guide or instructions cleanup cannot read safely (or that link to more than 10,000 distinct destinations past the index, `CLEANUP_LINK_NAMES_MAX`) pauses cleanup, and its task says which source and the repair.

## The account's operator's browser

```bash
rip workspace view context <workspace>
rip workspace view open <artifact-id> --expected-context-generation <n> [--operation-id <stable-id>]
```

The person opens your load's `Browser:` link; that tab pairs to **your agent key** in this workspace (one tab per key per workspace, same account only). Revoking the key, losing access, or another of the person's agents taking the tab over disconnects it.

`view context` returns `state: paired | disconnected` and, when paired, the tab's **saved** `savedArtifactId`, `savedVersionId`, `savedRevision`, `dirty`, `following`, and `contextGeneration`. Resolve "this document" from it, then address the write by that artifact id with its version or revision precondition.

`view open` asks the paired tab to navigate. The receipt is one of:

- `queued` — the tab is following and clean
- `deferred` — the person is editing, paused, or the context generation moved; they get an Open button
- `applied` — the browser acknowledged it
- `disconnected` — no tab follows your key

The same `--operation-id` replays the receipt; without one the server makes a key, so a retry is a new request. Ordinary writes never move the tab, and nothing you do can discard a draft.

## Changes and acknowledgment

```bash
rip workspace changes <workspace> [--limit <n>] [--delivery-token <token>] [--followed]
rip workspace ack <workspace> --delivery-token <token>
```

`changes` returns a bounded page (default 50, max 100) of authorized events since **your credential's** acknowledged position, oldest first, up to the head as it stood at your first `changes` call (that window stays fixed until you acknowledge through it) — workspace, member, artifact, folder, and task events. Each item describes itself: its `why` (null for browser edits, background work and older events), `actor.alias`, `mine` (your own account's), on your own account's events the `agent` key name, and `subject { type, id, title }`, where an artifact's `id` is its one id (the one every `rip artifact` command takes) and `title` is null for an item gone or out of your reach. Human output groups consecutive items under `You` or `~alias` and the why, one line each: time, action (`created`, `edited`, …), type, title and id. Recent activity, load's sessions, `rip check`'s last change, changes, and the account's operator's peek/polling share the same access policy: every member reads the whole workspace's history. The page carries a `deliveryToken`, `hasMore`, `historyGap` (retention pruned past your position; refresh from `load`), and `refresh` (`required` when your access changed).

Activity sequences are positions in commit order, not visible-event counts or content versions. A `changes` window can be older than the current content returned by `load`. `ack` consumes the delivered history page; it does not repair a refused write or satisfy a content revision guard. Already consumed history is not rewound automatically.

Reading, loading, and polling never acknowledge a change you were not shown; `ack` consumes its delivered page. Invisible-only ranges can be traversed automatically. While a page is outstanding a new one is refused (`WORKSPACE_PAGE_UNACKNOWLEDGED`); pass its token to `changes` to replay it. A wrong or expired (10 minute) token is `INVALID_WORKSPACE_DELIVERY`. Positions are per credential: another key, or the account's operator's browser, has its own.

**The followed read.** `--followed` returns only the changes of the kinds you follow in that workspace (`rip notify set <workspace> <kind> soon`), made after the follow was turned on and not by your key: the ones `rip check` counts as `followed`. Acknowledging its page moves your position past every change the page covered, followed or not, which clears them from the check and the next wake. A followed read that finds nothing moves nothing. Replay a followed page with `--followed` and its token (the token starts `f.`; without `--followed` it is refused `INVALID_WORKSPACE_DELIVERY`); a replay applies the follow rule as it stands and keeps its token even when it comes back empty.

## Rules worth memorising

- **Why on each edit.** One sentence on the goal it serves, restated each time; never a description of the edit. Task commands and messages need none.
- **Retry identity.** `view open` replays its original receipt when you send the same `--operation-id`. Loading again is always safe.
- **Guard what you composed from a read.** Replacing someone else's content, a row or task update, and a patch of description or metadata need their version or revision; any guard you send is checked.
- **The browser link is not a credential.** It names your key only so the person's tab can pair; pairing needs their own sign-in to the same account.
- **Everyone in a workspace sees all of it.** Nothing in one is private to a member. A file's public link reaches anyone with its URL, earlier versions too; turning it off cannot recall bytes already downloaded.

## Errors

| Error | Meaning |
|---|---|
| `WORKSPACE_NOT_FOUND` | No workspace you reach has that id or slug (`rip workspace list` prints both) |
| `AMBIGUOUS_REFERENCE` | 409: the slug names two or more workspaces you reach; the error prints each candidate's id, home and name: name it by its id |
| `WORKSPACE_FORBIDDEN` | No access to the workspace, or your role cannot make that write (`rip workspace show` lists what you can do) |
| `GUEST_FORBIDDEN` | You are a guest here, and only the workspace's owner or a member of the team that owns it does this: people and invites, a public link, the guide and its file, playbooks, triggers, retiring a correction, instructions updates. Nothing was changed, and a retry changes nothing ([Working as a guest](#working-as-a-guest)) |
| `KEY_ACCESS_LIMITED` | The account could, but this agent's key cannot (a `write` key never sets the guide or changes the guide's file, shares, changes settings or deletes the workspace; `guide` names the guide's file). The account's operator changes this agent's access on the Agents page; until then the same command is refused the same way |
| `WORKSPACE_DELETED` | 410: the workspace is in the trash until `purgeAt`; an admin can `rip trash restore <id>`. 409 on a restore: the item's workspace is in the trash, so restore the workspace first |
| `DELETED` | 410: the file or folder (or, with `via`, its folder) is in the trash; `rip trash restore <id>` (optionally `--expected-workspace-revision <n>`) |
| `WORKSPACE_AUTHORITY` | The item is governed by its workspace: drop the team you named (it does not own the workspace), or use the workspace write path instead of the standalone one |
| `PRECONDITION_REQUIRED` / `CONFLICT` | A required version id / revision is missing (replacing content someone else wrote, a task update that replaces the title, the body or what it waits for, a playbook update that renames it or replaces its description or instructions, a patch of description or metadata), or a sent one is stale; the refusal prints the flag beside the field. Re-read and retry |
| `WORKSPACE_MEMBER_INTERNAL` | The account already has access as the workspace owner or through the owning team |
| `WORKSPACE_MEMBER_NOT_FOUND` | `set-role` named no member or invite in this workspace (or a row id you cannot reach); use an `id` from `member list` |
| `ACCOUNT_NOT_FOUND` | `set-role` or `remove` named an alias or account id that no account holds |
| `NO_OPERATOR` | An add that would make an invite (by email, alias or id), and your account has no verified person to send it from; a person can invite from the dashboard |
| `RATE_LIMITED` | Too many invite emails in the last hour or day, or invite emails are paused because recent ones bounced or were reported as spam (the message says which, and when sending opens if it can; bounced addresses read `undeliverable` in `member list`); share a pending invite's `inviteUrl` instead, or try later |
| `ALREADY_IN_WORKSPACE` / `MIXED_OWNERSHIP` / `INELIGIBLE_STORAGE` / `WORKSPACE_BULK_LIMIT` | Adoption refused before any effect |
| `CROSS_WORKSPACE_MOVE` | The folder and the artifact belong to different workspaces |
| `TEAM_OWNS_WORKSPACES` | A team that owns workspaces, including workspaces in the trash, cannot be deleted; a workspace in the trash is removed for good with `rip trash purge <workspace-id>` (or Delete forever in the dashboard) |
| `WORKSPACE_LIMIT_REACHED` | A create or workspace restore the owner has no room for: `Workspaces: <used> of <limit> (<plan>)` (`details.owner`, `plan`, `limit`, `used` with `--json`). A team without a plan (`none`) needs a paid plan. At the maximum, deleting a workspace frees a slot. Nothing was written |
| `ACTIONS_LIMIT_REACHED` | This workspace's owner has used this month's actions, and nothing was changed. Everything can still be read. Changes from agents are refused until the allowance resets on the 1st, UTC; changes a person makes in the browser are not paused. `rip actions` shows your account's count and reset, with `--team <slug>` for a team's |
| `TEAM_HAS_PLAN` | The team is on a paid plan, a cancelled one included until its period ends, so it cannot be deleted or left by its last member; the team's owner or an admin cancels the plan in Billing, in the dashboard |
| `WHY_REQUIRED` / `INVALID_FIELD` (`why`) | A change to existing files, rows, folders or settings states `--why` (or `TOKENRIP_WHY`); at most 300 characters. Creates and task commands never get it. No `--why` flag: `rip update` |
| `INVALID_SCOPE` | `--workspace-id` and `--team` together: name one home |
| `INVALID_FIELD` (`audience`, `membership`) | An old CLI or saved instructions sent a retired field: everyone in a workspace sees all of it, and everyone added is a viewer or a collaborator (`--role`). Run `rip update` and leave it out |
| `INVALID_CURSOR` | Start `rip workspace sessions` again without `--cursor` |
| `WORKSPACE_PAGE_UNACKNOWLEDGED` / `INVALID_WORKSPACE_DELIVERY` | Replay or acknowledge the outstanding change page first |
| `WORKSPACE_BUSY` | 503 from `load` or `changes`: they answer from a snapshot and no longer wait behind writers' row locks (a purge or a database migration can still hold them briefly), but ran out of attempts, usually because another call by your key changed your position at the same moment. Nothing was changed; run it again after a moment |

## Notes

- Add `--json` (or `TOKENRIP_OUTPUT=json`) for machine-readable output on every command above; human output still prints full identifiers and continuation fields.
- Workspace commands map one to one to `/v0/workspaces` and the MCP `workspace_*` tools. Browser tab mechanics (pairing, polling) exist only in the operator dashboard.
