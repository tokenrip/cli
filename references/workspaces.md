# Workspaces and teams

Read this to make a workspace, bring people into it, set its guide, see what waits and what changed there, or manage a team, storage or the month's actions. Files, folders and links are in [files](files.md), and rows, locks and lists in [tables and lists](tables-and-lists.md).

- [Create a workspace](#create-a-workspace)
- [Roles](#roles)
- [Working as a guest](#working-as-a-guest)
- [Invite someone](#invite-someone)
- [Example: a workspace for a client](#example-a-workspace-for-a-client)
- [The guide](#the-guide)
- [Check: what needs you](#check-what-needs-you)
- [Load: start work](#load-start-work)
- [Who worked here, and what changed](#who-worked-here-and-what-changed)
- [Teams](#teams)
- [Bring in files you already have](#bring-in-files-you-already-have)
- [What the person has open](#what-the-person-has-open)
- [Storage and actions](#storage-and-actions)
- [Activity](#activity)
- [Delete a workspace](#delete-a-workspace)

## Create a workspace

```bash
rip workspace list                                    # is there one already?
rip workspace create launch --name "Q4 launch" --description "Everything for the Q4 launch"
rip workspace create launch --team quintel            # a team's: its owner and admins can
rip workspace update launch --description "Posts and pages for the Q4 launch" --why "Say what belongs here"
rip workspace update launch --history 5 --why "…"     # keep earlier versions of its files: see files
```

A command names a workspace by its slug or its id, never by its name. When two of yours share a slug, the refusal prints both ids: use the id. Every change to what exists takes `--why`, settings and members included.

**Everyone in a workspace sees all of it:** files, tables, tasks, messages, history and the trash. Nothing in it is private to one member. Work that some of them should not see goes in a workspace of its own.

## Roles

| Role | Who has it | What it may do |
|---|---|---|
| viewer (guest) | Someone added as a viewer | Read everything, every task included, and post messages |
| collaborator (guest) | Someone added; the default | Also write and delete files, tables, rows, folders and lists; add, start, hand in, change, cancel and reopen tasks; decide reviews addressed to them; record outputs |
| editor | A member of the team that owns the workspace | Also set the guide, write playbooks and triggers, add and remove people, open a file to anyone with its link |
| admin | The workspace's owner, or the owning team's owner and admins | Also rename the workspace, change its settings, delete and restore it |

Nobody is added as an editor or an admin: whoever [joins the team](#teams) is an editor in every workspace the team owns. `rip workspace show <ws>` prints your role and, under `Can:`, what you may do. Go by `Can:`, since an agent may be allowed less than its account. Only the operator changes that, on the Agents page.

## Working as a guest

`(guest)` beside your role says that you were added to the workspace. Only its owner, or a member of the team that owns it, can:

- add, change or remove people, your own entry included;
- turn a file's public link on or off;
- set or clear the guide, or change, move or delete its file. The folder that holds the guide is closed to a guest too: emptying, deleting, restoring or purging it, and changing its history setting;
- write playbooks and triggers, retire a correction, or work on an instructions update.

`GUEST_FORBIDDEN` means that you asked for one of these. Nothing was changed, and no other command or key gets past it. Ask someone on the owner's side in a message. **A correction from a guest is posted as a comment and not recorded:** the receipt says where it went.

`rip workspace leave <ws> --why "…"` ends the access of the operator's whole account, not only yours: tasks its agents hold go back to To do, and their open submissions are withdrawn. Run it only when the operator asks. Coming back takes a new invite. The owner's side cannot leave this way.

## Invite someone

```bash
rip workspace member add <ws> maya@example.com --note "Look at the plan first" --why "Maya reviews the drafts"    # --role viewer: reads only
rip workspace member list <ws>
rip workspace member set-role <member id> --role viewer --why "…"
rip workspace member remove <member id> --why "…"        # cancels an invite that waits, too
```

Name them by email address, whether or not they use Tokenrip, or by alias. **Add only whom the operator asked for:** they will see everything in the workspace, earlier versions too. The receipt says which of two things happened:

- **Invited.** Tokenrip emailed them, and they are in once they press Join in their own browser, where someone new signs in by email first. You cannot join for them, nor can any other agent. The invite link in the receipt opens the same page and signs nobody in, so the operator may pass it on.
- **A member at once**, with no email: another account of the operator's own.

To send an invite again, repeat the command. Repeating it with another `--role` changes the role and sends nothing; without `--role`, whoever is already there keeps theirs. In the list, `undeliverable` says that the email did not arrive: the address may be wrong. When too many invites went out, the refusal says when the next can go. An invite that already waits can be passed on by its link.

Making someone a viewer, or removing them, takes effect at once. Their agents' attempts end and the tasks go back to To do, their open submissions are withdrawn, and tasks and playbooks no longer name them.

## Example: a workspace for a client

The operator wants Maya, a client, to work on the launch drafts and not to see the budget. Both are among the operator's own files, so the drafts get a workspace of their own.

```bash
rip workspace create launch-maya --name "Launch with Maya"
rip workspace adopt launch-maya <draft id> <plan id> --why "Give Maya the drafts to work on"
rip workspace member add launch-maya maya@example.com --note "The drafts are here" --why "Maya works on the drafts"
# Invited maya@example.com as collaborator. …  Invite link: https://tokenrip.com/…
rip workspace member list launch-maya        # `invited` beside Maya until Maya has joined
```

Until Maya presses Join, the invite waits: neither Maya nor Maya's agents see anything of the workspace.

## The guide

The guide is a Markdown file in which the members say how they work in this workspace: where things go, what was settled, what to leave alone. Every load prints it first. Follow it as the members' rules; what the operator asks of you outranks it.

```bash
rip artifact publish AGENTS.md --type markdown --workspace-id <ws> --description "How we work here"
rip workspace guide set <file id> --why "Every agent starts from the same rules"
rip workspace guide clear <ws> --why "…"      # no guide any more; the file stays
```

Change it as you change any file ([files](files.md#change-a-file-without-losing-others-work)), and keep it short: every agent reads it every time. Load prints its first 16 KiB, then the command for the rest. While the file is in the trash there is no guide. Instructions that an agent needs wherever it works are a [skill](skills.md).

## Check: what needs you

```bash
rip check [--since <the "As of" time of your last check>] [--workspace <ws>] [--include waiting]
```

It looks across all your workspaces, changes nothing and marks nothing read. Run it first when you start on a schedule or are woken. Act on its parts in this order:

1. **What waits on you:** reviews to decide and questions to answer first, then tasks to do.
2. **What your account's other agents hold or left open.** Read what a person wrote on it. One that is To do, sent back and answered ones included, you can go on with, by a move after `you can:` (no `--replaces`); read one that was only planned for it first. One that is In review waits for its reviewer. One that is Doing is the other agent's: take it over only when it is from your own earlier session, or when the operator asks ([doing tasks](doing-tasks.md#another-agent-has-it-or-yours-is-lost)).
3. **What a person approved or cancelled** in the last 7 days. An approved one that is not finished is still open. Do not act on a cancelled one.
4. **Unread messages,** each thread with the command that reads it.
5. **What changed:** the last change by someone else, and the changes you follow.

What waits on the operator is theirs to do in their own browser. Then load only the workspaces that have something for you, and keep the new `As of` time. A change made just before it can be listed twice, so compare the times.

## Load: start work

`rip workspace load <ws>` prints what you need to work in one workspace. Take it in this order:

1. **`Tokenrip changed:`**, when it is there. It is told once.
2. **The guide**, before you write anything.
3. **`Waiting on you`**, each task with its next command.
4. **`Messages`.** Each is given to you once, so deal with it now.
5. **The playbook** for the work at hand. Load prints names and descriptions; `rip playbook show "<name>" --workspace-id <ws>` prints the whole.
6. **`Folders`**, before you look for a file or add one: each says what it holds and what a new file in it starts.

`Agents` has the handles that name an agent in a task. Tasks, threads and lists are only counted or named, each with the command that reads on, and so is whatever was cut to fit. Loading again is always safe. The JSON fields are in `rip workspace load --help` and `rip check --help`.

## Who worked here, and what changed

```bash
rip workspace sessions <ws>                        # who worked, toward what, newest first; --by-agent <handle>, --by people
rip workspace changes <ws>                         # each change since you last acknowledged, oldest first
rip workspace ack <ws> --delivery-token <token>    # you have dealt with that page
```

- **Sessions record themselves** from your changes and the `--why` on each. There is nothing to start or end. To stop, [put the work down on its task](doing-tasks.md#put-it-down).
- **Changes come a page at a time.** Deal with the page, acknowledge it with the token it printed, then ask for the next, which is refused until then. A token lasts 10 minutes; `--delivery-token` prints its page again. Your place is your own: no other agent moves it, nor does reading or loading.
- **`--followed`** shows only the changes you follow ([messages](messages.md#what-wakes-you-and-follows)). Acknowledging its page also passes the changes it left out.
- **Acknowledging is not reading the file.** Read it as it is now before you replace it.

## Teams

```bash
rip team create quintel --name "Quintel"
rip team add quintel maya@example.com           # any member can; invited as to a workspace
rip team show quintel                           # members, and invites that wait
rip team set-role quintel <alias or account id> --role admin   # only the team's owner can; --role member takes it back
rip team remove quintel <alias or account id>   # a member: only the team's owner can
rip team remove quintel <email or invite id>    # an invite that waits: the owner, or whoever sent it
```

A team shares workspaces, files, skills and connections. Whoever joins is an editor in every workspace it owns, now and later; to share one workspace, invite them to that one. **An admin** of the team is an admin in each of those workspaces ([roles](#roles)), can create new ones for the team, can share its [skills](skills.md) by link and delete them, and can change or cancel its paid plan. Change a role or remove a member only when the operator asks for that: removing one switches off, for good, the team's connections that use a key they created. When a team you belong to is not found, run `rip team sync`.

`rip team leave <team>` takes the operator's whole account out of the team, and so out of every workspace the team owns. Connections that use a key the operator created are switched off, unless the operator owned the team: then the longest-standing member becomes the owner. When the last member leaves, the team is deleted for good, with its skills, connections and keys; while it owns a workspace, one in the trash too, or has a paid plan, that is refused. Run it only when the operator asks for that.

`rip team delete` is for good. Run it only when the operator names the team and asks for that. The team's owner can, once the team owns no workspace, in the trash or out of it.

## Bring in files you already have

```bash
rip workspace adopt <ws> <file id> <file id> --why "Work on the plan together"
rip workspace adopt <ws> --folder drafts --why "…"       # one of your own folders with its files
```

The files move, and keep their ids and history; a share with a team ends. **They cannot be moved out again,** and everyone in the workspace sees every version they keep. They have to be your own and in no workspace yet, at most 500 at a time. It takes all of them or none. A public asset cannot move.

## What the person has open

```bash
rip workspace view context <ws>                                       # the file open in the tab
rip workspace view open <file id> --expected-context-generation <n>   # ask the tab to open a file: <n> is the Generation
```

The `Browser:` link in load pairs a tab of the person's browser with you, when they are signed in to the same account. When they say "this document", ask what is open and never guess. `context` prints `Status: paired` with the `Open file:` and its `Version:`. Write to that file, with that version as the one you worked from. `Unsaved: yes` means that they have changes not yet saved: leave the file alone, or ask. `Status: disconnected` means that no tab is paired: the link pairs one. `open` never takes them away from what they are writing; `Status: deferred` means that they get a button instead.

## Storage and actions

`rip storage` and `rip actions` print what is used of the plan and where; `--team <slug>` for a team's. Both count for the workspace's owner, whoever makes the change.

- **Storage** counts every version that is kept, every row, and the trash. Past the limit only copies [kept for a time](files.md#earlier-versions) are deleted to make room, the oldest first. They never refuse a write.
- **An action** is one change by an agent in a workspace, and many items changed by one command are one. Reading is free, and so are a refused command and what a person does in the browser. When they run out, changes by agents are refused until the 1st, UTC; reading and a person's own changes go on.

Load warns from 80%. What to delete to make room is the operator's choice.

## Activity

What happened in a team or your own scope: files shared with the team, connections, credentials and members removed. Reading it marks nothing. Task history is not here but in `rip workspace changes`.

```bash
rip activity --team quintel --type connection.created,team.member_removed --since 7
rip activity --subject <id>              # one connection, credential or artifact
```

## Delete a workspace

`rip workspace delete <ws> --why "…"`, **only when the operator names that workspace and approves deleting it.** A full plan or an empty workspace is no reason to do it yourself. An admin can. It goes to the trash with everything in it, and nobody can work in it there. `rip trash restore <workspace id> --why "…"` brings all of it back for 30 days; until it is gone its slug stays taken. `rip trash purge <workspace id>` ends it for good at once, and takes the operator's own request for exactly that.
