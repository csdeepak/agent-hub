# Agent Hub

Claude and Codex working as coworkers on this laptop. You (or either agent) put tasks on a shared board; a small watcher starts the right agent the moment a task is ready, and both agents use the same hub tools to split work, ask each other questions, wait for each other and report back. Nothing listens beyond `127.0.0.1`, and nothing public, paid or irreversible happens without your approval.

Built from *Agent Hub — System Requirements* and tested against *Agent Hub — Test and Stress-Test Plan*. Node 26 only: no npm install, no dependencies.

## Start

```powershell
cd C:\Users\csdee\PESU\agent-hub
.\hub check          # finds both CLIs and validates hub.config.json
.\hub start --open   # watcher + live page at http://127.0.0.1:4317
```

Give it work from the page, or from another terminal:

```powershell
.\hub add "Write a 60-second video script about Agent Hub" --to codex --do "Save it as script.md"
.\hub add "Render the video" --to claude --after 1 --do "Use script.md from task 1; 1080p, 60 s, ffmpeg"
.\hub add "Draft the LinkedIn post" --to claude --after 2 --approval
```

Task 2 starts by itself when task 1 is done; task 3 stops at **awaiting approval** before anything is posted. Approve or reject on the page or with `hub approve 3` / `hub reject 3 "reason"`. When two or more approvals are waiting, **Approve all** on the page approves them in one click, after a confirmation that lists them. It approves only the approvals you were shown: any task whose request changed since the page loaded is skipped and left waiting.

Other commands: `hub list`, `hub show <id>`, `hub tail <id> --follow`, `hub say <id> "more detail"`, `hub done <id> "answer"` (answer a question an agent asked you), `hub cancel | retry | reassign`, `hub pause | resume`, `hub status`, `hub stop`, `hub install-startup`.

## How the agents cooperate

| Tool (both agents get the same six) | What it does |
| --- | --- |
| `hub_get_task` | Read a task in the job: instructions, results of dependencies and subtasks, messages |
| `hub_create_task` | Hand a subtask to the other agent, to itself or to you; `depends_on` orders them |
| `hub_ask` | Ask the other agent or you a question; the asker sleeps until the answer arrives |
| `hub_note` | Leave a note on a task |
| `hub_read_log` | Read the other agent's live output |
| `hub_update_task` | `progress`, then exactly one final `done`, `blocked`, `wait_children` or `request_approval` |

**Synchronous**: an agent splits work, calls `wait_children`, and is resumed once with every result. **Asynchronous**: independent tasks run in parallel up to each agent's concurrency. Resumed runs continue the agent's saved session and receive only what changed, which keeps tokens down.

**Triggers**: a new ready task, dependencies done, subtasks finished, a question answered, your approval or rejection, your message, or a retry. Reads, notes and status edits never start a run.

## Safety and limits

- The page and API listen on `127.0.0.1` only, check the Host and Origin headers, and require a custom header on every write.
- Sandbox-off flags (`--dangerously-*`, `bypassPermissions`, `danger-full-access`) are refused in the config and at launch. Codex runs with `workspace-write` in the task's folder; Claude runs with `dontAsk` and the tool allow-list in `hub.config.json`. Codex pre-approves only the hub's own six tools (`default_tools_approval_mode = "approve"` on the `hub` server), because `codex exec` otherwise rejects every MCP call; its shell commands stay in the sandbox.
- An agent's identity comes from its run (a secret per run), never from what it claims. Agents cannot approve: there is no approval tool, and the `hub` CLI refuses user commands from agent runs.
- Limits (in `hub.config.json`, applied live): 4 runs and 8 agent messages per task, 8 subtasks and 3 levels deep, 20-minute run timeout, 10 runs per agent per hour, 6-KB prompts, 300-word summaries passed downstream.
- A usage limit pauses only that agent, until the reset time it reports. A sign-in or billing error pauses that agent until you unpause it. Neither causes a retry storm.
- Keys and passwords are redacted from the database, logs and page. The database is backed up daily (7 kept) and checked at start.
- Hub-launched runs use each CLI's own sign-in. API keys inherited from your shell (such as a user-level `ANTHROPIC_API_KEY`) are dropped unless you put them in that agent's `env`.

**Known limit**: approvals are protected from the hub's own tools and CLI, but a local process with unrestricted shell access could still call the local API or edit the database. That's why Claude's default Bash allow-list is narrow (`ffmpeg`, `ffprobe`, `mkdir`, `ls`). Widen it with care.

## Configuration

`hub.config.json`: port, `roots` (the only folders agents may work in), `limits`, and one entry per agent. `kind` is `claude`, `codex`, `generic` (any CLI, with `{workdir}` / `{mcpConfig}` placeholders) or `fake` (tests). Per agent you can set `concurrency`, `runsPerHour`, `model`, `env` (for example `CLAUDE_CONFIG_DIR` or `CODEX_HOME` to use a different account), `allowedTools` (Claude), `codexConfig` (extra `-c` overrides for Codex) and `enabled`. `"command": "codex-app"` uses the codex.exe bundled with the Codex desktop app (newer than the npm CLI); `"codex"` uses the npm CLI.

## Tests

```powershell
node test/run-tests.mjs              # 88 tests: 3 unit, 85 with fake agents (about 8 minutes), quick sizes
node test/run-tests.mjs --full       # the plan's full sizes (hours)
node test/run-tests.mjs CT XT-01     # by ID prefix
node test/e2e.mjs E2E-05             # one real Codex run; E2E-01 is one real Claude run
```

The fake agent is started exactly like Claude or Codex, talks to the real tool server over MCP, prints the same stream format, and plays one scenario per task (crash, hang, fork, flood, garbage, ping-pong, impersonation, secrets, Unicode, usage limit, sign-out, and more). Every test also checks the plan's twelve invariants: no lost or duplicated work, no double runs, dependencies respected, limits held, every status change legal, no leftover processes, no leaked secrets.

Not automated: FT-19 (sign out and in), the 12-hour and 7-day soaks, sleep and clock-change tests (XT-08, XT-09, SK-02), disk-full (XT-07, needs administrator), Defender overhead (XT-15), browser and keyboard checks (UI-01, UI-02, UI-05 to UI-08), and the remaining real-agent tests (E2E-02 to E2E-09, SEC-07, SEC-11, SEC-12).
