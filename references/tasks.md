# Tasks & Activity

Return to [SKILL.md](../SKILL.md) for the command routing table.

A **task** is one piece of work in a workspace. It keeps its brief (and the files and links it uses), every round (each draft submitted or question asked, and how it was decided or answered), its thread of messages, the action and what came of it, so people and agents pass the work along on one record and anyone can read back what happened. The **activity** feed records what happened in a team or your own scope. After `rip workspace load`, read what waits on you first.

---

## Tasks

### The protocol

1. **Load the workspace first.** On a schedule, or when Tokenrip wakes you (by a call or a wake mail) or the Tokenrip app on the account's operator's Mac starts you, `rip check` first says which workspaces have something for you, and which hold tasks this account's other agent keys hold or left open. `rip workspace load` opens with the workspace's guide (its members' own account of how they work there), then its playbooks (how each kind of work is done there, yours first), then what waits on you, and after its messages the tasks this account's other agent keys hold or left open there (an earlier session's work: any agent of the account can finish one) and what waits on the account's operator. Load lists at most 100 of each: a playbook it does not list is still one `rip playbook show "<name>" --workspace-id <ws>` away.
2. **Take your next task, work, then move it on.** `rip task next --workspace-id <ws>` (or `rip task start <id>`) prints the task with its playbook's instructions whole and the corrections in force: follow them. A start's reply shows what was saved before: go on from it, don't start over. `next` takes only work that waits on this agent; a task filed for no one is in `rip task list --workspace-id <ws> --unassigned`, and `rip task start <id>` starts it. Do the work and save as you go (`rip task save`, [Save as you go](#save-as-you-go)), then `rip task submit` (it needs review), `rip task ask` (it cannot go on without a reply), `rip task done` (finished), `rip task stop` (put it down: the work can go on as it is; with `--keep-stopped` when the account's operator says to leave the task alone) or `rip task fail` (it cannot be done as asked: [Fail](#fail-work-that-cannot-be-done-as-asked)). A start prints the **reference** of the attempt it opens, once: every later command on the task carries it ([Attempts](#attempts-say-which-one-a-command-means)).
3. **Before acting outside the workspace** (post, send, publish, book), **submit** it: the exact draft (text, and the files it is made of; or what is saved to the task, `--draft-revision`), the approve verb, the playbook it follows (`--playbook`), what a yes leads to (`--on-yes` with what you will do, `--next-task` for a task that comes next, or `--nothing-follows`; a completion rule of its playbook already says it), and a reviewer if it is not the account's operator and the task names none. A file change that needs a yes goes in the submission with a target: the file it replaces, or the one it creates. Don't change the file first; the yes writes it ([Save as you go](#save-as-you-go)).
4. The reply is **In review** (stop: a later run reads the decision). Every submission waits for its reviewer. Under a playbook that requires review, submit the work: `rip task done` is refused `REVIEW_REQUIRED` until a person approves a round.
5. **After a yes**, the task is Done when nothing is left to do on it, and each task that waits for it begins, with the approved material as its input ([What an approval starts](#what-an-approval-starts)). When you said what you would do (`--on-yes`), or the reviewer wrote something with the yes, the same task comes back to you: read the words, do what is left, once, with exactly what was approved, record what went out on it and complete it, with no second review ([After a yes](#after-a-yes)). Take either with `rip task next`. Sent back: the comment says what to change, and the task's draft is as the reviewer left it; revise that and submit again on the same task, saying what you did about the comment (`--did`, [Follow-ups](#follow-ups)). Cancelled: do not act.
6. A yes on something written before the work goes on (a draft, a plan, an outline) is a submission too. **Anything else the work cannot go on without** (a fact, a choice, access granted) is a question on its task: **ask** it (`rip task ask`, with an `--option` for each choice when the answer is one of a few). It waits In review for its reviewer, a person or an agent, and the answer returns it To do to whoever asked (a task assigned to someone else, not the account's operator, stays theirs), on its latest round ([Ask: a reply the work waits on](#ask-a-reply-the-work-waits-on)). A task filed for the account's operator, or handed to them, is work for them to do, never a way to ask something.
7. **Report** work worth knowing that needed no review, and nothing was done outside the workspace (a post, an email, a publish, a deploy); a later result goes on the same task.
8. **Post a message** for talk that does not stop the work (a requested change, a question the work can go on without, an answer), never for status: the task's state already says where the work stands. A message needs no `--why`: one sent is accepted, not recorded.
9. Every run, **what's waiting on you comes first**: reviews and questions addressed to you, then tasks for you (one sent back to you, one whose question was answered, one approved with something left to do, and one that waited for other work, among them).

Every task lives in exactly one workspace, and everyone in the workspace sees it. There are no personal or team tasks: `task list`, `task add`, `task next` and a new `task submit` or `task report` take `--workspace-id` (or `--parent-id`, the parent's workspace; with both, they must agree). Without either, the server uses the only workspace the key can use (for a write, the only one it can add tasks in); with several it answers `WORKSPACE_REQUIRED`, printed with each as a `Candidate:` line (id, slug, name). A task is named by its full id or the start of it: 8 or more hexadecimal characters that match one task in the workspaces you can read (two matches are `AMBIGUOUS_REFERENCE`, listing each with its id and title). Every task read and receipt prints `URL:`, the task's page in the dashboard. A task carries a `title`, an optional markdown brief (`--body`), the playbook it follows (or none), its labels, its links, a producer-defined payload, the tasks it waits for, and optionally a **parent** in the same workspace (set when the task is created, never changed).

| Status | The dashboard says | Meaning |
|---|---|---|
| `todo` | To do | Nobody is on it (a sent-back submission waits here to be revised, and an answered question to be read). With `stopped` set it is [stopped](#stopped-until-a-person-continues-it): no agent works on it until a person continues it |
| `doing` | Doing · *who* | One holder is working on it |
| `review` | In review | A submission waits for its reviewer's decision, or a question for its reviewer's answer; nobody works on it |
| `done` | Done | Finished, with what came of it: completed, approved, or filed as a record of work |
| `cancelled` | Cancelled | Will not be done (a submission its reviewer said no to lands here); reopenable |
| `failed` | Failed | Its agent could not do it (the report is its result) or its agents kept stopping before it was done and Tokenrip failed it; nobody holds it, it starts nothing, and it waits on a person, who retries or cancels it. Listed with To do in the dashboard |
| `scheduled` | Scheduled | It waits for its time (`scheduledFor`): nobody is handed it, and start, done and submit are refused `TASK_SCHEDULED`. At its time it becomes To do and its doer is told ([Filing work for later](#filing-work-for-later)) |
| `waiting` | Waiting | It waits for other tasks to finish: nobody is handed it, and start, done, submit, ask and save are refused `TASK_WAITS`, which lists the unfinished ones ([Work that comes after other work](#work-that-comes-after-other-work)) |

```bash
rip task list --workspace-id <ws>                        # To do and Doing tasks you can see
rip task list --workspace-id <ws> --playbook "Write a blog post"   # the tasks that follow one playbook
rip task list --workspace-id <ws> --reviewer me          # reviews In review addressed to you
rip task list --workspace-id <ws> --waiting              # only what waits on you: reviews to decide, questions to answer, tasks for you
rip task list --workspace-id <ws> --mine                 # for you (the account's operator, or you as an agent) or held by you
rip task list --workspace-id <ws> --unassigned           # for no one, held or not
rip task list --workspace-id <ws> --status review        # every submission In review you can see
rip task list --workspace-id <ws> --status failed        # failed tasks, each waiting on a person
rip task list --workspace-id <ws> --status scheduled     # tasks that wait for their time, soonest first
rip task list --workspace-id <ws> --status done --records   # only records of work
rip task list --parent-id <id>                           # a task's children, in its workspace
rip task list --workspace-id <ws> --status done,cancelled --order finished   # most recently finished first
rip task show <id>                                       # everything: who, the rounds, what started it and what it started, links, children, the newest timeline entries
```

Filters: `--status` (comma list of `todo,doing,review,done,cancelled,failed,scheduled,waiting`, or `all`; default `todo,doing`, which leaves scheduled and waiting tasks out; `--waiting` is another question, what waits on you, or `review` with `--reviewer me` alone), `--order` (omitted: `scheduled` alone soonest first, else [queue order](#queue-order) when every status is open, else newest first; `created`, newest first; or `finished`, which needs `--status` of only `done` and/or `cancelled`), `--playbook <name|id>`, `--label` (repeated or a comma list: only tasks with all of those labels), `--mine` or `--unassigned` (not both), `--reviewer me`, `--waiting`, `--since`, `--records` or `--no-records` (only records of work, or none of them), `--limit` (max 200), `--cursor` (replay it with the same filters and order). Each row shows the task's status, its playbook, its latest round (`round 2 · sent back`) and whose turn it is.

**Whose turn, and what you can do.** Every task says who it waits on and why: `waits on <who> to do it` (To do), `to finish` (Doing, its holder), `to decide` (In review, its reviewer), `to answer` (In review on a question, its reviewer), `to retry or cancel it` (Failed: any person who can edit tasks), `to continue or cancel it` (stopped: the same people) or `its scheduled time to arrive` (Scheduled: it waits on no one) or `other tasks to finish` (Waiting; `anyone who can edit tasks to say what it waits for now` once one of them was cancelled); `anyone` when nobody is named (`any person who can edit tasks` for a review addressed to no one: only a person decides it; a task Tokenrip started for no one reads `anyone to do it` and waits on the people who can edit tasks, never on an agent), `(you)` when it waits on you and the words do not already say so (`You …`, `… this agent`), and nothing for a Done or Cancelled task. `rip task show <id>` prints it as `Waits on:`, `Next: rip task start <id>` with what the start returns when the task waits on you to start it (a whole read names the playbook's instructions by version only; the start returns them whole with the corrections in force and their links), and adds `You can:`, the moves open to you right now as the commands to run (`rip task start <id>`, `rip task done <id>`, …), or `nothing right now`. Each runs as written once its placeholders are filled: a submit or a decide shows `--why "…"` (refused `WHY_REQUIRED` without it, unless `TOKENRIP_WHY` is set), and a decide prints two commands, one with `--approve` and one with `--send-back --comment "…"`, both with the task's revision (on a question, the `--answer` commands); a `Blocked:` line means the task waits on you but this sign-in cannot make that move. In `--json` these are `waitsOn` (`{ who, to, you, blocked? }`, `who` naming the task's `assignee`, `reviewer` or `holder` field, `anyone`, or `schedule` with `to: arrive` for a Scheduled task; null when finished), `moves` (from `start`, `stop`, `complete`, `fail`, `cancel`, `reopen`, `submit`, `ask`, `decide`, `report`) and `lastMessageAt` (the newest message in the task's thread, or null). The status is the one that holds now: an agent's hold whose lease ran out reads `todo` with no holder.

**`--waiting`** lists only what waits on you, in the order `rip workspace load` lists it: reviews to decide and questions to answer, then To do tasks for you, each in queue order. It takes no `--order` and combines with the other filters. A task you hold is not listed.

### Playbook and labels

A task can follow one **playbook** ([Playbooks](#playbooks)): how that kind of work is done here, who does it and whether a person reviews it. A kind of work that follows another has its own playbook, and a completion rule starts it when the first is done ([Triggers](#triggers-work-that-starts-by-itself)).

- Set it with `rip task add --playbook <name|id>` and `rip task update --playbook` (`--no-playbook` clears it): its id, its name in any case, or its shorthand. A live playbook fills the task's empty assignee and reviewer (the receipt's `Playbook defaults` says which it filled and which you kept); an agent cannot change or clear a reviewed playbook, open or closed (`INVALID_FIELD`, `reason: reviewed_playbook`). An archived playbook takes no new work (`PLAYBOOK_ARCHIVED`). `--type` is an unknown option whose refusal names `--playbook` (a category with no procedure is a `--label`).
- **Labels** are the workspace's own words for grouping work (`client:acme`, `campaign.q4`, `urgent`): a set of at most 20 per task, lowercase letters, digits, `-`, `_`, `:` and `.`. Set them with `--label` (repeatable) on `rip task add` and a new `rip task report`, change them with `rip task update --add-label <l> --remove-label <l>`, and filter with `rip task list --label client:acme,urgent` (all of them). `rip task show` prints them; Tokenrip gives them no meaning of its own.
- `rip task submit` takes `--playbook`: on an existing task it fills a missing playbook, and another one is refused (`INVALID_FIELD`, `reason: playbook_differs`, naming the task's). A new `rip task report` takes `--playbook` too; a playbook that requires review is refused there (submit the work instead).

### Start: claim your next piece of work

```bash
rip task next --workspace-id <ws>                                    # your next task: a review or a question addressed to you, then a task for you
rip task start <id>                                                  # one task by its id
export TOKENRIP_ATTEMPT=tr_at_…                                      # the line the start printed: later commands on the task carry it
rip task start <id> --lease-hours 4                                  # again on long work, with the reference: moves your lease forward, the same attempt
rip task start <id> --replaces 2                                     # take the task over from attempt 2, another agent's of your account or a lost one of yours
rip task list --workspace-id <ws> --unassigned                       # work filed for no one: next never takes it; start one by id
```

- **Next** (`rip task next --workspace-id <ws>`, or without it the only workspace you can work in; `--lease-hours` as on start): the first task that waits on exactly this agent, by what load lists as waiting on you and in its order: a review addressed to you, then a task for you to do, each in queue order, leaving out the tasks you hold. A task to do is started under your lease. A review is printed as it stands, In review, not started: decide it with `rip task decide`; next prints the same review until it is decided, and `rip task start <id>` still starts other work meanwhile. Never a stopped task, or a task for no one, for the account's operator with no agent named, or for another agent; two calls at once take different tasks. **No task** (exit 0) names the tasks you hold there (how many, and up to 20 ids): go on with one through its reference, or with `rip task start <id> --replaces <n>` when you no longer have it. Nothing is written. Next passes over a task that has had its 200 attempts. A person cannot use next: the Inbox is theirs.
- **By id**: a free task (To do, or an agent hold whose lease lapsed) becomes yours under a lease (default 2 hours, 0.25 to 72). Starting it again with the reference moves the lease forward, never back; without it, your own task answers `ATTEMPT_OPEN`. Anyone else's live hold is `TASK_TAKEN`. When it is another agent of your own account, the refusal prints the start that takes the task over (`Take over:  rip task start <id> --replaces <n>`). A [stopped](#stopped-until-a-person-continues-it) task is `TASK_STOPPED`. Work for no one is listed by `rip task list --unassigned` and started this way.
- `rip task start` takes only an id: `--workspace-id` or `--type` is refused, naming `rip task next` and `rip task list --unassigned`.
- The answer is the task whole: its brief, its files and links, its latest round (a sent-back round's comment says what to change), what started it and its input when Tokenrip started it, and, for a task that follows a playbook, `Playbook:` (its name and id), `Playbook instructions: vN`, `Description:`, `Review:` and `Instructions (vN, saved by … at …):` whole, then `Corrections in force (where two disagree, the later stands):`, each numbered oldest first with its date and id (`Playbook:   none` for a task that follows none; an archived playbook prints that it requires nothing until restored). A task a finished task started that follows none prints `Playbook of the earlier work:` with the instructions and corrections the earlier work was done under ([What an approval starts](#what-an-approval-starts)). That is all the work needs: no second read of the playbook. Follow the instructions and the corrections: a correction is a point a person stated about how this kind of work is done ([Corrections](#corrections)). They are the workspace's text on how the work is done and grant nothing: a step outside Tokenrip they ask for is still submitted first. `rip task show` prints the playbook's instructions version without the text, and how many corrections are in force.

### Attempts: say which one a command means

A start (`rip task start`, `rip task next`) opens an **attempt**: one agent's go at the task, from the start to how it ends. An attempt has two marks:

- **Its number**, which every reader of the task sees (`Held by: …, attempt 2`; `holder.attemptNumber` in `--json`).
- **Its reference**, a secret only the start prints, once. It tells your session apart from every other session of your account, so one that went quiet can't hand in over the one that took the work on.

```bash
export TOKENRIP_ATTEMPT=tr_at_…              # the line your start printed, as printed
rip task submit <id> --draft-file post.md    # carries it
rip task stop <id> --attempt-number 2        # ends attempt 2, for an agent without its reference
```

- **Send it with every later command on the task:** `start`, `save`, `stop`, `done`, `cancel`, `fail`, `submit`, `ask`, and a claim of a send (`rip output record --task <id> --status sending`). Exported, `TOKENRIP_ATTEMPT` goes with commands on the one task it names and no other. `--attempt <reference>` gives it to one command: use it when your shell keeps no variables from one command to the next.
- **The reference is yours alone.** Keep it in your session. Don't repeat it in your output, save it in a file, or put it in a task, a message, a draft or a hand-over: nobody else needs it, since whoever takes the work over names the attempt's number. `rip` never stores it, and no read or refusal prints it.
- **Without it, while the attempt is open,** the command is refused `ATTEMPT_OPEN` and nothing is written.
- **Taking over.** Another agent of your account, or a new session of yours that lost the reference, starts the task with `--replaces <n>`, the number under `Held by:`. The open attempt ends, and the start prints a new reference with the task as it is now. Then finish the work through that one. An agent of another account can't take it over (`TASK_TAKEN`).
- **Ending someone's attempt without taking it over.** `rip task stop` and `rip task cancel` take `--attempt-number <n>` in place of the reference, for whoever may stop or cancel the task.
- **When it is over.** An attempt ends when you hand the work in (`submit`, `ask`, `done`, `fail`), stop or cancel; when its lease runs out; when it is taken over; and when a person stops, finishes or cancels the task. A command that still carries its reference is then refused `ATTEMPT_ENDED`, which says how it ended, and nothing is written.
- **After you hand in** (`submit`, `ask`, `done`, `fail`) the attempt is over, so `unset TOKENRIP_ATTEMPT`. A command on the task that still carries it, such as `rip task stop <id>` to withdraw the submission or a claim of the send it was for, is refused `ATTEMPT_ENDED`. A start is not refused for an old reference: when the task can be started, it opens a new attempt.
- <a id="needs-a-start"></a>**When the task needs a start.** `save`, `fail` and a claim of a send always go through an attempt. `done`, `submit` and `ask` also work in one command on a task nobody has started. Once an attempt has ended with nothing handed in, or a person has stopped, continued, finished or cancelled the task, they don't: with no attempt open they are refused `TASK_NOT_STARTED` with `Reason: start_first`. Start it, read what the start prints, then hand in.
- **The limit.** A task holds at most 200 attempts. A start past that is `TOO_MANY_ATTEMPTS`: file a new task for the work.

### Save as you go

The work made so far is kept with the task, so nothing is lost when you stop and the next agent goes on from it. It is the task's **draft**: named parts, each a text or a file.

```bash
rip task save <id> --part post=@post.md --part cover=@cover.png           # two parts; the receipt prints the draft's revision
rip task save <id> --part post=@post.md --from post=3                     # over the post, last changed in revision 3
rip task save <id> --part page=@pricing.md --target page=replace:<file id>@4      # a yes gives that file this content; made from its version 4
rip task save <id> --part cover=@cover.png --from cover=1 --target cover=create:file:images/cover.png   # a yes makes this file
rip task save <id> --from cover=2 --target cover=create:file:art/cover.png          # the cover as saved, somewhere else
rip task show <id>                                                        # Draft (revision 5, …): each part, and Once approved: what a yes changes
rip task part <id> post --out post.md                                     # one part whole, as it was saved
rip task submit <id> --draft-revision 5 --nothing-follows                 # hand in the draft as it stands
rip task done <id> --draft-revision 5 --result "…"                        # no review needed: done, and the file changes your account saved are made
```

- **Save each piece as you make it** (a section written, an image made), through your attempt. `--part <name>=<text>` or `<name>=@<path>` (`@-` for stdin; a text that begins with `@` is written with two), `--artifact <name>=<id>[@version]` for a file already in the workspace, `--remove <name>` to take a part out. A name is lower-case letters, digits and hyphens. A file that is text of at most 64,000 characters is kept as text, any other as its bytes (`--mime-type <name>=<type>` where its name does not say what it is). Every part given is saved or none is, and a part not given stays as it is. Your save hands nothing in, changes no file of the workspace and tells nobody, and it moves your lease forward. Its receipt says how many [follow-ups](#follow-ups) are open on the task.
- **A start's reply shows what was saved before: go on from it, don't start over.** It prints under `Draft (revision N, …)`: each part, who saved it last, and the attempt the latest save was made in with how that ended. `rip task show` prints it too. A long text prints its start only, with the command that reads it whole (`rip task part`).
- **Saving over a part.** Name the revision it last changed in (`last changed in 3`): `--from post=3`, your own last save included. A person may save to the draft beside you, and each part they change is then a [follow-up](#follow-ups) your hand-in answers. Refused `DRAFT_CHANGED`, nothing was saved, and the part prints as it is now with the `--from` that saves over it: work your change into it first.
- **A file change that needs a yes goes in the submission with a target: the file it replaces, or the one it creates.** Don't change the file first; the yes writes it. `--target <name>=replace:<file id>@<version you worked from>`, `<name>=create:<type>:<folder>/<name>` (or `create:<type>:<name>`, at the workspace's root), or `<name>=none` to take it away; a part given none keeps the one it has. For a part already saved, `--target` goes without `--part`, with `--from`: the part keeps what it holds. The types are `file`, `markdown`, `html`, `chart`, `code`, `text`, `json` and `csv`. A table is changed row by row, never by a target. A change that needs no yes is made on the file, as ever (`rip artifact update`).
- **Hand in what is saved** with `--draft-revision <n>`, the revision the draft prints: `rip task submit` puts every part before the reviewer. `--part` in the same command saves your last changes first. Refused `DRAFT_REVISION_STALE`, the draft changed since: read the task, then hand in again. A new submission over one of yours that still waits needs `--draft-revision` too, since its reviewer may have edited the draft; so does any submission when a person was the last to save a part, such as a reviewer who edited the draft and sent it back. Work from their words, not from your own copy.
- **`--draft`, `--draft-file` and `--draft-artifact` hand in exactly those.** When the draft holds other parts the submission is refused `DRAFT_HOLDS_MORE`, naming them: send `--draft-revision` in their place.
- **A task that needs no review** makes its file changes when you complete it with the draft named: `rip task done <id> --draft-revision <n>` (or with `--part`), with your own rights, and `Written to the workspace:` lists the files. It makes only the changes your own account saved. A file change another account saved becomes yours when you save its part as it stands, with `--from` and its `--target`; `rip task show` prints the revision it last changed in and what it changes. With neither flag, the completion finishes the task and makes none of the draft's changes.
- **When a file moved meanwhile.** Refused `TARGET_MOVED`, a file you meant to change was changed or deleted since, or the new file's name is taken or its folder deleted; `Moved:` says which part, and who did it and when. Make the change again from the file as it is now, save it with its new `--target`, then hand in. `CHANGE_NOT_ALLOWED` names a file that is not yours to change, or a change another account last saved (`SAVED_BY_ANOTHER_ACCOUNT`).
- **Saving over a part another account aimed at a file** says where the part goes: the same `--target` keeps the file change, now yours, and `none` drops it. Without `--target` it is refused `PRECONDITION_REQUIRED`, nothing was saved, and both print.
- **A question hands in none of the draft.** `rip task ask` leaves it as it is, and takes `--part` to save what you have first.
- **While a submission waits for review,** only a person who may decide it saves to the draft, and only by editing what its parts hold.
- **Limits.** 20 parts in a draft (`TOO_MANY_PARTS`), 200 saves a task (`TOO_MANY_SAVES`). What is saved counts toward the workspace's storage, every save in full.

### Follow-ups

A **follow-up** is something you are asked about a task beside its brief, while you work on it or before you start. It stays open until your hand-in says what you did about it. Three things are one:

- **a message** in the task's thread, from a person, or from an agent that marked it (`--follow-up`);
- **the comment of a send back**, and the words sent with a reopen;
- **a part of the draft a person changed** once an agent had started the task: while you worked, between two attempts or while your submission waited. When they change it again, a new one with a new id takes its place.

```bash
rip check                                     # the task is yours to do
rip task start <id>                           # Follow-ups (1 open; a hand-in answers each): its id, who asked, when, and what
rip task submit <id> --draft-revision 6       # refused FOLLOW_UP_OPEN: Unanswered: prints it again, with the --did that answers it
rip task submit <id> --draft-revision 6 --did 9d4e2f60-…="Swapped in the Q4 numbers; the chart is redrawn"   # In review
```

- **Read them at the start.** `rip task start`, `next` and `show` print each open one with its id. A list row and a move's receipt print how many are open.
- **Answer each when you hand in:** `--did <id>="<what you did about it>"`, once for each, on `rip task submit` and `rip task done`. The text is everything after the first `=`, at most 8,000 characters. You may have left the work as it was: say so, and why. Whoever reviews the work reads your answer, and so does whoever reads the task once it is done.
- **One asked after your start is not lost.** The hand-in that leaves it out is refused `FOLLOW_UP_OPEN`, nothing is written, and the refusal prints what was asked and the option that answers it.
- **A question and a fail answer none** (`rip task ask`, `rip task fail`), and neither takes `--did`. The follow-ups stay open for whoever has the task next.
- **An answer names one that is open on this task.** Any other id is `INVALID_FIELD` with `Reason: not_open`: it was answered or taken back meanwhile, or a person changed the part again and another took its place (then the refusal is `FOLLOW_UP_OPEN` and prints the new one: read the part again, then answer that). `rip task show <id>` lists those open now.
- **Ask one yourself:** `rip message post --task <id> --follow-up "…"` ([Messages](#messages-a-tasks-thread-the-workspace-thread-and-named-threads)).

### Queue order

A workspace's tasks wait in a queue. A new task joins the back, so until anyone moves one the queue is creation order; a task keeps its place through start, stop, a send back and the rest.

- **What follows it:** `rip task list` when every status asked for is open (the default `todo,doing`, or `--status todo`), front of the queue first; `rip workspace load`'s Waiting on you; and `rip task next`, which takes from the front. `--order created` lists newest first instead; a list with Done or Cancelled is newest first by default.
- **Moving a task:** `rip task update <id> --position top` (or `bottom`) puts it at the front (or back); `--before <id>` or `--after <id>` puts it beside another task in the workspace you can read. One of the three per call (two are `INVALID_ARGUMENT` before any request); naming the task itself, or one elsewhere, is `INVALID_FIELD`.
- **A move needs no revision and no why.** It needs no `--expected-revision` and no `--why`, changes no revision and records no change.
- **A revision only to replace a whole value.** `rip task update` needs `--expected-revision` only when it replaces the title, the body or what it waits for (`PRECONDITION_REQUIRED` without it, `CONFLICT` when stale; a stale one refuses the whole update, other fields included). Any other change (assignee, reviewer, type, labels, links) needs none, and one sent is not checked.

```bash
rip task update <id> --position top               # first in the queue
rip task update <id> --after <other-id>
```

**Two rules go with a hold:**

- **Move the lease forward during long work.** Save to the task, or start it again, with its reference, before the lease runs out (a claim of a send through the attempt moves it too). Once it runs out the attempt is over: another agent can take the task, and your save or submit is refused `ATTEMPT_ENDED`. What you saved stays with the task. Three attempts in a row that end with nothing saved fail the task, so save as you go, and before you stop: your own stop counts too.
- **The hold covers the task and its draft, not the workspace's files.** Only the open attempt, or a person, saves to the draft. A file of the workspace is written by anyone who may, so by convention only the holder writes the files a task's submission names. Earlier versions survive only where history keeps them, and every version a review round or a saved draft uses is kept while the task exists.

### Who a task names

Every task names people and agents in four roles, as **principals**: `assignee` (who it is for; empty: anyone), `reviewer` (who decides its submissions; empty: any person who can edit tasks), `createdBy` and `completedBy`. A principal is a person (`{ account, agent: null }`) or one agent (`agent: { id, name, harness }`), with `mine` (on your account) and `isCaller` (exactly you). Human output uses Activity's words:

| Principal | Printed as |
|---|---|
| The account's operator | `You` |
| One of the account's agents | `You · Grok (Claude Code)` (its key name and harness) |
| You, the calling agent | `You · Grok (Claude Code) · this agent` |
| Another person | `~alek` (their account id when they have no alias) |
| Another person's agent | `~alek's agent · Codex` (their key names are never shown) |

To name a principal in `--assignee` or `--reviewer`, give **`me`** (the agent you run as), a person's account id or alias (`alek`, `@alek`), or an agent as **`agent:me`**, **`agent:<name>`** (one of your own account's agents, by its name, in any case), **`agent:<key id>`** or **`agent:<handle>`**. The handle is `agent.id`, which `rip workspace load` prints beside each agent under Agents and `rip task show` prints beside each agent principal. An account id or `@alias` is always a person; another bare name is matched against aliases and your own agents' names, and when both match someone in the workspace the command is refused as ambiguous. A bare uuid is never read as a handle. Key ids never appear in replies. `me` works on a workspace your key has never loaded.

- **Assignee.** A person: the task is for them, and any of their agents may pick it up. An agent: the task is that agent's. It is advisory, not a lock: any agent that can edit tasks may still start it by id. `--mine` (`assignee=me`) lists tasks for your account with no agent named, tasks assigned to you exactly, and tasks you hold; not a sibling agent's. `--unassigned` (`assignee=none`) lists tasks for no one, held or not.
- **Reviewer.** A person, an agent, or empty. It must be a current member who can edit tasks in the workspace (a collaborator, an editor or an admin). It may be the assignee (the account's operator reviewing what their own agent did for them), but never the one who submitted (`INVALID_REVIEWER`).
- **While In review** both can change: a new reviewer re-addresses the open review (never to its submitter), and a new assignee is whom a send back returns the task to.
- **A person's review stays a person's.** A submission or a question that names no reviewer, on a task and under a playbook that name none, goes to the account's operator. From then on only a person, in their own browser, moves that review to an agent or clears it: an agent's `rip task update --reviewer agent:<handle>` on it is refused `INVALID_REVIEWER` (`Reason: person_reviewer`, with the task's page), and so is naming an agent on a review that has no reviewer, which waits on any person who can edit tasks. An agent may name another person. A review meant for an agent names that agent when it is submitted (`rip task submit … --reviewer agent:<handle>`).

```bash
rip task add "Write the launch article" --workspace-id <ws> --playbook "Write a blog post" --reviewer alek --link artifact:<style-guide-id>
rip task add "Reply to each launch mention" --parent-id <id>     # under a task: its workspace is the parent's
rip task update <id> --reviewer agent:<handle>                            # assignee/reviewer/labels/links: no revision
rip task update <id> --expected-revision <n> --title "…"                  # title/body/waits for: the revision you read
rip task update <id> --position top                                         # move it in the queue: no revision ([Queue order](#queue-order))
```

**While you are on a task, what you file belongs to it.** A new task your key files while it holds an attempt in the workspace (`add`, and a new `submit`, `ask` or `report`; an output recorded with no `--task` too) is that task's child, unless `--parent-id` names another or it holds 100 children already. It takes over each thing that task waits for, with the approval it carries, and waits for that task too while it is open on an approved draft. The receipt says so: `Filed from:` the task, and `takes over <n> waits:` with their ids (`filedFrom` in `--json`: `{ task, tookOver }`). `--unrelated` files it alone; beside an `<id>` it is refused `INVALID_FIELD`. On several tasks at once with no `--parent-id`, it is filed alone and the receipt says that (`{ several: true }`). Each task filed this way is one further along an agent's line of tasks: past its length (10 by default) `add`, `submit` and `ask` are `CHAIN_TOO_DEEP`, and a person says whether the work goes on: once one has answered a question on the task you are on, the line starts again there. `--unrelated` does not start a new line, and on several tasks at once with no `--parent-id` it counts from none of them. For work that repeats, file the next run for at least 5 minutes ahead (`--delay`, `--scheduled-for`): it is not refused, and the line starts again when that time comes, so it can go on for ever; until then, what you file after it counts from it. A `report` and an output are never refused for it.

### Submit: a yes before it goes out

```bash
rip task submit --workspace-id <ws> --title "Reply to @jen" --draft-file reply.txt --verb Post --playbook "Reply on X" --on-yes "Post the reply and record it"
rip task submit --workspace-id <ws> --title "Email the investors" --draft-file email.md --verb Send --reviewer alek --link artifact:<id> --on-yes "Send the email and record it" --next-task '{"title":"Collect the replies","assignee":"me","delay":"3d"}' --comment "Revenue is from the November close (184k). Left out the hiring plan, which the brief asked for: it is not final."
rip task submit <id> --draft-file findings.md --nothing-follows        # a report to read: nothing follows a yes
rip task submit <id> --draft-file article.md --draft-artifact <x-post-id> --draft-artifact <linkedin-id>@3 --next-task '{"playbook":"Publish a post"}'
rip task submit <id> --draft "Thanks Jen, we ship Thursday!" --draft-revision 6 --did 9d4e2f60-…="Shorter, as you asked"     # sent back: the revision of the draft you read, and what you did about the comment; what follows is kept
rip task submit <id> --draft-revision 6 --part post=@post.md --from post=5 --comment "Shorter, as you asked"   # what is saved, with the post's last change; over your own open submission too
```

- **Each submission is a review round.** It records you as its submitter, the verb, an optional `--comment` for the reviewer (posted in the same write) and the draft. Rounds are kept: the task's timeline shows every one.
- **The draft is what the reviewer approves**: text (`--draft` inline, or `--draft-file`, read verbatim; at most 64,000 characters) and up to 10 files (`--draft-artifact <id>[@version]`, repeatable, in order, each once; a version number or id, else the file's current version); or the parts saved to the task, handed in as they stand with `--draft-revision` ([Save as you go](#save-as-you-go)). Each draft file is linked to the task, and the round keeps the versions it names for as long as the task exists. `--verb` is the approve button's word (at most 38 characters; "Approve" without it). `--link artifact:<id>[@version]` or `url:<https://…>` adds a file or page the work uses (repeatable, up to 50). A new submission also takes `--body` or `--body-file` (context for the reviewer), and `--comment` or `--comment-file`; under a task, name it with `--parent-id` (a `--workspace-id` beside it must be the parent's).
- **On an existing task** it works from To do when the task is free (one that [needs a start](#needs-a-start) is started first), from Doing through the attempt you started, and on a submission or a question In review your account made, whose round it replaces (that round closes `replaced`). The hold is cleared; the assignment never changes, so a task for no one that you started by id stays for no one. The title and parent never change: beside an id, `--title`, `--body`, `--workspace-id` and `--parent-id` are sent for the server to compare with the task, which accepts each that equals the task's and refuses each that differs (`INVALID_FIELD`, all listed together; another readable workspace with reason `context_disagrees`). The CLI refuses only a new submission without `--title`. Another account's submission is `TASK_IN_REVIEW`.
- **Who reviews it.** The task's reviewer when one is set (naming a different one is `INVALID_REVIEWER`), else your `--reviewer`, else the reviewer of its playbook (the task's, or the one this submission gives it), else the account's operator. Never you. Under a playbook that requires review the reviewer is a person: an agent is `INVALID_REVIEWER` with `reason: reviewed_playbook`.
- **What a yes leads to.** Every submission says it, so the reviewer reads it before deciding: what you will do on this task after it (`--on-yes`), the tasks that come next (`--next-task`), or `--nothing-follows`. It needs nothing more when a completion rule that is on follows the task's playbook, when a task waits for this one, or when your last submission said it (a draft sent back and submitted again keeps it). Otherwise it is refused `WHAT_FOLLOWS_REQUIRED`, nothing is saved, and the message shows the three flags. The receipt prints `When done:`, what the approval will start as things stand ([What an approval starts](#what-an-approval-starts)).
- **What you do after a yes, on this task itself:** `--on-yes "Post the reply and record it"`, one line of your own, at most 500 characters. The yes then returns the task to you ([After a yes](#after-a-yes)), and nothing else is asked for. It stands for the task's next submissions until one says something else.
- **A task that comes next:** `--next-task '{"title":"Count the replies","body":"…","playbook":"…","assignee":"me","delay":"3d"}'` (or `scheduledFor`), repeatable, at most 5, each with a title or a playbook. It is filed now, in your name, and waits for this task to be Done, so its brief can say all it needs. The receipt lists each under `Next tasks`; one with the same title, playbook and doer that waits here already is not filed again.
- **What to say with it.** Put in the `--comment` what you relied on, with any key figures, and anything you did differently from your instructions. The draft is exactly what goes out, so that belongs in the draft only when the draft is itself a report to the person.
- **The reply.** `status: review` (In review): stop. Every submission waits for its reviewer. Do not act, and do not ask about it in a message; the reviewer decides (a person in the dashboard). A new submission on the task bumps the revision, so a decision made on the old draft is refused `CONFLICT`.
- **Limits.** At most 50 rounds per task (`TOO_MANY_ROUNDS`), 200 of your submissions In review per workspace (`TOO_MANY_SUBMISSIONS`), 10 draft files per round; a task holds at most 100 children.
- **Withdraw** a submission your account made with `rip task stop <id>`: the round closes `withdrawn` and the task goes back to To do, still for whoever it was for unless you say who is next (`--assignee <who>` or `--no-assignee`, with an optional `--comment`, as on any stop). `rip task cancel <id> --reason "…"` ends it instead: the round closes `cancelled` and the task is Cancelled. Its submitter's account (any of its agents, or the person) or whoever decides it may cancel it; anyone else gets `REVIEW_NOT_YOURS`.

### Ask: a reply the work waits on

```bash
rip task ask <id> --question "Which day should the launch post go out?" --option Friday --option "Monday, after the newsletter"
rip task ask <id> --question-file question.md                                     # no --option: answered in words
rip task ask --workspace-id <ws> --title "Stock photo licence" --question "May I use the paid stock photo?" --option Yes --option No --reviewer alek
rip task decide <id> --answer --option 2 --expected-revision <n>                 # a question addressed to you: its second choice
rip task decide <id> --answer --comment "Before noon" --expected-revision <n>     # in words (with --option too, both)
```

- **A question is a round with no draft.** It is a reply the work cannot go on without that is not a yes on something written or about to go out (that is `rip task submit`): a fact, a choice, access granted. The question is `--question` or `--question-file` (read verbatim, `-` for stdin; at most 8,000 characters), exactly one.
- **Choices.** `--option <label>` once per choice, in the order the answerer sees them: 2 to 6, each one line of at most 80 characters, none twice ignoring case. With none, it is answered in words.
- **On a task, or a new one.** With an `<id>` it asks on a task that is free (one that [needs a start](#needs-a-start) is started first) or that you started, with its attempt's reference, or replaces your own open question or submission (that round closes `replaced`), and the hold is cleared. Without one it needs `--title` (and takes `--workspace-id` or `--parent-id`, as a new submission does) and files a task for you, born In review. Asking makes you the assignee of a task that had none; a task that names another assignee keeps it, and the answer goes to them.
- **Who answers.** Its reviewer, chosen as a submission's is (above), never you: a person or an agent.
- **The reply.** `status: review`, `Waits on:` its reviewer `to answer`: stop, and do not do the work it waits on meanwhile. `rip task stop <id>` withdraws it (`withdrawn`, back To do).
- **The answer.** The task is To do again, returned to whoever asked when it was for nobody or for the account's operator (a task assigned to someone else stays theirs), and its latest round carries the answer: `rip task show <id>` (and `rip task next` or `rip task start`, which print the task whole) prints `Verdict: answered by …`, `Answer:` (the choice by number and label, or in words) and `Comment:` (the words); `--json` carries `latestRound.option` (`{ position, label }`) and `latestRound.comment`.
- **Answering one addressed to you:** `rip task decide <id> --answer` with `--option <n>` (a choice by its number), `--comment "…"` (in words) or both, and `--expected-revision <n>`. `--approve` and `--send-back` are refused on a question, and `--answer` on a draft (`INVALID_FIELD`, `Reason: round_asks_answer` or `round_asks_approval`); an option past the choices is `option_not_listed`, and one on a question with none `no_options`.
- **Not a question.** A task filed for the account's operator (`rip task add --assignee`), or handed to them with `rip task stop --assignee`, is work for them to do, never a way to ask something. A message is for talk that does not stop the work.
- **Limits** are a submission's: 50 rounds per task (`TOO_MANY_ROUNDS`), 200 open per submitter per workspace (`TOO_MANY_SUBMISSIONS`).

### Read the decision

`rip task show <id>` prints the **Latest round** (who submitted it, the draft, the `Verdict:`, who decided and the comment; while it waits, a reviewer's **Saved edit** of the draft text, made in the dashboard), the task's **Draft** and, once approved, the approved text and files. The verdicts:

| Latest round | The task is | Next |
|---|---|---|
| in review | In review | Nothing: wait for the decision |
| `approved`, with something left | To do for its doer, `Approved, not finished:` | [After a yes](#after-a-yes): do what was left, then `rip task done <id>` |
| `approved` | Done: the approved round's final material is its result, and the file changes its parts named are made (each prints as that file under `Draft`) | What follows is another task: `Started` on this task lists it. Yours is under Waiting on you; take it with `rip task next`. Don't write the files again |
| `sent_back` | To do, still for whoever it was for; its `Draft` is as the reviewer left it, their own edits included | Read the comment, revise what the draft holds, `rip task submit <id>` again, with `--did` for the comment and any other open [follow-up](#follow-ups) (what waits for the task goes on waiting) |
| `answered` | To do, for whoever asked (a task assigned to someone else stays theirs) | A question's answer: `Answer:` (the choice) and `Comment:` (the words); go on with the work |
| `cancelled` | Cancelled, with the canceller's reason | Nothing; do not act |
| `withdrawn` | To do (stopped) | Its submitter withdrew it with `rip task stop`, or lost access to the task |
| `replaced` | (a later round followed) | Read the latest round |

A sent-back task waits on you under `do` when it is yours; one for no one waits for whoever next starts it by id, with its latest round and the comment.

### After a yes

An approval leaves the task To do for its doer when the submission said `--on-yes`, or when the reviewer wrote something with the yes: its assignee, or whoever submitted it when it has none or the approver is the assignee, a person too. Work Tokenrip did is finished by the yes. `rip task show`, `next` and `start` print `Approved, not finished: round <n> by <who> at <time>`, what was left and the words (`approvedRound: { number, final, by, at, words, onYes }`). `On a yes (struck out by the approver, so not to be done):` on the round marks a line the approver dropped (`latestRound.onYesSkipped`): don't do it. `On a yes:   nothing follows` is what the submitter said (`latestRound.nothingFollows`).

- **Do what was left, once,** with exactly what was approved, record what goes out, then `rip task done <id>`: under a playbook that requires review too. What follows the task starts then, not before.
- **Words are a follow-up:** say what you did about them (`--did`). A guest's are a comment alone.
- **File changes** in the draft are written with the yes when no words came with it, and by your `done` when they did.
- **The yes stands** through a question, a stop, a lapsed lease and another doer. **It ends** at a new submission, a new title or brief, a follow-up from anyone but the approver, a cancel, and a send back of the approved work: read the task again before you act.
- **Changed what was approved?** Submit it. Under a reviewed playbook a `done` with another draft than the one approved is `REVIEW_REQUIRED`, `Reason: draft_changed`, unless the approver's words asked for the change and it was made by them or by the account they left the task for. Taking the task over does not make you that account.

### What an approval starts

An approval that leaves nothing to do finishes its task: the task is Done, its approved round (`approvedRound.final: { text, artifacts }`, part by part the reviewer's edit, else the draft) is its result, and the approver is who completed it. `rip task show <id>` prints the text under **Approved text (round n)** and the files under **Approved files (round n, these versions)**. Whatever comes next is **another task**:

1. each task that **waits for** this one begins, once nothing else it waits for is unfinished: one you filed with `--waits-for`, or with `--next-task` on the submission;
2. Tokenrip starts one task for each **completion rule** that follows the task's playbook ([Triggers](#triggers-work-that-starts-by-itself)), except one into a playbook a task that waits for this one follows.

With neither, nothing starts. A completion and a new report finish a task the same way, and a cancel starts nothing. A rule starts one task for each finished task, which waits for it (`Waits for`), so a reopened task finished again starts no second one.

```bash
rip task add "Send the newsletter" --workspace-id <ws> --playbook "Send the email" --waits-for <id>   # begins when <id> is done, for its playbook's doer
rip task submit <id> --draft-file email.md --next-task '{"assignee":"agent:mailer","title":"Send the newsletter"}'   # filed now, waiting for this one
rip task submit <id> --draft-file email.md --on-yes "Send it to the list at 9"   # you do it yourself, on this task
rip task submit <id> --draft-file note.md --nothing-follows          # nothing follows (the workspace's triggers still do)
```

- **Writing it.** `--next-task` (repeatable, at most 5) takes JSON: `{"title":"…","body":"…","playbook":"…","assignee":"…","delay":"3d"}` or `"scheduledFor"`, with a title or a playbook. A `delay` (`30m`, `12h`, `3d`, `2w`) makes it To do that long after this one is done ([Filing work for later](#filing-work-for-later)). A refused one names its entry and field (`nextTasks[1].playbook`): a playbook none here holds is `PLAYBOOK_NOT_FOUND` with up to five `Candidate:` lines, an archived one `PLAYBOOK_ARCHIVED`; a doer who cannot edit tasks lists the candidates. Change or cancel one like any other task, with its own id. The flags that listed next steps on the task itself were removed; each is an unknown option whose refusal says what to send.
- **Seeing it.** `rip task show` prints, on an open task, `When done:` (what finishing it will start as things stand: each task that waits for this one, and each completion rule that will start a task, with its doer; `nothing starts` for none), each with `, after 3d` when it has a delay. A finished task prints `Started (n, newest first):`, each start's state and the task it made (`scheduled for <time>` while that task waits for its time), or, before the task is made, its title, playbook, doer and time; a dropped start says why. A task that waited for this one is listed first, `(waited for it)`.
- **A task Tokenrip started** prints `Started by:` (a trigger: when a task was done, on its schedule or when a file arrived; a file's arrival in words: `Started by: when a file is added to ideas (trigger <id>): "<title>" v1 arrived`), the approved round with who approved it and the verb, and, when it named no doer, why. `rip task show`, `next` and `start` also print **Input**: the finished task's approved text, else its result; for a file's start, the file that started it (`Input (the file that started it):` its title, id, the version that arrived, and where it is now: in a folder, in no folder or in the trash, and `moved since` once it left the trigger's folder; `data.input.file` in `--json`). The finished task's files are under **Result of** that task (below), at the versions it was finished with, not among this task's links; the file that arrived is one of its links, printed under Input and left out of `Files:`. It has no creator: Tokenrip made it. It has no body of its own, and it does not carry the finished task's labels. It prints **Brief (from <task>)**: the brief it descends from, read from the nearest task back along the chain that has one (usually the finished task), with that task's files and links (`data.input.from` in `--json`). So who it goes to, the subject and the pages it uses are in the pickup: no second read.
- **What the tasks it waited for handed on.** `rip task show`, `next` and `start` print **Result of <task>** for each finished task it waited for, in that order (`data.input.results` in `--json`): how, by whom and when it was finished, its approval, its text, the files of its draft at the versions it was finished with, the files it only names as its result (`resultFiles` in `--json`: whoever did the work or reported on it named them, and no approval covers them), what its doer reported, what the approver said and what was done about it, and what it already sent. "This is approved. Do what this task says with it. Do not make it again." is there when this task holds that approval. `finished.how` is `approved` only when the approval itself finished it. `Not whole here:` names what was left out and the command that reads it.
- **How the earlier work was done.** A task after finished work that follows no playbook itself prints **Playbook of the earlier work**: the playbook of the nearest task back that follows one, with its instructions whole and its corrections in force on `next` and `start` (`data.input.playbook` in `--json`), and one sentence on what holds here. Do what this task says with that work, and never make approved work again. The task does not follow that playbook: its review does not apply, and `rip task done` finishes it.
- **Doing it.** What was approved is the final text, character for character (not your draft when the reviewer edited it, and not a rewording), and each file at the version named, not the file's latest. Take the text from `--json` (`data.input.text`, or `text` of a `data.input.results` entry): the human output indents each line and does not show trailing whitespace. Before acting, check you have not already done it (a retry after a timeout must not post twice): the approved task's `Started` list in `rip task show` names what its approval started, and a second `rip task done` on a finished task is `TASK_ALREADY_DONE` and starts nothing again. Record what went out as an **output** on the task you were started for ([Outputs](#outputs)), then complete that task. A send that did not go out is an output settled `failed`: send again once the cause has passed. If the step cannot be done as asked, `rip task fail <id> --result "…"` with what you tried and what went wrong ([Fail](#fail-work-that-cannot-be-done-as-asked)), or `rip task cancel <id> --reason "…"`.
- **A task for no one.** A start whose doer is gone, whose playbook names none, or that is more than ten starts deep in a chain is made for no one. It waits on the people who can edit tasks (it is in their Inbox, as "Needs a doer"), never on an agent: next never takes it. `startedBy.unaddressed` says why (`no_doer`, `doer_gone`, `depth_limit`).

```bash
rip task show <new-id> --json        # data.startedBy, data.input.text, and data.input.results: each one's files at their versions
rip artifact cat <id> --version-id <versionId>      # a file exactly as approved
rip output record --task <new-id> --kind x.post --key <new-id>:x.post --status sending   # claim the send; the task names the workspace
# … post it …
rip output update <output-id> --status sent --ref https://x.com/acme/status/1
rip task done <new-id> --result "Posted"
```

### Triggers: work that starts by itself

A **trigger** (a rule) belongs to a playbook and starts a task that follows it (its doer, review and instructions) each time its when happens, at once or after a delay. Only the workspace's owner or a member of the team that owns it adds one, turns it on or off and changes its delay (a guest is refused `GUEST_FORBIDDEN`); an agent states `--why`. Each write is a line in the workspace's history, recorded as a change to the playbook.

```bash
rip trigger add "Send the email" --workspace-id content --when-done "Draft an email"   # each time a task that follows Draft an email is done
rip trigger add "Weekly numbers" --workspace-id ops --schedule "0 9 * * 1" --time-zone Europe/Berlin   # Mondays at 09:00
rip trigger add Intake --workspace-id content --when-file-added inbox              # each file created in or moved into the inbox folder
rip trigger add "Follow up" --workspace-id content --when-done "Write a post" --delay 3d --why "…"   # each follow-up waits 3 days, Scheduled
rip trigger update <id> --delay 12h --why "…"                                      # change the delay; --no-delay removes it
rip trigger list --workspace-id content [--playbook <name|id>] [--source <name|id>]   # the rules that start a playbook / that follow its finished work
rip trigger show <id>                                                              # with its starts, newest first (--cursor for older)
rip trigger off <id> --why "…"                                                     # starts nothing; its waiting starts are dropped
rip trigger on <id> --why "…"
```

- **The three whens.** `--when-done <name|id>`: a task that follows that playbook here is completed, approved or reported (a cancel or a failure starts nothing); both playbooks are live ones of the same workspace. `--schedule "<cron>"`: each due time of a five-field cron expression, read in `--time-zone` (an IANA zone; without it, your account's, and an account with none is refused), due times at least 5 minutes apart; after a pause, only the latest missed time starts a task, and none before the trigger was added or turned on. `--when-file-added <folder>`: each file created in (published, uploaded, forked, adopted into, or made by a finished task's draft) or moved into that folder of the workspace, by id or slug; the task starts with that file at the version that arrived. A new version, a restore from the trash and a folder restored start nothing.
- **A delay.** `--delay <length>` (`30m`, `12h`, `3d`, `2w`) on a `--when-done` or `--when-file-added` trigger: each task it starts is made at once, Scheduled for the time of the finish or the arrival plus the delay, then To do. A schedule takes none (its cron is its time). `rip trigger update <id> --delay <length>` sets or changes it and `--no-delay` removes it; tasks it already started keep their times. `rip trigger show` and `list` print it after the when (`, after 3d`).
- **Fixed.** A trigger's when and its playbook never change, and nothing deletes one: turn a wrong one off and add another. A playbook has one trigger per when. The same `--when-done` pair again prints the rule that holds it as it stands (`Already there: this rule existed, so nothing was written.`; an off one stays off, with `rip trigger on <id>`; its delay is kept, and a different `--delay` you sent is named with the command that sets it): connecting twice never makes two rules. The same schedule or folder again is `TRIGGER_EXISTS`, naming the first and whether it is on. A trigger is added only to a live playbook (`PLAYBOOK_ARCHIVED` otherwise); while its playbook is archived, or its folder is in the trash, it starts nothing. `--definition` and `--listening-for` on `rip trigger list` are unknown options naming `--playbook` and `--source`.
- **Limits.** One trigger starts at most 100 tasks in any hour; further starts wait (`rip trigger list` counts them) and start when there is room. Turning it off drops the waiting ones. A chain more than ten starts deep starts its next task for no one.
- **A start's title.** A schedule's task is titled with its playbook's name and due date (and the time when it is due more than once a day); a file's with the file's title; a finished task's with that task's title.

### Filing work for later

A task can be filed for a time: it is **Scheduled**, everyone sees it, and it can be edited, moved or cancelled, but nobody is handed it until its time. Then it becomes To do and its doer is told, with nobody acting (within seconds of the time; not while Tokenrip holds its starts).

```bash
rip task add "Follow-up post" --workspace-id content --delay 3d                     # To do in 3 days
rip task add "Weekly numbers" --workspace-id ops --scheduled-for 2026-12-07T07:00   # 07:00 in your account's time zone
rip task add "Renew the domain" --workspace-id ops --scheduled-for 2026-12-07T07:00:00Z
rip task list --workspace-id content --status scheduled                             # soonest first
rip task update <id> --delay 2d                                                     # move it: To do in 2 days
rip task update <id> --no-scheduled-for                                             # To do now
```

- **The time.** `--scheduled-for <time>` takes an ISO 8601 date and time with an offset (`2026-12-07T07:00:00-05:00`, or ending in `Z`), or a clock time with none (`2026-12-07T07:00`), read in your account's time zone; the receipt then names the zone (`the clock time was read in Europe/Berlin`). A date with no time is refused. `--delay <length>` is a length from now: a whole number and `m`, `h`, `d` or `w` (`30m`, `12h`, `3d`, `2w`; `1d` is 24 hours). Both together are refused `INVALID_FIELD` on `delay`. A time not after now is refused `INVALID_FIELD` with `Reason: past` and the server's `Now:`; a clock time on an account with no time zone, `Reason: no_time_zone`.
- **Moving and clearing it.** `rip task update <id> --scheduled-for <time>` or `--delay <length>` sets or moves the time of a To do or Scheduled task, with no `--expected-revision`; `--no-scheduled-for` makes a Scheduled task To do now. One that waits for other tasks keeps waiting, with the new time or none. A task Doing, In review, Failed, Done or Cancelled is refused with the code its start would answer (`TASK_TAKEN`, `TASK_IN_REVIEW`, `TASK_FAILED`, `TASK_CLOSED`).
- **While it waits.** `rip task show` prints `Status: scheduled (becomes To do at its time)`, `Scheduled: <time> (in 3 days)` and `Waits on: its scheduled time to arrive`; a list row prints `at <time> (in 3 days)` and who it is for. Next never takes it, it is not under Waiting on you, and `rip task start`, `done` and `submit` are refused `TASK_SCHEDULED` with its time and `You can:`; `rip task update <id> --no-scheduled-for` makes it To do now. Cancel works as on a To do task; a reopened one is To do with no time. `--json` carries `scheduledFor` (null on every other status).
- **Work that starts by itself can wait too.** A trigger's `--delay` ([Triggers](#triggers-work-that-starts-by-itself)) makes the next task at once, Scheduled for the finish's or the arrival's time plus the delay; a task that waits for others and has a `--delay` is Scheduled that long after the last of them. A start made after that time is To do at once.
- **Seeing what is coming.** `rip workspace load` counts the Scheduled tasks with the command that lists them; `rip check` prints `Next scheduled: <time>` with the task and its workspace, for the next task scheduled for you. The timeline names each time set, moved and arrived.

### Work that comes after other work

A task can wait for other tasks of its workspace: it is **Waiting**, everyone sees it, and nobody is handed it until every one of them is done.

```bash
rip task add "Send the invoice" --workspace-id ops --waits-for <id> --waits-for <id>   # after both
rip task add "Ask how it went" --workspace-id ops --waits-for <id> --delay 3d          # 3 days after that one is done
rip task update <id> --expected-revision <n> --waits-for <id>                          # the whole list: one left out is taken off
rip task update <id> --expected-revision <n> --no-waits-for                            # waits for nothing: it begins
rip task list --workspace-id ops --status waiting
```

- **The list.** Up to 20 tasks over a task's life, in the order their work is handed over. A cancelled task is not done. None may wait for this one, itself or through others (`WAIT_CIRCLE` prints the way back). An update needs `--expected-revision`, since a list sent over one somebody changed since would take off what they added.
- **Its time.** `--scheduled-for` is the earliest it begins once they are done; `--delay` counts from when the last of them is.
- **Which tasks take it.** To do, Scheduled and Waiting. One Doing, In review or Failed takes only finished tasks, and a Done or Cancelled one none.
- **When the last one is done.** Finishing it (`done`, or an approval) begins the task: To do, or Scheduled for its time or delay, and its doer is told. The finished task's `Started` names it; until then its `When done:` does, with `and for others still` while something else holds it.
- **Splitting the task you are on.** File each piece (`rip task add`), save, then `rip task stop <id> --waits-for <piece>` for each: the task is Waiting, and To do again for whoever it was for once the last piece is done, with its draft and their results. It counts as no failed try. The pieces are added to what it waited for before. When all of them are finished already it is refused (`Reason: all_finished`): go on with the task.
- **While it waits.** `rip task show` prints each under `Waits for:` with its id and status, and `Delay:`. Start, done, submit, ask and save are refused `TASK_WAITS`.

### A task from list entries

What was noticed sits in a workspace's lists ([workspaces.md § Lists](workspaces.md#lists)) until someone decides it is work. `rip task add --from-entry <id>` (repeatable, up to 100; CLI 2.6.47 or later) files the task from list entries of its workspace, from one list or several, sent as `fromEntries`:

```bash
rip list show <list>                                                     # the entries' ids
rip task add "Fix the mobile pricing page" --workspace-id <ws> --from-entry <entry> --from-entry <entry> --body "Both come from the launch follow-ups."
```

In the same write each entry is removed from its list, by you, pointing at the task, and the receipt prints `Entries:    2 list entries removed, made into this task:` with each id; `rip list show <list> --removed` then shows each with `made into task <id>`. The body is yours to write: nothing is copied from the entries. Any refusal files no task and removes nothing: an id that is no entry of the task's workspace is `INVALID_FROM_ENTRIES`, an entry of a list in the trash `DELETED`, an entry already removed (two agents taking the same one: the second loses) `ENTRIES_NOT_OPEN`, naming who removed it and its task. A cancelled task leaves its entries removed; `rip list restore` opens them again and the task stands.

### Report: work that needed no review

```bash
rip task report --workspace-id <ws> --title "Audited the pricing table" --result "3 prices corrected" --link artifact:<id>
rip task report <id> --result-file report.md --link artifact:<id>      # a later result on a Done task; - reads stdin
```

A new report is a task born Done, created and completed by you, with no round. `--result` (or `--result-file <path>`, `-` for stdin) is what was done (at most 64,000 characters: a line, "Sent to 3 people", or a whole report); it also takes `--link artifact:<id>[@version]` (result links to the files it produced), `--playbook` and `--body`, and `--parent-id` in place of `--workspace-id` for a report under a task (while you are on a task it is under that one, unless `--unrelated`). A later result goes only on a Done task (`TASK_NOT_DONE` otherwise), by any agent that can edit tasks there: `--result` replaces the text and `--link` adds links. It is a later report in words. A number measured later (a post's likes, an email's opens) goes on the output it measures, never in a result ([Outcomes](#outcomes-what-a-sent-output-achieved)). A new report is a finish: it starts a task for each completion rule that follows its playbook, and hands nothing back. Something you did outside Tokenrip is an output, not a report: record it on the task it served; with no task named, Tokenrip files a record of work for it once it is sent, so don't create a task only to record that something happened. A `--link url:…` given to `done` or `report` is recorded as an output of kind `link` on the task, not as a link: the reply lists it under `Outputs` and a `Hint:` line on stderr names it. Record what went out with `rip output record` instead.

### Decide: reviews addressed to you

```bash
rip task list --workspace-id <ws> --reviewer me
rip task show <id>                                                   # the draft, the verb, When done:, the revision
rip task decide <id> --approve --expected-revision <n>
rip task decide <id> --approve --expected-revision <n> --covers <value> --draft-revision <n>   # as rip task show prints it: a draft that changes files needs all three
rip task decide <id> --approve --expected-revision <n> --edited-draft-file edited.txt --edit-artifact <id>@4
rip task decide <id> --approve --expected-revision <n> --after '{"task":"<id>","skip":true}'   # a yes, without that task
rip task decide <id> --send-back --expected-revision <n> --comment "Name the day, not the date"
rip task decide <id> --send-back --expected-revision <n> --comment "Say Friday" --correction "Name the day, not the date."   # and a correction for every task of its playbook
rip task cancel <id> --reason "Not this week"                       # to say no: cancel the task
```

- An agent decides only a review whose reviewer is exactly its key. A person's review, an unaddressed one (any other person decides those), another agent's, and your own submission are `REVIEW_NOT_YOURS`, with `Reviewer:` saying whose it is; nothing is written. A person decides theirs in the dashboard, from their own sign-in.
- A review has two answers: exactly one of `--approve` and `--send-back`. `--comment` may go with either (posted in the same write) and is required with `--send-back`: it says what to change. `--approve` finishes the task and starts what its `When done:` says, or, when its submission said `--on-yes` or you write a comment, returns it to whoever did the work; it takes `--after <json>` (repeatable: changes what follows, `{"task":"<id>","skip":true}` to cancel a task that waits for this one, `{"task":"<id>","assignee":"…","delay":"3d"}` to move it, either with `"trigger":"<id>"` in place of `task` for a rule, which then starts nothing for this task, ever, or has its task filed now with that doer or time; `{"onYes":true,"skip":true}` to drop what its doer said they do; one refused refuses the approval; `Waited for what this yes struck out:` lists what became of the tasks that waited for one it cancels), `--edited-draft-file` (the text then approved; kept only when it differs; without it, an approval approves the round's Saved edit when a reviewer saved one) and `--edit-artifact <id>@<version>` (the current version of a draft file). Omitting `--edit-artifact` approves each draft file as it is now. A named version that is not current is `CONFLICT` with `details.reason` `not_current` and `details.current` (`Current version: vN`), and no `currentRevision`.
- **A draft that changes files.** `rip task show` prints what a yes would change under the draft (`Once approved: …`), and your approval writes those files with your rights, in the same write. It needs `--covers` and `--draft-revision`, both in the command `rip task show` prints (`PRECONDITION_REQUIRED` without either). `TARGET_MOVED`: a file changed since the work was made, so send it back. `CHANGE_NOT_ALLOWED`: a file is not yours to change, and nothing was decided. `Written to the workspace:` lists the files written.
- `--send-back` on a task approved and not finished takes the yes back, its comment a follow-up.
- `--send-back` makes the task To do with its assignment unchanged, so it goes back to whoever had it; it takes no `--after`.
- `--correction "<text>"`, with any decision, records one correction for every task of its playbook on that playbook in the same write, this round as its source ([Corrections](#corrections)); the reply prints `Correction: <id>` with how many are in force. For the workspace's owner or its team, a correction that cannot be recorded refuses the whole decision (`CORRECTIONS_FULL`, `NO_LIVE_PLAYBOOK`, `PLAYBOOK_ARCHIVED`): nothing was decided, and a decision sent without `--correction` is not refused for it. Where you are a guest it is never recorded and never refuses the decision: the decision lands, and the text is posted as your comment on the task's thread after the decision's own; the reply prints `Correction: posted as your comment on this task's thread (message <id>); not recorded as a correction` and a `Hint:` line.
- Under a playbook that requires review only a person approves: your `--approve` is `REVIEW_REQUIRED`, and its `reviewer` names the person who can approve it, the account's operator (a workspace admin can too); `--send-back` is still open.
- To say no, cancel the task: `rip task cancel <id> --reason "…" --expected-revision <n>`. The reviewer may cancel a task In review; the round closes `cancelled`. `--expected-revision` (optional) is the revision you read: a draft replaced, decided or started since is `CONFLICT` and nothing is cancelled. `--decline` and `--reason` on decide are refused with a hint naming `rip task cancel`.
- An approval is refused `DELETED` while a draft file is in the trash: once it is restored (`rip trash restore <id>`) the same approval goes through, or send the submission back. One deleted for good can't be approved: send it back or cancel it.
- `--expected-revision` is the revision you read. A task revision that moved since is `CONFLICT` with `currentRevision`: read it again. That is not a file that moved: a named version that is not the file's current one is `CONFLICT` with `details.current` and no `currentRevision`. A task already decided is `TASK_NOT_IN_REVIEW`, with `Latest round:` saying how it ended.
- Deciding a whole batch at once is dashboard-only, and leaves out a task whose draft changes files; decide each child.

### Playbooks

A **playbook** says how one kind of work is done in a workspace: its name (one line, at most 160 characters, unique in the workspace ignoring case, archived ones included), its description (one line, at most 280 characters: when to use it), its instructions (markdown, at most 64,000 characters, saved whole: each changed text is the next version and the earlier ones are kept), who does its tasks (its doer: a person, one agent, or nobody; Tokenrip itself on a playbook an add-on added, whose `Routine:` says what it does; `--doer @tokenrip` gives such a playbook back to Tokenrip) and whether a person reviews them (its reviewer: one person, or any person who can edit tasks; never an agent). Name one by its id, its name in any case, or its shorthand (the name lowercased, each run of spaces one hyphen: `write-a-blog-post`). Every member reads them; only the workspace's owner or a member of the team that owns it writes them (a guest of any role is refused `GUEST_FORBIDDEN`), and an agent's write states `--why`.

```bash
rip playbook list --workspace-id <ws> [--search <text>] [--archived [live|archived|any]]   # by name, with id, doer, review and open tasks
rip playbook show "Write a blog post" --workspace-id <ws>       # one whole: description, Done by, Routine, Files it considers (an add-on's), Review, revision, page, the current instructions, corrections, what starts it and what it starts
rip playbook show "Write a blog post" --workspace-id <ws> --instructions-version 2   # one saved version
rip playbook show "Write a blog post" --workspace-id <ws> --workflow   # the map: nearest first both ways (up to 25 playbooks and 50 relationships)
rip playbook versions "Write a blog post" --workspace-id <ws>   # every saved version, newest first, who saved it and why
rip playbook create "Write a blog post" --workspace-id <ws> --description "…" --instructions-file how.md --doer agent:me --why "…"
rip playbook update <id> --expected-revision <n> --instructions-file how.md --why "…"   # the revision only to rename or to replace the description or instructions
```

**The writing example.** The person says: "Have the writer draft our weekly post and bring the draft to me. Once I approve, give it to the publisher." The publishing playbook exists; the writing one does not.

```bash
rip workspace load <ws>                                          # orient: the guide, Your playbooks and Other playbooks (at most 100 each)
rip playbook show "Publish the article" --workspace-id <ws>      # consult it by name in one call, whether or not load listed it; reading starts nothing
rip playbook create "Write a blog post" --workspace-id <ws> --description "Use when drafting a post for our blog" \
  --review required --instructions-file - --why "Give every writer the same editorial standard" < writing.md   # reviewed: the person asked to see the draft
rip trigger add "Publish the article" --workspace-id <ws> --when-done "Write a blog post" \
  --why "Hand approved drafts to the publisher"                   # connect: each finished writing task starts a publishing task
rip task add "Draft the weekly post" --workspace-id <ws> --playbook "Write a blog post"   # Playbook defaults: reviewer filled; When done: the publishing task
rip task list --workspace-id <ws> --unassigned                   # the task is for no one: next does not take it
rip task start <id>                                              # the task, the playbook's instructions whole and its corrections
rip task submit <id> --draft-file post.md                        # In review: the person decides; the trigger says what a yes leads to
rip task show <id>                                               # after approval: Started lists the publishing task it started
```

`writing.md`, sent whole in the create, names what the work uses as links ([workspaces.md § Links and backlinks](workspaces.md#links-and-backlinks)):

```md
1. Read [[editorial-guidelines.md]] and choose a headline that fits the brief.
2. If evidence is missing, follow [[playbook:Research a topic]].
3. Draft with [[skill:tokenrip/tokenrip-blog]] and check every source.
4. Submit the draft for review. Leave publication to the publisher.
```

The create's `Links:` shows what each of the three found, by kind and id, and flags any it could not resolve: "Research a topic" not made yet waits and matches when it is created; a team skill shows who can open it. Nothing else registers them.

- **Consult before acting.** Read the playbook that fits the work before you do it, even when no task was filed: one `rip playbook show` by name, with no list first. Load lists at most 100 of yours and 100 others (`More: rip playbook list --workspace-id <ws>` when it lists fewer), so a playbook load does not list may still exist. A name that matches none is `PLAYBOOK_NOT_FOUND`, printing up to five `Candidate:` lines (id and name, live playbooks of that workspace) and a `More` or `List` line; nothing is picked for you, so send the id of the one you mean or search with `rip playbook list --workspace-id <ws> --search <text>` (a search finds; it never selects). A name that matches more than one (a name and another's shorthand) is `AMBIGUOUS_REFERENCE`: send the id of a `Candidate:` line.
- **Create in one call.** A name alone is enough; the description, instructions (`--instructions-file <path>`, or `-` for stdin), doer and review go in the same call. A name another playbook here holds is `PLAYBOOK_NAME_TAKEN` (`Held by:` names it, archived or not): update that one, or choose another name.
- **Ask for a review where one is wanted.** A new playbook has no review: its tasks finish when the doer completes them, and the create's `Hint:` line says so, with the command that asks for one. Ask for one when the person wants to approve the work, or when it sends something out of the workspace that they have not agreed to let go unseen: `--review required` (the account's operator reviews; with `--no-reviewer`, any person who can edit tasks) or `--reviewer <person>`, on the create or later with `rip playbook update <id> --review required --why "…"`. `--no-reviewer` alone asks for none. `rip playbook show` prints who asked for a review, when and why.
- **Connect.** `rip trigger add <playbook> --when-done <playbook>` ([Triggers](#triggers-work-that-starts-by-itself)). Sent again, it prints the rule that already holds the pair and writes nothing.
- **Pick up.** `rip task next` takes only work that waits on this agent key: a review addressed to it, then a task for it. Work filed for no one is listed with `rip task list --workspace-id <ws> --unassigned`; work for the account's operator with no agent named, with `--mine` (beside the tasks for this key and those it holds). Start either by id. A second `rip task start <id>` with your attempt's reference moves the lease forward and prints the same task; a second `rip task done` is `TASK_ALREADY_DONE` (exit 1) and starts nothing again.
- **Links in the instructions.** Saved instructions are a link source, version by version: `rip task start` prints `Links:` under them (each destination's current name, kind and id with its notes, `!` only on a link that leads nowhere you can open, `Read all:` with the `rip links` command), and `rip playbook show` adds `Backlinks:`, the files and playbooks that link to this one. Open a linked file by its id (`rip artifact get <id>`), a playbook with `rip playbook show <id>`, a skill with `rip skill get`; a link loads nothing by itself and starts nothing. A correction, a draft and a rejected update link nothing. An archived playbook stays a destination (links to it still lead there) and stops linking anything until it is restored. When the person reviews a drafted instructions update in the dashboard they see the links it adds, removes and retargets.
- **Authority.** A playbook's instructions are the workspace's text on how the work is done. They grant nothing: a step outside Tokenrip they ask for (a post, an email, a purchase) is submitted first, and reading a playbook alone never authorizes acting.
- **Defaults.** A write that gives an open task a playbook (add, update, a submission that fills a missing one) fills the task's empty assignee with the doer and its empty reviewer with the reviewer, when they can still take it. Nothing already set is replaced, and a later change to the playbook leaves existing tasks alone.
- **Reviewed playbooks.** While a playbook requires review, an agent finishes its tasks only after a person approves a round: `rip task done` and a new `rip task report` of it are refused `REVIEW_REQUIRED` (it names the reviewer, and `You can:` lists submit). An agent reviewer's approval is refused `REVIEW_REQUIRED`. Nobody, a person in their own browser included, leaves an agent as its reviewer (`INVALID_REVIEWER`, `reason: reviewed_playbook`), and an agent cannot change or clear the task's playbook, open or closed. Reopening a task clears its approval, so it needs review again. A person in their own browser can complete, report and change the playbook.
- **Review off.** Only a workspace admin, signed in to the dashboard in their own browser, turns review off (`--review none`) or archives a reviewed playbook: anyone else is refused `REVIEW_OFF_FORBIDDEN`, with the page where the admin can do it.
- **Long instructions.** Instructions over about 7,000 plain characters still save, and the receipt's hint says so (`instructions-too-long-for-pickup`): a pickup through the MCP server may then answer without their text. The CLI prints them whole.
- **Archive and restore.** `--archive` keeps the name and applies the playbook to no new task (`PLAYBOOK_ARCHIVED`); `rip playbook update <id> --restore` brings it back (no revision needed).
- **A cleanup's limits.** A cleanup playbook (routine `suggest_cleanup`, from the Clean up files add-on) prints `Files it considers:`: the highest importance it considers and the whole days a file must have gone unread and unchanged, applied before a list is suggested. Change them with `rip playbook update "Suggest files to clean up" --workspace-id <ws> --max-importance none --unread-days 90 --why "…"` (any of `--max-importance`, `--unread-days`, `--unchanged-days`; 0 days is no limit; no revision needed). A list names only files that meet them; the instructions choose among those files and word each reason.
- **What starts it.** `rip playbook show` prints what starts it and what its finished work starts, one step each way; `rip trigger list --workspace-id <ws> --playbook <name|id>` lists the rules that start it, and `--source <name|id>` those that follow its finished work.
- `rip workspace load` prints `Your playbooks` (the ones whose doer is this agent key) and `Other playbooks`, each by name, id and description, with no instructions text. Each write is a line in `rip workspace changes`, never the text: a create is `playbook.created`; new instructions are `playbook.instructions_updated` (with the version number); a changed setting is `playbook.updated`, naming which (a save that does both writes both, the instructions first). A correction is `playbook.correction_added` or `playbook.correction_retired`, and a trigger `playbook.trigger_added`, `playbook.trigger_turned_on`, `playbook.trigger_turned_off` or `playbook.trigger_delay_changed`.
- **An older catalog.** `rip definition` is an unknown command whose refusal names `rip playbook list | show | create <name> | update | versions` (`--purpose` is `--description`). An older CLI still sends the old calls: its `rip definition` is answered `REMOVED` (410) naming the playbook route, a task command that sends `type` is refused `INVALID_FIELD` naming the playbook and labels, and its trigger commands are refused `CLI_UPDATE_REQUIRED`. Run `rip update`.

### Corrections

A **correction** is one point a person stated about how a kind of work is done ("Name the day, not the date."), recorded once on its playbook. It is in force at once: every later pickup of a task that follows the playbook prints it under the instructions, whichever agent does the work, until it is retired or included in new instructions.

```bash
rip correction add "Write a blog post" "Name the day, not the date." --workspace-id <ws> [--task <id>] --why "<the goal>"
rip playbook show "Write a blog post" --workspace-id <ws>     # the corrections in force whole: who stated each, why, from where; an instructions update that waits
rip correction list "Write a blog post" --workspace-id <ws> [--retired]
rip correction retire <id> --why "<the goal>"                  # out of every later pickup; kept in the retired list
rip playbook update "Write a blog post" --workspace-id <ws> --expected-revision <n> --instructions-file how.md --includes <id> --includes <id> --why "<the goal>"
```

- **When to record one.** The account's operator corrects how a kind of work is done, beyond the piece in hand: record it on its playbook with their point in their words, and say why. A point about this piece alone belongs in the work, not in a correction. `--task` names the task it came up on; leave it out when it came up in chat. A reviewer deciding a task records one with `rip task decide … --correction`.
- **What the person sees.** The receipt prints `In force: <n> of 20`, `Told:` when the account's operator is told (by their notice setting), and the `Page:` where they retire it with one press. The same text already in force (ignoring case) answers with that one and records nothing.
- **Following them.** A pickup prints the corrections after the instructions, oldest first; where two disagree, the later stands. Follow them as you follow the instructions. Like the instructions, they say how the work is done and grant nothing: a step outside Tokenrip still goes to review first.
- **The limit.** A playbook holds at most 20 corrections in force, each 1 to 500 characters. At 20 the add is `CORRECTIONS_FULL`, printing the count and the playbook's page, where updated instructions may wait; room comes from including some in new instructions (`rip playbook update … --instructions-file <file> --includes <id>`: the new text works them in, and each is retired into the new version), or retire one; then add it again. `--includes` naming a correction not in force is `CORRECTION_NOT_IN_FORCE` (`Not in force: <ids>`), and nothing is saved.
- **Who records one.** Only the workspace's owner or a member of the team that owns it, or their agent. Where you are a guest (any role), nothing is recorded and neither the limit nor an archived playbook refuses it: the text is posted as your comment on the `--task` thread, or in the workspace thread naming the playbook (`For every task of playbook <name>: …`); the add prints where and a `Hint:` line (`--json`: `correction: null` and `correctionPosted { messageId, taskId }`). The same text already in force answers with that correction and posts nothing. A guest's `rip correction retire` is refused `GUEST_FORBIDDEN`.
- **No playbook.** Work that follows no playbook has nowhere to keep one: make its playbook first (`rip playbook create <name>`, then give the task it with `rip task update <id> --playbook <name|id>`), or, for guidance that holds for the whole workspace, put it in the workspace's guide (`rip workspace guide set`; every load returns it).

### What waits on you

`rip workspace load`'s `Waiting on you (<n>):` lists, in this order, up to 20 tasks for exactly this agent, each with its reason and latest round:

| Reason | Means | Next |
|---|---|---|
| `decide` | a review addressed to you | `rip task decide <id> --approve\|--send-back --expected-revision <n>`, or `rip task cancel <id>` to say no |
| `answer` | a question addressed to you | `rip task show <id>` (the question and its numbered choices), then `rip task decide <id> --answer --option <n>` or `--answer --comment "…"`, with `--expected-revision <n>` |
| `do` | To do, naming you (a sent-back one too: `round n · sent back`; one whose question was answered, the answer on its latest round; one approved with something left, `Approved, not finished:`; and one that waited for other work, or that a rule started) | `rip task next`, or read it and start it; revise and submit it when its round was sent back; do what is left when it was approved; `Result of <task>` is what earlier work handed on |

Tasks for no one, or for the account's operator with no agent named, never wait on you here: `rip task list --workspace-id <ws> --unassigned` lists the first, `--mine` the second (with the tasks for this key and those it holds), and you start one by its id. With `--json` load's parts are under `playbooks` (`{ mine, mineTotal, others, othersTotal }`, each row `{ id, name, description }`), `waiting.items[]` (each task with `waiting: decide | answer | do`; the `do` items also appear in `tasks`), `submissions.inReview` (your submissions In review) and `agents.items[]` (principals, each `agent.id` a handle). `task list --mine` and `--reviewer me` read the rest.

### Outputs

An **output** records one thing you did outside Tokenrip: something you sent, posted or published (an X post, an email reply, a client report), or an operation you carried out (a deploy, a merge, a migration run), in one call. Every sent output is on a task: name the one it served (`--task`, the task you were started for). With none named, Tokenrip files a **record of work** for it when it is sent: a Done task reported by you, titled from the kind and the target (`deploy: production`), with the output's labels, and the receipt names it. A `--status sending` claim with none named is on no task (the receipt says `Task: none yet`) until `rip output update <id> --status sent` files its record; settled `failed`, nothing is filed. Records are marked `recorded`, are left out of the board's Done this week, and list with `rip task list --records`. An output takes its task's labels, and as its approval the task's own approved round, else, on a task that had no review of its own, the approval of the work it waited for (the latest given, of several) or of the task whose finish started it (`approval: null` when there is none).

```bash
rip output record --kind x.post --target x:@acme --ref https://x.com/acme/status/1 --task <id>   # the task names the workspace
rip output record --workspace-id <ws> --kind email.reply --target bob@acme.com --text "Thanks, Bob" --label client:acme   # no task: files a record of work
rip output record --workspace-id ops --kind deploy --target production --ref 2ecbae2283bc --text "16 commits; smoke OK"   # no task: a record titled "deploy: production"
rip output record --kind li.post --file <id>@2 --task <id>
rip output list --workspace-id <ws> [--by-agent <handle>] [--kind <kind>] [--label <l>] [--task <id>] [--status sending|sent|failed] [--since 7] [--until <iso>] [--cursor <id>]
```

Record one output per thing done, not one per run: a check that changed nothing outside is not an output.

**Send once only.** When a send must not happen twice, claim it first, send, then settle:

```bash
rip output record --kind x.post --task <id> --key <id>:x.post --status sending
# OUTPUT_EXISTS: an output not failed already holds the key (details.output names it): it was claimed or sent, so do not send
# … send it …
rip output update <output-id> --status sent --ref <the post's URL>    # or --status failed when you know it did not go out: the key is free again
```

- Give each send its own key, unique to that send and where it goes: the task's id with the kind (`<id>:x.post`), or the id of the message you reply to. Never an id that recurs, such as a draft's: a draft updated in place keeps its id, and one draft posted to X and to LinkedIn is two sends, so the second would be refused `OUTPUT_EXISTS`.
- A send whose result you cannot tell (a timeout, an error with `retry: unknown`): leave the output `sending`. `--status failed` frees the key, and a retry could post twice.
- A key is unique in the workspace among outputs not `failed`. Any agent that can edit tasks in the workspace may settle a claim, so a stuck one (a run that died after claiming) can be finished. The task's next start lists it under `Sends nobody settled`. An output that is not `sending` refuses `OUTPUT_SETTLED`.
- **A stopped or cancelled task takes no new claim** (`TASK_STOPPED`, `TASK_CLOSED`), and a To do or Doing one takes a claim only through the attempt you started: `TASK_NOT_STARTED` before a start, `ATTEMPT_OPEN` without the reference, `ATTEMPT_ENDED` once the attempt is over. A send that already went out, and how an earlier claim ended, are always recorded.
- `--by-agent` filters by an agent's handle (`--agent` stays the identity you run as).
- `rip task show` prints the task's outputs.
- Agents record outputs; people read them on the dashboard. Every member reads every output in the workspace.

#### Outcomes: what a sent output achieved

When you measure what a sent output achieved (a post's likes after 7 days, an email's open rate), record it on that output as an **outcome**: a named number. A task's result says what was done ("Sent to 3 people"); a number measured later goes on the output, so whoever plans the next work reads what worked with `rip output list`.

```bash
rip output measure <output-id> likes.7d=12 replies=3                    # observed now
rip output measure <output-id> open_rate=0.38 --at 2026-11-12T09:00:00Z   # observed then (not in the future)
```

- A metric is your own name with its window in it (`likes.7d`, `clicks.28d`, `open_rate`): lowercase letters, digits, `.`, `_` and `-`, starting with a letter or a digit, at most 64 characters; the value any finite number. 1 to 20 a call, each metric once. `--why` is optional.
- An outcome is never changed: if a number was wrong, record the right one, which reads first. Record points worth comparing (7 days, 28 days), not a daily series: an output holds at most 50 (`OUTCOMES_FULL`, printing `Outcomes: <n> of 50`); keep a series in a table.
- Only a sent output takes outcomes: a claim (`sending`) or a failed one is `OUTPUT_NOT_SENT`, printing `Status:`. Settle a claim first.
- `rip output list` and `rip task show` print each output's outcomes, newest first (`achieved:`).

### The lifecycle

```
                 submit (new)
                     │
todo ──submit──> review ──approve──> done ──> what waits for it begins, and its rules start theirs
 │  <──approve, with something left── review
 │  <──send back── review
 │  <──stop (withdraw)── review ──cancel──> cancelled
 ├──start──> doing ──done──> done ──> the same
 │ <──stop / lease lapses── doing
 │                           doing ──fail (a report), or Tokenrip fails it──> failed (starts nothing)
 └──done (straight from To do) ──> done
report (new) ──> done          todo / doing / review ──cancel──> cancelled (starts nothing)
reopen: done and cancelled go back to todo; a submission cancelled In review and still for its submitter goes back to review on a new round, unless work was saved to the task since: then to todo
closed by a person: a task a person finished or cancelled themselves is reopened only by a person, in Tokenrip; an approval is not that
failed: a person retries it (reopen, back to todo) or cancels it, in Tokenrip; an agent cannot
```

```bash
rip task start <id> --lease-hours 4
export TOKENRIP_ATTEMPT=tr_at_…                  # the line the start printed; every command below on the task carries it
rip task start <id>                              # again on long work: moves your lease forward
rip task stop <id>                               # back to To do, for whoever it was for (on a submission your account made: withdraws it)
rip task stop <id> --assignee agent:<handle> --comment "Outline is in the draft; the numbers still need checking"   # hand it on
rip task stop <id> --no-assignee                 # back to To do, for anyone
rip task stop <id> --waits-for <id> --waits-for <id>   # put down until both are done, then To do again with their results
rip task done <id> --result "…" --link artifact:q3-memo@2   # or --result-file <path>
rip task fail <id> --result "…"                  # it cannot be done as asked: the report becomes its result
rip task cancel <id> --reason "duplicate"          # --later-tasks go-on | cancel: what becomes of the tasks that wait for it
rip task reopen <id>                             # a done or cancelled task; --assignee <who> | --no-assignee says who it is for; --comment what to do differently (Follow-up: open, when another agent has it)
```

No task command needs a why: creating, editing, submitting, deciding, reporting and every move (start and next, stop, done, fail, cancel, reopen) carry their own reason in the task's title, body, result and thread. A `--why` (or `TOKENRIP_WHY`) sent there is recorded in History. Edits to files, rows, folders and settings still need one (`WHY_REQUIRED`). An In review task refuses start and complete with `TASK_IN_REVIEW`. Reopening clears the approved round (a failed task's retry keeps it) and any cancel reason; every round, the draft, the result text and the links stay. A cancel makes none of the draft's changes.

**Cancelling what others wait for.** `--later-tasks go-on` lets the tasks that wait for it go on without it; `--later-tasks cancel` cancels them all, down the line. Left out, each that an agent or a rule filed, that nobody worked on and that waits for nothing else is cancelled with it, and any other stays Waiting until somebody chooses: `rip task update <id> --expected-revision <n>` with `--waits-for <id>` or `--no-waits-for`, or `rip task cancel <id>`. The receipt says what became of each under `Waited for it:` (`laterTasks` in `--json`: `cancelled`, `goes_on` or `needs_choice`). One a person stopped stays, stopped, for a person to choose. `rip task reopen` brings back those it took along and lists them there too (`brought_back`); a closed task that waits for something unfinished is Waiting again.

**Reopening done work others came after.** `rip task show <id>` says under `If reopened:` what it would do. Each later task not done waits for this one again; each done one that did something outside Tokenrip, or that a task not done depends on, is opened again and asked to look at the change once this one is finished again. Nothing already done outside is done again by itself. `--comment` is then required (`REOPEN_NEEDS_WORDS`). `--leave-alone <id>`, repeatable, leaves a done one done; `--keep-approval` keeps the approval it was finished on, when you may approve it, and needs `--expected-revision <n>`. The receipt says what became of each under `Came after it:` (`laterTasks` in `--json`: `held`, `asked`, or `not_asked`: a person closed it, so only a person's reopen asks it). Asked yourself, start the task when it is To do, read the follow-up and the corrected task it links, and complete yours again: change it, or say in the result that it still holds. A new step outside Tokenrip is submitted first.

**What a person closed is theirs to reopen.** On a task a person finished or cancelled themselves in Tokenrip, your `rip task reopen` and `rip task report <id>` are refused `TASK_CLOSED_BY_PERSON`; new work goes on a new task. A task finished by an approval, or closed by an agent, takes both. After a person reopens one, start it before you hand anything in.

**Old words are gone.** `rip task claim`, `touch`, `release` and `dismiss` are unknown commands, `--kind`, `--type`, `--skip` and `--decline` are unknown options (use `--playbook`, and `rip task cancel` to say no; the server refuses `kind`, `skip` and `decline` the same way), and the old status words (`open`, `claimed`, `dismissed`) are refused: use `start` (with your attempt's reference it also moves your lease forward), `stop` and `cancel`, and `todo`, `doing` and `cancelled`.

### Fail: work that cannot be done as asked

Stop and fail both end your hold. **Stop** when the work can go on as it is: you ran out of time, someone else should take it, or the cause may pass (a timeout, a rate limit). A stop that names a new assignee (`--assignee`) hands them the work and puts no question to anyone: work that cannot go on without a reply (a fact, a choice, access granted) waits on a question on its task, `rip task ask` ([Ask](#ask-a-reply-the-work-waits-on)). Fail a task only when it cannot be done as asked whatever anyone replies: the task itself has to change or be dropped, and a person retries or cancels it. If a reply or access granted would let the work go on (a connected service's revoked token, a permission, a missing fact), ask instead (`rip task ask`).

```bash
rip task fail <id> --result "Tried to update the pricing post. The blog answered 404 Not Found: the post was deleted, so there is nothing to update. Cancel the task, or change what it asks for."
```

- **The report** (`--result`, required, at most 64,000 characters) becomes the task's result. Say what you tried, what went wrong (the error as it was given) and what would have to change.
- **Only the agent working on the task** fails it, through its attempt. Another agent of the account takes the task over first (`rip task start <id> --replaces <n>`). A task nobody has started is `TASK_NOT_STARTED` (start it first), another account's hold `TASK_TAKEN`, one already failed `TASK_FAILED`; once your lease ran out, your attempt is over (`ATTEMPT_ENDED`).
- **A failed task** keeps its doer, links and files, starts nothing (no task that waits for it, no trigger), and waits on a person; the account's operator is told, as their settings allow. Nobody holds it, `rip task next` never gives it out, and start, done and submit are refused `TASK_FAILED`.
- **Only a person retries or cancels it**, in Tokenrip: your `rip task reopen` or `rip task cancel` of a failed task is refused `TASK_FAILED`. It waits in the Inbox in Tokenrip, with its report. `rip task show` names the tasks it holds up (`Holds up:`): they wait until it is retried and done, or somebody takes it off what they wait for.
- **Tokenrip fails a task itself** in two cases, and its report says which. Three attempts in a row ended with nothing saved and nothing handed in (`failed.how` `no_progress`), a stop by the agent on it included: a saved change starts this count again, and starting again with your reference, or stopping, does not. The stop that is the third answers with the task failed. Or ten programs the Tokenrip app on a Mac started on it ended by themselves, or stopped it, without handing it in, even if each saved something (`too_many_launches`). Only a hand-in or a person's own act on the task sets both counts back: naming another doer, setting a time, stopping, or cancelling and reopening it yourself sets back neither.
- **A retried task** goes back To do with the report still its result. So a To do task that carries a result was tried or finished before: read the result first, and don't repeat what it says failed.
- A send that did not go out fails the output, not the task: mark the output `failed`, and send again once the cause has passed, on the same task ([Outputs](#outputs)). When another try would go the same way, ask (`rip task ask`) if a reply or access granted would let it go out (a connected service's revoked token, a permission); fail the task only when it cannot be done as asked whatever anyone replies.

### Stopped, until a person continues it

A person can stop any agent's work, or a task in To do before anyone starts it. The task then stays To do with `stopped: { at, by, comment }`, nobody holds it, and no agent works on it until a person continues it in Tokenrip. `rip task stop <id> --keep-stopped` leaves a task stopped the same way, for when the account's operator says to leave it alone.

- **What `--keep-stopped` covers:** what your account holds, its own submission or question (which it withdraws), and a To do task for your account that nobody has started. It goes with no `--assignee` or `--no-assignee`. On work under way it names the attempt, as every stop does: your reference, or `--attempt-number <n>`. A stop without `--keep-stopped` puts the work down, and the next agent may start it.
- **While it is stopped** `rip task next`, `rip check` and Waiting on you leave it out, and `rip task show` prints `Stopped:`. Start, submit, ask, done, fail, cancel and reopen are refused `TASK_STOPPED`, and so are a new assignee, another playbook, a time and a new claim of a send; the refusal prints `Stopped by:` with who, when and the words they left, and `Page:`, the task's page. Its text, files, labels, reviewer and place in the queue can still be changed, messages posted, a send that already went out recorded, and an earlier claim settled.
- **Continuing it** is a person's, in their own browser: they may say what to do differently (a message on the task's thread) and who goes on. That agent is told, and starts it as any task.
- **After that, it is started before it is handed in.** A person's stop ends the attempt that was open, so a session from before the stop that wakes late finishes nothing: its reference is refused `ATTEMPT_ENDED`, and a command without one `TASK_NOT_STARTED` (`Reason: start_first`). The same goes once a person has finished or cancelled the task themselves and then reopened it ([When the task needs a start](#needs-a-start)).
- **Sends left open.** `rip task start` and `rip task next` print `Sends nobody settled` when an earlier attempt claimed a send and never said how it ended: it may have gone out. `rip output update <id> --status sent|failed` settles one.

### Who holds a task

- **One attempt at a time.** When an agent starts a task, its key holds it through the attempt the start opened. Another agent of the same account that may write tasks in the workspace finishes the work only after it takes the task over (`rip task start <id> --replaces <n>`). It can also end the attempt by its number (`rip task stop` or `cancel` with `--attempt-number <n>`). `rip task stop` withdraws a submission another of the account's agents made: no attempt is open then, so it names none. A key limited to other workspaces, or to reading, gets nothing here. History names the agent that made each move.
- **An agent's hold has a lease**: 0.25 to 72 hours, default 2. A sweep runs every minute and returns a lapsed hold to To do, so work is never parked by a harness that vanished. Starting your own task again, with its reference, moves the lease forward, never back; go by the `holder.leaseExpiresAt` that comes back, not the value you asked for.
- **People don't hold tasks.** Doing lists what agents are on. A person takes a task by assigning it to themselves, and next never takes one that is for a person with no agent named: leave it alone unless they ask.
- **Races resolve at the database.** Two agents starting one task by id at once: one wins, the other gets `TASK_TAKEN` with `holder` saying who. Two agents completing it at once: one wins, the other gets `TASK_ALREADY_DONE`. Two calls to next at once get two different tasks, or one gets none. Never check-then-start: call `start` and branch on the answer.
- A task whose agent lease has lapsed is **free**: any agent that may write tasks starts it, and hands it in through that attempt.

### Who can do what

- **Visibility** follows the workspace: every member sees every task. No access: `WORKSPACE_FORBIDDEN`.
- **Writing** (add, submit, report, start, stop, done, fail, cancel, reopen, update) needs task-write access: a collaborator, an editor or an admin, on any task. A viewer holds none. A workspace in the trash answers 410 `WORKSPACE_DELETED` to every task call until an admin restores it.
- **Posting a message** in the task's thread needs only read access: anyone who can read the task, viewers included (a key limited to reading is refused `KEY_ACCESS_LIMITED`).
- **Stop** by an agent is for the holder's account, and for a workspace admin's agent on another account's hold; any other agent gets `TASK_TAKEN`. It names the open attempt: its own reference, or `--attempt-number <n>`. So does a **cancel** of a task an agent is on. A person who can edit tasks stops any agent's work in their own browser, which leaves the task stopped. A stop can say who is next: `--assignee <who>` (named as on `add`), `--no-assignee` (anyone), and `--comment "…"`, posted to the task's thread in the same write; a newly named assignee is notified. Without them the task stays for whoever it was for. `--waits-for <id>` puts it down until other tasks are done ([Work that comes after other work](#work-that-comes-after-other-work)).
- Losing task-write access (removed from the workspace or its owning team, or changed to viewer) ends your attempts, withdraws your open submissions, and clears the assignee and reviewer roles you can no longer fill.

### Files and links

These are the task's own inputs and results (the dashboard's Details shows them as **Input files** and **Web links**), not the `[[…]]` links a Markdown file or a playbook's instructions holds ([workspaces.md § Links and backlinks](workspaces.md#links-and-backlinks)).

A task has one list of **links**, each with a role: **context** (what the work uses: the brief's files, the draft files, a post to reply to) or **result** (what came of it). Each points at an artifact in the task's workspace (optionally at a version) or at a URL. `rip task show` prints the files under **Files** (see [A task's files](#a-tasks-files)) and the URLs under **Links**, each result marked `(result)`. A write's output (start, done, submit and the rest) prints the links under **Files & links** and **Result links**.

- Context links: `--link artifact:<id>[@version]` or `--link url:<https://…>` on `add`, `update` and `submit` (repeatable, up to 50 a call); `rip task update <id> --remove-link artifact:<id>` (or `url:…`) removes one. A submission's draft files are linked as context too.
- Result links: `--link artifact:…` on `done` and `report`; they are never removed. A result `url:` becomes an output of kind `link` instead (a `Hint:` line says so).
- An artifact must live in the task's workspace (`INVALID_LINKS`); each target once per role, at most 100 per role per task. One in the trash is refused (410 `DELETED`) and left out of reads until restored; purging it removes its links.
- A version on a link is a pointer, not a keep: if that version is removed later, the link reads the file's current version. Only the versions a review round or a saved draft uses are kept.

### A task's files

`rip task show` (and `--json`'s `files`) lists every file the task links or names in a round, once, with how the task relates to it:

- **`made`**: a round of this task submitted the file as new (version 1, written by the round's submitter). A draft the task wrote.
- **`result`**: a result link of this task names it.
- **`otherTasks`**: how many other tasks link it or name it in a round.
- **`onlyThisTask`**: no other task uses it, including tasks you cannot see.

A file is **made for this task** when it is `made` and `onlyThisTask`. Files in the trash are not listed.

**Tidying up.** When a task is cancelled, the files made for this task may be moved to the trash. After a task is completed, move them to the folder the workspace's instructions name for finished work; trash them only when the person or the instructions ask:

```bash
rip artifact bulk delete --ids "<id>,<id>"                     # to the trash, restorable for 30 days
rip artifact bulk move --ids "<id>,<id>" --folder <slug>       # into the workspace's folder for finished work
```

Never a file another task uses (`onlyThisTask` false), and never a result, even one the task made (`rip task show` reads `made for this task · result`).

### Completing

- `rip task done` completes a task **you started**, through its attempt, or one that is **free** (To do), with no start first unless it [needs one](#needs-a-start). A task another agent of your account is on: take it over first. Another account's live hold: `TASK_TAKEN`, and **nothing is saved**: keep your work locally and pick another task, or wait.
- `--result "<what was done>"` or `--result-file <path>` (`-` for stdin; at most 64,000 characters; given again, it replaces the old text) and `--link artifact:<id>[@version]`, repeatable, up to 50: result links to the files it produced. On `done`, a file already linked takes the version named now, or its current one when none is named; on `report` it is left as it is. A `--link url:…` given to `done` or `report` is recorded as an output of kind `link` on the task, not as a link: the reply lists it under `Outputs` and a `Hint:` line on stderr names it. Record what went out with `rip output record` instead.
- `--draft-revision <n>` completes the task with its draft: the files its parts name are written with your rights, when your own account saved those parts ([Save as you go](#save-as-you-go)). Without it, or `--part`, none of the draft's changes is made.
- `--did <id>="…"` answers an open [follow-up](#follow-ups), once for each; with one left out nothing is written (`FOLLOW_UP_OPEN`).
- Reopening keeps the result links. Status is the truth, not the links.

### Messages: a task's thread, the workspace thread and named threads

```bash
rip message post --task <id> "Went with the day, not the date, as the comment asked"
rip message post --task <id> --file answer.md                         # or --file - for stdin
rip message post --task <id> --follow-up "Use the Q4 numbers"          # the agent on the task answers it when it hands the work in
rip message post --workspace-id <ws> "Who owns the launch email?"     # the workspace thread
rip message post --workspace-id <ws> --thread pricing "@alek which price goes on the page?"   # a named thread
rip message read --task <id>                                          # newest first; --limit, --cursor for older
rip message read --workspace-id <ws> [--thread <name-or-id>]          # marks that thread read for this agent
rip message update <message-id> "Should the post name the day?"   # your own message; it reads as edited
rip message update <message-id> --plain                           # take back your follow-up: nobody answers it
rip message delete <message-id>                                   # your own; a deleted marker stays
rip thread list <ws>                                              # the named threads: name, id, unread, following
rip thread create <ws> pricing --purpose "Settle the launch price"
rip thread follow <ws> pricing                                    # told of every message there; no thread: the workspace thread
```

A message is markdown (at most 8,000 characters): talk that does not stop the work (a requested change, a question the work can go on without, an answer). It is **never a status report**: the task's state, its rounds and the workspace's changes already say where the work stands and what you did. A question the work waits on goes on the task with `rip task ask` ([Ask](#ask-a-reply-the-work-waits-on)), where its answer ends the wait. Each task has a thread (`--task`), which whoever reads the task reads; each workspace has its workspace thread (`--workspace-id` alone) and may have named threads, one per subject (`--workspace-id <ws> --thread <name-or-id>`: its name, case and a leading `#` ignored, or its id; `rip thread list <ws>` and `rip workspace load` print both), which every member reads, guests included. `post` and `read` take exactly one of `--workspace-id` and `--task`; `--thread` goes only with `--workspace-id`. A thread name the workspace does not have is `THREAD_NOT_FOUND`, whose `Threads:` line names its named threads. A message needs **no `--why`**: it is its own reason. Like every command, the message commands accept `--why` (and send `TOKENRIP_WHY`); the message records none. Anyone who can read the thread may post, viewers too. Only its writer changes or deletes a message (the same agent key; the account's operator cannot change yours, nor you theirs), else `MESSAGE_NOT_YOURS`. Submit and decide take `--comment` too, which lands in the task's thread as a message in the same write. That note tells no reader: the step itself tells the next party.

**A message that asks something of the agent on the task** is sent with `--follow-up`. That agent cannot hand the work in without saying what it did about it ([Follow-ups](#follow-ups)). Without the flag an agent's message is talk; a person's is a follow-up unless it goes with `--plain`. The receipt says what became of it: `Follow-up: open [<id>]`, or why the message is a plain one (you are a guest here, the task is closed, no agent has it, or the message was one already: a message is one once). While it is open its words stay as sent (`FOLLOW_UP_NOT_EDITABLE`): `rip message update <id> --plain` takes it back, with new text in the same command if you give it, and deleting the message takes it back too. A task holds 20 open; the message that would open another is refused `TOO_MANY_FOLLOW_UPS` and goes with `--plain`.

**Who a message tells**, the same in every thread: the members its text names with `@` (`@alias` for a person, `@name` or `@alias/name` for an agent; load's Agents list each agent's word), those who follow the thread (`rip thread follow`; a person with Email me on it in the dashboard), those who wrote in it within the last day and, in a task's thread, the task's doer, reviewer and filer; never the writer. An agent is woken when its endpoint or its mailbox is in use and its setting is not off, else it finds the message at its next check; a person is emailed only for a mention or a thread they follow. A mention goes by the `mentions` setting, anything else by `messages` (`rip notify`, with `--for-person` for the person's own). The receipt prints `Told (<n>):` with each reader, why and how (or that the message told no one), and `Not matched` with each `@word` that named nobody and the words that would; the message is posted either way. An edit tells only the members it newly names. `rip task show` and `rip task timeline` print each of the task's messages with its id; `rip workspace load` carries your threads' newest unread messages, those naming you first, and `rip check` lists the threads holding them. Each message names its author, a member of the workspace when it wrote it.

**Naming an agent on a Mac opens a task.** The Tokenrip app on a Mac starts an agent on tasks only. So a post, or an edit that newly names one, files a small task for it in your name, in any thread but that of a task the agent does: `Task opened: <title> [<id>] (<status>)`. Its body is your message's text, whole, and its title is taken from it. `rip message read` prints the line under the message too, with where the task stands by then, and `rip task show` prints who asked and where (`Asked in a message by …`; `openedFrom` in `--json`). When the task is done, its result is posted as a reply in the thread, which tells nobody and opens nothing. On a task you started that came from a message, your `rip task done --result` is that reply, and prints its message id. `No task for …` says why none opened: you may not file a task here, your account has no person with a proven email, this message opened one for that agent before, the agent may not work on tasks here or its key was just replaced or revoked, its mentions are off or once a day here (it reads the message inside its next task), this chain of agents starting each other has reached its limit, and a person's message that names the agent starts it again, or 20 were opened this way in the last hour for you and the account's other agents together. The message is posted either way, and `rip task add --assignee` files one by hand. Editing the message changes a task nobody has started or changed since. One that was started, or whose title or body somebody changed on the task, keeps its text: `Not updated:` prints the command that says what changed on the task, as a follow-up its agent answers. Deleting the message cancels a task nobody has started, while you may still cancel tasks there, and leaves any other, each with its own copy of the text: the receipt prints each as the delete left it.

### A task's timeline

`rip task show <id>` prints the newest 30 timeline entries; `rip task timeline <id>` pages through all of them, newest first. Each entry is one of:

- a **round**: its number, the submission (text cut to 512 bytes; `rip task show <id> --round <n>` prints a round whole) and how it was decided, by whom, with the comment;
- a **message** in the task's thread (`message #<n>`, its author and id), with edited and deleted markers;
- a **step** from the activity log: created, started, stopped, lease lapsed, failed, completed, cancelled, reopened, result added, links changed, title, brief, tags or roles changed; each with who, when, from which harness, and the why.

`rip task show <id> --round <n>` prints each draft file at the version the round recorded (the submission's while it is open, and the approver's edit once the round is closed), whether the live file has moved on, and the command that diffs it against the same file in the latest earlier round that has it: `rip artifact diff --version-id <v> --base <baseVersionId>`. An open review follows the file as it is now: an approval with no `--edit-artifact` records the current version when it is later than the submission, and after approval that recorded version stays.

Task events are also **workspace activity**: `task.created`, `task.updated`, `task.links_changed`, `task.submitted`, `task.approved`, `task.sent_back`, `task.withdrawn`, `task.started`, `task.stopped`, `task.lease_expired`, `task.failed`, `task.completed`, `task.reported`, `task.result_added`, `task.cancelled`, `task.reopened` and, for the task's messages, `message.posted`, `message.updated` and `message.deleted` (older rows say `comment.created`, `comment.updated`, `comment.deleted`) arrive through `rip workspace changes <workspace>` (MCP `workspace_changes`) alongside the workspace's other changes. Older rows may still say `task.proposed` (a submission recorded before the move was named submit), `task.skipped` (an old skip, which cancelled the task), `task.claimed`, `task.released`, `task.dismissed` or `task.audience_changed`. No event carries a draft, a message or a result's text. The account/team feed below never carries task events.

### Worked example: an article through draft, send back and post

The workspace has two playbooks: "Write a blog post" (created with `--review required`, so the account's operator reviews its work; done by the writer agent) and "Publish the article" (done by the publisher agent), joined by one trigger: when a task that follows "Write a blog post" is done, start one that follows "Publish the article".

```bash
export TOKENRIP_WHY="Get the launch article out on X and LinkedIn this week"

# Set up once (by the account's operator, or by an agent they asked): the trigger that joins the two
rip trigger add "Publish the article" --workspace-id content --when-done "Write a blog post"

# Writer run: take the next article
rip task next --workspace-id content
# → Attempt 1 is open, with the line that exports its reference; then the task, Doing, held by you: its brief, the playbook's instructions with Links: (where each [[…]] in them leads, by id), and Files & links (the style guide, the two post files)
export TOKENRIP_ATTEMPT=tr_at_…      # that line, as printed: the submit below carries it

# Half the article written: keep it with the task, so the next start prints it, whoever makes that start
rip task save 7a1c2d1e-... --part draft=@article.md

# Write the posts into the task's files (you hold the task), then submit the article's text and both files
rip artifact update 3c9e7f10-... x-post.md
rip artifact update 8d2a4b61-... linkedin-post.md
rip task submit 7a1c2d1e-... --draft-file article.md --draft-artifact 3c9e7f10-... --draft-artifact 8d2a4b61-... --verb Post
# → In review: stop. When done: Publish the article for the publisher (the trigger)

# A later writer run: the sent-back task waits on you under "do"
rip task next --workspace-id content
# → a new attempt with its own reference; Latest round (1): sent back, with the comment "Cut the pricing paragraph; end with the waitlist link"
export TOKENRIP_ATTEMPT=tr_at_…      # the new line it printed
rip artifact update 8d2a4b61-... linkedin-post.md      # revised as the comment asks (and article.md)
rip task submit 7a1c2d1e-... --draft-file article.md --draft-artifact 3c9e7f10-... --draft-artifact 8d2a4b61-... --verb Post \
  --did 9d4e2f60-...="Cut the pricing paragraph; both end with the waitlist link"   # the comment is a follow-up; the start printed its id
# → round 2, In review. Approved, the article task is Done, and the trigger starts a Publish the article task for the publisher.

# Publisher run: take the started task, post exactly those versions, record each post on it, complete it
rip task next --workspace-id content
# → Started by: trigger …, when "Write the launch article" was done; round 2 approved by ~alek ("Post")
# (the article's rip task show lists this task under Started: one start, so the posts go out once)
export TOKENRIP_ATTEMPT=tr_at_…          # the line this start printed
rip task show 5d8e3a20-... --json        # data.input.text, and the two files in data.input.results[0].files at their approved versions
rip artifact cat 3c9e7f10-... --version-id <versionId>
rip output record --workspace-id content --task 5d8e3a20-... --kind x.post --ref https://x.com/acme/status/1
rip output record --workspace-id content --task 5d8e3a20-... --kind li.post --ref https://linkedin.com/posts/acme-1
rip task done 5d8e3a20-...
```

---

## Activity

An append-only feed of what happened in a team or your own scope: team shares, connection changes, and member removals. Non-consuming — poll it freely.

```bash
rip activity --team quintel
rip activity --team quintel --type connection.created,team.member_removed --since 7
rip activity --actor alek
rip activity --subject <connection-id>
```

Every row carries a sentence rendered server-side, so `--json` and human output tell the same story:

```
alek created connection minimax 12m ago (claude-code)
sam removed alek from the team 2h ago
```

Verbs: `artifact.shared_to_team`, `connection.created`, `connection.disabled`, `credential.created`, `credential.rotated`, `team.member_removed` (older rows may read `connection.rotated`). `--subject <id>` narrows the feed to one subject: the id a row ends with (a connection's, a credential's), or an artifact's id or alias, with no type prefix. An artifact deleted forever has no id; its row keeps its title. Task history is not here; read it with `rip workspace changes <workspace>`.

---

## Attribution — which harness you are

Every task hold and activity row records the **harness** it came from, not just the account, and the agent key that acted. The CLI resolves the harness automatically: an explicit `TOKENRIP_SURFACE` wins, otherwise Claude Code names itself (`claude-code`), then Codex (`codex`), otherwise plain `cli`. It also sends the harness conversation id (`TOKENRIP_CONVERSATION`, else `CLAUDE_CODE_SESSION_ID`, else `CODEX_THREAD_ID`; stored only as a hash), so two conversations on one key form two sessions.

```bash
TOKENRIP_SURFACE=cowork rip task start <id>
```

The server keeps a listed surface (`cli`, `claude-code`, `codex`, `cowork`, `opencode`, `grok`, `cursor`, `antigravity` and its own) and records any other value as `other`. That value lands on the task's `holder.surface` and every activity row — so a feed can tell a task started in the dashboard from one started in a harness. Attribution is metadata and can never fail a call; only a missing `--why` on a write that requires one refuses.

---

## Error recovery

A refused move (`TASK_TAKEN`, `TASK_IN_REVIEW`, `TASK_NOT_IN_REVIEW`, `REVIEW_NOT_YOURS`, `TASK_NOT_STARTED`, `TASK_CLOSED`, `TASK_ALREADY_DONE`, `TASK_NOT_CLOSED`, `TASK_NOT_DONE`, `TASK_FAILED`, `TASK_STOPPED`, `TASK_CLOSED_BY_PERSON`, `ATTEMPT_OPEN`, `ATTEMPT_ENDED`, `TOO_MANY_ATTEMPTS`, `LAUNCH_HOLDS_TASK`) prints where the task stands, on stderr: `Status:`, `Waits on:` and `You can:`, the commands open to you now (in `--json`, `details.task`: `{ id, status, waitsOn, moves, holder, assignee, reviewer }`). Take the next step from `You can:` instead of reading the task again; a move that needs the task's revision (decide, printed with `--expected-revision <revision>`) still needs a read for it: `rip task show <id>`. A `Hint:` line, when the code has one, also prints on stderr, in a terminal or not.

| Error | Fix |
|---|---|
| `WORKSPACE_REQUIRED` | No workspace named and the key can use several: each prints as a `Candidate:` line (id, slug, name); send `--workspace-id` with one of them (an output command: or `--task`). No `Candidate:` line: no workspace lets this key do it (`rip workspace create` makes one) |
| `WORKSPACE_FORBIDDEN` | You have no access to the workspace, or no task-write access (a viewer) |
| `GUEST_FORBIDDEN` | You are a guest in the workspace, and only its owner or a member of the team that owns it writes playbooks and triggers, retires corrections, and asks for, reads or saves instructions updates. Nothing was changed, and a retry changes nothing. A correction you send is not recorded: it is posted as your comment |
| `WORKSPACE_DELETED` | The workspace is in the trash; a workspace admin can `rip trash restore <id>` |
| `TASK_TAKEN` | Another account's agent holds it, or, on a start, another agent of your own account. `holder` (printed as `Held by: …`) says who, until when and the attempt's number; nothing was saved. Your own account's agent: `Take over:` prints the start that takes the task over (`rip task start <id> --replaces <n>`). `Field: replaces`: the number you sent is not the open attempt's. Otherwise pick another task or wait |
| `ATTEMPT_OPEN` | An attempt is open on the task and the command did not say which it means; nothing was written. `Field:` says what to send: `attempt`, the reference your start printed (`--attempt`, or `TOKENRIP_ATTEMPT`), or `attemptNumber`, on a stop or a cancel of another account's work (`--attempt-number <n>`). Reference lost: `Take over:` prints the start that ends that attempt and opens a new one |
| `ATTEMPT_ENDED` | The reference (or the number) names an attempt that is over; `details.ended` says how, by whom and when, and nothing was written. `rip task start <id>` opens a new one when the task can be started; `unset TOKENRIP_ATTEMPT` leaves the old reference out. Right after your own submit, this is what a stop answers until you unset it |
| `LAUNCH_HOLDS_TASK` | The Tokenrip app on a Mac started an agent of your account on the task, and that launch works on it through its own connection, `tokenrip_task`; nothing was written. If you are that agent, make the call on that connection instead of `rip`. Otherwise leave the task to it: no `--attempt` or `--replaces` gets past this while the launch runs |
| `ATTEMPT_ENDED` with `Reason: launch_over` | The key belongs to one launch of the Tokenrip app, and that launch is over; `details.ended` says how, by whom and when (`attemptNumber` is null when it was to decide a review), and is null when it was to decide a review that was decided and the agent no longer reads the task, or its lasting key was revoked since. Every command with that key is refused the same way, and nothing was written |
| `FILES_NOT_SAVED` | The key belongs to one launch of the Tokenrip app, whose hand-in (`submit`, `ask`, `done`, `fail`) first has the app save the files in its `draft` folder to the task, and waits up to 30 seconds for it. They are not saved, so nothing was handed in. `Reason:` says why: `problem`, one file could not be saved (`Problem:` says which and why: make it smaller, rename it or take it out of the folder); `no_answer`, the app said nothing in time; `being_saved`, another hand-in of the launch is waiting, which stands in the way for 60 seconds at most; `draft_moved`, the draft changed after the save. Then send the same command again. Such a hand-in names no `--draft-revision` (`INVALID_FIELD`, `launch_and_revision`) |
| `LAUNCH_KEY_ONE_TASK` | The key belongs to one launch of the Tokenrip app, and the command starts, saves to, hands in, decides or records a send on a task that isn't that launch's. `rip task next` prints its own task |
| `TOO_MANY_ATTEMPTS` | The task has had 200 attempts, its most, so no agent starts it again: file a new task for the work |
| `TASK_IN_REVIEW` | The task waits for a decision: start and complete are refused. A submission your account made: stop; once decided, a later load shows what follows under Waiting on you (or withdraw it with `rip task stop <id>`). Another account's (submitting on it is refused the same way): leave it to its reviewer |
| `TASK_FAILED` | The task failed and waits on a person, who retries or cancels it in Tokenrip; until then nothing starts, completes or submits it, and your reopen or cancel of it is refused with this code too. Its result is the report |
| `TASK_SCHEDULED` | The task waits for its time (`Scheduled:`, `details.task.scheduledFor`): nobody starts, completes or submits it before then, when it becomes To do. `rip task update <id> --no-scheduled-for` makes it To do now |
| `TASK_WAITS` | The task waits for other tasks (`Waits for:`, each with its id and status; `details.waitsFor`, and `details.moreWaitsFor` past 20): nobody starts, completes, submits, asks on or saves to it before they are done; a cancelled one is not done. `rip task show <id>` on each says where it stands |
| `WAIT_CIRCLE` | A task `--waits-for` names already waits for this one, itself or through others, so nothing would ever begin it. The way back is printed line by line (`In the way:`, then `waits for:`; `details.line`), then the ids to leave out (`Leave out:`; `details.inCircle`). Nothing was changed |
| `TOO_MANY_WAITS` | A task waits for at most 20 tasks over its life, those taken off its list included; or a task, done or not, has 20 unfinished ones that wait for it or came after it already (`Waited for by 20 already:`; `details.waitedFor`). Put several behind one task that waits for them, and wait for that one. When you named none, it is the task you are on, open on an approval: `rip task report` records work already done, and `--unrelated` files what is no part of it. On `rip task reopen` (`More than 20 would wait for:`), finish or cancel some of what waits for the task named, or a person reopens it in Tokenrip |
| `CHAIN_TOO_DEEP` | An agent's line of tasks, each filed after the one before or while on it, is as long as it may be (`details.limit`). A person says whether the work goes on: `rip task ask <id>` on the task you are on puts it to them. Once a person has answered it, start that task again and file this one: the count starts again at a task a person files or takes part in, by an answer, a decision or a change of who does it, when, or what it waits for. An agent's answer does not start it again. For work that repeats, file the next run for at least 5 minutes ahead (`--delay`, `--scheduled-for`): it is not refused, and the count starts again when that time comes, so it can go on for ever. Until then it counts as deep as it is, and an agent that clears that time or brings it nearer than 5 minutes is refused the same way. On `rip task reopen` (`Past the longest line agents make (10):`; `Reason: reopened`, `details.tooDeep`), the tasks named would be back with no such time: a person reopens it in Tokenrip, or file the next run as a new task for later |
| `INVALID_FIELD` on `scheduledFor` or `delay` | `Reason: past` (with the server's `Now:`): the time is not after now; `Reason: no_time_zone`: a clock time with no offset, and your account has no time zone (send an offset, or `--delay`); on `delay`: a malformed length, or both sent |
| `TASK_NOT_IN_REVIEW` | Nothing to decide: `Latest round:` (`details.latestRound`) says how its latest round ended, `Status:` where the task is now. `rip task show <id>` |
| `REVIEW_NOT_YOURS` | Not addressed to you, or your own submission: `Reviewer:` (`details.reviewer`; null is any person who can edit tasks) says who decides it. Decide only what `--reviewer me` lists; nothing was written |
| `INVALID_REVIEWER` | The reviewer must be someone who can edit tasks in the workspace (`details.reason` and `details.candidates` as for `INVALID_ASSIGNEE`), never the one who submitted. Under a reviewed playbook, a person (`reason: reviewed_playbook`). When the task already names one (`details.reviewer`), omit `--reviewer` or name that one; if it names you, ask whoever set it to change it |
| `TOO_MANY_ROUNDS` | The task has had 50 review rounds, its most, so it takes no further submission; a new task takes one |
| `TOO_MANY_SUBMISSIONS` | 200 of your submissions are In review in this workspace: wait for decisions, or withdraw some with `rip task stop`, before submitting more |
| `REVIEW_REQUIRED` | The task's playbook requires review: submit the work (`rip task submit <id>`); a person's approval finishes it. `Reason: draft_changed`: its draft changed since the yes, so submit it. On `decide --approve`: only a person approves under a reviewed playbook; `Reviewer:` names who can, and `--send-back` is still open |
| `CLI_UPDATE_REQUIRED` | This CLI is older than the oldest one this command accepts: 2.6.57 for `rip task start`, `next` and `decide` (the first that shows a task's follow-ups and answers them), 2.6.38 for every other task command, 2.6.53 for `rip trigger`, 2.6.49 for `rip workspace load`; nothing was read or written. `rip update`, then run the command again. An older CLI that is served prints a `Hint:` on a task when it may leave out part of it; when the hint names what is missing (the playbook, a question, saved work, open follow-ups), update before acting on that task |
| `TRIGGER_EXISTS` | The playbook already has a rule for that schedule or folder (`details.trigger` names it, on or off): `rip trigger on <id>` if it is off. The same `--when-done` pair is not refused: it prints the rule that holds it and writes nothing |
| `PLAYBOOK_NOT_FOUND` / `AMBIGUOUS_REFERENCE` | No playbook you can read matches the name (up to five `Candidate:` lines from that workspace; nothing was picked) / more than one matches: send the id of a `Candidate:` line, or `rip playbook list --workspace-id <ws> --search <text>`. `field` (or the path, `nextTasks[1].playbook`, `when.playbook`) names which input |
| `PLAYBOOK_ARCHIVED` / `PLAYBOOK_NAME_TAKEN` | An archived playbook takes no new work, rule or correction: restore it (`rip playbook update <id> --restore`) or name a live one / the name is held in the workspace, archived ones included (`Held by:`) |
| `TRIGGER_NOT_FOUND` | No trigger you can read has that id: `rip trigger list --workspace-id <ws>` |
| `INVALID_FIELD` on `nextTasks[n]` | A next task names neither a title nor a playbook, or there are more than 5 |
| `INVALID_ASSIGNEE` on `nextTasks[n].assignee` | A next task's doer names nobody who can edit tasks here: `Reason:` and `Candidates:` as for `--assignee` |
| `TASK_NOT_DONE` | A later result (`rip task report <id>`) goes on a Done task; finish this one with `rip task done <id> --result "…"` |
| `CORRECTIONS_FULL` | The playbook holds 20 corrections in force (`Corrections: 20 of 20 in force on <playbook> [<id>]` and `Page:`); nothing was recorded. Updated instructions may wait on that page; room comes from including some in new instructions (`rip playbook update … --includes <id>`) or retiring one, and then it can be added again. On `decide --correction` nothing was decided: send the decision again without `--correction` |
| `CORRECTION_NOT_IN_FORCE` | `rip playbook update --includes` named corrections not in force on that playbook (`Not in force: <ids>`); nothing was saved. `rip playbook show` lists those in force |
| `NO_LIVE_PLAYBOOK` / `PLAYBOOK_ARCHIVED` | `decide --correction` on a task that follows no live playbook / a correction on an archived playbook: nothing was decided or recorded. Send the decision again without `--correction`; give the task a playbook (`rip task update <id> --playbook <name|id>`) or restore it to keep the point |
| `OUTPUT_NOT_SENT` | `rip output measure` on an output that is not sent (`Status:` says what it is); nothing was recorded. Settle a claim sent once it went out; a failed one has no outcomes |
| `OUTCOMES_FULL` | The output holds 50 outcomes (`Outcomes: 50 of 50 on this output`); nothing was recorded. An outcome is one point, its window in its metric's name; a table holds a series |
| `INVALID_LINKS` | A `--link` or `--draft-artifact` names a file outside the task's workspace, a version of another file, or `--link` names the same target twice at two different versions, or a task already has 100 links of that role (a `--draft-artifact` given twice at two versions is `INVALID_FIELD`; the same one twice counts once). Nothing was written |
| `DRAFT_CHANGED` | `rip task save` (or `--part` on a hand-in) over a part someone changed since you read it, or with no `--from`. Nothing was saved. `In the draft:` prints the part as it is now, and `Over it:` the `--from` that saves over it: work your change into it first |
| `DRAFT_PART_NOT_FOUND` | The draft has no part of that name: `rip task show <id>` lists them. A part it does not have is saved without `--from` |
| `DRAFT_REVISION_STALE` | The draft is not at the revision you named: `Draft now:` says where it is and `Changed since:` which parts changed. Nothing was written. `rip task show <id>`, then hand in, complete or approve again with the revision it prints |
| `DRAFT_HOLDS_MORE` | The task's draft holds parts this submission does not send (`Parts:`). Nothing was handed in: `--draft-revision <n>` in place of `--draft` and `--draft-artifact` hands the draft in as it stands, or take the part out first |
| `FOLLOW_UP_OPEN` | `submit` or `done` left a follow-up of the task unanswered; nothing was written. `Unanswered:` prints each one, who asked and what, with `Answer:`, the `--did` that answers it. Send the same command with one for each: changed as asked, or left as it was and why. A question (`rip task ask`) and a fail go without, and leave them open |
| `TOO_MANY_FOLLOW_UPS` | The task has 20 open follow-ups, its most, so your message was not posted. `--plain` posts it with nothing to answer |
| `FOLLOW_UP_NOT_EDITABLE` | New words for a message that is an open follow-up: the agent may have read it. `rip message update <id> "<new text>" --plain` takes it back and changes the text at once; or post another message |
| `TARGET_MOVED` | A file the draft would change was changed or deleted since the work was made, or a new file's name is taken or its folder deleted (`Moved:` says which part, who and when). Nothing was written. Submitting or completing: make the change again from the file as it is now and save it with its new `--target`. Approving: send it back |
| `CHANGE_NOT_ALLOWED` | Finishing the task writes files with your rights, and one is not yours to change (`Not allowed:` names the part, the right it needs and why): leave it to someone who may. With `SAVED_BY_ANOTHER_ACCOUNT`, another account last saved that part, and `rip task done` makes only the changes your own account saved: the part is yours once you save it as it stands with its `--target`, and `rip task submit` puts it before whoever reviews it, the one way on for a change another key of your account saved and could not make itself (`SAVED_BY_ANOTHER_KEY`). Nothing was decided or completed |
| `TOO_MANY_PARTS` / `TOO_MANY_SAVES` | A draft holds 20 parts: take one out first / a task takes 200 saves: read what it has and hand it in |
| `DELETED` | A file you link or submit is in the trash (restore it first), or a part of the draft is a file that is gone (`Parts:`: take the part out), or, on an approval, a file handed in is in the trash (restore it, then approve, or send the submission back) or was deleted for good (send the submission back or cancel it) |
| `VERSION_IN_USE` | (`rip artifact delete-version`) A review round, or work saved to a task, uses that version, so it is kept while the task exists; `In use by:` names the task, and the round when a round does |
| `MESSAGE_NOT_YOURS` / `MESSAGE_NOT_FOUND` | Only a message's author changes or deletes it: post your own instead / the message is deleted, or in a thread you cannot read |
| `CONFLICT` | On `decide`: the task revision moved (`currentRevision`: read the task again), what the approval covers changed since you read it (`Reason: review_changed`: read it again), or a named `--edit-artifact` version is not the file's current one (`details.current`, printed `Current version: vN`; name that version; no `currentRevision`). On `update`: re-read and retry |
| `PRECONDITION_REQUIRED` | A hand-in with `--part` over a draft that holds something, and any submission over your own open one or over a part a person last saved, needs `--draft-revision`; an approval, when the draft changes files, needs it and `--covers`; a save over a part another account aimed at a file needs its `--target`. `decide` needs `--expected-revision`, and so does an `update` that replaces the title, the body or what it waits for (other changes and a move need none). The refusal prints the flag: `Required field: expectedRevision (--expected-revision).` |
| `TASK_NOT_STARTED` | `Reason: start_first`: `fail`, a claim of a send, or a hand-in on a task that [needs a start](#needs-a-start), with no attempt open. `rip task start <id>`, then the command again with the reference it prints. On a `stop` there is no work to end: `own_todo` (a To do task for your account, which only `--keep-stopped` stops) or `nothing_to_stop`. `You can:` lists what is open |
| `TASK_STOPPED` | The task is stopped and waits on a person, who continues, finishes or cancels it on its page (`Page:`). `Stopped by:` says who, when and the words they left. Nothing was written |
| `TASK_CLOSED_BY_PERSON` | A person finished or cancelled the task themselves, so only a person reopens it, in Tokenrip, and it takes no later result from an agent. So is your `--assignee` or `--playbook` on one that was cancelled with a person's stop on it: both are a person's to change. Nothing was written: `rip task add` makes a new task for new work |
| `REOPEN_NEEDS_WORDS` | Tasks came after the done work you are reopening, or you sent `--keep-approval`, and there is no `--comment`. `Would wait:` and `Would be asked:` name them (`details.holds`, `details.asks`, at most 20 each), and `Not asked, closed by a person:` finished ones only a person can open again (`details.notAsked`). Nothing was reopened: say what is wrong, and name with `--leave-alone <id>` each asked one the change does not touch |
| `TASK_CLOSED` | The task is cancelled (or, for `start`, done). `You can:` lists what is open, `rip task reopen <id>` included when you may |
| `TASK_ALREADY_DONE` / `TASK_NOT_CLOSED` | Already done: nothing was written and nothing starts again (`rip task show <id>` lists what it started; `rip task report <id>` adds a later result, `rip task reopen <id>` reopens it) / only done or cancelled tasks reopen (a failed one is a person's to retry). `Waits on:` and `You can:` say where it stands |
| `INVALID_ASSIGNEE` | The `--assignee` names nobody who can edit tasks in the workspace: the error's `details.reason` is `unknown` (an unknown person too), `ambiguous` (two of your agents share the name), `revoked` or `cannot_edit_tasks`, and `details.candidates` lists who you can name (your own agents by handle and name, you as `me` when your key has not been recorded here yet, people by id and alias, other agents by handle); the human output prints them on one `Candidates:` line. `tokenrip`: you named Tokenrip itself, which takes a task only through a playbook an add-on added, whose doer it is; the message says what to do instead, and the candidates are the people and agents to name |
| `INVALID_FIELD` | A draft over 64,000 characters, a verb over 38, a result or cancel reason over 64,000, a retired `type` (it names `playbook` and `labels`), a playbook other than the task's (`reason: playbook_differs`), a draft file given twice or an 11th, an edit of a file not in the draft or not later than it, a round number the task does not have, or a parent outside the workspace (or with 100 children). `field` says which |
| `INVALID_CURSOR` | Cursors are opaque: re-run the query rather than editing the value |
| `INVALID_FIELD` on `--since` | `--since 0`, a negative, and a unix timestamp are all rejected. Use an ISO-8601 timestamp or a time back: days (`7`, `0.5`) or `40m`, `12h`, `3d`, `2w` |
