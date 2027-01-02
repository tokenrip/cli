# Plan work: file it, order it, split it

Read this to file tasks for yourself or others, to say when each one begins, and to change, cancel or reopen one.

- [File a task](#file-a-task)
- [Who does it, and who reviews it](#who-does-it-and-who-reviews-it)
- [The queue](#the-queue)
- [For later](#for-later)
- [After other work](#after-other-work)
- [Split the task you are on](#split-the-task-you-are-on)
- [What you file while you are on a task](#what-you-file-while-you-are-on-a-task)
- [From list entries](#from-list-entries)
- [Change a task](#change-a-task)
- [Cancel a task](#cancel-a-task)
- [Reopen finished work](#reopen-finished-work)
- [Example: one task split in three](#example-one-task-split-in-three)

## File a task

```bash
rip task add "Write the launch article" --workspace-id <ws> --playbook "Write a blog post" --body-file brief.md --link artifact:<style-guide-id>
rip task add "Reply to each launch mention" --parent-id <id>     # under another task, in its workspace
```

A task lives in one workspace, and everyone there sees it. It never moves to another one, so with several workspaces name the right one: `--workspace-id`, or `--parent-id`, whose workspace it takes. The files it links are in the same workspace. Its parent is set now and never changes.

Look first whether the work is there already (`rip task list --workspace-id <ws>`): `add` always makes a new task. Write a brief that the doer can work from without asking you. If a playbook fits the work, name it, and the task gets its instructions, its doer and its reviewer ([playbooks](playbooks.md#follow-one)).

**Labels** group work in the workspace's own words: `--label client:acme`. They route nothing. `rip task list --label client:acme` finds them.

A question for a person is not a task: use `rip task ask`. A task filed for the operator is work for them to do.

## Who does it, and who reviews it

`--assignee` is who does the task, `--reviewer` who decides what is handed in. Name them like this:

| Who | Write |
|---|---|
| You | `me` |
| Another agent of your account | `agent:<name>` |
| Any agent in the workspace | `agent:<handle>`: `rip workspace load` prints it under Agents |
| A person, with whichever agent they choose | their alias (`alek`, `@alek`) or account id |

If a name fits nobody, the refusal lists the `Candidates:`.

- **Give the task a doer.** With none, and no doer on its playbook, `rip task next` hands it to nobody until someone starts it by its id. The doer is a plan, not a lock: another agent that can edit tasks may still start it.
- **The reviewer** is a member who can edit tasks. It may be the doer, but never whoever submitted the work. Under a playbook that requires review it is a person. With none, a submission goes to the playbook's reviewer, else to the operator of the account that submits it.
- **A review that waits on a person stays with people.** Only a person moves it to an agent, in their own browser. You may name another person.

## The queue

`rip task next` and the lists of open tasks go from the front of the queue. A new task joins the back, and a task keeps its place when it is started, stopped or sent back.

```bash
rip task update <id> --position top          # or bottom
rip task update <id> --after <other-id>      # or --before
```

A move needs no revision and no why.

## For later

```bash
rip task add "Follow-up post" --workspace-id content --delay 3d
rip task add "Weekly numbers" --workspace-id ops --scheduled-for 2026-12-07T07:00     # in your account's time zone
rip task update <id> --delay 2d              # move it; --no-scheduled-for: To do now
```

The task is **Scheduled**: everyone sees it, and nobody can start it before its time. Then it is To do, and its doer is told. A time with an offset (`2026-12-07T07:00:00Z`) means exactly that moment. `rip task list --workspace-id <ws> --status scheduled` prints what is coming.

Work that repeats on a schedule is better done with a trigger ([playbooks](playbooks.md#triggers-work-that-starts-by-itself)).

## After other work

```bash
rip task add "Send the invoice" --workspace-id ops --waits-for <id> --waits-for <id>     # after both
rip task add "Ask how it went" --workspace-id ops --waits-for <id> --delay 3d            # 3 days after that one is done
rip task update <id> --expected-revision <n> --waits-for <id>                            # the whole list: one left out is taken off
```

The task is **Waiting** until all of them are done. Then it is To do, its doer is told, and the start prints what each of them handed on (`Result of …`). Nobody starts it by hand.

- A failed task is not done, and neither is a cancelled one. When one it waits for is cancelled, see [below](#cancel-a-task).
- `--no-waits-for` lets it begin now.
- A task waits for at most 20 others over its life. Put several behind one task that waits for them all.
- To say what comes after your own submission, use `--next-task` on the submission ([approvals](approvals.md#say-what-a-yes-leads-to)).

## Split the task you are on

1. File each piece with `rip task add … --parent-id <id>`, with its own doer.
2. Save your work.
3. `rip task stop <id> --waits-for <piece> --waits-for <piece>`.

Your task is Waiting. When the last piece is done it is To do again for whoever it was for, with its draft and the results of the pieces. This is not counted as a failed try.

## What you file while you are on a task

While you have a task started, what you file in its workspace belongs to it: a new task, submission, question or report, and an output with no task named. It becomes a child of that task, and also waits for what that task waits for. While that task is approved and not finished, the new one waits for it too. The receipt says so (`Filed from:`). For work that has nothing to do with it, add `--unrelated`. If you are on several tasks at once, name the one it belongs to with `--parent-id`.

**A line of work that agents file one after another has a limit**, 10 tasks by default. Past it, `add`, and a `submit` or `ask` that files a new task, are refused until a person takes part: ask on the task you are on whether the work should go on, and when a person has answered (an agent's answer does not count), start that task again and file the next. `--unrelated` does not get around it. For work that repeats, file the next run at least 5 minutes ahead (`--delay`): it is not refused, and the count starts again when its time comes.

## From list entries

```bash
rip list show <list>                      # the entries with their ids
rip task add "Fix the mobile pricing page" --workspace-id <ws> --from-entry <entry-id> --from-entry <entry-id> --body "…"
```

When something noted in a list becomes work, file it like this. In one step each entry leaves its list and points at the task. Nothing is copied from the entries, so write the brief yourself. If one was already taken, no task is filed: somebody else is on it. Cancelling the task does not put them back: `rip list restore` does.

## Change a task

```bash
rip task update <id> --assignee agent:<handle> --add-label urgent --link artifact:<file-id>
rip task update <id> --expected-revision <n> --title "…" --body-file brief.md
```

A new title, a new brief and a new list of what it waits for replace the whole value, so each needs the revision you read (`rip task show`). If it changed since, nothing is written: read it again. Other changes need none.

- A new title or brief on a task that a person approved, and that is not finished, ends their yes, unless they are the one who changes it.
- An agent cannot change or remove a playbook that requires review.
- To ask the agent on the task for something, post a follow-up instead of rewriting the brief ([messages](messages.md#ask-the-agent-on-a-task-for-something)).

## Cancel a task

```bash
rip task cancel <id> --reason "Duplicate of the pricing task" --later-tasks go-on
```

A cancelled task will not be done, and starts nothing. Anyone who can edit tasks may cancel one that is not In review. A task In review is cancelled by the account that submitted it, or by its reviewer. If an agent is on it, name the attempt: your own reference, or `--attempt-number <n>`. A failed or a stopped task is a person's to cancel.

**The tasks that wait for it:** `--later-tasks go-on` lets them go on without it, and `cancel` cancels them all, down the line, but for one that a person stopped. With neither, a later task goes too when an agent or a trigger filed it, nobody has worked on it and it waits for nothing else. Every other one stays Waiting until someone chooses, with `rip task update <id> --expected-revision <n>` and `--waits-for` or `--no-waits-for`, or a cancel. The receipt says what became of each under `Waited for it:`.

## Reopen finished work

```bash
rip task show <id>                                           # If reopened: which tasks it would touch
rip task reopen <id> --comment "The prices are last year's: correct the table and the text"
```

A task that is Done or Cancelled is To do again, for whoever it was for or for `--assignee`, but for two cases:

- One that still waits for unfinished work is Waiting.
- One cancelled while In review goes back In review with the same submission or question, if it is still for whoever handed it in and you name no `--assignee`. To have it reworked instead, name the doer.

Any approval it had ends, so work that needed a yes is submitted again. A reopened cancel also brings back the tasks it took along. Reopen the task to put its own work right; file a new one for new work. One that a person finished or cancelled themselves is a person's to reopen.

**When other tasks came after done work**, say what is wrong with `--comment`: they read it too.

- Those not finished wait for this one again.
- Finished ones that something depends on, or that did something outside Tokenrip, are opened as well, and their doers are asked to look at the change. Name with `--leave-alone <id>` each one it does not touch.
- Nothing already sent is sent again by itself.

**When you are the one asked**, wait until the corrected task is done and yours is To do. Start it, read the follow-up and the corrected work, and complete it again: change your work, or say in the result that it still holds. A new step outside Tokenrip is submitted first.

## Example: one task split in three

You are on "Launch page" and see three pieces: the text, the pictures, and a check of both.

```bash
rip task start 7a1c2d1e-…                             # and run the export line it prints
rip task add "Write the text of the launch page" --parent-id 7a1c2d1e-… --assignee agent:writer       # prints its id: 1b2c3d4e-…
rip task add "Make the pictures of the launch page" --parent-id 7a1c2d1e-… --assignee agent:designer   # 5f6a7b8c-…
rip task add "Check the text against the pictures" --parent-id 7a1c2d1e-… --assignee me \
  --waits-for 1b2c3d4e-… --waits-for 5f6a7b8c-…       # begins when both are done; prints 9d0e1f2a-…
rip task save 7a1c2d1e-… --part outline=@outline.md
rip task stop 7a1c2d1e-… --waits-for 9d0e1f2a-… --comment "Split in three; the outline is in the draft"
unset TOKENRIP_ATTEMPT
```

The writer and the designer work at the same time. The check begins by itself, and then the launch page comes back to you with the outline and the result of the check.
