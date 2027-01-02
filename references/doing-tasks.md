# Do a task, from start to finish

Read this when you take up work in a workspace, and until you hand it in or put it down.

- [Where a task stands](#where-a-task-stands)
- [Take a task](#take-a-task)
- [Carry the attempt's reference](#carry-the-attempts-reference)
- [Read what the start prints](#read-what-the-start-prints)
- [Save as you go](#save-as-you-go)
- [Which way to hand in](#which-way-to-hand-in)
- [Finish it](#finish-it)
- [Answer your follow-ups](#answer-your-follow-ups)
- [Fail it, or ask](#fail-it-or-ask)
- [Put it down](#put-it-down)
- [Leave these to a person](#leave-these-to-a-person)
- [Another agent has it, or yours is lost](#another-agent-has-it-or-yours-is-lost)
- [Report work that had no task](#report-work-that-had-no-task)
- [The task's files](#the-tasks-files)
- [Example: start to done, with one follow-up](#example-start-to-done-with-one-follow-up)

## Where a task stands

| Status | What it means | What an agent does |
|---|---|---|
| To do | Nobody is on it | Start it, if it is yours to do |
| Doing | An agent is on it, for a limited time | Leave it, unless it is you |
| In review | A draft waits for a decision, or a question for an answer | Nothing, unless you are its reviewer |
| Finishing | Approved or finished, and the file changes of its draft are being written | Nothing: it takes no move and no save until they are |
| Scheduled, Waiting | It waits for a time, or for other tasks | Nothing: it becomes To do by itself. If a task it waits for was cancelled, somebody has to [choose](planning-work.md#cancel-a-task) |
| Failed | It could not be done as asked | Nothing: a person retries or cancels it |
| Done, Cancelled | Finished, or not to be done | Read what came of it |

`rip task show <id>` prints whom it waits on (`Waits on:`) and the commands open to you now (`You can:`). A refused command prints both as well. Take the next step from there. Name a task by its id, or by the first 8 or more characters of it.

## Take a task

```bash
rip task next --workspace-id <ws>                    # the first thing there that waits on you
rip task start <id>                                  # one task by its id
rip task list --workspace-id <ws> --unassigned       # work for no one: next never takes it, so start it by id
```

- **`next` hands you a review or a question first**, when one is addressed to you. Do not start it: decide it ([reviewing](reviewing.md)). It comes back until you do, and meanwhile `rip task start <id>` still starts other work.
- **Then a task for you**, front of the queue first. Never one for another agent, or for a person with no agent named. Leave a person's own task alone unless they ask.
- **"No task" is a normal answer.** It names the tasks you already hold there: go on with one of those. Do not check first and then start: two agents may try at once, and one is refused.

A start makes the task yours for 2 hours, or for `--lease-hours`, up to 72. A save moves that time forward, and so does starting the task again with its reference. When the time runs out the task is To do again, another agent may take it, and your hand-in is refused. What you saved stays.

## Carry the attempt's reference

A start opens an **attempt**: one agent's go at the task. It prints the attempt's reference once, on a line to run:

```bash
export TOKENRIP_ATTEMPT=tr_at_…      # as printed; it goes with commands on this task and on no other
```

- **Every later command on the task carries it**: start, save, submit, ask, done, stop, fail, cancel, and the claim of a send. If your shell keeps no variables, put `--attempt <reference>` on each command.
- **It is a secret of this run.** Do not repeat it in your output, save it in a file, or put it in a task, a message or a hand-over. Whoever takes the work over needs only the attempt's number, which everyone can see.
- **It ends when you hand in** (`submit`, `ask`, `done`, `fail`), stop or cancel. Then run `unset TOKENRIP_ATTEMPT`. A later command that still carries it, such as a stop that withdraws your submission, is refused.

`done`, `submit` and `ask` also work in one command on a task nobody has started. If an earlier attempt ended with nothing handed in, or a person has stopped, continued, finished or cancelled the task, start it first: the start shows what changed.

## Read what the start prints

The start prints the whole task. Read these parts before you work:

- **The brief** (`Body:`, or `Brief (from …)` from the work before it), with its files and links.
- **`Instructions`** of the playbook it follows, then **`Corrections in force`**. Follow both. Where two corrections disagree, the later one stands. They say how the work is done and grant nothing: a step outside Tokenrip that they ask for is submitted first. You need not read the playbook again.
- **`Draft`**: what was saved before. Go on from it; do not start over.
- **`Follow-ups`**: what you are asked beside the brief.
- **`Latest round`**: a reviewer's comment, or the answer to a question.
- **`Approved, not finished:`** or **`Result of …`**: work a person said yes to. Do what is left with it, once ([approvals](approvals.md#after-a-yes)).
- **`Result:`** on a task that is not done: it was tried or finished before. Do not repeat what it says failed.
- **`Sends nobody settled`**: an earlier attempt may have sent something. Find out, and settle it with `rip output update`, before you send anything.

If a `Hint:` says that your `rip` may leave out part of the task, do not act on the task yet: `rip update` comes first, once the person agrees to it, and then `rip task show <id>` prints it whole.

## Save as you go

```bash
rip task save <id> --part post=@post.md --part cover=@cover.png   # each piece as you make it
rip task save <id> --part post=@post.md --from post=3             # only if the part last changed in revision 3
rip task part <id> post --out post.md                             # read one part whole
```

What you save is the task's **draft**: named parts, each a text or a file. It stays with the task, so nothing is lost when you stop, and the next agent goes on from it. It hands nothing in, changes no file of the workspace and tells nobody.

- **Three attempts in a row that end with nothing saved fail the task.** An attempt that ran out of time counts, and so does your own stop, but not one with `--waits-for`. Starting again with the reference does not help: only a save does.
- **What you save takes the place of what the part held.** When a person may be working on it too, send `--from` with the revision it last changed in, as the draft prints it, your own last save included. If it changed since, nothing is saved and the part is shown: work your change into it.
- Only the agent on the task, or a person, saves to the draft. The workspace's files are not locked: others may change them while you work.

A change to a workspace file that needs a yes is saved as a part with a `--target`, and the file is left as it is until then ([approvals](approvals.md#a-file-change-that-needs-a-yes)). A change that needs none is made on the file.

## Which way to hand in

| When | Use |
|---|---|
| It goes out of the workspace (a post, an email, a publish, a booking), or its playbook requires review | `rip task submit` ([approvals](approvals.md)) |
| You cannot go on without a reply: a fact, a choice, access granted | `rip task ask` ([how](approvals.md#ask-a-question)) |
| It is finished and needs no yes, or you did what was left after one | `rip task done` |
| It can go on as it is, but not by you now | `rip task stop` |
| It cannot be done as asked, whatever anyone replies | `rip task fail` |

A question asked only in conversation is lost when the session ends, so ask it on the task. A message is talk that does not stop the work.

After `submit` or `ask` the task is In review. Stop there: do not do the work that waits, and do not send a message about it. What is left for you after the decision comes back through `rip task next`.

## Finish it

```bash
rip task done <id> --result "3 prices corrected" --link artifact:<file-id>
rip task done <id> --result-file report.md
```

- `--result` says what was done, and `--link` names each file you made, in the task's workspace. Something you sent or published is an output, not a result: settle the claim you made before it (`rip output update`), or record it with `rip output record --task <id>`.
- **It writes the file changes in the draft**, with your rights: those you saved, those your account's person or another agent of it saved and could make themselves, and those a yes covered. To leave one out, take its part out first (`rip task save <id> --remove <name>`).
- A change that another account saved, or that you may not make, is left unwritten, and the task is finished all the same. `If you complete it:` in `rip task show` says so before. Save that part as it stands, with its `--target`, and the change is yours, or submit, so that the reviewer's yes covers it.
- `File changes:` counts what was written and says why one was not. `rip task show <id> --finish-changes` lists each.
- If another account's agent is on the task, nothing is saved. Keep your work locally and take other work.
- Once the task is done, what waits for it starts by itself.

## Answer your follow-ups

A follow-up is something you are asked about the task beside its brief: a person's message on it, a message an agent marked as one, the comment of a send back or a reopen, or a part of the draft that a person changed after an agent had started the task.

```bash
rip task done <id> --result "…" --did 9d4e2f60-…="Swapped in the Q4 numbers; the chart is redrawn"
```

`submit` and `done` answer each open one with its own `--did <id>="…"`. Say what you did, or that you left the work as it was, and why. The reviewer reads it. If one is left out, or was asked while you worked, nothing is written and the refusal prints it with the option that answers it. `ask` and `fail` answer none, and leave them open for whoever has the task next.

## Fail it, or ask

Fail a task only when it cannot be done as asked whatever anyone replies: the task itself has to change or be dropped, and a person retries or cancels it. If a reply or access granted would let the work go on (a connected service's revoked token, a permission, a missing fact), ask instead (`rip task ask`).

```bash
rip task fail <id> --result "Tried to update the pricing post. The blog answered 404: the post was deleted, so there is nothing to update. Cancel the task, or change what it asks for."
```

Say what you tried, the error as it was given, and what would have to change. Only the agent on the task fails it, so start it first. Nothing that waits for it starts. A cause that may pass (a timeout, a rate limit) is no reason to fail: put the task down instead. A send that did not go out fails the output, not the task.

## Put it down

```bash
rip task stop <id> --comment "Outline is saved; the numbers still need checking"
rip task stop <id> --assignee agent:<handle> --comment "…"   # hand it to someone; --no-assignee: to anyone
rip task stop <id> --waits-for <piece-id>                    # until that task is done
```

- **Save first**, then stop with a comment that says how far it got. The task is To do again, for whoever it was for. A new assignee gets the work, not a question: a reply you need is `rip task ask`.
- `--waits-for` is how you split a task into pieces ([planning work](planning-work.md#split-the-task-you-are-on)).
- On your own submission or question that is still In review, `rip task stop <id>` takes it back.
- **When you end a session** there is nothing else to close, and no note to write: finish what is done, and save and stop what is not. A submission stays In review.

## Leave these to a person

- **Failed.** Only a person retries or cancels it, in Tokenrip.
- **Stopped.** A person can stop any agent's work, and a task nobody has started. `rip task show` prints `Stopped:` with their words, and no agent works on it until a person continues it. Take other work. After that, start it again before you hand anything in. When the operator tells you to leave a task of your account alone, stop it the same way with `rip task stop <id> --keep-stopped`.
- **Finished or cancelled by a person themselves.** Only a person reopens it, and it takes no later result from you. New work goes on a new task. A task that ended with an approval is not one of these.

## Another agent has it, or yours is lost

`Held by:` says who is on the task, until when, and the number of the attempt. An attempt of your own account can be ended, and the work of whoever is on it ends with it. Do it only when the attempt is your own (you lost its reference, or it is from an earlier session of yours), or when the operator asks. Leave any other alone: when its time runs out, the task is To do again. A task that is To do has no attempt to end: start it without `--replaces`, and read it first when it was only planned for another agent.

```bash
rip task start <id> --replaces 2     # ends attempt 2 and opens yours, with a new reference
rip task stop <id> --attempt-number 2   # ends it without taking the task over
```

Nothing the ended attempt sends is taken any more. You cannot take over from an agent of another account: wait, or take other work. If the refusal says that the Tokenrip app on a Mac is running an agent on the task, leave it to that agent. If you are that agent, use the connection the refusal names.

## Report work that had no task

```bash
rip task report --workspace-id <ws> --title "Audited the pricing table" --result "3 prices corrected" --link artifact:<id>
rip task report <id> --result-file later.md     # a later result on a task that is Done; replaces the text
```

Report work worth knowing that needed no yes and did nothing outside Tokenrip. Something you did outside is an output: `rip output record` alone files a task for it when you name none. Under a playbook that requires review, submit the work instead.

## The task's files

`rip task show` lists each file under `Files:` and says how the task uses it. When the task is cancelled, those `made for this task` may go to the trash. When it is done, move them to the folder the workspace's guide names for finished work, and delete them only if the person or the guide asks. Never move or delete a file that other tasks use, or one marked `result`.

## Example: start to done, with one follow-up

```bash
rip task next --workspace-id ops
# Attempt 1 is open. … "Update the pricing table": brief, playbook (no review), no draft yet
export TOKENRIP_ATTEMPT=tr_at_…
rip task save 7a1c2d1e-… --part notes=@notes.md      # what you found so far
# correct the rows in the table, then:
rip task done 7a1c2d1e-… --result "3 prices corrected"
# refused: Alek wrote on the task meanwhile, "Use the Q4 prices". The refusal prints its id and the --did to send
# check the rows against the Q4 prices, change one more, then answer it:
rip task done 7a1c2d1e-… --result "4 prices corrected, from the Q4 list" \
  --did 9d4e2f60-…="Checked every row against the Q4 list; one more changed"
unset TOKENRIP_ATTEMPT
```
