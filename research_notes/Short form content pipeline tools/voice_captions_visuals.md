# Voiceover (TTS), Captions and Visual Assets for a Headless 9:16 Short-Form Pipeline (Windows 11, student budget, 1 video/day)

Research date: 8 December 2026. Most sources are dated 2025-2026; older items are marked. Many figures come from third-party roundups or aggregator price trackers. Where only a secondary source was found, that is stated. Nothing here is legal advice. The creator should check licence files on the day of adoption.

Working assumption used in the inferences (mine, not sourced): a 45-60 s narrated Short is about 120-150 words, or about 700-900 characters. Thirty videos a month is therefore about 20,000-30,000 characters, or about 25-30 minutes of audio.

---

## 1. Open-source and local TTS (quality, languages incl. Kannada/Hindi, voice cloning, CPU vs GPU on Windows, licence for monetised use)

### Takeaway
For monetised use, the safest local default is **Kokoro-82M**: code and weights are Apache-2.0, 8 languages including Hindi, fast on CPU, but preset voices only, with no cloning. To clone his own voice under permissive terms, the candidates are **Qwen3-TTS** (Apache-2.0, 10 languages, no Indian languages), **Chatterbox Multilingual** (MIT, includes Hindi, but retired in August 2026 and output is watermarked) and **OpenVoice V2** (MIT). For **Kannada**, AI4Bharat's **Indic Parler-TTS** and **IndicF5** are the only credible open options found, but their licence listings conflict and IndicF5 is gated. **XTTS-v2, F5-TTS, Fish Audio S2 and VibeVoice must not be used for monetised output** (non-commercial or research-only terms). edge-tts is a terms-of-service grey area.

### Cited Findings

**Kokoro-82M (hexgrad)**
- Weights are Apache-2.0, and the card says they "can be deployed anywhere" in production or personal projects. v1.0 (Jan 2025) has 8 languages and 54 voices. Its training table includes CC BY sources such as SIWIS, so attribution obligations on training data differ from Apache terms. — [Hugging Face model card](https://huggingface.co/hexgrad/Kokoro-82M)
- Apache-2.0 for code and weights. 82M parameters. 8 languages including Hindi. **No voice cloning (preset voices only).** v1.0 released 27 Jan 2025. — [Cekura, "10 Best Open Source TTS Models in 2026 (License-Checked)", 20 Nov 2026](https://www.cekura.ai/blogs/open-source-tts)
- Named as the typical pick for commercial projects. It scored 1064 on the Artificial Analysis leaderboard in November 2026, tied with NVIDIA Magpie TTS Multilingual (per search-result summary of 2026 roundups). — [Cartesia](https://www.cartesia.ai/learn/open-source-tts); [Cekura](https://www.cekura.ai/blogs/open-source-tts)
- CPU speed: one CPU-only benchmark (July 2026, hardware not stated) measured Kokoro-82M ONNX at a mean real-time factor of 0.6415, about 1.6x faster than real time, and the PyTorch build at 0.6649. Supertonic-3 (2-step) was fastest at 0.1211. — [gauravvij benchmark report](https://raw.githubusercontent.com/gauravvij/kokoro-tts-vs-supertonic-3-tts/main/results/benchmark_report.md)
- Kokoro-FastAPI reports about 3.5 s of CPU latency for 200 tokens on an older i7, and under 1 s on an M3 Pro. Its GPU real-time multiples (35x-100x) were measured on Windows 11 under WSL2. — [Kokoro-FastAPI](https://github.com/skyiron/Kokoro-FastAPI-TTS)
- Windows GPU without CUDA: pykokoro lists a DirectML provider for Windows GPUs. A .NET package, KokoroSharp.GPU.Windows, also exists. — [pykokoro](https://github.com/holgern/pykokoro); [NuGet KokoroSharp.GPU.Windows](https://www.nuget.org/packages/KokoroSharp.GPU.Windows/)

**Chatterbox (Resemble AI)**
- MIT licence. Multilingual V3 supports 23 languages including **Hindi**, plus a dedicated Hindi fine-tune (ResembleAI/Chatterbox-Multilingual-hi). Zero-shot cloning from a reference clip (`audio_prompt_path`); Resemble says 10 s of audio is enough. **Every output carries Resemble's imperceptible "Perth" neural watermark.** — [HF model card](https://huggingface.co/ResembleAI/chatterbox); [Resemble multilingual announcement](https://resemble.ai/introducing-chatterbox-multilingual-open-source-tts-for-23-languages)
- Sizes: 110M (Nano), 350M (Turbo), 500M (Multilingual V3). Turbo and Nano are English-only. Nano runs about 3x faster than playback on 8 CPU cores. **The project was retired in August 2026**; the MIT code and weights remain public. — [Cekura](https://www.cekura.ai/blogs/open-source-tts); [Cartesia](https://www.cartesia.ai/learn/open-source-tts)
- A Resemble archive page says Chatterbox stays "open and free to build on" but is no longer offered as a paid commercial product. — [Resemble archive](https://resemble.ai/introducing-chatterbox-multilingual-open-source-tts-for-23-languages)

**Qwen3-TTS (Alibaba)**
- Code and weights are Apache-2.0. Sizes 0.6B and 1.7B. 10 languages, **with no Hindi or Indian languages listed**. Cloning from a 3-second sample. Vendor-claimed latency "as low as 97 ms" on GPU; no VRAM figure given. Released 22 Jan 2026. — [Cekura](https://www.cekura.ai/blogs/open-source-tts); [Cartesia](https://www.cartesia.ai/learn/open-source-tts)

**Coqui XTTS-v2 (licence status after Coqui shut down)**
- The library code is MPL-2.0, but the **weights are under the Coqui Public Model License 1.0.0, which allows only non-commercial use of the model *and its outputs***. 17 languages including Hindi. Cloning from a 6-second clip. — [Cekura](https://www.cekura.ai/blogs/open-source-tts); [Cartesia](https://www.cartesia.ai/learn/open-source-tts); [XTTS-v2 LICENSE on HF](https://huggingface.co/coqui/XTTS-v2/commits/v2.0.3/LICENSE.txt)
- After Coqui closed, the code is maintained as the Idiap fork (idiap/coqui-ai-TTS), but that covers code, not weights. A user asked whether the shutdown made commercial use allowed and got no official answer. — [coqui-ai/TTS discussion #4145](https://github.com/coqui-ai/TTS/discussions/4145)
- No statement was found from any rights holder relicensing XTTS-v2. A community card calls the licence "in a limbo state". — (search-result summary of HF mirrors; see [XTTS-v2 LICENSE](https://huggingface.co/coqui/XTTS-v2/commits/v2.0.3/LICENSE.txt))

**F5-TTS**
- The code is MIT, but the **weights are CC BY-NC 4.0, so no commercial use**. — [Cartesia](https://www.cartesia.ai/learn/open-source-tts)

**OpenVoice V2 (MyShell)**
- V1 and V2 moved to the **MIT licence in April 2024** and are "free for commercial use". The search did not check whether the MeloTTS base speakers carry separate terms. — [HF OpenVoiceV2](https://huggingface.co/myshell-ai/OpenVoiceV2); [GitHub README](https://raw.githubusercontent.com/myshell-ai/OpenVoice/HEAD/README.md)

**Indian-language models (AI4Bharat)**
- **Indic Parler-TTS** supports 21 languages including **Hindi and Kannada** (plus Tamil, Telugu, Malayalam, Marathi, Bengali and others). The HF card says Apache-2.0, while the government AIKosh listing says MIT. — [HF ai4bharat/indic-parler-tts](https://huggingface.co/ai4bharat/indic-parler-tts); [AIKosh listing](https://aikosh.indiaai.gov.in/home/models/details/ai4bharat_indic_parler_tts_text_to_speech_model.html)
- **IndicF5** supports 11 Indian languages including **Hindi and Kannada**. AIKosh lists it as MIT, but the HF repo is **gated** (log in and accept conditions). — [AIKosh IndicF5](https://aikosh.indiaai.gov.in/home/models/details/aibharat_indicf5.html); [HF ai4bharat/IndicF5](https://huggingface.co/ai4bharat/IndicF5)
- A third-party listing calls commercial use of Indic Parler-TTS "Uncertain" because the model is gated. This is a secondary source. — [dev.co](https://dev.co/ai/llms/indic-parler-tts)

**Piper (OHF-Voice/piper1-gpl)**
- Development moved to OHF-Voice/piper1-gpl and the **engine licence changed to GPLv3**. A release fixed libpiper Windows builds (MSVC, MSYS2-GCC) and added Windows CI. Each voice has its own dataset licence (CC BY, MIT, ODbL and others). — [piper1-gpl releases](https://github.com/OHF-Voice/piper1-gpl/releases); [Cartesia](https://www.cartesia.ai/learn/open-source-tts)
- A **Kannada Piper voice** (micaha/piper-kn, trained on SYSPIN data) says to "treat this voice as free for non-commercial use only". Hindi voices exist (e.g. hi_IN-rohan-medium) but no licence statement was found for that collection. — [HF micaha/piper-kn](https://huggingface.co/micaha/piper-kn); [HF pronoobie/piper-voices-hindi](https://huggingface.co/pronoobie/piper-voices-hindi)

**Other 2026 open models (licence-checked)**
- **Pocket TTS**: code MIT, weights CC BY 4.0. 100M parameters. Clones from a WAV file. About 200 ms on CPU using 2 cores (vendor figure); GPU not officially supported. **Some bundled voices are non-commercial.** — [Cekura](https://www.cekura.ai/blogs/open-source-tts)
- **CosyVoice 3**: Apache-2.0, 0.5B, 9 languages, cross-lingual cloning, but the model card carries an academic-purposes disclaimer. **Orpheus 3B**: Apache-2.0 tag, but it is built on Llama-3.2-3B so Llama terms may apply; English-focused. **Dia2**: Apache-2.0, English-only, card says research and educational use; Dia 1.6B needs about 4.4-7.9 GB VRAM. — [Cekura](https://www.cekura.ai/blogs/open-source-tts)
- **Not for monetised use**: **Fish Audio S2-Pro** (commercial self-hosting needs a paid licence; at least 24 GB VRAM). **VibeVoice** (MIT tag, but both cards limit use to research, and Microsoft removed the TTS code in September 2025). **Higgs TTS 3** (non-commercial weights). — [Cekura](https://www.cekura.ai/blogs/open-source-tts); [Cartesia](https://www.cartesia.ai/learn/open-source-tts)

**edge-tts (unofficial Microsoft Edge "Read Aloud" voices)**
- The PyPI project describes itself as using "Microsoft Edge's online text-to-speech service". Custom SSML was removed because Microsoft blocks SSML that Edge itself could not generate, which shows the service can be restricted on Microsoft's side at any time. — [PyPI edge-tts](https://pypi.org/project/edge-tts/)
- A Microsoft Q&A answer (community, not binding) says commercial use of repos relying on Microsoft's proprietary TTS "without a valid Azure subscription could be a violation of our terms of service". — [Microsoft Q&A](https://learn.microsoft.com/en-us/answers/questions/2088770/are-opensource-edge-tts-free-for-commercial-use)
- No 2026 source said Microsoft has blocked edge-tts. — (search result, no blocking found)

### Inferences
- **Recommended local stack for a student:** Kokoro-82M (ONNX, CPU) for English and Hindi with preset voices is free, Apache-2.0 and fast enough on any laptop: 1 minute of audio in well under a minute on CPU, going by RTF of about 0.64. For his own cloned voice, Qwen3-TTS (English) or Chatterbox Multilingual (Hindi) on an NVIDIA GPU. For Kannada, Indic Parler-TTS (prompt-described voices) or IndicF5 (reference-audio cloning, F5 architecture), after confirming the licence on the model card.
- Chatterbox being "retired" means no fixes. Its watermark is imperceptible, but platforms could in principle detect it, which matters if YouTube or Meta label AI audio.
- XTTS-v2 and F5-TTS appear in many YouTube-automation tutorials, but their non-commercial terms cover *outputs*, so a monetised channel using them is exposed. The Idiap fork does not change this.
- edge-tts is free and good quality, but it carries both terms-of-service risk and the risk of breaking without warning. For a monetised daily channel, the legitimate route to the same voices is Azure's free F0 tier (0.5M characters a month, see section 2), which covers the assumed 30k characters a month.
- On Windows, most of these Python projects target CUDA. AMD or Intel GPUs fall back to CPU or DirectML (Kokoro via ONNX Runtime). WSL2 is the usual way to make CUDA-heavy repos work.

### Gaps
- **StyleTTS2** and base **Parler-TTS** licences were not verified this session. From memory, StyleTTS2 code is MIT and its pre-trained weights require telling listeners that speech is synthetic, and Parler-TTS is Apache-2.0. Both need checking.
- No VRAM or speed figures were found for F5-TTS, Qwen3-TTS, Chatterbox Multilingual or IndicF5 on a laptop GPU. No Windows-native benchmark for kokoro-onnx was found.
- Leads from 2026 roundups whose specific page could not be pinned: **Ming-3.0-tts** (Ant Group, MIT, reportedly the highest Artificial Analysis score among commercially shippable open models, 1188, Oct 2026) and **NVIDIA Magpie TTS Multilingual** (score 1064). Verify before citing.
- Exact current licence text for Indic Parler-TTS and IndicF5 (Apache vs MIT, and gating conditions) needs a logged-in check on HF.
- Hosted Indian-language TTS such as Sarvam AI (Bulbul) was not researched.

---

## 2. Hosted TTS APIs: price per minute, free tiers, monetisation terms

### Takeaway
At about 30k characters a month, **Google Cloud (WaveNet 4M or Chirp 3 HD 1M free characters a month), Azure (0.5M neural characters a month) and Amazon Polly (1M neural characters a month for 12 months) are effectively free**, and **OpenAI TTS costs under about US$0.50 a month**. **ElevenLabs Free has no commercial licence**, so a monetised channel needs at least Starter (about US$6 a month, 30k credits).

### Cited Findings

**ElevenLabs**
- Free: 10,000 credits a month, **no commercial licence**, cannot be used commercially. Starter: about US$6 a month (US$5 a month billed yearly), 30,000 credits, commercial licence; the official page shows a US$1 first month. Creator about US$22 a month, 100k credits (another source says 121k). Pro US$99 a month, 500k credits. Scale US$330 a month, 2M credits. Paid credits roll over for up to 2 months, capped at 2x the quota. API subscriptions are tiered separately from the UI plans. Credit counts differ between sources. — [ElevenLabs pricing](https://www.elevenlabs.io/pricing); [ElevenLabs API pricing](https://elevenlabs.io/pricing/api); [dev.to pricing 2026 explainer](https://dev.to/techsifted/elevenlabs-pricing-2026-plans-credits-and-api-costs-explained-1549); [dupple.com](https://dupple.com/learn/is-elevenlabs-free)
- One source says Starter's commercial licence covers only audio **generated while the subscription is active**. — [bigvu.tv](https://bigvu.tv/blog/elevenlabs-pricing-2026-plans-credits-commercial-rights-api-costs/)

**OpenAI**
- gpt-4o-mini-tts: US$0.60 per 1M text input tokens and **US$12.00 per 1M audio output tokens**. tts-1: **US$15 per 1M characters**. tts-1-hd: **US$30 per 1M characters**. No newer TTS model is listed. — [OpenAI API pricing](https://developers.openai.com/api/docs/pricing)
- gpt-4o-mini-tts works out to about **1.5 cents per minute** (Neowin's derivation; Eden AI also lists US$0.015 a minute). Forum users report that short texts can cost about double the estimate. — [Neowin](https://www.neowin.net/news/openai-announces-next-generation-audio-models-to-power-voice-agents/); [OpenAI community](https://community.openai.com/t/new-tts-api-pricing-and-gotchas/1150616)

**Google Cloud Text-to-Speech** (page snapshot undated; rates conflict between locale snapshots)
- Chirp 3 HD: first 1M characters a month free, then **US$30 per 1M**. WaveNet: 4M free, then **US$4 per 1M**. Neural2: 1M free, then US$16 per 1M. Studio: 1M free, then US$160 per 1M. Standard is listed at both 4M free / US$4 and 1M free / US$16 in different snapshots. Billing must be enabled. Spaces, newlines and SSML tags (except `<mark>`) count as characters. Newer Gemini-based TTS models are priced per token, some in preview, with rates changing on 1 Jan 2027. — [Google Cloud TTS pricing](https://cloud.google.com/text-to-speech/pricing)

**Azure AI Speech**
- Free F0: **0.5 million Neural characters a month**. Pay-as-you-go is per 1M characters for Neural, Neural HD and HD Flash, MAI-Voice, Custom Voice and Personal Voice. Personal Voice creation is free; profile storage is charged. Commitment tiers start at 80M characters. Speech-to-text free tier is 5 audio hours a month. The **dollar amounts were masked** on the fetched page. — [Azure Speech pricing](https://azure.microsoft.com/en-us/pricing/details/speech/)
- Microsoft Q&A answers conflict on whether free-tier audio may be used commercially. One quotes terms giving commercial rights to "paid tier" customers only; another says free-tier output is fine if you follow the licence terms. — [Microsoft Q&A](https://learn.microsoft.com/en-us/answers/questions/2088770/are-opensource-edge-tts-free-for-commercial-use); [Microsoft Q&A on redistribution](https://learn.microsoft.com/answers/a/12933078)

**Amazon Polly**
- Neural **US$16 per 1M characters** (US$19.20 in GovCloud). Generative US$30 per 1M (one cached page says US$36). Long-Form US$100 per 1M. Free tier for 12 months: Neural 1M characters a month, Long-Form 500k, Generative 100k. Standard voices 5M a month. New AWS customers since 15 Jul 2025 get up to US$200 in Free Tier credits. Pricing covers "speech or Speech Marks" requests. — [Amazon Polly pricing](https://aws.amazon.com/polly/pricing/)

### Inferences
- Cost at the assumed 30k characters a month: Google WaveNet or Chirp 3 HD, Azure F0 and Polly Neural are all US$0 within free tiers. Paid: OpenAI tts-1 about US$0.45, tts-1-hd about US$0.90, gpt-4o-mini-tts about US$0.45 for about 30 minutes. ElevenLabs Starter at US$6 just covers it if 1 credit is about 1 character (not verified this session).
- For Hindi and Kannada voices, the big clouds (Google, Azure) are likely the most dependable paid or free route. See Gaps.
- Polly "Speech Marks" and Azure word-boundary events give word timings straight from the TTS engine. That would let the pipeline build word-by-word captions **without running Whisper at all** (inference from feature naming; see section 3).
- ElevenLabs is the quality and cloning leader but the most expensive per character, and its "licence only while subscribed" clause matters for a student who may pause the subscription.

### Gaps
- Azure's 2026 per-1M-character prices could not be read (masked on the page). Older public figures of about US$15-16 per 1M for Neural are from memory and unverified.
- Not verified this session: which Google, Azure and Polly voices currently support **Kannada (kn-IN)** and Hindi, and whether ElevenLabs v3 / Multilingual covers Kannada.
- ElevenLabs credit-to-character ratio per model, and which plan unlocks Instant vs Professional Voice Cloning, were not verified from the official page.
- Gemini TTS per-token rates and the 1 Jan 2027 change were not captured.

---

## 3. Captioning: Whisper variants for word-level timestamps and tools to burn in animated word-by-word captions (Windows, headless)

### Takeaway
Use **faster-whisper** for transcription and **WhisperX** (forced phoneme alignment) or **stable-ts** (MIT, cross-attention + DTW) for word-level timing. **whisper.cpp** is the dependency-light native option on Windows: build with CUDA or Vulkan. For burn-in, Python options are **captacity** (Whisper + MoviePy, pip), **captametropolis**, **captify** (ffmpeg, word-by-word plus zoom) and **pycaps** (CSS styling). For the most polished "TikTok-style" look, **Remotion** with `@remotion/captions` is free for individuals and companies of up to 3 people, including commercial use. Because the script is known in advance, alignment of known text (or TTS word timings) beats free ASR.

### Cited Findings
- **WhisperX** adds VAD and forced phoneme alignment to Whisper for word-level timestamps. Whisper's own timestamps are utterance-level and "can be inaccurate by several seconds". WhisperX runs faster-whisper underneath, so its transcription accuracy is the same. — [WhisperX GitHub](https://github.com/m-bain/whisperx); [WhisperX paper (arXiv 2303.00747)](https://arxiv.org/html/2303.00747v2); [dev.to comparison](https://dev.to/jovan_chan_9500711396d4e6/faster-whisper-vs-whispercpp-vs-whisperx-2026-o29)
- Bain et al. (2023) report 93.2% vs 85.4% word-timestamp precision at 200 ms tolerance (WhisperX vs Whisper) on telephone speech, as cited by a secondary source. FA-Bench found Whisper word starts about 150 ms early. — [WhisperX paper](https://arxiv.org/html/2303.00747v2); [FA-Bench](https://arxiv.org/pdf/2609.32396)
- Latest stable release reportedly WhisperX 3.8.6 (25 May 2026); a June 2026 pre-release fixes **Windows CUDA detection** (secondary source, not verified against the repo). — [dev.to WhisperX 2026 guide](https://dev.to/dibi8/whisperx-22k-stars-production-asr-setup-guide-2026-3o13)
- **stable-ts** is MIT-licensed. It stabilises Whisper timestamps down to word level using cross-attention patterns and dynamic time warping, with no extra inference. — [PyPI stable-ts](https://pypi.org/project/stable-ts/2.15.2/)
- **whisper.cpp**: v1.9.3 is the latest in results. Build with CUDA via `cmake -B build -DGGML_CUDA=1` or Vulkan via `-DGGML_VULKAN=1`. One third-party project says the official Windows release assets **lack a Vulkan build**. Older READMEs list an `-owts` karaoke output script (current status unverified). — [whisper.cpp releases](https://github.com/ggml-org/whisper.cpp/releases); [whisper.cpp README](https://github.com/ggml-org/whisper.cpp); [whisper-windows-mcp](https://mcpservers.org/de/servers/eviscerations/whisper-windows-mcp); [DomoticX Vulkan builds](https://github.com/DomoticX/whisper.cpp-windows-vulkan)
- CrisperWhisper.cpp is a fork with supervised cross-attention word timestamps and a Windows x64 CUDA package for RTX 30/40/50 series. — [CrisperWhisper.cpp releases](https://github.com/Saganaki22/CrisperWhisper.cpp/releases)
- Hosted ASR fallback: OpenAI whisper-1 and gpt-4o-transcribe at **US$0.006 a minute**, gpt-4o-mini-transcribe at US$0.003 a minute. Azure STT free tier is 5 hours a month. — [OpenAI pricing](https://developers.openai.com/api/docs/pricing); [Azure pricing](https://azure.microsoft.com/en-us/pricing/details/speech/)
- **captacity** (unconv): "Add automatic captions to YouTube Shorts" using Whisper and MoviePy. pip-installable, with options for font, colours, word highlighting and padding. About 138 stars. — [GitHub unconv/captacity](https://github.com/unconv/captacity); [PyPI captacity](https://pypi.org/project/captacity)
- **captametropolis** is a captacity fork that needs FFmpeg and ImageMagick. **captify** is a Python script for word-by-word or multi-word animated captions with zoom animation; needs FFmpeg. **pycaps** offers CSS-style caption styling with Whisper word timestamps. **shortsmith** is an ffmpeg-only pipeline (script, narration, backgrounds, word-timed captions, mp4). — [PyPI captametropolis](https://pypi.org/project/captametropolis); [GitHub streylix/captify](https://github.com/streylix/captify); [DEV tutorial (pycaps)](https://dev.to/francozanardi/adding-animated-subtitles-to-videos-with-python-4hml); [PyPI shortsmith](https://pypi.org/project/shortsmith/)
- **Remotion**: the Free License covers "individuals and companies of up to 3 people", "all features included, unlimited commercial use". Larger organisations need a Company License. The licence "will slightly change in Remotion 5.0". `createTikTokStyleCaptions()` is in `@remotion/captions` (install with `npx remotion add @remotion/captions`), and there is an official `template-tiktok`, whose README notes a company licence may be needed for some entities. — [Remotion license FAQ](https://www.remotion.dev/docs/license/faq); [Remotion pricing](https://www.remotion.dev/docs/license/pricing); [Remotion TikTok-style captions docs](https://remotion.dev/docs/captions/create-tiktok-style-captions); [template-tiktok](https://github.com/remotion-dev/template-tiktok)

### Inferences
- **Best pipeline design:** because the narration script is generated first, word timings can come from (a) the TTS engine itself (Polly Speech Marks, Azure word boundaries, or a Kokoro server that returns timestamps), or (b) forced alignment of the known script against the TTS audio (WhisperX alignment or stable-ts alignment). Both beat free ASR on accuracy and avoid misspelled technical terms, which matters for study content full of jargon.
- For a headless Windows agent: faster-whisper or stable-ts (pip, CUDA optional, CPU works for 60 s clips) produces word-level JSON. Then either (1) generate an ASS subtitle file with per-word highlight or pop styles and burn it in with ffmpeg's `subtitles`/`ass` filter, which has no browser dependency and is the most robust, or (2) feed the JSON to Remotion's `createTikTokStyleCaptions` and render with `npx remotion render`, which needs Node and headless Chromium but gives the best motion design. Remotion's free licence fits a solo student.
- captacity and its forks rely on MoviePy and ImageMagick, which are often fiddly on Windows (ImageMagick path configuration). ffmpeg + ASS is usually simpler for an AI agent to drive deterministically.
- whisper.cpp is attractive if the creator wants no Python/CUDA stack. Vulkan builds can use AMD and Intel iGPUs on laptops but may need a community binary or self-build on Windows.

### Gaps
- Licences of faster-whisper (believed MIT) and WhisperX (believed BSD-2-Clause) were not verified this session.
- **auto-subtitle** (m1guelpf) and a concrete ffmpeg ASS karaoke recipe (`\k` / `\kf` tags, libass) were not researched. Maintenance status and licences of captacity, captify and pycaps were not verified.
- No head-to-head accuracy benchmark including stable-ts was found. No Kannada or Hindi word-alignment quality data was found (WhisperX alignment depends on a wav2vec2 model existing for the language).

---

## 4. Stock footage, images and music (APIs, licences safe for monetised YouTube/Instagram, attribution, rate limits) and AI music (Suno/Udio)

### Takeaway
**Pexels** (200 requests an hour, 20k a month) and **Pixabay** (100 requests per 60 s, 24-hour caching) are the two stock sources with free APIs suited to automated footage and photo search. Both licences allow commercial use, but API use requires showing a link to Pexels, and Pixabay forbids mass downloading. **Unsplash's API** (50 requests an hour in demo) requires hotlinking and attribution, which fits a baked video poorly. **Mixkit and Coverr** allow monetised YouTube use without attribution but have **no public API**. **YouTube Audio Library** tracks are Content-ID-safe for monetised YouTube, but use on Instagram is not addressed. **Suno free tier is non-commercial**, and **Udio outputs cannot be used commercially** after its Universal settlement.

### Cited Findings

**Pexels**
- Default API limits: **200 requests an hour, 20,000 a month**. Higher limits are free if you show attribution, but the help centre says increases are "currently paused". — [Pexels Help](https://help.pexels.com/hc/en-us/articles/900005852323); [Pexels API docs](https://www.pexels.com/api/documentation/?language=javascript); [Pexels: Do I have to pay for higher limits](https://help.pexels.com/hc/en-us/articles/900005851863-Do-I-have-to-pay-for-higher-limits)
- API guideline (third-party summary): show a prominent link such as "Photos provided by Pexels" whenever you use the API. — [python-pexels guidelines](https://python-pexels.readthedocs.io/en/latest/guidelines.html)

**Pixabay**
- The API is rate-limited per key, with a default of 100 requests per 60 s (HTTP 429 when exceeded). **Results must be cached for 24 hours.** Systematic mass downloads are not allowed, since the API is for "real human requests". There is a separate video endpoint. Content is under the Pixabay Content License (royalty-free). — [Pixabay API docs](https://pixabay.com/api/docs/); [Pixabay Terms](https://pixabay.com/en/service/terms/)

**Unsplash**
- Demo apps get **50 requests an hour**, production-approved apps 5,000. Only JSON API calls count. **Hotlinking of returned image URLs is required.** API apps must attribute the photographer and Unsplash, even though the Unsplash License itself does not require credit. — [Unsplash API docs](https://unsplash.com/documentation); [Unsplash API Guidelines](https://help.unsplash.com/api-guidelines/unsplash-api-guidelines); [Attribution guideline](https://help.unsplash.com/api-guidelines/more-on-each-guideline/guideline-attribution)

**Mixkit**
- The Free License allows commercial use including **YouTube videos**, with **no attribution required**. Some clips are under a **Restricted** licence that is personal and non-commercial only, so check each clip. Music has extra restrictions (secondary source: no CDs, DVDs, games, TV or radio; no remixing; no registering with rights-management systems). Official pages document no public API. — [Mixkit terms](https://mixkit.co/terms/); [Mixkit llm-info](https://mixkit.co/llm-info/); [licenseorg Mixkit guide](https://licenseorg.com/guide/video/mixkit)

**Coverr**
- Videos and music may be used commercially and non-commercially at no cost; the FAQ allows monetised YouTube. The licence bars compiling Coverr content into a similar or competing service. No API licence terms were found. — [Coverr license](https://coverr.co/license); [Coverr blog](https://coverr.co/de/blog/no-copyright-stock-video-for-youtube)

**YouTube Audio Library**
- Monetisation is allowed for YPP members. Copyright-safe Audio Library tracks "won't be claimed" through Content ID. **Creative Commons tracks require crediting the artist in the description**, and the library can be filtered by "Attribution not required". The help page does **not** address Shorts or use outside YouTube. — [YouTube Help: Audio Library](https://support.google.com/youtube/answer/3376882)
- Secondary sources: licences vary per track. Tracks from the Shorts-specific audio library cannot be used in long-form content and do not carry over outside YouTube's creation flow. Meta's Sound Collection (14,000+ tracks) is described as cleared for commercial use across Reels and Stories. — [Uppbeat](https://uppbeat.io/blog/royalty-free-and-copyright-free-music/copyright-safe-music-for-shorts-reels-and-tiktok-how-to-post-without-claims-or-mutes); [Thematic](https://hellothematic.com/music-rules-tiktok-instagram-youtube/) (which of these two made which claim could not be confirmed)

**AI music: Suno and Udio** (mostly secondary sources; verify against official terms)
- **Suno free tier: personal and non-commercial only.** Upgrading later does not retroactively license free-tier songs. Paid tiers (Pro/Premier) get commercial rights, but whether users are "owners" under the updated terms is contested. — [techjacksolutions](https://techjacksolutions.com/ai-tools/suno/suno-commercial-use/); [note.com analysis](https://note.com/shugo/n/n94b8f644e086?hl=en); [hookgenius](https://hookgenius.app/learn/suno-legal-guide/)
- Warner settled with Suno in November 2025, leading to licensed models, paid-only downloads and monthly caps. Reportedly, **from 3 Sep 2026 only outputs downloaded through Suno's official channels within a paid plan's allocation are eligible for commercial use**: Pro 20 downloads a month, Premier 60. Suno **V6 was released 9 Sep 2026** (built with Warner, BMG and Believe), and earlier models are being retired. — [played.fm](https://played.fm/blog/suno-lawsuit-update-warner-deal); [Jason Colapietro Substack](https://jasoncolapietro.substack.com/p/the-suno-and-udio-settlements-explained); [replayedstudio](https://replayedstudio.com/blog/suno-warner-udio-universal-deals/)
- **Udio disabled downloads on 29 Oct 2025** after its Universal settlement. Its terms reportedly say Udio and its licensors own the output and **forbid commercial use**. — [musicwave.ai](https://www.musicwave.ai/blog/suno-vs-udio); [Jason Colapietro Substack](https://jasoncolapietro.substack.com/p/the-suno-and-udio-settlements-explained)

### Inferences
- **For an automated agent:** Pexels (videos + photos) as primary and Pixabay as secondary are the only two with documented free APIs for stock *video*. A daily Short needs perhaps 5-15 searches, far below both limits. Cache results (Pixabay requires 24-hour caching) and keep a credit line ("Footage: Pexels / Pixabay") in the description to satisfy API attribution expectations.
- Unsplash's hotlinking requirement is designed for apps that display images live, so downloading images and baking them into an MP4 sits awkwardly with the API Guidelines. Use Pexels or Pixabay images instead, or credit the photographer in the description if Unsplash is used.
- Mixkit and Coverr are good manual-curation sources (download a reusable b-roll and music pack once) but not agent-searchable through an official API. Scraping them would likely breach their terms.
- **Music:** the lowest-risk default is YouTube Audio Library "attribution not required" tracks for YouTube uploads. For Instagram, use Meta's in-app Sound Collection or a track whose licence explicitly covers all platforms. Avoid Udio entirely. Suno is only usable on a paid plan, with tracks downloaded within the monthly cap. Background music for Shorts is optional, and a silent bed avoids risk.
- Free Music Archive tracks under CC BY-NC are unsuitable for a monetised channel (NC = non-commercial). This is an inference; the FMA licence page was not fetched.

### Gaps
- Pixabay **music** licence and whether Pixabay tracks trigger Content ID claims were not verified. Free Music Archive terms were not fetched.
- Whether YouTube Audio Library tracks may legally be reused on Instagram Reels was not answered by the official page.
- Suno's primary terms text was not fetched; all Suno and Udio details above are from secondary blogs.
- Open-weight music generators (e.g. ACE-Step) as a licence-clean alternative to Suno were not researched.
- Coverr API availability and terms are unknown.

---

## 5. AI image generation: local (ComfyUI, SD/SDXL/SD3.5, FLUX licences, A1111/Forge) and hosted APIs with prices

### Takeaway
**Local:** **FLUX.2 [klein] 4B is Apache-2.0** and runs on consumer GPUs (RTX 3090/4070 class). It is the clean choice for monetised local generation. FLUX.2 [dev] and klein 9B (and FLUX.1 [dev]) are under the **FLUX Non-Commercial License**, and FLUX.2 [dev] 32B needs H100-class VRAM. Stability's SD 3.5 is free under the **Community License for businesses under US$1M in revenue**. **Hosted:** cheapest decent options are about **US$0.005-0.04 per image**: OpenAI GPT Image 2/2.5 low, FLUX 3 Klein US$0.009, Imagen 4 Fast US$0.02, Ideogram 4.5 low US$0.03, Nano Banana 2.1 US$0.034. About 5 images a day costs roughly US$1-6 a month.

### Cited Findings

**Local models and licences**
- **FLUX.2 [klein] 4B** (and its base model) is **Apache-2.0** with no commercial restrictions on weights; BFL says it runs on RTX 3090/4070-class GPUs. **Klein 9B** uses the FLUX Non-Commercial License (renamed from "FLUX [dev] Non-Commercial License", with no material changes). — [BFL FLUX.2 klein blog](https://bfl.ai/blog/flux2-klein-towards-interactive-visual-intelligence); [BFL FLUX.2 klein model page](https://bfl.ai/models/flux-2-klein); [HF FLUX.2-klein-base-9B LICENSE](https://huggingface.co/black-forest-labs/FLUX.2-klein-base-9B/blob/main/LICENSE.md)
- The FLUX.2 [dev] 32B model needs a "considerable amount of VRAM (H100-equivalent GPU)". FLUX.2 was announced 25 Nov 2025. — [FLUX.2 GitHub README](https://raw.githubusercontent.com/black-forest-labs/flux2/HEAD/README.md); [BFL FLUX.2 announcement](https://bfl.ai/blog/flux-2)
- FLUX.1 [schnell] is Apache-2.0, FLUX.1 [dev] is non-commercial, and FLUX.1 [pro] is API-only. One blog claims non-commercial FLUX outputs may be used commercially while deploying the model commercially requires a paid licence. This is secondary and **not verified against the licence text**. — [invideo, Aug 2026](https://invideo.io/blog/flux-ai-image-generator/)
- **Stability AI Community License**: any business under **US$1M annual revenue** may use and distribute the Core Models without payment; above that, an Enterprise licence is required. Research use is free regardless of revenue. A HF discussion flags inconsistencies between licence text and README on the threshold for a related model. — [Stability license page](https://stability.ai/license); [Stability license update](https://stability.ai/news/license-update); [HF SD3.5 discussion](https://huggingface.co/stabilityai/stable-diffusion-3.5-large/discussions/64)
- SD 3.5 Large (MMDiT) is said to need **16 GB+ VRAM** locally (secondary). SD 3.5 Medium is "optimized to run on edge devices like smartphones and laptops". ComfyUI is a supported platform for SD 3.5. — [fast.io review 2026](https://fast.io/resources/stability-ai-review-2026/); [TechCrunch, Oct 2024 (older)](https://techcrunch.com/2024/10/22/stability-claims-its-newest-stable-diffusion-models-generate-more-diverse-images)

**Hosted image APIs (per image at about 1024x1024; aggregator data, checked 18 Oct-6 Nov 2026)**
- **OpenAI**: GPT Image 2 low/medium/high **US$0.006 / US$0.053 / US$0.211**. GPT Image 2.5 low/medium/high/max US$0.00588 / US$0.01317 / US$0.05268 / US$0.21072 (batch 50% off). GPT Image 2.6 (released 5 Nov 2026) from US$0.02469. **gpt-image-1 retired 23 Oct 2026 and gpt-image-1-mini retired 1 Dec 2026.** OpenAI's own page lists gpt-image-2 by tokens: US$30 per 1M image output tokens and US$5 per 1M text input tokens. — [aitokenprice (6 Nov 2026)](https://aitokenprice.com/image-generation-pricing); [developersdigest (18 Oct 2026)](https://www.developersdigest.tech/blog/image-video-generation-api-pricing-2026); [OpenAI pricing](https://developers.openai.com/api/docs/pricing)
- **Google**: Nano Banana 2.1 US$0.0336 (2K US$0.0504, 4K US$0.113, batch 50% off). Nano Banana 2 US$0.067. Nano Banana (original) US$0.039, retiring 15 Mar 2027. Nano Banana Pro / Gemini 3 Pro Image US$0.134 (4K US$0.24). **Imagen 4 on Vertex: Fast US$0.02, Standard US$0.04, Ultra US$0.06**; a legacy doc lists a discontinuation date of 30 Jun 2026, but it is still on the pricing page. — [aitokenprice](https://aitokenprice.com/image-generation-pricing); [developersdigest](https://www.developersdigest.tech/blog/image-video-generation-api-pricing-2026)
- **Ideogram 4.5**: US$0.03 (low) to US$0.10 (high); 2K costs the same as 1K. Ideogram P-Image Very Low is US$0.003. — [aitokenprice](https://aitokenprice.com/image-generation-pricing); [developersdigest](https://www.developersdigest.tech/blog/image-video-generation-api-pricing-2026)
- **Black Forest Labs (hosted)**: FLUX 3 Image Klein **US$0.009**. FLUX 3.1 Image (released 3 Dec 2026) US$0.015-0.03. FLUX 3 Image US$0.048. — [aitokenprice](https://aitokenprice.com/image-generation-pricing)
- **Recraft**: V4 Pro raster US$0.25 at 2K. V3 estimated at US$0.03-0.09 (secondary). **Stability hosted**: SD 3.5 about US$0.012-0.04, Stable Image Ultra about US$0.08 (secondary). — [developersdigest](https://www.developersdigest.tech/blog/image-video-generation-api-pricing-2026); [search-result summary of 2026 price trackers, e.g. costperprompt](https://costperprompt.com/image-api-pricing)

### Inferences
- **Laptop reality:** most student laptops have 4-8 GB VRAM (RTX 3050/4050/4060 mobile). FLUX.2 klein 4B is the most promising permissively licensed modern model, likely needing a quantised (fp8/GGUF) build in ComfyUI on 8 GB. SDXL or SD 3.5 Medium also fit 8 GB. Generation will take several seconds to tens of seconds per image, fine for 3-6 images a day.
- ComfyUI is the most agent-friendly local option. It runs headless with a JSON workflow API (POST the workflow to `/prompt`), so an agent can queue jobs without a UI. A1111 and Forge expose `--api` too, but development there has slowed (from memory; see Gaps).
- **Cost comparison:** at about 5 images a video and 30 videos a month (150 images), hosted cost is about US$0.90 (GPT Image 2 low), US$1.35 (FLUX 3 Klein), US$3 (Imagen 4 Fast), US$5 (Nano Banana 2.1) or US$4.50-15 (Ideogram 4.5). A local GPU is "free" but costs setup time and laptop heat. For a budget student, cheap hosted APIs are competitive.
- Avoid FLUX [dev]-family and klein 9B weights in a monetised pipeline unless the licence is read and confirmed to cover output use. Klein 4B or schnell removes the question.

### Gaps
- Licences of **SDXL** (believed CreativeML Open RAIL++-M, not the Stability Community License) and **ComfyUI** (believed GPL-3.0), and the status of **Automatic1111 / Forge** in 2026, were not verified.
- Whether **FLUX 3 / 3.1** have open weights, and their licences, is unknown. Only hosted prices were found.
- No measured VRAM or speed figures were found for FLUX.2 klein 4B or SD 3.5 Medium on 6-8 GB laptop GPUs.
- Free tiers for image APIs (e.g. a Gemini API free tier for image models) were not covered by the price trackers.
- Output-ownership and commercial terms of each hosted image API were not individually checked. OpenAI, Google and BFL generally assign outputs to the user, but this is unverified here.

---

## 6. Diagrams and code visuals for study content (Mermaid CLI, Excalidraw, Carbon/ray.so-style code images, Graphviz; headless rendering)

### Takeaway
All of these are drivable headless, but most rely on a headless browser. **Mermaid CLI (`@mermaid-js/mermaid-cli`, `mmdc`)** renders via Puppeteer/Chromium. **Excalidraw** has only community CLIs (Playwright/Chromium-based, or experimental browser-free ones). For code images, **Charmbracelet Freeze** (PNG/SVG/WebP, config JSON, can capture terminal output) is the simplest headless tool. **carbon-now-cli** needs internet and Playwright, and Carbon may be dormant. ray.so has no official CLI.

### Cited Findings
- **Mermaid CLI**: the old `mermaid.cli` npm package is deprecated; use `@mermaid-js/mermaid-cli`. One-off runs use `npx -p @mermaid-js/mermaid-cli mmdc`. mmdc launches headless Chrome through Puppeteer and screenshots the render. You can point it at an existing Chrome via a Puppeteer config (`executablePath`) passed with `--puppeteerConfigFile`. `--no-sandbox` is a workaround for sandbox errors. Puppeteer launch failures are reported mostly by **Windows** users, and a local rather than global install is advised. — [mermaid-cli README](https://cdn.jsdelivr.net/gh/mermaid-js/mermaid-cli@master/README.md); [already-installed-chromium doc](https://raw.githubusercontent.com/mermaid-js/mermaid-cli/HEAD/docs/already-installed-chromium.md); [old mermaid.cli repo](https://github.com/mermaidjs/mermaid.cli)
- **Excalidraw**: `excalidraw-brute-export-cli` drives headless Firefox via Playwright using Excalidraw's own export path (PNG/SVG; timeouts possible, `--timeout`). `excalidraw-export-cli` uses headless Chromium (`npx excalidraw-export-cli diagram.excalidraw output.png`, 2x scale). `@moona3k/excalidraw-export` offers PNG/SVG, scale and transparent background. `excalidraw-cli` is an experimental browser-free converter. `excalirender` is a Docker image. `excalidraw-export-mcp` is an MCP server using headless Chromium. — [excalidraw-brute-export-cli](https://github.com/realazthat/excalidraw-brute-export-cli); [excalidraw-export-cli](https://www.pkgstats.com/pkg:excalidraw-export-cli); [@moona3k/excalidraw-export](https://www.pkgstats.com/pkg:@moona3k/excalidraw-export); [excalidraw-export-mcp](https://github.com/johnymontana/excalidraw-export-mcp)
- **Freeze (charmbracelet)**: outputs .svg, .png and .webp. Configured by JSON (`--config`). `--execute` captures a terminal command's ANSI output as an image. On macOS, `brew install freeze` installs an unrelated cask (irrelevant on Windows). — [Freeze README](https://raw.githubusercontent.com/charmbracelet/freeze/main/README.md); [Freeze releases](https://github.com/charmbracelet/freeze/releases); [Claude Code playbook](https://claudecodehq.com/playbooks/terminal-screenshot)
- **carbon-now-cli** wraps the hosted Carbon service: it **requires internet** and drives a Playwright browser (Chromium by default). A third-party post claims carbon.now.sh has had no commits since December 2024. — [carbon-now-cli README](https://raw.githubusercontent.com/mixn/carbon-now-cli/master/readme.md); [DEV post on Ray by Tinte (author's own claims)](https://dev.to/railly/i-built-an-open-source-alternative-to-carbonnowsh-cg9)
- **ray.so**: no native CLI. `rayshot` opens ray.so in Playwright with code encoded in the URL. "Ray by Tinte" claims an MIT-licensed local CLI (author's marketing). — [rayshot](https://github.com/kristianfreeman/rayshot); [DEV post](https://dev.to/railly/i-built-an-open-source-alternative-to-carbonnowsh-cg9)

### Inferences
- **Recommended for an AI-agent pipeline on Windows:** have the agent write Mermaid (flowcharts, sequence diagrams) and render with `mmdc` pointed at the already-installed Edge or Chrome, at a large `-w` width and 9:16-friendly sizes. Render code snippets with Freeze (a single Go binary, offline) using a large font and theme so they are legible on a phone. Both produce PNG/SVG that ffmpeg or Remotion can animate (pan/zoom, highlight).
- Excalidraw suits a "hand-drawn" explainer look, but the CLIs are community-maintained. Having the agent emit `.excalidraw` JSON and render via a Playwright CLI is feasible but more brittle than Mermaid.
- In a Remotion-based pipeline, code and diagrams can also be rendered natively as React components (e.g. syntax highlighting with Shiki), which allows line-by-line animation, rather than static screenshots. This is inference, not researched.
- Avoid carbon-now-cli for a daily headless job: it depends on the network and on a possibly dormant hosted service.

### Gaps
- **Graphviz** (`dot -Tpng`, a native binary with no browser, available on Windows) was not researched this session. Its licence (believed EPL) and Windows install were not verified.
- Freeze licence and whether it renders without a browser were not explicitly confirmed (believed to be a self-contained Go binary). Whether `mmdc` ships a working Chromium on Windows out of the box vs needing `executablePath` was not tested.
- Other options such as D2, PlantUML, Manim (for animated math/CS visuals) and Motion Canvas were out of scope and not researched.
