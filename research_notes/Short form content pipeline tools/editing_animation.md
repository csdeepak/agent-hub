# Automated video editing and launch-video-style animation for 9:16 Shorts/Reels (headless, Windows 11, Claude Code / Codex CLI) — as of December 2026

Research notes. Source-verification status: everything under "Cited Findings" was read this session (8 Dec 2026), either from live web pages or from the brag plugin that is installed locally (v0.4.0, `C:\Users\csdee\.claude\plugins\marketplaces\brag`, last upstream commit `cb89b9f` dated 2026-10-01). Items I know from background knowledge but did not re-check are kept out of Cited Findings and listed under "Gaps" or labelled as unverified inferences.

---

## Q1. HyperFrames and the brag / brag-slim skills: what they are and how they compare with Remotion, Motion Canvas and Revideo

### Takeaway
HyperFrames (made by HeyGen, Apache-2.0) renders seekable HTML/CSS/JS compositions to MP4/WebM/MOV/GIF by stepping frame by frame through headless Chrome (Puppeteer) and encoding with FFmpeg. By late 2026 it has grown from an "HTML-to-video" renderer into an agent-first editor: it transcribes, generates TTS, detects beats, normalises audio and checks Shorts/Reels safe zones, all from one CLI, and agents can author it in plain HTML with no build step. It runs on Windows (Node ≥22, FFmpeg), with some Windows caveats, and telemetry is on by default. brag (MIT) is a Claude Code/Codex skill that wraps HyperFrames in an opinionated 15–25 s "launch video" workflow. brag-slim drops HyperFrames and lets the model build and render the video with whatever tools are on the machine. The brag pattern (plan → storyboard → HTML composition → `check` → render → poster frame → share copy) transfers well to daily study videos, but the creative rules need retuning.

### Cited Findings

**HyperFrames: identity, licence, scale**
- Official repo: `heygen-com/hyperframes`. The repo description now reads "Open-source AI video editor: edit your own footage, or create and remake any video with Claude Code, Codex or the free Studio app." Licence Apache 2.0. The GitHub page showed 97.1k stars, 9.3k forks, 8,749 commits on `main`, and 109 open issues / 155 open PRs. The releases section did not render, so I could not see the latest version or date. — [GitHub heygen-com/hyperframes](https://github.com/heygen-com/hyperframes)
- Earlier README text describes it as a free, open-source framework for turning HTML, CSS, media and seekable animations into deterministic MP4s. Several GitHub results are forks or mirrors (bloxy-studios, js0980420 and others), so use only the heygen-com repo. — [README (raw)](https://raw.githubusercontent.com/heygen-com/hyperframes/89edb0af0059fc599ec7b17c1078ab49a46d9da2/README.md); [search results listing forks](https://github.com/bloxy-studios/hyperframes)
- Monorepo packages:
  - `hyperframes` (CLI)
  - `@hyperframes/core` (types, parsers, linter, runtime, frame adapters)
  - `@hyperframes/engine` ("Seekable page-to-video capture engine using Puppeteer and FFmpeg")
  - `@hyperframes/producer` (capture, encode, audio mix)
  - `@hyperframes/studio` (browser editor UI)
  - `@hyperframes/player` (`<hyperframes-player>` web component)
  - `@hyperframes/shader-transitions` (WebGL transitions)
  - `@hyperframes/aws-lambda`
  
  — [GitHub heygen-com/hyperframes](https://github.com/heygen-com/hyperframes)

**How rendering works**
- The renderer seeks each frame in headless Chrome and encodes the captures with FFmpeg, so the same input gives the same video.
- Animation support goes through adapters: GSAP, CSS animations, Lottie, Three.js, Anime.js, WAAPI, or a custom frame adapter. The example uses a paused GSAP timeline registered on `window.__timelines`.
- No React and no build step: an `index.html` composition plays as-is.
- Renders can run locally, in Docker, in HeyGen's cloud (`hyperframes cloud render`), or on AWS Lambda.

  — [GitHub heygen-com/hyperframes](https://github.com/heygen-com/hyperframes)
- Requirements: Node.js 22.19+ and FFmpeg. Older Node fails with `node_version_unsupported`. — [GitHub](https://github.com/heygen-com/hyperframes); [CLI docs](https://hyperframes.heygen.com/packages/cli)

**CLI surface relevant to a headless agent** (all from the official CLI reference)
- Authoring and setup:
  - `init` scaffolds a project. Options: `--resolution` with presets including `portrait` 1080×1920, `portrait-1440p` 1440×2560, `portrait-4k` 2160×3840, plus square and landscape variants; `--video`/`--audio` to start from footage (auto-transcribes and patches captions into the HTML unless `--skip-transcribe`); `--tailwind`; `--non-interactive`.
  - `add <block>` installs a catalog block.
  - `catalog --json`.
  - `capture` pulls a public website into a folder.
- Media tools:
  - `transcribe` gives word-level timestamps. Engine `auto` uses Parakeet if installed (25 languages), otherwise whisper.cpp with models `tiny.en`…`large-v3` (default `small.en`; `medium.en` recommended for music or noisy audio). It can export `--to srt|vtt`.
  - `tts` runs Kokoro-82M locally with no API key. Output defaults to `speech.wav`; options `--voice`, `--speed`, `--list`.
  - `remove-background` writes transparent WebM, MOV or PNG.
  - Also: `beats`, `audio`, `normalize-audio` (loudness matching), `media-treatment`.
- QA:
  - `lint` is static and needs no browser.
  - `check` is a browser gate covering runtime errors, layout, motion, contrast, craft and audio. `check --safe-zone` warns against TikTok/Reels/Shorts safe areas on 9:16; `standard` checks 10% title-safe margins.
  - `snapshot` captures PNG key frames without a full render. Flags include `--at`, `--frames`, `--zoom`, `--review` (beat and seam frames) and `--describe` (needs a Gemini key).
  - `doctor` checks Node, FFmpeg, FFprobe, Chrome, Docker, CPU, memory and disk; it fails if the frames cache has <2 GB free. `--json` makes it agent-readable.
- Render: `render` with these flags:
  - `-o`: output path.
  - `--fps`: 1–240 or rational; default 30.
  - `--quality`: `draft`, `standard`, `looks` (default, CRF 16), `high`/`delivery`.
  - `--workers`: 1–24, auto by default; each worker is a separate Chrome of about 256 MB.
  - `--docker`: deterministic output.
  - `--format`: mp4 (default), webm/mov (with alpha), gif, png-sequence, hls.
  - `--crf` or `--video-bitrate`, not both.
  - `--gpu`: NVENC/AMF/QSV/VideoToolbox/VAAPI encode.
  - `--hdr`/`--sdr`.
- Other: `preview` (Studio on port 3002), `browser ensure|path|clear`, `upgrade`, `cloud`/`lambda`/`cloudrun`, `share`, `auth`, `billing`, `telemetry`.

  — [HyperFrames CLI reference](https://hyperframes.heygen.com/packages/cli)
- The rendering guide lists fps 24/30/60 (default 30) and says 4 workers is usually the sweet spot. Docker mode is slower but guarantees identical output across platforms. Usage: `npx hyperframes render --docker -o output.mp4`, which needs Docker running. — [Rendering guide](https://hyperframes.heygen.com/guides/rendering); [Producer docs](https://hyperframes.heygen.com/packages/producer)

**Windows specifics**
- `PRODUCER_WINDOWS_BEGINFRAME=true` makes BeginFrame capture opt-in on Windows, which implies the default on Windows is the slower screenshot-capture path.
- Windows Smart App Control / App Control may block `sharp`'s native library. Frames still render, but contact sheets and `--against` comparison sheets are skipped.
- Credentials and resume tokens live under `%LOCALAPPDATA%\hyperframes`.
- `cloud render` refuses UNC and device paths.

  — [CLI reference](https://hyperframes.heygen.com/packages/cli)
- Parakeet (the transcription model) installs on Windows x64/ia32. The Studio desktop app is offered for Windows. — [CLI reference](https://hyperframes.heygen.com/packages/cli); [HyperFrames site](https://hyperframes.heygen.com/)
- A known render failure: "Protocol error (HeadlessExperimental.beginFrame)", or a 120 s hang, when system Chrome lacks BeginFrame support. Reported fixes: hyperframes ≥0.4.2 auto-detects this and falls back to screenshot mode, or install chrome-headless-shell. This comes from a third-party mirror of the official troubleshooting doc and references hyperframes#294. — [Troubleshooting mirror](https://hermesmeta.tail0479ba.ts.net/optional-skills/creative/hyperframes/references/troubleshooting.md); official page at [hyperframes.heygen.com/guides/troubleshooting](https://hyperframes.heygen.com/guides/troubleshooting) was not fetched
- Telemetry is on by default. Usage is tied to a random install ID, or to your HeyGen account once you sign in. Disable it with `npx hyperframes telemetry disable`, `HYPERFRAMES_NO_TELEMETRY=1` or `DO_NOT_TRACK=1`. — [CLI reference](https://hyperframes.heygen.com/packages/cli)

**Agent authoring**
- Nine published agent skills:
  - Core: `/hyperframes`, `/hyperframes-cli`, `/hyperframes-registry`, `/media-use`, `/reverse-any-video`, `/style-sampling`.
  - On demand: `/figma`, `/slideshow`, `/remotion-to-hyperframes`.
  - Install with `npx hyperframes skills update`.

  — [GitHub](https://github.com/heygen-com/hyperframes)
- The homepage pitches: auto captions with word-by-word animation; removal of silences and filler words; Shorts/Reels with captions; long-video-to-clips; talking heads with B-roll; product demos; "website-to-video"; "195 effects"; a "Recreate" mode for viral videos; brand kits. An "animated captions" tool and a catalog of blocks/transitions also exist. These are vendor marketing claims. — [hyperframes.heygen.com](https://hyperframes.heygen.com/); [catalog](https://hyperframes.heygen.com/catalog)
- Example catalog blocks named in the README: `flash-through-white`, `instagram-follow`, `data-chart`. — [GitHub](https://github.com/heygen-com/hyperframes)

**Comparison with Remotion, Motion Canvas and Revideo**
- HyperFrames' own comparison page (vendor-biased):
  - Remotion is source-available. It is free for individuals, non-profits and companies of up to 3 people; paid tiers are $25/month per seat for creators, or $0.01 per automated render with a $100/month minimum; Enterprise from $500/month.
  - Remotion authoring is React/TypeScript with a bundler. It renders via Chromium locally, in Docker, on Lambda or client-side, with codecs H.264/H.265/VP8/VP9/AV1/ProRes/GIF.
  - HyperFrames outputs MP4/WebM/MOV/GIF/PNG/HLS. It has an optional Studio Pro at $25/month.
  - The page quotes stars of 91,700+ (HyperFrames) vs 76,200+ (Remotion) and concedes Remotion has "more years of production use".
  - It says Remotion's hosted docs MCP server shut down on 26 Oct 2026.
  - It gives no render-speed benchmarks.

  — [hyperframes.studio/vs/remotion](https://hyperframes.studio/vs/remotion) (vendor page)
- The HyperFrames README calls the project "inspired by" Remotion and says both use headless Chrome + FFmpeg. — [GitHub](https://github.com/heygen-com/hyperframes)
- Motion Canvas is MIT-licensed. It is a TypeScript generator-based sequence that plays back on a canvas, and is strong for precise vector/explainer animation. Revideo is described as a Motion Canvas fork that adds headless rendering, audio and a library-first API. — [pkgpulse comparison](https://www.pkgpulse.com/guides/remotion-vs-motion-canvas-vs-revideo-programmatic-video-2026); [Remotion's Motion Canvas comparison](https://www.remotion.dev/docs/compare/motion-canvas)
- Revideo repo: MIT, 4.3k stars, ~226 forks, 1,143 commits; no releases shown, no deprecation notice. It offers headless `renderVideo()` and a CLI render endpoint, and runs wherever Node plus a headless browser run (for example Cloud Run).
  - Conflict on lineage: the fetched README says Revideo "borrows concepts from Remotion and Rive" and does not mention Motion Canvas, while third-party guides call it a Motion Canvas fork. One AutoAE page even calls it a Remotion fork, which is the least credible version.

  — [GitHub redotvideo/revideo](https://github.com/redotvideo/revideo); [AutoAE Revideo vs Remotion](https://autoae.online/blog/revideo-vs-remotion-2026)

**brag and brag-slim (read from the installed plugin v0.4.0)**
- Who and what:
  - Author: Shunit Haviv Hakimi. Repo `latent-spaces/brag`. MIT licence. Manifest description: "Turn the current project into a short, polished, shareable launch video using Hyperframes."
  - Installs on Claude Code (`/plugin marketplace add latent-spaces/brag`, then `/plugin install brag@brag`) and Codex (`codex plugin marketplace add latent-spaces/brag`, then `codex plugin add brag@brag`), or via `npx skills add`.
  - Requirements: Node 22+, FFmpeg on PATH, and `npx hyperframes` (verify with `npx hyperframes doctor`).
  - A hosted version, letsbrag.app, takes a site link and returns a 20 s video.

  — [latent-spaces/brag README / plugin.json](https://github.com/latent-spaces/brag)
- Windows note in the README: the repo's skill-discovery folders are symlinks. Cloning needs `git config core.symlinks true` plus Developer Mode or Admin rights; otherwise copy `skills/brag/` manually. — [brag README](https://github.com/latent-spaces/brag)
- What `/brag` produces:
  - Output folder `brag-output/` (timestamped if one already exists) containing `brag-plan.md` (rubric + storyboard), `composition-brief.md`, `composition/` (a HyperFrames project), `brag.mp4`, `brag.jpg` (poster) and `share-copy.txt`.
  - Options: `--tone`, `--format landscape|vertical|square` (default landscape), `--duration` (auto 15–25 s), `--no-music`, `--no-sfx`, `--title`, `--voice`. Voice is opt-in Kokoro narration via `npx hyperframes tts`.
  - Seven tone presets: default, polished, yc-parody, chaotic, deadpan, cinematic, app-store.

  — [brag skills/brag/SKILL.md](https://github.com/latent-spaces/brag)
- brag's creative laws:
  - 15–25 s.
  - Readability: a short label stays ~0.8 s once settled; a sentence gets ~0.3 s per word ("fast-in, then hold").
  - "Show the thing": real UI or copy.
  - Banned generic SaaS language.
  - The hook lands in the first 2 s.
  - Shape: Hook (2–3 s) → Reveal (2–4 s) → 2–3 highlights (5–12 s) → Punchline/outro (2–4 s).

  — [brag SKILL.md](https://github.com/latent-spaces/brag)
- brag's pipeline mechanics:
  - `npx hyperframes check` is the single pre-render gate, and WCAG contrast failures count as errors.
  - Optional `npx hyperframes snapshot`, then `npx hyperframes render --quality draft|high --output ../brag.mp4`.
  - Poster: `ffmpeg -ss <t> -i brag.mp4 -frames:v 1 -q:v 2 brag.jpg` at a settled beat. It is then baked in as frame 0 with an `overlay=0:0:enable='eq(n,0)'` filter, re-encoded `libx264 -crf 18 -preset slow -pix_fmt yuv420p -movflags +faststart` with audio copied. The skill's reasoning: Slack, X and Discord regenerate thumbnails from frame 0.

  — [brag references/step-4-deliver.md](https://github.com/latent-spaces/brag)
- Beat sync in brag:
  - Cue sources: bundled cue JSON for 5 bundled "Happy Beats / Business Moves" tracks by ende.app; `analyze_music_cues.py`, which needs Python and is run via `uv`; or `npx hyperframes beats`, which needs HyperFrames ≥0.6.99 and outputs a beat grid with a 0–1 `strength`.
  - Rules: lock 1–3 major reveals to strong cues within ±0.15 s, and snap sequential items to consecutive beats within ±0.10 s. Do not reveal a new text line on every beat when beats are <0.6 s apart.
  - SFX are from Kenney.
  - Music is set at `data-volume="0.35"`, and assets must be copied into `composition/assets/`, because absolute paths silently fail.

  — [brag references/audio.md, step-3-compose.md](https://github.com/latent-spaces/brag)
- brag-slim:
  - A single file with no bundled assets and no HyperFrames: "built entirely by the model with the tools already on the machine". Format defaults to 1920×1080 at 30 fps (vertical is 1080×1920), about 20 s.
  - Accepts a project directory or a website URL. For URLs it renders the page headlessly, dismisses cookie banners and scrolls section by section.
  - Rules: every frame is a pure function of time; wait for fonts and images; check stills from every scene and mid-transition; avoid muddy crossfades by staggering or dipping through the background. Music and SFX are "written as one piece".
  - On Opus 5.5, `/brag` auto-switches to brag-slim unless `--full` or `--voice` is given.

  — [brag skills/brag-slim/SKILL.md](https://github.com/latent-spaces/brag)

### Inferences
- For an agent on Windows, HyperFrames is currently the most "agent-native" option. Compositions are plain HTML that an LLM already writes well. `check --safe-zone`, `snapshot --json` and `doctor --json` give the agent machine-readable QA, and transcribe, TTS, beats and normalize-audio remove the need for separate Whisper, Kokoro and loudness tools. Remotion is the mature alternative but needs a commercial licence for companies of 4 or more people (not an issue for a single student). Motion Canvas suits hand-tuned explainer animation (math or diagram style), but it is editor-centric; Revideo is its headless-friendly variant, with unclear maintenance.
- On Windows, expect slower renders unless BeginFrame is enabled (`PRODUCER_WINDOWS_BEGINFRAME=true`) or chrome-headless-shell is installed. Use `--docker` only if Docker Desktop is available. Set `HYPERFRAMES_NO_TELEMETRY=1` in the agent's environment for privacy.
- Generalising brag to daily study videos means swapping the input stage. Instead of "read project code / website", use topic notes or a script, a code snippet, and a screen recording. Keep the plan → storyboard → HTML composition → `check --safe-zone` → render → poster → caption pipeline, and run with `--format vertical` (1080×1920). Three of brag's laws carry over directly: hook in 2 s, reading-time floors, and "show the thing", which for study videos means real code, diagrams or a terminal. Two need relaxing: the 15–25 s ceiling (study Shorts often need 30–90 s) and launch-hype tones (polished or deadpan fit better). brag-slim's "every frame is a pure function of time" rule is the key correctness constraint for any HTML-driven renderer.
- The bundled music is licensed for brag use. Check the licence before reusing ende.app tracks in monetised channel content (see Gaps).

### Gaps
- The latest HyperFrames release number and date could not be read: the GitHub releases panel did not render and the CLI page did not show versions. HyperFrames-specific Windows GitHub issues were not found.
- Whether HyperFrames cloud render or Studio Pro is required for any feature an agent would need was not confirmed. The local CLI appears fully functional.
- The ende.app music licence terms for redistribution or monetisation were not checked.
- Revideo's maintenance status in 2026 (last release date) is unknown. Motion Canvas's current release cadence was not checked.
- I found no independent render-speed benchmarks of HyperFrames vs Remotion.

---

## Q2. Automatic editing tools: which can be driven headless from a CLI on Windows

### Takeaway
Fully headless, free and scriptable on Windows: FFmpeg, auto-editor (public domain; silence and motion cuts, exports NLE timelines), and MLT `melt`, which renders Shotcut/Kdenlive `.mlt` XML. LosslessCut is automatable only through an experimental HTTP API on a running GUI instance. DaVinci Resolve's Python scripting moved to Studio-only in v21.1 (Sept 2026), so the free edition is no longer scriptable. Adobe is paid and in the middle of an ExtendScript→UXP migration. CapCut has no public editing API and its asset licences restrict commercial use. Descript has an async API with an "agent edit" endpoint for paying users (cloud, credit-metered).

### Cited Findings
- **auto-editor** (WyattBlue):
  - Licence: Unlicense / public domain; the hosted app's assets are separately proprietary. 6.4k stars, 816 forks. Written in Nim.
  - Key flags: `--margin` (default 0.2 s; asymmetric `0.3s,1.5sec`); `--edit audio:threshold=0.04` (default) or `audio:-19dB`; `--edit motion:threshold=0.02`.
  - Exports: `premiere`, `resolve`, `final-cut-pro`, `shotcut`, `kdenlive`, `edl`, `clip-sequence`.
  - Labelled edit classes (`--edit:N`/`--when:N`, up to 255), e.g. `--when:2 speed:1.5` to speed up segments.
  - Ships an agent skill (`npx skills add WyattBlue/auto-editor`). Install guide at auto-editor.com/installing; latest release number was not shown.

  — [GitHub WyattBlue/auto-editor](https://github.com/WyattBlue/auto-editor)
- **MLT / melt (Shotcut, Kdenlive)**:
  - Shotcut project files are MLT XML and can be rendered with `melt project.mlt -consumer avformat:out.mp4`.
  - Shotcut's "export job XML" contains a `<consumer>` element with all encode settings, so it can be saved as `.mlt` and passed to melt.
  - Windows example: `path\to\Shotcut\melt -consumer avformat target=output.mp4 ... project.mlt`.
  - `LC_ALL=C` avoids locale numeric bugs.
  - `QT_QPA_PLATFORM=offscreen` is documented for headless macOS; Windows is unconfirmed.
  - One user on a headless box reported melt only stopping with a forced kill.

  — [Shotcut forum: command line rendering](https://forum.shotcut.org/t/command-line-rendering/4984); [Shotcut forum: export at the command line](https://forum.shotcut.org/t/export-at-the-command-line/44067); [MLT headless (macOS)](https://mltframework.org/docs/headlessmacos/); [KDE discuss: melt in a Windows batch file](https://discuss.kde.org/t/running-melt-from-the-command-line-in-windows-batch-file/22705); [Shotcut forum: headless export issue](https://forum.shotcut.org/t/failing-to-run-export-on-other-headless-machine/28530)
- **LosslessCut** (mifi):
  - Controllable through an HTTP API when launched with `--http-api`. The docs call it experimental and say it may change at any time.
  - Current docs show `POST /api/action/:action`, including export and seek-style actions and an await-event endpoint for export completion. An older version used `POST /api/shortcuts/action`, mirroring `--keyboard-action`.
  - The CLI page says the API cannot open files, but newer API docs list an `openFiles` action, so the sources conflict.

  — [LosslessCut API docs](https://mifi.github.io/lossless-cut/api.html); [LosslessCut CLI docs](https://mifi.github.io/lossless-cut/cli.html); [v3.61.0 api.md mirror](https://git.morozoff.pro/aiden/lossless-cut/src/tag/v3.61.0/api.md)
- **DaVinci Resolve**:
  - Resolve 21.1 release notes: "We have moved the ability to script in Python to the Studio version." Puget Systems says Blackmagic "entirely removed scripting support from the free edition" and that there are no simple workarounds; Free v21.0 is the last scriptable free build. Article dated 10 Sep 2026. — [Puget Systems](https://www.pugetsystems.com/blog/2026/09/10/how-davinci-resolve-free-v21-1-scripting-changes-affect-puget-bench/)
  - Resolve's scripting docs describe a headless `-nogui` launch option, in the context of the Studio API. — [Resolve API intro (unofficial mirror of the README)](https://resolvedevdoc.readthedocs.io/en/latest/API_intro.html)
  - Community "free edition" MCP workarounds (UI automation, in-app scripts over localhost) are unofficial. — [davinci-resolve-mcp-free](https://github.com/emircbngl/davinci-resolve-mcp-free)
- **Adobe Premiere / After Effects (paid)**:
  - Premiere moved third-party scripting to UXP as of November 2025. ExtendScript integrations stay supported "through September 2026".
  - Premiere v25.6.0 is listed as the official UXP release, and UXP is "approaching parity" with CEP/ExtendScript.
  - 2026 user reports describe ExtendScript calls failing silently in v26.x.

  — [Premiere UXP intro](https://developer.adobe.com/premiere-pro/uxp/introduction/); [UXP changelog](https://developer.adobe.com/premiere-pro/uxp/changelog); [ExtendScript migration guide](https://developer.adobe.com/premiere-pro/uxp/resources/migration_guides/extendscript); [Adobe community bug report](https://community.adobe.com/bug-reports-728/extendscript-failures-setvalue-and-trackitem-start-not-working-in-v26-x-1556792)
- **CapCut**:
  - The Materials License Agreement splits assets into "Commercial Use" and non-commercial materials. Content that mixes dual-use and non-commercial material is limited to personal, non-commercial use.
  - The US Terms of Service were last updated 15 Apr 2026 and govern the relationship with TikTok USDS Joint Venture LLC.
  - The June 2025 terms update drew criticism over broad licence grants on user content.
  - No public editing API or automation terms were found.

  — [CapCut Materials License Agreement](https://www.capcut.com/clause/material-license-agreement); [CapCut legal protections](https://www.capcut.com/trust/legal); [TechRadar on the terms change](https://www.techradar.com/pro/popular-video-editing-app-capcut-wants-to-use-any-content-you-produce-for-free-forever-heres-what-you-should-know)
- **Descript API**:
  - API access is available to all paying users at no extra cost and draws on plan AI credits and media minutes. Tokens are scoped to a Drive.
  - Flow: import media → "agent edit" (runs the Underlord agent from a one-shot prompt, async) → poll the job ID.
  - Some partner endpoints ("Edit in Descript") need contact with Descript.

  — [Descript help: API](https://help.descript.com/api-and-mcp/api); [Descript help: other endpoints](https://help.descript.com/api-and-mcp/other-endpoints); [descript.com/api](https://descript.com/api)

### Inferences
- Recommended headless stack on Windows:
  1. auto-editor for silence and jump cuts on talking-head or screen-recording footage, either rendering directly or exporting a Shotcut/Kdenlive timeline.
  2. FFmpeg filtergraphs for zooms, crops, overlays and transitions.
  3. HyperFrames for animated text, overlays and motion-design segments, then FFmpeg concat or overlay to merge.

  `melt` is useful if the agent wants an editable NLE project a human can open later in Shotcut or Kdenlive.
- Avoid as the automation backbone:
  - DaVinci Resolve Free: no scripting from 21.1. Pinning v21.0 is a fragile workaround.
  - Adobe: paid, GUI-bound, API in flux.
  - CapCut: no API; GUI automation would be brittle and terms-risky; non-commercial asset restrictions.
  - Descript: paid, cloud-only, credit-metered, so per-video cost and an upload of the footage.
- libopenshot (OpenShot's C++ library with Python bindings) can in principle be scripted headlessly, but I did not verify its current state this session (see Gaps).

### Gaps
- libopenshot / OpenShot: licence (believed LGPL/GPL), last release, and Windows Python-binding availability not verified this session.
- Kdenlive's own CLI renderer (`kdenlive_render`) and its Windows behaviour not verified.
- auto-editor's latest version and Windows install method (pip vs standalone binary) not captured; see auto-editor.com/installing.
- After Effects `aerender` (CLI renderer) status in 2026 not found in search results; Adobe Media Encoder automation not verified.
- Resolve 21.1: whether the internal Workspace > Scripts console or Lua/Fusion scripts still work in Free is not stated in the Puget article.
- CapCut automated-access clauses: not found. I could not confirm whether scripting the desktop app breaches the ToS.

---

## Q3. Short-form editing techniques that can be automated, and the tools for each

### Takeaway
Nearly every short-form "polish" technique can be done headlessly. Use HyperFrames, Remotion or HTML compositions for anything typographic or motion-designed: hook text, animated captions, progress bars, end screens, frames, sticker pops, shader transitions. Use FFmpeg for crops, zooms, overlays, xfade transitions and concatenation. Use auto-editor for pacing. Auto-reframing 16:9 to 9:16 needs a face/subject tracker (MediaPipe/OpenCV-based tools or pyautoflip) plus a smoothed crop. Beat-synced cuts can come from `hyperframes beats` or brag's cue script.

### Cited Findings
- **Pacing / jump cuts**: auto-editor cuts silence (`audio:threshold`) or low motion (`motion:threshold`), pads with `--margin`, and can speed rather than cut segments. — [auto-editor](https://github.com/WyattBlue/auto-editor)
- **Animated captions and hook text**: HyperFrames `init --video` auto-transcribes (whisper.cpp or Parakeet) and patches word-level captions into the HTML; `transcribe --to srt|vtt` exports sidecars. The site advertises word-by-word animated captions and a dedicated animated-captions tool. — [HyperFrames CLI](https://hyperframes.heygen.com/packages/cli); [HyperFrames site](https://hyperframes.heygen.com/)
- **Silence and filler-word removal, talking-head + B-roll, long-video-to-clips**: advertised HyperFrames use cases (vendor claims, not tested). — [HyperFrames site](https://hyperframes.heygen.com/)
- **Transitions**: `@hyperframes/shader-transitions` provides WebGL shader transitions; catalog blocks include `flash-through-white`. brag-slim warns that a plain crossfade between busy layouts makes a "muddy double exposure" and advises a stagger or a dip through the background. brag's tone table maps tones to cut styles (hard cuts for yc-parody, flash/zoom cuts for chaotic, wipes for cinematic, smooth slides for app-store). — [HyperFrames GitHub](https://github.com/heygen-com/hyperframes); [brag-slim SKILL.md](https://github.com/latent-spaces/brag)
- **Cut-on-beat**: `npx hyperframes beats <dir>` (≥0.6.99) writes a beat grid with normalised strength. brag's `analyze_music_cues.py` writes `beats` and `strongCues` (`strong_beat`/`onset_peak`). Snap rules: ±0.15 s for major reveals, ±0.10 s for sequential items. — [brag audio.md / step-3-compose.md](https://github.com/latent-spaces/brag)
- **Background removal for sticker or cut-out overlays**: `hyperframes remove-background` outputs transparent WebM/MOV/PNG using a local model. — [HyperFrames CLI](https://hyperframes.heygen.com/packages/cli)
- **Auto-reframe 16:9 → 9:16**:
  - Google AutoFlip (2020) is an open-source intelligent reframing framework built on MediaPipe. — [Google Research blog](https://research.google/blog/autoflip-an-open-source-framework-for-intelligent-video-reframing/)
  - `pyautoflip` wraps it with a CLI: `pyautoflip reframe -i in.mp4 -o out.mp4 --aspect-ratio 9:16` (example given with 1:1). — [PyPI pyautoflip](https://pypi.org/project/pyautoflip/)
  - OpenShorts (mutonby/openshorts) uses MediaPipe BlazeFace face detection for single-subject tracking crops. — [OpenShorts AI cropping docs](https://mintlify.wiki/mutonby/openshorts/features/ai-cropping)
  - autocrop-vertical exists as a SourceForge mirror of a GitHub project. — [SourceForge autocrop-vertical](https://sourceforge.net/projects/autocrop-vertical.mirror/)
- **Poster/cover frame**: extract a settled frame with `ffmpeg -ss`, then bake it as frame 0 so platforms that auto-pick frame 0 show it (brag recipe in Q1). — [brag step-4-deliver.md](https://github.com/latent-spaces/brag)
- **Readability timing**: a label holds ~0.8 s settled; a sentence gets ~0.3 s per word. Pace comes from motion and cuts, not from pulling text away early. — [brag SKILL.md](https://github.com/latent-spaces/brag)

### Inferences
Mapping of techniques to tools for a headless Windows agent. Items marked † are from background knowledge and were not re-verified this session.

| Technique | Primary tool | Notes |
|---|---|---|
| Hook text in first 1–2 s | HyperFrames composition (GSAP text) | Plan the hook first (brag law) |
| Animated word captions | `hyperframes transcribe` + caption block | or Whisper → ASS subtitles burned with FFmpeg `subtitles` filter† |
| Jump cuts / pacing | auto-editor | `--margin 0.1s` style tighter margins for Shorts |
| Punch-in zoom / Ken Burns | FFmpeg `zoompan` or `crop`+`scale` with time expressions†; or CSS/GSAP `transform: scale` in HyperFrames | HTML route gives easing curves for free |
| Auto-reframe to 9:16 | pyautoflip / MediaPipe face tracking → smoothed crop window → FFmpeg `crop` | Smooth the crop path (e.g. moving average) to avoid jitter |
| B-roll on keywords | Transcript word timestamps (hyperframes transcribe) → keyword match → overlay clip at word time | Needs a B-roll source (stock API or own library) |
| Cut-on-beat | `hyperframes beats` / brag cue script | Lock 1–3 major cuts, not every beat |
| Progress bar | HTML element whose width is a function of time; or FFmpeg `drawbox` with `t`-expression† | Pure function of time |
| Frames / borders / overlays | HTML layer, or FFmpeg `overlay` of a transparent PNG/WebM† | Keep within safe zones |
| Emoji / sticker pops | HTML elements with scale-bounce easing; `remove-background` for cut-outs | Pair with soft SFX (brag sound guidance) |
| Transitions | HyperFrames shader-transitions; FFmpeg `xfade` (built-in transition types, e.g. fade/wipe/slide/circle)† ; gl-transitions GLSL library† | Avoid muddy crossfades between busy layouts |
| End screen / CTA | HTML outro scene; final settled frame doubles as poster | |

- For study videos, the highest-value automations are: auto-editor on raw screen or voice recordings, HyperFrames captions plus hook text, punch-in zooms on code regions (crop to the editor pane), a progress bar, and an end-screen. Reframing is mostly unnecessary if the source is recorded at 1080×1920 or composed in HTML at 9:16.

### Gaps
- FFmpeg `xfade` transition list, `zoompan` behaviour and gl-transitions integration (ffmpeg-gl-transition needs a custom FFmpeg build) were not verified this session.
- Licences, maintenance and stars for pyautoflip, OpenShorts and autocrop-vertical were not verified. Google's MediaPipe AutoFlip solution may be deprecated in current MediaPipe (unverified).
- No evaluated open-source "B-roll on keyword" tool was found; this likely needs custom glue code.

---

## Q4. Screen recording and code-demo capture for study topics (headless) and automatic cleanup

### Takeaway
On Windows, an agent can capture without a GUI in several ways:
- FFmpeg `ddagrab` (Desktop Duplication API, GPU frames, pairs with NVENC/AMF/QSV) or the older, CPU-heavy `gdigrab`.
- OBS controlled over its built-in WebSocket v5 server, via several MCP servers or CLIs.
- Playwright `recordVideo` for browser-based demos. It gives deterministic, scripted browser footage and can be sized to the viewport.

Clean up with auto-editor (silences or idle motion), then crop or zoom with FFmpeg or HyperFrames.

### Cited Findings
- FFmpeg `ddagrab` is a lavfi source using the Windows Desktop Duplication API (Windows 8+). It returns only D3D11 hardware frames, for on-GPU encoding, e.g. `ffmpeg -f lavfi -i ddagrab -c:v h264_nvenc -cq 18 output.mp4`. `output_idx` selects the monitor. — [FFmpeg ddagrab docs (7.1 mirror)](https://ayosec.github.io/ffmpeg-filters-docs/7.1/Sources/Video/ddagrab.html); [FFmpeg wiki Capture/Desktop](https://trac.ffmpeg.org/wiki/Capture/Desktop)
- Known issues:
  - gdigrab silently stops at secure-desktop (UAC) prompts; ddagrab stops with an error. — [FFmpeg trac #9473](https://lists.ffmpeg.org/archives/list/ffmpeg-trac@ffmpeg.org/thread/GT3RIB2YWHQBGMSFHWAYMER4F74YPVRV/)
  - gdigrab sometimes fails to capture specific windows. — [FFmpeg trac #11542](https://ffmpeg.org/pipermail/ffmpeg-trac/2025-April/073242.html)
  - A newer Windows Graphics Capture source (`gfxcapture`) was reportedly merged; status unverified. — [FFmpeg trac #11598](https://trac.ffmpeg.org/ticket/11598)
- **Playwright**:
  - Library API: `browser.newContext({ recordVideo: { dir: 'videos/' } })`.
  - Default video size is the viewport scaled down to fit 800×800. Set the viewport (e.g. 1080×1920) and `size` to match the target.
  - Videos are saved when the context closes (`await context.close()`); `page.video().path()` is available after close.
  - Playwright Test supports `video: { mode, size, show }`, where `show.actions` overlays action highlights and titles.
  - The docs page does not state the file format (historically WebM).

  — [Playwright videos docs](https://playwright.dev/docs/videos)
- **OBS**:
  - OBS has shipped an obs-websocket server since v28; the default port is 4455.
  - MCP servers: `obs-mcp` (PyPI; scenes, sources, filters, audio, streaming, recording over obs-websocket v5); `obs-studio-mcp` (PyPI; `claude mcp add obs -s user -- uvx obs-studio-mcp`); `obs-controller` (100+ tools); npm `obs-mcp` / royshil/obs-mcp (needs OBS 31+); a Dart `obs_mcp`; xDarkzx/OBS_MCP.
  - None is official OBS.

  — [PyPI obs-mcp](https://pypi.org/project/obs-mcp/); [PyPI obs-studio-mcp](https://pypi.org/project/obs-studio-mcp/); [PyPI obs-controller](https://pypi.org/project/obs-controller/); [royshil/obs-mcp (LobeHub)](https://lobehub.com/mcp/royshil-obs-mcp); [Glama OBS_MCP](https://glama.ai/mcp/servers/xDarkzx/OBS_MCP)
- **Cleanup**: auto-editor `--edit motion:threshold=…` cuts low-motion (idle-screen) sections, which suits screen recordings; `audio:threshold` cuts dead air. — [auto-editor](https://github.com/WyattBlue/auto-editor)
- **Site capture**: HyperFrames `capture` pulls a public website into a folder for an agent to animate real markup, as opposed to screenshots. brag-slim prefers reusing real markup and CSS over panning across flat screenshots. — [HyperFrames CLI](https://hyperframes.heygen.com/packages/cli); [brag-slim](https://github.com/latent-spaces/brag)

### Inferences
- For code demos in study videos, the most reproducible path is not screen recording at all. Render the code in HTML (syntax-highlighted, typed-in character by character with GSAP) inside a HyperFrames composition at 1080×1920: crisp at any resolution, re-renderable, and editable by the agent. Use Playwright `recordVideo` for real browser interactions (set viewport 1080×1920, or record 16:9 and crop). Use ddagrab for IDE or terminal sessions that must be real, then auto-editor `motion` cleanup and an FFmpeg crop or zoom on the active pane.
- OBS via WebSocket or MCP is best when scene switching, webcam overlay or audio mixing is needed live. OBS still has to be running, minimised or in the tray, so it is "headless-controlled" rather than truly headless.

### Gaps
- OBS command-line launch flags (e.g. `--startrecording`, `--minimize-to-tray`) and the `obs-cmd` CLI were not verified this session.
- The Playwright output codec/container is not stated on the current docs page.
- Star counts, maintenance and Windows testing for the OBS MCP servers were not compared.

---

## Q5. Pre-posting quality checks an agent can run (safe zones, loudness, specs, duration, thumbnails)

### Takeaway
Target 1080×1920, 9:16, H.264 High profile, yuv420p, AAC-LC 48 kHz stereo, MP4 with faststart, at the source frame rate (30 fps typical), about 8 Mbps or more at 1080p30 (12 Mbps at 60 fps). Keep YouTube Shorts ≤3 min (square or vertical). Instagram Reels lengths are disputed (3 min vs 20 min), so keep reach-oriented Reels ≤3 min. Keep text out of the top ~14%, bottom ~35% and sides ~6% (Meta ads guidance, a reasonable proxy for organic). Aim for integrated loudness near −14 LUFS: YouTube turns down louder content and does not boost quieter. Bake a settled poster as frame 0 and export it as a JPG cover.

### Cited Findings
- **YouTube encoding guidance** (recommended settings):
  - Container: MP4 with no edit lists and the moov atom at the front (Fast Start).
  - Audio: AAC-LC (or Opus), stereo, 48 kHz.
  - Video: H.264 progressive, High Profile, 2 consecutive B-frames, closed GOP of half the frame rate, CABAC, VBR, 4:2:0.
  - Frame rate: upload at the recorded rate (24/25/30/48/50/60 common).
  - Bitrate: 1080p SDR at 8 Mbps (24–30 fps) or 12 Mbps (48–60 fps); 2160p at 35–45 or 53–68 Mbps.
  - Vertical or square is adapted automatically by the player.
  - Caveat: the page now says the settings are "only available to partners who use YouTube Studio Content Manager", though they remain the published guidance.

  — [YouTube Help: Recommended upload encoding settings](https://support.google.com/youtube/answer/1722171)
- **YouTube Shorts length**: videos uploaded after 15 Oct 2024 with a square or vertical aspect ratio up to 3 minutes are categorised as Shorts. Horizontal videos do not qualify. There is no official minimum. Third-party guides say not to bake black padding bars into the file. — [YouTube Help: three-minute Shorts](https://support.google.com/youtube/answer/15424877?hl=en); [vidIQ Shorts size guide](https://vidiq.com/blog/post/youtube-shorts-vertical-video)
- **Instagram Reels length** (conflicting sources):
  - Several 2026 sources say the Help Center allows recording and editing Reels up to 20 minutes, but Reels over 3 minutes are not recommended to new audiences. — [Creatorflow](https://creatorflow.so/blog/how-long-can-instagram-reels-be/); [Buffer](https://buffer.com/resources/instagram-reels-length)
  - Other 2026 pieces say the Help Center publishes 3 minutes. — [Lilach Bullock](https://www.lilachbullock.com/how-long-can-an-instagram-reel-actually-be/)
  - One source cites a 15-minute cap for publishing via Meta's API. The recommended resolution is consistently 1080×1920 (9:16). — [Buffer](https://buffer.com/resources/instagram-reels-length)
- **Safe zones**:
  - The widely repeated Reels-ad margins are ~14% top, ~35% bottom and ~6% each side, about 269 px / 672 px / 65 px on 1080×1920. They derive from Meta's Ads Guide (read Aug–Oct 2026).
  - Meta's Business Help Centre states the rule only in words.
  - No official margin exists for organic Reels.
  - Some guides give a 20–35% bottom margin, or 40% for ads with disclaimers.

  — [Lilach Bullock: Reels safe zone](https://www.lilachbullock.com/instagram-reels-safe-zone/); [Inro safe-zone checker](https://www.inro.social/tools/instagram-reels-safe-zone-checker); [Billo: Meta safe zones 2026](https://billo.app/blog/meta-ads-safe-zones)
- **Automated safe-zone check**: `npx hyperframes check --safe-zone` warns against TikTok, Reels and Shorts safe areas on 9:16 compositions; `standard` checks 10% title-safe margins. — [HyperFrames CLI](https://hyperframes.heygen.com/packages/cli)
- **Loudness**:
  - YouTube normalises to about −14 LUFS and only turns loud content down (e.g. −10 LUFS is reduced by 4 dB), never up. "Stats for nerds" shows "content loudness" as the dB difference.
  - The reference moved to LUFS-based −14 in 2019.
  - YouTube Music reportedly reduces only above −7 LUFS (2023 report).
  - These are third-party measurements; YouTube does not publish an official figure in the sources found.

  — [Production Advice: Stats for nerds](https://productionadvice.co.uk/stats-for-nerds/); [MeterPlugs: YouTube −14 LUFS](https://www.meterplugs.com/blog/2019/09/18/youtube-changes-loudness-reference-to-14-lufs.html); [Frame.io loudness for YouTube](https://workflow.frame.io/guide/loudness-for-youtube)
- **HyperFrames audio tools**: `hyperframes normalize-audio` handles loudness matching; `check` includes an audio pass. — [HyperFrames CLI](https://hyperframes.heygen.com/packages/cli)
- **Text contrast**: brag treats WCAG contrast failures from `hyperframes check` as blocking errors. The only bypass is the all-or-nothing `--no-contrast`. — [brag step-4-deliver.md](https://github.com/latent-spaces/brag)
- **Thumbnail / cover**:
  - Extract a settled frame (`ffmpeg -ss T -i video.mp4 -frames:v 1 -q:v 2 cover.jpg`) and bake it as frame 0.
  - Keep the JPG for platforms that accept a custom cover (Instagram, TikTok, YouTube, Facebook, LinkedIn per the brag doc).
  - brag's claim: Slack, X and Discord regenerate thumbnails server-side from frame 0 and ignore embedded cover art.

  — [brag step-4-deliver.md](https://github.com/latent-spaces/brag)

### Inferences
A pre-post checklist an agent can script. The ffprobe/ffmpeg commands are standard but were not re-verified this session.
1. `ffprobe -v error -show_streams -show_format -of json out.mp4`, then assert: width 1080, height 1920, `codec_name` h264, `profile` High, `pix_fmt` yuv420p, `r_frame_rate` 30/1 (or the source rate), audio aac at 48000 Hz with 2 channels, duration ≤ 180 s (Shorts) and ≤ 180 s for reach-oriented Reels, and faststart (moov before mdat).
2. Loudness: `ffmpeg -i out.mp4 -af ebur128=peak=true -f null -`, then assert integrated about −14 LUFS (±1) and true peak ≤ −1 dBTP. Fix with two-pass `loudnorm` or `hyperframes normalize-audio`.
3. Safe zones: `hyperframes check --safe-zone` for HTML compositions. For FFmpeg-composited videos, draw a 14/35/6% guide overlay on sampled frames (`snapshot` or `ffmpeg -vf fps=1`) and have the agent inspect them visually.
4. Readability: verify each on-screen line meets the ~0.3 s/word hold.
5. Cover: frame-0 poster baked and a JPG exported.
6. Black-frame and silence scan: FFmpeg `blackdetect` / `silencedetect` (standard filters, not re-verified).

### Gaps
- Official Instagram Help Center pages for Reels max length and upload specs (bitrate, max file size, fps) were not fetched. Sources conflict between 3 and 20 minutes, so check help.instagram.com directly.
- YouTube does not publish an official Shorts-specific bitrate or an official LUFS target in the sources found. The −14 LUFS figure is a well-corroborated third-party measurement.
- No official YouTube Shorts UI safe-zone dimensions were found this session. The HyperFrames `--safe-zone` presets' exact margins were not read.
- The TikTok specs were out of scope and not checked.

---

## Q6. MCP servers for video editing (FFmpeg, video-editing, DaVinci Resolve, OBS)

### Takeaway
There is a crowded field of community MCP servers, none official from FFmpeg, Blackmagic or OBS. The most useful for this pipeline are DaVinci Resolve MCP (samuelgursky; MIT; needs Resolve Studio, and from v21.1 Python scripting is Studio-only anyway), a handful of OBS MCPs over obs-websocket v5, and several FFmpeg-wrapping MCPs of varying maturity. For Claude Code and Codex, a CLI-first approach (FFmpeg, auto-editor and HyperFrames called directly from Bash/PowerShell, plus their agent skills) is generally more capable than these MCPs. Several of the tools now ship agent skills: HyperFrames, auto-editor, brag.

### Cited Findings
- **DaVinci Resolve MCP**:
  - `samuelgursky/davinci-resolve-mcp`: a Python MCP server that controls DaVinci Resolve Studio through the official scripting API. Install with `python install.py`.
  - Requires Resolve running with Preferences > General > "External scripting using" set to Local, and (per listings) Resolve 18.5+ Studio with Python 3.10+.
  - MIT licence. Listing star counts (1.4k–3.1k) and versions (1.3.8 / 2.0.8 / 2.60.0) disagree across directories.

  — [GitHub samuelgursky/davinci-resolve-mcp](https://github.com/samuelgursky/davinci-resolve-mcp); [mcpservers.org listing](https://mcpservers.org/servers/github-com-samuelgursky-davinci-resolve-mcp)
- Other Resolve MCPs: tooflex, hiteshK03, and the "free" workaround emircbngl (unofficial methods). — [tooflex](https://github.com/tooflex/davinci-resolve-mcp); [hiteshK03](https://github.com/hiteshK03/davinci-resolve-mcp); [emircbngl free](https://github.com/emircbngl/davinci-resolve-mcp-free)
- **FFmpeg / video-editing MCPs**:
  - `video-creator/ffmpeg-mcp`: MIT; ~134–154 stars per an aggregator; updated 2026-05-20; tools `find_video_path`, `get_video_info`, `clip_video`, `concat_videos`. — [Enterprise DNA listing](https://enterprisedna.co/directories/mcp/video-creator-ffmpeg-mcp)
  - Kinocut (formerly `mcp-video`, KyaniteLabs): Apache-2.0, "81 FFmpeg and Remotion tools", v1.2.4. — [kyanitelabs.github.io/mcp-video](https://kyanitelabs.github.io/mcp-video/); [PyPI mcp-video](https://pypi.org/project/mcp-video/1.0.0/)
  - `conneroisu/vfx-mcp`. — [mcpservers.org](https://mcpservers.org/servers/conneroisu/vfx-mcp)
  - `Kush36Agrawal/Video_Editor_MCP`. — [GitHub](https://github.com/Kush36Agrawal/Video_Editor_MCP)
  - `yubraaj11/ffmpeg-mcp`. — [mcpservers.org](https://mcpservers.org/ko/servers/yubraaj11/ffmpeg-mcp)
  - `video-dev/ffmpeg-mcp-comp`, marked "exploration only, not for production use". — [GitHub](https://www.github.com/video-dev/ffmpeg-mcp-comp)
- **OBS MCPs**: see Q4 (obs-mcp, obs-studio-mcp, obs-controller, royshil/obs-mcp, Dart obs_mcp, xDarkzx/OBS_MCP); all community-built on obs-websocket v5. — [PyPI obs-mcp](https://pypi.org/project/obs-mcp/); [PyPI obs-studio-mcp](https://pypi.org/project/obs-studio-mcp/)
- **Descript** offers "API and MCP" documentation under its help centre, i.e. a vendor MCP for a paid cloud editor. Descript's own blog argues against shipping an API as a thin MCP. — [Descript help: API and MCP](https://help.descript.com/api-and-mcp/api); [Descript blog](https://www.descript.com/blog/article/dont-ship-your-api-as-an-mcp)
- **Remotion's** hosted docs MCP server reportedly shut down on 26 Oct 2026 (vendor-competitor claim). — [hyperframes.studio/vs/remotion](https://hyperframes.studio/vs/remotion)
- **Agent skills instead of MCP**: HyperFrames ships nine skills; auto-editor ships a skill (`npx skills add WyattBlue/auto-editor`); brag ships Claude Code and Codex plugins. — [HyperFrames GitHub](https://github.com/heygen-com/hyperframes); [auto-editor](https://github.com/WyattBlue/auto-editor); [brag](https://github.com/latent-spaces/brag)

### Inferences
- For headless Claude Code or Codex on Windows, MCP adds little over direct CLI calls for FFmpeg, auto-editor and HyperFrames. All three have rich CLIs, and two ship agent skills that teach the agent their conventions. MCP is most justified where the target is a running GUI app with a socket API: OBS (obs-websocket) and Resolve Studio.
- The Resolve MCP is only worth it if the user buys Resolve Studio. With the free edition (21.1+), it will not work through the official API.

### Gaps
- Exact GitHub star counts, last-commit dates and Windows test status were not verified on GitHub itself for most MCP servers; the numbers above come from aggregators.
- The Descript MCP's capabilities (tools exposed, pricing per call) were not examined.
- No HyperFrames-official MCP server was found. It appears to rely on skills plus the CLI and the desktop Studio `open` hand-off; I did not confirm that none exists.
