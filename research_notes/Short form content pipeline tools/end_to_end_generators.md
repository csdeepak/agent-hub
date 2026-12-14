# End-to-end open-source "faceless shorts" generators and AI content pipelines: what to reuse (as of 8 Dec 2026)

Method note: repo stats (stars, last push, licence, archived flag, latest release, open issues+PRs) were pulled from the GitHub REST API on 2026-12-08 and cited to each repo URL. Feature claims come from each repo's README or source files read through the API on the same day. "Last push" is the GitHub `pushed_at` date, which is close to the last commit date but not identical to it. Review sites about these tools are mostly SEO or affiliate pages, so quality judgements below are marked as such.

## Q1. Which complete script-to-published-short generators and clip-extraction tools exist, and how do they compare (automation scope, stars, last commit, licence, Windows, APIs, headless/API/MCP, quality)?

### Takeaway
MoneyPrinterTurbo is still the most complete and most actively maintained topic-to-Short generator. It is MIT-licensed, has a real CLI, batch mode, a REST API and an agent skill, and runs on Windows. Its weak points are generic stock-footage visuals, a README full of sponsor ads, and publishing that goes through a third-party aggregator (Upload-Post), not the platforms' own APIs. The 2026 shift is toward agent-native toolkits that Claude Code or Codex drive directly: OpenMontage, HeyGen's HyperFrames, digitalsamba's agent-video-toolkit and claude-faceless-shorts-creator. These fit a Claude Code + Codex setup better than the older "one-click money printer" apps. Several well-known names are now abandoned or archived: ShortGPT, AutoShorts, ClipsAI, and short-video-maker (archived in Dec 2026).

### Cited Findings

**A. Topic/script-to-Short generators**

- **MoneyPrinterTurbo (harry0703)**: 148,248 stars, last push 2026-12-07, MIT, latest release v1.3.11 (2026-11-23), 95 open issues+PRs. — [GitHub](https://github.com/harry0703/MoneyPrinterTurbo)
  - Automates script, voiceover, footage, subtitles, background music and editing from a topic, and you can supply your own content at any step. It offers four entry points: "AI Agent, WebUI, API and CLI". It also does batch generation and task history. — [README](https://github.com/harry0703/MoneyPrinterTurbo)
  - LLMs: Kimi/Moonshot, OpenAI, Anthropic Claude, Google Gemini and several sponsor API resellers. — [README](https://github.com/harry0703/MoneyPrinterTurbo)
  - Footage: your own local images and video, Pexels (free), Pixabay (free) and Coverr. Optional paid AI-video providers include Seedance, MiniMax H3, WaveSpeed, OFox and MuAPI. — [README](https://github.com/harry0703/MoneyPrinterTurbo)
  - TTS: Edge TTS ("free, no API key"), Azure Speech, SiliconFlow, Gemini, MiniMax, ElevenLabs, Chatterbox, Kokoro, Fish Audio and VoxCPM (voice cloning). Subtitles come from TTS timestamps or local faster-whisper (large-v3 is about 3 GB, large-v3-turbo about 1.6 GB), with word-by-word styling. Music can be random, preset or your own local files. — [README](https://github.com/harry0703/MoneyPrinterTurbo)
  - Headless operation: `uv run python cli.py --video-subject "..."`, `--batch-file ./tasks.json --stop-at video`, and `mpt webui --headless`. It also has a standalone-CLI "local video project" mode with scene edits and version comparison. — [README](https://github.com/harry0703/MoneyPrinterTurbo)
  - Windows: there is a Windows x64 desktop ZIP. The README warns Windows users to "avoid project paths containing Chinese, special characters or spaces". — [README](https://github.com/harry0703/MoneyPrinterTurbo)
  - Publishing: "one-click cross-platform publishing" to TikTok, Instagram and YouTube Shorts is done in `app/services/upload_post.py`, which calls the third-party **Upload-Post** API (`https://api.upload-post.com`), not the platforms' own APIs. — [upload_post.py](https://github.com/harry0703/MoneyPrinterTurbo/blob/main/app/services/upload_post.py)
  - Agent skill: `docs/skill/SKILL.md` and `mpt_agent.py` say they support macOS and Windows. The skill tells the agent "Do not ask for confirmation before installing, generating, waiting, using defaults", and the default output is a Chinese 9:16 video with Pexels footage and a Chinese Edge TTS voice. — [SKILL.md](https://github.com/harry0703/MoneyPrinterTurbo/blob/main/docs/skill/SKILL.md)
  - Quality reputation is anecdotal: stock-footage matching depends on the LLM's search terms and what Pexels has, so footage is "sometimes on-point and sometimes only generically related". A `match_materials_to_script` toggle is off by default. I found no independent, methodical test. — [aiidelist review](https://aiidelist.com/blog/moneyprinterturbo-review-2026); [Verdent guide](https://www.verdent.ai/guides/coding/moneyprinterturbo-github); [dev.to/Creeta on long-form limits](https://dev.to/creeta/101k-stars-and-cant-do-long-form-moneyprinterturbos-limit-26jk)
- **MoneyPrinterV2 (FujiwaraChoki)**: 32,679 stars, last push 2026-09-15, **AGPL-3.0**, no releases, 97 open issues+PRs, needs Python 3.12. — [GitHub](https://github.com/FujiwaraChoki/MoneyPrinterV2)
  - Its scope goes beyond Shorts: a Twitter bot, a YouTube Shorts automator, Amazon affiliate marketing, and scraping local businesses for cold outreach. It credits `gpt4free`. — [README](https://github.com/FujiwaraChoki/MoneyPrinterV2)
  - It uses AI-generated images instead of stock footage, which the docs say makes videos "less likely to be flagged by YouTube". **YouTube upload is browser automation**: Selenium drives a logged-in Firefox profile (`firefox_profile`, `headless: true`), not the Data API. Subtitles use AssemblyAI. Post Bridge (a third-party API) then cross-posts to TikTok and Instagram. — [docs/YouTube.md](https://github.com/FujiwaraChoki/MoneyPrinterV2/blob/main/docs/YouTube.md); [src/classes/YouTube.py](https://github.com/FujiwaraChoki/MoneyPrinterV2/blob/main/src/classes/YouTube.py); [docs/PostBridge.md](https://github.com/FujiwaraChoki/MoneyPrinterV2/blob/main/docs/PostBridge.md)
- **MoneyPrinter v1 (FujiwaraChoki)**: 14,293 stars, last push 2026-03-26, MIT. "Automate Creation of YouTube Shorts using MoviePy." — [GitHub](https://github.com/FujiwaraChoki/MoneyPrinter)
- **ShortGPT (RayVentura)**: 8,251 stars, **last push 2025-02-10** (also the date of the last release, v0.3.0), MIT, 86 open issues+PRs. — [GitHub](https://github.com/RayVentura/ShortGPT)
  - Engines: ContentShortEngine, ContentVideoEngine and ContentTranslationEngine (dubbing). Stack: OpenAI, ElevenLabs, EdgeTTS and Pexels. It runs locally only through Docker (port 31415) or in Colab. — [README](https://github.com/RayVentura/ShortGPT)
- **short-video-maker (gyoridavid)**: 1,538 stars, MIT, TypeScript, **archived**. The README says "This repository is archived, feel free to fork it!" — [GitHub](https://github.com/gyoridavid/short-video-maker)
  - Pipeline: Kokoro TTS, then Whisper (whisper.cpp) captions, then Pexels background video, then Remotion composition, with background music picked by mood. It exposes **both an MCP server and a REST API**. Voiceover is English only. It needs at least 3 GB RAM and 2 vCPU, and runs best in Docker (tiny, normal and CUDA images). It does not upload. — [README](https://github.com/gyoridavid/short-video-maker)
  - Example n8n workflows that use it live in `gyoridavid/ai_agents_az` episode_7 (3,956 stars). — [ai_agents_az](https://github.com/gyoridavid/ai_agents_az)
- **AutoShorts (alamshafil/auto-shorts)**: 341 stars, MIT, **archived**, last push 2024-12-07, last release v0.1.1 (2024-08-05). — [GitHub](https://github.com/alamshafil/auto-shorts)
- **Text-To-Video-AI (SamurAIGPT)**: the GitHub API reports only 9 stars, last push 2026-10-08, MIT. The README carries a "Powered by MuAPI" badge. — [GitHub](https://github.com/SamurAIGPT/Text-To-Video-AI)
- **PurffleShorts (Chamanrajragu/purffle-shorts)**: 138 stars, 67 forks, created 2026-06-13, last push 2026-11-28, MIT. — [GitHub](https://github.com/Chamanrajragu/purffle-shorts)
  - Its claims are the broadest of any tool here: any LLM (GPT, Claude, Gemini, Ollama), 320+ Microsoft neural voices, per-scene Pexels/Pixabay search with scoring, word-synced captions, a second AI pass that reviews and tightens the script, podcast clipping, a REST API, an MCP server, YouTube upload with scheduling, and TikTok/Instagram through Upload-Post. It also ships "Reddit story over gameplay" and "fake text message" formats. — [README](https://github.com/Chamanrajragu/purffle-shorts)
  - GitHub search returns 8 repos named purffle-shorts. Several are *non-fork* copies with the same description under unrelated, recently created accounts (for example `harel640/purffle-shorts`, created 2026-10-25, and `rangaxyzhyd-dotcom/-PurffleShorts-`). — [GitHub search API](https://github.com/search?q=purffle-shorts&type=repositories); [web search results listing copies](https://github.com/harel640/purffle-shorts)
- **Pixelle-Video (now ATH-MaaS/Pixelle-Video, formerly AIDC-AI)**: 30,776 stars, last push 2026-06-14, Apache-2.0. It is a ComfyUI/RunningHub-based Chinese "fully automated short video engine" that supports Edge-TTS and Index-TTS, has a Windows all-in-one package (added 2025-12-05), and exposes an API. — [GitHub](https://github.com/ATH-MaaS/Pixelle-Video)
- **MoneyPrinterPlus (ddean2009)**: 7,424 stars, **last push 2025-03-07**, GPL-3.0. It auto-publishes to Chinese platforms (Douyin, Kuaishou, Xiaohongshu, WeChat Channels). — [GitHub](https://github.com/ddean2009/MoneyPrinterPlus)
- **RedditVideoMakerBot (elebumm)**: 12,574 stars, active (last push 2026-12-07), GPL-3.0. It makes videos from Reddit threads, which means third-party content. — [GitHub](https://github.com/elebumm/RedditVideoMakerBot)
- **shortrocity (unconv)**: 271 stars, last push 2024-06-04, no licence. — [GitHub](https://github.com/unconv/shortrocity)
- **SaarD00/AI-Youtube-Shorts-Generator**: 295 stars, last push 2026-10-13, MIT. Describes itself as "a fully automated 'faceless' video factory that turns trending topics into" Shorts. — [GitHub](https://github.com/SaarD00/AI-Youtube-Shorts-Generator)

**B. Agent-native video toolkits (driven by Claude Code or Codex)**

- **OpenMontage (OpenMontageInc, formerly calesthio)**: 86,163 stars, last push 2026-12-01, **AGPL-3.0**, 382 open issues+PRs. — [GitHub](https://github.com/OpenMontageInc/OpenMontage)
  - Describes itself as an "agentic video production system" that "Works with Claude Code, Cursor, Copilot, Windsurf, Codex". The README documents Windows PowerShell setup.
  - Free path: Piper TTS for narration, open footage from Archive.org, NASA and Wikimedia Commons, plus Pexels, Pixabay and Unsplash.
  - Composition runs on Remotion (spring-animated scenes, charts, "TikTok-style word-level captions") or on HyperFrames.
  - Pipelines live in `pipeline_defs/` with stage-director skills. A local "Backlot" board shows pipeline progress.
  - Example prompts include "45-second animated explainer about why the sky is blue". — [README](https://github.com/OpenMontageInc/OpenMontage)
- **HyperFrames (heygen-com)**: 97,100 stars, last push 2026-12-08, **Apache-2.0**. — [GitHub](https://github.com/heygen-com/hyperframes)
  - Turns HTML, CSS, JS and GSAP into deterministic MP4. Usable through the CLI (`npx hyperframes init`, `preview`) and agent skills (`npx skills add heygen-com/hyperframes`) for Claude Code, Codex, Cursor and Gemini CLI.
  - Listed use cases include "Explainer and faceless YouTube episodes from your topic, script or voiceover" and "Social videos with kinetic captions". There is a `/remotion-to-hyperframes` port skill.
  - Community skills are marked "community-maintained, review before use". — [README](https://github.com/heygen-com/hyperframes)
- **agent-video-toolkit (digitalsamba, formerly claude-code-video-toolkit)**: 2,977 stars, last push 2026-12-07, MIT. — [GitHub](https://github.com/digitalsamba/agent-video-toolkit)
  - Works in Claude Code and Codex. Covers script, voice (Qwen3-TTS), images (FLUX.2), music (ACE-Step), captions, loudness checks, vertical cut-downs and publishing to YouTube.
  - Open models run on your own cloud GPU. The author recommends Modal's Starter plan, which includes "$30/month free compute".
  - Needs Node 22+ and uv. Templates include "vertical explainers" and a "presenter at a chalkboard". — [README](https://github.com/digitalsamba/agent-video-toolkit)
  - YouTube upload (`tools/youtube_upload.py`) uses the **YouTube Data API with OAuth 2.0 Desktop client** ("There is no key-only path"). — [docs/youtube-upload.md](https://github.com/digitalsamba/agent-video-toolkit/blob/main/docs/youtube-upload.md)
- **claude-faceless-shorts-creator (hassancs91)**: 433 stars, created 2026-07-15, **last push 2026-08-18**, MIT. — [GitHub](https://github.com/hassancs91/claude-faceless-shorts-creator)
  - Five Claude Code skills: `/make-short` (a pure-TSX Remotion track with no footage or stock), `/make-ai-short` (generative track, rule: "state the cost before spending it"), `/vidtsx-2d-generator`, `/suggest-sfx`, and one more.
  - ElevenLabs TTS gives "REAL per-word timestamps", so captions highlight the exact spoken word. It does "frame-by-frame QA at phone scale" and keeps a reusable, loudness-normalised SFX and music library, with "your ear is the final gate".
  - Needs Node 18+, Python 3.10+, ffmpeg and an ElevenLabs key. I found no upload step in the README. — [README](https://github.com/hassancs91/claude-faceless-shorts-creator)

**C. Long-video-to-clips (lectures, podcasts): OpusClip-style tools**

- **AutoClip (zhouxiaoka)**: 23,016 stars, last push 2026-12-07, MIT, release v1.7.0 (2026-12-07). — [GitHub](https://github.com/zhouxiaoka/autoclip)
  - Bills itself as "The open-source OpusClip alternative" for podcasts, interviews, streams and courses (课程, "courses", in the description).
  - Has a Windows 10/11 x64 desktop installer, plus "AI agents / CLI / MCP" through `uvx autoclip-mcp` or `npx skills add zhouxiaoka/autoclip`, which needs Python 3.10+ and FFmpeg.
  - Can run fully offline with Ollama or LM Studio plus Whisper. Desktop builds are unsigned, but SHA-256 provenance files are published. — [README](https://github.com/zhouxiaoka/autoclip)
- **OpenShorts (mutonby)**: 10,341 stars, last push 2026-12-06, MIT. — [GitHub](https://github.com/mutonby/openshorts)
  - Self-host with Docker (8 GB+ RAM). Gemini 3.1 Flash-Lite picks 3–15 moments; a local LLM can be used instead through `LLM_BASE_URL`. Captions come from faster-whisper or Parakeet. Face tracking uses MediaPipe and YOLOv8. It has an `/mcp` endpoint.
  - Auto-posting goes "via Upload-Post", which has 10 free uploads/month. It also includes an "AI Shorts (UGC videos with AI actors)" tool. — [README](https://github.com/mutonby/openshorts)
- **AI-Youtube-Shorts-Generator (now Anil-matcha, formerly SamurAIGPT)**: 6,738 stars, last push 2026-12-07, MIT. — [GitHub](https://github.com/Anil-matcha/AI-Youtube-Shorts-Generator)
  - Default `--mode api` uses the paid MuAPI service. `--mode local` uses yt-dlp, faster-whisper, ffmpeg and OpenCV face tracking, with OpenAI or Gemini for highlight ranking.
  - Works as a CLI or a Python library (`generate_shorts(...)`), and `--output-json` dumps machine-readable output. The README heavily promotes MuAPI. — [README](https://github.com/Anil-matcha/AI-Youtube-Shorts-Generator)
- **ViralCutter (RafaelGodoyEbert)**: 535 stars, last push 2026-09-10, **GPL-3.0**. — [GitHub](https://github.com/RafaelGodoyEbert/ViralCutter)
  - WhisperX transcription. Gemini, GPT-4 or local GGUF/Ollama LLMs. Split-screen face tracking. Gradio WebUI, or CLI through `python main_improved.py`.
  - Windows `.bat` installers need VS 2022 C++ Build Tools (for insightface), and an NVIDIA GPU is "strongly recommended".
  - "Direct upload to TikTok/YouTube/Instagram" is still unchecked on the roadmap. — [README](https://github.com/RafaelGodoyEbert/ViralCutter)
- **ClipsAI (ClipsAI/clipsai)**: 803 stars, **last push 2024-01-17**, MIT (Python library). — [GitHub](https://github.com/ClipsAI/clipsai)
- Related dubbing and subtitle tools: **VideoLingo** (19,506 stars, Apache-2.0, last push 2026-11-13); **pyvideotrans** (19,998 stars, GPL-3.0, active); **NarratoAI** (12,038 stars, MIT, last push 2026-10-24, AI narration and commentary editing). — [VideoLingo](https://github.com/Huanshere/VideoLingo); [pyvideotrans](https://github.com/jianchang512/pyvideotrans); [NarratoAI](https://github.com/linyqh/NarratoAI)

### Inferences
- **Best fit for a Windows 11, headless, Claude Code/Codex setup:**
  - MoneyPrinterTurbo as a render engine, called through `cli.py` or the REST API.
  - HyperFrames or Remotion (through the OpenMontage or claude-faceless patterns) for custom educational visuals.
  - AutoClip or the AI-Youtube-Shorts-Generator `--mode local` CLI for turning lecture recordings into clips.
  
  All of these are MIT or Apache-2.0 except OpenMontage (AGPL-3.0). AGPL matters only if the pipeline is offered as a network service, but copying its code into the user's hub would pull AGPL obligations into that code.
- The path warning in MoneyPrinterTurbo ("avoid paths with spaces") is directly relevant here: the target notes folder has spaces in its name. Keep generator installs at a path such as `C:\mpt`.
- For a student making explainers, stock-footage generators (MoneyPrinterTurbo, ShortGPT, short-video-maker, PurffleShorts) produce exactly the "TTS over loosely related B-roll" format that policy sources flag as high-risk (see Q3). Code-driven visuals (Remotion, HyperFrames TSX/HTML diagrams, code walkthroughs, slides from his own notes) fit educational content better.
- short-video-maker is still worth reading or forking as the cleanest small reference design (REST + MCP, Kokoro + Whisper + Remotion), but it is archived, so don't depend on upstream fixes.
- Treat PurffleShorts with extra caution. It is young (June 2026) and its feature list is broad. The cluster of identical non-fork copies under throwaway-looking accounts resembles the repo-cloning pattern used for SEO spam or malware distribution. If evaluated at all, use only the upstream `Chamanrajragu` repo, read the code first, and never run a copy.
- MoneyPrinterTurbo's agent skill tells the agent not to ask for confirmation. If it is used inside the user's two-agent hub, that rule must be overridden so his approval gate stays in charge. Also disable Upload-Post publishing in it.

### Gaps
- No independent, side-by-side quality benchmark of these generators exists. Every "quality" comment I found is anecdotal or from SEO/affiliate review sites.
- I did not verify that each project actually runs headless on Windows 11. Claims come from READMEs; ViralCutter and MoneyPrinterTurbo document Windows explicitly.
- SamurAIGPT/Text-To-Video-AI showing only 9 stars looks inconsistent with its past visibility (it may have been recreated or moved). I could not resolve this.
- Licence and reputation of n8n "faceless" templates on n8n.io were not reviewed individually.
- I did not check the GitHub-API-reported star counts for OpenMontage (86k) and HyperFrames (97k) against outside traffic data.

## Q2. Which components are worth reusing, and which parts are risky?

### Takeaway
Reuse the well-maintained building blocks rather than whole "money printer" apps. Good candidates:
- faster-whisper or WhisperX for word timestamps
- Kokoro, Piper or Edge TTS for voice (or his own recorded voice)
- Remotion or HyperFrames for caption styling and explainer templates
- MoneyPrinterTurbo's Pexels/Pixabay search and subtitle code
- yt-dlp only for his own lecture videos
- clip-ranking prompts from AutoClip or OpenShorts

The risky parts are browser-automation or reverse-engineered uploaders, aggregator posting services that sit between him and the platforms, scraped Reddit or third-party content, and unlicensed music.

### Cited Findings
- **Transcription and caption timing**: faster-whisper (27,324 stars, MIT, last push 2026-11-25) and WhisperX (26,575 stars, BSD-2-Clause, word-level timestamps and diarization) are both actively maintained. — [faster-whisper](https://github.com/SYSTRAN/faster-whisper); [WhisperX](https://github.com/m-bain/whisperX)
- **Caption templates**: `remotion-dev/template-tiktok` "Generate[s] TikTok-style captions with Whisper.cpp" (313 stars, last push 2026-11-24). Remotion itself has 78,242 stars, and GitHub reports its licence as NOASSERTION (a custom licence). Remotion's official agent skills are in `remotion-dev/skills` (8,955 stars). — [template-tiktok](https://github.com/remotion-dev/template-tiktok); [Remotion](https://github.com/remotion-dev/remotion); [remotion skills](https://github.com/remotion-dev/skills)
- **HTML/GSAP rendering alternative**: HyperFrames (Apache-2.0) offers animated captions, a catalog of blocks and a CLI. — [HyperFrames](https://github.com/heygen-com/hyperframes)
- **TTS wrappers**:
  - edge-tts (12,745 stars, active): "Python library and CLI for Microsoft Edge's online text-to-speech", with SRT subtitle output. GitHub reports its licence as NOASSERTION. — [edge-tts](https://github.com/rany2/edge-tts)
  - Kokoro-82M (hexgrad/kokoro, Apache-2.0, last push 2025-08-06) and Kokoro-FastAPI (5,772 stars, Apache-2.0, active), which is an OpenAI-compatible Docker wrapper for CPU or GPU. — [kokoro](https://github.com/hexgrad/kokoro); [Kokoro-FastAPI](https://github.com/remsky/Kokoro-FastAPI)
  - Piper: the original `rhasspy/piper` is **archived**. Development continues in `OHF-Voice/piper1-gpl` (GPL-3.0, active). — [rhasspy/piper](https://github.com/rhasspy/piper); [piper1-gpl](https://github.com/OHF-Voice/piper1-gpl)
- **Footage search**: MoneyPrinterTurbo (Pexels, Pixabay, Coverr), OpenMontage (Archive.org, NASA, Wikimedia Commons, Pexels, Unsplash, Pixabay, with a "CLIP-searchable corpus") and PurffleShorts (per-scene search with candidate scoring) all implement stock search you could adapt. — [MoneyPrinterTurbo](https://github.com/harry0703/MoneyPrinterTurbo); [OpenMontage](https://github.com/OpenMontageInc/OpenMontage); [PurffleShorts](https://github.com/Chamanrajragu/purffle-shorts)
- **Compositing**: MoviePy (15,274 stars, MIT, last push 2026-08-26) underlies the older Python generators. — [MoviePy](https://github.com/Zulko/moviepy)
- **Downloading lectures**: yt-dlp (213,692 stars, Unlicense, active). — [yt-dlp](https://github.com/yt-dlp/yt-dlp)
- **Official-API YouTube uploading**:
  - agent-video-toolkit's `tools/youtube_upload.py` uses the YouTube Data API with OAuth Desktop credentials. — [docs](https://github.com/digitalsamba/agent-video-toolkit/blob/main/docs/youtube-upload.md)
  - `porjo/youtubeuploader` (Go, Apache-2.0, 899 stars, last push 2026-11-20) provides "Scripted uploads to Youtube". — [GitHub](https://github.com/porjo/youtubeuploader)
  - `tokland/youtube-upload` was last pushed 2024-04-25 (stale). — [GitHub](https://github.com/tokland/youtube-upload)
- **YouTube Data API facts (Dec 2026)**:
  - `videos.insert` now uses "the dedicated Video Uploads quota bucket", at "1 unit per call, with default limits of 100 uploads per day and 100 per minute per project". Required scopes include `youtube.upload`. — [videos.insert docs](https://developers.google.com/youtube/v3/docs/videos/insert)
  - The revision history records that upload cost dropped "from approximately 1600 units to approximately 100 units" on 2025-12-04, and that dedicated quota buckets arrived on 2026-06-01. — [Revision history](https://developers.google.com/youtube/v3/revision_history)
  - On 2026-11-02, videos from "unverified API projects are no longer restricted to private viewing mode". This reverses the July-2020 rule. If `privacyStatus` is unspecified, the video defaults to public. — [Revision history](https://developers.google.com/youtube/v3/revision_history)
  - Older guides still describe the private-lock, so sources conflict; the official revision history is the more authoritative one. — [codewords.ai blog](https://www.codewords.ai/blog/automatic-youtube-uploader.md)
  - A `containsSyntheticMedia` disclosure field was added to the API in an Oct 30, 2024 revision. — [Revision history](https://developers.google.com/youtube/v3/revision_history)
- **Instagram official publishing**: the Instagram Graph API content-publishing docs set a limit of 50 API-published posts per 24 hours, but another Meta reference page says 100. Containers expire after 24 hours, with at most 400 containers per rolling 24 hours. — [Content Publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing/); [content_publishing_limit](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/content_publishing_limit)
- **Risky uploaders**:
  - MoneyPrinterV2 uploads by driving a logged-in Firefox profile with Selenium. — [YouTube.py](https://github.com/FujiwaraChoki/MoneyPrinterV2/blob/main/src/classes/YouTube.py)
  - `makiisthenes/TiktokAutoUploader` (AGPL-3.0, 1,247 stars) uploads with "Requests not Selenium", meaning reverse-engineered web requests. — [GitHub](https://github.com/makiisthenes/TiktokAutoUploader)
  - `wkaisertexas/tiktok-uploader` (787 stars, last push 2026-02-12) is also unofficial. — [GitHub](https://github.com/wkaisertexas/tiktok-uploader)
- **Aggregator posting services**: MoneyPrinterTurbo, OpenShorts and PurffleShorts post through Upload-Post. MoneyPrinterV2 cross-posts through Post Bridge. — [MPT upload_post.py](https://github.com/harry0703/MoneyPrinterTurbo/blob/main/app/services/upload_post.py); [OpenShorts](https://github.com/mutonby/openshorts); [MPV2 PostBridge](https://github.com/FujiwaraChoki/MoneyPrinterV2/blob/main/docs/PostBridge.md)
- **Scraped or third-party content**: RedditVideoMakerBot (Reddit threads), PurffleShorts' "Reddit story over gameplay" with "Minecraft parkour, Subway Surfers" backgrounds, and its fake text-message formats. — [RedditVideoMakerBot](https://github.com/elebumm/RedditVideoMakerBot); [PurffleShorts](https://github.com/Chamanrajragu/purffle-shorts)
- **Music**:
  - YouTube requires disclosure when AI "Creates music that's the main focus of the video". — [YouTube Help](https://support.google.com/youtube/answer/14328491)
  - claude-faceless-shorts-creator says its bundled SFX and music were self-generated and catalogued. PurffleShorts generates sound effects "in code (nothing to license)". — [claude-faceless](https://github.com/hassancs91/claude-faceless-shorts-creator); [PurffleShorts](https://github.com/Chamanrajragu/purffle-shorts)
  - OpenMontage claims to find "royalty-free background music automatically". — [OpenMontage](https://github.com/OpenMontageInc/OpenMontage)
- **Sponsor and vendor lock-in**: MoneyPrinterTurbo's README promotes many API resellers. AI-Youtube-Shorts-Generator and Text-To-Video-AI default to or promote MuAPI. AutoClip asks for provider sponsorships. — [MPT](https://github.com/harry0703/MoneyPrinterTurbo); [AI-YT-Shorts-Gen](https://github.com/Anil-matcha/AI-Youtube-Shorts-Generator); [AutoClip](https://github.com/zhouxiaoka/autoclip)

### Inferences
- **Recommended reuse set for this user**:
  1. faster-whisper (or WhisperX) for word timestamps.
  2. Remotion (`template-tiktok` caption logic) or HyperFrames for captions and explainer scenes. Both have official agent skills that Claude Code and Codex can use.
  3. Kokoro-FastAPI or Piper locally for free TTS. Edge TTS is easy, but it depends on a Microsoft online endpoint that isn't a documented paid API, so treat it as possibly unstable. Better still, record his own voice; YouTube does not require disclosure for one's own voice, and his own voice also helps with originality.
  4. Pexels/Pixabay search code from MoneyPrinterTurbo, only as filler.
  5. A small official-API uploader (YouTube Data API v3 with OAuth Desktop client, like agent-video-toolkit's script), run only after his approval.
- Since 2026-11-02, a personal unverified Google Cloud project can upload public videos. That removes the main reason people used Selenium uploaders. A limit of 100 uploads/day per project is far more than one Short a day needs.
- Avoid aggregator services (Upload-Post, Post Bridge) if "official APIs only" is a hard rule. They add a third party holding tokens for his accounts and a paid tier. For Instagram, the official path is the Graph API, which needs a Business or Creator account.
- Do not reuse Reddit-scraping, gameplay-background or fake-chat formats. They are both a copyright risk and exactly the "reused" or "templated" content the platforms penalise.

### Gaps
- I did not confirm Remotion's current licence terms. GitHub shows NOASSERTION, and the custom licence may require a paid company licence above a team-size threshold; check remotion.dev/license.
- edge-tts's legal and terms-of-service status (unofficial use of Microsoft's Edge read-aloud service) was not confirmed from a primary source.
- LinkedIn's official Posts API for member video posts (the `w_member_social` scope) was not researched here; my search returned nothing on it.
- The Instagram per-24h publishing cap conflicts between Meta pages (50 vs 100).
- I could not confirm how OpenMontage's "royalty-free" music sourcing works or what licence terms apply.

## Q3. How have platforms reacted to mass-produced faceless AI shorts (2025–2026), and what keeps educational AI-assisted content safe?

### Takeaway
YouTube renamed "repetitious content" to "inauthentic content" on 15 July 2025, explicitly covering "AI-generated content made with generic or unoriginal templates giving the impression of mass production". Enforcement tightened in 2026: channel terminations, a viewer "AI slop" survey test, and reported channel-level pattern checks. Meta, the day before (14 July 2025), started cutting monetisation and reach for accounts that repost others' content. Neither platform bans AI assistance or faceless formats. What stays safe is materially varied videos with real educational value, the creator's own creative direction (ideally his own voice and his own notes), and honest AI disclosure where it is required.

### Cited Findings
- **YouTube YPP update, July 15, 2025**: a "minor update" clarifies that the policy covers content that is "repetitive or mass-produced". "We are also renaming this policy from 'repetitious content' to 'inauthentic content.'" The page says such content was already ineligible for monetisation. — [YouTube Help: YPP policies](https://support.google.com/youtube/answer/1311392)
- **What YouTube does not monetise**: "Similar or repetitive content with low educational value, commentary, narratives, or minimal variation across videos"; "Image slideshows, templated storylines, or scrolling text with minimal or no narrative, commentary, or educational value"; "AI-generated content made with generic or unoriginal templates giving the impression of mass production". — [YouTube Help](https://support.google.com/youtube/answer/1311392)
- **What YouTube allows**: a shared intro and outro, and series whose videos each have their own storyline. "The substance of each video should be materially varied and deliver creative, educational, or other value." Using AI to edit scripts or generate a background visual is acceptable as long as the "final product must still demonstrate your creative vision". Content "should be made for the enjoyment or education of viewers, rather than for the sole purpose of getting views." AI personas presenting as human experts on health, legal, finance or politics cannot be monetised. — [YouTube Help](https://support.google.com/youtube/answer/1311392)
- **YouTube altered/synthetic disclosure**:
  - Required for realistic content: making "a real person appear to say or do something they didn't do", altering real events or places, generating "a realistic scene that didn't actually occur", and AI music that is the main focus.
  - Not required: "using generative AI tools to create or improve a video outline, script, thumbnail, title", "Caption creation", and "Cloning one's own voice to create voice overs or dubs".
  - "Disclosing AI content alone won't limit a video's audience or impact its eligibility to earn money." Creators who consistently fail to disclose risk penalties, including removal from YPP.
  - YouTube auto-labels content using C2PA and its own detection. — [YouTube Help: disclosure](https://support.google.com/youtube/answer/14328491)
- **2026 enforcement, per TNW (15 Jun 2026)**:
  - In **January 2026** YouTube terminated 16 channels with 35M combined subscribers and 4.7B views under the inauthentic-content policy.
  - In **March 2026** it tested a mobile pop-up asking viewers to rate whether a video feels like "AI slop".
  - Monetisation can reportedly be removed channel-wide based on a pattern across the last 30 uploads. This is not a quoted YouTube statement.
  - Faceless creators who never used AI report collateral demonetisation. "Niche educational content" has reportedly held up better than broad-topic channels. — [The Next Web](https://thenextweb.com/news/youtube-ai-slop-crackdown-faceless-creators-collateral-damage)
- Secondary blogs repeat the same themes (high-risk formats: "AI-narrated image slideshows with no original commentary, TTS voiceover over stock footage with no editorial analysis"). Some of them misdate the rename to July 2026; the YouTube Help page dates it to July 15, 2025. — [ScaleLab](https://scalelab.com/en/why-youtube-is-cracking-down-on-ai-generated-content-in-2026); [faceless.my](https://faceless.my/youtube/youtube-inauthentic-content-policy-faceless-ai-2026/); contradicted on dating by [YouTube Help](https://support.google.com/youtube/answer/1311392)
- **Meta (Facebook), July 14, 2025**:
  - Targets accounts that repeatedly reuse others' content "without crediting them". Such accounts may "lose access to Facebook monetisation programmes for a period of time" and get "reduced distribution on everything that they share". Duplicate videos get reduced distribution, with links to the original being tested.
  - Original content "that you filmed or created" gets the most distribution. Adding creative editing, voiceover or commentary is fine, but "simply stitching together clips or adding your watermark does not qualify".
  - Meta also advises captions with no links and no more than five hashtags, and avoiding "super-short videos that offer viewers little value". — [Meta Creators blog](https://creators.facebook.com/blog/combating-unoriginal-content); [TechCrunch](https://techcrunch.com/2025/07/14/following-youtube-meta-announces-crackdown-on-unoriginal-facebook-content)
- **Instagram**: reach is reportedly limited for accounts that repeatedly post unoriginal photos or carousels without meaningful edits. This comes from trade press, not a Meta primary source. — [eMarketer](https://www.emarketer.com/content/instagram-s-algorithm-clamps-down-on-repurposed--unoriginal-photos-posts)

### Inferences
- **The user's plan (one Short a day from what he studies) is low-risk** if each video teaches a distinct concept from his own notes and lectures, is scripted or approved by him, and ideally uses his own recorded or cloned voice. Cloning your own voice needs no YouTube disclosure. Visuals should be his own diagrams, code or screen recordings rather than loosely related stock B-roll.
- **Avoid** reusing one visual template so rigidly that every video looks the same, generic stock-footage montages, AI "expert" personas, and reposting other people's lecture clips. Clip only his own recordings, or ones he has rights to.
- **Disclosure**:
  - Set YouTube's "AI use" attribute (or the API's `containsSyntheticMedia` field) honestly whenever realistic AI visuals or a non-own synthetic voice are used. It doesn't hurt reach.
  - A short "AI-assisted, written by me" line in the description is harmless.
  - The LinkedIn companion post adds a human, first-person learning narrative, which supports authenticity.
- The approval gate in his hub is also a policy safeguard. It documents human creative direction for each upload, which is what YouTube's "creative vision" test asks for.

### Gaps
- I found no primary YouTube statement confirming the January 2026 termination numbers, the "last 30 uploads" channel-level check, or how the viewer-survey test is weighted. These come from TNW and blogs.
- Instagram-specific originality rules for Reels in 2026 (beyond the 2025 trade-press reports) were not confirmed from Meta primary sources.
- LinkedIn's policies on AI-generated posts were not researched.
- Whether generic (non-cloned) TTS narration on its own triggers YouTube's disclosure label is not clearly stated on the help page; the page mentions labels for "non-music AI-generated audio" without a clear rule.

## Q4. Which multi-agent or orchestration examples for content (CrewAI, LangGraph, n8n, Claude Code/Codex) resemble a two-agent setup with human approval?

### Takeaway
The closest match to "agent A drafts, agent B reviews, human approves, then publish" is LangGraph's `social-media-agent`. It is MIT, active, has a human-in-the-loop Agent Inbox, and generates LinkedIn and Twitter posts. On the video side, the Claude Code/Codex-native repos already encode the "producer plus QA reviewer" split as skills: claude-faceless-shorts-creator (frame QA, cost gates), OpenMontage (stage-director skills, Backlot board) and agent-video-toolkit (`/publish` command). n8n templates exist but are mostly small hobby repos built around stock-footage generators.

### Cited Findings
- **langchain-ai/social-media-agent**: 3,082 stars, last push 2026-12-07, MIT. "An agent for sourcing, curating, and scheduling social media posts with human-in-the-loop". It takes a URL and generates Twitter and LinkedIn posts; it parses GitHub, Twitter and YouTube URLs; it uses an Agent Inbox for review. It needs the LangGraph CLI/server and a LangSmith key, and uses Arcade to schedule LinkedIn and Twitter posts. It can post as a person or as a LinkedIn organisation. — [GitHub](https://github.com/langchain-ai/social-media-agent)
- **Frameworks**: LangGraph has 45,965 stars (MIT, active) and CrewAI has 61,613 stars (MIT, active). The official `crewAI-examples` repo (6,169 stars) is now **archived** (last push 2026-04-20). — [LangGraph](https://github.com/langchain-ai/langgraph); [CrewAI](https://github.com/crewAIInc/crewAI); [crewAI-examples](https://github.com/crewAIInc/crewAI-examples)
- **n8n**: 213,419 stars, licence described as "Fair-code". Short-video workflow repos:
  - `gyoridavid/ai_agents_az` (3,956 stars; episode_7 uses the short-video-maker MCP/REST)
  - `mismai-li/n8n-youtube-to-shorts-workflow` (140 stars, last push 2026-05-11; long video to scheduled Shorts)
  - `Hritikraj8804/Autotube` (83 stars, last push 2025-12-16; topic to published Short)
  - `Yashvi-Vekariya/ai-youtube-shorts-automation` (39 stars) — [n8n](https://github.com/n8n-io/n8n); [ai_agents_az](https://github.com/gyoridavid/ai_agents_az); [mismai-li](https://github.com/mismai-li/n8n-youtube-to-shorts-workflow); [Autotube](https://github.com/Hritikraj8804/Autotube); [Yashvi-Vekariya](https://github.com/Yashvi-Vekariya/ai-youtube-shorts-automation)
- **Claude Code / Codex-native pipelines**:
  - claude-faceless-shorts-creator: five Claude Code skills, frame-by-frame QA, "state the cost before spending it", "your ear is the final gate". — [GitHub](https://github.com/hassancs91/claude-faceless-shorts-creator)
  - OpenMontage: pipeline selection, then manifest, then stage skill, then tools; works with Claude Code and Codex. — [GitHub](https://github.com/OpenMontageInc/OpenMontage)
  - agent-video-toolkit: `/setup`, `/video`, `/template` and `.claude/commands/publish.md`; Codex support documented. — [GitHub](https://github.com/digitalsamba/agent-video-toolkit)
  - HyperFrames skills for Claude Code and Codex. — [GitHub](https://github.com/heygen-com/hyperframes)
  - MoneyPrinterTurbo's SKILL.md for agents. — [SKILL.md](https://github.com/harry0703/MoneyPrinterTurbo/blob/main/docs/skill/SKILL.md)
  - AutoClip's MCP and skill (`uvx autoclip-mcp`). — [AutoClip](https://github.com/zhouxiaoka/autoclip)
  - PurffleShorts' "second AI pass reviews and tightens" the script, plus an MCP server. — [PurffleShorts](https://github.com/Chamanrajragu/purffle-shorts)
  - MoneyPrinterV2 ships `CLAUDE.md` and `AGENTS.md` files. — [repo tree](https://github.com/FujiwaraChoki/MoneyPrinterV2)

### Inferences
- **A practical design for the user's hub**:
  1. Claude Code acts as writer and director. It turns the day's study notes into a script and scene plan, then calls HyperFrames or Remotion skills or the MoneyPrinterTurbo CLI to render.
  2. Codex acts as reviewer and QA. It checks facts against his notes, runs caption and frame checks, writes the LinkedIn post, and writes the policy/disclosure checklist.
  3. The hub's approval UI is the human gate.
  4. A small official-API publisher runs only after approval: YouTube Data API OAuth, Instagram Graph API, and LinkedIn Posts API.
- `social-media-agent`'s approval-inbox flow is a good reference for the LinkedIn half, but it depends on LangSmith, LangGraph server and Arcade. Copying the pattern is probably lighter than adopting the stack.
- n8n is optional. The user already has an agent hub, so n8n would duplicate orchestration. Its value is mostly as a source of example workflows.

### Gaps
- I found no published, maintained example that pairs Claude Code and Codex specifically as writer and reviewer for video content. The repos above are single-agent, with QA steps or skills.
- CrewAI and LangGraph *video* pipelines (as opposed to text posts) with real traction were not found in this pass.
- n8n.io's official template gallery was not reviewed directly; only GitHub-hosted n8n workflow repos were checked.
