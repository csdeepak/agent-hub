# Script-to-video tools for daily 9:16 educational Shorts/Reels (Windows 11, headless, agent-driven) — as of 8 Dec 2026

Notes on method: GitHub star counts, last-push dates, licences and latest releases were pulled from the GitHub REST API on 2026-12-08 (`gh api repos/<owner>/<repo>`). Several items came from search-engine summaries of vendor pages rather than direct page fetches. Those are marked "(search summary)". Prices change often. Anything dated before mid-2026 is marked as older.

## 1. Programmatic video frameworks (Remotion, Motion Canvas, Revideo, Manim, MoviePy, FFmpeg, editly, Diffusion Studio, Shotstack/Creatomate, others)

### Takeaway
For a solo student on Windows who drives everything through Claude Code or Codex CLI, two frameworks fit best. **Remotion** (React/TS, free for individuals, official Agent Skills for Claude Code and Codex, `npx remotion render`) and **HyperFrames** (HTML/CSS/GSAP to MP4, Apache-2.0, by HeyGen, launched March 2026, agent-skills-first) are both actively maintained and render headless on a local machine. For maths and CS diagram explainers, **Manim Community** is the strongest companion. FFmpeg is the glue for both. Motion Canvas, editly and Diffusion Studio are poor fits: Motion Canvas renders through its UI, editly and Diffusion Studio are stale, and Diffusion Studio is browser-based. Shotstack and Creatomate cost money per minute and are only worth it if local rendering is a problem.

### Cited Findings

**GitHub snapshot (GitHub API, retrieved 2026-12-08)**

| Repo | Stars | Last push | Latest release | Licence | Language |
|---|---|---|---|---|---|
| [remotion-dev/remotion](https://github.com/remotion-dev/remotion) | 78,242 | 2026-12-07 | v4.0.549 (2026-12-07) | Custom source-available (API: NOASSERTION) | TypeScript |
| [remotion-dev/skills](https://github.com/remotion-dev/skills) | 8,955 | 2026-12-07 | — | none listed | TypeScript |
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | 97,100 | 2026-12-08 | v0.10.21 (2026-12-07); repo created 2026-03-10 | Apache-2.0 | TypeScript |
| [motion-canvas/motion-canvas](https://github.com/motion-canvas/motion-canvas) | 20,818 | 2026-07-02 | v3.17.2 (2024-12-14, older) | MIT | TypeScript |
| [midrender/revideo](https://github.com/midrender/revideo) (redirect from redotvideo/revideo) | 4,268 | 2026-07-15 | no GitHub releases | MIT | TypeScript |
| [ManimCommunity/manim](https://github.com/ManimCommunity/manim) | 43,690 | 2026-12-07 | v0.22.1 (2026-10-27) | MIT | Python |
| [3b1b/manim](https://github.com/3b1b/manim) (ManimGL, Grant Sanderson's version) | 97,456 | 2026-09-09 | — | MIT | Python |
| [ManimCommunity/manim-voiceover](https://github.com/ManimCommunity/manim-voiceover) | 332 | 2026-06-15 | — | MIT | Python |
| [Zulko/moviepy](https://github.com/Zulko/moviepy) | 15,274 | 2026-08-26 | v2.2.1 (2025-05-21, older) | MIT | Python |
| [FFmpeg/FFmpeg](https://github.com/FFmpeg/FFmpeg) (mirror) | 69,081 | 2026-12-07 | — | LGPL/GPL (API: NOASSERTION) | C |
| [mifi/editly](https://github.com/mifi/editly) | 5,675 | 2025-05-12 (stale) | v0.15.0-rc.1 (2025-01-19) | MIT | TypeScript |
| [diffusionstudio/core](https://github.com/diffusionstudio/core) | 1,252 | 2025-11-18 (stale) | v1.1.1 (2024-10-29) | MPL-2.0 | TypeScript |
| [diffusionstudio/agent](https://github.com/diffusionstudio/agent) | 304 | 2025-02-10 (stale) | — | MIT | Python |
| [shotstack/shotstack-sdk-node](https://github.com/shotstack/shotstack-sdk-node) | 38 | 2026-12-01 | — | none listed | JavaScript |

- The HyperFrames star count is very high for a repo created nine months ago: 97,100 stars against Remotion's 78,242. The figure is as reported by the API. Treat it as a popularity signal, possibly inflated by launch marketing, and not as proof of maturity. — [GitHub: heygen-com/hyperframes](https://github.com/heygen-com/hyperframes)
- The Revideo repo now redirects to the `midrender` org. One 2026 comparison says Revideo now mainly serves as the engine behind the Midrender editor rather than as a standalone product. (search summary, secondary source) — [Revideo README](https://raw.githubusercontent.com/midrender/revideo/main/README.md); [bestofjs: revideo](https://bestofjs.org/projects/revideo)
- Diffusion Studio core describes itself as "A fast, browser based video compositing engine powered by WebCodecs." — [GitHub: diffusionstudio/core](https://github.com/diffusionstudio/core)

**Remotion: licence (solo creator is free)**
- Free License: "For individuals and companies of up to 3 people". It includes all features and unlimited commercial use, and eligibility is checked by a quiz. — [Remotion License & Pricing](https://www.remotion.dev/docs/license/pricing.md)
- Company License is needed above that size:
  - "Remotion for Automators" costs $0.01 per render, billed in blocks of 1,000 renders ($10), with a $100/month minimum.
  - "Remotion for Creators" costs $25/month per seat and covers Studio and AI-agent use.
  - Enterprise starts at $500/month.
  — [Remotion License & Pricing](https://www.remotion.dev/docs/license/pricing.md)
- The licence is source-available, not OSI open source. HyperFrames' README contrasts its own Apache 2.0 licence with Remotion's "source-available licence". — [HyperFrames README](https://github.com/heygen-com/hyperframes)

**Remotion: agent support, CLI and Windows**
- Remotion Agent Skills officially support Claude Code, Codex, Kimi Code and OpenCode. Setup:
  - Scaffold with `npx create-video@latest --yes --blank my-video`.
  - Add the skills with `npx remotion skills add`.
  - Prefix prompts with `/remotion-best-practices`.
  - A Claude Code plugin offers the `/remotion-create` skill.
  - Docs pages serve Markdown when you append `.md` or send `Accept: text/markdown`.
  — [Remotion: AI docs](https://www.remotion.dev/docs/ai/)
- Remotion renders with Chrome Headless Shell by default, and Windows x64 is a listed supported platform. The binary is installed under `node_modules/.remotion` as `chrome-headless-shell.exe`. (search summary) — [Remotion: Chrome Headless Shell](https://www.remotion.dev/docs/chrome-headless-shell)
- Windows renders more slowly than Linux in two ways:
  - Shared-memory frame capture, the faster path to FFmpeg, is not used on Windows, which falls back to JPEG/PNG screenshots. — [Remotion: shared memory capture](https://www.remotion.dev/docs/shared-memory-capture)
  - Remotion's bundled FFmpeg includes NVENC hardware encoding only on Linux x64. On Windows you must point `--binaries-directory` at an NVENC-enabled FFmpeg. — [Remotion: hardware acceleration](https://www.remotion.dev/docs/hardware-acceleration)
  (both search summary)
- `--concurrency` can speed rendering up or slow it down, `npx remotion benchmark` finds the best value, and `--scale` lowers resolution to save time. (search summary) — [Remotion: performance](https://www.remotion.dev/docs/performance)

**HyperFrames (HeyGen)**
- It turns "HTML, CSS, JavaScript, media and seekable animations into deterministic MP4 videos", with no React needed. The renderer seeks each frame in headless Chrome (Puppeteer) and encodes with FFmpeg. — [HyperFrames README](https://github.com/heygen-com/hyperframes)
- CLI:
  - `npx hyperframes init my-video`, `npx hyperframes preview`, `npx hyperframes render`
  - `hyperframes cloud render`
  - `npx hyperframes add <block>`, for example `data-chart`
  — [HyperFrames README](https://github.com/heygen-com/hyperframes)
- Agent skills:
  - Install with `npx skills add heygen-com/hyperframes`.
  - The Claude Code plugin installs with `claude plugin marketplace add heygen-com/hyperframes` and then `claude plugin install hyperframes@hyperframes`.
  - Codex, Cursor, Gemini CLI and Copilot are covered by a plugin guide.
  - Skills include `/hyperframes`, `/hyperframes-cli`, `/media-use`, `/slideshow`, `/remotion-to-hyperframes` and `/style-sampling`.
  — [HyperFrames README](https://github.com/heygen-com/hyperframes)
- Requirements are Node.js 22.19+ and FFmpeg. A Studio desktop app exists for Windows. The README does not explicitly confirm Windows support for the CLI. — [HyperFrames README](https://github.com/heygen-com/hyperframes)
- The HeyGen API bills HyperFrames cloud rendering per minute. Local rendering is free under Apache-2.0. (search summary of HeyGen help articles) — [HeyGen API pricing/credits](https://help.heygen.com/en/articles/10060327-heygen-api-pricing-credits-explained)

**Motion Canvas / Revideo**
- Revideo was forked from Motion Canvas because Motion Canvas "requires you to press a button in its UI to render a video". Revideo adds headless rendering (`renderVideo()`) and a CLI-exposed render endpoint. (search summary) — [Revideo README](https://raw.githubusercontent.com/midrender/revideo/main/README.md)
- Motion Canvas' last GitHub release was v3.17.2 in December 2024, although commits continued until July 2026. — [GitHub: motion-canvas](https://github.com/motion-canvas/motion-canvas)

**Manim Community (Python)**
- Windows install:
  - Use `uv`: `uv init manimations`, `uv add manim`, `uv run manim checkhealth`.
  - If `uv add manim` reports that Microsoft Visual C++ is required, install the MS C++ Build Tools ("Desktop development with C++").
  - LaTeX through MiKTeX is optional, needed only for TeX-rendered formulas.
  — [Manim docs: installation with uv](https://docs.manim.community/en/stable/installation/uv.html)
- CLI rendering is headless by default:
  - Quality presets: `-ql` (854x480, 15 fps), `-qm` (720p30), `-qh` (1080p60), `-qk` (4K60).
  - Custom resolution: `-r "W,H"`, so `-r "1080,1920"` gives a vertical frame.
  - Other flags: `--format [png|gif|mp4|webm|mov|...]`, `--fps`, `--disable_caching`.
  - A `manim.cfg` `[CLI]` section can hold defaults.
  — [Manim docs: configuration](https://docs.manim.community/en/stable/guides/configuration.html)

**Hosted JSON-to-video APIs**
- Shotstack charges about $0.30/min pay-as-you-go and $0.20/min on subscription, per its pricing page (search summary). A third-party October 2026 breakdown lists Starter at $39 for 250 min, Pro at $99 for 750 min and Scale at $199 for 2,000 min. — [Shotstack pricing](https://www.shotstack.io/pricing); [Wireflow: Shotstack pricing](https://www.wireflow.ai/blog/shotstack-pricing)
- Creatomate prices by pixels × frame rate × length rather than a flat per-minute rate. Sources broadly agree it is cheaper at 720p and Shotstack is cheaper at 1080p/4K. The vendors' own comparison claims conflict. — [Wireflow: Creatomate vs Shotstack](https://www.wireflow.ai/blog/creatomate-vs-shotstack); [Creatomate vs Shotstack (vendor)](https://creatomate.com/compare/shotstack-alternative)

### Inferences
- **Best primary engine: HyperFrames or Remotion.** Both are HTML/JS-rendered, both ship first-party agent skills for Claude Code and Codex, and both render via headless Chrome plus FFmpeg on Windows.
  - HyperFrames: plain HTML, no bundler, Apache-2.0. LLMs write HTML/CSS/GSAP very fluently, and it is the newer, faster-moving project.
  - Remotion: the more mature project, with roughly 550 v4 patch releases, a huge corpus of examples in LLM training data, and Lambda support. It is free for this user as an individual.
  - A reasonable choice is to pick one and keep the other as a fallback.
  - The user's machine already has a `/brag` skill built on HyperFrames, so the toolchain may partly exist.
- **Manim Community** is the best tool for "animate this equation, graph or algorithm". Agents write it well because there is a large public corpus of Manim scenes. Render vertical at `-r "1080,1920" --fps 30`. LaTeX through MiKTeX adds Windows install friction, and `Text`/`MarkupText` avoids it.
- **MoviePy and raw FFmpeg** are best as an assembly layer: concatenate a Manim clip and a Remotion/HyperFrames title card, mux the TTS audio, burn in captions, and loudness-normalise. FFmpeg's `drawtext`, `xfade`, `subtitles` and `loudnorm` filters are standard (general knowledge, not re-verified this session).
- **Render speed:** a 30–60 s 1080x1920 30 fps clip is 900–1,800 frames. Browser-based renderers on Windows lose Remotion's shared-memory path. Expect minutes rather than seconds per video, which is fine for one video a day. No benchmark was found; see Gaps.
- **Avoid:**
  - editly: no push since May 2025.
  - Diffusion Studio: browser/WebCodecs-centric, last release 2024.
  - Motion Canvas: UI-button rendering.
  - Revideo: possible, but its maintenance has shifted to a commercial editor.
- Shotstack/Creatomate add cost (about $0.10–0.30 per rendered minute, so roughly $3–9/month for 30 × 1-min videos) without adding capability over local Remotion/HyperFrames. They are only useful if the laptop cannot render.

### Gaps
- No primary-source render-time benchmarks were found for Remotion, HyperFrames, Manim or MoviePy rendering a 1080x1920 clip on a Windows laptop.
- Whether the HyperFrames CLI renders headless on native Windows, as opposed to WSL, is not stated in its README. Test it before committing.
- The Motion Canvas maintenance status beyond July 2026 is unclear: it has commits, but no release since December 2024.
- Shotstack's and Creatomate's free or sandbox tiers and their watermark rules were not verified.
- Other emerging tools were not surveyed. These include Rendervid, img.ly CE.SDK server rendering, and json2video.

## 2. Motion graphics and animated explainers (Manim, Motion Canvas, Lottie/rlottie, Blender bpy, Rive, Natron, Friction, Glaxnimate)

### Takeaway
For "explain a study topic in 30–60 s", the practical stack is:
- **Manim Community** for maths, CS, algorithms and graphs.
- **Remotion or HyperFrames** for kinetic typography, slides, code walkthroughs and diagrams. Both can embed Lottie and SVG assets.
- **FFmpeg** to stitch.

Blender with `bpy` is the only heavyweight 3D option that is fully scriptable and headless, but it is GPU-hungry and overkill for daily Shorts. Rive, Natron, Friction and Glaxnimate are GUI-first editors and poor fits for headless agent pipelines.

### Cited Findings
- Manim Community is actively developed: release v0.22.1 on 2026-10-27, last push 2026-12-07, 43,690 stars, MIT. — [GitHub: ManimCommunity/manim](https://github.com/ManimCommunity/manim)
- 3b1b/manim (ManimGL) has more stars (97,456) but is a separate codebase, and the Community edition is the documented, installable fork. — [GitHub: 3b1b/manim](https://github.com/3b1b/manim); [Manim docs: install](https://docs.manim.community/en/stable/installation/uv.html)
- A Manim voiceover plugin exists: ManimCommunity/manim-voiceover, 332 stars, last push 2026-06-15, MIT. — [GitHub: manim-voiceover](https://github.com/ManimCommunity/manim-voiceover)
- Manim renders vertical with `-r "1080,1920"`. — [Manim docs: configuration](https://docs.manim.community/en/stable/guides/configuration.html)
- Motion Canvas has no headless render; you must press a button in its UI. (search summary) — [Revideo README](https://raw.githubusercontent.com/midrender/revideo/main/README.md)
- Lottie:
  - [airbnb/lottie-web](https://github.com/airbnb/lottie-web): 32,845 stars, last push 2025-09-01, MIT. Activity is slowing.
  - [Samsung/rlottie](https://github.com/Samsung/rlottie), the native C++ Lottie renderer: 1,456 stars, last push 2026-09-30.
  — GitHub API 2026-12-08
- Rive: [rive-app/rive-runtime](https://github.com/rive-app/rive-runtime) has 1,278 stars, MIT, last push 2026-12-07. The runtime is open, but authoring happens in Rive's editor. — GitHub API 2026-12-08
- Blender: [blender/blender](https://github.com/blender/blender) mirror has 23,221 stars and was active on 2026-12-07. — GitHub API 2026-12-08
- After Effects alternatives:
  - [friction2d/friction](https://github.com/friction2d/friction): GPL-3.0, 2,157 stars, v1.0.0 released 2026-11-09.
  - [NatronGitHub/Natron](https://github.com/NatronGitHub/Natron), a node compositor: GPL-2.0, 5,817 stars, active 2026-12-08.
  - Glaxnimate is developed under KDE. Its GitHub mirrors are small ([KDE/glaxnimate](https://github.com/KDE/glaxnimate): 53 stars; [mbasaglia/glaxnimate](https://github.com/mbasaglia/glaxnimate): 84 stars).
  — GitHub API/search 2026-12-08
- HyperFrames ships a block catalogue (`npx hyperframes add data-chart`) and a `/slideshow` skill. Its README mentions kinetic captions and TikTok/Instagram uses. — [HyperFrames README](https://github.com/heygen-com/hyperframes)

### Inferences
- **Fit for 30–60 s study explainers:**
  - Manim: best for equations, graphs, geometry, sorting or graph algorithms, data structures and matrix operations.
  - Remotion/HyperFrames: best for text-led explainers, code walkthroughs with syntax highlighting, timelines, and comparisons.
  - Lottie: useful only as pre-made icon and illustration assets, such as free LottieFiles animations dropped into Remotion or HyperFrames, not as a primary authoring tool.
- **Blender `bpy`** can render headless from the CLI. The commonly used form is `blender -b scene.blend -P script.py -a` (from general knowledge; the Blender manual page returned 403 this session).
  - Cycles or EEVEE renders of 900–1,800 frames on a laptop GPU would take a long time.
  - It is only worth it for 3D topics such as molecules, mechanics or orbital diagrams.
- **Natron, Friction, Glaxnimate and Rive** are GUI tools, and none has a documented agent-friendly headless pipeline. Low value here.

### Gaps
- Blender headless CLI syntax and Windows GPU (CUDA/OptiX) render-time data could not be fetched; docs.blender.org returned 403.
- Whether Glaxnimate's or Friction's CLIs support batch rendering was not verified.
- Remotion's `@remotion/lottie` package and HyperFrames' Lottie support were not verified on official pages this session.
- No source was found that benchmarks Manim render time for a 60 s 1080x1920 scene on Windows.

## 3. AI video generation, avatars and text-to-video (late 2026)

### Takeaway
The landscape shifted sharply in autumn 2026:
- **OpenAI's Sora 2 API shut down on 24 Sep 2026** with no replacement API.
- **Google shut down the Veo 3.1 Preview models in the Gemini API on 22 Oct 2026** and points developers to **Gemini Omni Flash** (`gemini-omni-1.2-flash`): 3–15 s clips with native audio, about $0.07/s at 720p.
- Veo 3.1, Kling 3.0/4.0 and Runway Gen-4.5 remain available through **Runway's developer API** at $0.05–0.43/s.
- For avatars, HeyGen's API is per-second with no free API credits since February 2026.

A 30–60 s fully AI-generated Short therefore costs roughly $2–$25 in API fees and requires stitching several 5–15 s clips. AI clips are best used sparingly, as 1–3 B-roll inserts.

Local open models (Wan 2.2, LTX-2/2.3) run on Windows RTX GPUs only with 12–16 GB+ VRAM, low resolution, and 15–20+ minutes per 5 s clip on laptops.

Both YouTube and Instagram require disclosure for **photorealistic** AI content. Animated or unrealistic content is exempt or only needs a description-level disclosure.

### Cited Findings

**Sora (OpenAI)**
- "The Sora 2 models and Videos API were shut down on September 24, 2026 and are no longer available." "There is no one-to-one replacement API."
- Before shutdown: sora-2 cost $0.10/s at 720x1280 portrait, and sora-2-pro cost $0.30–0.70/s depending on resolution.
— [OpenAI: sora-2 model page](https://developers.openai.com/api/docs/models/sora-2)

**Google (Veo / Gemini Omni)**
- Veo 3.1 Preview models in the Gemini API were shut down on October 22, 2026. The affected IDs are `veo-3.1-generate-preview`, `veo-3.1-fast-generate-preview` and `veo-3.1-lite-generate-preview`. Google recommends migrating to Gemini Omni Flash or to GA models on the "Gemini Enterprise Agent Platform". — [Google AI Studio: video docs](https://aistudio.google.com/docs/video)
- Gemini Omni Flash (`gemini-omni-1.2-flash`):
  - Generates 3–15 s videos with native audio from text and reference images.
  - Supports multi-turn refine and extend through the Interactions API.
  — [Google AI Studio: video docs](https://aistudio.google.com/docs/video)
- Omni Flash pricing:
  - Omni 1.2 Flash costs about $0.07/s at 720p, roughly $0.70 for a 10 s clip.
  - Omni 1.1 Flash cost about $0.10/s, and requests to it route to 1.2 from December 3, 2026.
  — [Google AI Studio pricing](https://aistudio.google.com/docs/pricing)
- Omni 1.2 Flash launched around 5 Nov 2026 with a 30% price cut and 15 s maximum length (secondary coverage). — [Technobezz](https://www.technobezz.com/news/google-gemini-omni-flash-cuts-video-price); [FourWeekMBA](https://fourweekmba.com/ai-google-cuts-gemini-omni-video-price-30-to-0-07-a-second/)
- Genie 4 is a real-time interactive world model, 16:9 only, at about $0.10/s. Not relevant to vertical Shorts. — [Google AI Studio: video docs](https://aistudio.google.com/docs/video); [pricing](https://aistudio.google.com/docs/pricing)
- Older data (August 2026, before the Veo Preview shutdown), from vendor rate cards:
  - Veo 3.1: $0.40/s at 720p–1080p, $0.60/s at 4K.
  - Veo 3.1 Fast: $0.10/$0.12/$0.30 per second.
  - Veo 3.1 Lite: $0.05/$0.08 per second.
  - Veo capped generations at 8 s.
  — [invideo: AI video model pricing (Aug 2026)](https://invideo.io/blog/ai-video-model-pricing)
- Omni Flash's support for a 9:16 aspect ratio is not stated on the docs page. — [Google AI Studio: video docs](https://aistudio.google.com/docs/video)

**Runway developer API** (current page; $0.01 per credit)

| Model | Price per second |
|---|---|
| Gen-4.5 | $0.12 |
| Gen-4 Turbo | $0.05 |
| Aleph 2.0 | $0.28 (56-credit minimum) |
| Veo 3.1, audio / no audio | $0.40 / $0.20 |
| Veo 3.1 Fast, audio / no audio | $0.15 / $0.10 |
| Kling 3.0 Standard, no audio / audio | $0.09 / $0.13 |
| Kling 3.0 Pro, no audio / audio | $0.12 / $0.17 |
| Kling 4.0 Flash, 720p | $0.094 |
| Kling 4.0, 720p | $0.157 list price from Dec 1, 2026 (the 20% promo ended Nov 30) |
| Kling 4.0, 1080p | $0.235 |
| Act-Two | $0.05 |
| `gwm1_avatars` avatar videos | ≈$0.0033/s, plus 1 credit per 50 script characters |

ElevenLabs TTS is also resold through the Runway API at about $0.02–0.05 per 1,000 characters.
— [Runway API pricing](https://docs.dev.runwayml.com/guides/pricing/)

**Other vendors** (August 2026 rate cards, older)

| Model | Price |
|---|---|
| Kling 3.0 Turbo (official) | ¥0.8/s (~$0.11), 720p |
| MiniMax-H3 (Hailuo) | $0.13/s at 2K |
| LTX-2.3 API Fast | $0.06–0.24/s |
| LTX-2.3 API Pro | $0.08–0.32/s |
| Seedance Mini | ~$0.022/s (approximate; token-billed) |

— [invideo: AI video model pricing](https://invideo.io/blog/ai-video-model-pricing)

- Luma Ray 3.2 is priced by operation, duration, resolution and dynamic range. Third-party figures conflict: $0.06 per 5 s 360p draft clip, a $0.90 clip example, or quote-only. — [AI Video Sensei: Luma Ray API pricing](https://aivideosensei.com/guides/luma-ray-api-pricing); [WaveSpeed: Luma pricing](https://wavespeed.ai/blog/cost-and-billing/luma-ai-pricing/)
- Pika's API lists per-request editing prices, such as Pikadditions and Pikaswaps at $0.03 per request. A per-clip generation price was not confirmed. — [Pika API pricing](https://mcp.pika.art/pricing)

**Avatar platforms**
- HeyGen API:
  - Usage is billed in USD by output type and length.
  - No free API credits "starting Feb 2026".
  - Pay-as-you-go credits expire after 12 months.
  - Default concurrency is 10 videos.
  - The page was last updated Nov 9, 2026.
  — [HeyGen help: API pricing explained](https://help.heygen.com/en/articles/10060327-heygen-api-pricing-explained)
- HeyGen per-minute rates (search summary of HeyGen help articles; sources conflict):
  - Avatar III: about $0.60/min.
  - Avatar IV: $4.83/min.
  - Avatar V / Digital Twin: $7.20/min.
  - Avatar IV Photo Avatar: $2.31/min.
  - Cinematic Avatar: a flat $7 per video.
  - An older card lists Avatar III at $1.00/min and Avatar IV at $4–5/min.
  — [HeyGen help: API pricing/credits](https://help.heygen.com/en/articles/10060327-heygen-api-pricing-credits-explained)
- Synthesia:
  - The official API pricing page shows $0.10/min, but that line sits under the Interactive Avatars API.
  - Standard video API usage is credit-based. Third parties say 75 credits per minute, and that Pro includes up to 360 API minutes per year.
  — [Synthesia API pricing](https://www.synthesia.io/api-pricing); [Arcade: Synthesia pricing](https://www.arcade.software/post/synthesia-pricing)
- D-ID does not publish API prices. Third-party per-minute estimates range from $0.59 to $4.90. — [Activepieces: D-ID pricing 2026](https://www.activepieces.com/blog/d-id-pricing-2026-every-plan-cost-and-limit); [Costbench](https://costbench.com/compare/d-id-vs-synthesia/)

**Open models (local) — GitHub API 2026-12-08**

| Repo | Stars | Last push | Licence |
|---|---|---|---|
| [Wan-Video/Wan2.2](https://github.com/Wan-Video/Wan2.2) | 19,359 | 2026-09-21 | Apache-2.0 |
| [Wan-Video/Wan2.1](https://github.com/Wan-Video/Wan2.1) | 17,582 | 2026-03-05 | Apache-2.0 |
| [Lightricks/LTX-2](https://github.com/Lightricks/LTX-2) (release v1.6.3, 2026-11-24) | 10,548 | 2026-11-24 | Apache-2.0 (repo code) |
| [Lightricks/LTX-Video](https://github.com/Lightricks/LTX-Video) | 11,627 | 2026-11-02 | Apache-2.0 |
| [Tencent-Hunyuan/HunyuanVideo](https://github.com/Tencent-Hunyuan/HunyuanVideo) | 12,880 | 2026-10-08 | custom (API: NOASSERTION) |
| [zai-org/CogVideo](https://github.com/zai-org/CogVideo) | 13,252 | 2025-11-04 (stale) | Apache-2.0 (code) |
| [hpcaitech/Open-Sora](https://github.com/hpcaitech/Open-Sora) | 29,981 | 2026-04-09 | Apache-2.0 |

The Mochi repo (genmoai/mochi) returned 404.

**Running them on a Windows laptop**
- NVIDIA's LTX-2.3 ComfyUI guide (March 2026):
  - Recommends Windows 11, a 16 GB VRAM GPU (RTX 5070 Ti or higher) and 64 GB system RAM.
  - Suggests iterating at 1280x720 and finishing at 1920x1080.
  - Keep clips under 257 frames, with about 121 frames (5 s) recommended.
  - Frame counts must follow (N×8)+1, and dimensions must be divisible by 32.
  - It does not address laptop GPUs.
  — [NVIDIA: RTX AI video generation guide](https://www.nvidia.com/en-gb/geforce/news/rtx-ai-video-generation-guide)
- Wan 2.2 5B fits roughly 8–12 GB when quantised. The 14B model is not realistic on 8 GB. (SEO-style guide) — [wan27.org: Wan 2.2 requirements](https://wan27.org/blog/wan-2-2-requirements-guide)
- Laptop RTX 4070 12 GB or 3060 12 GB runs Wan 14B GGUF with T5 offloaded to the CPU at 480p, taking about 18–22 min per 5 s clip. — [DEV: Wan GPU guide 2026](https://dev.to/jovan_chan_9500711396d4e6/wan-21-22-and-27-for-local-ai-video-generation-which-gpu-can-actually-run-it-2026-guide-12ka)
- LTX-2 on 12 GB laptop GPUs needs the distilled variant at about 640×640 or 768×432 with 16–20 frames. On 8 GB it is "marginal". — [Crepal: LTX-2 VRAM](https://crepal.ai/blog/?p=4869)
- A user reports LTX-2 on an RTX 3050 6 GB laptop with 32 GB RAM took under 15 min at 832×480 using a low-VRAM workflow. — [HF discussion: Kijai/LTXV2_comfy #32](https://huggingface.co/Kijai/LTXV2_comfy/discussions/32)

**Disclosure and watermark rules**
- YouTube requires disclosure of realistic altered or synthetic content. Creators don't need to disclose unrealistic content or minor edits. — [YouTube Help: disclosing altered or synthetic content](https://support.google.com/youtube/answer/14328491)
- YouTube's May 2026 update:
  - A single label format now covers all photorealistic or meaningfully AI-generated content.
  - On Shorts, the label appears as an overlay on the video itself.
  - "Unrealistic, animated, or slightly altered" content keeps its disclosure in the expanded description only.
  - Videos made with YouTube's own GenAI tools such as Veo are labelled automatically, and classifiers can auto-label.
  - Disclosure does not affect reach or monetisation.
  - Repeated non-disclosure can lead to removal or YPP suspension.
  — [YouTube Blog: improving AI labels](https://blog.youtube/news-and-events/improving-ai-labels-viewers-creators/); [9to5Google, 27 May 2026](https://9to5google.com/2026/05/27/youtube-updating-ai-content-labels/)
- Instagram, December 2026:
  - Realistic AI-generated photos, videos and audio must carry a disclosure label, or the post becomes ineligible for recommendations to new audiences.
  - Cartoons, animations and minor AI edits are exempt.
  — [TechCrunch, 2 Dec 2026](https://techcrunch.com/2026/12/02/instagram-cracks-down-on-undisclosed-realistic-ai-generated-content/); [PetaPixel, 3 Dec 2026](https://petapixel.com/2026/12/03/ai-generated-photos-that-look-real-now-require-a-label-on-instagram/)
- Meta detects AI content using C2PA and IPTC metadata and requires labels on photorealistic video and realistic audio. Reels have a "Label as made with AI" toggle at upload. — [Meta: identifying AI content](https://www.meta.com/en-gb/help/artificial-intelligence/1783222608822690/); [Instagram Help](https://help.instagram.com/761121959519495)

### Inferences
- **Cost per Short** (pure AI, no programmatic layer):
  - 30 s of Omni Flash at $0.07/s ≈ $2.10, or about $63/month daily. 60 s ≈ $4.20, or about $126/month.
  - Via Runway, Veo 3.1 Fast without audio at $0.10/s ≈ $3–6 per Short. Veo 3.1 with audio at $0.40/s ≈ $12–24 per Short.
  - Retries and failed generations add cost.
  - Too expensive for a student's daily cadence. A hybrid is the realistic choice: programmatic video ($0) plus 1–2 short AI B-roll clips (about $0.35–1.40 each).
- **Avatar narrator** via the HeyGen API: a 45 s Short costs about $0.45 on Avatar III or about $3.60 on Avatar IV, using the conflicting help-centre rates. That is a viable "talking presenter" option if the student wants a face on screen. Runway's `gwm1_avatars` looks far cheaper (≈$0.15 per 45 s), but quality and portrait support were not verified.
- **API churn is a real risk.** In one quarter, both Sora's API and the Veo Preview models disappeared. A pipeline should isolate the AI-clip provider behind a single adapter and treat AI video as optional enhancement, not a dependency.
- **Local generation** on a typical student laptop with an RTX 4050/4060 (6–8 GB) is impractical for daily use: 480p, 5 s clips, about 15–20+ min each, with thermal limits. A 12–16 GB laptop GPU (4080/5080 laptop class) makes occasional B-roll feasible. Check the user's actual GPU.
- **Disclosure:** stylised, animated or diagram-based educational videos built with Manim, Remotion or HyperFrames fall in the "animated/unrealistic" category, so no overlay label is required. Any photorealistic AI clips or avatars do trigger the YouTube overlay label and Instagram's label requirement. The pipeline should set the YouTube "altered or synthetic" flag at upload whenever photorealistic AI clips are used.

### Gaps
- No primary source confirmed whether Gemini Omni Flash supports 9:16 output, which resolutions it supports, or whether it adds a SynthID watermark.
- The exact current "Gemini Enterprise Agent Platform" Veo GA pricing was not found.
- No Google primary source for Omni's launch date was fetched; secondary coverage only.
- Official Kling (klingai.com) direct-API pricing for December 2026 was not fetched; the August 2026 rate card is used.
- Luma and Pika per-clip generation prices are unresolved, and sources conflict.
- HeyGen's per-minute API rates conflict between help-centre versions. Whether HeyGen avatar output supports native 9:16 via the API was not verified.
- Licences for model **weights** were not verified: LTX-2's weights may differ from the repo's Apache-2.0 code licence, and HunyuanVideo uses a custom licence with possible territorial limits. Check each model card before commercial or monetised use.
- The new location of the Mochi repository is unknown.
- Commercial-use and watermark terms for Runway-generated outputs were not fetched.

## 4. Template ideas for educational Shorts (kinetic typography, slides + voiceover, code walkthroughs, diagram animations)

### Takeaway
Templates should be parameterised, data-driven components: a JSON "script" with title, beats, on-screen text, code and diagram specs drives a reusable 1080x1920 composition. This plays to agent strengths, because the agent edits data rather than re-inventing animation code daily. Remotion and HyperFrames suit text, slide and code templates, and Manim suits maths and algorithm diagrams. TTS and word-level captions are the backbone of every format.

### Cited Findings
- HyperFrames:
  - Ships installable blocks, for example `npx hyperframes add data-chart`.
  - Has a `/slideshow` skill and a `/style-sampling` skill.
  - Advertises kinetic captions and TikTok/Instagram social formats.
  — [HyperFrames README](https://github.com/heygen-com/hyperframes)
- Remotion's agent workflow:
  - Prompts describe length, content, colours and motion, and are prefixed with `/remotion-best-practices`.
  - The docs example asks for a 10 s title animation with a specific background colour, text colour and slide-up entrance.
  — [Remotion: AI docs](https://www.remotion.dev/docs/ai/)
- Manim renders 1080x1920 with `-r "1080,1920"`. A voiceover plugin, manim-voiceover, exists for syncing narration. — [Manim docs: configuration](https://docs.manim.community/en/stable/guides/configuration.html); [GitHub: manim-voiceover](https://github.com/ManimCommunity/manim-voiceover)
- Runway's API resells ElevenLabs TTS at $0.02–0.05 per 1,000 characters. A 60 s script of about 900 characters costs under $0.05. — [Runway API pricing](https://docs.dev.runwayml.com/guides/pricing/)
- OpenAI `gpt-4o-mini-tts` is priced at $0.60 per 1M input text tokens and $12 per 1M audio output tokens. — [OpenAI API pricing](https://developers.openai.com/api/docs/pricing)
- Photorealistic-AI disclosure is not required for animated or unrealistic educational content on YouTube or Instagram. — [YouTube Blog](https://blog.youtube/news-and-events/improving-ai-labels-viewers-creators/); [TechCrunch](https://techcrunch.com/2026/12/02/instagram-cracks-down-on-undisclosed-realistic-ai-generated-content/)

### Inferences (template catalogue, design proposals rather than sourced facts)
1. **Kinetic typography "3 facts in 30 s"** (Remotion/HyperFrames)
   - Words appear in sync with TTS word timestamps.
   - Keyword highlight colour, with a big-number pop for statistics.
   - A hook line in the first 2 s, and a CTA or "follow for tomorrow's topic" end card.
2. **Slides + voiceover "concept card"** (Remotion/HyperFrames `/slideshow`)
   - 4–6 vertical cards, each with a heading, one-line definition and icon (Lottie/SVG), plus a progress bar.
   - Animated captions sit in the lower third, inside the platform-safe area (avoid the bottom ~20% and right edge where Shorts and Reels UI overlays sit).
3. **Code walkthrough** (Remotion/HyperFrames)
   - A syntax-highlighted code block, line-by-line highlight synced to narration, and an "output" panel.
   - Diff-style transitions between versions of the code, and a big-font mobile-legible theme of about 40–48 px at 1080 width.
4. **Algorithm/diagram animation** (Manim)
   - Sorting arrays, graph traversal, recursion trees, Big-O curves, matrix multiplication, circuit or flow diagrams.
   - Render at `-r "1080,1920" --fps 30` and composite captions in FFmpeg or Remotion.
5. **Equation derivation** (Manim `MathTex`, needs MiKTeX)
   - Step-by-step transforms using `TransformMatchingTex`-style morphs.
6. **Quiz/flashcard Short** (any)
   - Question, a 3 s countdown, then the answer reveal. Good for retention and comments.
7. **Timeline / compare-contrast** (Remotion/HyperFrames)
   - Split-screen "X vs Y" or a scrolling timeline for history or biology processes.
8. **Hybrid B-roll**
   - One 5–8 s AI clip (Omni Flash, Kling or Gen-4 Turbo) as a visual hook.
   - Must carry an AI disclosure if photorealistic.

**Suggested pipeline shape** (inference):
1. The study notes go to an LLM, which writes a script JSON with beats, on-screen text and template choice.
2. TTS produces audio and word timings.
3. A template render runs (Remotion or HyperFrames for text/slides/code, Manim for diagrams).
4. FFmpeg concatenates, mixes music and runs `loudnorm`.
5. The result is a 1080x1920 30 fps H.264/AAC MP4 of 15–60 s.

Everything runs headless through CLI commands that Claude Code or Codex can invoke and verify, for example by extracting frames with FFmpeg and inspecting them.

### Gaps
- No primary data was found on which educational Short formats perform best in retention or engagement in 2026.
- No benchmark was found for end-to-end generation time of such templates on a Windows laptop.
- Exact Shorts/Reels safe-zone pixel dimensions were not sourced this session.
- Current maximum Shorts length was not re-verified this session. It was extended beyond 60 s in older 2024 policy.
- Whether Remotion's or HyperFrames' official template galleries include vertical educational templates was not verified.
