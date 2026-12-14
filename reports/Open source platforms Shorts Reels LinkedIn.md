# Stack five open platforms around one render

Deepak should download five open-source platforms and use each as a **stage that reads and writes his per-video folder**, not as an all-in-one. **OpenMontage**, with his proven HyperFrames renderer locked in, makes the one shared 1080x1920 video. **TryPost** schedules and publishes it to all three accounts, and its server enforces his approval. **blotato/contentskills** and **GPT Researcher** handle reference analysis and writing. Thin, read-only analytics servers (**conorbronsdon/yt-analytics-mcp** and **jlbadano/ig-mcp**) feed his own SQLite file, a Datasette view and a small recommender.

No open-source project covers all four jobs, and none is good enough to adopt for analytics, so part of the work is glue he writes himself. My estimate is **13–15 focused days** in total.

Platform terms, more than tool quality, split research three ways:
- **YouTube** allows automated, official discovery. A search costs 1 quota unit from its own bucket of 100 a day, and Gemini can watch public Shorts by URL.
- **Instagram** allows almost none. Hashtag Search needs App Review, and competitors' numbers need a second, Page-linked Meta app. So he picks Reels by hand and the tools analyse the saved files.
- **LinkedIn** has no research API and bans scraping, so his study notes drive it.

Optimisation splits the same way. YouTube's engaged views and retention curve pick topics, Instagram's skip rate and Trial Reels test hooks, and LinkedIn's weekly export judges the text angle. At one post a day, though, only large effects (about 2x) show up within two months.

**Firecrawl** is a good crawler for a different job: it reportedly refuses YouTube and Instagram URLs, and self-hosting it takes five or more containers. **Apify** works, but it scrapes in breach of YouTube's and Meta's terms. Neither belongs in the automated chain.

Nothing here was installed or run on his laptop, so the first week is smoke tests. The two biggest unknowns are OpenMontage on Windows and TryPost's MCP sign-in on localhost.

## No platform does all four jobs, so each job gets its own

The four jobs are at very different stages of maturity in open source, and that decides what to download and what to write:

- **Video generation and account maintenance** each have a real platform worth adopting.
- **Research** has good parts but no complete product. The closest all-in-ones fall short:
  - contentskills has no analytics ingestion.
  - OpenMontage has none either.
  - head-of-content is macOS-only, needs a Claude Max plan and buys its data from Apify and TubeLab ([head-of-content](https://github.com/bradautomates/head-of-content)).
- **Analytics** has nothing to adopt:
  - No open-source YouTube analytics platform has real adoption; the candidates have 0 to 227 stars.
  - Every Instagram insights dashboard found has 0 to 3 stars.
  - Postiz shows Instagram metrics well but stores no history ([Postiz analytics docs](https://docs.postiz.com/general/analytics.md)).
  - Mixpost's free edition supports only Facebook Pages, Mastodon and X ([Mixpost](https://github.com/inovector/mixpost)).

So the stack is two platforms (video and accounts), a set of research components, and his own small analytics layer.

The parts fit together through the contract his pipeline already uses: one folder per video that every caller reads and writes. Every tool below can be called on demand from a CLI, a stdio MCP server or a local HTTP service on 127.0.0.1. That keeps the core application-agnostic, and it runs only when called. Roles:
- **ChatGPT** still writes the script. It receives research briefs as uploaded files and returns `script.json`.
- **Claude Code** drives research and the video composition.
- **Codex** fact-checks, reviews scene plans and frames, writes the LinkedIn text, and runs any stage that needs no browser.
- **The hub's render worker** (or a terminal) runs every step that launches headless Chrome, because Codex's sandbox cannot.
- **TryPost** is the only long-running service, and it only needs to be up while posts are waiting.

His three folders are inputs and outputs. Tools read `raw footage\` and `references\` but never write to them. Only one deterministic export step writes `output\`.

```
work\videos\2026-12-14-binary-search\          one folder per video, shared by YouTube and Instagram
  raw footage\       his camera and screen files (many)          tools read, never write
  references\        Reels and Shorts he saved, plus links.txt    tools read, never write
  output\            binary-search_YouTube_2026-12-14.mp4
                     binary-search_Instagram_2026-12-14.mp4      only the export step writes
  script.json        from ChatGPT (or Claude)
  research\youtube\  research\instagram\  research\linkedin\     analysis briefs, one subfolder per platform
  build\             OpenMontage project and HyperFrames composition, renders\final.mp4
  posts\             youtube.json, instagram.json, linkedin.md
  comments\          youtube.md, instagram.md                    digests and drafted replies
  approvals\  published\
work\_pipeline\                                  shared, outside every video folder
  analytics\analytics.db                         SQLite: raw API values plus labelled local fields
  briefs\            daily_brief_youtube.md, daily_brief_instagram.md, weekly_brief_linkedin.md
  cache\youtube\  cache\instagram\               competitor numbers, deleted after 30 days
  inbox\linkedin\                                PostPerformance_*.xlsx exports
```

| Tool (job, platform) | Reads | Writes |
|---|---|---|
| ChatGPT or Claude (script) | `research\*` briefs, `_pipeline\briefs\` | `script.json` |
| Gemini URL script (research, YouTube) | `references\links.txt` | `research\youtube\<n>.gemini.json` |
| OpenMontage `video_analyzer` (research, YouTube; Instagram fallback) | `references\*.mp4` (later also his own `output\` files) | `research\youtube\<ref>\video_analysis_brief.json`, `keyframes\` |
| kirbah/mcp-youtube (research, YouTube) | YouTube Data API | `_pipeline\cache\youtube\` (30-day); briefs keep only URLs and takeaways |
| contentskills `reverse-engineer` (research, Instagram) | `references\*.mp4` | `research\instagram\<ref>.recipe.md` |
| Business Discovery script (research, Instagram) | Graph API, Facebook-Login app | `_pipeline\cache\instagram\peers.csv` |
| reels-analyzer (pre-post check, Instagram) | `output\<tagline>_Instagram_<date>.mp4` | `research\instagram\prepost.json` |
| GPT Researcher (research, LinkedIn) | his study-notes folder (`DOC_PATH`), the web | `research\linkedin\factsheet.md` |
| contentskills `post-writer`, `post-grader` (LinkedIn) | fact sheet, `script.json` | `posts\linkedin.md` and its grade |
| OpenMontage (video) | `script.json`, `raw footage\`, research briefs | `build\` (artifacts, checkpoints, assets) |
| HyperFrames runtime (video) | `build\` composition | `build\renders\final.mp4`, check reports |
| Export step (own, small) | `build\renders\final.mp4` | both files in `output\`, `approvals\hashes.json` |
| TryPost, as the "agents" member (accounts) | `output\` files, `posts\*` | pending posts in its own database; `published\<platform>.json` after release |
| Collectors and recommender (optimise) | platform APIs, `_pipeline\inbox\linkedin\` | `analytics.db`, `_pipeline\briefs\` |
| conorbronsdon MCP, ig-mcp read tools, Datasette | APIs or `analytics.db` (read-only) | nothing; answers or a 127.0.0.1 page |
| Comment digest scripts (accounts) | YouTube and Instagram comment APIs | `comments\<platform>.md`; replies only after approval |

Tokens never sit in `work\`. They live in Windows Credential Manager or inside TryPost's own database, so an agent that can read every job folder still cannot post.

## One HyperFrames render feeds both uploads through OpenMontage

**OpenMontage is the only maintained open-source platform that handles all three of his inputs:**
- **Raw footage**, through its talking-head, hybrid and screen-demo pipelines. When he supplies footage, it probes "every file (resolution, codec, audio channels, duration)" before planning ([README](https://github.com/OpenMontageInc/OpenMontage)).
- **Reference videos**, through an entry point that accepts local clips and must return "2-3 differentiated concepts ... not a carbon copy" ([AGENT_GUIDE.md](https://github.com/OpenMontageInc/OpenMontage/blob/main/AGENT_GUIDE.md)).
- **Script-only explainers**, through animated-explainer.

It has **87,251 stars**, a push on 11 December 2026, the **AGPL-3.0** licence and a 78 MB repository ([GitHub](https://github.com/OpenMontageInc/OpenMontage)). Two properties matter more than its size:
- **Its approval gates are enforced in code.** The checkpoint writer "rejects a 'completed' gated stage without recorded approval" ([README](https://github.com/OpenMontageInc/OpenMontage)).
- **It cannot publish.** Its only publisher declares `"uploads": False` ([export_bundle.py](https://github.com/OpenMontageInc/OpenMontage/blob/main/tools/publishers/export_bundle.py)).

It ships CLAUDE.md, AGENTS.md and CODEX.md, so both agents drive it without adapters.

Earlier planning treated OpenMontage as ideas-only because of AGPL. That concern applies to copying its code into the hub, not to running it privately as a separate program. Run that way, the licence imposes no conditions ([LICENSE](https://github.com/OpenMontageInc/OpenMontage/blob/main/LICENSE)).

The base is **OpenMontage with its render runtime locked to HyperFrames**, which it supports alongside Remotion and switches only by explicit choice ([README](https://github.com/OpenMontageInc/OpenMontage)). HyperFrames is the engine he has measured on this laptop: a 49 s Short in 98.9 s, about 3.5 minutes of compute end to end, about 1.6 GB of extra RAM at peak, passing both the Shorts and Reels safe-zone checks ([test results](file:///C:/Users/csdee/PESU/agent-hub/work/_pipeline/TEST-RESULTS.md)).

The costs are specific:
- **Windows onboarding is an open complaint.** Issue #756 reports approval prompts for ordinary file writes, Bash hooks failing under PowerShell, and a test video that never finished ([#756](https://github.com/OpenMontageInc/OpenMontage/issues/756)). Piper shows as unavailable unless the virtualenv is activated ([#888](https://github.com/OpenMontageInc/OpenMontage/issues/888)), and several UTF-8 fixes are still open pull requests.
- **Defaults are landscape:** `default_resolution: "1920x1080"` ([config.yaml](https://github.com/OpenMontageInc/OpenMontage/blob/main/config.yaml)).
- **Its safe zone is weaker than his.** The "universal safe zone: 900x1400px centered" is agent guidance, not a check ([short-form.md](https://github.com/OpenMontageInc/OpenMontage/blob/main/skills/creative/short-form.md)). It is also looser than the band his own check measured (y 288–1248, x 48–888).
- **No Kokoro or Parakeet:** neither is among its 17 TTS backends ([tools/audio](https://github.com/OpenMontageInc/OpenMontage/tree/main/tools/audio)).
- **Context cost:** every agent session must first read a 49 KB guide, so agent turns are slower and costlier than with his lean scripts.
- **Renders run outside Codex.** Codex's sandbox cannot start headless Chrome, so renders run in the render worker, Claude's session or a terminal. Codex still drives research, script, scene plan, voice and transcription.

Budget about a day of Windows setup.

The customisation is mostly an adapter layer, not deep changes:
1. **A job-folder bridge.** It turns `script.json` into the approved script artifact, registers every file in `raw footage\` as source media, and passes `references\` clips to the reference entry point.
2. **Vertical defaults** and a portrait brand playbook.
3. **Two small tools** wrapping `hyperframes tts` (Kokoro, or his own recorded WAV) and `hyperframes transcribe --engine parakeet`, followed by his `align-captions.mjs`. That script timed 137 of 137 words in test one.
4. **Hard gates** on `hyperframes check --safe-zone=shorts` and `--safe-zone=reels`, plus the two-pass loudnorm master.
5. **An export step** that copies one `final.mp4` to both names in `output\`.
6. **A spending cap.** Set `budget.mode` to a hard cap with no paid keys in `.env`; the shipped config already requires approval for any new paid tool ([config.yaml](https://github.com/OpenMontageInc/OpenMontage/blob/main/config.yaml)).
7. **One approval, not two.** OpenMontage holds that an early "go ahead" never covers later gates, so let the hub's approval stand in by writing it as a `decision_log` entry of category `approval_policy` ([AGENT_GUIDE.md](https://github.com/OpenMontageInc/OpenMontage/blob/main/AGENT_GUIDE.md)).
8. **An education skill** for the open request to "require an early worked example and explicit payoff in educational Shorts" ([#947](https://github.com/OpenMontageInc/OpenMontage/issues/947)).

The research notes put this at **2–4 focused days (estimate)**.

Teaching visuals need one firm rule: **author in portrait**. An OpenMontage issue found that public algorithm Shorts kept "teaching content [in] a landscape strip inside the portrait frame", with index labels and formulas "tiny at phone size". Such videos still pass container QA ([#945](https://github.com/OpenMontageInc/OpenMontage/issues/945)). None of the Manim AI generators targets 9:16, and the best of them, Code2Video, gets its best Manim code from Claude Opus and needs a Gemini key for its critic ([Code2Video](https://github.com/showlab/Code2Video)). Treat Manim as a scene generator instead: OpenMontage's `math_animate` tool or the MIT `manim_skill` writes a scene, Manim renders it at `-r "1080,1920"`, and HyperFrames adds captions and voice. Be aware that `math_animate` runs caller-supplied code on the host behind a static scan. A bypass report was answered by an import-allowlist fix on 9 December ([math_animate.py](https://github.com/OpenMontageInc/OpenMontage/blob/main/tools/graphics/math_animate.py); [#864](https://github.com/OpenMontageInc/OpenMontage/issues/864)), so pull past that commit.

**The fallback is Orkas-VideoStudio** (MIT, 588 stars, 3.7 MB). It is "local-first", needs "no API keys" for editing, motion graphics and captions, and has strong own-footage editing:
- trim, join, reframe to 9:16 and normalise loudness;
- remove silences and filler words;
- rank repeated takes, recording the evidence for each cut ([Orkas README](https://github.com/Orkas-AI/Orkas-VideoStudio)).

It renders through HyperFrames and installs as skills and MCP for both Claude Code and Codex. Its scene-timeline `manifest.json` maps neatly onto `script.json`. Its risks:
- It is five months old.
- It pins HyperFrames 0.7.60, against his 0.10.25.
- Its TTS goes only through API providers; an `openai-compatible` endpoint pointed at a local Kokoro server is untested.

Adapting it is about **1–2 days (estimate)**. If the one-day OpenMontage trial goes badly on Windows, swap the roles.

The other popular generators fail the brief:
- **MoneyPrinterTurbo** builds stock footage plus TTS and publishes through the Upload-Post aggregator ([upload_post.py](https://github.com/harry0703/MoneyPrinterTurbo/blob/main/app/services/upload_post.py)).
- **agent-video-toolkit** calls CPU-only use "Not supported" ([optional components](https://github.com/digitalsamba/agent-video-toolkit/blob/main/docs/optional-components.md)).
- **Pixelle-Video** needs a ComfyUI GPU or the RunningHub cloud ([README](https://github.com/ATH-MaaS/Pixelle-Video)).
- **OpenMotion** is cloud-first and exists to recreate other creators' Reels ([README](https://github.com/nexu-io/openmotion)).
- **short-video-maker** is archived.

That last pattern also carries policy risk. YouTube's monetisation policy names "AI-generated content made with generic or unoriginal templates giving the impression of mass production". It allows content where "each video has a distinct storyline, focus, or concept" ([YouTube Help](https://support.google.com/youtube/answer/1311392?hl=en)). His own footage, voice and diagrams are that signal. Use references for structure and pacing, never frame-accurate recreation.

```mermaid
flowchart TB
    subgraph IN["Per-video folder: his inputs"]
        RF["raw footage/<br/>camera and screen files"]
        REF["references/<br/>saved Reels and Shorts, links.txt"]
    end
    REF -.-> YB["research/youtube/ brief"]
    REF -.-> IB["research/instagram/ brief"]
    YB --> SJ["script.json<br/>ChatGPT today, or Claude"]
    IB --> SJ
    subgraph OM["Video base: OpenMontage, run as a separate AGPL program"]
        BR["Bridge: script.json and raw footage<br/>into an OpenMontage project in build/"]
        PL["Pipeline: hybrid, screen-demo or animated-explainer<br/>source-media inspection, scene plan, gates"]
    end
    SJ --> BR
    RF --> BR
    BR --> PL
    subgraph HF["HyperFrames runtime: render worker or terminal, never Codex"]
        V["Voice: his WAV or Kokoro"]
        C["Parakeet word timings plus align-captions"]
        K["check: Shorts and Reels safe zones"]
        R["render 1080x1920"]
        M["ffmpeg two-pass loudnorm to -14 LUFS"]
    end
    PL --> V --> C --> K --> R --> M
    CX["Codex: fact-check, scene-plan review,<br/>frame review, no Chrome"] -.-> PL
    CX -.-> K
    M --> EX["Export step: one render, two names, SHA-256"]
    EX --> OY["output/[tagline]_YouTube_[date].mp4"]
    EX --> OI["output/[tagline]_Instagram_[date].mp4"]
    OY --> TP["TryPost: pending posts from the 'agents' member"]
    OI --> TP
    TP --> AP{"Deepak approves"}
    AP --> YT["YouTube Data API upload"]
    AP --> IG["Instagram API with Instagram Login<br/>media fetched from an R2 or S3 URL"]
```

## YouTube research can run on official APIs and Gemini's eyes

**YouTube is the only platform where automated research is both cheap and allowed.**
- `search.list` now costs **1 unit from a separate bucket of 100 calls a day**.
- `videos.list` and `commentThreads.list` cost 1 unit each, against 10,000 a day for everything else ([quota calculator](https://developers.google.com/youtube/v3/determine_quota_cost)).

Each morning, a script can run up to 100 syllabus-keyword searches filtered to Shorts, fetch stats for the hits, and read the top comments for audience questions that become hooks. **kirbah/mcp-youtube** (40 stars, MIT) wraps search, statistics and comments for both agents ([kirbah](https://github.com/kirbah/mcp-youtube)). Allow only those tools, and leave its optional MongoDB cache off. Keep its transcript mode off too, because nothing documents it as an official API call.

YouTube's developer policies set three hard limits ([Developer Policies](https://developers.google.com/youtube/terms/developer-policies)):
- **No scraping**, and no retrieval by any technology other than the API (III.E.6, III.I.14).
- **No "new or derived data or metrics"** from API data, such as a score (III.E.4.h).
- **Other channels' data may be stored for no more than 30 days** (III.E.4.d).

In practice, show raw counts and never a stored "outlier score". Keep competitor rows in `_pipeline\cache\youtube\`, deleted at 30 days. Let the per-video brief keep only URLs and qualitative takeaways. One more change: YouTube removed its Trending page in July 2025 ([TechCrunch](https://techcrunch.com/2025/07/10/youtube-is-getting-rid-of-its-trending-page-and-trending-now-list)), so keyword search is now the main official discovery signal.

**Reference analysis takes two routes, chosen by whether the reference is a link or a file.**

*Links.* For public Shorts, the cleanest route is the **Gemini API watching the URL**. It accepts only public videos, the feature "is in preview and is available at no charge", and the free tier allows up to 8 hours of YouTube video a day at about 100 tokens a second at low resolution ([Gemini video docs](https://aistudio.google.com/docs/video-understanding)). A small script reads `references\links.txt` and asks for a fixed JSON shape: what the first 3 seconds show, say and do; beat timings; on-screen text; pacing. Free-tier input may be used to improve Google's products and read by human reviewers, and the terms say not to submit personal information ([Gemini API terms](https://aistudio.google.com/docs/terms)). Public Shorts are fine; his unpublished footage never goes there.

*Files.* For files he legitimately holds (including his own past uploads), use **OpenMontage's `video_analyzer`**. It "runs entirely locally with zero API keys" on a 2-CPU, 2 GB, no-GPU profile, and computes:
- transcript and scene cuts;
- `cuts_per_minute` and `words_per_minute`;
- audio energy.

It leaves hook reading, on-screen text and style for the agent's own vision to fill from extracted keyframes, and it does no OCR ([video_analyzer.py](https://github.com/OpenMontageInc/OpenMontage/blob/main/tools/analysis/video_analyzer.py)). Its downloader uses yt-dlp ([video_downloader.py](https://github.com/OpenMontageInc/OpenMontage/blob/main/tools/analysis/video_downloader.py)). Downloading other creators' Shorts falls outside YouTube's terms, which bar downloading content except as authorised ([YouTube ToS](https://www.youtube.com/static?template=terms)). So the bridge passes local paths only.

The two analyses meet in OpenMontage's research-director pattern. It produces at least three angles, each with a `hook` that "must create an information gap or surprise" and a `why_now` that "must cite specific research findings — not vibes", positioned against the reference: "The reference took angle X. We could take angle Y" ([research-director.md](https://github.com/OpenMontageInc/OpenMontage/blob/main/skills/pipelines/explainer/research-director.md)).

The fallback pair is lighter:
- **watch-mcp** (MIT) turns a local file into timestamped storyboards plus a local Whisper transcript, and offers a full-resolution `frame` tool "for small on-screen text". It is tested only on Apple Silicon, so Windows is unproven ([watch-mcp](https://github.com/Takinggg/watch-mcp)).
- **vyralcontent/content-skills** (MIT, 384 stars) adds `viral-youtube-shorts` and `viral-hooks` prompts. Treat its "200,000 viral" claim as marketing ([content-skills](https://github.com/vyralcontent/content-skills)).

**Optimising YouTube means reading his own channel through the Analytics API, with engaged views as the stable volume measure.** A small collector of his own pulls, into the shared SQLite file:
- Data API counts at 24 hours;
- `engagedViews`, `averageViewPercentage`, `subscribersGained` and one retention curve per Short at 72 hours and 7 days.

For the agents' ad-hoc questions, **conorbronsdon/yt-analytics-mcp** is the best fit:
- It is read-only by construction: every tool is annotated read-only and the HTTP client issues only GETs against `channel==MINE`.
- It supports `engagedViews`.
- Its `yt_episode_race` compares videos at the same age rather than on lifetime totals.

It has 4 stars and one maintainer, so pin a commit ([conorbronsdon](https://github.com/conorbronsdon/yt-analytics-mcp)). The fallback is **modbender/youtube-analytics-mcp**. It documents a Windows config path, writes large results to files, and refuses writes unless an environment flag is set ([modbender](https://github.com/modbender/youtube-analytics-mcp)). Avoid **pauling-ai/youtube-mcp-server** unless it is filtered: it ships delete, upload and comment-posting tools next to its analytics, and ranks Shorts by `views` ([pauling-ai](https://github.com/pauling-ai/youtube-mcp-server)).

Three API facts shape the collector:
- Reporting API files expire after 60 days, so download them at least monthly ([conorbronsdon README](https://github.com/conorbronsdon/yt-analytics-mcp)).
- Impressions and click-through rate do not exist in the Analytics API; they come only from a bulk Reporting API job whose first report takes 24 to 48 hours ([adilsonicjunior README](https://github.com/adilsonicjunior/youtube-analytics-mcp)).
- YouTube's own title and thumbnail A/B test does not support Shorts ([YouTube Help](https://support.google.com/youtube/answer/16391400)), so hook styles are tested by alternating them across days.

**The recommender should be small and honest about how little one channel can learn.** At one Short a day, the standard two-arm sample size (n per arm ≈ 15.7σ²/δ² at 5% significance and 80% power) gives these estimates, assuming posts typically differ by about 2.7x from each other (σ = 1.0 on a log scale):

| Effect to detect | Posts per arm | Time at one post a day |
|---|---|---|
| 2x lift in engaged views | about 33 | about 2 months |
| 1.5x lift in engaged views | about 96 | about 6 months |

He should replace that σ with his own after about 30 posts. The practical design follows:
- Score each post against the median of his previous ten at the same age.
- Shrink thin estimates toward that median.
- Draw about 70% of topics from Thompson sampling over topic clusters and 30% from fresh syllabus topics ([Thompson sampling tutorial](https://arxiv.org/abs/1707.02038)).
- Print "not enough data" until a comparison has about 20 posts per arm.

TubeDesk is the one open-source tool that grades its own predictions. It uses a time-ordered 70/30 holdout and labels itself "not predictive yet" when it fails, which is the design to copy. Its defaults change titles and schedule clip uploads automatically, so do not adopt it whole ([TubeDesk](https://github.com/WealthRxAi/tubedesk)). Keep raw API values in the database and computed relative scores in separately labelled columns, given III.E.4.h.

```mermaid
flowchart LR
    subgraph FIND["Find: YouTube only"]
        SYL["syllabus.md and study notes"]
        DA["kirbah/mcp-youtube, read tools only<br/>search.list Shorts filter: 1 unit, 100 a day<br/>videos.list and commentThreads.list"]
        LT["references/links.txt<br/>public Short URLs"]
        GM["Gemini API watches the URL<br/>hook, beats, on-screen text as JSON"]
        RFILE["references/ files he has rights to"]
        OMA["OpenMontage video_analyzer<br/>cuts per minute, words per minute,<br/>transcript, keyframes"]
        CL["Claude reads keyframes, writes<br/>3 angles with hook and why_now"]
    end
    LT --> GM --> CL
    RFILE --> OMA --> CL
    DA --> CACHE["_pipeline/cache/youtube<br/>deleted after 30 days"]
    CACHE --> CL
    SYL --> CL
    CL --> YB["research/youtube/brief.md and angles.json"]
    YB --> SJ["script.json topic and structure,<br/>posts/youtube.json title and flags"]
    subgraph OPT["Optimise: YouTube only"]
        COL["Own collector: Data API at 24 h,<br/>Analytics API at 72 h and 7 d:<br/>engagedViews, averageViewPercentage,<br/>retention curve"]
        DB[("analytics.db<br/>raw values plus labelled local fields")]
        REC["Recommender: same-age outcome vs his median,<br/>Thompson sampling over topics,<br/>not-enough-data gates"]
        CB["conorbronsdon/yt-analytics-mcp<br/>read-only questions from agents"]
    end
    COL --> DB --> REC --> DBR["briefs/daily_brief_youtube.md"]
    DBR --> CL
    CB -.-> CL
```

## Instagram research starts with Reels he saves himself

Instagram looks like YouTube from a creator's seat, but its developer surface is far narrower, and that forces a different architecture.
- **Hashtag Search** needs App Review for "Instagram Public Content Access" and allows 30 unique hashtags per rolling 7 days ([Hashtag Search](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/hashtag-search)). A solo student is unlikely to get it, so skip it.
- **Business Discovery** returns other professional accounts' Reels with `view_count`, likes and comments, but only through the Facebook-Login (or Unified Login) path ([Business Discovery](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/business-discovery)). His publishing uses Instagram Login, and an app can use one login type, not both ([App Review](https://developers.facebook.com/docs/instagram-platform/app-review)). Competitor numbers therefore need a **second Meta app and a Facebook Page linked to his account**.
- **Scraping** is ruled out: Meta's Automated Data Collection Terms require "express written permission" ([Meta terms](https://www.facebook.com/legal/automated_data_collection_terms)). Most Instagram links also fail in yt-dlp because they need a sign-in ([contentskills README](https://github.com/blotato/contentskills)).

So for Instagram, he finds references by browsing and saves them into `references\` himself. That manual step stays outside the automation. The machines take over from the saved file.

**The base for Instagram is blotato/contentskills** (MIT, 705 stars, 62.7 MB; about 2.5 GB installed, or 1 GB for the lite install). It runs as a local web app on `localhost:3000` with "no account to create" and officially supports both Claude Code and Codex ([contentskills](https://github.com/blotato/contentskills)). Its `reverse-engineer` skill:
- takes a reference apart "frame by frame - the hook (what the first 3 seconds show, say and do) and the style";
- works "from what is on the screen and in the sound, never from the caption";
- prefers a dropped file to a link;
- refuses links that need a login rather than "borrow the user's browser login" ([reverse-engineer SKILL.md](https://github.com/blotato/contentskills/blob/main/skills/reverse-engineer/SKILL.md)).

That makes it the right tool for a platform where the first three seconds decide distribution. Pair it with vyral's `viral-instagram-reels` skill, which covers sends per reach, Trial Reels and Meta's original-content guidelines ([content-skills](https://github.com/vyralcontent/content-skills)). Both repos are vendor-sponsored. Ignore contentskills' scheduler, which posts through the paid Blotato API, and keep publishing behind TryPost ([post-scheduler](https://github.com/blotato/contentskills/blob/main/skills/post-scheduler/SKILL.md)). The Business Discovery script (my estimate: half a day to a day, most of it Meta app setup) adds raw numbers for 10–20 peer educational accounts. It writes them to the 30-day cache, not the video folder.

**The fallback, and the pre-post check, is AlphaaCode/reels-analyzer** (MIT, 7 stars). It ships a per-user Windows installer with ffmpeg bundled, and it measures:
- cuts and cuts per minute;
- loudness against −14 LUFS;
- silences;
- "hook-window frames" from the first 3 seconds.

Its scores can be calibrated with a Spearman backtest against his own Reels' real statistics, which the app explicitly does not fetch itself ([reels-analyzer](https://github.com/AlphaaCode/reels-analyzer)). Point it at `output\<tagline>_Instagram_<date>.mp4` before approval, in heuristics-only mode. Its Gemini mode would send unpublished footage to the free tier. A capable local vision model also fits poorly in 15 GB shared with Docker: one local video analyser asks for 16 GB of RAM and 12 GB of VRAM ([video-analyzer](https://github.com/byjlw/video-analyzer)). Have the collector export his insights into its `profile.json`, so its score means something for his account. OpenMontage's `video_analyzer` on the same saved files is the second fallback for pacing numbers.

**Optimising Instagram means treating it as the hook laboratory.** The API's `reels_skip_rate` is the share of views skipped in the first 3 seconds, the closest thing either platform offers to a hook score ([media insights](https://developers.facebook.com/docs/instagram-platform/reference/instagram-media/insights)). Trial Reels let a hook variant run on non-followers first. The collector should copy Postiz's metric lists exactly:
- for every media type: `views,reach,saved,likes,comments,shares`;
- for Reels only: `reposts,total_interactions,ig_reels_avg_watch_time,ig_reels_video_view_total_time,reels_skip_rate`.

They are requested per media type because "asking for one it doesn't support fails the whole request" ([Postiz instagram.provider.ts](https://github.com/gitroomhq/postiz-app/blob/main/libraries/nestjs-libraries/src/integrations/social/instagram.provider.ts)).

For agents' questions, **jlbadano/ig-mcp** (MIT, 215 stars, active) speaks Instagram Login with no Facebook Page and retries a request without any metric the API rejects ([ig-mcp](https://github.com/jlbadano/ig-mcp)). It also carries `publish_reel`, `reply_to_comment`, `hide_comment` and `delete_comment`, so expose only its profile, media, insights and token-validation tools. The fallback is adelaidasofia/instagram-mcp (MIT, 24 stars) ([instagram-mcp](https://github.com/adelaidasofia/instagram-mcp)).

Skip rate is a rate, so it learns faster than view counts. By the same formula, a 10-point difference with an assumed 12-point spread needs about 23 Reels per hook type. Rotate three to five fixed hook types on a schedule and report nothing until each has about 20 posts.

Because one render serves both platforms, the two separate research pipelines must meet at the script. My design rule:
- YouTube's brief chooses the **topic and structure**, because engaged views and retention measure those best.
- Instagram's brief chooses the **hook type**, because skip rate and Trial Reels measure that best.
- Everything platform-specific stays apart: title and description in `posts\youtube.json`; caption, cover, `trial_params` and `is_ai_generated` in `posts\instagram.json`.

Cross-posting the same video gives two correlated readings, not two independent samples. So the recommenders stay separate per platform and are never pooled.

```mermaid
flowchart LR
    subgraph FIND["Find: Instagram only"]
        HUM["Deepak browses and saves Reels by hand<br/>no automated collection"]
        RFI["references/ saved Reels"]
        CS["contentskills reverse-engineer<br/>first 3 s at 5 frames a second:<br/>hook and style recipe"]
        VY["vyral viral-instagram-reels skill<br/>sends per reach, Trial Reels"]
        BD["Business Discovery script<br/>second Meta app, Facebook Login and Page<br/>10 to 20 peer accounts"]
    end
    HUM --> RFI --> CS
    BD --> CACHE["_pipeline/cache/instagram<br/>deleted after 30 days"]
    CS --> IB["research/instagram/recipe.md"]
    VY --> IB
    CACHE --> IB
    IB --> SJ["script.json hook type,<br/>posts/instagram.json caption, cover,<br/>trial_params, is_ai_generated"]
    SJ --> PRE["Pre-post: reels-analyzer on<br/>output/[tagline]_Instagram_[date].mp4<br/>heuristics only, no free-tier Gemini"]
    subgraph OPT["Optimise: Instagram only"]
        COL["Own collector, per-media-type lists:<br/>views, reach, saved, shares,<br/>ig_reels_avg_watch_time, reels_skip_rate"]
        DB[("analytics.db")]
        HL["Hook lab: 3 to 5 hook types on rotation,<br/>judged on reels_skip_rate and Trial Reels"]
        IGM["ig-mcp read tools only<br/>publish, reply, hide, delete hidden"]
    end
    COL --> DB --> HL --> DBI["briefs/daily_brief_instagram.md"]
    DB --> PROF["reels-analyzer profile.json<br/>calibration on his own Reels"]
    DBI --> IB
    IGM -.-> HL
```

## LinkedIn has no research API, so his notes drive it

LinkedIn closes every automated research door. Its User Agreement forbids software that scrapes or copies the service. It also forbids bots or other unauthorized automated methods that "create, comment on, like, share, or re-share posts" ([LinkedIn User Agreement](https://www.linkedin.com/legal/user-agreement)). No maintained open-source LinkedIn research tool works without scraping.

So LinkedIn ideas come from four sources:
- the day's study notes;
- the topics that won on YouTube and Instagram;
- the official, unauthenticated Hacker News API, useful for a computer-science student ([HackerNews/API](https://github.com/HackerNews/API));
- his own weekly analytics export.

Two sources from earlier plans are weaker than they looked:
- **Reddit** closed self-service API access under its Responsible Builder Policy in November 2025 ([r/redditdev](https://r.datuan.dev/r/redditdev/comments/1oug31u/introducing_the_responsible_builder_policy_new/nobt04v); [CPO Magazine](https://www.cpomagazine.com/digital/reddits-2026-api-changes-what-enterprise-data-and-privacy-teams-need-to-know/)). Plan without it unless he already holds a key.
- **Google's Trends API** is still an application-gated alpha ([Google](https://developers.google.com/search/apis/trends)).

**The research base is GPT Researcher** (Apache-2.0, 31,162 stars, 59 MB). It does "both web and local research": set `DOC_PATH` to his notes folder and it reads PDF, Markdown, Word and PowerPoint. It installs as a Claude skill or a pip package without Docker ([GPT Researcher](https://github.com/assafelovic/gpt-researcher)). It is not free: the defaults use Tavily search plus an LLM key, at "about $0.08 and a minute per research report". Use it when a post needs a cited fact sheet, not every day, because Claude Code's own web search covers most 45-second topics.

The fallbacks:
- **Open Notebook** (MIT, 42,810 stars) is an open NotebookLM for chatting with his notes. It runs as Docker plus SurrealDB, and its UI and API listen "on all network interfaces and there is no password by default", so bind them to 127.0.0.1 ([Open Notebook](https://github.com/lfnovo/open-notebook)).
- **Local Deep Research** (MIT, 9,783 stars) installs with pip on Windows and ships a stdio MCP server. Point it at a cloud model, because its example local model will not fit beside Docker in 15 GB ([Local Deep Research](https://github.com/LearningCircuit/local-deep-research)).

Skip STORM (last push September 2025) and LangChain's open_deep_research (archived) ([STORM](https://github.com/stanford-oval/storm); [open_deep_research](https://github.com/langchain-ai/open_deep_research)).

Writing reuses the contentskills install:
- **Claude drafts with `post-writer`.**
- **Codex grades with `post-grader`.** It scores 7 dimensions with "Hook is weighted 50%" and returns the top three fixes ([post-grader](https://github.com/blotato/contentskills/blob/main/skills/post-grader/SKILL.md)).

These packs are tuned for generic "viral" creators. Add an education rubric to the grader, such as "one concept, one misconception, one worked example". Over time, a personal hook file built from his own winners will beat any generic hook database; no open, licensed one exists on GitHub. The LinkedIn post can carry the same MP4 as a third upload or stand alone as text, but its optimisation stays text-first.

**Optimising LinkedIn runs on a weekly spreadsheet, so it is the slowest loop.** The personal post-analytics API is restricted to "registered legal organizations for commercial use cases only" ([LinkedIn](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-api-migration-guide)). The export that matters is the per-post **PostPerformance** file (Post impressions → Show all posts → Export, desktop only). It has one sheet with one row per post and 19 columns, all delivered as text, including:
- `Members reached`;
- `Saves` and `Sends`;
- video `Views`, `Watch time` and `Avg watch time`;
- `Followers gained` ([Post Pulse spec](https://github.com/Secret-sudo/post-pulse/blob/main/docs/SPEC.md)).

Post Pulse documents that layout, but its licence is PolyForm Noncommercial, so use its column table as a reference and write a roughly 60-line `openpyxl` parser (my estimate: half a day) that upserts by post ID from `_pipeline\inbox\linkedin\` ([Post Pulse](https://github.com/Secret-sudo/post-pulse)). phildini/linkedin-analytics-to-sqlite (Apache-2.0, 80 KB) is the fallback. It parses the other, multi-sheet content export and was built to be browsed in Datasette ([phildini](https://github.com/phildini/linkedin-analytics-to-sqlite)).

The outcome to track is (Saves + Sends) ÷ Members reached, plus Followers gained. Personal-post comments cannot be read through the API at all, since `r_member_social` is "closed" ([Posts API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api)).

```mermaid
flowchart LR
    subgraph FIND["Find: LinkedIn has no research API, scraping banned"]
        NOTES["Study-notes folder"]
        GPTR["GPT Researcher<br/>DOC_PATH set to notes, plus web<br/>cited fact sheet"]
        HN["Hacker News API<br/>official, no auth"]
        WIN["Winning topics from the<br/>YouTube and Instagram briefs"]
    end
    NOTES --> GPTR --> FS["research/linkedin/factsheet.md"]
    FS --> PW["contentskills post-writer<br/>Claude drafts"]
    HN --> PW
    WIN --> PW
    PW --> PG["post-grader: hook weighted 50 percent<br/>plus education rubric, Codex grades"]
    PG --> LM["posts/linkedin.md<br/>optionally the same MP4"]
    LM --> TP["TryPost pending post"] --> AP{"Deepak approves"} --> LI["LinkedIn Posts API<br/>w_member_social, self-serve"]
    subgraph OPT["Optimise: LinkedIn, weekly"]
        XL["PostPerformance xlsx<br/>exported by Deepak each week"]
        PAR["Own openpyxl parser<br/>Post Pulse column table"]
        DB[("analytics.db")]
        OUT["Outcome: saves plus sends per member reached,<br/>followers gained"]
    end
    XL --> PAR --> DB --> OUT --> DBL["briefs/weekly_brief_linkedin.md"]
    DBL -.-> PW
```

## TryPost makes publishing impossible without his click

**TryPost is the only open-source scheduler found whose server enforces approval for agents.** Its core rule, in source: "a member who needs approval may save drafts, and any attempt to schedule, queue or publish is stored as pending approval instead". This holds for every write path: web, API, MCP and repurpose ([PostApproval.php](https://github.com/trypostit/trypost/blob/main/app/Support/PostApproval.php)). Members set to "Needs approval" can connect their own AI assistant over MCP, and the rule applies to "posts created through MCP as well". They cannot approve, manage API keys or connect channels ([members and permissions](https://docs.trypost.it/knowledge-base/settings/members-and-permissions)).

API keys act as the admin who created them and "do not work with the MCP server" ([API keys](https://docs.trypost.it/knowledge-base/settings/api-keys)). So the setup is:
1. Deepak owns the workspace and connects the channels.
2. A second member, "agents", is set to Needs approval.
3. Claude Code and Codex each sign in once over MCP as "agents".
4. No admin key or admin session ever reaches the hub.

That is the property his rules ask for: agents physically cannot publish.

TryPost fits the rest of his constraints:
- **Official APIs only:** "Every post is published natively through each network's official API" ([TryPost](https://github.com/trypostit/trypost)).
- **Every feature self-hosted**, under AGPL-3.0.
- **Personal LinkedIn needs only the self-serve `w_member_social` scope** ([config/trypost.php](https://github.com/trypostit/trypost/blob/main/config/trypost.php)).
- **YouTube uploads** set privacy, made-for-kids, the synthetic-media flag and category ([YouTubePublisher.php](https://github.com/trypostit/trypost/blob/main/app/Services/Social/YouTubePublisher.php)).
- **Instagram** supports the AI label and Trial Reels ([TryPost Instagram docs](https://docs.trypost.it/platforms/instagram)).
- **The production compose is four containers**: app, Postgres, Redis and Caddy. It needs 1 GB of RAM at minimum and 2 GB or more recommended ([compose.prod.yaml](https://github.com/trypostit/trypost/blob/main/compose.prod.yaml); [requirements](https://docs.trypost.it/self-hosting/requirements)).

On his laptop:
- Pin the image tag and drop Caddy.
- Prefix every port with `127.0.0.1:`. The development compose publishes Postgres, Redis and others on all interfaces ([compose.yaml](https://github.com/trypostit/trypost/blob/main/compose.yaml)).
- Cap WSL2, which by default takes half of Windows memory ([WSL config](https://learn.microsoft.com/en-us/windows/wsl/wsl-config)), at 4–6 GB in `.wslconfig`.

Setup is about **1–2 days (estimate)**, most of it creating the Google, Meta and LinkedIn developer apps.

TryPost's weaknesses are youth and two platform realities.
- **Youth.** It was created on 17 January 2026, and one maintainer wrote 313 of roughly 350 top commits ([TryPost](https://github.com/trypostit/trypost)). Its self-hosted MCP over `http://localhost` with Claude Code and Codex sign-in is undocumented: the docs show only the cloud URL ([Codex setup](https://docs.trypost.it/ai/codex)). That is the first smoke test.
- **Instagram fetches the Reel from a URL.** The publisher sends `video_url` ([InstagramPublisher.php](https://github.com/trypostit/trypost/blob/main/app/Services/Social/InstagramPublisher.php)), and the Instagram Login path accepts video only from a public URL ([Content Publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing)). So media must live in R2 or S3 storage. A pending Reel may be reachable by its URL before approval, which is a privacy gap to check.
- **Connecting Instagram may need a one-off HTTPS tunnel.** The example config says to set "a tunnel URL (e.g. ngrok) for local development" ([.env.example](https://github.com/trypostit/trypost/blob/main/.env.example)).
- **The laptop must be on at posting time.** Neither TryPost nor Postiz uses YouTube's `publishAt`, so the scheduler holds each post and publishes it from the laptop (my inference). Approving and publishing in the same sitting avoids that.
- **Approval is per post.** TryPost approves each post in one click, so three posts are three clicks. A half-day bridge from the hub's **Approve all** to TryPost's approve endpoint ([approve API](https://docs.trypost.it/api-reference/approvals/approve-post.md)) would restore one click. That bridge needs an admin key held in Windows Credential Manager, out of every agent's reach.

**Postiz is the fallback, and it needs three fixes before it meets the rules.** It is far more mature (43,665 stars, frequent releases) ([Postiz](https://github.com/gitroomhq/postiz-app)), but:
- **Approval is not enforced.** Its docs say "Approval is a conversation, not a state: there is no 'approved' flag that blocks publishing" ([approvals](https://docs.postiz.com/general/approvals)). One MCP tool takes `type` = `draft`, `schedule` or `now` ([MCP tools](https://docs.postiz.com/mcp/tools)), so no tool allow-list can permit drafting while blocking publishing. The hub must expose its own wrapper that forces `draft`.
- **Personal LinkedIn needs vetted scopes.** Postiz requests Advertising API scopes for personal LinkedIn, and connection fails unless every scope is granted ([Postiz LinkedIn docs](https://docs.postiz.com/self-host/providers/linkedin); [social.abstract.ts](https://github.com/gitroomhq/postiz-app/blob/main/libraries/nestjs-libraries/src/integrations/social.abstract.ts)). LinkedIn grants that product by application only ([LinkedIn](https://learn.microsoft.com/en-us/linkedin/marketing/increasing-access)), so he would fork the scope list.
- **The stack is heavy and has third-party hops.** It is nine containers, with "4 GB or more" advised ([system requirements](https://docs.postiz.com/self-host/installation/system-requirements)). On plain HTTP it routes the Instagram sign-in through the third-party `redirectmeto.com` ([dev tunnels](https://docs.postiz.com/self-host/reverse-proxies/websockets-and-dev)), and its CLI signs in through the hosted `cli-auth.postiz.com` by default ([CLI auth](https://docs.postiz.com/cli/authentication)).

Below both sits a **floor that already exists on paper**: three small publish scripts behind the hub's hash-matched approval, with tokens in Credential Manager. porjo/youtubeuploader (Apache-2.0) handles YouTube with `publishAt` ([youtubeuploader](https://github.com/porjo/youtubeuploader)), alongside an 80-line Instagram script and a LinkedIn Videos-plus-Posts script.

Mixpost's free edition lacks all three platforms, and n8n is no base: its LinkedIn node cannot post video, and its licence is the Sustainable Use License, not an open-source one ([n8n LinkedIn node](https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/LinkedIn/PostDescription.ts); [n8n licence](https://github.com/n8n-io/n8n/blob/master/LICENSE.md)).

**Comments are the gap no platform fills.** GitHub searches for comment-reply and social-inbox tools returned only repositories with 9 stars or fewer ([search](https://github.com/search?q=youtube+comments+reply&type=repositories)). TryPost has only internal notes, and Postiz's agent cannot "read or reply to comments" ([Postiz agent docs](https://docs.postiz.com/general/agents)). So comments are glue of his own, per platform (my estimate: about a day):
- **YouTube:** a digest script reads `commentThreads.list` at 1 unit per call and writes `comments\youtube.md`.
- **Instagram:** a digest script reads the comments edge under the comment-management permission and writes `comments\instagram.md`.
- **Replies on both:** Claude drafts replies into the same files, and a gated script posts only the replies he approves.
- **LinkedIn:** comments stay manual in the app, because the read API is closed.

## Firecrawl is the wrong tool; Apify breaks the rules

**Firecrawl is a strong crawler aimed at a job he does not have.** It turns web pages into Markdown, has 219,839 stars and is AGPL-3.0 ([Firecrawl](https://github.com/firecrawl/firecrawl)). For his pipeline it adds little:
- **Social sites are reportedly refused.** Competitors report that Firecrawl's cloud answers "This website is no longer supported" for YouTube, Instagram and TikTok URLs ([ScrapeCreators](https://scrapecreators.com/blog/firecrawl-social-scraping-restrictions)). That claim comes from rivals, and no official statement was found.
- **Self-hosting is heavy.** It means an API, PostgreSQL, Redis, a Playwright service, workers and init services, for which Firecrawl "does not publish a verified minimum host size" ([self-host docs](https://docs.firecrawl.dev/contributing/self-host)).
- **Self-hosted Firecrawl is a reduced product.** It lacks the anti-bot engine, screenshots and the video formats, and LLM extraction still needs an OpenAI-compatible key or Ollama.

Article research is already covered by the agents' own web fetch and GPT Researcher. The one honest use is bulk-crawling a library's documentation into Markdown for his notes folder, where GPT Researcher can read it. That is an occasional study chore, not a pipeline stage.

One fetched page of Firecrawl's self-host documentation carried an instruction in its metadata, addressed to whoever was reading it, telling them to use a particular site-search endpoint. It was treated as page content and not followed. It is a small live example of why the agents that read the web in this stack never hold publishing rights.

**Apify works and is cheap, but it is a hosted scraping service, not a local platform, and it breaks the official-API rule.** Its open-source MCP server (MIT, 20,543 stars) lets an agent search the store, run an actor and read results ([apify-mcp-server](https://github.com/apify/apify-mcp-server)), but the actors run on Apify's cloud. The free plan gives $5 of usage a month and blocks when it runs out ([pricing](https://apify.com/pricing)). At the listed prices that buys roughly 1,250 to 1,900 records:
- the Instagram Reel scraper costs $2.60 per 1,000 Reels on Free and returns play counts, likes, comments and the latest 10 comments ([Reel Scraper](https://apify.com/apify/instagram-reel-scraper));
- the YouTube scraper costs $0.004 per video on Free and advertises itself as an "Alternative YouTube API with no limits or quotas" ([YouTube Scraper](https://apify.com/streamers/youtube-scraper)).

That description is the problem. YouTube's terms forbid access "using any automated means (such as robots, botnets or scrapers)" without written permission ([YouTube ToS](https://www.youtube.com/static?template=terms)). Meta requires "express written permission" for automated collection and says accepting its terms is not that permission ([Meta terms](https://www.facebook.com/legal/automated_data_collection_terms)).

The risk to his own accounts is low, because Apify scrapes from its own infrastructure and never needs his cookies. The breach is still real, and it contradicts a rule he set himself. The official routes give the same numbers: Business Discovery for Instagram peers, and the Data API for YouTube. If he wants Apify anyway, keep it to a manual, monthly competitor sweep inside the free $5, outside the automated chain. Never hand it his session, and limit its MCP to named actors with `?tools=`, because nothing in it gates spending.

## The recommended stack, download list and install order

**Base and fallback per job and platform**

| Job | YouTube | Instagram | LinkedIn |
|---|---|---|---|
| 1. Research and reference analysis | **Base:** kirbah/mcp-youtube (Data API, read tools) + Gemini URL watching + OpenMontage `video_analyzer` on local files. **Fallback:** watch-mcp + vyral Shorts and hook skills | **Base:** contentskills `reverse-engineer` on saved Reels + vyral Reels skill + Business Discovery script. **Fallback:** reels-analyzer + OpenMontage `video_analyzer` | **Base:** GPT Researcher over notes + contentskills `post-writer`/`post-grader`. **Fallback:** Open Notebook, or Local Deep Research over MCP |
| 2. Video generation | Shared. **Base:** OpenMontage with the HyperFrames runtime. **Fallback:** Orkas-VideoStudio | Same render, second file name | Optional third upload of the same MP4 |
| 3. Optimise from analytics | **Base:** own collector + conorbronsdon/yt-analytics-mcp → SQLite, Datasette, recommender for topics. **Fallback:** modbender/youtube-analytics-mcp | **Base:** own collector (Postiz metric lists) + ig-mcp read tools → hook lab. **Fallback:** adelaidasofia/instagram-mcp | **Base:** weekly PostPerformance export + own parser. **Fallback:** phildini/linkedin-analytics-to-sqlite |
| 4. Accounts: schedule, approve, publish | **Base:** TryPost. **Fallback:** Postiz with a draft-only wrapper. Floor: youtubeuploader script | **Base:** TryPost with R2/S3 media. **Fallback:** Postiz. Floor: own script | **Base:** TryPost (`w_member_social`). **Fallback:** Postiz with a scope fork |
| 4. Accounts: comments | Own digest + approved replies | Own digest + approved replies (ig-mcp read) | Manual; no read API |

**What to download** (sizes are GitHub repository sizes, not installed size, unless noted)

| Component | Repo | Size | Licence | Role |
|---|---|---|---|---|
| OpenMontage | [OpenMontageInc/OpenMontage](https://github.com/OpenMontageInc/OpenMontage) | 78 MB; plus Node modules, Piper voice (~200 MB) and faster-whisper models (0.1–3 GB), not measured | AGPL-3.0 | Video base; YouTube reference analyser |
| HyperFrames | [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | already installed (0.10.25; latest 0.10.40) | Apache-2.0 | Render runtime |
| Orkas-VideoStudio | [Orkas-AI/Orkas-VideoStudio](https://github.com/Orkas-AI/Orkas-VideoStudio) | 3.7 MB | MIT | Video fallback |
| Manim Community (optional) | [ManimCommunity/manim](https://github.com/ManimCommunity/manim) | pip package | MIT | Portrait maths and algorithm scenes |
| contentskills | [blotato/contentskills](https://github.com/blotato/contentskills) | 62.7 MB; ~2.5 GB installed (~1 GB lite) | MIT | Instagram references; LinkedIn writing and grading |
| content-skills | [vyralcontent/content-skills](https://github.com/vyralcontent/content-skills) | prompt files | MIT | Shorts, Reels and hook prompts |
| kirbah/mcp-youtube | [kirbah/mcp-youtube](https://github.com/kirbah/mcp-youtube) | not checked | MIT | YouTube discovery (read) |
| watch-mcp | [Takinggg/watch-mcp](https://github.com/Takinggg/watch-mcp) | npm; Whisper base 148 MB | MIT | YouTube fallback analyser |
| reels-analyzer | [AlphaaCode/reels-analyzer](https://github.com/AlphaaCode/reels-analyzer) | Windows installer, not checked | MIT | Instagram pre-post check and fallback |
| GPT Researcher | [assafelovic/gpt-researcher](https://github.com/assafelovic/gpt-researcher) | 59 MB | Apache-2.0 | Notes and web research |
| Open Notebook / Local Deep Research | [lfnovo/open-notebook](https://github.com/lfnovo/open-notebook) / [LearningCircuit/local-deep-research](https://github.com/LearningCircuit/local-deep-research) | not checked | MIT | LinkedIn research fallback |
| yt-analytics-mcp | [conorbronsdon/yt-analytics-mcp](https://github.com/conorbronsdon/yt-analytics-mcp) | 169 KB | MIT | YouTube analytics Q&A |
| youtube-analytics-mcp | [modbender/youtube-analytics-mcp](https://github.com/modbender/youtube-analytics-mcp) | 71 KB | MIT | YouTube analytics fallback |
| ig-mcp | [jlbadano/ig-mcp](https://github.com/jlbadano/ig-mcp) | 5.6 MB | MIT | Instagram insights (read tools) |
| instagram-mcp | [adelaidasofia/instagram-mcp](https://github.com/adelaidasofia/instagram-mcp) | 79 KB | MIT | Instagram fallback |
| linkedin-analytics-to-sqlite | [phildini/linkedin-analytics-to-sqlite](https://github.com/phildini/linkedin-analytics-to-sqlite) | 80 KB | Apache-2.0 | LinkedIn fallback parser |
| Datasette | [simonw/datasette](https://github.com/simonw/datasette) | pip package | Apache-2.0 | Read-only view of `analytics.db` |
| TryPost | [trypostit/trypost](https://github.com/trypostit/trypost) | 49.3 MB; 4 containers | AGPL-3.0 | Accounts base |
| Postiz (only if TryPost fails) | [gitroomhq/postiz-app](https://github.com/gitroomhq/postiz-app) | 73.9 MB; 9 containers | AGPL-3.0 | Accounts fallback |
| youtubeuploader (floor) | [porjo/youtubeuploader](https://github.com/porjo/youtubeuploader) | not checked | Apache-2.0 | YouTube publish floor |

**What to customise** (all effort figures are estimates, not measurements)

| Customisation | Job | Effort (estimate) |
|---|---|---|
| Job-folder bridge into OpenMontage; hub approval recorded as `approval_policy` | Video | ~1 day |
| Vertical defaults, HyperFrames lock, portrait brand playbook, education skill | Video | ~0.5 day |
| Kokoro and Parakeet tools, own-WAV option, `align-captions.mjs` step | Video | ~1 day |
| Safe-zone and loudness gates; export to both `output\` names with SHA-256 | Video | ~0.5 day |
| OpenMontage Windows setup and patches (venv Python, UTF-8, PowerShell hooks) | Video | ~1 day |
| Gemini URL brief script with a fixed JSON schema | YouTube research | ~0.5 day |
| kirbah allow-list, cache off, 30-day cache folder with auto-delete | YouTube research | ~2–3 hours |
| Analyser loop over `references\` with the downloader disabled | YouTube research | ~2 hours |
| contentskills install, education rubric, personal hook file | Instagram, LinkedIn | ~0.5 day |
| Business Discovery script and second Meta app with a Page | Instagram research | ~0.5–1 day |
| reels-analyzer install and `profile.json` export from SQLite | Instagram | ~0.5 day |
| GPT Researcher with `DOC_PATH` and a Tavily key | LinkedIn research | ~1–2 hours |
| YouTube collector (24 h, 72 h, 7 d; monthly Reporting API download) | YouTube analytics | ~1 day |
| conorbronsdon MCP build and credential file | YouTube analytics | ~1 hour |
| Instagram collector with per-media-type metric lists | Instagram analytics | ~0.5 day |
| PostPerformance parser with upsert by post ID | LinkedIn analytics | ~0.5 day |
| SQLite plus Datasette on 127.0.0.1 | All analytics | ~1–2 hours |
| Recommender: relative outcome, shrinkage, Thompson sampling, gates, monthly self-check | All analytics | ~1–2 days |
| TryPost compose on 127.0.0.1, three developer apps, R2/S3, "agents" member, MCP sign-ins | Accounts | ~1–2 days |
| Optional bridge from hub Approve all to TryPost's approve API | Accounts | ~0.5 day |
| Comment digests and approved-reply script | Accounts | ~1 day |

**Install order**

| Step | Install | Why at this point | Passes when |
|---|---|---|---|
| 1 | Folder contract and export step on his current HyperFrames path | Correctly named `output\` files from day one, no new download | Both files exist with the same SHA-256 |
| 2 | TryPost with the three developer apps and the "agents" member | Publishing with approval starts the data clock | An agent-made post lands as pending over localhost MCP; if MCP sign-in fails, use the floor scripts |
| 3 | Collectors, SQLite, Datasette, conorbronsdon and ig-mcp read tools | The recommender needs about 30 posts per platform | First 24-hour rows appear |
| 4 | OpenMontage one-day trial on one video with raw footage and one reference | Largest install and Windows risk | A full run reaches `output\`; otherwise switch to Orkas |
| 5 | YouTube research: kirbah, Gemini script, analyser loop | Builds on OpenMontage | One brief for tomorrow's topic |
| 6 | Instagram research: contentskills, vyral skills, reels-analyzer; Business Discovery once a Page is linked | Needs saved Reels and, later, a second Meta app | One recipe from one saved Reel |
| 7 | LinkedIn: GPT Researcher, post-writer and grader, PostPerformance parser | Reuses contentskills | One graded post; the first export ingested |
| 8 | Recommender on, per platform, after about 30 posts; monthly self-check | Needs data | It prints "not enough data" honestly until it has some |
| 9 | Comment digests and approved replies | Least urgent | One digest file per video |

Disk is not a constraint at 171 GB free. RAM is: do not run TryPost's containers, a render and Open Notebook at the same time, and keep the WSL2 cap in place.

**Avoid list**

| Avoid | Why |
|---|---|
| Apify actors in the automated chain; Firecrawl self-hosting | Terms breach and no gain, respectively (see above) |
| MoneyPrinterTurbo, OpenShorts, darkzOGx/youtube-automation-agent | Stock-plus-TTS mass production, AI actors, aggregator posting, or "runs a YouTube channel end to end" |
| OpenMotion, HyperFrames Reverse, reelmimic | Recreate other creators' videos; drift toward reused content |
| agent-video-toolkit, Pixelle-Video, byjlw/video-analyzer local mode | Need a cloud or NVIDIA GPU, or 16 GB RAM and 12 GB VRAM |
| short-video-maker, STORM, open_deep_research, pytrends | Archived or stale |
| Mixpost Lite, Socioboard, n8n as a base | Missing platforms, dormant, or no Instagram node and no LinkedIn video |
| TubeDesk with defaults; pauling-ai unfiltered; ig-mcp write tools; Postiz MCP without a wrapper | Can change or publish without his approval |
| Kestrel, ViralMint, Open-Tube-SEO, youtube-comment-downloader, yt-dlp on others' Shorts | Scraping or downloading against YouTube's or Meta's terms |
| instagrapi, stickerdaniel/linkedin-mcp-server, easy-uploader | Unofficial APIs, logged-in browser sessions or Selenium uploads |
| head-of-content; contentskills' Blotato scheduler | macOS and paid scrapers; third-party paid publishing |
| Free-tier Gemini for unpublished footage | Inputs may be used for training and read by reviewers |
| Copying code from Post Pulse or unlicensed repos | Non-commercial or no licence |

**AGPL in practice.** OpenMontage, TryPost, Postiz and Firecrawl are AGPL-3.0. Four rules cover everything he needs ([LICENSE](https://github.com/OpenMontageInc/OpenMontage/blob/main/LICENSE)):
- Running them privately, even modified, carries no conditions (§2).
- The videos and posts they produce are his, because output is covered only if it is itself a covered work (§2).
- The source-sharing duty applies only when other people interact with his modified copy over a network (§13). Keep Backlot, TryPost and Postiz on 127.0.0.1 and do not share them.
- Never paste AGPL code into the hub. Call these programs as separate tools through a CLI, a subprocess or MCP, and if he ever publishes a fork, publish it under AGPL.

## Conclusion

The deciding variable in this stack is the access each platform grants, not tool quality. The same person, the same video and the same laptop end up with three research architectures:
- automated and official on YouTube;
- hand-curated, then machine-analysed on Instagram;
- notes-driven on LinkedIn.

Optimisation divides the work by what each API measures best: YouTube's retention for topics and structure, Instagram's skip rate and Trial Reels for hooks, and LinkedIn's saves and sends for the text angle. At one post a day, the recommender's most useful early output is an honest "not enough data". A virality score that has never been checked against his own numbers would only add noise.

The strongest safety property is structural. Agents connect to the publisher as a member who cannot publish. Agents that read web pages, where the Firecrawl documentation showed that instructions can hide, therefore never hold the power to post. Every recommendation above rests on READMEs, source files and official documents; none was run on his machine. The first week should go to the two smoke tests that could change the plan: OpenMontage on Windows, and TryPost's MCP sign-in on localhost. Most of the remaining risk sits in very young repositories (TryPost, Orkas, conorbronsdon, reels-analyzer). For each, re-check the last push and archive status before adopting, and keep the simple floor scripts working as the escape hatch.
