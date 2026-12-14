# Build the daily Shorts pipeline around HyperFrames

Deepak's best stack is a CPU-only core that costs nothing a month. It is built around **HyperFrames**: one Apache-2.0 renderer that turns HTML into MP4 and already includes Kokoro voiceover, word-level transcription, beat detection, loudness matching and a Shorts/Reels safe-zone check. Its agent skills work in both Claude Code and Codex, and FFmpeg handles the final mix. Around it sit five quiet picks:

- **stable-ts** to line captions up with the script he already has
- **Pexels** for occasional b-roll
- a **one-time ACE-Step music library**, ranked by CLAP, plus a **Kenney CC0 sound-effects kit**
- **three small scripts on the official YouTube, Instagram and LinkedIn APIs**, which run only after his approval
- a **SQLite** store fed by the YouTube Analytics API, Instagram insights and a weekly LinkedIn export

Two late-2026 changes make this workable for a student. YouTube stopped forcing uploads from unverified API projects to private on **2 November 2026**, and posting to his own Instagram account needs **no App Review**. Two limits shape the design. LinkedIn's post-analytics API is closed to individuals. A laptop with no discrete GPU also rules out generating images, video or large models locally, so paid AI extras stay optional and need his approval.

Most MCP servers add risk here rather than capability, so the hub's six tools plus command-line programs are enough. The all-in-one "money printer" generators also fail the brief. Each either posts through a third party, drives a logged-in browser, or produces the templated stock-footage format YouTube now demonetises.

Each day, Claude writes the script, builds the composition and does the network jobs, including publishing. Codex fact-checks, builds the audio and renders. Deepak watches the final cut and clicks **Approve all** once for three posts. The first blockers are setup, not tools: Claude's CLI must be signed in, and the toolchain must be installed somewhere other than `%LOCALAPPDATA%` so Codex's sandbox can run it.

## Three hard limits pick most tools before quality does

**The laptop rules out local generation, not local rendering.** It has a Ryzen 5 8640HS with integrated Radeon 760M graphics and 15 GB of RAM. Local AI video is far beyond it: NVIDIA's own LTX-2.3 guide asks for a **16 GB VRAM GPU and 64 GB of system RAM** ([NVIDIA](https://www.nvidia.com/en-gb/geforce/news/rtx-ai-video-generation-guide)). Even a 12 GB laptop GPU takes **18–22 minutes per 5-second clip** with Wan 14B ([DEV](https://dev.to/jovan_chan_9500711396d4e6/wan-21-22-and-27-for-local-ai-video-generation-which-gpu-can-actually-run-it-2026-guide-12ka)). The most promising permissively licensed image model, FLUX.2 klein 4B, targets RTX 3090/4070-class cards ([BFL](https://bfl.ai/blog/flux2-klein-towards-interactive-visual-intelligence)).

CPU work is a different story. Kokoro-82M produced speech about **1.6x faster than real time** on CPU in one benchmark ([benchmark](https://raw.githubusercontent.com/gauravvij/kokoro-tts-vs-supertonic-3-tts/main/results/benchmark_report.md)). HyperFrames runs each render worker as a headless Chrome of about 256 MB, and its docs call **4 workers** the usual sweet spot, which fits comfortably in 15 GB ([HyperFrames CLI](https://hyperframes.heygen.com/packages/cli); [rendering guide](https://hyperframes.heygen.com/guides/rendering)).

**The hub decides which agent can run which tool.** Each agent has different limits:

- **Codex** runs in a `workspace-write` sandbox. It can write only to its own task folder, may have no network, and pre-approves only the hub's six MCP tools ([Agent Hub README](file:///C:/Users/csdee/PESU/agent-hub/README.md)). On this laptop it also cannot run programs installed under `%LOCALAPPDATA%`: a WinGet ffmpeg failed, but a copy inside the task folder worked.
- **Claude** runs with `dontAsk` and a deliberately narrow Bash allow-list (`ffmpeg`, `ffprobe`, `mkdir`, `ls`). Its background runs fail until the CLI is signed in with his subscription.
- **Every run** has limits: a **20-minute timeout**, **8 subtasks per task** nested at most **3 levels**, **6 KB prompts** and **10 runs per agent per hour**.

So offline computing goes to Codex and anything that needs the network goes to Claude. Data moves between tasks as files, not as prompt text. Python, FFmpeg, the HyperFrames package and its browser, and all model weights must sit outside `%LOCALAPPDATA%` (machine-wide or under `work\_pipeline`), and Codex has to prove it can run them before the first daily job.

**Platform rules remove the rest.** YouTube's "inauthentic content" policy names "AI-generated content made with generic or unoriginal templates giving the impression of mass production" as unmonetisable ([YouTube Help](https://support.google.com/youtube/answer/1311392)). In January 2026 YouTube reportedly terminated **16 channels with 35M combined subscribers** under it ([The Next Web](https://thenextweb.com/news/youtube-ai-slop-crackdown-faceless-creators-collateral-damage)). Since **2 December 2026**, Instagram no longer recommends unlabelled realistic AI content to new audiences ([TechCrunch](https://techcrunch.com/2026/12/02/instagram-cracks-down-on-undisclosed-realistic-ai-generated-content/)). Unofficial posting tools carry ban risk on all three platforms ([LinkedIn Help](https://www.linkedin.com/help/linkedin/answer/a1341387); [instagrapi](https://pypi.org/project/instagrapi)). Several popular models also have non-commercial licences on their weights or outputs, which disqualifies them for a channel he may monetise: XTTS-v2, F5-TTS, MusicGen and Essentia's mood models. Every pick below passed this filter:

```mermaid
flowchart TD
    S(["Candidate tool for a pipeline job"]) --> Q1{"Licence allows monetised use<br/>of the outputs?"}
    Q1 -- "No: NC, research-only or unclear" --> R1["Reject"]
    Q1 -- "Yes" --> Q2{"Touches his social accounts?"}
    Q2 -- "Yes" --> Q3{"Official platform API?"}
    Q3 -- "No: scraper, browser session, private API" --> R2["Reject: terms and ban risk"]
    Q3 -- "Yes" --> Q4{"Writes anything public?"}
    Q4 -- "Yes" --> A1["Claude task behind a hub approval"]
    Q4 -- "No: read-only metrics" --> A2["Claude task, no approval"]
    Q2 -- "No" --> Q5{"Needs a discrete GPU or a large model<br/>every day?"}
    Q5 -- "Yes" --> Q6{"Can it run once as a batch,<br/>for example a music library?"}
    Q6 -- "Yes" --> A3["One-off batch: overnight on CPU<br/>or one cloud-GPU session"]
    Q6 -- "No" --> Q7{"Hosted API under about<br/>US$5 a month?"}
    Q7 -- "No" --> R3["Reject"]
    Q7 -- "Yes" --> A4["Optional extra: each paid call<br/>needs approval"]
    Q5 -- "No: CPU is enough" --> Q8{"Maintained? Pushed within<br/>12 months and not archived"}
    Q8 -- "No" --> R4["Borrow ideas only"]
    Q8 -- "Yes" --> Q9{"Driveable headless from a CLI<br/>or a script?"}
    Q9 -- "No: GUI only" --> R5["Reject"]
    Q9 -- "Only through an MCP server" --> A5["Interactive sessions only, pinned version,<br/>write tools never auto-approved"]
    Q9 -- "Yes" --> Q10{"Needs network at run time?"}
    Q10 -- "Yes" --> A2
    Q10 -- "No" --> Q11{"Its binaries run from outside<br/>LOCALAPPDATA?"}
    Q11 -- "Yes" --> A6["Codex task"]
    Q11 -- "No" --> A7["Reinstall machine-wide or copy into<br/>the task folder, then Codex"]
```

## One day runs from notes to three posts with one approval click

The daily loop is a single hub job. Windows Task Scheduler adds it at a fixed morning time, and the root task reads a "recipe" file to create its subtasks. Claude handles creative direction and anything needing the network. Codex handles checking, audio and rendering. The feedback loop is a separate evening job that scores yesterday's results into a brief the next morning's job reads first.

```mermaid
flowchart TD
    T0(["Morning: Task Scheduler runs hub add for the Daily short job"]) --> A1
    BR[("daily_brief.md from the last scoring run")] --> A1
    A1["Claude: choose topic from syllabus backlog and brief"] --> A2["Claude: script.json and storyboard"]
    A2 --> A3["Codex: fact-check against notes, fix, draft LinkedIn post"]
    A3 --> G1{"Deepak: approve script?<br/>optional, recommended in month one"}
    G1 -- "revise" --> A2
    G1 -- "approve" --> V["Codex: Kokoro voice, stable-ts word timings,<br/>CLAP music pick, beat grid, SFX cue plan"]
    G1 -- "approve" --> B["Claude: Pexels b-roll, Mermaid diagram SVGs"]
    B --> G2{"Paid AI image or clip needed?"}
    G2 -- "no" --> C
    G2 -- "yes" --> G3{"Deepak: approve the cost"}
    G3 -- "approve or skip" --> C
    V --> C["Claude: HyperFrames composition<br/>from a study-brag template"]
    C --> R["Codex: render, FFmpeg mix and loudnorm,<br/>poster as frame 0"]
    R --> Q["Claude: QA: safe zones, ffprobe spec, loudness,<br/>facts, licences, AI-disclosure flags"]
    Q -- "fail" --> C
    Q -- "pass" --> G4{"Deepak: Approve all<br/>YouTube, Instagram, LinkedIn"}
    G4 -- "reject with a note" --> C
    G4 -- "approve" --> P1["Claude: YouTube upload goes public"]
    G4 -- "approve" --> P2["Claude: Instagram Reel published"]
    G4 -- "approve" --> P3["Claude: LinkedIn video post"]
    P1 & P2 & P3 --> DB[("SQLite: posts")]
    DB --> M1["Claude, nightly: pull YouTube and Instagram metrics<br/>at 24 h, 72 h and 7 days"]
    LI["Deepak, weekly: export LinkedIn analytics XLSX"] --> M2
    M1 --> M2["Codex: score topics, write daily_brief.md"]
    M2 --> BR
    classDef claude fill:#f3e8ff,stroke:#7c3aed,color:#1f1147
    classDef codex fill:#e0f2fe,stroke:#0369a1,color:#0c2a3e
    classDef deepak fill:#fef3c7,stroke:#b45309,color:#3b2105
    class A1,A2,B,C,Q,P1,P2,P3,M1 claude
    class A3,V,R,M2 codex
    class G1,G3,G4,LI deepak
```

Only three approvals are mandatory: the three publish tasks. They wait together, so one **Approve all** click clears them once he has watched `final.mp4` ([Agent Hub README](file:///C:/Users/csdee/PESU/agent-hub/README.md)). A fourth gate appears only when a paid generation is proposed. A fifth, approving the script, is optional but worth keeping for the first month. It catches factual errors before rendering time is spent on them. It also documents the "creative vision" that YouTube's monetisation policy asks for ([YouTube Help](https://support.google.com/youtube/answer/1311392)). His two manual chores are a weekly LinkedIn export and re-authorising LinkedIn about every 55 days.

## Writing and voice: Claude drafts, Codex checks, Kokoro speaks

### Topic choice: his syllabus, ranked by his own numbers

| Choice | Tool | Reason |
|---|---|---|
| **Pick** | A `syllabus.md` backlog ranked by `daily_brief.md` from the SQLite scoring job, plus the Reddit Data API for the "explore" share | Topics stay inside what he studies. Reddit's free tier covers personal scripts at **100 queries a minute** per OAuth client ([Zuplo](https://zuplo.com/blog/2024/10/01/reddit-api-guide)) |
| **Fallback** | YouTube Data API `search.list` on syllabus keywords | Official, with its own bucket of 100 calls a day ([quota and audits](https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits)) |
| Passed over | Google Trends API (still alpha and application-gated) ([Google](https://developers.google.com/search/blog/2025/07/trends-api)); Exploding Topics API (add-on to a plan of about US$249 a month) ([Exploding Topics](https://explodingtopics.com/feature/et-api)); pytrends and YouTube autocomplete (undocumented endpoints, terms risk); Instagram Business Discovery `view_count` (useful later for benchmarking peer study creators, not for choosing his topic) | |

The topic decision should be dull and repeatable. Usually Claude takes the best-scoring topic next to recent winners. About a third of the time it picks a fresh syllabus topic that is also rising on Reddit. That keeps the channel tied to his coursework, which is the strongest protection against the "mass-produced" label.

### Script and fact-check: two models, one structured file

| Choice | Tool | Reason |
|---|---|---|
| **Pick** | Claude writes `script.json`: hook, 4–6 beats, on-screen text, emphasis words, template, music mood, SFX cues and source pages. Codex then fact-checks it against his notes and drafts the LinkedIn post | Two different models catch different errors, and a structured file lets every later step run without re-reading prose |
| **Fallback** | Swap the roles: Codex writes, Claude reviews | Codex has already written a script and a LinkedIn draft through the hub |
| Passed over | MoneyPrinterTurbo's script stage (generic topic-to-stock flow; its agent skill says "Do not ask for confirmation") ([SKILL.md](https://github.com/harry0703/MoneyPrinterTurbo/blob/main/docs/skill/SKILL.md)); LangGraph's social-media-agent (needs a LangGraph server, a LangSmith key and Arcade) ([GitHub](https://github.com/langchain-ai/social-media-agent)); PurffleShorts' second review pass (see the generators section for its warning signs) | |

Three writing rules carry over from brag's launch-video laws ([brag](https://github.com/latent-spaces/brag)):

- The hook lands in the **first 2 seconds**.
- On-screen text holds about **0.3 seconds per word** once it settles.
- "Show the thing": for study content, that means real code, a real diagram or a worked example, not stock imagery.

### Voiceover: Kokoro on the CPU, his own voice when he can

| Choice | Tool | Reason |
|---|---|---|
| **Pick** | Kokoro-82M through `npx hyperframes tts` | Apache-2.0 weights "can be deployed anywhere", 8 languages including Hindi ([model card](https://huggingface.co/hexgrad/Kokoro-82M)), about 1.6x real time on CPU, no API key, and already bundled in the renderer ([HyperFrames CLI](https://hyperframes.heygen.com/packages/cli)) |
| **Fallback** | Google Cloud Text-to-Speech: **4M WaveNet or 1M Chirp 3 HD characters a month free** | About 30k characters a month fits easily. Needs billing enabled and network, so it runs in a Claude task ([Google pricing](https://cloud.google.com/text-to-speech/pricing)) |
| Passed over | edge-tts (unofficial use of Microsoft's online service, terms grey area, can be blocked) ([PyPI](https://pypi.org/project/edge-tts/); [Microsoft Q&A](https://learn.microsoft.com/en-us/answers/questions/2088770/are-opensource-edge-tts-free-for-commercial-use)); ElevenLabs (Free tier has no commercial licence, Starter about US$6 a month) ([pricing](https://www.elevenlabs.io/pricing)); XTTS-v2 and F5-TTS (non-commercial terms that cover outputs) ([XTTS licence](https://huggingface.co/coqui/XTTS-v2/commits/v2.0.3/LICENSE.txt); [Cartesia](https://www.cartesia.ai/learn/open-source-tts)); Chatterbox (retired in August 2026, watermarked output); Qwen3-TTS (no Indian languages) ([Cekura](https://www.cekura.ai/blogs/open-source-tts)); Piper (GPLv3 engine, and its Kannada voice is non-commercial) ([piper-kn](https://huggingface.co/micaha/piper-kn)); Azure's free tier (Microsoft answers conflict on commercial use); OpenAI `tts-1` (about US$0.45 a month, but paid for no gain) | |

His own recorded voice is the one upgrade worth more than any engine. It is the strongest originality signal, and YouTube does not require disclosure even when someone clones their own voice for voiceovers ([YouTube Help](https://support.google.com/youtube/answer/14328491)). On days he records, DeepFilterNet cleans the take (see the mixing section) and Kokoro stays as the backup.

Kokoro has no Kannada voice. AI4Bharat's Indic Parler-TTS covers Kannada and Hindi, but its licence listings conflict (Apache-2.0 on Hugging Face, MIT on the government AIKosh listing) ([Hugging Face](https://huggingface.co/ai4bharat/indic-parler-tts)). Kannada videos therefore wait until he confirms that licence, or he tests a cloud Kannada voice (not verified here).

### Captions: align the known script instead of guessing it

| Choice | Tool | Reason |
|---|---|---|
| **Pick** | stable-ts (MIT) aligning the approved script to `voice.wav`, with captions drawn in the HyperFrames composition | Word timings with the script's own spelling of technical terms, on CPU ([PyPI](https://pypi.org/project/stable-ts/2.15.2/)). Whisper's raw timestamps "can be inaccurate by several seconds" ([WhisperX](https://github.com/m-bain/whisperx)) |
| **Fallback** | `npx hyperframes transcribe` (whisper.cpp or Parakeet, word-level, exports SRT/VTT) plus a pass that restores the script's spelling. If the browser render fails, burn ASS subtitles with FFmpeg | Already installed with the renderer ([HyperFrames CLI](https://hyperframes.heygen.com/packages/cli)) |
| Passed over | WhisperX (93.2% vs 85.4% word-timestamp precision over plain Whisper ([paper](https://arxiv.org/html/2303.00747v2)), but a heavier alignment stack that adds nothing when the text is already known); captacity and captametropolis (MoviePy plus ImageMagick, fiddly on Windows); Remotion's `@remotion/captions` (excellent, but a second renderer); hosted transcription at US$0.003–0.006 a minute (unneeded) | |

Study content is full of jargon that free speech recognition misspells. Aligning the known text fixes that, and it costs one CPU pass on a 60-second clip. Alignment quality for Hindi has not been measured. Expect to check the first few Hindi videos by eye.

## Visuals: HyperFrames renders everything, stock only fills gaps

### Animation and motion graphics, including the brag launch style

| Choice | Tool | Reason |
|---|---|---|
| **Pick** | **HyperFrames** (Apache-2.0, 97,100 GitHub stars, v0.10.21 on 7 Dec 2026) with a small set of "study-brag" templates | Plain HTML, CSS and GSAP, which both agents write fluently. Portrait 1080×1920 preset, nine agent skills for Claude Code and Codex, catalogue blocks and shader transitions. One CLI also covers TTS, transcription, beats, loudness and safe-zone checks ([GitHub](https://github.com/heygen-com/hyperframes); [CLI](https://hyperframes.heygen.com/packages/cli)) |
| **Fallback** | **Remotion 4** | Free for individuals and companies of up to 3 people, with unlimited commercial use ([licence](https://www.remotion.dev/docs/license/pricing.md)). The most mature option, with official agent skills for Claude Code and Codex ([Remotion AI docs](https://www.remotion.dev/docs/ai/)) |
| Passed over | Motion Canvas (rendering needs a UI button press) ([Revideo README](https://raw.githubusercontent.com/midrender/revideo/main/README.md)); Revideo (maintenance has shifted to a commercial editor); editly and Diffusion Studio (stale since 2025); Shotstack and Creatomate (about US$0.20–0.30 per rendered minute for nothing local rendering lacks); Blender `bpy` (GPU-hungry); Rive, Natron, Friction and Glaxnimate (GUI-first); brag-slim (no HyperFrames, and the model rebuilds its toolchain each run, so results vary from day to day) | |

The "brag" look is a pipeline, not a style. brag runs plan, storyboard, HTML composition, `npx hyperframes check`, render, poster frame, then share copy. Its shape is a 2–3 s hook, a 2–4 s reveal, 2–3 highlights and a 2–4 s punchline. Major reveals snap to strong beats within ±0.15 s ([brag](https://github.com/latent-spaces/brag)).

For daily study videos, keep that pipeline and change three settings:

- Use `--format vertical`.
- Stretch the 15–25 s ceiling to 30–60 s.
- Use the polished or deadpan tones rather than launch hype.

Build four templates and rotate them so no two consecutive days look alike: kinetic "3 facts", concept cards, code walkthrough and quiz. brag itself stays useful for occasional channel trailers or a semester recap. On Opus 5.5, `/brag` quietly switches to brag-slim unless it is given `--full` ([brag](https://github.com/latent-spaces/brag)).

Four Windows details matter:

- Screenshot capture is the default on Windows; `PRODUCER_WINDOWS_BEGINFRAME=true` opts into the faster path.
- Smart App Control can block the native `sharp` library.
- Telemetry is on by default; set `HYPERFRAMES_NO_TELEMETRY=1` in both agents' environment.
- `doctor` fails when the frames cache has less than 2 GB free ([HyperFrames CLI](https://hyperframes.heygen.com/packages/cli)).

No benchmark exists for a 1,800-frame vertical render on this CPU. Measure it during setup. If it approaches the hub's 20-minute run limit, raise `runTimeoutMin` for the render task or cap videos at 45 seconds.

### Explainer visuals: code, diagrams and maths

| Choice | Tool | Reason |
|---|---|---|
| **Pick** | Code and diagrams as HTML/SVG inside the composition, with **Mermaid CLI** (`mmdc`) generating diagram SVGs | Crisp at 1080×1920, animatable line by line, re-renderable. `mmdc` can reuse the installed Edge or Chrome through `--puppeteerConfigFile`, which avoids the Puppeteer launch failures Windows users report ([mermaid-cli](https://cdn.jsdelivr.net/gh/mermaid-js/mermaid-cli@master/README.md); [Chromium doc](https://raw.githubusercontent.com/mermaid-js/mermaid-cli/HEAD/docs/already-installed-chromium.md)) |
| **Fallback** | **Manim Community** (MIT, v0.22.1, Oct 2026) for equations, graphs and algorithms | Renders vertical with `-r "1080,1920"` on CPU ([Manim config](https://docs.manim.community/en/stable/guides/configuration.html)). Use `Text` rather than LaTeX to avoid installing MiKTeX |
| Passed over | Freeze (good static code images, but static) ([Freeze](https://raw.githubusercontent.com/charmbracelet/freeze/main/README.md)); carbon-now-cli (needs internet and a possibly dormant hosted service) ([README](https://raw.githubusercontent.com/mixn/carbon-now-cli/master/readme.md)); ray.so (no CLI); Excalidraw command-line exporters (community-built, browser-driven, brittle); Canva's MCP (requires a paid Canva plan) ([Canva](https://www.canva.dev/docs/connect/canva-mcp-server-setup)) | |

His own diagrams and his own code are the originality moat. A Short built around a diagram he drew, or code he wrote, does not look like the "TTS over loosely related B-roll" format that enforcement targets.

### B-roll and stills: Pexels sparingly, AI images only on approval

| Choice | Tool | Reason |
|---|---|---|
| **Pick** | **Pexels API** (video and photos) | Commercial use allowed, **200 requests an hour and 20,000 a month** ([Pexels Help](https://help.pexels.com/hc/en-us/articles/900005852323)). API users should show a credit such as "Photos provided by Pexels" ([guidelines](https://python-pexels.readthedocs.io/en/latest/guidelines.html)) |
| **Fallback** | **Pixabay API** | 100 requests per 60 s. Results must be cached for 24 hours, and mass downloads are forbidden ([Pixabay API](https://pixabay.com/api/docs/)) |
| Optional, approval needed | OpenAI GPT Image 2 at low quality, about **US$0.006 an image** (aggregator figure) ([aitokenprice](https://aitokenprice.com/image-generation-pricing)) | About US$1 a month at 5 images a day, only for a custom illustration that stock cannot supply |
| Passed over | Unsplash API (requires hotlinking, a poor fit for a baked MP4) ([Unsplash docs](https://unsplash.com/documentation)); Mixkit and Coverr (no API; fine for a one-off manual pack) ([Mixkit terms](https://mixkit.co/terms/)); local SDXL or FLUX (no discrete GPU); AI video: the Sora 2 API shut down on 24 Sep 2026 ([OpenAI](https://developers.openai.com/api/docs/models/sora-2)), Gemini Omni Flash costs about US$0.07 a second, or US$2–4 a Short ([Google pricing](https://aistudio.google.com/docs/pricing)), and local Wan or LTX needs 12–16 GB of VRAM | |

Limit stock to one to three clips a video, and put the credit line in every description. Any photorealistic AI clip also triggers the disclosure flags covered under publishing.

### Footage he records himself: screen, browser and lectures

| Choice | Tool | Reason |
|---|---|---|
| **Pick** | Render code in HTML rather than recording it. When a real browser demo is needed, use Playwright `recordVideo` with a 1080×1920 viewport | Deterministic and re-runnable. Videos are saved when the browser context closes ([Playwright](https://playwright.dev/docs/videos)) |
| **Fallback** | FFmpeg `ddagrab` (Windows Desktop Duplication API, GPU frames) for real IDE or terminal sessions, then an auto-editor motion cut | Captures on the GPU ([ddagrab docs](https://ayosec.github.io/ffmpeg-filters-docs/7.1/Sources/Video/ddagrab.html)). The docs' example uses NVIDIA's encoder; on the Radeon 760M the AMF encoder is the likely equivalent (untested) |
| Passed over | `gdigrab` (CPU-heavy; silently stops at UAC prompts) ([FFmpeg trac](https://lists.ffmpeg.org/archives/list/ffmpeg-trac@ffmpeg.org/thread/GT3RIB2YWHQBGMSFHWAYMER4F74YPVRV/)); OBS through community MCP servers (OBS must be running) ([obs-mcp](https://pypi.org/project/obs-mcp/)); auto-reframing tools (unneeded when content is composed at 9:16); OpenShorts (Docker with 8 GB+ RAM; posts through Upload-Post) ([GitHub](https://github.com/mutonby/openshorts)); ViralCutter (GPL, NVIDIA GPU recommended) ([GitHub](https://github.com/RafaelGodoyEbert/ViralCutter)); ClipsAI (stale since January 2024) | |

If he later wants Shorts cut from his own lecture recordings, **AutoClip** is the tool to add. It is MIT-licensed, has a Windows 10/11 installer and offers an MCP server or agent skill ([AutoClip](https://github.com/zhouxiaoka/autoclip)). Only clip recordings he owns or has rights to.

## Sound: build the library once, mix fresh every day

### Background music: a self-generated library ranked by CLAP

| Choice | Tool | Reason |
|---|---|---|
| **Pick** | A library of 30–50 instrumental beds generated **once** with **ACE-Step 1.5**. Each day's track is chosen by **LAION CLAP** similarity to the script's music mood, filtered by a licence manifest and an anti-repetition rule, with the beat grid from `npx hyperframes beats` | MIT code. The model card says outputs can be used commercially ([ACE-Step](https://github.com/ace-step/ACE-Step-1.5); [model card](https://huggingface.co/ACE-Step/acestep-v15-base/blob/main/README.md)). It serves a local REST API on port 8001 and lists a CPU backend. The same file is safe on both YouTube and Instagram. CLAP is listed as Apache-2.0 ([larger_clap_music](https://huggingface.co/laion/larger_clap_music/tree/main)) |
| **Fallback** | **Epidemic Sound** subscription | Its safelisting API tells YouTube, Instagram and others that the music is licensed ([Epidemic](https://developers.epidemicsound.com/docs/safelisting/)). Price not researched |
| Passed over | YouTube Audio Library (copyright-safe on YouTube but no API, and off-YouTube use is unclear) ([YouTube Help](https://support.google.com/youtube/answer/3376882?hl=en)); Meta Sound Collection (in-app only); Pixabay Music (no audio API, and uploaders can register Content ID) ([Thematic](https://hellothematic.com/thematic-vs-pixabay/)); Incompetech (CC BY, with third-party claims); Jamendo API (non-commercial without a quote) ([Jamendo](https://devportal.jamendo.com/api_terms_of_use)); Suno (commercial use only on paid plans within 20–60 downloads a month ([Mubert](https://mubert.com/blog/suno-commercial-use-plans-downloads)), plus a second UMG/Sony lawsuit filed 18 Sep 2026 ([MBW](https://www.musicbusinessworldwide.com/universal-and-sony-sue-suno-for-a-second-time-claiming-platforms-v6-models-are-the-fruit-of-the-same-poisoned-tree/))); Udio (downloads off since 29 Oct 2025) ([DMN](https://www.digitalmusicnews.com/2025/10/29/umg-udio-deal-everything-we-know/)); MusicGen (CC-BY-NC weights) ([audiocraft](https://github.com/facebookresearch/audiocraft)); Essentia mood tagging (non-commercial weights) ([Essentia](https://essentia.upf.edu/models.html)); brag's bundled tracks (licence for monetised reuse not checked) | |

Building the library once is what makes ACE-Step usable on this laptop. Its "under 4 GB VRAM" figure is a GPU claim ([paper](https://arxiv.org/abs/2602.00744)), and nobody has measured CPU speed. A batch of 40 short beds can run overnight, split into several hub tasks under the 20-minute limit. If CPU proves too slow, a single rented cloud-GPU session can do it instead.

The `acestep` skill already installed in his Claude setup is a client for exactly that local server at `127.0.0.1:8001`. Keep each track's prompt, seed and model version as evidence for disputes. Never register the beds in Content ID. ACE-Step's own disclaimer warns that outputs could resemble existing music by accident ([ACE-Step](https://github.com/ace-step/ACE-Step-1.5)).

If the beat grid from HyperFrames proves unreliable, Beat This! is the command-line fallback ([PyPI](https://pypi.org/project/beat-this/)). Leaving the music bed out entirely is always the zero-risk option.

### Sound effects: a fixed CC0 kit placed by the caption timeline

| Choice | Tool | Reason |
|---|---|---|
| **Pick** | Kenney's CC0 **Interface Sounds** (100 files) and **UI Audio** (50 files) as a fixed local kit | CC0 needs no credit ([Kenney](https://kenney.nl/assets/interface-sounds); [UI Audio](https://www.kenney.nl/assets/ui-audio)), and it is the same source brag uses |
| **Fallback** | **Freesound API** filtered to `license:"Creative Commons 0"` | Fills gaps such as risers. Original-quality downloads need OAuth2 ([Freesound API](https://www.freesound.org/docs/api/overview.html); [freesound-python](https://github.com/mtg/freesound-python)) |
| Passed over | ElevenLabs sound effects (a paid plan is needed for commercial use; the v2 model is removed on 1 Mar 2027) ([docs](https://elevenlabs.io/docs/overview/capabilities/sound-effects)); BBC Sound Effects (non-commercial RemArc licence) ([CDM](https://cdm.link/bbc-gives-away-16k-wav-sound-effects-disallows-using/)); ZapSplat free tier (credit required) ([licence](https://www.zapsplat.com/license-agreement)); Sonniss GDC 2026 bundle (royalty-free, but the 2026 terms were not read) ([Rekkerd](https://rekkerd.org/sonniss-releases-gdc-2026-game-audio-bundle/)); HunyuanVideo-Foley (licence excludes the EU, UK and South Korea) ([NOTICE](https://huggingface.co/tencent/HunyuanVideo-Foley/blob/main/NOTICE)) | |

Codex writes an SFX cue plan from the word timings. This is a design proposal; no existing tool places effects automatically:

- a soft pop on each new caption block, capped at about one every 1.5–2 s
- a ding 20–30 ms before each emphasis word
- a whoosh starting 150–250 ms before each scene cut
- a riser ending exactly on the reveal

Each category gets three to five variants, picked at random with ±2 dB of gain variation. That avoids listener fatigue and the "template" signal.

### Editing and mixing: one FFmpeg filter script finishes every video

| Choice | Tool | Reason |
|---|---|---|
| **Pick** | **FFmpeg** driven by one generated `-filter_complex_script`: voice-keyed `sidechaincompress` ducking, `adelay` for each SFX, `amix normalize=0`, then a single two-pass `loudnorm` to **−14 LUFS and −1 dBTP**. Finish by baking the poster in as frame 0 | Deterministic and logged, avoids Windows quoting problems, and Codex already renders with FFmpeg ([ducking recipe](https://ffmpeg-cookbook.pages.dev/en/articles/audio-ducking/); [two-pass loudnorm](https://dev.to/masonwritescode/two-pass-loudness-normalization-with-ffmpeg-loudnorm-the-right-way-1nm3); [brag delivery step](https://github.com/latent-spaces/brag)) |
| **Fallback** | HyperFrames' own audio mix plus `npx hyperframes normalize-audio` | Fewer moving parts if the FFmpeg graph misbehaves ([CLI](https://hyperframes.heygen.com/packages/cli)) |
| For his own recordings | **auto-editor** (public domain) for silence and idle-motion cuts ([auto-editor](https://github.com/WyattBlue/auto-editor)); **DeepFilterNet** `deep-filter` (Windows binary, 48 kHz WAV only) for voice clean-up ([DeepFilterNet](https://github.com/rikorose/deepfilternet)) | |
| Passed over | DaVinci Resolve Free (Python scripting moved to the paid Studio edition in v21.1) ([Puget](https://www.pugetsystems.com/blog/2026/09/10/how-davinci-resolve-free-v21-1-scripting-changes-affect-puget-bench/)); Adobe Premiere and After Effects (paid, mid-migration from ExtendScript to UXP) ([Adobe](https://developer.adobe.com/premiere-pro/uxp/introduction/)); CapCut (no API; content mixing in non-commercial assets is limited to personal use) ([CapCut](https://www.capcut.com/clause/material-license-agreement)); Descript API (paid cloud credits) ([Descript](https://help.descript.com/api-and-mcp/api)); LosslessCut (experimental HTTP API on a running GUI) ([API](https://mifi.github.io/lossless-cut/api.html)); MLT `melt` (only if he wants an editable Shotcut project); MoviePy (slower, ImageMagick friction); Auphonic (2 free hours a month, cloud) ([Auphonic](https://auphonic.com/pricing)); Adobe Podcast Enhance (no public API) | |

Normalise loudness once, on the final mix. Re-running `loudnorm` on audio that is already normalised squashes the dynamics further ([DEV](https://dev.to/masonwritescode/two-pass-loudness-normalization-with-ffmpeg-loudnorm-the-right-way-1nm3)). The −14 LUFS target is a well-corroborated measurement of YouTube's behaviour, not a published spec ([Production Advice](https://productionadvice.co.uk/stats-for-nerds/)). Instagram publishes no target at all.

## Shipping: machine checks first, official APIs only

### Quality checks: three layers, run by the agent that did not render

| Choice | Tool | Reason |
|---|---|---|
| **Pick** | Layer 1: `npx hyperframes check --safe-zone` plus `snapshot` key frames, reviewed by eye. Layer 2: an `ffprobe`-and-`ebur128` spec script. Layer 3: a content checklist | `check` warns against TikTok, Reels and Shorts safe areas on 9:16 and gates on runtime, layout, contrast and audio ([CLI](https://hyperframes.heygen.com/packages/cli)) |
| **Fallback** | FFmpeg only: sample one frame a second with a 14% top, 35% bottom, 6% side guide overlay, and inspect | Works for any renderer. The margins come from Meta's ads guidance, the best available stand-in for organic posts ([Lilach Bullock](https://www.lilachbullock.com/instagram-reels-safe-zone/)) |
| Passed over | `snapshot --describe` (sends frames to Gemini and needs a key); human-only review (misses spec and loudness errors) | |

**The spec script** asserts the following:

| Check | Target | Source |
|---|---|---|
| Video | 1080×1920, H.264 High, yuv420p, about 8 Mbps at 30 fps | [YouTube encoding guidance](https://support.google.com/youtube/answer/1722171) |
| Audio | AAC-LC, 48 kHz, stereo | [YouTube encoding guidance](https://support.google.com/youtube/answer/1722171) |
| Container | moov atom at the front | [YouTube encoding guidance](https://support.google.com/youtube/answer/1722171) |
| Length | 3 minutes or less, so it counts as a Short | [YouTube Help](https://support.google.com/youtube/answer/15424877?hl=en) |
| Instagram limits | 3 s to 15 min, 300 MB or less, 23–60 fps | [Instagram reference](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media) |
| LinkedIn limits | 3 s to 30 min, 75 KB to 500 MB | [Videos API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/videos-api) |
| Loudness | −14 LUFS ±1, true peak −1 dBTP or lower | see mixing section |
| Black frames and silence | none unplanned, via `blackdetect` and `silencedetect` | |

**The content checklist** covers:

- on-screen text matches the approved script
- every asset has a manifest licence, and YouTube-only tracks are refused
- the credit line is present
- AI-disclosure flags are set correctly
- today's template differs from yesterday's

brag treats WCAG contrast failures as blocking ([brag](https://github.com/latent-spaces/brag)); keep that rule.

### Publishing: three small scripts behind three approvals

| Platform | Pick | Fallback | What the script must handle |
|---|---|---|---|
| **YouTube Shorts** | Own Python uploader on the YouTube Data API v3 (`videos.insert`, OAuth Desktop client), modelled on agent-video-toolkit's `youtube_upload.py` ([docs](https://github.com/digitalsamba/agent-video-toolkit/blob/main/docs/youtube-upload.md)). It uploads as `private` before approval, then `videos.update` makes it public after | porjo/youtubeuploader (Go, Apache-2.0, maintained) ([GitHub](https://github.com/porjo/youtubeuploader)) | Uploads have their **own bucket of 100 a day** ([videos.insert](https://developers.google.com/youtube/v3/docs/videos/insert)). Unverified projects are no longer forced private since 2 Nov 2026, and custom Shorts thumbnails work since 3 Nov 2026 ([revision history](https://developers.google.com/youtube/v3/revision_history)). Set the consent screen to "In production", or refresh tokens die after 7 days ([Google](https://developers.google.com/identity/protocols/oauth2/production-readiness/overview)). Set `containsSyntheticMedia`, `selfDeclaredMadeForKids` and paid-placement fields explicitly ([Videos resource](https://developers.google.com/youtube/v3/docs/videos)). `videos.update` (50), `thumbnails.set` (50) and an optional `captions.insert` (400) use about 500 of the 10,000 shared units a day ([quota costs](https://developers.google.com/youtube/v3/determine_quota_cost)) |
| **Instagram Reels** | Instagram API with Instagram Login on a Creator account, Standard Access with **no App Review** for his own account ([App Review](https://developers.facebook.com/docs/instagram-platform/app-review)). Flow: create container, poll status, `media_publish` ([Content Publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing)) | Facebook Login for Business with a linked Page, which allows resumable binary upload instead of a public URL. An app can use one login type, not both ([App Review](https://developers.facebook.com/docs/instagram-platform/app-review)) | The video must sit at a **public URL**: create a short-lived signed link only after approval and delete it after publishing (hosting provider not researched). Set `is_ai_generated` ([changelog](https://developers.facebook.com/documentation/instagram-platform/changelog)). Refresh the 60-day token before it expires ([overview](https://developers.facebook.com/docs/instagram-platform/overview)). Limit is 100 posts per 24 h (one Meta page says 50). `trial_params` can test hooks on non-followers |
| **LinkedIn** | "Share on LinkedIn" (`w_member_social`, self-serve) ([docs](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/share-on-linkedin)), then the Videos API (initialize, upload 4 MB parts, finalize), then the Posts API with a pinned `Linkedin-Version` ([Posts API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api)) | Buffer's public API (personal key on any account, video by public URL) ([Buffer](https://buffer.com/resources/buffer-api-is-here/)) | Tokens last 60 days and get **no refresh token** outside approved partner programmes, so he re-authorises about every 55 days ([LinkedIn](https://learn.microsoft.com/en-us/linkedin/shared/authentication/programmatic-refresh-tokens)). No API scheduling. 150 requests per member a day. Version 202601 sunsets on 15 Jan 2027 ([Videos API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/videos-api)) |

| Passed over for publishing | Why |
|---|---|
| Postiz, self-hosted (AGPL-3.0, 43k stars) | Needs Docker, Postgres and Redis on a 15 GB laptop. Its MCP documents no approval gate and accepts the API key in the URL path ([Postiz MCP setup](https://docs.postiz.com/mcp/setup)). Personal LinkedIn analytics are missing ([issue #1680](https://github.com/gitroomhq/postiz-app/issues/1680)) |
| Ayrshare | About US$149 a month (third-party figure) ([Upload-Post](https://www.upload-post.com/ayrshare-pricing/)) |
| Upload-Post, Post Bridge | Aggregators holding his tokens. They are how MoneyPrinterTurbo and OpenShorts post ([upload_post.py](https://github.com/harry0703/MoneyPrinterTurbo/blob/main/app/services/upload_post.py)) |
| n8n | No official Instagram node; its LinkedIn node's docs mention images and article links, not video ([n8n](https://docs.n8n.io/integrations/builtin/app-nodes/n8n-nodes-base.linkedin/)). It would also duplicate the hub |
| youtube-uploader-mcp, ig-mcp, Postiz MCP, Ayrshare MCP | Official APIs, but no approval gate in a headless run ([youtube-uploader-mcp](https://github.com/anwerj/youtube-uploader-mcp); [ig-mcp](https://github.com/jlbadano/ig-mcp)) |
| instagrapi, Selenium uploaders, stickerdaniel's LinkedIn MCP | Unofficial, ban risk. The LinkedIn MCP drives his logged-in browser session ([GitHub](https://github.com/stickerdaniel/linkedin-mcp-server)) |

**Every publish script should refuse to run unless the hub shows its task as approved.** It should also read tokens from Windows Credential Manager rather than from a task folder. Then even a mistakenly allow-listed command cannot post without his click.

**Disclosure needs one firm rule because the platforms are vague.** YouTube requires disclosure for realistic synthetic scenes but does not clearly say whether generic TTS narration counts, and disclosing "alone won't limit a video's audience" ([YouTube Help](https://support.google.com/youtube/answer/14328491)). Meta asks for labels on "realistic-sounding audio" that was digitally created ([Meta Help](https://www.meta.com/help/artificial-intelligence/1783222608822690/)). India's IT Rules amendment, in force since 20 Feb 2026, mandates labels on synthetically generated content ([Business Today](https://www.businesstoday.in/technology/story/govt-tightens-rules-on-ai-generated-content-mandates-labels-and-faster-takedowns-515505-2026-02-10)). The rule: set `containsSyntheticMedia` and `is_ai_generated` and add a "synthetic narration" line whenever Kokoro speaks or a photorealistic AI visual appears. Leave them off only when he recorded the voice himself and every visual is a diagram, code or stock footage.

## Analytics: two APIs and one spreadsheet choose tomorrow's topic

### Collection per platform

| Platform | Pick | Fallback | What to store |
|---|---|---|---|
| **YouTube** | Data API `videos.list` at 24 h; Analytics API `reports.query` at 72 h and 7 days (`engagedViews`, `averageViewPercentage`, `subscribersGained`, plus one `audienceWatchRatio` retention call per Short) ([metrics](https://developers.google.com/youtube/analytics/metrics); [channel reports](https://developers.google.com/youtube/analytics/channel_reports)). Request both `yt-analytics.readonly` and `youtube.readonly` ([reports.query](https://developers.google.com/youtube/analytics/reference/reports/query)) | Reporting API bulk CSVs (`channel_basic_a3`, `channel_reach_basic_a1`) ([Reporting API](https://developers.google.com/youtube/reporting/v1/reports/channel_reports)) | Use `engagedViews` as the stable volume metric. View counting changed in March 2025, August 2026 and November 2026 ([revision history](https://developers.google.com/youtube/analytics/revision_history)). Data lags **48–72 hours** ([data model](https://developers.google.com/youtube/analytics/data_model)). "Viewed vs swiped away" exists only in Studio |
| **Instagram** | Media insights via Instagram Login (`instagram_business_manage_insights`), lifetime values pulled daily ([media insights](https://developers.facebook.com/docs/instagram-platform/reference/instagram-media/insights)) | The Facebook Login path on `graph.facebook.com` | Store `views`, `reach`, `saved`, `shares`, `total_interactions`, `ig_reels_avg_watch_time`, `reels_skip_rate` and `reposts`. Never `plays` or `impressions`, which are deprecated. Data lags up to 48 h. Follower metrics need 100+ followers ([user insights](https://developers.facebook.com/docs/instagram-platform/api-reference/instagram-user/insights)) |
| **LinkedIn** | A weekly creator-analytics **.XLSX export** dropped into an inbox folder and ingested by script ([LinkedIn Help](https://www.linkedin.com/help/learning/answer/a704175)) | Typing the week's impressions and reactions into a CSV | The API (`memberCreatorPostAnalytics`) is restricted to "registered legal organizations for commercial use cases only" ([LinkedIn](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-api-migration-guide)). Browser-extension exporters break the terms |

The two-stage YouTube schedule follows from the lag: public counts at 24 hours, then engaged views and retention once processing finishes. Instagram's `reels_skip_rate`, the share of views skipped in the first 3 seconds, is the closest API equivalent of YouTube's swipe-away figure ([media insights](https://developers.facebook.com/docs/instagram-platform/reference/instagram-media/insights)). That makes Instagram the better hook laboratory.

### Storage: one SQLite file in long format

| Choice | Tool | Reason |
|---|---|---|
| **Pick** | **SQLite**, with metrics in long format (one row per metric per snapshot), plus a generated `daily_brief.md` the agents read instead of querying | New metrics need no migration, deprecated ones simply stop, and the agents' context stays small |
| **Fallback** | DuckDB with Metabase (community driver) or Grafana's SQLite plugin for dashboards | Both read a local file ([Metabase](https://www.metabase.com/data-sources/duckdb); [Grafana](https://grafana.com/grafana/plugins/frser-sqlite-datasource/)). A Streamlit page is the lightest optional viewer ([example](https://github.com/manishwaraprabhu/youtube-data-pipeline-sql-streamlit)) |
| Passed over | Postiz analytics (no personal LinkedIn data); any unified open-source creator-analytics project (none found) | |

Only allow-listed pipeline scripts write the database. Codex's sandbox can write only its own task folder, so Codex tasks read the database and write their results as files.

```mermaid
erDiagram
    STUDY_SOURCE ||--o{ TOPIC : "yields"
    TOPIC ||--o{ TOPIC_SCORE : "scored daily"
    TOPIC |o--o{ TREND_SIGNAL : "matched to"
    TOPIC ||--o{ SCRIPT : "written as"
    SCRIPT ||--o{ VIDEO : "rendered as"
    VIDEO ||--|{ VIDEO_ASSET : "uses"
    ASSET ||--o{ VIDEO_ASSET : "appears in"
    VIDEO ||--o{ QA_CHECK : "checked by"
    VIDEO ||--o{ POST : "published as"
    POST ||--o{ METRIC_SNAPSHOT : "measured by"
    POST ||--o{ RETENTION_POINT : "YouTube curve"
    SCRIPT ||--o| APPROVAL : "optional gate"
    ASSET ||--o| APPROVAL : "paid-cost gate"
    POST ||--|| APPROVAL : "publish gate"

    STUDY_SOURCE {
        int source_id PK
        string course
        string path "notes file or lecture"
        date studied_on
    }
    TOPIC {
        string topic_slug PK
        int source_id FK
        string study_area
        string status "backlog, used, retired"
        date first_seen
    }
    TOPIC_SCORE {
        date scored_on PK
        string topic_slug PK, FK
        float score
        int n_posts
        string explanation
    }
    TREND_SIGNAL {
        int signal_id PK
        string topic_slug FK
        date captured_on
        string source "reddit, youtube_search"
        string query
        float value
        json raw
    }
    SCRIPT {
        int script_id PK
        string topic_slug FK
        int version
        string hook_text
        string template "facts, cards, code, quiz, manim"
        json beats
        int hub_task_id
    }
    ASSET {
        int asset_id PK
        string kind "voice, music, sfx, broll, diagram, image"
        string path
        string source
        string licence
        string attribution_text
        bool youtube_only
        bool ai_generated
        float cost_usd
        string sha256
    }
    VIDEO_ASSET {
        int video_id PK, FK
        int asset_id PK, FK
        float start_s
        float gain_db
    }
    VIDEO {
        int video_id PK
        int script_id FK
        string path
        float duration_s
        float integrated_lufs
        bool synthetic_voice
        bool realistic_ai_visuals
        datetime rendered_at
    }
    QA_CHECK {
        int check_id PK
        int video_id FK
        string check_name
        bool passed
        string detail
    }
    POST {
        int post_id PK
        int video_id FK
        string platform "youtube, instagram, linkedin"
        string platform_media_id
        string url
        string caption
        bool ai_label_set
        bool trial_reel
        datetime published_at
    }
    APPROVAL {
        int approval_id PK
        int hub_task_id
        string subject "script, paid_asset, post"
        int script_id FK
        int asset_id FK
        int post_id FK
        string decision
        string note
        datetime decided_at
    }
    METRIC_SNAPSHOT {
        int post_id PK, FK
        datetime captured_at PK
        string metric_name PK
        float hours_since_publish
        float value
        string source_api
        string api_version
    }
    RETENTION_POINT {
        int post_id PK, FK
        float elapsed_ratio PK
        float audience_watch_ratio
        float relative_retention
    }
    ACCOUNT_DAILY {
        string platform PK
        date day PK
        string metric_name PK
        float value
    }
```

### Scoring: rates, shrinkage and a 70/30 explore rule

Compare posts at equal age, which is why every snapshot carries `hours_since_publish`. Use rates rather than raw counts, normalised against his own trailing median on each platform. A small channel's numbers are tiny and noisy, so raw counts mislead. The rates:

| Platform | Rates to score |
|---|---|
| YouTube | engaged views; `averageViewPercentage`; subscribers gained per 1,000 engaged views; early `audienceWatchRatio` |
| Instagram | one minus `reels_skip_rate`; watch time divided by length; shares per reach; saves per reach |
| LinkedIn | whatever the weekly export gives |

Adam Mosseri, head of Instagram, names watch time, likes and sends as the top three ranking signals ([Social Media Today](https://www.socialmediatoday.com/news/instagram-shares-algorithm-insights-2025/738034/)). YouTube's Shorts lead describes distribution as a seed audience whose reaction decides expansion ([TechCrunch](https://techcrunch.com/2023/08/25/youtube-demystifies-the-shorts-algorithm-views-and-answers-other-creator-questions/)).

Roll the rates up to topics with a Bayesian average, because each topic has only a handful of posts. Then pick tomorrow's topic about 70% from the best-scoring area and 30% from new syllabus topics. YouTube's title-and-thumbnail A/B test excludes Shorts ([YouTube Help](https://support.google.com/youtube/answer/16391400)). So test hooks with Instagram Trial Reels, and on YouTube by alternating hook styles across days. Keep the posting time fixed, because vendor posting-time studies conflict ([Buffer](https://buffer.com/resources/best-time-to-post-on-linkedin/)).

## Most MCP servers and all-in-one generators stay on the shelf

### MCP servers: the hub's six tools are enough for daily runs

| Choice | Tool | Reason |
|---|---|---|
| **Pick** | Only the hub's six MCP tools in headless runs. Everything else goes through command-line tools and agent skills (HyperFrames, brag, auto-editor) | `codex exec` rejects third-party MCP calls unless they are auto-approved, which would let posting tools act without a gate. OAuth for hosted servers "can't run" inside `claude -p` ([Claude Code MCP docs](https://code.claude.com/docs/en/mcp); [Codex MCP docs](https://learn.chatgpt.com/docs/extend/mcp.md?surface=cli)). Tool poisoning is ranked the top MCP risk of 2026 ([Microsoft](https://techcommunity.microsoft.com/blog/microsoft-security-blog/the-state-of-mcp-security-in-2026/4531327); [arXiv](https://arxiv.org/html/2603.22489v1)) |
| **Fallback** | **kinocut**, pinned (`uvx --from kinocut==2.2.0 kino --mcp`), in interactive sessions only | Apache-2.0 and maintained, with Windows fixes merged. Edits apply only with `confirm=true`, and it uploads nothing ([kinocut](https://github.com/KyaniteLabs/kinocut)) |

| Passed over | Why |
|---|---|
| short-video-maker MCP | Archived; "Windows is NOT supported" outside Docker ([GitHub](https://github.com/gyoridavid/short-video-maker)) |
| Remotion's MCP | Manages projects and licences, not rendering ([Remotion](https://www.remotion.dev/docs/ai/mcp)) |
| ElevenLabs local MCP | Archived in favour of a hosted OAuth server ([GitHub](https://github.com/elevenlabs/elevenlabs-mcp)) |
| fal MCP | Spends fal credits through OAuth ([GitHub](https://github.com/fal-ai/fal-mcp)) |
| comfyui-mcp, mcp-for-blender | Need a GPU; `--tunnel` exposes a public server ([comfyui-mcp](https://github.com/artokun/comfyui-mcp); [mcp-for-blender](https://github.com/ahujasid/mcp-for-blender)) |
| Manim, Pexels and Pixabay MCPs | Stale or 2–35 stars, holding his keys ([pexels-mcp-server](https://github.com/garylab/pexels-mcp-server)) |
| DaVinci Resolve MCP | Needs the paid Studio edition ([GitHub](https://github.com/samuelgursky/davinci-resolve-mcp)) |
| Publishing MCPs | No approval gate in headless runs (see publishing) |
| Read-only YouTube analytics MCPs | Acceptable later, read-only and pinned, but a script is simpler ([pauling-ai](https://github.com/pauling-ai/youtube-mcp-server)) |

When he does add a server, three rules apply:

- Prefer the vendor's own repository or the official MCP Registry, which verifies namespace ownership but not code ([registry](https://modelcontextprotocol.io/registry/about)).
- Pin the version.
- Never mark a write tool auto-approved.

### All-in-one generators and orchestrators: borrow parts, not products

| Project | Verdict | Why |
|---|---|---|
| MoneyPrinterTurbo (148k stars, MIT) | Borrow the Pexels/Pixabay search and subtitle code | Produces generic stock-footage videos, posts through Upload-Post, its skill forbids asking for confirmation, and it warns against paths with spaces ([GitHub](https://github.com/harry0703/MoneyPrinterTurbo)) |
| OpenMontage (86k stars) | Ideas only | AGPL-3.0 would bind any code copied into the hub ([GitHub](https://github.com/OpenMontageInc/OpenMontage)) |
| claude-faceless-shorts-creator (MIT) | Borrow its QA rules | "State the cost before spending it" and frame checks at phone scale. Needs an ElevenLabs key; quiet since August 2026 ([GitHub](https://github.com/hassancs91/claude-faceless-shorts-creator)) |
| agent-video-toolkit (MIT) | Borrow `youtube_upload.py` | Its open models expect a cloud GPU ([GitHub](https://github.com/digitalsamba/agent-video-toolkit)) |
| MoneyPrinterV2 | Avoid | YouTube upload drives a logged-in Firefox with Selenium ([YouTube.py](https://github.com/FujiwaraChoki/MoneyPrinterV2/blob/main/src/classes/YouTube.py)) |
| ShortGPT, AutoShorts, short-video-maker | Avoid | Stale or archived ([ShortGPT](https://github.com/RayVentura/ShortGPT)) |
| PurffleShorts | Avoid | Young repo with identical non-fork copies under throwaway accounts, a known malware pattern ([upstream](https://github.com/Chamanrajragu/purffle-shorts); [copy](https://github.com/harel640/purffle-shorts)) |
| RedditVideoMakerBot | Avoid | Third-party content ([GitHub](https://github.com/elebumm/RedditVideoMakerBot)) |
| n8n, CrewAI, LangGraph social-media-agent | Not needed | Agent Hub already orchestrates, with approvals ([n8n](https://github.com/n8n-io/n8n); [social-media-agent](https://github.com/langchain-ai/social-media-agent)) |

## Conclusion: the stack as Agent Hub tasks

The deciding constraints are where each tool can run and how approvals are designed, not which tool scores best. HyperFrames earns the centre because one install covers five jobs and gives the reviewing agent machine-readable QA. That also makes it the single point of failure, which is why Remotion stays installed as the fallback. The real risk to the channel is sameness, not cost: the default stack costs nothing, while enforcement targets templated, stock-heavy, mass-produced videos. His own notes, diagrams and, when possible, his own voice are what keep each video distinct, and the approval click is the record of his creative direction. Of the three analytics feeds, LinkedIn's will always be the weakest, so the scoring loop should lean on YouTube and Instagram and treat LinkedIn as a weekly confirmation.

**Daily job** (root created each morning by Task Scheduler with `hub add`; the root reads a recipe file in `work\_pipeline` and creates eight subtasks, staying within the hub's limit of 8):

| # | Hub task | Agent | Depends on | Approval | Writes |
|---|---|---|---|---|---|
| 0 | Root: choose topic from `syllabus.md` and `daily_brief.md`, create tasks 1–8, wait for them, summarise | Claude (Codex until Claude is signed in) | Scheduled | No | `topic.json` |
| 1 | Script and storyboard | Claude | none (topic already in the root folder) | No | `script.json`, `script.md` |
| 2 | Fact-check against notes, fix the script, draft the LinkedIn post | Codex | 1 | **Optional**: Deepak approves the final script | `script.final.json`, `linkedin.md` |
| 3 | Audio build: Kokoro voice, stable-ts timings, CLAP music pick, `hyperframes beats`, SFX cue plan | Codex | 2 | No | `voice.wav`, `words.json`, `audio_plan.json` |
| 4 | Visual assets: Pexels search and download, Mermaid SVGs, optional paid image | Claude | 2 | **Only if a paid call is proposed** | `assets/`, `assets.json` (licence manifest) |
| 5 | HyperFrames composition from the day's template | Claude | 3, 4 | No | `composition/` |
| 6 | Render, FFmpeg mix and loudnorm, poster frame | Codex (Claude if HyperFrames cannot run in the sandbox) | 5 | No | `final.mp4`, `cover.jpg`, `mix.log` |
| 7 | QA: `check --safe-zone`, snapshots, spec script, content checklist | Claude | 6 | No | `qa.json` |
| 8 | Publish parent: create 8a–8c, wait for them, record the posts | Claude | 7 | No | post rows |
| 8a | YouTube: upload private, request approval, then make public | Claude | child of 8 | **Yes** | post URL |
| 8b | Instagram: request approval, then signed URL, container, publish, delete the URL | Claude | child of 8 | **Yes** | post URL |
| 8c | LinkedIn: request approval, then Videos API and Posts API | Claude | child of 8 | **Yes** | post URL |

**Recurring jobs:**

| Task | Agent | Schedule | Approval |
|---|---|---|---|
| Metrics root: pull YouTube Data and Analytics plus Instagram insights for posts aged 1, 3 and 7 days; ingest any LinkedIn XLSX in the inbox; refresh the Instagram token when fewer than 10 days remain; then create the scoring child | Claude | Nightly | No |
| Score topics and write `daily_brief.md` (child of the metrics root) | Codex | Nightly | No |
| Export LinkedIn creator analytics to the inbox | Deepak (assignee `user`) | Weekly | n/a |
| Re-authorise the LinkedIn app | Deepak | About every 55 days | n/a |

**One-time setup** runs as its own job:

| Step | Who | What | Needs |
|---|---|---|---|
| 1 | Deepak | Sign Claude's CLI in with his subscription | |
| 2 | Deepak | Create the Google Cloud project (consent screen "In production"), the Meta app with Instagram Login on a Creator account, and the LinkedIn app with Share on LinkedIn. Store the Pexels and Freesound keys | |
| 3 | Codex | Toolcheck task: run `ffmpeg -version`, the Python imports and `npx hyperframes doctor --json`, to prove the sandbox can run the machine-wide install | |
| 4 | Claude | Build the four templates from brag's rules | 3 |
| 5 | Codex | Build the ACE-Step music library with CLAP embeddings, in short batches | 3 |
| 6 | Claude | Assemble the Kenney and Freesound SFX kit with its manifest | 3 |
| 7 | Both | Full dry run with all three publish approvals **rejected** | 2–6 |

Two configuration changes in `hub.config.json` make the plan run. First, add `"env": { "HYPERFRAMES_NO_TELEMETRY": "1" }` to both agents. Second, extend Claude's allow-list by exact prefixes only, keeping the pipeline scripts in a folder no agent can write, as the README's warning about wide shell access requires:

```json
"allowedTools": ["Read", "Write", "Edit", "Glob", "Grep",
  "Bash(ffmpeg:*)", "Bash(ffprobe:*)", "Bash(mkdir:*)", "Bash(ls:*)",
  "Bash(npx hyperframes check:*)", "Bash(npx hyperframes snapshot:*)", "Bash(npx hyperframes render:*)",
  "Bash(npx -p @mermaid-js/mermaid-cli mmdc:*)",
  "Bash(python C:/Users/csdee/PESU/agent-hub/work/_pipeline/tools/pipe.py:*)"]
```

Until Claude is signed in, reassign tasks 0, 1, 5 and 7 to Codex with `hub reassign`. Hold tasks 4 and 8 until Claude runs, or until Deepak runs those scripts himself.
