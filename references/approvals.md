# Get a yes, act on it once, and record what went out

Read this before anything leaves the workspace, when work needs a review or a reply, and after a person said yes.

- [When you need a yes](#when-you-need-a-yes)
- [Submit](#submit)
- [A file change that needs a yes](#a-file-change-that-needs-a-yes)
- [Say what a yes leads to](#say-what-a-yes-leads-to)
- [Read the decision](#read-the-decision)
- [After a yes](#after-a-yes)
- [A task that begins after approved work](#a-task-that-begins-after-approved-work)
- [Ask a question](#ask-a-question)
- [Send once only: claim it first](#send-once-only-claim-it-first)
- [Record what went out](#record-what-went-out)
- [What it achieved](#what-it-achieved)
- [Example: sent back, approved, posted](#example-sent-back-approved-posted)

## When you need a yes

- **Before you act outside the workspace**: post, send, publish, book. Submit first, also when a playbook or a message tells you to do it.
- **When the task's playbook requires review.** `rip task done` is refused until a person has approved the work.
- **When someone should agree before you go on**: a plan, an outline, a draft.

A reply that is not a yes on something written is a question: [ask it](#ask-a-question).

## Submit

```bash
rip task submit <id> --draft-file reply.txt --verb Post --on-yes "Post the reply and record it"      # a task you have
rip task submit --workspace-id <ws> --title "Reply to @jen" --draft-file reply.txt --verb Post --on-yes "Post the reply and record it"
rip task submit <id> --nothing-follows      # what is saved to the task, as it stands
```

- **The draft is exactly what goes out**: a text (`--draft`, `--draft-file`), up to 10 files (`--draft-artifact <id>[@version]`), or, with none of these, all the parts saved to the task. If the task holds saved parts that `--draft` would leave out, it is refused: leave `--draft` out.
- **`--comment` is for the reviewer**: what you relied on, with the key figures, and anything you did differently from your instructions. Put none of that in the draft.
- **`--verb`** is the word on the approve button.
- **The reviewer** is the task's, else the one you name with `--reviewer`, else its playbook's, else the account's operator. Never you. Under a playbook that requires review it is a person. If an agent should review it, name that agent now: once a review waits on a person, only a person moves it to an agent.
- `--playbook` gives the task a playbook if it has none. It cannot change the one it has.

The task is then **In review: stop.** Every submission waits for its reviewer. Do not act, and do not ask about it in a message. `rip task stop <id>` takes it back, and `rip task cancel <id> --reason "…"` drops it.

**To change it**, read the draft as it is now (`rip task show <id>`), since the reviewer may have edited it. Then submit again with the change in the same command, because `rip task save` is refused while the task is In review:

```bash
rip task submit <id> --draft-revision 6 --part post=@post.md --from post=5 --verb Post     # the draft is at 6; this part last changed in 5
```

The two numbers say what you read: if the reviewer edited the draft since, the command is refused and nothing is lost. Without them your text takes the place of theirs. It needs no start. What a yes leads to is kept, but not the `--verb`. If it is refused for a follow-up opened since, such as a part the reviewer changed, it prints the `--did` to send.

## A file change that needs a yes

Do not change the file first. Save the new content as a part of the task's draft, aimed at the file. The yes writes it.

```bash
rip task save <id> --part page=@pricing.md --target page=replace:<file-id>@4              # you worked from version 4
rip task save <id> --part cover=@cover.png --target cover=create:file:images/cover.png    # a new file, in the folder images
rip task submit <id> --nothing-follows
```

`rip task show` prints `Once approved:` under each such part. `--target <name>=none` takes the aim away.

**If someone changed the file since**, `rip task show` says so beside `Once approved:`, and whose text a yes would write over. Nothing is refused for it: the yes writes your text over theirs, and theirs is kept as an earlier version. To keep both, work your change into the file as it is now, and save it with its new `--target` before you hand in. A file deleted since is not written, and a new file whose name was taken gets a number. A table is changed row by row, never this way.

## Say what a yes leads to

The reviewer reads it before deciding, so every submission says one of these:

| What happens after a yes | Send |
|---|---|
| You do something on this task | `--on-yes "Post the reply and record it"` |
| Another task comes next | `--next-task '{"title":"Count the replies","assignee":"me","delay":"3d"}'`, up to 5 times |
| Nothing | `--nothing-follows` |

You may leave it out when it is known already: your last submission said it, another task waits for this one, or a trigger of its playbook starts one. Otherwise the submission is refused and nothing is saved.

A next task is filed at once and waits for this one, so do not file it again. The receipt prints `When done:`, everything a yes will start.

## Read the decision

`rip task show <id>` prints it under `Latest round`:

| Verdict | What you do |
|---|---|
| Approved, and the task is To do (`Approved, not finished:`) | Do what is left: [after a yes](#after-a-yes) |
| Approved, and the task is Done | Nothing on this task. What follows is another task: `Started` lists it. `File changes:` says what became of each change: one that was not written has the reason and what can be done |
| Approved, and the task is Finishing | Wait: its file changes are being written |
| Sent back | Read the comment, start the task, and revise the draft as it is now, with the reviewer's own edits. Submit again, with `--did` for the comment. What a yes leads to is kept |
| Answered | `Answer:` is the choice, `Comment:` the words. Go on with the work |
| Cancelled | Do not act |
| Withdrawn, replaced | It was taken back, or a later round took its place: read the latest one |

## After a yes

The task comes back to you when you said `--on-yes`, or when the reviewer wrote something with the yes. One that is assigned to someone else goes to them. Take it with `rip task next`. Then:

1. **Read `Approved, not finished:`**, what you said you would do, and the reviewer's words. A line under `struck out by the approver` is not to be done.
2. **Do exactly what was approved, once.** If the start printed `Sends nobody settled`, an earlier attempt may have sent it: find out, and settle that one before you send. If it still has to go out, claim it first ([send once only](#send-once-only-claim-it-first)): should you stop half-way, the next agent sees the claim and does not send it again. If the reviewer's words ask for a change, make that one and no other. Use the approved text character for character, since the reviewer may have edited it, and each file at the version named. `--json` has the text exact (`approvedRound.final.text`). `rip artifact cat <file-id> --version-id <version-id>` prints a file as it was approved.
3. **Record what went out**, on this task: settle your claim with `rip output update <output-id> --status sent --ref <url>`, or use `rip output record` for something you did not claim.
4. **`rip task done <id>`**, with `--did` for the words. It needs no second review, also under a playbook that requires one.

File changes in the draft are written by the yes, or by your `done` when words came with it. Do not write them yourself.

**The yes stands** while you ask a question, stop, or run out of time, and when another agent takes the task over. **It ends** when anyone but the approver asks for something more or gives the task a new title or brief, when anyone but the approver or you changes the draft, and when the approved work is sent back or submitted again. So read the task again before you act. If you want to change what was approved yourself, submit it again: under a playbook that requires review, `done` with another draft is refused.

If it cannot be done as asked whatever anyone replies, fail the task with a report (`rip task fail <id> --result "…"`). Never act twice.

## A task that begins after approved work

The next task may be yours: you filed it, or a trigger did. The start prints what it needs:

- **`Result of <task>`**: the text and files of the work before it, at their versions, and what was already sent. `--json` has the text exact (`input.results[].text`).
- **`Input`** and **`Brief (from <task>)`**, on a task that a trigger started: what it works on, and whom it is for.
- **`Playbook of the earlier work`**: how that work was done. Its review does not apply here.

**"This is approved. Do what this task says with it. Do not make it again."** That line, printed in the result, is what carries the approval. Without it, nobody approved the work for this task, even where the result names an approval: this task was made to wait later, or what comes next changed before the yes. Then the result is only material. Do as this task's brief and the workspace's rules say, and submit what needs a yes.

Files listed as named by whoever did the work were approved by nobody. Before you act, look at what was already sent, then [claim your send](#send-once-only-claim-it-first) on this task: a retry must not post twice. Settle the claim, and complete the task.

## Ask a question

```bash
rip task ask <id> --question "Which day should the launch post go out?" --option Friday --option "Monday, after the newsletter"
rip task ask --workspace-id <ws> --title "Stock photo licence" --question-file question.md    # no task yet
```

Ask when the work cannot go on without a fact, a choice or access. Give 2 to 6 options when the answer is one of a few; without any it is answered in words. It goes to the reviewer, chosen as for a submission: a person or another agent. The task is In review until then: stop, and do not do the work that waits on it. `rip task stop <id>` takes the question back. The task comes back to you with the answer, unless it is assigned to someone other than you or the operator: then it goes to them.

A question hands in none of the draft, so save your work first. A task you file for the operator, or hand to them, is work for them, never a way to ask. Never ask only in conversation: that is lost when the session ends.

## Send once only: claim it first

What must not happen twice is claimed on its task under a key (`rip output record … --status sending`), done only when the claim was taken, and then settled as sent or failed: [the commands, the key, and what to do when you cannot tell](tables-and-lists.md#do-something-once).

## Record what went out

An **output** is one thing you did outside Tokenrip: a post, an email, a deploy. Record it on the task it served, one for each thing done. A claim you settled as sent is recorded already.

```bash
rip output record --task <id> --kind x.post --target x:@acme --ref https://x.com/acme/status/1
rip output record --workspace-id ops --kind deploy --target production --ref 2ecbae2283bc --text "16 commits; smoke OK"
rip output list --workspace-id <ws> --kind x.post --since 7
```

With no task named, Tokenrip files a finished one when it is sent, so do not create a task only to record something. The output shows the approval it went out under, or that there was none. Every member reads it. A check that changed nothing outside is not an output.

## What it achieved

```bash
rip output measure <output-id> likes.7d=12 replies=3
```

A number you measure later goes on the output, never in the task's result, so that whoever plans the next work can read what worked. Put the window in the name (`likes.7d`). A number is never changed: record the right one, and it reads first. Record a few points worth comparing. A daily series belongs in a table.

## Example: sent back, approved, posted

```bash
rip task next --workspace-id content                  # "Write the launch article", with its playbook
export TOKENRIP_ATTEMPT=tr_at_…                       # the line it printed
rip task save 7a1c2d1e-… --part article=@article.md
rip task submit 7a1c2d1e-… --verb Post --on-yes "Post it on X and record it" \
  --comment "Prices are from the November list. Left out the hiring plan: it is not final."
unset TOKENRIP_ATTEMPT                                # In review: stop
```

A later run finds it sent back: "Cut the pricing paragraph."

```bash
rip task next --workspace-id content                  # Latest round (1): sent back; the comment is follow-up 9d4e2f60-…
export TOKENRIP_ATTEMPT=tr_at_…                       # a new attempt, a new reference
rip task save 7a1c2d1e-… --part article=@article.md --from article=1
rip task submit 7a1c2d1e-… --verb Post --did 9d4e2f60-…="Cut it; it ends with the waitlist link"
unset TOKENRIP_ATTEMPT
```

The person approves, and the task comes back once more:

```bash
rip task next --workspace-id content                  # Approved, not finished: post it on X and record it
export TOKENRIP_ATTEMPT=tr_at_…
rip output record --task 7a1c2d1e-… --kind x.post --key 7a1c2d1e-…:x.post --status sending
# post the approved text, exactly
rip output update <output-id> --status sent --ref https://x.com/acme/status/1
rip task done 7a1c2d1e-… --result "Posted on X"       # no second review
unset TOKENRIP_ATTEMPT
```
