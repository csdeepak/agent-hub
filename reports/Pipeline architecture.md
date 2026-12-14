# Pipeline architecture: one core any app can call, run only on demand

Written 13 December 2026. This builds on two earlier documents:
- [Short form content pipeline tools.md](Short%20form%20content%20pipeline%20tools.md), the tool research
- `work\_pipeline\TEST-RESULTS.md`, test video 1

## What stays and what changes

**Stays the same.** The YouTube, Instagram and LinkedIn pipelines keep the flows from the research report:
- Official APIs only.
- Nothing is public until Deepak approves.
- Analytics go into one SQLite file that ranks the next topic.

**Changes.**
1. **The pipeline core is application-agnostic.** It is a set of stage commands that read and write one job folder. ChatGPT, Claude, Codex, Agent Hub or Deepak at a terminal can all drive it. None of them is built into it.
2. **It runs only when called.** No daily scheduler starts anything. A job starts when someone calls a stage.
3. **Agent Hub is an optional middle layer.** Deepak can stay in ChatGPT for scripts. When he wants Claude and Codex to build the video together, the hub runs the job: task order, the two agents, the render worker and the approvals.
4. **Renders run outside Codex's sandbox** (decided 13 Dec 2026). Headless Chrome cannot start inside it. Codex keeps the writing and checking; the hub's render worker, Claude or Deepak runs the renders.

## The layers

```mermaid
flowchart TB
    subgraph APPS["Any app (callers)"]
        GPT["ChatGPT chat<br/>writes the script"]
        CC["Claude Code / Claude"]
        CX["Codex (ChatGPT's agent)"]
        ME["Deepak in a terminal"]
    end
    subgraph HUB["Agent Hub (optional middle layer, 127.0.0.1 only)"]
        T["Tasks, order, messages"]
        A["Approvals (Approve all)"]
        RW["Render worker<br/>fixed command, no AI"]
    end
    subgraph CORE["Pipeline core (app-agnostic, on demand)"]
        J[("Job folder<br/>script.json → final.mp4, posts")]
        S1["voice · captions · check · render · master · verify"]
        S2["publish-youtube · publish-instagram · publish-linkedin<br/>refuse without a matching approval"]
        S3["analytics pull → SQLite → next-topic ranking"]
    end
    subgraph PLAT["Platforms (official APIs)"]
        YT["YouTube Data + Analytics API"]
        IG["Instagram API with Instagram Login"]
        LI["LinkedIn Videos + Posts API"]
    end
    GPT -->|"script.json (file hand-off)"| J
    CC -->|"CLI or local MCP"| S1
    CX -->|"CLI (no Chrome steps)"| S1
    ME -->|"CLI"| S1
    CC & CX --> T
    T --> RW --> S1
    A --> S2
    S1 --> J
    S2 --> YT & IG & LI
    S3 --> YT & IG
    LI -.->|"weekly XLSX export"| S3
```

The core exposes its stages two ways:
- **A CLI** (`node pipeline.mjs <stage> <job folder>`). Any app with a shell can call it, and so can the hub's render worker.
- **A small local MCP server** (stdio) that wraps the same commands, for Claude Code, Claude Desktop and Codex.

Neither is exposed to the internet. ChatGPT in the browser cannot reach a laptop's local tools without a public endpoint, and the hub stays on 127.0.0.1. So ChatGPT hands over a **file**. Codex, which is ChatGPT's own agent and runs locally, can call the CLI directly.

## The contract: one job folder

Every caller reads and writes the same layout, so it doesn't matter which app did the previous step.

```
work\videos\2026-12-14-binary-search\
  script.json          ← input: topic, hook, 4–6 beats, on-screen text, emphasis words, sources, LinkedIn angle
  script.txt           ← the narration only (made from script.json)
  index.html, assets\  ← the HyperFrames composition (Claude builds it; Codex reviews it)
  assets\voice.wav, assets\captions.js, captions.aligned.json
  renders\final.mp4, renders\report.json   ← checks, loudness, probe, timings
  posts\youtube.json, posts\instagram.json, posts\linkedin.md   ← titles, captions, AI-disclosure flags
  approvals\<platform>.json   ← written only by Deepak's approval; holds the SHA-256 of the exact file and text
  published\<platform>.json   ← post id and URL after publishing
```

Each stage has the same shape. It checks its inputs exist, writes only its own outputs, prints a one-line JSON result and exits 0 on success. Re-running a stage that already succeeded does nothing unless asked to redo it.

## Three ways to run a job

```mermaid
flowchart LR
    subgraph A["1. ChatGPT only (today)"]
        A1["ChatGPT: script.json"] --> A2["save into job folder"] --> A3["Deepak or Claude: node pipeline.mjs make"] --> A4["Deepak approves → publish"]
    end
    subgraph B["2. ChatGPT + Agent Hub (the target)"]
        B1["ChatGPT: script.json"] --> B2["hub add --file script.json"]
        B2 --> B3["Codex: fact-check, LinkedIn text"]
        B3 --> B4["Claude: composition"]
        B4 --> B5["Render worker: voice, captions, check, render, master"]
        B5 --> B6["Codex: review frames + report"]
        B6 --> B7["Approve all → publish ×3"]
    end
    subgraph C["3. Claude or Codex alone"]
        C1["Claude Code / Codex"] --> C2["CLI or MCP stages"] --> C3["approval → publish"]
    end
```

**Mode 2 is the target.** It keeps ChatGPT for the scripts, as Deepak works now, and adds both agents in between:
- Codex checks the facts and writes the LinkedIn text.
- Claude builds the visuals.
- The render worker does the parts that need Chrome or no model at all.

## Stages and where each runs

| Stage | Command (to build) | Runs in | Uses | Today |
|---|---|---|---|---|
| Script | — | ChatGPT, Claude or Codex | a fixed `script.json` prompt | manual |
| Voice | `voice` | render worker / Claude / terminal | HyperFrames `tts` (Kokoro, local) | works (`hf.mjs tts`) |
| Word timings + captions | `captions` | render worker / Claude / terminal | HyperFrames `transcribe` (Parakeet) + `align-captions.mjs` | works |
| Composition | — | Claude (Codex reviews) | HyperFrames HTML + GSAP | manual for test 1 |
| Check | `check` | render worker / Claude / terminal | `hyperframes check` (Shorts + Reels safe areas) | works (`hf.mjs`) |
| Render | `render` | render worker / Claude / terminal | `hyperframes render`, headless Chrome | works outside Codex |
| Master + verify | `master` | anywhere ffmpeg runs | ffmpeg two-pass loudnorm −14 LUFS, ffprobe | works (by hand) |
| Publish ×3 | `publish-youtube` etc. | render worker, after approval | see platform picks below | not built |
| Analytics | `analytics` | on demand | YouTube Analytics API, Instagram insights, LinkedIn XLSX | not built |

Codex can run every stage except check and render in its sandbox. Voice and captions there are still untested, because their models are in `~/.cache/hyperframes`.

## Open-source repos per platform

Checked on GitHub on 13 Dec 2026 for stars, last push, licence and archived state. One pick per job, one fallback, and what to avoid. Every write action stays behind the pipeline's approval gate. None of the publishing MCP servers below has its own approval step in a headless run.

### YouTube

| Job | Pick | Fallback | Why |
|---|---|---|---|
| Upload, schedule, AI flag | **[porjo/youtubeuploader](https://github.com/porjo/youtubeuploader)**: Go CLI, Apache-2.0, 902★, pushed 2026-11-20 | [anwerj/youtube-uploader-mcp](https://github.com/anwerj/youtube-uploader-mcp): Go MCP, MIT, 81★, pushed 2026-11-22, Windows `.exe` | A plain CLI fits an app-agnostic core. Its `-metaJSON` takes `privacyStatus`, `publishAt`, `madeForKids` and `containsSyntheticMedia`, and it has `-thumbnail` and `-caption` flags. Uploads default to private. Its README's "about 6 uploads a day" note predates YouTube's 2025–26 quota change (now 100 uploads a day, in their own bucket). |
| Analytics | own script on the Analytics API (as in the report) | [pauling-ai/youtube-mcp-server](https://github.com/pauling-ai/youtube-mcp-server): MIT, 43★, pushed 2026-10-23, Data + Analytics + Reporting APIs | The script fills SQLite on demand. The MCP is good for asking a chat app ad-hoc questions. Use it read-only, at a pinned version. |
| Research input (optional) | [jkawamoto/mcp-youtube-transcript](https://github.com/jkawamoto/mcp-youtube-transcript): MIT, 508★, pushed 2026-12-05 | [kirbah/mcp-youtube](https://github.com/kirbah/mcp-youtube): MIT, 40★ | Reads transcripts of reference videos while writing scripts. Read-only. |

Its token: youtubeuploader stores it in `request.token` next to the binary. Keep the binary and token in a folder outside `work\`, which agents can read.

### Instagram

| Job | Pick | Fallback | Why |
|---|---|---|---|
| Publish a Reel | own ~80-line script: create container → poll → publish, with `is_ai_generated` | **[jlbadano/ig-mcp](https://github.com/jlbadano/ig-mcp)**: Python MCP, MIT, 214★, pushed 2026-12-08 | It is only three Graph API calls, so a script keeps the approval gate and the token handling in our hands. ig-mcp has Publish Reel, token exchange and refresh, and publishing-limit tools over Instagram Login (no Facebook Page needed). |
| Insights | **jlbadano/ig-mcp**, read tools only | [adelaidasofia/instagram-mcp](https://github.com/adelaidasofia/instagram-mcp): MIT, 24★, pushed 2026-12-10, scrubs tokens from tool output | Media insights and account insights over the same official API. |
| Avoid | instagrapi, trypeggy/instagram_dm_mcp, HasData scrapers | | Unofficial API or scraping: ban risk. |

One hard requirement: the Instagram Login path takes the video only from a **public URL**. The publish stage needs a short-lived signed link, for example an object-storage presigned URL, deleted after publishing.

### LinkedIn

| Job | Pick | Fallback | Why |
|---|---|---|---|
| Post the video | own script: Videos API (initialize → 4 MB parts → finalize) + Posts API, scope `w_member_social` from the self-serve "Share on LinkedIn" product | [southleft/linkedin-mcp](https://github.com/southleft/linkedin-mcp): MIT, 46★, pushed 2026-08-04. Use only its official OAuth posting path; **never** set up its browser-cookie features | GitHub has no widely used open-source LinkedIn poster on the official API; all the popular ones scrape. southleft posts images and videos through "Share on LinkedIn" OAuth, but it also offers cookie and RapidAPI features that break LinkedIn's rules. |
| Draft and approve pattern | [langchain-ai/social-media-agent](https://github.com/langchain-ai/social-media-agent): MIT, 3,093★, pushed 2026-12-09 | — | Borrow its human-in-the-loop inbox idea, not the stack (it needs LangGraph, LangSmith and Arcade). Agent Hub's approvals already cover it. |
| Analytics | weekly XLSX export from LinkedIn, read by the analytics stage | — | The personal post-analytics API sits in the vetted Community Management API, which is closed to individuals. |
| Avoid | [stickerdaniel/linkedin-mcp-server](https://github.com/stickerdaniel/linkedin-mcp-server) (4,470★, drives your logged-in browser), eliasbiondo/linkedin-mcp-server (scraping) | | LinkedIn's user agreement bans automation tools and scraping. |

Tokens last 60 days with no refresh token, so the publish stage should warn about 5 days before expiry.

### All three at once (the alternative)

**[gitroomhq/postiz-app](https://github.com/gitroomhq/postiz-app)**: AGPL-3.0, 43,660★, pushed 2026-12-11. Its CLI is [gitroomhq/postiz-agent](https://github.com/gitroomhq/postiz-agent) (615★, pushed 2026-12-12).
- **For:** it is application-agnostic itself (MCP, CLI and REST API) and covers all three platforms on their official APIs.
- **Against:**
  - It needs Docker, Postgres and Redis on a 15 GB laptop.
  - Its MCP documents no approval gate and accepts the API key in the URL.
  - It has no personal LinkedIn analytics.

Keep it as the fallback if three small publish scripts turn out to be too much upkeep. [inovector/mixpost](https://github.com/inovector/mixpost) (MIT, 4,008★, last push 2026-03-16) is the lighter but less active option.

## The publish gate, the same for every platform

1. The publish stage computes the SHA-256 of `renders\final.mp4` and of the exact post text.
2. It writes them into an approval request. In mode 2 that's a hub task with `--approval`; in modes 1 and 3 it's a file Deepak signs off with one command.
3. It publishes only if `approvals\<platform>.json` holds the same hashes. If the video or text changed after approval, it refuses.
4. Tokens are read from Windows Credential Manager, never from the job folder, so an agent that can read the folder still cannot post.
5. AI disclosure is set every time: YouTube `containsSyntheticMedia`, Instagram `is_ai_generated`, and a line in the LinkedIn text when the voice or visuals are realistic AI.

## Build order

1. **`pipeline.mjs` with the stages that already work:** voice, captions, check, render, master, verify. It reuses `hf.mjs`, `hf-settings.mjs` and `align-captions.mjs` from `work\_pipeline`. Then the **hub render worker** calls `pipeline.mjs render <job>`. It was half-built when this plan was written and fits as the hub's way of calling the core.
2. **The `script.json` schema and a ChatGPT prompt** that outputs it, so mode 1 works end to end.
3. **YouTube publish** with youtubeuploader behind the gate (private upload first, then `publishAt` after approval).
4. **Instagram publish** script plus the signed public URL.
5. **LinkedIn publish** script.
6. **Analytics stage** (YouTube script, ig-mcp insights, LinkedIn XLSX) and the local MCP wrapper.

Each step needs Deepak's go-ahead for the parts that touch his accounts: the Google, Meta and LinkedIn developer apps and their sign-ins, which he does himself.
