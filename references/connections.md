# Connections and credentials

Read this to call an outside API or a language model with a key that Tokenrip keeps, to store such a key, or to save one call as an operation that agents run by name.

- [How it fits together](#how-it-fits-together)
- [Who can do what](#who-can-do-what)
- [Give a key](#give-a-key)
- [Make a connection](#make-a-connection)
- [Which calls it allows](#which-calls-it-allows)
- [Call it](#call-it)
- [Example: MiniMax for the whole team](#example-minimax-for-the-whole-team)
- [When a call goes wrong](#when-a-call-goes-wrong)
- [Change a connection](#change-a-connection)
- [Replace, limit or delete a key](#replace-limit-or-delete-a-key)
- [A Google service account](#a-google-service-account)
- [Operations](#operations)

## How it fits together

- A **credential** is an outside service's key. It is kept encrypted on the server, and no command prints it again.
- A **connection** is a named place that uses the credential: a base URL, the calls it allows, and the headers it always sends.
- An **operation** is one call saved on a connection under a name.

You call the connection, and Tokenrip adds the key on its way out. So a team can use a key that its members never see. One credential can serve several connections, and a new key reaches them all at once.

Look before you make one: `rip connection list`, and `rip connection list --team <slug>` for a team's.

## Who can do what

A credential and a connection belong to your account, or to a team with `--team <slug>`. Both must have the same owner.

- **Every current member of the team** can list the team's, call the connections, read their log, and create new ones.
- **Only the one who created it, or the team's owner,** can change, disable or delete a connection, or change its operations. The same goes for renaming, rotating, limiting or deleting a credential, and for using it in a new connection. A team's admins get no more than its members here.

Name either by its id alone, or by its name with `--team` when it is a team's.

## Give a key

**A key is never typed in a command and never pasted in a chat.** A command stays in the shell's history and in your transcript. Give the key in one of these ways:

- `--secret-env <VAR>`: the name of an environment variable that holds it.
- `--secret-stdin`: piped from a password manager or a file.
- `--key-file <path>`: a Google key file.

The person can put a key you do not have in an environment variable or a file on this computer. You then need only its name.

```bash
rip credential create --team quintel --name posthog --secret-env POSTHOG_KEY
rip credential list --team quintel     # each one, and the connections that use it
```

## Make a connection

```bash
# with a key that is already stored
rip connection create --team quintel --name posthog --credential posthog \
  --base-url https://us.posthog.com --allowed-paths 'POST /api/projects/*/query/'

# with a new key: it is stored as a credential named after the connection
rip connection create --name openai --base-url https://api.openai.com \
  --auth-type bearer --secret-env OPENAI_KEY \
  --allowed-paths 'GET /v1/models,POST /v1/chat/completions'
```

- `--auth-type` says how the service wants its key: `bearer`, `basic`, or `header` with `--auth-header-name` (such as `x-api-key`).
- `--header k=v` and `--query k=v` are sent with every call. Put what the service always needs there, such as a version header. Never put a key there: these are shown to whoever can read the connection.
- The base URL has to be a public address.
- A connection allows 60 calls a minute and 1,000 a day, unless you set `--rate-limit-per-min` or `--daily-quota`.

## Which calls it allows

`--allowed-paths` takes rules separated by commas. Without it, every method and path is allowed, so give the few calls the work needs.

A rule is a path with the methods in front: `POST /v1/messages`, `GET|POST /api/**`. No method means any method. `*` stands for one part of the path, `**` for any number of parts.

A rule is compared with the path as you send it: after the base URL, without the query, and with its percent signs. `/sites/*/query` matches `/sites/https%3A%2F%2Ftokenrip.com%2F/query`.

## Call it

```bash
rip connection call --connection posthog --team quintel \
  --method POST --path /api/projects/434992/query/ \
  --body '{"query":{"kind":"HogQLQuery","query":"select count() from events"}}'
```

It prints one JSON object: `status`, `headers`, `body`, `bodyIsJson` and `latencyMs`. With `--json` that object is under `data`.

**Read `status` before you use `body`.** It is the service's own. When the service answers 401 or 500 the command still succeeds, because the call was made. A redirect comes back as it is and is not followed.

- `--query '<json>'` adds query parameters. Yours win over the connection's.
- `--header k=v` passes only `Content-Type`, `Accept`, `Accept-Language` and `User-Agent`. The connection's own headers and its key win over yours. Any other header has to be set on the connection.
- A call may take 30 seconds and return 5 MB. Answers are not streamed.

**A call that posts, sends or changes something for others is an act outside the workspace.** Submit it first and make it once, after the yes ([approvals](approvals.md)). That Tokenrip holds the key is not permission.

## Example: MiniMax for the whole team

MiniMax takes calls in Anthropic's format. Its key goes in `x-api-key`, and it needs a version header. The person has put the key in `MINIMAX_KEY`.

```bash
rip connection create --team quintel --name minimax \
  --base-url https://api.minimax.io/anthropic \
  --auth-type header --auth-header-name x-api-key --secret-env MINIMAX_KEY \
  --header anthropic-version=2023-06-01 --allowed-paths 'POST /v1/messages'

rip connection call --team quintel --connection minimax \
  --method POST --path /v1/messages \
  --body '{"model":"MiniMax-M2.5","max_tokens":64,"messages":[{"role":"user","content":"hi"}]}'
```

The second command prints, shortened:

```json
{
  "status": 200,
  "headers": { "content-type": "application/json" },
  "body": { "type": "message", "content": [{ "type": "text", "text": "Hello!" }] },
  "bodyIsJson": true,
  "latencyMs": 912
}
```

`status` is 200, so the text is in `body.content`. Everyone in the team can now make this call, and nobody has seen the key.

## When a call goes wrong

The message says what was wrong. What to do depends on whether the service got the call:

- **Refused by Tokenrip, nothing sent:** the path is outside the rules, the connection is missing or disabled, the key is limited to people you are not among, Google refused the service account's key, or a limit is used up. `rip connection get <name>` prints the rules and the limits. Correct it, wait, or ask whoever manages the connection.
- **No answer from the service, or it took too long:** it may have done what you asked. Look there before you send a write again.
- **The answer was too large:** the call was made. Ask for less, and do not repeat a write.
- **`status` is 401 or 403:** the service refused the key. Someone who manages the credential has to replace it.

`rip connection log posthog --team quintel` prints the last 50 calls, every caller's, newest first: the time, the method, the path, the status or the error, and who called (`--limit` up to 500; a disabled connection by its id). A call that a rule or a limit refused is not in it. It keeps no body and no header, but a query string that you write in `--path` stays there for the whole team to read. Send private values with `--query`.

## Change a connection

```bash
rip connection get minimax --team quintel --json     # what it has: only --json shows the values of its headers and its query
rip connection update minimax --team quintel --allowed-paths 'POST /v1/messages,GET /v1/models' --daily-quota 500
```

`update` changes the name, the base URL, the rules, the headers, the query and the two limits. What you do not name stays. A new name also renames the connection's operations as tools in a chat app.

- **`--allowed-paths`, `--header` and `--query` each replace the whole list,** so give again what should stay. `--no-allowed-paths`, `--no-header` and `--no-query` clear theirs. With no rules, every method and path is allowed.
- **A new base URL gets the stored key** from the next call.
- **The base URL, the rules, the headers and the query also take the right to manage the credential** ([who can do what](#who-can-do-what)). The name and the limits do not.
- **A change that would stop one of its operations from working is refused,** and names it. Change or remove that operation first.

It cannot change which credential the connection uses, nor how the key is sent (`--auth-type`, `--auth-header-name`). For that, make a second connection under another name, with all the settings and the operations (`rip connection operation list minimax --team quintel --json` prints them whole), and try a call. Then turn off the old one: `rip connection disable minimax --team quintel`. Its name is then free: `rip connection update <new> --name minimax --team quintel` gives it back, so whoever calls it by name goes on. Turning off cannot be undone, and its calls stop at once, so turn off or delete a team's connection only once the operator has agreed. `rip connection rm` deletes one for good and leaves its credential.

## Replace, limit or delete a key

```bash
rip credential rotate minimax --team quintel --secret-env MINIMAX_KEY       # every connection sends the new key from its next call
rip credential update minimax --team quintel --restrict --user simon --user alek
rip credential update minimax --team quintel --unrestrict
rip credential rm minimax --team quintel
```

- **`--restrict`** lets only the people you name with `--user` call through the key. The list replaces the one before. An empty list refuses everyone, the team's owner too.
- **`rm`** deletes the key for good. It is refused while any connection uses the key, a disabled one too: delete those first. A team's connection or key goes only once the operator has agreed.
- When someone who created a team's key leaves the team, the connections that use it are switched off.

## A Google service account

```bash
rip credential create --team quintel --name google --kind google_service_account \
  --key-file ./service-account.json --scope https://www.googleapis.com/auth/analytics.readonly
rip connection create --team quintel --name ga4 --credential google \
  --base-url https://analyticsdata.googleapis.com --allowed-paths 'POST /v1beta/properties/*:runReport'
```

Tokenrip trades the key file for short-lived tokens itself. The base URL has to be an `https` address on `googleapis.com`. Repeat `--scope` for more scopes. Rotating the key here does not end the old one: delete it in Google Cloud.

## Operations

An operation fixes the method, the path and what an agent may fill in. Every agent that may call the connection can run it, and an agent in a chat app sees it as a tool of its own. That is the only way a chat app reaches a connection. Its tool list may need a reconnect to show a new one.

```bash
rip connection operation add posthog --team quintel --name query \
  --title 'Query PostHog' --description 'Runs a HogQL query and returns the rows.' \
  --method POST --path /api/projects/434992/query/ \
  --input-schema '{"type":"object","properties":{"query":{"type":"string"}},"required":["query"]}' \
  --fixed-body '{"query":{"kind":"HogQLQuery"}}' --place query=/query/query --response /results

rip connection operation list posthog --team quintel
rip connection run posthog query --team quintel --input '{"query":"select count() from events"}'
```

- `--fixed-body` is the body that is always sent, `--place` says where an input goes in it, and `--response` picks the part of the answer to return. In a `GET` or a `DELETE`, inputs go in the query.
- **`--kind` says what the call does at the service, and you state it honestly:** `adds`, `modifies`, `publishes`, `destroys`, `widens` (gives more people access) or `sends`. Chat apps decide by it when to ask the person. None means that it only reads.
- An input may not be named like a secret (`token`, `password`). The key is the connection's part.
- `run` checks the input first and sends nothing when it is wrong. It prints `status` and `body`, and `status` is again the service's own.

`rip connection operation update` changes only what you name; `rm` removes it for every agent. The rest is in `rip connection operation add --help`.
