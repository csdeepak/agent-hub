# Automated Audio Design for Short-Form Educational Videos (Music, SFX, Mixing) — as of December 2026

Scope: tools, licences and techniques that let headless AI coding agents (Claude Code, OpenAI Codex CLI) on a Windows 11 laptop pick background music and sound effects for a 9:16 Short/Reel (15-60 s) and mix them under a voiceover, safely for monetised YouTube and Instagram. "RISK" marks anything that can cause copyright claims or demonetisation. "[OLD]" marks information dated before 2026 or not confirmed as current.

---

## 1. Royalty-free music sources, licences for monetised use, attribution and Content ID risk

### Takeaway
No free library guarantees zero Content ID claims, except YouTube's own Audio Library (and only on YouTube). Pixabay and Uppbeat have no music API at all. Jamendo's API is non-commercial without a paid quote, and Epidemic Sound's Partner API is sales-gated. A headless agent therefore can't legally bulk-fetch a free, monetisation-safe catalogue on demand. The practical design is a pre-downloaded, human-curated local library with a per-track licence manifest. Epidemic Sound (paid, safelisting covers YouTube and Instagram) or self-generated music fills the gaps.

### Cited Findings

**YouTube Audio Library (YouTube Studio only)**
- YouTube describes Audio Library music and SFX as "copyright-safe". It says downloaded copyright-safe tracks "won't be claimed by a rights holder through the Content ID system", and YPP creators can monetise videos that use them — [YouTube Help](https://support.google.com/youtube/answer/3376882?hl=en)
- The library is "found exclusively in YouTube Studio". Tracks download as MP3 after a "licensing confirmation prompt". There is no API or bulk-download route — [YouTube Help](https://support.google.com/youtube/answer/3376882?hl=en)
- Standard tracks need no attribution. Creative Commons tracks must be credited in the video description, even when a "Music in this video" panel appears. Studio has an "Attribution not required" filter — [YouTube Help](https://support.google.com/youtube/answer/3376882?hl=en)
- YouTube's help page doesn't address use outside YouTube. A third-party guide says the standard licence is restricted to YouTube, and that only CC-BY 4.0 tracks may be used elsewhere with attribution. **RISK:** cross-posting the same render to Instagram Reels may breach the standard licence (unverified against YouTube's own terms) — [licenseorg guide](https://licenseorg.com/guide/music-audio/youtube-audio-library)
- YouTube: "Only music and sound effects from the Audio Library are known to YouTube to be copyright-safe." YouTube is not responsible for other "royalty-free" sources — [YouTube Help](https://support.google.com/youtube/answer/3376882?hl=en)

**Pixabay Music / Sound Effects**
- The Pixabay Content License allows free use and modification with no attribution required. It prohibits selling or distributing content "on a standalone basis" (no creative effort applied). The summary page says nothing about Content ID — [Pixabay License Summary](https://pixabay.com/service/license-summary/)
- **The Pixabay API covers images and videos only.** Its docs don't mention music or SFX. They also require 24-hour caching, cap requests at 100 per 60 s per key, and disallow "automated bulk queries and systematic mass downloads". So an agent must use a manually downloaded Pixabay audio cache — [Pixabay API docs](https://pixabay.com/api/docs/)
- **RISK:** Pixabay lets anyone upload music, and "some contributors or their distributors may choose to register their tracks with Content ID". Claims can appear even under a valid Pixabay licence. Pixabay's licence certificate can be used to dispute them, but Pixabay has no Content ID integration (Pixabay FAQ as quoted by a competitor) — [Thematic vs Pixabay](https://hellothematic.com/thematic-vs-pixabay/); [Fox Music guide](https://www.foximusic.com/blog/content-id-safe-music-youtube-monetization-guide/)

**Uppbeat**
- The Uppbeat Basic License says users must not claim ownership of any content through YouTube's Content ID, even when it is synced with their own material — [Uppbeat Basic License](https://uppbeat.io/uppbeat-basic-license)

**ZapSplat (music and SFX)**
- Free ("basic") users must credit "ZapSplat" wherever reasonably possible — [ZapSplat Standard License](https://www.zapsplat.com/license-agreement)
- Monetised videos with ads are allowed — [ZapSplat FAQ](https://www.zapsplat.com/faq-category/license-and-usage/)
- Tracks marked with ZapSplat's YouTube-safe icon "will not generate a Content ID claim". Other tracks may be managed by other publishers and can be claimed. ZapSplat offers to help resolve claims — [ZapSplat YouTube-safe FAQ](https://www.zapsplat.com/youtube-safe-content-faq)

**Incompetech (Kevin MacLeod)**
- Tracks are CC BY 4.0. Credit format: title, "Kevin MacLeod (incompetech.com)", and a CC BY 4.0 licence notice. Paid no-attribution licences exist — [Incompetech FAQ](https://incompetech.com/music/royalty-free/faq.html)
- **RISK:** Incompetech has a page dedicated to Content ID claims. It advises adding the credit to the description before disputing and emailing help@incompetech.com if claims persist. The site footer reads 1997-2023 [OLD] — [Incompetech claims page](https://incompetech.com/music/royalty-free/contentid.html)
- MacLeod tracks have been claimed by third parties, not the creator. An older article describes MacLeod spending hours clearing erroneous claims [OLD] — [Fox Music](https://www.foximusic.com/blog/content-id-safe-music-youtube-monetization-guide/); [Daily Dot](https://dailydot.com/?p=41888)

**Jamendo**
- Jamendo API terms allow free use for non-commercial purposes only. Commercial use, which explicitly includes ad or affiliate revenue, needs a quote from licensing@jamendo.com. A monetised channel is commercial — [Jamendo API Terms](https://devportal.jamendo.com/api_terms_of_use)
- Jamendo Licensing sells separate one-off, single-project sync licences — [Jamendo Licensing support](https://support-licensing.jamendo.com/individual-licenses)
- Jamendo's help pages contradict each other on whether CC BY tracks allow commercial use, so check each track page — [Jamendo CC explained](https://support-artist.jamendo.com/creative-commons-explained)

**Epidemic Sound / Artlist (paid)**
- The Epidemic Sound Partner API is for apps that give users catalogue access. Partners are onboarded through sales (not self-serve), and a free developer tier offers full music and SFX catalogue access for prototyping — [Epidemic Sound developer docs](https://developers.epidemicsound.com/docs/); [Epidemic developers page](https://www.epidemicsound.com/business/developers/)
- Users with a paid Epidemic subscription connected through "ES Connect" get a commercial licence that allows monetising — [Epidemic developer docs](https://developers.epidemicsound.com/docs/)
- A safelisting API tells YouTube, Instagram, TikTok, Facebook, Twitch and others that the music is licensed. Licences can be expired per asset, after which newly published content is no longer considered licensed — [Epidemic Safelisting docs](https://developers.epidemicsound.com/docs/safelisting/)
- Artlist offers a "Music API" for integrating its catalogue into a platform (per a competitor's comparison page; terms not retrieved) — [Epidemic blog: Artlist vs Epidemic](https://www.epidemicsound.com/blog/artlist-vs-epidemic-sound/)

**Instagram (business vs personal accounts)**
- Meta's Sound Collection offers "over 14,000" royalty-free songs and sounds, safe for Reels and Stories, and usable commercially including in ads — [Instagram Help](https://help.instagram.com/ipad-app/402084904469945)
- Business profiles may lose the licensed popular-music library and keep only Sound Collection. The licensed library is for personal, non-commercial use. Sound Collection tracks are scoped to Meta platforms and don't carry over to YouTube or TikTok (secondary sources) — [Fox Music IG guide](https://www.foximusic.com/blog/?p=389); [Soundstripe](https://www.soundstripe.com/blogs/instagram-music-library)
- Sound Collection is used in the Instagram app (Reels camera → Audio). No API was found, so it can't be applied from a headless pipeline that uploads a finished MP4 — [Fox Music IG guide](https://www.foximusic.com/blog/?p=389)

**Content ID mechanics and channel-level policy**
- Content ID claims are generated automatically when an upload matches a reference file. They are separate from copyright strikes — [YouTube Help: Content ID claims](https://support.google.com/youtube/answer/6013276)
- Content ID matches audio fingerprints and doesn't check licence paperwork. A licence only helps in a dispute. One vendor reports 2,502,941,368 claims issued in 2025 (unverified figure) — [Fox Music](https://www.foximusic.com/blog/content-id-safe-music-youtube-monetization-guide/)
- **RISK (automation-specific):** YouTube renamed "repetitious content" to "inauthentic content" on 15 July 2025. It targets template-made videos "with little to no variation" or "easily replicable at scale", and monetisation can be removed channel-wide — [Plagiarism Today](https://www.plagiarismtoday.com/2025/07/08/youtube-targets-inauthentic-content/); [YouTube YPP policies](https://support.google.com/youtube/answer/1311392?hl=en)
- A July 2026 clarification lists three non-monetisable inauthentic types, including repetitive AI-generated videos. YouTube says using AI tools does not by itself disqualify a channel — [TechCrunch, 20 Jul 2026](https://techcrunch.com/2026/07/20/youtube-clarifies-policies-around-ai-slop-and-upsetting-videos/)

### Inferences
- Safest stack for a monetised educational channel: (1) for YouTube-only renders, YouTube Audio Library tracks filtered to "Attribution not required", downloaded manually into a local `music/` cache; (2) for renders posted to both YouTube and Instagram, Epidemic Sound (paid, safelisted on both) or self-generated music (section 2); (3) Pixabay, Incompetech and free ZapSplat only as fallbacks with known claim risk.
- Keep a machine-readable manifest per track (`source`, `url`, `licence`, `attribution_text`, `download_date`, `licence_certificate_path`, `youtube_only: bool`). The agent can then write description credits automatically and refuse YouTube-only tracks for Instagram renders.
- Because the "inauthentic content" policy targets template sameness, rotating music and SFX choices across videos (not one fixed bed and pop on every Short) is mildly protective. Original narration and script matter far more.

### Gaps
- Free Music Archive's current licence model and API status were not researched (no results retrieved).
- Uppbeat's free-tier credit-line requirement ("Music by [Artist] on Uppbeat…") was reported by a third-party guide only. No Uppbeat API was found.
- YouTube's own terms text on off-YouTube use of standard Audio Library tracks was not retrieved.
- Epidemic Sound and Artlist personal pricing, and whether a solo creator (not a platform) can use the Partner API, were not confirmed.
- Meta's current Sound Collection terms and any Reels loudness or music-detection documentation were not retrieved directly.

---

## 2. AI music generation: Suno, Udio, ElevenLabs Music, Stable Audio Open, MusicGen, ACE-Step

### Takeaway
As of December 2026, the cleanest option for a headless Windows pipeline is ACE-Step 1.5. It is MIT-licensed, runs locally (claimed <4 GB VRAM), ships Windows .bat launchers and a REST API, and its model card says outputs can be used commercially. MusicGen weights are non-commercial (CC-BY-NC 4.0). Stable Audio Open is commercial only under $1M revenue. Udio still has no downloads and only personal-use terms. Suno is usable commercially only on paid plans within monthly download caps, has no official API found, and is facing a second UMG/Sony lawsuit (September 2026) aimed at its new v6 models.

### Cited Findings

**Suno**
- Revised terms (last revised 10 August 2026, effective 3 September 2026): commercial rights apply only to songs downloaded through approved Suno channels on paid plans. Pro gets 20 downloads/month and Premier 60, with no rollover (Premier is uncapped from Suno Studio). Free-plan songs are owned by Suno and are non-commercial, and upgrading doesn't retroactively grant rights (competitor blog summarising Suno's terms) — [Mubert blog, Nov 2026](https://mubert.com/blog/suno-commercial-use-plans-downloads)
- Suno "assigns" its rights in output to the user but gives no warranty that copyright vests. Output "may not be unique across users". Users indemnify Suno and must not strip watermarks or fingerprints. Distribution guidance requires being exclusive holder of 100% of rights before monetising — [Mubert blog](https://mubert.com/blog/suno-commercial-use-plans-downloads)
- The US Copyright Office's January 2025 report said prompts alone don't make AI output protectable — [Mubert blog](https://mubert.com/blog/suno-commercial-use-plans-downloads)
- Suno's v6, v6-wild and v6-mini launched 9 September 2026 under licensing with WMG, BMG and Believe, and older models were retired. WMG settled with Suno in November 2025 — [Mubert blog](https://mubert.com/blog/suno-commercial-use-plans-downloads); [Colapietro Substack](https://jasoncolapietro.substack.com/p/the-suno-and-udio-settlements-explained)
- **RISK:** UMG and Sony filed a second suit against Suno on 18 September 2026 (federal court, Boston). It alleges v6 is "the fruit of the same poisoned tree" via knowledge distillation and that Suno copied 60,202 recordings, and seeks an injunction. Suno says v6 was trained from scratch without UMG/Sony data. The June 2024 suit is still ongoing — [Music Business Worldwide](https://www.musicbusinessworldwide.com/universal-and-sony-sue-suno-for-a-second-time-claiming-platforms-v6-models-are-the-fruit-of-the-same-poisoned-tree/); [Variety](https://au.variety.com/2026/music/news/sony-music-universal-music-sue-suno-label-backed-model-40495/); [Boston.com](https://www.boston.com/news/local-news/2026/09/27/major-record-labels-sue-cambridge-based-ai-platform-again/)
- Suno says commercially licensed songs can be used on YouTube and TikTok, but whether Content ID claims them depends on platform matching, not plan. Mubert's own checker found 23.7% of tracks checked in a 28-day window drew a rights-holder claim (vendor data, not Suno-specific) — [Mubert blog](https://mubert.com/blog/suno-commercial-use-plans-downloads)

**Udio**
- Udio settled with UMG (October 2025) and WMG (November 2025) and will relaunch as a licensed platform. It turned off downloads on 29 October 2025, with a brief 48-hour window to retrieve past creations — [Digital Music News](https://www.digitalmusicnews.com/2025/10/29/umg-udio-deal-everything-we-know/); [Yahoo/AP](https://www.yahoo.com/news/articles/ai-song-generator-udio-offers-132621881.html); [Decrypt](https://decrypt.co/349360/warner-music-moves-from-litigation-to-licensing-with-udio)
- Udio added deals with Merlin (January 2026) and Kobalt. The new subscription platform will be trained on licensed music, but no firm launch date had been disclosed in the coverage found — [CMU](https://completemusicupdate.com/ai-music-creation-platform-udio-signs-deal-with-indie-label-licensing-body-merlin/); [MBW Kobalt](https://www.musicbusinessworldwide.com/after-universal-warner-and-merlin-deals-now-udio-inks-licensing-agreement-with-kobalt); [DMN](https://www.digitalmusicnews.com/2025/11/20/will-udio-still-exist-in-2026/)
- Current Udio terms reportedly allow only personal, non-commercial use on every plan, with downloads barred. Pages claiming Udio Pro includes commercial rights describe pre-October 2025 terms [OLD] — [MusicWave comparison](https://www.musicwave.ai/blog/suno-vs-udio)

**ElevenLabs Music (API)**
- The Music Terms (last updated 9 October 2026) make media and commercial rights plan-dependent via a "Music Commercial Rights Table". Attribution may be required on some plans. Output must not be used to compile or contribute to a "Music Library" without written authorisation. The Music API is governed by the Music API Terms, which incorporate the Music Terms — [ElevenLabs Music Terms](https://elevenlabs.io/music-terms); [Model-specific terms](https://elevenlabs.io/eleven-music-model-specific-terms); [Music API terms](https://elevenlabs.io/music-api-terms)
- Under the archived pre-21 November 2025 terms, Free-plan users were barred from any commercial use of outputs [OLD] — [Archived Eleven Music v1 terms](https://elevenlabs.io/eleven-music-v1-terms-archived-nov-21-2025)

**ACE-Step 1.5 (open, local)**
- MIT licence, about 15.6k GitHub stars. Version 1.5 XL (4B DiT) models were announced 2 April 2026 — [GitHub ACE-Step-1.5](https://github.com/ace-step/ACE-Step-1.5)
- Windows: a portable package with pre-installed dependencies, or uv (`uv sync`), Python 3.11-3.12. Launch with `start_gradio_ui.bat` (port 7860) or `start_api_server.bat`. `uv run acestep-api` starts a REST API on port 8001, and a Python API and CLI wizard are documented. Backends: CUDA, ROCm, Intel XPU, Apple MPS, CPU — [GitHub](https://github.com/ace-step/ACE-Step-1.5)
- Runs locally on under 4 GB VRAM (per the paper). A 2B turbo model fits ≤6 GB VRAM with INT8 and CPU offload. XL needs ≥12 GB with offload or ≥20 GB without. Durations run from 10 s to 10 min, with lyrics in 50+ languages — [GitHub](https://github.com/ace-step/ACE-Step-1.5); [arXiv 2602.00744](https://arxiv.org/abs/2602.00744)
- Reported speed: under 2 s per full song on an A100 and under 10 s on an RTX 3090. Distillation to 4-8 steps gives a >100× speedup — [arXiv 2602.00744](https://arxiv.org/abs/2602.00744)
- The Hugging Face model card says generated music can be used commercially — [HF model card](https://huggingface.co/ACE-Step/acestep-v15-base/blob/main/README.md)
- The project claims training only on licensed, royalty-free, public-domain and synthetic data. AMD notes this claim is unverified — [AMD blog 2026](https://www.amd.com/en/blogs/2026/commercial-grade-ai-music-generation-on-amd-ryzen-ai-and-radeon-ace-step-1-5.html)
- The GitHub disclaimer warns that output could unintentionally infringe through stylistic similarity, and asks users to verify originality and disclose AI involvement — [GitHub](https://github.com/ace-step/ACE-Step-1.5)

**Stable Audio Open 1.0 / Small (Stability AI)**
- Current model cards point to the Stability AI Community License: free non-commercial use, and commercial use for individuals or organisations under US$1M annual revenue. Launch-era (June 2024) coverage described a non-commercial-only licence [OLD], so sources conflict by date — [HF Stable Audio Open 1.0](https://huggingface.co/stabilityai/stable-audio-open-1.0); [HF Stable Audio Open Small](https://huggingface.co/stabilityai/stable-audio-open-small); [VentureBeat 2024](https://venturebeat.com/ai/stability-ai-debuts-new-stable-audio-open-for-sound-design)
- Stable Audio Open was positioned for sound design (short samples and SFX) rather than full songs — [VentureBeat](https://venturebeat.com/ai/stability-ai-debuts-new-stable-audio-open-for-sound-design); [Stability research note](https://stability.ai/news/stable-audio-open-research-paper)

**Meta MusicGen / AudioCraft**
- AudioCraft code is MIT, but model weights (MusicGen, AudioGen, etc.) are CC-BY-NC 4.0. **RISK:** using MusicGen output in monetised videos falls under a non-commercial weights licence. The repo has about 24.0k stars and requires Python 3.9, PyTorch 2.1.0, and ffmpeg — [GitHub audiocraft](https://github.com/facebookresearch/audiocraft)

### Inferences
- For an automated, monetised pipeline, ACE-Step 1.5 (instrumental mode, 15-60 s beds) has the best licence and Windows story. Suno requires a manual web download within a cap, with live litigation risk, and Udio is unusable commercially.
- An `acestep` skill ("Use ACE-Step API to generate music…") is already installed in this Claude Code environment (observed in this session's skill list). That suggests the user may already have an ACE-Step setup the agent can call.
- AI-generated beds are not guaranteed free of Content ID claims. Third parties can register similar-sounding output, and Suno's own terms say output "may not be unique". Never register AI beds in Content ID yourself, and keep generation logs (prompt, seed, model version) as dispute evidence.
- On a laptop GPU with 6-8 GB VRAM, use the ACE-Step 2B turbo model with INT8 and offload. The XL models are impractical below 12 GB.

### Gaps
- No official public Suno API was found. Third-party "Suno API" wrappers were not researched, and their ToS compliance is doubtful.
- Udio relaunch status as of December 2026 was not confirmed.
- ElevenLabs Music's current Free versus paid commercial-rights table values were not retrieved.
- YuE, DiffRhythm, SongGeneration and other open music models were not researched.
- MusicGen per-size VRAM figures were not found on the repo page.
- Stability's licence text itself (stability.ai/license) was not fetched.

---

## 3. Choosing the right track automatically: tagging, text-to-music matching, energy matching, beat detection

### Takeaway
Use CLAP audio-text embeddings (LAION `larger_clap_music`, listed as Apache-2.0) to rank a local music library against a mood prompt derived from the script. Use Beat This! (CPJKU, CLI `beat_this`) or madmom for beat and downbeat times so cuts and caption pops land on beats. Essentia's pretrained mood and genre models are a licence trap: their weights are CC BY-NC(-SA/-ND) unless you buy a proprietary licence.

### Cited Findings
- `laion/larger_clap_music` and `larger_clap_music_and_speech` are listed as Apache-2.0 on third-party and Hugging Face pages. The official model-card licence text was not retrieved directly — [Mixpeek listing](https://mixpeek.com/model/laion/larger_clap_music); [HF larger_clap_music](https://huggingface.co/laion/larger_clap_music/tree/main); [LAION-AI/CLAP GitHub](https://github.com/LAION-AI/CLAP)
- Essentia's pretrained models: the models page says MTG models are CC BY-NC-SA 4.0 (proprietary licence on request), while the licensing page says CC BY-NC-ND 4.0, so the two conflict. The models LICENSE file adds upstream terms (VGGish/YAMNet Apache-2.0, MusiCNN/VGG ISC, TempoCNN AGPL-3.0) — [Essentia models](https://essentia.upf.edu/models.html); [Essentia licensing](https://essentia.upf.edu/licensing_information.html); [Essentia models LICENSE](https://essentia.upf.edu/models/LICENSE)
- Beat This! (ISMIR 2024) is an accurate beat tracker without DBN post-processing. It installs a `beat_this` CLI plus a Python API, with optional `--dbn` post-processing via madmom — [PyPI beat-this](https://pypi.org/project/beat-this/); [README](https://raw.githubusercontent.com/CPJKU/beat_this/main/README.md); [paper](https://arxiv.org/html/2407.21658v1)
- madmom on PyPI is outdated (supports only Python<3.10 and numpy<1.20). Beat This! recommends installing madmom from the CPJKU GitHub fork — [PyPI beat-this](https://pypi.org/project/beat-this/)
- Benchmarks conflict. On the GlobalTap crowdsourced benchmark, paired tests favoured madmom on all five metrics. On SMC, Beat This! reaches F=0.627 peak-picking versus 0.642 for madmom DBN with a per-track tempo — [GlobalTap arXiv 2611.11137](https://arxiv.org/pdf/2611.11137); [SMC analysis arXiv 2605.12287](https://arxiv.org/html/2605.12287)
- No 2025-2026 accuracy numbers were found for `librosa.beat.beat_track`. It is described only as easier to use — [Best-of-web madmom page](https://best-of-web.builder.io/library/CPJKU/madmom)

### Inferences
- Suggested auto-selection loop:
  1. Have the LLM agent turn the script into 2-3 music prompts (e.g. "calm curious lo-fi piano, 85 BPM, no vocals" for explainers, "upbeat bright pluck synth, 120 BPM" for list or fast-fact videos).
  2. Embed the prompts with the CLAP text tower and compare against pre-computed CLAP audio embeddings of every cached track (cosine similarity).
  3. Filter by manifest licence (YouTube-only flag, attribution) and by duration ≥ video length.
  4. Pick the top match that wasn't used in the last N videos (anti-repetition).
- Energy matching without NC models: compute RMS or loudness curves and onset density with librosa, plus tempo from Beat This!. Map script segments (hook, explanation, payoff) to the track section with matching energy, and start the music at a downbeat so the hook lands on a strong beat.
- Beat-synced editing: export Beat This! beat and downbeat timestamps to JSON. The caption and cut generator (likely Remotion or ffmpeg, covered by other researchers) can then snap cut points and caption pop-ins to the nearest beat within ±80 ms.
- Using Essentia's NC-licensed models to tag a library for a monetised channel is a grey area. Prefer CLAP (Apache-2.0) and DSP features.

### Gaps
- Essentia's Windows pip-wheel support was not verified (historically Linux/macOS-focused; may need WSL).
- CLAP inference speed on laptop CPU or GPU was not measured or sourced.
- No turnkey open-source "script mood → music pick" tool was found. This would be custom glue code.
- The "All-In-One" music structure analyser (allin1) and similar segmentation tools were not researched.

---

## 4. Sound effects: libraries, APIs, licences, AI generation and automatic placement

### Takeaway
For short-form "pops, whooshes, clicks, risers, dings", build a small, fixed, CC0-first local kit: Kenney (CC0 UI and interface sounds), Freesound filtered to CC0 via its API, and the Sonniss GDC bundles (royalty-free, no attribution on past bundles). Top it up with ElevenLabs SFX generation (API or official MCP, paid plan for commercial safety). Avoid BBC Sound Effects (RemArc: non-commercial). Placement should be driven by word-level timestamps and the caption and transition timeline, not by an off-the-shelf tool. None was found.

### Cited Findings

**Freesound API**
- Original-quality downloads require OAuth2. A token or API key from https://freesound.org/apiv2/apply suffices for search and previews — [Freesound API overview](https://www.freesound.org/docs/api/overview.html); [Authentication docs](https://freesound.org/docs/api/authentication.html)
- Licence filtering uses Solr syntax, e.g. `filter=license:"Creative Commons 0" duration:[0 TO 2]`. The official Python client is `mtg/freesound-python` — [freesound-python](https://github.com/mtg/freesound-python)
- The API limits full-quality downloads to 500 sounds/day (forum post, 2024) [OLD] — [Freesound API group](https://groups.google.com/g/freesound-api/c/8qQyjHQ8H4g)
- Filtering to CC0 hides CC BY results. NonCommercial and Sampling+ licences are not free-cultural and must be excluded for monetised use — [Freesound API group](https://groups.google.com/g/freesound-api)

**Other libraries**
- Kenney "Interface Sounds" (100 OGG files, released 2020) and "UI Audio" (50 files) are CC0, and credit is not mandatory — [Kenney Interface Sounds](https://kenney.nl/assets/interface-sounds); [Kenney UI Audio](https://www.kenney.nl/assets/ui-audio); [OpenGameArt](https://opengameart.org/content/interface-sounds)
- Sonniss GDC 2026 bundle: a free download of 347+ WAV files (7.47 GB), royalty-free — [Rekkerd](https://rekkerd.org/sonniss-releases-gdc-2026-game-audio-bundle/); [Bedroom Producers Blog](https://bedroomproducersblog.com/2026/03/16/sonniss-gdc-2026-bundle/)
- Earlier bundles needed no attribution for commercial use, and the 2024 bundle could not be used to train AI. The 2026 licence text was not retrieved [OLD for 2026 terms] — [BPB 2019](https://bedroomproducersblog.com/2019/03/27/sonniss-gdc-2019-audio-bundle/); [BPB 2024](https://bedroomproducersblog.com/2024/06/27/sonniss-gdc-2024/)
- **RISK:** BBC Sound Effects (RemArc licence) allows personal, educational and research use only, not commercial. Commercial licences go through Pro Sound Effects — [Mixmag](https://mixmag.net/read/bbc-sound-effect-archive-free-audio-samples-news); [CineD](https://www.cined.com/bbc-gives-away-16000-sound-effects-for-free/); [CDM](https://cdm.link/bbc-gives-away-16k-wav-sound-effects-disallows-using/)
- ZapSplat free tier requires a "ZapSplat" credit (see section 1) — [ZapSplat License](https://www.zapsplat.com/license-agreement)
- Pixabay SFX are under the Pixabay Content License, but there is no API for audio (see section 1) — [Pixabay API docs](https://pixabay.com/api/docs/)
- Mixkit has separate "Sound Effects Free License" and "Stock Music Free License" documents. Their terms could not be extracted — [Mixkit licence page](https://mixkit.co/license/)

**AI SFX generation**
- ElevenLabs SFX: `eleven_text_to_sound_v2` is the default but is deprecated, with removal on 1 March 2027. `eleven_text_to_sound_v3` follows multi-part prompts better — [ElevenLabs SFX docs](https://elevenlabs.io/docs/overview/capabilities/sound-effects)
- Durations run 0.1-30 s, with a looping option. Output is MP3, or 48 kHz WAV for non-looping effects. Cost is 40 credits per second when duration is specified — [ElevenLabs SFX docs](https://elevenlabs.io/docs/overview/capabilities/sound-effects)
- The official ElevenLabs MCP server exposes `text_to_sound_effects` (duration, format, loop options) — [Glama listing](https://glama.ai/mcp/servers/elevenlabs/elevenlabs-mcp/tools/text_to_sound_effects); [Docker MCP catalogue](https://hub.docker.com/mcp/server/elevenlabs/overview)
- A third-party SFX MCP notes that Free-plan ElevenLabs files are non-commercial, which implies commercial use needs a paid plan (secondary) — [mcp-sfxgen](https://lobehub.com/mcp/zavora-ai-mcp-sfxgen)
- MMAudio (video-to-audio Foley): code is MIT, with checkpoints on Hugging Face. The checkpoint licence was not confirmed — [MMAudio GitHub](https://github.com/hkchengrex/MMAudio)
- **RISK:** HunyuanVideo-Foley (text and video to audio, released 28 August 2025) uses the Tencent Hunyuan Community License, which excludes the EU, UK and South Korea. Replicate lists it as research/non-commercial — [GitHub](https://github.com/Tencent-Hunyuan/HunyuanVideo-Foley); [HF NOTICE](https://huggingface.co/tencent/HunyuanVideo-Foley/blob/main/NOTICE); [Replicate](https://replicate.com/tencent/hunyuanvideo-foley)
- Stable Audio Open is aimed at sound design and SFX and is commercial only under US$1M revenue (section 2) — [HF Stable Audio Open 1.0](https://huggingface.co/stabilityai/stable-audio-open-1.0)

### Inferences
- Generating "pop/whoosh/ding" per video adds cost and variance for no benefit. Better to curate about 30-60 SFX once (5-10 per category: pop, soft click, whoosh-short, whoosh-long, riser 1-2 s, ding/chime, error buzz, swoosh-up) as normalised 48 kHz WAVs with a manifest (category, licence, source URL, peak/LUFS). Use AI SFX only to fill gaps.
- Automatic placement rules, keyed off the caption timeline:
  - **Caption pop:** a quiet pop or click at each new caption block's on-screen time, not every word. Cap at roughly 1 per 1.5-2 s to avoid fatigue.
  - **Emphasis words:** words the LLM tags in the script (numbers, key terms) get a ding or "boop" at the word's ASR start timestamp minus about 20-30 ms.
  - **Transitions or scene cuts:** a whoosh centred on the cut (start about 150-250 ms before).
  - **Hook or reveal:** a 1-2 s riser ending exactly at the reveal frame.
  - Implement with ffmpeg `adelay` per SFX instance and then `amix`, or by summing in numpy/pydub before the final ffmpeg mux.
- Randomly choose among 3-5 variants per category, with small gain (±2 dB) and pitch variation, to reduce sameness. That helps both viewer fatigue and the "template" signal.

### Gaps
- No open-source tool was found that places SFX from caption or word timestamps automatically. Remotion-, CapCut- or Submagic-style features were not researched here.
- Licence text for Mixkit SFX and music, Sonniss 2026 bundle terms, and the MMAudio checkpoint licence were not retrieved.
- ElevenLabs' explicit SFX commercial-rights wording by plan was not found on the docs page.
- AudioLDM/AudioLDM2 and TangoFlux licences were not researched.
- Freesound's current (2026) API download limits were not confirmed.

---

## 5. Automatic mixing, loudness targets, ducking, and voice clean-up

### Takeaway
Everything can be done in one ffmpeg filtergraph on Windows: clean the voice (DeepFilterNet CLI or ffmpeg `arnndn`), duck the music with `sidechaincompress` keyed by the voice, add SFX with `adelay`, sum with `amix`, then normalise once at the end to about -14 LUFS integrated / -1 dBTP with two-pass `loudnorm`. YouTube's -14 LUFS reference is widely cited. Instagram publishes no target, so -14 LUFS is a convention, not a spec. Auphonic is a paid cloud alternative (2 free hours/month). Adobe Podcast Enhance has no public API and unclear commercial terms.

### Cited Findings
- **Ducking:** an ffmpeg cookbook recipe uses `sidechaincompress` with the voice as sidechain (threshold=0.02, ratio=4, attack=200, release=1000), then mixes the voice back with `amix`. It was tested with ffmpeg 6.1 — [FFmpeg cookbook: audio ducking](https://ffmpeg-cookbook.pages.dev/en/articles/audio-ducking/); [ffmpeg-user list](https://ffmpeg.org/pipermail/ffmpeg-user/2018-August/040933.html)
- **Loudness:** YouTube normalises to about -14 LUFS, and guides suggest a true-peak ceiling near -1 dBTP. Sources conflict on whether YouTube boosts quiet uploads: some say it only turns loud ones down, Sweetwater suggests quieter ones are raised — [DEV loudnorm guide](https://dev.to/javidjamae/ffmpeg-loudnorm-filter-ebu-r128-loudness-normalization-guide-15d4); [Sweetwater](https://www.sweetwater.com/insync/how-to-master-audio-for-youtube/); [Forasoft 2026 LUFS targets](https://www.forasoft.com/learn/audio-for-video/articles-audio/lufs-targets-per-platform-2026)
- No official Instagram Reels or TikTok loudness target was found. -14 LUFS for short-form is a convention — [Forasoft](https://www.forasoft.com/learn/audio-for-video/articles-audio/lufs-targets-per-platform-2026); [OpenClip](https://openclip.app/learn/audio-normalization)
- Two-pass `loudnorm` (measure, then apply measured values) is recommended. Re-running loudnorm on already-normalised audio compresses dynamics further, so normalise once after ducking — [DEV two-pass guide](https://dev.to/masonwritescode/two-pass-loudness-normalization-with-ffmpeg-loudnorm-the-right-way-1nm3)
- **DeepFilterNet:** supports Linux, macOS and Windows via a prebuilt `deep-filter` binary on the releases page. That binary accepts only 48 kHz WAV. A `deepfilternet-slim` Python wheel bundles the DFN3 model, including Windows AMD64 — [DeepFilterNet GitHub](https://github.com/rikorose/deepfilternet); [README](https://raw.githubusercontent.com/Rikorose/DeepFilterNet/main/README.md); [PyPI deepfilternet-slim](https://pypi.org/project/deepfilternet-slim/)
- **RNNoise in ffmpeg:** the `arnndn` filter loads RNNoise-format model files (it checks a "rnnoise-nu model file version" header) — [ffmpeg af_arnndn source](https://ffmpeg.org/doxygen/8.0/af__arnndn_8c_source.html)
- A third-party package lists the commonly used model files as bd, cb, lq, mp, sh (unverified as the standard set) — [PyPI vidtoolz-rnnn](https://pypi.org/project/vidtoolz-rnnn/)
- **Auphonic:** free for 2 hours of processed audio per month. Paid plans are sold by hours, e.g. "Auphonic S" at 9 h/month — [Auphonic pricing](https://auphonic.com/pricing); [Pricing FAQ](https://auphonic.com/help/web/pricing_faq.html)
- **Adobe Podcast Enhance Speech:** an Adobe representative said in February 2025 that there were no public APIs [OLD]. Adobe Podcast Premium stopped being sold standalone to new members from 30 August 2026 and is being folded into Firefly — [Adobe community, Feb 2025](https://community.adobe.com/t5/adobe-podcast-discussions/podcast-api-to-clean-audio-using-ai/m-p/15176775); [Adobe Podcast plan-change FAQ](https://helpx.adobe.com/podcast/adobe-podcast-premium-plan-change-faq.html)
- A September 2026 community question on commercial use of Enhance Speech output had no answer. Product-specific terms override Adobe's General Terms — [Adobe community, Sep 2026](https://community.adobe.com/questions-514/request-for-clarification-regarding-the-use-of-adobe-podcast-enhance-speech-processed-audio-for-ai-voice-model-training-1639827); [Adobe General Terms](https://www.adobe.com/go/terms/)

### Inferences
- Reference ffmpeg graph (untested; adjust gains by ear). Inputs: 0 = cleaned voice 48k WAV, 1 = music bed, 2..n = SFX. Get the fade-out start time from `ffprobe` on the voice duration:
  ```
  ffmpeg -i voice_clean.wav -i music.wav -i pop.wav -i whoosh.wav -filter_complex ^
  "[0:a]aformat=sample_rates=48000:channel_layouts=stereo,asplit=2[vo][key];^
   [1:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=-16dB,afade=t=in:d=0.4,afade=t=out:st=27.5:d=1.5[bed];^
   [bed][key]sidechaincompress=threshold=0.03:ratio=8:attack=15:release=350:makeup=1[duck];^
   [2:a]adelay=1200|1200,volume=-8dB[s1];[3:a]adelay=6350|6350,volume=-10dB[s2];^
   [vo][duck][s1][s2]amix=inputs=4:duration=first:normalize=0,^
   loudnorm=I=-14:TP=-1.0:LRA=11:measured_I=...:measured_TP=...:measured_LRA=...:measured_thresh=...:offset=...:linear=true[out]" ^
  -map "[out]" -c:a pcm_s16le mix.wav
  ```
  - Pass 1: run with `loudnorm=I=-14:TP=-1:LRA=11:print_format=json` and `-f null -` to get the measured values.
  - `^` is cmd line-continuation. In PowerShell use a backtick, or have the agent write the graph to a `-filter_complex_script` file, which avoids Windows quoting problems entirely.
  - `amix normalize=0` stops amix from silently lowering every input. Check it exists in the installed ffmpeg build (recent builds have it).
- The cookbook's attack=200 ms lets the first syllable of each phrase poke through the music. For voiceover ducking, 10-30 ms attack and 300-500 ms release usually sound more natural, but that is a tuning judgement, not sourced.
- Aim for the music bed about 15-20 dB under the voice during speech (judgement, not sourced). Optionally add a gentle high-pass on the music (`highpass=f=120`) and a presence cut (2-4 kHz, `equalizer=f=3000:t=q:w=1:g=-3`) so narration stays intelligible on phone speakers.
- Voice clean-up order: denoise (DeepFilterNet, 48 kHz WAV), then `highpass=f=80`, gentle compression (`acompressor`) and de-essing, then the mix, then a final single loudnorm. Do not loudnorm the voice separately and then again on the mix.
- pydub is convenient for placing SFX in Python, but it shells out to ffmpeg anyway. A single ffmpeg graph is simpler to make deterministic and log for an agent.

### Gaps
- No official YouTube Shorts-specific or Instagram Reels loudness documentation was found.
- pydub's maintenance status and Python 3.13 compatibility (removal of `audioop`) were not researched or sourced.
- Auphonic API-specific limits and current US$ prices were not confirmed (third-party figures conflict).
- No DeepFilterNet versus RNNoise quality comparison on laptop-mic voice was found.
- Adobe Firefly/Podcast commercial terms for Enhance output were not found.

---

## 6. MCP servers and CLI tools for audio

### Takeaway
The useful MCP integrations are ElevenLabs' official MCP (`text_to_sound_effects`, plus TTS and music) and two community Freesound MCPs. The many ffmpeg MCPs are mostly hobby projects (one is explicitly "exploration only"). Because Claude Code and Codex CLI can already run `ffmpeg`, `ffprobe`, `beat_this`, `deep-filter` and `acestep-api` directly from the shell, plain CLI tools plus a small Python glue script are the more robust headless choice on Windows.

### Cited Findings
- **ElevenLabs official MCP:** exposes text-to-speech, voice cloning, audio processing and `text_to_sound_effects` (customisable duration, format, looping; saves files locally). It is listed in the Docker MCP catalogue — [Glama](https://glama.ai/mcp/servers/elevenlabs/elevenlabs-mcp/tools/text_to_sound_effects); [Docker Hub MCP](https://hub.docker.com/mcp/server/elevenlabs/overview)
- **Freesound MCPs (community):**
  - `mushan-bit/freesound-mcp`: a Node stdio server with keyword search (max-duration and licence filters) and download by sound ID. Downloads default to "lq" preview quality, saved to `~/.freesound-mcp/downloads`, and it needs `FREESOUND_API_KEY` — [mcpservers.org](https://mcpservers.org/servers/mushan-bit/freesound-mcp)
  - `johnkimdw/freesound-mcp-server`: a Python (uv/Docker) server with a `search_sounds` tool only — [mcpservers.org](https://mcpservers.org/servers/johnkimdw/freesound-mcp-server)
- **ffmpeg MCPs:**
  - `video-dev/ffmpeg-mcp-comp` is marked "EXPLORATION ONLY - NOT FOR PRODUCTION USE" — [GitHub](https://www.github.com/video-dev/ffmpeg-mcp-comp)
  - npm `ffmpeg-mcp-server` bundles an ffmpeg binary, includes silence removal and a raw-command tool — [Socket](https://socket.dev/npm/package/ffmpeg-mcp-server)
  - `@ash_j1997/ffmpeg-mcp-server` (npx) — [Socket](https://socket.dev/npm/package/@ash_j1997/ffmpeg-mcp-server)
  - `yubraaj11/ffmpeg-mcp` (FastMCP) — [mcpservers.org](https://mcpservers.org/id/servers/yubraaj11/ffmpeg-mcp)
  - PyPI `mcp-ffmpeg` (queue with parallel workers) — [PyPI](https://pypi.org/project/mcp-ffmpeg/)
- **CLI tools usable headless on Windows:**
  - `beat_this` (beat/downbeat CLI) — [PyPI beat-this](https://pypi.org/project/beat-this/)
  - `deep-filter` (DeepFilterNet binary) — [DeepFilterNet GitHub](https://github.com/rikorose/deepfilternet)
  - ACE-Step `start_api_server.bat` / `uv run acestep-api` (REST on :8001) — [ACE-Step GitHub](https://github.com/ace-step/ACE-Step-1.5)
  - Freesound REST plus the `freesound-python` client — [freesound-python](https://github.com/mtg/freesound-python)

### Inferences
- Recommended tooling for the agent:
  1. `ffmpeg`/`ffprobe` on PATH, driven by a Python `mix.py` that takes a JSON "audio plan" (music file and offset, duck settings, list of {sfx, time, gain}) and writes a `-filter_complex_script`.
  2. A local `audio_library/` with `manifest.json` (licence metadata) and pre-computed CLAP embeddings.
  3. Optional ElevenLabs MCP for one-off SFX, and the ACE-Step local API for music beds.

  This keeps the run deterministic, logs every licence decision, and avoids depending on unmaintained MCP servers.
- If an MCP is used for Freesound, make sure it downloads originals (OAuth2) rather than "lq" previews, and filters to CC0 or CC BY only. Previews are low-bitrate MP3s.

### Gaps
- GitHub stars, last-release dates and Windows compatibility of the community Freesound and ffmpeg MCP servers were not verified.
- No MCP server for Epidemic Sound, Pixabay audio, YouTube Audio Library or Auphonic was found (none searched specifically for Auphonic or Epidemic).
