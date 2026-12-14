# Open-source platforms for content research and analysis: YouTube Shorts, Instagram Reels and LinkedIn (as of 13 December 2026)

Method: repo stats (stars, last push, licence, archived flag, size) come from `gh api repos/OWNER/REPO` on 13 Dec 2026. Feature claims come from READMEs and source files read through the GitHub API, and from official docs and terms fetched the same day. Nothing was installed, run or signed into. This extends, and does not repeat, `Short form content pipeline tools/analytics.md` §6, `end_to_end_generators.md`, `mcp_servers.md` and `reports/Pipeline architecture.md`. MCP servers already catalogued there (pauling-ai, kirbah and ZubeidHendricks YouTube MCPs, the jkawamoto and kimtaeyoon83 transcript MCPs, ig-mcp) are only cross-referenced.

His machine: Windows 11 Home, Ryzen 5 8640HS, Radeon 760M iGPU (no CUDA), 15 GB RAM, Docker Desktop + WSL2. "Fits" judgements below are made against that machine.

## Q1. Which open-source tools analyse a reference Short or Reel (transcript, 3-second hook, pacing and scene cuts, on-screen text, style) and turn it into a plan for an original video? Which work from his `references\` folder?

### Takeaway
OpenMontage's `video_analyzer.py` is the most complete open-source reference analyser. It runs locally on CPU with no API keys (2 GB RAM profile) and takes a YouTube, Shorts, Instagram or TikTok URL or a local file. It computes transcript, scene cuts, cuts per minute, words per minute, motion and audio energy, then leaves hook reading, on-screen text and style to the driving agent's own vision. It does no OCR. Its README feature turns that brief into 2–3 differentiated concepts. Two lighter, file-first options fit a `references\` folder well: blotato/contentskills' `reverse-engineer` skill (705★) and watch-mcp (31★, MCP, untested on Windows). The Gemini API is the only official way to "watch" a public YouTube Short without downloading it. Reels have no official equivalent, so a Reel has to exist as a local file. Dedicated "virality analysers" are tiny projects (0–7★). The most honest of them, AlphaaCode/reels-analyzer, calibrates its score against your own reach.

### Cited Findings
**OpenMontage (read from source)**
- Repo stats: OpenMontageInc/OpenMontage has 87,251★, last push 2026-12-11, AGPL-3.0, not archived, 78,450 KB. — [GitHub](https://github.com/OpenMontageInc/OpenMontage)
- `tools/analysis/` contains:
  - video_analyzer.py (32.9 KB), video_downloader.py and transcript_fetcher.py
  - scene_detect.py, frame_sampler.py, audio_energy.py
  - video_understand.py, visual_qa.py, face_tracker.py, transcriber.py
  - cloud speech-to-text wrappers (Azure, DashScope, Mistral)
  
  — [tools/analysis](https://github.com/OpenMontageInc/OpenMontage/tree/main/tools/analysis)
- video_analyzer.py docstring: "Runs entirely locally with zero API keys: yt-dlp for download, youtube-transcript-api for captions, PySceneDetect/FFmpeg for scene detection, FFmpeg for frame extraction, and faster-whisper for transcription. The agent's own vision model analyzes extracted keyframes".
  - The `source` input is "Video file path or URL (YouTube, Shorts, Instagram, TikTok)".
  - Depths: `transcript_only`; `standard`, which adds scene detection, keyframes and audio energy; and `deep`, which adds intra-scene sampling and style. Keyframes default to 20, with a maximum of 50.
  - Resource profile: 2 CPU cores, 2,048 MB RAM, 0 VRAM, 3,000 MB disk.
  - Writes `video_analysis_brief.json` and `keyframes/`. Status: BETA.
  
  — [video_analyzer.py](https://github.com/OpenMontageInc/OpenMontage/blob/main/tools/analysis/video_analyzer.py)
- What the code computes:
  - yt-dlp metadata: title, duration, uploader, upload_date, view_count, like_count, description
  - transcript segments with timestamps
  - scenes, using PySceneDetect's "content" method with a 0.5 s minimum scene length
  - `pacing_profile`: average, shortest and longest scene, `cuts_per_minute`, `pacing_style`
  - `motion_type` per scene, `words_per_minute` and an audio-energy profile

  These fields are left empty "for the agent to fill via vision": scene `description`, `visual_type`, `delivery_style`, colour palette, `key_elements_to_replicate` and `creative_differentiation_seeds`. A local path is accepted, and the file stem becomes the title. — [video_analyzer.py](https://github.com/OpenMontageInc/OpenMontage/blob/main/tools/analysis/video_analyzer.py)
- video_downloader.py downloads from "YouTube, Shorts, Instagram Reels, ..." through yt-dlp and warns "Without Deno, YouTube downloads may fail". The analyser caps downloads at 720p. transcript_fetcher.py wraps youtube-transcript-api ("Instant, free, no API key needed. Falls back to yt-dlp subtitle download"). — [video_downloader.py](https://github.com/OpenMontageInc/OpenMontage/blob/main/tools/analysis/video_downloader.py); [transcript_fetcher.py](https://github.com/OpenMontageInc/OpenMontage/blob/main/tools/analysis/transcript_fetcher.py)
- video_understand.py uses CLIP, BLIP-2 or LLaVA through transformers and torch. Its runtime is `LOCAL_GPU` and its status is EXPERIMENTAL. — [video_understand.py](https://github.com/OpenMontageInc/OpenMontage/blob/main/tools/analysis/video_understand.py)
- README, "Start From A Video You Already Love":
  - Input: "YouTube video, Short, Reel, TikTok, or local clip". The output is "2-3 differentiated concepts, an honest tool path, cost estimates, and a sample".
  - What it keeps: "pacing, hook style, structure, tone". What it changes: "topic, visual treatment, angle, narration approach".
  - Example prompt: "Analyze this Reel and give me 3 original variants".
  
  — [README](https://github.com/OpenMontageInc/OpenMontage#start-from-a-video-you-already-love)
- The repo ships AGENTS.md, CLAUDE.md, CODEX.md and AGENT_GUIDE.md, so Claude Code and Codex drive it directly. — [GitHub](https://github.com/OpenMontageInc/OpenMontage)

**Other analysers**
- **blotato/contentskills**: 705★, MIT, last push 2026-12-12, 62.7 MB.
  - Setup:
    - Runs locally on `http://localhost:3000` with "no account to create". "You do not set up Supabase, Redis or Docker."
    - Needs Node 22+, FFmpeg and uv, about 2.5 GB (lite install about 1 GB).
    - Officially supports Claude Code, ChatGPT desktop, Codex, Cursor, Gemini CLI and Copilot.
  - The `reverse-engineer` skill:
    - Takes a reference apart "frame by frame - the hook (what the first 3 seconds show, say and do) and the style (colours, type, captions, layouts, graphics, transitions, sound, pace)". It works "from what is on the screen and in the sound, never from the caption, the title".
    - It prefers a dropped file ("the file is safer"). It uses yt-dlp only for public links, and "A link that needs a login fails: do not borrow the user's browser login, do not try another downloader".
    - When driving the user's browser, it samples "5 frames a second for the first 3 seconds and 2 a second after".
  
  — [README](https://github.com/blotato/contentskills); [reverse-engineer SKILL.md](https://github.com/blotato/contentskills/blob/main/skills/reverse-engineer/SKILL.md)
- **watch-mcp (Takinggg)**: 31★, MIT, last push 2026-10-18, npm `watch-mcp`.
  - What it does: give the agent a local MP4, MOV, MKV or WebM path and it returns timestamped storyboards (16 keyframes per image, picked where the picture changes) plus a local Whisper transcript (`base` model, 148 MB, off Apple Silicon). It adds `zoom` (up to 48 consecutive frames) and `frame` (one full-resolution still with crop, "For small on-screen text").
  - Requirements: Node 20+ with ffmpeg bundled. No API key, "Videos never leave your machine", no telemetry.
  - Install: `npx -y watch-mcp install` writes config for Claude Code, Codex, Claude Desktop and Cursor.
  - Caveat: "Tested on macOS 26 with Apple Silicon only ... Linux, Windows and Intel Macs should work ... but have not been tried yet; neither have Codex". It also notes that Claude's API takes images and PDFs, with "no video or audio content block".
  
  — [GitHub](https://github.com/Takinggg/watch-mcp)
- **AlphaaCode/reels-analyzer**: 7★, MIT, last push 2026-11-06.
  - Install: an unsigned per-user Windows installer that bundles its own server and ffmpeg, or Node 20+ from source.
  - Measurements: ffmpeg measures cuts, cuts per minute, EBU R128 loudness against −14 LUFS, silences, and "hook-window frames" (three thumbnails from the first 3 s, plus the cuts inside that window).
  - Models: bring your own OpenAI-compatible vision endpoint (local Ollama, OpenRouter `:free`, NVIDIA NIM), or Gemini's free tier ("Watches the actual video with audio; the uploaded file is deleted right after"), or no model at all (heuristics).
  - Score weights: hook 25%, pacing 20%, visual 15%, trending 15%, CTA 15%, rewatch 10%.
  - Calibration: a Spearman backtest (permutation p-values, Benjamini-Hochberg, minimum sample size, 14-day maturity) against your own reels' real stats in a local `public/ig-cache/profile.json`, which "The app does not fetch ... for you". CLI scripts: `tools/check.mjs`, `scripts/backfill.mjs`, `scripts/learn-eval.mjs`.
  
  — [GitHub](https://github.com/AlphaaCode/reels-analyzer)
- **byjlw/video-analyzer**: 1,632★, Apache-2.0, last push 2026-04-19. It sends OpenCV keyframes to a vision model (default Ollama `llama3.2-vision`) together with a Whisper transcript and returns a description. The CLI is `video-analyzer video.mp4`, or OpenRouter via `--client openai_api`. Local requirements: "At least 16GB RAM (32GB recommended)" and "GPU at least 12GB of VRAM". It reports no hook or pacing metrics. — [GitHub](https://github.com/byjlw/video-analyzer)
- **Smaller projects**:
  - Sehrish64/reel-hook-analyzer (0★, MIT) uses pure Python and ffmpeg to score hook, pacing (cuts per 10 s) and audio energy.
  - Chaitu328/youtube-shorts-agent (0★, MIT) is a Gemini script writer with a hook scorer.
  - vidlizer (4★, MIT) feeds frames to an Ollama, LM Studio or OpenRouter vision model.
  
  — [reel-hook-analyzer](https://github.com/Sehrish64/reel-hook-analyzer); [youtube-shorts-agent](https://github.com/Chaitu328/youtube-shorts-agent); [vidlizer PyPI](https://pypi.org/project/vidlizer/)
- **bradautomates/head-of-content**: 347★, MIT, last push 2026-01-23. It is six Claude Cowork `.skill` files: x-, instagram-, youtube- and tiktok-research, video-content-analyzer, and content-planner.
  - Requirements: macOS, a Claude Max plan, Claude Desktop and Python 3.8+.
  - Data sources: Instagram data comes from Apify scrapers (`apify/instagram-scraper`). YouTube outliers and transcripts come from TubeLab's paid API ("~$29/month" for higher limits). Gemini extracts "hooks, patterns, and structure".
  - The README links are affiliate links.
  
  — [GitHub](https://github.com/bradautomates/head-of-content)
- **Clip extractors with Gemini virality scoring** (these cut long videos; they do not analyse references): aminedrif/ai-shorts-generator, pranav256/Hooky-engine (1★) and fralapo/clippyme. — [ai-shorts-generator](https://github.com/aminedrif/ai-shorts-generator); [Hooky-engine](https://github.com/pranav256/Hooky-engine); [clippyme](https://github.com/fralapo/clippyme)
- **Building blocks**: PySceneDetect (5,818★, BSD-3-Clause, last push 2026-12-05), yt-dlp (215,044★, Unlicense, last push 2026-12-13) and youtube-transcript-api (8,706★, MIT, last push 2026-12-03). — [PySceneDetect](https://github.com/Breakthrough/PySceneDetect); [yt-dlp](https://github.com/yt-dlp/yt-dlp); [youtube-transcript-api](https://github.com/jdepoix/youtube-transcript-api)
- **youtube-transcript-api**: "YouTube has started blocking most IPs that are known to belong to cloud providers", which raises `RequestBlocked` or `IpBlocked`. The README recommends residential proxies, through an affiliate link. — [README](https://github.com/jdepoix/youtube-transcript-api#working-around-ip-bans-requestblocked-or-ipblocked-exception)
- **yt-dlp on Instagram**: contentskills' README says "Links that need a sign-in (most Instagram and TikTok links) fail even with it: save the video and drop the file instead." — [contentskills README](https://github.com/blotato/contentskills)

**Gemini API (official "watch" route)**
- **YouTube URLs**: you can pass a YouTube URL directly, but "You can only upload public videos (not private or unlisted videos)". "The YouTube URL feature is in preview and is available at no charge". The free tier "can't upload more than 8 hours of YouTube video per day".
- **Sampling and cost**: 1 FPS by default. About 100 tokens/s at low media resolution: 66 tokens per frame (258 at high resolution) plus 32 tokens/s for audio.
- **File uploads**: the File API takes 2 GB on the free tier and 20 GB on paid. — [Gemini video understanding](https://aistudio.google.com/docs/video-understanding)
- **Free-tier data use**: on unpaid services, "Google uses the content you submit ... to provide, improve, and develop" products, and "human reviewers may read, annotate, and process your API input and output". The terms say "Do not submit sensitive, confidential, or personal information to the Unpaid Services". Paid services are not used for product improvement. Users must be 18 or older. The terms are effective March 23, 2026. — [Gemini API terms](https://aistudio.google.com/docs/terms)

### Inferences
- **Folder fit:**
  - OpenMontage's analyser, watch-mcp, contentskills `reverse-engineer`, byjlw/video-analyzer and reels-analyzer all accept a local file. So an agent can loop over `references\*.mp4` and write one brief per file next to the video folder.
  - None of them reads a whole folder in one call.
  - reels-analyzer and contentskills `quality-check` can also be pointed at `output\<tagline>_Instagram_<date>.mp4` before approval.
- **On-screen text** is handled only through a vision model. That means Claude reading keyframes or storyboards (OpenMontage, watch-mcp `frame` with crop, contentskills), or Gemini. No tool runs OCR.
- **Hook-in-3-seconds** is explicit in contentskills (5 fps for the first 3 s), reels-analyzer (three hook-window thumbnails plus cuts in that window) and Gemini (whole video with audio). OpenMontage gives scene boundaries and a transcript, so the agent has to read the first 3 s itself.
- **On his laptop:** OpenMontage analysis (2 GB, CPU, faster-whisper `base`), watch-mcp and contentskills run comfortably. byjlw local mode and OpenMontage's `video_understand` (GPU, transformers) do not fit, so route vision to Claude or Gemini instead.
- **Privacy:** don't send unpublished raw footage to Gemini's free tier, because of the training and human-review clause. Public reference Shorts by URL are fine.
- **Terms:** every downloader route (yt-dlp, transcript scrapers) is outside YouTube and Meta terms (see Q3). The cleanest YouTube route is Gemini with the URL: a Google API on a public video, with no file saved. For Reels, the honest options are "he saves a reference he can legally view" or "he screen-records it", which is a manual personal step. The automation then works only on the local file.
- **Scores need checking:** treat any virality score as unvalidated until it is checked against his own analytics. reels-analyzer's built-in calibration is the right pattern to copy into the pipeline's SQLite.

### Gaps
- I did not verify that OpenMontage's analysis tools, contentskills or watch-mcp run on Windows 11. watch-mcp explicitly says Windows is untried.
- I found no independent evaluation showing that any hook or virality score predicts Shorts or Reels performance.
- Whether OpenMontage's research and proposal stages work cleanly in Codex (as opposed to Claude Code) was not tested.
- No open-source tool extracts on-screen text with OCR as a separate step. If that matters, it would be a custom add-on (for example PaddleOCR over keyframes). I did not research this.

## Q2. Which open-source research agents fit script research from his study notes and the web? How heavy are they, and can Claude Code or Codex drive them?

### Takeaway
GPT Researcher is the best fit. It is Apache-2.0 with 31k★ and active. It does web plus local-folder research (`DOC_PATH` with PDF, Markdown, Word and PowerPoint) and installs as a Claude Skill or a pip package without Docker. Its default models cost about $0.08 and a minute per report. Local Deep Research (MIT, active) is the fallback because it ships a stdio MCP server and installs with pip on Windows, though it wants SearXNG and a model endpoint. Open Notebook (MIT, 42.8k★) is the best study-notes library (an open NotebookLM), but it needs Docker and SurrealDB. STORM is stale and LangChain's open_deep_research is archived.

### Cited Findings
- **GPT Researcher (assafelovic/gpt-researcher)**: 31,162★, Apache-2.0 per the GitHub API, last push 2026-11-28, 59 MB.
  - Describes itself as "the first open deep research agent designed for both web and local research".
  - Install routes: a Claude Skill (`npx skills add assafelovic/gpt-researcher`), the pip package `gpt-researcher`, a web UI on localhost:8000, or Docker Compose (:8000 plus a React UI on :3000).
  - Search: the default retriever is Tavily (`TAVILY_API_KEY`). OpenAI-compatible endpoints are supported.
  - Cost and time: "About $0.08 and a minute per research report", while deep research takes about 7–12 min and costs about $1.30.
  - Local docs: set `DOC_PATH` to a folder of "PDF, plain text, CSV, Excel, Markdown, PowerPoint, and Word documents" and use `report_source="local"`.
  - It works as an MCP client (`RETRIEVER=tavily,mcp`).
  
  — [GitHub](https://github.com/assafelovic/gpt-researcher)
- **gptr-mcp**: its separate MCP server, assafelovic/gptr-mcp, has 381★, MIT, last push 2025-11-07, about 13 months ago. — [GitHub](https://github.com/assafelovic/gptr-mcp)
- **Local Deep Research (LearningCircuit/local-deep-research)**: 9,783★, MIT, last push 2026-12-13.
  - Docker route: Ollama plus SearXNG plus LDR. Its example model is `gpt-oss:20b`.
  - pip route: `pip install local-deep-research`, which "Works on Windows, macOS, and Linux". PDF export on Windows needs Pango.
  - Docker host networking on Windows needs Docker Desktop 4.34+ with host networking turned on, or a bridge recipe.
  - MCP: `pip install "local-deep-research[mcp]"` gives a STDIO server "designed for local use only" for Claude Desktop and Claude Code.
  - Data: per-user SQLCipher AES-256 databases. Search engines include SearXNG, Wikipedia and Local Documents.
  - The README notes Google Programmable Search "API shuts down on January 1, 2027".
  
  — [GitHub](https://github.com/LearningCircuit/local-deep-research)
- **Open Notebook (lfnovo/open-notebook)**: 42,810★, MIT, last push 2026-12-12.
  - An open NotebookLM alternative. Sources can be PDFs, videos, audio, web pages and Office docs. It supports 20+ providers, including Anthropic, OpenAI and Ollama.
  - It has a REST API (:5055) and an MCP integration doc.
  - It runs as Docker Compose with SurrealDB plus the app (UI on :8502). The README warns that the UI and API "are published on all network interfaces and there is no password by default", so bind them to 127.0.0.1.
  
  — [GitHub](https://github.com/lfnovo/open-notebook)
- **STORM (stanford-oval/storm)**: 32,048★, MIT, **last push 2025-09-30**.
  - Writes "Wikipedia-like articles from scratch based on Internet search". Install with `pip install knowledge-storm`.
  - Retrievers: YouRM, BingSearch, and VectorRM for user documents. Built on dspy.
  - Co-STORM adds human collaboration and a mind map. The README pitches it for the "pre-writing stage".
  
  — [GitHub](https://github.com/stanford-oval/storm)
- **LangChain projects**: langchain-ai/open_deep_research (12,674★) is **archived** (last push 2026-08-10). langchain-ai/local-deep-researcher (9,447★, MIT, last push 2026-10-15) is a "fully local web research assistant" for Ollama and LM Studio. — [open_deep_research](https://github.com/langchain-ai/open_deep_research); [local-deep-researcher](https://github.com/langchain-ai/local-deep-researcher)
- **Others**:
  - dzhng/deep-research: 19,991★, MIT, last push 2026-04-11, a 74 KB minimal agent.
  - nickscamara/open-deep-research: 6,313★, last push 2025-05-07 (stale).
  - ItzCrazyKns/Perplexica now redirects to **ItzCrazyKns/Vane**: 38,500★, MIT, last push 2026-12-01.
  - MODSetter/SurfSense: 17,487★, Apache-2.0, 474 MB repo.
  - khoj-ai/khoj: 38,432★, AGPL-3.0, last push 2026-08-02.
  - searxng/searxng: 40,477★, AGPL-3.0.
  
  — [deep-research](https://github.com/dzhng/deep-research); [open-deep-research](https://github.com/nickscamara/open-deep-research); [Vane](https://github.com/ItzCrazyKns/Vane); [SurfSense](https://github.com/MODSetter/SurfSense); [khoj](https://github.com/khoj-ai/khoj); [searxng](https://github.com/searxng/searxng)
- **OpenMontage's own research stage**:
  - The README says the agent "searches YouTube, Reddit, Hacker News, news sites, and academic sources". But the explainer `research-director.md` lists only "Web search, web fetch" (the agent's own tools) and no platform APIs.
  - It outputs a `research_brief` with 3 or more angles, each with a `hook`, a `type` (trending, evergreen, contrarian, narrative or data_driven) and a `why_now` that "Must cite specific research findings".
  - When a reference brief exists, the angles are positioned against it: "The reference took angle X. We could take angle Y".
  
  — [research-director.md](https://github.com/OpenMontageInc/OpenMontage/blob/main/skills/pipelines/explainer/research-director.md)
- **A 2026 comparison** calls GPT Researcher plus a free search API plus an Ollama model "the most capable free configuration", and STORM a pre-writing system that "produces outlines, not answers". This is a blog, not a benchmark. — [digitalapplied.com guide](https://www.digitalapplied.com/blog/open-source-deep-research-agents-2026-guide)

### Inferences
- **Weight on his machine:** GPT Researcher via pip or the skill is light, with no Docker and only an LLM key plus Tavily. Local Deep Research with bundled Ollama `gpt-oss:20b` is too heavy for 15 GB of RAM shared with Docker; point it at a cloud or OpenAI-compatible endpoint instead. Open Notebook is two containers, a moderate load.
- **Driving it from the agents:**
  - Claude Code: GPT Researcher (skill or Python call) and LDR (stdio MCP).
  - Codex: both through the shell (pip CLI or Python), and LDR's stdio MCP through `-c mcp_servers...`, the way the hub already passes servers.
  - Open Notebook: through its REST API from either agent.
- **Practical split:**
  - Study notes live in a folder that GPT Researcher reads with `DOC_PATH`. Open Notebook is optional if he wants a UI to chat with notes.
  - Claude Code's own web search is usually enough for a 45-second script. Use GPT Researcher only when a topic needs a cited fact sheet, for example to feed Codex's fact-check stage.
- Skip STORM (stale; Wikipedia-length output is far too long for Shorts) and open_deep_research (archived).

### Gaps
- Tavily's free-tier allowance was not checked.
- Whether GPT Researcher's Claude Skill works under Codex's skills system was not verified.
- No measured RAM figures for Open Notebook or LDR containers were found.

## Q3. Topic and trend discovery per platform: official sources versus scrapers. Which are allowed by the platforms' terms?

### Takeaway
Since analytics.md §6, four things changed:
1. YouTube `search.list` now costs 1 unit from a separate 100-calls-a-day bucket, so official keyword research is cheap.
2. YouTube's developer policies forbid derived metrics such as "scores" on API data and cap storage of other channels' stats at 30 days unless an audited exemption is granted (from June 2026).
3. Reddit closed self-service API keys in November 2025 under its Responsible Builder Policy. New personal apps now need approval, and secondary sources say new requests stopped on 31 October 2026.
4. Instagram's competitor routes need the Facebook-Login path: Business Discovery for other accounts' Reel `view_count`, likes and comments, and Hashtag Search, which also needs App Review for Public Content Access.

Scrapers (yt-dlp, youtube-transcript-api, youtube-comment-downloader, archived pytrends, Apify actors) are prohibited by YouTube's ToS, Meta's Automated Data Collection Terms and LinkedIn §8.2. LinkedIn has no topic-research API at all.

### Cited Findings
**YouTube (official)**
- Quota costs:
  - `search.list` = "1 per call (separate bucket of 100 per day)"
  - `videos.list`, `commentThreads.list`, `comments.list`, `channels.list` and `playlistItems.list` = 1 each
  - `captions.list` = 50 and `captions.download` = 200
  - default "10,000 units per day combined for all other endpoints"
  
  — [Quota cost calculator](https://developers.google.com/youtube/v3/determine_quota_cost)
- YouTube API Services Developer Policies:
  - III.E.6: you must not "directly or indirectly, scrape YouTube Applications".
  - III.I.14: you must not "use any technology other than YouTube API Services to access or retrieve API Data".
  - III.E.1: you must not "download, import, backup, cache, or store copies of YouTube audiovisual content without YouTube's prior written approval".
  - III.E.4.d: Non-Authorized Data (data reachable without user credentials) may be stored "not longer than 30 calendar days", then deleted or refreshed.
  - III.E.4.h: you must not use API Data "to create new or derived data or metrics". The page's example: you may not use the like count "to calculate other metrics, such as a score".
  - III.L (starting June 1, 2026): audited developers with analytics use cases may apply through a quota-extension request to create additional metrics and store statistics.
  - Authorized Data is "API Data that an active user expressly authorizes an API Client to access", for example his own channel through OAuth.
  
  — [Developer Policies](https://developers.google.com/youtube/terms/developer-policies)
- YouTube removed the Trending page and Trending Now list (announced July 10, 2025, removed July 21, 2025) in favour of category charts. I found no source on whether `videos.list?chart=mostPopular` still returns data. — [TechCrunch](https://techcrunch.com/2025/07/10/youtube-is-getting-rid-of-its-trending-page-and-trending-now-list); [9to5Google](https://9to5google.com/2025/07/10/youtube-trending-page-removal/)
- kirbah/mcp-youtube (40★, MIT, last push 2026-12-01): "token-optimized" YouTube Data API v3 search, statistics and comment retrieval ("optimized for sentiment analysis and feedback extraction"), and transcripts in a "Zero-Config mode". It has an optional MongoDB cache. ZubeidHendricks/youtube-mcp-server has 621★, last push 2026-08-08. — [kirbah/mcp-youtube](https://github.com/kirbah/mcp-youtube); [ZubeidHendricks](https://github.com/ZubeidHendricks/youtube-mcp-server)
- Comment tools:
  - mattwright324/youtube-comment-suite (324★, MIT, last push 2026-08-30) is a Java 8/JavaFX app that downloads and searches comments across "numerous videos, playlists, and channels".
  - egbertbouman/youtube-comment-downloader (1,282★, MIT, last push 2026-10-15) scrapes without an API key.
  - The LLM comment-analysis repos found were tiny (for example iritman/yolix, 1★, last push 2025-03-24).
  
  — [youtube-comment-suite](https://github.com/mattwright324/youtube-comment-suite); [youtube-comment-downloader](https://github.com/egbertbouman/youtube-comment-downloader); [yolix](https://github.com/iritman/yolix)
- Outlier finders:
  - rrubayet321/ChannelSpy (0★, MIT, median plus IQR) and PyPI `mutube` ("open source 1of10/Viewstats alternative").
  - Most others are Apify scraping actors, for example zaiq/youtube-outlier-finder (views ÷ channel median, "runs without an API key").
  
  — [ChannelSpy](https://github.com/rrubayet321/ChannelSpy); [mutube](https://pypi.org/project/mutube/); [Apify zaiq](https://apify.com/zaiq/youtube-outlier-finder)
- YouTube Terms of Service (effective January 5, 2022):
  - You may not "access, reproduce, download ..." content except as authorised.
  - You may not "access the Service using any automated means (such as robots, botnets or scrapers) except (a) in the case of public search engines, in accordance with YouTube's robots.txt file" or "(b) with YouTube's prior written permission".
  - You may not "collect or harvest any information that might identify a person (for example, usernames or faces)".
  
  — [YouTube ToS](https://www.youtube.com/static?template=terms)

**Instagram (official)**
- Business Discovery is "available with both the Instagram API with Facebook Login and the Instagram API with Unified Login".
  - Fields: `followers_count`, `media_count` and the media edge, with `comments_count`, `like_count` and `view_count` ("includes both paid and organic metrics").
  - `media_url` is omitted for video with "copyrighted or licensed audio", for flagged content, and for reels whose owner disabled downloads.
  - "Data about age-gated Instagram professional accounts will not be returned". A GET on returned media IDs fails.
  
  — [Business Discovery](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/business-discovery)
- Hashtag Search:
  - Flow: `ig_hashtag_search`, then `top_media` or `recent_media`.
  - Limit: 30 unique hashtags per rolling 7 days, and top_media and recent_media calls count against it.
  - Access: requires App Review for "Instagram Public Content Access" plus `instagram_basic`.
  - Change: from February 16, 2027, `top_media` includes Reels and is capped at 200 results.
  - A secondary source says `recent_media` covers only the last 24 h.
  
  — [Hashtag Search](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/hashtag-search); [top_media](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-hashtag/top-media); [Supermetrics](https://docs.supermetrics.com/docs/good-to-know-about-instagram-public-data)
- Meta Automated Data Collection Terms (effective October 7, 2024): "You will not engage in Automated Data Collection without first obtaining Meta's express written permission", and "acceptance of these Terms alone does not constitute the required written permission". — [Meta terms](https://www.facebook.com/legal/automated_data_collection_terms)
- Instagram Terms of Use prohibit "creating accounts or collecting information in an automated way without our express permission". I took this from search excerpts and a court exhibit; the live page did not render in my fetch. — [Instagram ToU](https://help.instagram.com/581066165581870); [court exhibit](https://www.lb7.uscourts.gov/documents/19-1861URL1Termsofuse.pdf)

**Reddit, Google Trends, Hacker News, LinkedIn**
- Reddit announced its Responsible Builder Policy on Nov 11, 2025: self-service Data API access closed, new apps need explicit approval, and non-commercial developers are pointed to Devvit. Secondary sources say new public-API requests stopped on Oct 31, 2026 and remaining public access ends March 2027. I could not confirm this on Reddit's own pages, which refused my fetch (403 and blocked). — [r/redditdev mirror](https://r.datuan.dev/r/redditdev/comments/1oug31u/introducing_the_responsible_builder_policy_new/nobt04v); [CPO Magazine](https://www.cpomagazine.com/digital/reddits-2026-api-changes-what-enterprise-data-and-privacy-teams-need-to-know/); [redditapis.com (vendor)](https://www.redditapis.com/blogs/reddit-data-api-2026)
- PRAW (the official-API wrapper): 4,311★, BSD-2-Clause, last push 2026-12-11. — [praw](https://github.com/praw-dev/praw)
- The Google Trends API is still alpha and application-gated, with a 5-year window. I found no GA announcement; the latest secondary mentions are from Sept–Oct 2026. pytrends is **archived** (last push 2024-08-10). — [Trends API alpha](https://developers.google.com/search/apis/trends); [Lilach Bullock](https://www.lilachbullock.com/google-trends-api/); [pytrends](https://github.com/GeneralMills/pytrends)
- The Hacker News API is official, free and needs no auth (HackerNews/API, 13,493★, MIT, last push 2025-01-01). — [HackerNews/API](https://github.com/HackerNews/API)
- LinkedIn User Agreement §8.2 (effective November 3, 2025) forbids "software, devices, scripts, robots or any other means or processes to scrape or copy the Services, including profiles and other data", and "bots or other unauthorized automated methods to access the Services, ... create, comment on, like, share, or re-share posts". — [LinkedIn User Agreement](https://www.linkedin.com/legal/user-agreement)
- LinkedIn tools: nothing maintained is open source and scraping-free. LinkForge analyses your own LinkedIn export with NLP plus an engagement predictor. rugvedp/linkedin-mcp (35★, last push 2025-05-25) uses a paid RapidAPI scraper. — [LinkForge write-up](https://dev.to/chronocoders/analyzing-your-own-linkedin-posts-with-nlp-and-ml-391o); [linkedin-mcp](https://github.com/rugvedp/linkedin-mcp)

### Inferences
- **YouTube topic finder (official):**
  - Each morning run up to 100 `search.list` keyword queries for his syllabus terms (filter `videoDuration=short`, `order=viewCount`, `publishedAfter`), then `videos.list` for stats and `commentThreads.list` on the top hits for audience questions. That is well under quota.
  - Policy compliance: show raw counts rather than a stored "outlier score" of others' channels, refresh or delete competitor rows within 30 days, and keep scoring for his own (Authorized) data. Enforcement against a private script is unlikely, but this is the written rule.
  - kirbah/mcp-youtube gives Claude and Codex this read access with no code. Disable its Mongo cache, or apply a 30-day TTL, to stay within III.E.4.d.
- **Instagram:**
  - Competitor Reel numbers by official API need the Facebook-Login (Page-linked) path. His planned publishing path is Instagram Login, so this is a second Meta app configuration.
  - Hashtag discovery needs App Review, which a solo creator may not get. So Instagram topic discovery is mostly manual: browse, save references, plus Business Discovery on 10–20 peer accounts.
- **LinkedIn:** there is no compliant way to automate topic research. Use cross-platform signals (Google Trends alpha if granted, Hacker News, his own YouTube and Instagram winners, his LinkedIn XLSX export), and draft from his study notes.
- **Reddit:** plan without Reddit API access unless an existing key already exists. Reading subreddits by hand stays fine.

### Gaps
- Reddit's own policy page and the Oct 31, 2026 and March 2027 dates were not confirmed from a primary source.
- `chart=mostPopular` behaviour after the Trending-page removal was not verified.
- The "Additional policies for derived metrics and data storage" document (YouTube §III.L) was not fetched.
- I did not research what "Instagram API with Unified Login" is, or whether it removes the Facebook Page requirement.
- Instagram Business Discovery rate limits are not stated on the page.

## Q4. Firecrawl and Apify (both suggested by the user): what they are, cost, self-host needs, what they can fetch from YouTube and Instagram, and the terms risk

### Takeaway
Firecrawl is a strong general web-to-markdown crawler (AGPL-3.0, 220k★). For this job it adds little:
- Its cloud reportedly refuses YouTube, Instagram and TikTok URLs.
- Self-hosting is a 5-plus-container Docker stack with no published minimum size, and it lacks the anti-bot engine, screenshots and video formats.
- His agents' own web fetch, or GPT Researcher's scraper, already covers article research.

Apify is a hosted scraping marketplace with an official MCP server (20.5k★) and $5 of free usage a month, which is enough for roughly 1,250–1,900 Shorts or Reels records. It works, but its YouTube and Instagram actors scrape public pages. That is exactly what YouTube's ToS and Meta's Automated Data Collection Terms forbid, and it breaks the pipeline's "official APIs only" rule.

### Cited Findings
**Firecrawl**
- firecrawl/firecrawl: 219,839★, AGPL-3.0, last push 2026-12-13, 198 MB. — [GitHub](https://github.com/firecrawl/firecrawl)
- Self-hosting:
  - The docs say "Firecrawl does not publish a verified minimum host size for this stack".
  - The Compose stack is the API (:3002), PostgreSQL (the default queue), Redis, a Playwright service, workers and init services, with optional RabbitMQ or FoundationDB.
  - Missing from self-host: Fire-engine (anti-bot, screenshots, page actions), and "Agent, Browser, interact ... specialized product, menu, audio, and video formats" (Cloud only).
  - LLM extraction needs an OpenAI-compatible provider or Ollama. There are no Windows-specific instructions.
  
  — [Self-host docs](https://docs.firecrawl.dev/contributing/self-host)
- Competitor blogs (not Firecrawl) report that Firecrawl Cloud returns "This website is no longer supported, please reach out to help@firecrawl.com" for Instagram, YouTube and TikTok URLs. I found no official Firecrawl statement. — [ScrapeCreators](https://scrapecreators.com/blog/firecrawl-social-scraping-restrictions); [Scrape.do](https://scrape.do/blog/firecrawl-alternatives)
- The Firecrawl docs page carried an embedded instruction in its metadata telling the reader to use a site search endpoint. I treated it as page data and ignored it. — [Self-host docs](https://docs.firecrawl.dev/contributing/self-host)

**Apify**
- Plans:
  - Free: $0 with $5 of usage a month, 16 GB max RAM per run, 5 concurrent runs, $0.2 per CU, and blocked when used up (no overage).
  - Starter: $19 ($17 billed annually). Scale: $199. Business: $999.
  - 1 CU = 1 GB of RAM for one hour. Residential proxy costs $8/GB.
  
  — [Apify pricing](https://apify.com/pricing)
- apify/instagram-reel-scraper:
  - Pricing: "from $1.00 / 1,000 reels". The README gives "$2.60 per 1,000 results" on Free and "$2.30" on Starter. Transcripts cost extra per audio minute.
  - Fields: `videoPlayCount`, `likesCount`, `commentsCount` plus the latest 10 comments, `musicInfo`, `videoDuration`, `videoUrl`. Shares are available only on paid plans.
  - It covers public data only and mentions no login.
  - Usage: 224,371 total users, 33,120 monthly, rated 4.39/5.
  - Legal text: only "publicly available" data, with a GDPR caution. It says nothing about Instagram's terms.
  
  — [Apify Instagram Reel Scraper](https://apify.com/apify/instagram-reel-scraper)
- streamers/youtube-scraper:
  - Pricing: "from $2.40 / 1,000 videos", or $0.004 per video on Free.
  - Shorts are supported through `maxResultsShorts`. Fields: `viewCount`, `likes`, `commentsCount`, `subtitles`, `title`, `text`.
  - It scrapes public pages "beyond what the YouTube Data API allows" and calls itself an "Alternative YouTube API with no limits or quotas".
  - Vendor claim: "Scraping YouTube is legal as long as you adhere to regulations concerning copyright and personal data".
  - Usage: 18,886 monthly users, rated 4.06/5.
  
  — [Apify YouTube Scraper](https://apify.com/streamers/youtube-scraper)
- apify/apify-mcp-server: 20,543★, MIT, last push 2026-12-12.
  - Hosted at `https://mcp.apify.com` with OAuth or a Bearer token, or run locally over stdio as npm `@apify/actors-mcp-server`.
  - The agent "searches Apify Store, checks an Actor's input and pricing, runs it, and reads the structured results".
  - Claude Code: `claude mcp add apify "https://mcp.apify.com" -t http`, or the plugin `apify/apify-claude-code-plugin`. Its configurator also covers Codex. `?tools=` limits which tools load.
  
  — [GitHub](https://github.com/apify/apify-mcp-server)
- Terms: YouTube ToS item 3 (no automated access except search engines or with written permission) and Meta's Automated Data Collection Terms (express written permission required) are quoted in Q3. — [YouTube ToS](https://www.youtube.com/static?template=terms); [Meta terms](https://www.facebook.com/legal/automated_data_collection_terms)

### Inferences
- **Firecrawl verdict:** not worth running locally for this use. It cannot fetch the two platforms he cares about. Its self-host stack (Postgres, Redis, Playwright, workers) competes for 15 GB with Docker Desktop. Plain article research is already handled by Claude or Codex web fetch or GPT Researcher. Revisit only if he needs bulk crawling of documentation sites for study notes.
- **Apify verdict: usable but non-compliant.**
  - Ban risk to his own accounts is low, because Apify scrapes from its own infrastructure and needs none of his cookies. Never give it his session.
  - The terms breach is still real, and it contradicts the pipeline's official-APIs-only rule.
  - If he uses it at all, keep it manual and occasional, for example one competitor sweep a month within the free $5. Run it as a separate "research-risk" input, never wired into the automated chain.
  - Prefer Business Discovery (Instagram) and the Data API (YouTube) for the same numbers.
- The Apify MCP has no approval gate. Its actors only read, but they spend credits, so load it with `?tools=` limited to specific actors if used.

### Gaps
- Firecrawl's real self-host RAM use and its MCP server were not measured or checked.
- Whether Firecrawl self-host (without Fire-engine) also blocks social URLs was not verified. The block reports concern Firecrawl Cloud.
- No reported cases of Meta or YouTube acting against individual creators who used Apify were found (none searched in depth).

## Q5. Hook and script helper tools: open-source prompt libraries, hook databases and script-review agents for short-form educational content

### Takeaway
No open, licensed "hook database" exists on GitHub; the 1,000-hook CSV found is a paid product. The usable open material is in MIT-licensed SKILL.md packs that Claude Code and Codex load directly:
- vyralcontent/content-skills (384★): per-platform skills for YouTube Shorts, Reels and hooks.
- blotato/contentskills (705★): post-writer, post-grader with hook weighted at 50%, viral-hooks, reverse-engineer, content-coach and personal-brand-os, which also covers LinkedIn posts.
- rediumvex/viral-hooks-skill (172★).

OpenMontage's research director adds the "angles with a hook and a cited `why_now`" pattern.

### Cited Findings
- **vyralcontent/content-skills**: 384★, MIT, last push 2026-06-22. Its skills:
  - `viral-short-form`: hooks, a retention structure of "hook, escalation, payoff, CTA", and drop-off diagnosis.
  - `viral-youtube-shorts`: VVSA, Engaged Views and the Shorts feed.
  - `viral-instagram-reels`: Sends Per Reach, Trial Reels and the Original Content Guidelines.
  - `viral-hooks`: a "three-layer hook (visual + verbal + on-screen text)" plus named archetypes.
  - `viral-tiktok-content`.
  
  Install through skills.sh. Its marketing claim, "We scraped and studied more than 200,000 viral TikToks, Reels, and YouTube Shorts", is unverified. It is prompts only, with no data access. — [GitHub](https://github.com/vyralcontent/content-skills)
- **blotato/contentskills** skills list: brand-brief, collage, content-coach, generate, make-video, newsprint, personal-brand-os, phosphor, post-grader, post-scheduler, post-writer, quality-check, repurpose, reverse-engineer, setup and viral-hooks.
  - `post-grader` scores 7 dimensions, "Hook is weighted 50%", and returns a score out of 10 plus the top 3 fixes, checking voice against a brand brief.
  - `post-scheduler` posts through the commercial Blotato API and MCP (the repo's sponsor). It says "nothing is uploaded, scheduled or published until the user says yes to that exact post", and falls back to copy-paste if Blotato isn't set up.
  
  — [skills folder](https://github.com/blotato/contentskills/tree/main/skills); [post-grader](https://github.com/blotato/contentskills/blob/main/skills/post-grader/SKILL.md); [post-scheduler](https://github.com/blotato/contentskills/blob/main/skills/post-scheduler/SKILL.md)
- **rediumvex/viral-hooks-skill**: 172★, MIT, last push 2026-05-05. It generates 3 hook variants for Reels, TikTok, YouTube, LinkedIn and X. — [GitHub](https://github.com/rediumvex/viral-hooks-skill)
- **Hook databases**: the "Viral_Hook_Database_1000" CSV is a paid Creative Fabrica item. Other hook lists are blog posts or Product Hunt PDFs, not repos. — [Creative Fabrica](https://www.creativefabrica.com/product/content-creation-toolkit/); [search results summary: dev.to WEDGE templates](https://dev.to/wedgemethoddev/free-viral-video-hooks-50-fill-in-the-blank-templates-2026-download-1ngg)
- **OpenMontage research-director** angle fields: `hook` ("Must create an information gap or surprise"), `type` and `why_now` ("Must cite specific research findings — not vibes"). Its checklist asks for at least one trending, one evergreen and one contrarian angle. — [research-director.md](https://github.com/OpenMontageInc/OpenMontage/blob/main/skills/pipelines/explainer/research-director.md)
- **head-of-content's `content-planner` skill** turns Apify and TubeLab outliers into a plan (macOS Cowork, paid data sources). — [GitHub](https://github.com/bradautomates/head-of-content)

### Inferences
- **Writer/reviewer split for the hub:**
  - Claude Code (writer) loads vyral `viral-hooks` plus the platform skill (`viral-youtube-shorts` or `viral-instagram-reels`). It writes 3–5 hooks per idea, using OpenMontage's angle schema with a `why_now` citing his notes.
  - Codex (reviewer) runs contentskills `post-grader`-style scoring (hook 50%) plus a fact check against the GPT Researcher brief.
  - This replaces the ad-hoc ChatGPT step but still outputs the same `script.json`.
- **Educational fit:** these packs are tuned for general "viral" creators (Hormozi and MrBeast archetypes). He should add an education rubric, such as a "one concept, one misconception, one worked example" check, to the grader. Store his best-performing hooks from his own analytics as a personal hook file. That beats any generic database.
- **Sponsored repos:** contentskills (Blotato) and vyral (Vyral Content) are vendor-sponsored. Their prompts are MIT and usable, but ignore the scheduler and affiliate links, and keep publishing behind the hub's approval gate.

### Gaps
- No evidence was found that any of these hook frameworks improves educational Shorts specifically.
- I did not read every SKILL.md in full (only reverse-engineer, post-grader and post-scheduler were opened).

## Q6. Does any open-source all-in-one creator platform cover research, creation and analytics?

### Takeaway
No. Nothing open source covers all three well:
- The closest is blotato/contentskills (reference reverse-engineering, hook and post writing and grading, local video making, scheduling via paid Blotato), but it has no analytics ingestion.
- OpenMontage covers research, reference analysis and creation, with no analytics.
- head-of-content covers research and planning, but is macOS-only on paid scraping APIs.
- Postiz and Mixpost cover scheduling and some analytics (already in Pipeline architecture.md).

His job-folder pipeline plus a research layer remains the right architecture.

### Cited Findings
- A search for an open-source, self-hosted platform combining research, scripting and analytics for creators found only separate pieces: Open Notebook for research, social schedulers, and Matomo or Umami for web analytics. — [creatorstackclub open-source creator analytics](https://www.creatorstackclub.com/categories/creator-analytics/open-source); [Open Notebook](https://github.com/lfnovo/open-notebook)
- contentskills covers writing and posting (content-coach, brand-brief, post-writer, post-grader, viral-hooks, repurpose, post-scheduler, personal-brand-os), reverse-engineering and video making, all local in one web app. — [contentskills](https://github.com/blotato/contentskills)
- OpenMontage's pipeline runs "research -> proposal -> script -> scene_plan -> assets -> edit -> compose" with director skills, and "asks for human approval at creative decision points". — [OpenMontage README](https://github.com/OpenMontageInc/OpenMontage)
- reels-analyzer is the only tool found that closes the loop from analysis to real performance (a calibration backtest against your own reels' stats), but it is single-user and Instagram-focused, with 7★. — [reels-analyzer](https://github.com/AlphaaCode/reels-analyzer)

### Inferences
- Adopting an "all-in-one" would duplicate the hub, the job folder and the SQLite analytics already designed. Use these tools as stages (research, analyse-reference, hook, grade), each writing files into the per-video folder.

### Gaps
- I did not search closed-source suites (vidIQ, 1of10, TubeLab, Metricool) for comparison, since they were out of scope.

## Q7. Recommendation: separate research setups per platform, with one base tool and one fallback each

### Takeaway
- **YouTube:**
  - Base: OpenMontage's reference analysis and research stage, used for analysis only, with competitor data from the official Data API through kirbah/mcp-youtube (read-only) and Gemini URL-watching of public Shorts.
  - Fallback: watch-mcp on local files plus vyral skills.
- **Instagram:**
  - Base: blotato/contentskills, with `reverse-engineer` on files in `references\` plus hooks and grader, and competitor numbers from an official Business Discovery script.
  - Fallback: AlphaaCode/reels-analyzer for pre-post checks of his own Reels, calibrated on his Instagram insights.
- **LinkedIn:**
  - Base: GPT Researcher over his study-notes folder plus the web, then contentskills `post-writer` and `post-grader`.
  - Fallback: Open Notebook, or Local Deep Research through MCP.

Keep Apify and Firecrawl out of the automated chain.

### Cited Findings
The supporting facts are in Q1–Q5. Key anchors:
- OpenMontage analyser: local, 2 GB, keyless, takes URLs or files, AGPL-3.0, 87k★. — [video_analyzer.py](https://github.com/OpenMontageInc/OpenMontage/blob/main/tools/analysis/video_analyzer.py)
- YouTube `search.list` costs 1 unit from a separate 100/day bucket. — [Quota costs](https://developers.google.com/youtube/v3/determine_quota_cost)
- Gemini watches public YouTube URLs with a free 8 h/day. — [Gemini video docs](https://aistudio.google.com/docs/video-understanding)
- kirbah/mcp-youtube: official Data API search, stats and comments. — [GitHub](https://github.com/kirbah/mcp-youtube)
- contentskills: MIT, 705★, Claude Code and Codex, local, file-first reverse-engineer. — [GitHub](https://github.com/blotato/contentskills)
- Business Discovery: competitor Reel `view_count`, likes and comments, through Facebook Login or Unified Login. — [Meta docs](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/business-discovery)
- reels-analyzer: Windows installer, hook-window measurement, calibration. — [GitHub](https://github.com/AlphaaCode/reels-analyzer)
- GPT Researcher: `DOC_PATH` local notes, Claude Skill, about $0.08 per report. — [GitHub](https://github.com/assafelovic/gpt-researcher)
- LinkedIn §8.2 bans scraping and bots. — [LinkedIn](https://www.linkedin.com/legal/user-agreement)

### Inferences
**YouTube architecture**
1. Ideas: Data API `search.list` (Shorts filter) and `videos.list` / `commentThreads.list` on syllabus keywords through kirbah/mcp-youtube (read-only, cache off or 30-day TTL), plus Hacker News and Google Trends alpha if granted. Comments give audience questions for hooks.
2. References: put the URL in `references\links.txt`. Gemini (YouTube URL, free tier fine for public videos) returns hook, beats and on-screen text as JSON. Locally saved files go through OpenMontage `video_analyzer` (standard depth) for cuts per minute, words per minute and transcript, with Claude reading the keyframes.
3. Plan: the OpenMontage research-director and proposal pattern produces 3 angles with a hook and a `why_now`, then `script.json`.
4. Own videos: the analytics stage (already designed) feeds back. Its scoring of his own Authorized data is allowed.
5. Fallback: watch-mcp (`watch_video` on the file) plus vyral `viral-youtube-shorts` and `viral-hooks` when OpenMontage is too heavy or breaks on Windows.

**Instagram architecture**
1. Ideas: a Business Discovery script over 10–20 peer educational accounts gives `view_count`, likes and comments per Reel. This needs the Facebook-Login (Page-linked) app variant, a second Meta configuration. Hashtag Search needs App Review, so skip it. Manual browsing and "save" stays the main discovery path.
2. References: he saves Reels he likes into `references\` himself. contentskills `reverse-engineer` (5 fps for the first 3 s) gives the hook and style recipe. vyral `viral-instagram-reels` guides sends-per-reach and Trial Reels.
3. Pre-post check of `output\<tagline>_Instagram_<date>.mp4`: run reels-analyzer in signals-only or Gemini mode, but never upload unpublished footage to free-tier Gemini, because of the training clause. Write his Instagram insights into its `profile.json` so the calibration becomes meaningful.
4. Fallback: reels-analyzer for analysis, plus OpenMontage `video_analyzer` on the local file.

**LinkedIn architecture**
1. Ideas: no automated platform research is possible. Seed ideas from the day's study notes, his best YouTube and Instagram topics, Hacker News, Trends and his weekly LinkedIn XLSX export.
2. Research: GPT Researcher with `DOC_PATH` set to his notes folder plus web, as a cited brief (Claude Skill in Claude Code; pip/Python from Codex).
3. Writing: contentskills `post-writer` plus `post-grader` (hook 50%), or rediumvex `viral-hooks-skill` LinkedIn variants, then the hub's approval.
4. Fallback: Open Notebook (Docker, bound to 127.0.0.1) as a notes chat, or Local Deep Research via stdio MCP pointed at a cloud model, since 15 GB is too little for `gpt-oss:20b` plus Docker.

**Licensing note:** OpenMontage is AGPL-3.0. Running it locally is fine, but copying its analyser code into the hub would pull AGPL obligations into that code. Call it as a separate tool instead.

### Gaps
- None of the recommended tools was test-run on his Windows laptop (research only). The first job is a smoke test of OpenMontage `video_analyzer` and contentskills on one file in a `references\` folder.
- Whether his Instagram account can use Business Discovery without linking a Facebook Page (via "Unified Login") is unresolved.
- The Google Trends API alpha application outcome for an individual is unknown.
