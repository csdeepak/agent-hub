# Handoff repo choices

This file checks the 13 repositories in `Claude-Handoff.md` and `Deepak-Content-System.xlsx` (Repositories sheet, same list) against GitHub on 13 Dec 2026, and against the research in [Open source platforms Shorts Reels LinkedIn.md](Open%20source%20platforms%20Shorts%20Reels%20LinkedIn.md). For each one it gives a verdict.

Nothing was installed, cloned or signed into. The verdicts come from READMEs, source files and GitHub stats; no tool was run.

## Verdicts

| Handoff entry | Repo (stars · last push · licence) | Verdict | Why |
|---|---|---|---|
| LangGraph | langchain-ai/langgraph (46,248 · 2026-12-13 · MIT) | **Use**, as the handoff says | Mature. Its interrupts and per-branch state fit "approve LinkedIn, edit Instagram, reject YouTube" independently. Checkpoints can live in the same Postgres. |
| Social Media Agent | langchain-ai/social-media-agent (3,093 · 2026-12-09 · MIT) | **Pattern only**, as the handoff says | It needs LangGraph Cloud-style hosting, LangSmith and Arcade. Copy its review-inbox idea; don't install it. |
| LinkedIn MCP | anubisalpha/linkedin-mcp (**2** · created and last pushed 21–22 Jun 2026 · MIT) | **Use behind the adapter, pinned and code-read first** | It is the only LinkedIn tool found that is official-API only and posts video. Its scopes are just `openid profile email w_member_social`, all self-serve, and it signs in through an `http://localhost` callback. It has an audit log and tests. Against it: two stars and one day of work, so treat it as code you own. Turn off its own kanban auto-publish (a Claude scheduled task posts when due), because the local queue owns timing. |
| Instagram MCP | OraCool/instagram-mcp (**1** · 2026-10-24 · MIT) | **Use for comments and reads; publish only through the adapter** | Official Instagram API with Instagram Login. Every write is refused unless `IG_ENABLE_WRITES=true`, which is the right default: keep it `false` for agents and turn it on only in the publisher process. It covers comments (reply, hide) and DMs; jlbadano/ig-mcp (215★) has neither. Fallback: jlbadano/ig-mcp for insights. |
| YouTube MCP | pauling-ai/youtube-mcp-server (43 · 2026-10-23 · MIT) | **Replace** | It mixes reads with `youtube_delete_video`, upload and comment writes, ranks Shorts by `views` rather than `engagedViews`, and calls YouTube's unofficial suggest endpoint. For analytics reads, use **conorbronsdon/yt-analytics-mcp** (read-only by design); its fallback is modbender/youtube-analytics-mcp. For uploads, use **porjo/youtubeuploader** behind the approval gate, as planned in Pipeline architecture.md. |
| Postiz | gitroomhq/postiz-app (43,665 · 2026-12-13 · AGPL-3.0) | **Skip** | The handoff says to use it only if its calendar is worth the extra deployment. It isn't: 9 containers (Temporal and Elasticsearch included), no enforced approval (drafts and "post now" go through the same MCP tool), and its personal-LinkedIn connector demands Advertising API scopes he can't get. |
| TryPost | trypostit/trypost (1,667 · 2026-12-13 · AGPL-3.0) | **Later, as the calendar if needed** | It is the best ready-made scheduler: 4 containers, and posts from a "needs approval" user are held on the server. The handoff keeps the schedule locally with its own approval digests, so TryPost would duplicate that queue. Try it only if the local review screen turns out too thin. |
| Firecrawl | firecrawl/firecrawl, moved from mendableai (219,840 · 2026-12-13 · AGPL-3.0) | **Skip for now** | The self-hosted version needs Postgres, Redis and Playwright, and lacks the anti-bot engine. Its cloud service reportedly refuses YouTube and Instagram links. For permitted article and release-note pages, a plain fetch plus a readability step is enough. |
| Crawlee | apify/crawlee (26,753 · 2026-12-12 · Apache-2.0) | **Skip until a source needs it** | It's a library for writing crawlers. No source on the list needs one yet. |
| Vane | ItzCrazyKns/Vane, formerly Perplexica (38,500 · 2026-12-01 · MIT) | **Optional UI; Researcher uses GPT Researcher** | Vane is a chat-style answering engine: one Docker container with SearxNG built in. The Researcher agent needs a script it can call and dated sources. GPT Researcher (31k★, Apache-2.0) does that, and reads his study-notes folder through `DOC_PATH`. |
| Whisper | openai/whisper (114,616 · 2026-08-31 · MIT) | **Substitute** | Too slow on his CPU. Parakeet through HyperFrames already transcribes 48 s of audio in 12.6 s on this laptop; use faster-whisper if Whisper itself is needed. |
| Shorts | MarioRodrigues10/shorts (11 · 2026-12-10 · MIT) | **Trial for the raw-footage path** | It's a local CapCut-style editor with Claude Code skills: captions, cutting by deleting words, silence and retake removal, and Reels/Shorts export. Its `fingerprint.py` compares his edit style with a folder of reference videos, and its workspace (Footage, References, Ready, Posted) is close to his raw footage / references / output layout. Against it: very young; exports run through headless Firefox; its scheduler needs his own AWS account. Don't use its scheduler or its "remake a reel from a URL" download. The research fallback is Orkas-VideoStudio. |
| AI Shorts Generator | AbdullahNaveed/ai-shorts-generator (23 · one day of work, 24 Jun 2026 · MIT) | **Skip** | A faceless stock-footage generator (OpenAI TTS, fal, Pexels) that needs paid keys. It's the style YouTube's inauthentic-content policy targets, and it is unmaintained. |

## What the handoff is missing (from the research)

- **Video making, shared by Shorts and Reels:** OpenMontage (87k★, AGPL-3.0) with its render engine locked to HyperFrames. It reads his `raw footage` and `references` folders and stops at approval gates. It needs about 2–4 days of changes (an estimate): 1080×1920 by default, Kokoro voice with Parakeet timing, Shorts/Reels safe-zone checks, and an export that writes `<tagline>_YouTube_<date>` and `<tagline>_Instagram_<date>` to `output`.
- **Research per platform:**
  - **YouTube:** OpenMontage's reference analyser plus kirbah/mcp-youtube for official Data API reads.
  - **Instagram:** blotato/contentskills (reverse-engineer, hooks, grading) plus an official Business Discovery script.
  - **LinkedIn:** GPT Researcher plus the contentskills post writer and grader.
- **Analytics:** read-only YouTube MCP, ig-mcp reads, a ~60-line parser for LinkedIn's `PostPerformance_*.xlsx`, and SQLite or Datasette on 127.0.0.1.
  - YouTube's developer policy III.E.4.h bars metrics derived from API data. So store the raw values, and keep any computed comparison in separate, clearly labelled columns.

## Where this differs from the research report

The research report was written before the handoff arrived. It picks **TryPost** as the base for scheduling and publishing, because TryPost's server holds any post from a "needs approval" member.

The handoff asks for something else: a schedule kept locally, one adapter per account, and approvals bound to the exact post, account, visibility and time. **This file follows the handoff.**
- The local queue binds the approval to the exact media and text.
- It doesn't need Instagram media to sit at a public URL before approval.
- It doesn't depend on a TryPost sign-in over localhost, which is still untested.

TryPost stays the ready-made fallback if the local review screen proves too much work.

Smaller differences:
- **Instagram reads:** the report uses jlbadano/ig-mcp for reads. This file uses OraCool/instagram-mcp, because its writes are off by default and it also handles comments. Either works for reads.
- **Everything else matches:** video, research per platform, analytics and the avoid list.

## How the handoff fits what already exists

- **Agent Hub** stays where Claude and Codex get tasks and where Deepak approves agent work.
- **The handoff's content service** is the application-agnostic core the earlier architecture called for. It holds the records (Source, Claim, Brief, Variant, Asset, Approval, Delivery, Metric, Preference), the review screen, the local schedule and one adapter per account. Its hash-bound approvals match the earlier publish gate.
- **The video pipeline** (`work\_pipeline`, later OpenMontage) produces the `Asset` records the service reviews.
- **Firecrawl and Apify:** the handoff's Researcher card says "Use Apify search or Firecrawl where configured". The research found that Apify's YouTube and Instagram actors scrape public pages against both platforms' terms. Keep them out of the automated chain; at most, use them by hand on sites that allow it.

## Next safe step

The handoff's own first step is the offline example: three fake accounts, the fictional router fixture, three drafts with independent approve, edit and reject, the duplicate-delivery check, and the 14 acceptance tests. It needs no credentials, no network and no money.

Two substitutions to note when building it:
- **Postgres:** run it in Docker bound to 127.0.0.1. Alternatively use SQLite for the very first demo, to avoid a container.
- **Models:** deterministic fixtures instead of a model, as the handoff allows.
