# Open-source video generation platforms for 9:16 educational Shorts/Reels: which one to adopt as the base video maker (as of 13 Dec 2026)

Method note. Repo facts (stars, `pushed_at`, licence, archived flag, git size in KB, open issues+PRs, releases) were pulled from the GitHub **core** REST API on 2026-12-13 (`gh api repos/...`, `/contents`, `/issues`, `/releases`, `/git/trees`). The search API was not used. READMEs, pipeline YAMLs, agent files and tool source were read through `/contents` the same day and are cited to their GitHub file URLs. Web search was used only to discover repos and for policy pages. Nothing was installed, downloaded or run, and nothing was signed into. This file extends, and does not repeat, `research_notes/Short form content pipeline tools/{end_to_end_generators,script_to_video,editing_animation}.md` (8 Dec 2026) and `work/_pipeline/TEST-RESULTS.md` (9 Dec 2026).

The machine assumed throughout: Windows 11 Home, Ryzen 5 8640HS, Radeon 760M iGPU (no CUDA), 15 GB RAM, Docker Desktop + WSL2, 171 GB free. Its measured baseline is HyperFrames 0.10.25 rendering a 49 s 1080x1920 Short in 98.9 s, with about 3.5 min of compute end to end and a peak of about 1.6 GB extra RAM during the render.

---

## Q1. Shortlist re-check and comparison: which whole platform should be the base, and which the fallback?

### Takeaway
Use **OpenMontage** as the base platform. Run it with its HyperFrames render runtime locked, and patch in his proven Kokoro voice, Parakeet word timing and loudnorm steps.
- It is the only actively maintained open-source platform that covers all three of his inputs:
  - his raw footage, via the hybrid, talking-head and screen-demo pipelines plus source-media probing;
  - reference videos, via a first-class reference-analysis workflow that accepts local clips;
  - script-driven explainers.
- It has enforced per-stage human approval gates, ships CLAUDE.md, AGENTS.md and CODEX.md, and uploads nowhere.
- Its costs are real: AGPL-3.0, rough Windows onboarding, landscape defaults, safe-zone advice that is guidance only, and no Kokoro or Parakeet tools.

The fallback is **Orkas-VideoStudio** (MIT): a small, young, local-first footage-editing and motion-graphics studio for Claude Code and Codex that renders through HyperFrames. MoneyPrinterTurbo, Pixelle-Video, NarratoAI, short-video-maker and claude-faceless-shorts-creator are poor bases for original educational Shorts on this laptop. AutoClip and OpenShorts are clip extractors from long recordings, not script-to-Short makers.

### Cited Findings

**Repo snapshot (GitHub core API, 2026-12-13)**

| Repo | Stars | Last push | Licence | Archived | Git size (KB) | Open issues+PRs | Latest release |
|---|---|---|---|---|---|---|---|
| [OpenMontageInc/OpenMontage](https://github.com/OpenMontageInc/OpenMontage) | 87,251 | 2026-12-11 | AGPL-3.0 | no | 78,450 | 380 | none (track `main`) |
| [harry0703/MoneyPrinterTurbo](https://github.com/harry0703/MoneyPrinterTurbo) | 148,969 | 2026-12-12 | MIT | no | 544,085 | 108 | v1.3.12 (2026-12-08) |
| [digitalsamba/agent-video-toolkit](https://github.com/digitalsamba/agent-video-toolkit) | 3,016 | 2026-12-12 | MIT | no | 83,023 | 3 | v0.32.0 (2026-12-11) |
| [zhouxiaoka/autoclip](https://github.com/zhouxiaoka/autoclip) | 23,983 | 2026-12-12 | MIT | no | 122,184 | 38 | v1.7.4 (2026-12-11) |
| [mutonby/openshorts](https://github.com/mutonby/openshorts) | 10,508 | 2026-12-10 | MIT | no | 103,060 | 45 | none |
| [hassancs91/claude-faceless-shorts-creator](https://github.com/hassancs91/claude-faceless-shorts-creator) | 444 | 2026-08-18 | MIT | no | 133,482 | 2 | — |
| [gyoridavid/short-video-maker](https://github.com/gyoridavid/short-video-maker) | 1,539 | 2026-12-01 | MIT | **yes** | 444,293 | 38 | — |
| [ATH-MaaS/Pixelle-Video](https://github.com/ATH-MaaS/Pixelle-Video) | 30,879 | 2026-06-14 | Apache-2.0 | no | 28,868 | 175 | v0.1.15 (2026-01-27) |
| [linyqh/NarratoAI](https://github.com/linyqh/NarratoAI) | 12,088 | 2026-10-24 | MIT | no | 10,858 | 13 | v0.8.7 (2026-07-17) |
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) (his engine) | 100,252 | 2026-12-13 | Apache-2.0 | no | 581,698 | 286 | v0.10.40 (2026-12-12) |
| [Orkas-AI/Orkas-VideoStudio](https://github.com/Orkas-AI/Orkas-VideoStudio) (new) | 588 | 2026-12-11 | MIT | no | 3,660 | — | v2026.12.10 |
| [nexu-io/openmotion](https://github.com/nexu-io/openmotion) (new) | 19,750 | 2026-12-13 | Apache-2.0 | no | 1,004,856 | — | v0.2.1 (2026-11-21) |

**OpenMontage (the full deep dive is in Q3)**
- Its description now reads "12 production pipelines, 100+ tools, 700+ agent skill and production-knowledge files". The latest commits ran 2026-12-09 to 12-11. — [GitHub](https://github.com/OpenMontageInc/OpenMontage)
- It produces no uploads (`tools/publishers/export_bundle.py`, `"uploads": False`). — [export_bundle.py](https://github.com/OpenMontageInc/OpenMontage/blob/main/tools/publishers/export_bundle.py)

**MoneyPrinterTurbo (changes since 8 Dec)**
- v1.3.12 was released 2026-12-08. — [Releases](https://github.com/harry0703/MoneyPrinterTurbo/releases)
- The README hardware table:
  - CPU: 4 cores minimum, 6–8 recommended.
  - RAM: 4 GB minimum, 8 GB recommended, 16 GB+ "better".
  - GPU: "not required"; 4 GB VRAM is recommended mainly for faster-whisper and batch work.
  - Python 3.11+. Windows 10+.
  - Paths should avoid "Chinese characters, special characters or spaces".
  — [README](https://github.com/harry0703/MoneyPrinterTurbo)
- Features (README):
  - It can use your own local images and videos.
  - TTS options include Edge TTS (free), Kokoro, Chatterbox and VoxCPM.
  - Subtitles come from TTS timestamps or local Whisper, with whole-sentence, word-by-word and spring-pop styles.
  - 9:16 output at 1080x1920.
  - "one-click cross-platform publishing" to TikTok, Instagram and YouTube Shorts. — [README](https://github.com/harry0703/MoneyPrinterTurbo)
  - The 8 Dec notes found this publishing goes through the third-party Upload-Post API. — [upload_post.py](https://github.com/harry0703/MoneyPrinterTurbo/blob/main/app/services/upload_post.py)
  - The LLM provider list now includes "OpenAI - Codex" (it reuses the ChatGPT login) and "Claude Code subscription". — [README](https://github.com/harry0703/MoneyPrinterTurbo); [docs/codex-provider.md](https://github.com/harry0703/MoneyPrinterTurbo/blob/main/docs/codex-provider.md)
- Editable local video projects (`docs/video-projects.md`):
  - Commands: `python -m app.services.video_project --project storage/projects/<id> revise episode.json | plan | render | status`.
  - The `episode.json` settings default to `"width": 1080, "height": 1920, "fps": 30`. Each scene has `footage`, `audio` and `narration` fields.
  - It "makes no API calls and does not publish videos".
  - "Short footage loops; long footage is trimmed. Source video audio is replaced with the prepared narration".
  - "Word-aligned subtitles, transitions, overlays and provider generation are not implemented by this first local renderer."
  — [docs/video-projects.md](https://github.com/harry0703/MoneyPrinterTurbo/blob/main/docs/video-projects.md)

**agent-video-toolkit (digitalsamba)**
- Works in Claude Code, Codex (via the experimental `uv run scripts/migrate_to_codex.py --force`), OpenCode and Kiro. Also offers an MCP server and `video_job.py`. — [README](https://github.com/digitalsamba/agent-video-toolkit)
- AI tools run "on your own cloud GPU account": Modal (Starter includes "$30/month free compute") or RunPod. The toolkit's own 90-second video cost "$0.33, measured". Needs Node 22+ and uv. — [README](https://github.com/digitalsamba/agent-video-toolkit)
- Local GPU components: "NVIDIA GPU (8GB+ VRAM) Supported"; "CPU only: Not supported — Impractical processing times". — [docs/optional-components.md](https://github.com/digitalsamba/agent-video-toolkit/blob/main/docs/optional-components.md)
- Voice: ElevenLabs is the default. Qwen3-TTS is "self-hosted, free" on the cloud GPU. 60db is the third option. — [docs/voiceover.md](https://github.com/digitalsamba/agent-video-toolkit/blob/main/docs/voiceover.md)

**AutoClip**
- "local-first AI clipping for podcasts, interviews, and gaming streams".
- Can run "100% offline with Ollama / LM Studio + Whisper / SenseVoice".
- Ships 36 templates, including ONNX 3D-depth templates at "119 FPS on CPU".
- Install: a Windows 10/11 x64 desktop installer (Python and FFmpeg bundled), or `uvx autoclip-mcp` / `npx skills add zhouxiaoka/autoclip`.
- Its showcase clips are cut from third-party celebrity podcasts. — [README](https://github.com/zhouxiaoka/autoclip)

**OpenShorts**
- Self-hosting needs Docker, "8GB+ RAM, model downloads". Speed is "5 to 8 min per 8-min video on CPU".
- Self-hosted auto-posting goes "With your own Upload-Post account".
- Includes "AI Shorts (UGC videos with AI actors)".
- Its `/mcp` works "only while your machine is on". — [README](https://github.com/mutonby/openshorts)

**Pixelle-Video**
- The changelog ends at 2026-01-14 and there have been no pushes since 2026-06-14.
- Images, video and TTS workflows need local ComfyUI (default `http://127.0.0.1:8188`) or the RunningHub cloud ("48G VRAM machine").
- Has a Windows one-click package. Docs are Chinese-first. — [README](https://github.com/ATH-MaaS/Pixelle-Video)

**NarratoAI**
- Re-edits existing videos with AI commentary (film and drama "解说", i.e. narrated recaps).
- Windows x64 integrated package. Minimum 4-core CPU and 8 GB RAM; GPU optional. Streamlit WebUI. — [README](https://github.com/linyqh/NarratoAI)

**claude-faceless-shorts-creator**
- Last push 2026-08-18. Requires an ElevenLabs key for voice, SFX and music. Claude Code skills only (`/make-short` pure-TSX Remotion). — [README](https://github.com/hassancs91/claude-faceless-shorts-creator)

**short-video-maker**
- Archived. Pexels-background Shorts built with Kokoro, whisper.cpp and Remotion, exposed through MCP/REST. See the 8 Dec notes. — [GitHub](https://github.com/gyoridavid/short-video-maker)

**Orkas-VideoStudio (new option)**
- "MIT-licensed and local-first". "Editing, designed motion graphics, captions and transcription need no API keys ... There is no hosted backend and no account to create." — [README](https://github.com/Orkas-AI/Orkas-VideoStudio)
- Footage editing: "Trim, join, reframe to 9:16 / 1:1 / 16:9, keep or mix clip sound, overlay, burn subtitles and normalize loudness". It can also "find highlights, rank repeated takes and remove silences or filler words, recording the evidence for each cut". "A script you give it is made as written." — [README](https://github.com/Orkas-AI/Orkas-VideoStudio)
- Rendering: "HyperFrames does the page rendering and frame capture; ffmpeg does editing and measurement". It pins HyperFrames **0.7.60**. Transcription is "delegated to HyperFrames / whisper.cpp". Needs Node ≥22 and ffmpeg/ffprobe on PATH. — [README](https://github.com/Orkas-AI/Orkas-VideoStudio)
- Agent integration:
  - Skills: `ovs skills --install --target claude` (into ~/.claude/skills) or `--target codex` (into ~/.agents/skills).
  - MCP: `claude mcp add ovs -- node .../packages/mcp/dist/index.js` and `codex mcp add ovs -- ...`.
  - The Studio canvas can host its own Codex 0.160.1+ or Claude Code 2.1.148+ session.
  — [README](https://github.com/Orkas-AI/Orkas-VideoStudio)
- Production layout:
  - `<name>/assets.json`, `product.json` (sourced facts), `media/`.
  - `videos/main/manifest.json`: "the scene timeline: scenes, clips, text, narration, music tracks, captions".
  - Commands: `ovs timeline import|prepare|status|check|snapshot|render|ship`, plus `edit trim-silence|remove-fillers|reframe|burnsubs|normalize-loudness`.
  — [README](https://github.com/Orkas-AI/Orkas-VideoStudio)
- TTS (`ovs speak`) providers: openai, openai-compatible, doubao, minimax, aliyun, google, elevenlabs. "Passing these checks doesn't certify visual quality." — [README](https://github.com/Orkas-AI/Orkas-VideoStudio)
- Its issue list is small (about 17), with no Windows issues. The vendor also sells the Orkas desktop app, with credits. — [Issues](https://github.com/Orkas-AI/Orkas-VideoStudio/issues?q=is%3Aissue)

**OpenMotion (new option)**
- "Upload a reference video or paste a social video link to recreate it with your own brand kit and copy". Defines Motion.md, a shot-order format. Works with Claude Code, Codex and WorkBuddy. Its listed generation models are all paid cloud services. — [README](https://github.com/nexu-io/openmotion)
- The default agent path connects to a hosted "Cloud MCP" over OAuth 2.1. The desktop app is "cloud-first". Local source setup is labelled "Legacy ... archived", and building from source needs Node.js 26.11.1. It can import HyperFrames project ZIPs. — [README](https://github.com/nexu-io/openmotion)

**Other late-2026 projects**
- Found via a CC0, "weekly-updated" ranked list ([sasateguh/awesome-ai-video-for-creators](https://github.com/sasateguh/awesome-ai-video-for-creators), 28 stars; the author also advertises paid services). Stats below re-checked via the API:

| Repo | Stars | Created | Last push | Licence | What it is |
|---|---|---|---|---|---|
| [Vincentwei1021/anything2explainer](https://github.com/Vincentwei1021/anything2explainer) | 4,065 | 2026-09-08 | 2026-12-09 | NOASSERTION | Topic in, narrated explainer out |
| [Vincentwei1021/video-talkcraft](https://github.com/Vincentwei1021/video-talkcraft) | 2,819 | 2026-08-22 | 2026-12-10 | NOASSERTION | Voiceover-driven explainer skill |
| [edenfunf/reelmimic](https://github.com/edenfunf/reelmimic) | 2,070 | 2026-09-28 | 2026-11-21 | MIT | Reference-video style cloning into 2D animation |
| [darkzOGx/youtube-automation-agent](https://github.com/darkzOGx/youtube-automation-agent) | 5,615 | 2025-08-14 | 2026-12-11 | MIT | "runs a YouTube channel end to end" |
| [iart-ai/motion-skills](https://github.com/iart-ai/motion-skills) | 2,999 | 2026-06-22 | 2026-12-09 | MIT | 56 skills, including Manim and Reels |
| [GTKottman/mortiflix-oss](https://github.com/GTKottman/mortiflix-oss) | 721 | 2026-10-05 | 2026-11-06 | AGPL-3.0 | "you approve every stage" |
| [0xS4N4TG/papercut-explainer](https://github.com/0xS4N4TG/papercut-explainer) | 308 | 2026-10-13 | 2026-12-06 | MIT | Vertical cut-paper explainers, Remotion |
| [howznguyen/shorts-kit](https://github.com/howznguyen/shorts-kit) | 240 | 2026-11-04 | 2026-11-26 | MIT | Vertical narrated Shorts, Remotion, "fact ledger" |
| [zeative/motion-educator](https://github.com/zeative/motion-educator) | 156 | 2026-11-14 | 2026-12-11 | MIT | Teardown-style educational videos |

  — GitHub API 2026-12-13; descriptions from [the list](https://github.com/sasateguh/awesome-ai-video-for-creators)

### Inferences
- **Decision: OpenMontage as base.**
  - *Coverage.* It is the only candidate that natively handles all three folders he keeps per video:
    - "raw footage": the hybrid, talking-head and screen-demo pipelines, plus "Source media inspection".
    - "references": the Reference Video Entry Point, which takes local clips as well as URLs.
    - Script-first explainers: animated-explainer.
  - *Fit with his hub.* It already has the human-in-the-loop gate model his hub enforces, and agent files for both Claude Code and Codex.
  - *No surprise uploads.* It has no uploader, so nothing can be published by accident.
  - *Licence.* AGPL is not a practical barrier for private local use (see Q3).
  - *What makes it work on this laptop.* Lock `render_runtime` to HyperFrames, which he has already proven in 100 s renders and which has Shorts/Reels safe-zone checks. Then add Kokoro TTS, Parakeet word timing with his script-wins caption alignment, and the two-pass loudnorm as custom steps or tools (Q6).
- **Why not keep only his own HyperFrames scripts?** That works today, but it is not a "platform". He would have to build reference analysis, footage probing and selection, gates and the project ledger himself, and OpenMontage already provides these.
- **Fallback: Orkas-VideoStudio.**
  - For: MIT licence, local-first, built on HyperFrames, Claude Code and Codex skills plus MCP, a scene-timeline manifest that maps well onto a `script.json` job folder, and strong own-footage editing (silence and filler removal, take ranking, 9:16 reframe).
  - Against: it is five months old with 588 stars, so its maintenance risk is high. It pins HyperFrames 0.7.60, three minor versions behind his 0.10.25. Its TTS is API-only, though an `openai-compatible` endpoint could point at a local Kokoro server (untested).
  - If Windows friction with OpenMontage proves too high in a one-day trial, switch the roles.
- **Not recommended as base:**
  - MoneyPrinterTurbo: a stock-footage and TTS generator. It is the highest policy-risk pattern, has a sponsor-heavy README, uses an aggregator uploader, and its local-project mode has no word captions.
  - agent-video-toolkit: its AI tools need a cloud GPU (Modal or RunPod) and its CPU-local path is "Not supported".
  - Pixelle-Video: stalled, and needs a ComfyUI GPU or RunningHub.
  - NarratoAI: film-commentary recaps, not explainers.
  - claude-faceless: Claude-only, needs paid ElevenLabs, last push in August.
  - short-video-maker: archived.
  - OpenMotion: cloud-first, built for recreating other creators' Reels, with paid models.
- **Clip extraction is a separate need.** If he later wants Shorts cut from his own long lecture or screen recordings, AutoClip (Windows installer, offline Whisper and Ollama, MCP) is the better companion than OpenShorts (Docker and 8 GB RAM, "5 to 8 min per 8-min video on CPU").

### Gaps
- No independent, side-by-side output-quality comparison of OpenMontage, Orkas and MoneyPrinterTurbo exists. Quality judgements here rest on READMEs and issue reports.
- Orkas-VideoStudio has no visible Windows track record: few issues, and no Windows-specific bug reports or confirmations.
- The very high star counts on several months-old repos (OpenMotion 19.7k; list entries such as video-shotcraft 25.5k) could not be checked for inflation.

---

## Q2. Educational CS/maths explainers: Manim-based AI generators and code/diagram-to-video tools. Which are maintained, and do any output vertical 1080x1920?

### Takeaway
None of the Manim AI generators targets vertical 9:16 out of the box, and the research-grade ones are landscape, Linux/bash-oriented and depend on paid LLM APIs. Maintained options are:
- **Code2Video**: ICML 2026, MIT, last push 2026-11-17. Best quality needs Claude Opus plus a Gemini VLM. No narration step in the README.
- **makefinks/manim-generator**: small, but a clean CLI writer/reviewer loop.
- **adithya-s-k/manim_skill**: agent skills.
- **Math-To-Manim**: very active, but now an RL research project for research-maths films.

TheoremExplainAgent is stale (July 2025). The practical route for him is Manim as a *scene generator* inside the base platform (OpenMontage's `math_animate` tool or an agent skill), rendered with `-r "1080,1920"`. Narration, captions and safe-zone checks stay in the HyperFrames layer.

### Cited Findings

| Repo | Stars | Last push | Licence | Key facts |
|---|---|---|---|---|
| [showlab/Code2Video](https://github.com/showlab/Code2Video) | 2,532 | 2026-11-17 | MIT | "[ICML 2026] Video generation via code". Planner/Coder/Critic tri-agent on Manim Community v0.19.0. "Best Manim code quality achieved with Claude-4-Opus". The Critic needs a Gemini VLM key; IconFinder key optional. Runs via `sh run_agent_single.sh --knowledge_point "..."`. All showcase cells are `aspect-ratio: 16 / 9`. |
| [TIGER-AI-Lab/TheoremExplainAgent](https://github.com/TIGER-AI-Lab/TheoremExplainAgent) | 1,529 | 2025-07-27 | MIT | ACL 2025. Manim + LaTeX with Kokoro TTS (`kokoro-v0_19.onnx`). Examples use `openai/o3-mini`. Bash `export PYTHONPATH`. |
| [HarleyCoops/Math-To-Manim](https://github.com/HarleyCoops/Math-To-Manim) | 3,231 | 2026-12-12 | MIT | "turns frontier mathematical papers, Lean 4 statements, and research questions into verified 3D Manim and Blender EEVEE films". Includes a Prime Intellect RL environment. Landscape 720p/1080p30 films. Self-reported: "A live Family 028 attempt stopped during Codex startup on Windows". Needs Python 3.11+, Node, FFmpeg and LaTeX. |
| [makefinks/manim-generator](https://github.com/makefinks/manim-generator) | 124 | 2026-09-04 | MIT | `manim-generate --video-data "..." --manim-model ... --review-model ... --review-cycles 3`. Code-writer + reviewer loop using execution logs. Windows notes (Chocolatey for ffmpeg/LaTeX). |
| [adithya-s-k/manim_skill](https://github.com/adithya-s-k/manim_skill) | 1,437 | 2026-01-23 | MIT | `npx skills add adithya-s-k/manim_skill` provides `manimce-best-practices` and `manimgl-best-practices`. |
| [marcelo-earth/generative-manim](https://github.com/marcelo-earth/generative-manim) | 951 | 2026-09-17 | Apache-2.0 | "GPT for video generation"; small repo. |
| [ManimCommunity/manim](https://github.com/ManimCommunity/manim) | 43,978 | 2026-12-07 | MIT | Active (434 open issues+PRs). |
| [ManimCommunity/manim-voiceover](https://github.com/ManimCommunity/manim-voiceover) | 334 | 2026-06-15 | MIT | No push for 6 months; 62 open issues+PRs. |
| [jeertmans/manim-slides](https://github.com/jeertmans/manim-slides) | 1,016 | 2026-12-07 | MIT | Live presentations, not rendered Shorts. |
| [sleuth-io/code-video-generator](https://github.com/sleuth-io/code-video-generator) | 253 | 2024-08-19 | Apache-2.0 | "Generates code walkthrough videos using Manim"; stale, no LLM. |
| [xjtai/ManimCat](https://github.com/xjtai/ManimCat), [nabin2004/Manimator](https://github.com/nabin2004/Manimator) | 1 each | 2026-04 / 2026-03 | — | Negligible traction. |

- A web search for Manim AI generators returned manim-generator, Code2Video, Manimator, TheoremExplainAgent, ManimCat and an itgoyo Manim skill. None of them mentions vertical or 9:16 output. (search summary)
- Code2Video's paper is arXiv [2510.01174](https://arxiv.org/abs/2510.01174) (NeurIPS 2025 DL4C workshop; ICML 2026 poster per [icml.cc](https://icml.cc/virtual/2026/poster/65050)).
- Inside OpenMontage:
  - `tools/graphics/math_animate.py` runs Manim (`dependencies = ["cmd:manim"]`, a resource profile of 1 GB RAM and 0 VRAM). It executes caller-supplied `scene_code` on the host, behind a static safety scan. — [math_animate.py](https://github.com/OpenMontageInc/OpenMontage/blob/main/tools/graphics/math_animate.py)
  - Issue #864 (opened 2026-10-28, still open) reports a "safety scan bypass ... allowing host command execution". Commit "fix(math_animate): allowlist imports and block module internals in the scene scan (#1023)" landed 2026-12-09. — [#864](https://github.com/OpenMontageInc/OpenMontage/issues/864); [commits](https://github.com/OpenMontageInc/OpenMontage/commits/main)
  - `tools/graphics/code_snippet.py` uses Pygments + Pillow, which renders static images, not animated walkthroughs. `diagram_gen.py` uses mermaid-cli. — [tools/graphics](https://github.com/OpenMontageInc/OpenMontage/tree/main/tools/graphics)
  - The screen-demo pipeline has a "SYNTHETIC (Remotion TerminalScene)" mode for "CLI/terminal/install-flow demos". — [screen-demo.yaml](https://github.com/OpenMontageInc/OpenMontage/blob/main/pipeline_defs/screen-demo.yaml)
- OpenMontage issue #945 (closed 2026-11-14) found that public Prefix Sums and Monotonic Stack teaching Shorts had "teaching content occupies a landscape strip inside the portrait frame". "Index labels, formulas and stack operations are tiny at phone size". It notes that output "can be 9:16 and pass container QA while the lesson is still laid out for 16:9". — [#945](https://github.com/OpenMontageInc/OpenMontage/issues/945)
- Issue #947 asks to "Require an early worked example and explicit payoff in educational Shorts". — [Issues](https://github.com/OpenMontageInc/OpenMontage/issues/947)

### Inferences
- For his CS and maths Shorts, the Manim generators are best treated as **scene-code authors**, not platforms. Claude Code with a Manim skill (manim_skill, or OpenMontage's `math_animate`) writes a scene. Manim renders it at 1080x1920, and the clip drops into the HyperFrames composition, where captions, voice and safe-zone checks already work.
- Issue #945 is the single most relevant quality warning for him. Any landscape-designed diagram (Manim default 16:9, Code2Video, Math-To-Manim) shrunk into 9:16 becomes unreadable at phone size. Author scenes natively in portrait with large text, and check frames at about 360 px width.
- Prefer HyperFrames HTML/GSAP or Remotion code blocks for code walkthroughs. They are crisp, editable, and the existing stack already handles them. OpenMontage's code_snippet tool only makes stills, and sleuth-io's generator is stale.
- Code2Video's best results need Claude Opus plus Gemini API keys, which means paid API usage per video. That conflicts with "prefer free and local" for daily output, unless Claude Code itself writes the Manim code on his subscription.

### Gaps
- No benchmark was found for Manim CE CPU render time of a 45–60 s 1080x1920 scene on a Ryzen laptop.
- Whether the itgoyo "Manim Video" Claude skill is maintained could not be checked (the repo name is unknown; the search hit was a typingmind listing).
- Code2Video's README shows no TTS or narration stage; whether one exists in its source was not verified.

---

## Q3. OpenMontage in depth: pipelines, free path, Backlot, gates, publishing, Windows setup, footage and reference handling, Claude Code and Codex support, AGPL

### Takeaway
OpenMontage is a large, very active (multiple commits per day) AGPL Python+Node agent framework.
- **Pipelines and gates.** It has 13 YAML pipelines, each with director skills and binding `human_approval_default` gates. `lib/checkpoint.py` raises a "GATE VIOLATION" if a gated stage is marked complete without approval. A local FastAPI "Backlot" board shows progress and the asset contact sheet.
- **Free path.** Piper TTS (default voice `en_US-lessac-medium`), faster-whisper on CPU, Archive.org/NASA/Wikimedia footage plus free-key stock, and Remotion or HyperFrames rendering.
- **Publishing.** `export_bundle.py` is local packaging only, with no upload.
- **Windows.** PowerShell setup is documented, but onboarding is reported as painful (#756), and several Windows/UTF-8 fixes are still open PRs.
- **Agents.** Claude Code and Codex both drive it through CLAUDE.md, AGENTS.md and CODEX.md, all of which point at a 49 KB AGENT_GUIDE.md.
- **Licence.** Under AGPL, running a privately modified copy locally triggers no obligations.

### Cited Findings

**Pipelines and runtime choice**
- `pipeline_defs/` holds animated-explainer, animation, avatar-spokesperson, character-animation, cinematic, clip-factory, documentary-montage, framework-smoke, hybrid, localization-dub, podcast-repurpose, screen-demo and talking-head. — [pipeline_defs](https://github.com/OpenMontageInc/OpenMontage/tree/main/pipeline_defs)
- animated-explainer:
  - Research-first. `reference_input.supported: true`, with tools video_analyzer, transcript_fetcher, video_downloader, scene_detect and frame_sampler.
  - Budget default $2.00 and `max_wall_time_minutes: 20`.
  - Playbooks: clean-professional, flat-motion-graphics, minimalist-diagram.
  — [animated-explainer.yaml](https://github.com/OpenMontageInc/OpenMontage/blob/main/pipeline_defs/animated-explainer.yaml)
- talking-head: "Takes raw footage of a person speaking, transcribes it, makes edit decisions, generates subtitles, mixes audio". Gated stages are idea, script, scene_plan, assets and publish; edit and compose have `human_approval_default: false`. — [talking-head.yaml](https://github.com/OpenMontageInc/OpenMontage/blob/main/pipeline_defs/talking-head.yaml)
- hybrid: "source footage + designed or generated support assets: interviews plus diagrams ... screen recordings plus companion graphics". Same gating pattern. — [hybrid.yaml](https://github.com/OpenMontageInc/OpenMontage/blob/main/pipeline_defs/hybrid.yaml)
- screen-demo: "REAL CAPTURE" (screen_recorder, cap_recorder, playwright-recording) or "SYNTHETIC (Remotion TerminalScene)". — [screen-demo.yaml](https://github.com/OpenMontageInc/OpenMontage/blob/main/pipeline_defs/screen-demo.yaml)
- clip-factory: "Takes long-form content ... and produces multiple short clips". — [clip-factory.yaml](https://github.com/OpenMontageInc/OpenMontage/blob/main/pipeline_defs/clip-factory.yaml)
- The renderer is chosen at proposal and locked as `render_runtime`. "Remotion is the default for data-driven explainers ... HyperFrames is the default for motion-graphics-heavy briefs". "Silent runtime swap is forbidden". — [README](https://github.com/OpenMontageInc/OpenMontage); [AGENT_GUIDE.md](https://github.com/OpenMontageInc/OpenMontage/blob/main/AGENT_GUIDE.md)

**Free path**
- Narration: Piper TTS ("Free offline"). Footage: Archive.org + NASA + Wikimedia Commons, plus Pexels/Unsplash/Pixabay with free developer keys. Composition: Remotion ("TikTok-style word-level captions") or HyperFrames. — [README](https://github.com/OpenMontageInc/OpenMontage)
- "When no video generation providers are configured, the agent generates still images and Remotion turns them into fully animated video." — [README](https://github.com/OpenMontageInc/OpenMontage)
- `piper_tts.py`: default model `en_US-lessac-medium`; resource profile 512 MB RAM, 0 VRAM, 200 MB disk. — [piper_tts.py](https://github.com/OpenMontageInc/OpenMontage/blob/main/tools/audio/piper_tts.py)
- `transcriber.py` wraps faster-whisper/WhisperX (`pip install faster-whisper  # CPU mode`, about 2 GB RAM). — [transcriber.py](https://github.com/OpenMontageInc/OpenMontage/blob/main/tools/analysis/transcriber.py)
- `tools/audio` has 17 TTS backends (azure, cartesia, dashscope, doubao, elevenlabs, fish_audio, gemini, google, grok, heygen, inworld, kling, mai, minicut, mistral, openai, piper). There is **no Kokoro** and no Parakeet. — [tools/audio](https://github.com/OpenMontageInc/OpenMontage/tree/main/tools/audio)
- Local video-generation providers (WAN, Hunyuan, CogVideo, LTX, Local Diffusion) are "Local GPU". `requirements-gpu.txt` installs torch "when GPU is available". — [README](https://github.com/OpenMontageInc/OpenMontage); [requirements-gpu.txt](https://github.com/OpenMontageInc/OpenMontage/blob/main/requirements-gpu.txt)

**Backlot and approval gates**
- Backlot is "a local board that fills itself in as the pipeline runs". "The storyboard is now a real approval gate" (a scene contact sheet with takes, prompts and per-asset cost). "Creative gates hold until you answer ... you reply in chat". Commands: `python -m backlot open [<project-id>]`, plus a REPLAY RUN button. — [README](https://github.com/OpenMontageInc/OpenMontage)
- "Human approval gates are enforced, not suggested — proposal, script, scene plan, generated assets, and publish all pause for your sign-off. The checkpoint writer rejects a 'completed' gated stage without recorded approval". — [README](https://github.com/OpenMontageInc/OpenMontage)
- AGENT_GUIDE gate rules:
  - The manifest's `human_approval_default` "is binding".
  - At a gate the agent writes `awaiting_human` "then END YOUR TURN".
  - "Approval is per-gate. An early 'go ahead' never covers later gates". Full-run pre-authorisation must be a `decision_log` entry with `category: "approval_policy"`.
  - A proposal also needs `proposal_packet.approval.status` approved.
  — [AGENT_GUIDE.md](https://github.com/OpenMontageInc/OpenMontage/blob/main/AGENT_GUIDE.md)
- Backlot hardening: PR #832 "restrict requests to local hostnames" (closed 2026-10-21); PR #893 "Configure Backlot bind, logging, and trusted hosts via environment" (closed). — [#832](https://github.com/OpenMontageInc/OpenMontage/pull/832); [#893](https://github.com/OpenMontageInc/OpenMontage/pull/893)
- `config.yaml` budget defaults: `mode: warn`, `total_usd: 10.00`, `single_action_approval_usd: 0.50`, `require_approval_for_new_paid_tool: true`. — [config.yaml](https://github.com/OpenMontageInc/OpenMontage/blob/main/config.yaml)

**Publishing: `tools/publishers/export_bundle.py`** (the only file in `tools/publishers/`)
- "This tool does that packaging deterministically and locally — no external account, no upload, no cost."
- `supports = {"local_offline": True, "free": True, "uploads": False}`; `not_good_for`: "uploading directly to YouTube/TikTok/etc. (no network publish)".
- It writes `exports/<project_name>` with metadata and a `publish_log` of `status: "exported"`. "A networked publisher (e.g. a YouTube uploader) can be added later".
— [export_bundle.py](https://github.com/OpenMontageInc/OpenMontage/blob/main/tools/publishers/export_bundle.py)
- Issue #945 references `tools/publishers/shorts_funnel.py:generate_short`, which is not on `main` today. — [#945](https://github.com/OpenMontageInc/OpenMontage/issues/945)

**Windows setup, versions and size**
- Prerequisites:
  - Python 3.10+; `.python-version` pins 3.11.
  - FFmpeg.
  - Node "22.x (22.23.4+), 24.x (24.22.1+), or 26.x (26.12.1+)"; `.node-version` pins 22.23.4.
  - "An AI coding assistant".
  — [README](https://github.com/OpenMontageInc/OpenMontage); [.node-version](https://github.com/OpenMontageInc/OpenMontage/blob/main/.node-version)
- PowerShell route (since there is no `make`): `py -3 -m venv .venv; .\.venv\Scripts\Activate.ps1; python -m pip install 'pip>=26.2.2'; python -m pip install -r requirements.txt; cd remotion-composer; npm install; cd ..; python -m pip install piper-tts; Copy-Item .env.example .env`. Also: "If npm install fails with ERR_INVALID_ARG_TYPE, use npx --yes npm install". — [README](https://github.com/OpenMontageInc/OpenMontage)
- It requires `pip>=26.2.2` and `certifi>=2026.10.19` because of the "eMudhra intermediate CA compromise". — [README](https://github.com/OpenMontageInc/OpenMontage); [requirements.txt](https://github.com/OpenMontageInc/OpenMontage/blob/main/requirements.txt)
- Core Python deps are light: pyyaml, pydantic, jsonschema, Pillow, numpy, requests, google-auth, google-genai, openai, fastapi/uvicorn/watchfiles, websockets, pythainlp. Remotion is `^4.0.484` with React 18. — [requirements.txt](https://github.com/OpenMontageInc/OpenMontage/blob/main/requirements.txt); [remotion-composer/package.json](https://github.com/OpenMontageInc/OpenMontage/blob/main/remotion-composer/package.json)
- Size: the git repo is 78,450 KB (GitHub API) with 2,755 tree entries (git trees API). — [GitHub](https://github.com/OpenMontageInc/OpenMontage)
- Default `output.default_resolution: "1920x1080"` (landscape). The README lists YouTube Shorts and Instagram Reels at 1080x1920 as targets. — [config.yaml](https://github.com/OpenMontageInc/OpenMontage/blob/main/config.yaml); [README](https://github.com/OpenMontageInc/OpenMontage)

**Windows-related issues and PRs** (from the last 400 issues+PRs)
- **#756 OPEN** (2026-10-09) "Windows onboarding with Claude Code is too slow and error-prone". In Russian, it reports constant approval prompts for ordinary file writes, hook errors where "Bash commands are incompatible with PowerShell", and failure to finish even a simple test video. — [#756](https://github.com/OpenMontageInc/OpenMontage/issues/756)
- #888 OPEN: "Piper TTS shows as unavailable unless the virtualenv is activated". It blocks animated-explainer at `assets`. Fix PRs #894 and #940 are still open. — [#888](https://github.com/OpenMontageInc/OpenMontage/issues/888)
- Other open items:
  - #1027 OPEN PR "Fix 7 test failures on Windows (webp mime, fontfile resolution, utf-8 reads)"
  - #1021 OPEN ".webp inputs are sent as image/png on Windows"
  - #990 OPEN PR "fix(hyperframes): decode CLI output as UTF-8 on Windows"
  - #861 OPEN PR "Piper UTF-8 on Windows and vertical-friendly Remotion titles"
  - #726 OPEN PR "make scene defaults frame-aware for vertical output"
  - #987 OPEN PR "security: harden installers and update vulnerable dependencies"
  — [Issues](https://github.com/OpenMontageInc/OpenMontage/issues)
- Closed and helpful: #878 "configurable caption layout and tail padding for vertical shorts"; #823 "configure config, env file, styles, pipelines and runtime roots by environment"; #842/#889 Piper UTF-8 fixes. — [PRs](https://github.com/OpenMontageInc/OpenMontage/pulls?q=is%3Apr)

**User footage and reference videos**
- "Source media inspection — when users supply their own footage, the system probes every file (resolution, codec, audio channels, duration) and builds planning implications before a single creative decision is made." — [README](https://github.com/OpenMontageInc/OpenMontage)
- Reference Video Entry Point:
  - Triggered when the user gives "a video URL or local video file as inspiration".
  - The agent must read `skills/meta/video-reference-analyst.md`, run video_analyzer, transcript extraction, scene detection and frame sampling, then present "2-3 differentiated concepts ... not a carbon copy".
  - Its output covers what it keeps ("pacing, hook style, structure, tone") and what it changes.
  — [AGENT_GUIDE.md](https://github.com/OpenMontageInc/OpenMontage/blob/main/AGENT_GUIDE.md); [README](https://github.com/OpenMontageInc/OpenMontage)
- Project workspace:
  - Layout: `projects/<kebab-case-name>/{artifacts/, assets/{images,video,audio,music}, assets/subtitles.srt, renders/final.mp4}`, with checkpoints `checkpoint_<stage>.json` and a `history/` archive.
  - "always pass an explicit output_path under projects/<project-id>/".
  - `init_project(...)` creates `project.json`, which is the board marker.
  — [AGENT_GUIDE.md](https://github.com/OpenMontageInc/OpenMontage/blob/main/AGENT_GUIDE.md)
- `skills/creative/short-form.md` gives a "Universal safe zone: 900x1400px centered" and "Bottom dead zones are critical — platform UI ... covers the bottom 300-320px". This is agent guidance, not an automated check. — [short-form.md](https://github.com/OpenMontageInc/OpenMontage/blob/main/skills/creative/short-form.md)

**Claude Code and Codex**
- CLAUDE.md and AGENTS.md: "MANDATORY: Read AGENT_GUIDE.md before responding to ANY user message ... There are no instructions in this file." CODEX.md points to AGENT_GUIDE.md and PROJECT_CONTEXT.md. AGENT_GUIDE.md is 49,725 bytes. — [CLAUDE.md](https://github.com/OpenMontageInc/OpenMontage/blob/main/CLAUDE.md); [CODEX.md](https://github.com/OpenMontageInc/OpenMontage/blob/main/CODEX.md); [AGENTS.md](https://github.com/OpenMontageInc/OpenMontage/blob/main/AGENTS.md)
- Repo folders `.claude/` (commands, skills, launch.json), `.codex/prompts`, `.agents/skills` (including vendored HyperFrames and Remotion skill copies), `.cursor`, `.windsurfrules`. Open PR #970 "add agents plugin marketplace and Codex plugin". — [repo root](https://github.com/OpenMontageInc/OpenMontage); [#970](https://github.com/OpenMontageInc/OpenMontage/pull/970)
- "Coming soon: Local LLM support via Ollama and LM Studio". `config.yaml` has `llm.provider: anthropic`. — [README](https://github.com/OpenMontageInc/OpenMontage); [config.yaml](https://github.com/OpenMontageInc/OpenMontage/blob/main/config.yaml)

**AGPL-3.0 text** (the gnu.org FAQ fetch failed with ECONNREFUSED, so this is quoted from the repo's LICENSE)
- §2: "You may make, run and propagate covered works that you do not convey, without conditions so long as your license otherwise remains in force." — [LICENSE](https://github.com/OpenMontageInc/OpenMontage/blob/main/LICENSE)
- §2: "The output from running a covered work is covered by this License only if the output, given its content, constitutes a covered work." — [LICENSE](https://github.com/OpenMontageInc/OpenMontage/blob/main/LICENSE)
- §13: "if you modify the Program, your modified version must prominently offer all users interacting with it remotely through a computer network (if your version supports such interaction) an opportunity to receive the Corresponding Source". — [LICENSE](https://github.com/OpenMontageInc/OpenMontage/blob/main/LICENSE)

### Inferences
- **AGPL for his use.** Running a locally modified OpenMontage for himself is unconditional (§2). The rendered MP4s are not covered (§2 output clause), so the uploads are his.
  - §13 applies only if *other people* interact with his modified copy over a network. Example: exposing Backlot or a hub page that drives OpenMontage to friends or the internet. Keep Backlot bound to localhost, which is the default since PR #832.
  - If he publishes his modified OpenMontage fork, it must stay AGPL. Keep his own hub code in a separate repo that only calls OpenMontage as a subprocess or CLI, rather than copying OpenMontage source into the hub. This keeps the hub's licence free.
- **Gates.** OpenMontage's "END YOUR TURN" gate model matches his hub's approval model. Decide which is authoritative to avoid double approvals. One option: let the hub record approval and write a `decision_log` `approval_policy` entry, so a single hub approval covers named gates.
- **Context cost.** The mandatory 49 KB AGENT_GUIDE read on every session, plus 700+ skill files, means each Claude Code or Codex session starts with a large context load. Expect slower and costlier agent turns than his lean HyperFrames scripts.
- **Codex.** Codex's sandbox cannot start headless Chrome (TEST-RESULTS.md). OpenMontage's Remotion and HyperFrames renders will therefore still have to run in Claude's session or a normal terminal, exactly as today. Codex can still drive the non-browser stages: research, script, scene plan, Piper or Kokoro voice, transcription.
- **Windows effort.** Budget a day of setup and fixes:
  - Use PowerShell, not `make`.
  - Always call `.venv\Scripts\python` with the venv activated, because of the Piper PATH bug #888.
  - Watch for UTF-8 decoding errors until #990/#1027/#861 merge.
  - Replace any Bash-only hooks with PowerShell equivalents (#756).
  - Reuse his `hf.mjs` environment variables (`HYPERFRAMES_FFMPEG_PATH`, cache and lock dirs, `HYPERFRAMES_NO_TELEMETRY=1`) for the HyperFrames runtime.
- **Install size.** The repo is about 78 MB; `remotion-composer/node_modules` plus Chrome Headless Shell is probably a few hundred MB (not measured). Piper voices are about 200 MB by the tool's own profile, and faster-whisper models run 0.1–3 GB depending on size. Skip `requirements-gpu.txt`, since there is no CUDA and torch would waste several GB. With 171 GB free, disk is not a constraint.
- **Safe zones.** OpenMontage's 900x1400 "universal safe zone" runs from y≈260 to 1660. That is looser than the band his HyperFrames Shorts check measured (y 288–1248, x 48–888), so the bottom 670 px are not protected by OpenMontage's guidance alone. Keep `hyperframes check --safe-zone=shorts` and `--safe-zone=reels` as hard gates.

### Gaps
- No public timing data exists for a full OpenMontage zero-key run (research → render) on a CPU-only Windows laptop.
- The exact on-disk install size after `npm install` and `pip install` was not measured, by design (research only).
- Whether OpenMontage's `.claude/` settings include Bash-only hooks today (the #756 complaint) was not confirmed. `.claude/settings.json` returned 404, so hooks may live elsewhere or have been removed.
- `skills/meta/video-reference-analyst.md` was not read. Whether it downloads YouTube references with yt-dlp by default (`video_downloader` is listed) and how it handles local folders of several reference files is unverified.
- Whether a user-recorded narration WAV can replace TTS in animated-explainer without code changes was not found in the README or AGENT_GUIDE. It is explicit only for music ("Bring your own" track).

---

## Q4. Fit on this laptop: Windows 11, AMD iGPU (no CUDA), 15 GB RAM. CPU render time for 45–60 s, own footage and voice, word-timed captions, safe zones, uploads, and agent drivability

### Takeaway
Everything that renders through headless Chrome + FFmpeg (HyperFrames, Remotion, so OpenMontage, Orkas and claude-faceless) runs on this CPU-only machine. The only measured number is his own: **49 s rendered in 98.9 s**, about 3.5 min end to end. Tools whose value comes from local GPU models are effectively cloud-only here:
- agent-video-toolkit: "CPU only: Not supported"; Modal is recommended.
- Pixelle-Video: ComfyUI GPU or RunningHub.
- OpenMontage's WAN, Hunyuan, CogVideo and LTX providers.

MoneyPrinterTurbo runs on CPU, but published timings are anecdotal. OpenShorts self-reports "5 to 8 min per 8-min video on CPU". Uploads: OpenMontage has none; MoneyPrinterTurbo and OpenShorts use the Upload-Post aggregator; agent-video-toolkit uses the official YouTube Data API.

### Cited Findings

**Comparison matrix** (facts from the sources cited in Q1–Q3 unless noted)

| Candidate | Win 11 native? | GPU need | RAM | Own raw footage | Own voice | Word-timed captions | Safe zones | Uploads (how) | Claude Code / Codex |
|---|---|---|---|---|---|---|---|---|---|
| OpenMontage | Yes, PowerShell steps documented; open bugs (#756, #888, #1021, #990) | None for free path | Tool profiles 0.5–2 GB each | Yes: talking-head, hybrid, screen-demo, source probing | Footage audio in talking-head; narration file for explainers not documented | Remotion "TikTok-style word-level captions"; faster-whisper word timestamps | Guidance only (900x1400); HyperFrames runtime can run `check --safe-zone` | **None** (`uploads: False`) | Both (CLAUDE.md / AGENTS.md / CODEX.md) |
| Orkas-VideoStudio | Not documented either way (Node + ffmpeg) | None for editing and motion | Not stated | Yes: trim, join, reframe, silence and filler removal, take ranking | Keeps clip sound, or TTS via API providers | "Captions from the narration text or from measured word timing" | Via HyperFrames 0.7.60 check (inferred) | None found | Both (skills + MCP) |
| MoneyPrinterTurbo | Yes (desktop ZIP; no spaces in path) | Not required | 4 GB min, 8 GB rec | Yes (local materials; project mode replaces clip audio) | Via audio files in project mode; voice cloning via VoxCPM | Yes in main pipeline (TTS timestamps or Whisper); **not** in local-project mode | Caption position settings only | Upload-Post aggregator | CLI, REST, SKILL.md ("Do not ask for confirmation", 8 Dec notes) |
| agent-video-toolkit | uv/Node on Windows; AI tools in cloud | Cloud GPU (Modal/RunPod); local NVIDIA 8 GB+ | — | Yes (`/record-demo`, external videos) | Voice clone (ElevenLabs / Qwen3 on cloud GPU) | Burned word captions, SRT/VTT | "picture checks" | YouTube Data API (OAuth, official) | Claude Code native; Codex via migration script |
| AutoClip | Yes (Windows installer) | None (CPU, offline) | — | Long recordings → clips | Keeps speaker audio | Yes | Templates | "one-click publish" (mechanism not verified) | MCP + skill |
| OpenShorts | Docker (WSL2) | None; CPU "5 to 8 min per 8-min video" | 8 GB+ | Long video → clips | Keeps speaker audio | faster-whisper / Parakeet | — | Upload-Post (own account) | `/mcp` + API |
| claude-faceless-shorts-creator | Node 18 / Python 3.10 | None | — | No (pure TSX, or AI clips) | ElevenLabs only | ElevenLabs per-word | "caption safe areas" in skill | None found | Claude Code only |
| Pixelle-Video | Windows package | ComfyUI GPU or RunningHub cloud | — | Limited | Edge / Index-TTS | — | — | Not verified | API (8 Dec notes) |
| NarratoAI | Windows package | Optional | 8 GB min | Re-narrates existing video | Voice clone (OmniVoice Windows pack) | — | — | Not found | WebUI only (no CLI found) |
| short-video-maker | Docker | None | ≥3 GB | No (Pexels) | Kokoro | whisper.cpp | — | None | MCP + REST (**archived**) |

- His measured HyperFrames baseline on this laptop: render 98.9 s for 1,470 frames with 4 workers. Kokoro voice 29.7 s, Parakeet 12.6 s, check 33–36 s per platform, peak extra RAM about 1.6 GB, lowest free RAM 1.6 GB. — `work/_pipeline/TEST-RESULTS.md` (local file)
- HyperFrames Windows status (open items):
  - #9033 "render aborts with render_cancelled_parent_exited when an unrelated process holds a reused parent PID"
  - #9143 "worker processes repeatedly open and close Windows console/Terminal windows"
  - PR #9820 "use the high-performance GPU for capture on Windows"
  - PR #9751 "stop taking Windows scripts as ffprobe/ffmpeg from PATH"
  - Releases v0.10.35–v0.10.40 shipped on 11–12 Dec.
  — [HyperFrames issues](https://github.com/heygen-com/hyperframes/issues); [releases](https://github.com/heygen-com/hyperframes/releases)
- HyperFrames skills:
  - "Reverse is a HyperFrames Pro feature" (`reverse-any-video`), and "Style templates are a HyperFrames Pro feature" (`style-sampling`). Every skill asks to send a usage beacon "(linked to your account if signed in)".
  - The free voice is `npx hyperframes tts` (Kokoro on device). HeyGen "Voice Turbo, Free plan: 3 min a month".
  — [reverse-any-video SKILL.md](https://github.com/heygen-com/hyperframes/blob/main/skills/reverse-any-video/SKILL.md); [style-sampling SKILL.md](https://github.com/heygen-com/hyperframes/blob/main/skills/style-sampling/SKILL.md); [media-use SKILL.md](https://github.com/heygen-com/hyperframes/blob/main/skills/media-use/SKILL.md)
- MoneyPrinterTurbo CPU timing exists only in SEO-style blogs. Per a search summary, one 2026 review claims a 60 s video takes "2-3 minutes on an RTX 3060" and that CPU is "3-5x slower", and another guide gives "1-minute video: ~3-5 minutes" with unstated hardware. The source fetch failed with ECONNRESET, so these are unverified. — [toolbrain review (SEO)](https://toolbrain-astro.pages.dev/blog/2026-05-30-money-printer-turbo-review-2026/); [agentpedia guide (SEO)](https://agentpedia.codes/blog/moneyprinterturbo-ai-short-video-generator-guide)

### Inferences
- **Expected 45–60 s render time on this CPU:**
  - OpenMontage or Orkas with the HyperFrames runtime: about the same as his baseline, roughly 1.5–2 min of render and 3.5–5 min of total compute. The agent's planning and research stages add wall-clock time.
  - OpenMontage with the Remotion runtime on Windows: likely similar or slower, because Windows lacks Remotion's shared-memory capture (8 Dec notes). Unmeasured.
  - MoneyPrinterTurbo (MoviePy/FFmpeg concatenation): plausibly a few minutes, unmeasured.
- **RAM.** 15 GB is enough for any single CPU pipeline here. Avoid running OpenShorts' Docker stack (8 GB+), Chrome workers and an LLM such as Ollama at the same time.
- **AMD iGPU.** It gives no help for AI model inference in any of these tools (all CUDA or Apple-MPS oriented). It can help encoding: HyperFrames `--gpu` lists AMF, and PR #9820 targets GPU capture on Windows.
- **Own voice is the cleanest originality signal.** HyperFrames and OpenMontage can both take a recorded WAV as the narration track. Parakeet timing plus his script-wins alignment then gives exact captions. This also sidesteps Piper's lower naturalness relative to Kokoro (a quality judgement, not sourced).

### Gaps
- None of the candidates has a reproducible CPU render benchmark for a 45–60 s 1080x1920 output, apart from his own HyperFrames run.
- AutoClip's "one-click publish" and Pixelle-Video's upload mechanisms (official API, aggregator or browser automation) were not verified.
- Whether NarratoAI has any CLI or API for agents was not found.
- Orkas-VideoStudio's Windows behaviour is unknown, as is whether its pinned HyperFrames 0.7.60 can be bumped to 0.10.x without breakage.

---

## Q5. Which outputs risk YouTube's "inauthentic content" policy, and which suit original educational content?

### Takeaway
The live YouTube YPP page has three monetisation sections that bear on these tools, plus a separate "Reused content" section:
1. **Generic or Repetitive Content**: "Image slideshows, templated storylines, or scrolling text with minimal or no narrative, commentary, or educational value"; "AI-generated content made with generic or unoriginal templates giving the impression of mass production".
2. **Unsatisfying or Off-putting Content**: "Channels that heavily rely on generic templates", and stitched unrelated AI clips.
3. **AI Personas Related to Sensitive Topics**.

The risky outputs are stock-B-roll-plus-TTS generators run in batch (MoneyPrinterTurbo default, PurffleShorts, darkzOGx's "runs a YouTube channel end to end"), AI-actor UGC (OpenShorts AI Shorts), and recreating other creators' videos (OpenMotion, HyperFrames Reverse, reelmimic). The suitable outputs are his own footage and voice with code-drawn diagrams from his notes: OpenMontage hybrid, screen-demo and animated-explainer with distinct per-video concepts, or the same via Orkas or plain HyperFrames.

### Cited Findings
- On YouTube's YPP policy page, the sections are "Generic or Repetitive Content", "Unsatisfying or Off-putting Content", "AI Personas Related to Sensitive Topics" and "Reused content".
  - Allowed: "Same intro and outro for your videos, but the bulk of your content is different"; "each video has a distinct storyline, focus, or concept"; "the final product must still demonstrate your creative vision"; and content "made for the enjoyment or education of viewers, rather than for the sole purpose of getting views".
  - The page's latest dated notice is the July 15, 2025 rename to "inauthentic content".
  - "Text-to-speech" and "stock footage" are not mentioned on the page itself.
  — [YouTube Help: YPP policies](https://support.google.com/youtube/answer/1311392?hl=en)
- Secondary coverage dates a "clarification" to July 2026, splitting inauthentic content into these categories (TechCrunch 2026-07-20; Tubefilter 2026-07-13) (search summary). The official page shows only the 2025 notice, so the sources conflict on dating. — [TechCrunch](https://techcrunch.com/2026/07/20/youtube-clarifies-policies-around-ai-slop-and-upsetting-videos/); [Tubefilter](https://www.tubefilter.com/2026-07-13/youtube-inauthentic-content-monetization-policy-update/); contradicted on dating by [YouTube Help](https://support.google.com/youtube/answer/1311392?hl=en)
- Tool-level evidence of risky patterns:
  - darkzOGx/youtube-automation-agent: "runs a YouTube channel end to end". — [GitHub](https://github.com/darkzOGx/youtube-automation-agent)
  - OpenShorts: "AI Shorts (UGC videos with AI actors)". — [README](https://github.com/mutonby/openshorts)
  - OpenMotion: recreates reference Reels from named creators. — [README](https://github.com/nexu-io/openmotion)
  - HyperFrames' reverse skill: "Reverse videos the person has the right to use". Its style-sampling skill: "Never use a creator's face, voice, footage, logo or show name". — [reverse-any-video](https://github.com/heygen-com/hyperframes/blob/main/skills/reverse-any-video/SKILL.md); [style-sampling](https://github.com/heygen-com/hyperframes/blob/main/skills/style-sampling/SKILL.md)
  - MoneyPrinterTurbo: default stock footage plus TTS, and batch mode (8 Dec notes). — [README](https://github.com/harry0703/MoneyPrinterTurbo)
  - AutoClip's showcase: clips cut from other people's podcasts. — [README](https://github.com/zhouxiaoka/autoclip)
- OpenMontage's reference workflow is designed to produce "2-3 differentiated concepts ... not a carbon copy". — [AGENT_GUIDE.md](https://github.com/OpenMontageInc/OpenMontage/blob/main/AGENT_GUIDE.md)

### Inferences
- **Using his "references" folder safely:** treat references as *structure and pacing inspiration*. OpenMontage's reference analyst (keep "pacing, hook style, structure, tone"; change topic, visuals and narration) fits this. Do not use frame-accurate recreation tools on other creators' videos; that drifts toward "Reused content".
- **Risk by template.** One rigid HyperFrames or Remotion template rendered daily with only text swapped is the "templated storylines ... mass production" risk, even when it is educational. Vary the scene types per topic (Manim diagram, code walkthrough, his own screen or camera footage), keep his own voice, and make each video a distinct concept. These are the documented "allowed" signals.
- **Risk by tool default:**
  - Lower: OpenMontage hybrid, screen-demo and talking-head, and Orkas footage editing, because they are built around his footage.
  - Higher: OpenMontage documentary-montage and the image-based zero-key path (stock or archive clips with Piper), and MoneyPrinterTurbo defaults, because they are built around generic visuals.

### Gaps
- No primary YouTube source states how TTS narration on its own is weighed; the page does not mention TTS.
- No Instagram-specific originality rule for Reels was re-checked this session (see the 8 Dec notes for Meta's July 2025 stance).

---

## Q6. What he would need to customise (templates, branding, voice, folder layout, output naming, job folder with script.json)

### Takeaway
For OpenMontage, the customisation is mostly an **adapter layer** plus a few tool additions, not deep code changes:
1. A job-folder bridge that maps his per-video folders into an OpenMontage project.
2. Vertical defaults.
3. Kokoro (or his recorded voice) and Parakeet as tools, or done inside the HyperFrames runtime.
4. His script-wins caption alignment and loudnorm as post-steps.
5. HyperFrames safe-zone checks as a hard gate.
6. An export step that writes `<tagline>_YouTube_<date>.mp4` and `<tagline>_Instagram_<date>.mp4` from one render.
7. A brand playbook.

Estimated effort (inference): about 2–4 focused days, versus about 1–2 days for Orkas, which has a simpler model but fewer features.

### Cited Findings
- OpenMontage extension points:
  - animated-explainer `extensions`: `custom_scripts: true`, `custom_playbooks: true`, `custom_skills: true`, `custom_tools: false`. Also `compatible_playbooks` with `custom_allowed: true`. — [animated-explainer.yaml](https://github.com/OpenMontageInc/OpenMontage/blob/main/pipeline_defs/animated-explainer.yaml)
  - Tools subclass `BaseTool`, declaring `capability`, `provider`, `dependencies`, `install_instructions` and `resource_profile`. `tts_selector` picks from all tools with `capability="tts"` via `registry.get_by_capability("tts")`. — [export_bundle.py](https://github.com/OpenMontageInc/OpenMontage/blob/main/tools/publishers/export_bundle.py); [AGENT_GUIDE.md](https://github.com/OpenMontageInc/OpenMontage/blob/main/AGENT_GUIDE.md)
  - PR #823 lets "config, env file, styles, pipelines and runtime roots" be set by environment variables. — [#823](https://github.com/OpenMontageInc/OpenMontage/pull/823)
  - Workspace contract: `projects/<kebab-case>/...`, with an explicit `output_path` under `projects/<project-id>/`. — [AGENT_GUIDE.md](https://github.com/OpenMontageInc/OpenMontage/blob/main/AGENT_GUIDE.md)
  - `export_bundle` takes `video_path`, `title`, `project_name`, `export_dir`, `description`, `tags`, `hashtags`, `subtitles_path`, `thumbnail_path`, `platform` and `visibility`, and writes to `exports/<project_name>` by default. — [export_bundle.py](https://github.com/OpenMontageInc/OpenMontage/blob/main/tools/publishers/export_bundle.py)
  - `config.yaml`: `output.default_resolution: "1920x1080"`, `budget.mode`, `checkpoint.policy`, `paths.*`. — [config.yaml](https://github.com/OpenMontageInc/OpenMontage/blob/main/config.yaml)
- Orkas-VideoStudio's model:
  - The production folder holds `assets.json`, `product.json` and `videos/main/manifest.json` (the scene timeline, including narration and captions). It can import inputs via `ovs timeline import --inputs '[...]'`.
  - "For parallel variants, such as other aspect ratios, languages or A/B cuts, the agent adds more video ids that share the same assets."
  — [README](https://github.com/Orkas-AI/Orkas-VideoStudio)
- MoneyPrinterTurbo's `episode.json` (scenes with footage and audio) is the simplest manifest, but it has no captions or overlays. — [docs/video-projects.md](https://github.com/harry0703/MoneyPrinterTurbo/blob/main/docs/video-projects.md)
- His existing assets that should carry over: `align-captions.mjs` (the script's words with ASR timings, 137 of 137 words timed), two-pass loudnorm (I=−14, TP=−1.5), `hf.mjs` environment handling, Inter or JetBrains Mono fonts, ffmpeg-generated SFX, and the measured Shorts clear band y 288–1248, x 48–888. — `work/_pipeline/TEST-RESULTS.md` (local file)

### Inferences (customisation checklist for the OpenMontage base)
1. **Job-folder bridge** (a small script the hub calls):
   - Read `<video>/script.json` (from ChatGPT).
   - Create an OpenMontage project, either `projects/<tagline-kebab>/` or relocated via the #823 env roots, so projects live next to his per-video folders.
   - Write the script as the approved `script` artifact, so the script gate is pre-satisfied by his hub approval and recorded as a `decision_log` `approval_policy` entry.
   - Register every file in `raw footage/` as source media, so source-media inspection runs.
   - Pass `references/` files to the Reference Video Entry Point as local clips.
2. **Vertical by default.** Set `output.default_resolution` to `"1080x1920"`, prefer the HyperFrames runtime, and pick pipelines by job type:
   - screen-demo for screen recordings;
   - hybrid for camera or screen footage plus diagrams;
   - animated-explainer for script-only videos.
   Follow #945's lesson: author portrait layouts and do not letterbox 16:9 diagrams.
3. **Voice.**
   - Preferred: his own recorded narration WAV.
   - Otherwise add a `kokoro_tts.py` BaseTool, wrapping `hyperframes tts` or kokoro-onnx, which he already has in `.venv`, and rank it above Piper in `tts_selector`.
   - Captions: add a Parakeet transcriber (wrap `hyperframes transcribe --engine parakeet`), then his `align-captions.mjs`. Since `custom_tools: false` is set in the manifests, this is a repo modification, which is fine under AGPL for private use.
4. **QA gates.** After compose, run `hyperframes check --safe-zone=shorts` and `--safe-zone=reels`, and his loudnorm master. OpenMontage's own post-render self-review (ffprobe, frames, audio levels, subtitles) stays on.
5. **Output naming.** Extend `export_bundle` or add a post-step that copies `renders/final.mp4` to `<video>/output/<tagline>_YouTube_<YYYY-MM-DD>.mp4` and `<tagline>_Instagram_<YYYY-MM-DD>.mp4` (one render, two names), plus metadata files. Keep `uploads: False`. Publishing stays in his hub's approved official-API uploader.
6. **Branding.** Write a custom playbook in `styles/` with his colours, fonts (Inter / JetBrains Mono), intro and outro, and lower-third. Add `custom_skills` for his hook rules (#947: early worked example and payoff).
7. **Zero-cost guard.** Leave paid keys out of `.env`, set `budget.mode: cap`, and keep `require_approval_for_new_paid_tool: true`.
8. **Windows and Codex hygiene:**
   - Use the PowerShell setup and always the venv Python (#888).
   - Apply the pending UTF-8 fixes manually if they have not merged.
   - Set `HYPERFRAMES_NO_TELEMETRY=1` / `DO_NOT_TRACK=1` and decline the HyperFrames skill usage beacons.
   - Run renders outside Codex's sandbox.
   - Keep Backlot bound to localhost.

For the Orkas fallback the same bridge is simpler:
- `script.json` becomes the scene list in `manifest.json`.
- Raw footage goes in via `ovs timeline import`.
- Narration comes from his WAV, or from `OVS_TTS_PROVIDER=openai-compatible` pointed at a local Kokoro server.
- Run `ovs timeline check`, then `render`, then the same renaming step.
- Bump or verify its pinned HyperFrames version.

### Gaps
- OpenMontage's `schemas/` (the exact `script` artifact JSON schema) was not read, so the field-level mapping from his `script.json` is unspecified.
- Whether a pre-approved script can legally skip OpenMontage's `proposal` gate (which also needs `proposal_packet.approval.status`) without code changes is unconfirmed.
- The effort estimates are judgement, not measured.
