# MCP servers for a short-video and social-media pipeline (Claude Code and Codex CLI, Windows 11, December 2026)

Method note: star counts, last-push dates, licences and archived flags below were read from the GitHub REST API (`gh api repos/<owner>/<repo>` and `gh search repos`) on 2026-12-08. They change daily. "Last push" is the date of the last push to any branch, not a release date. "Stale" here means no push in roughly 12 months or more. "Archived" means GitHub reports the repo as read-only.

## Q1. Which creative MCP servers exist (video editing/FFmpeg, Remotion, Blender, Manim, image generation, TTS, Canva/Figma, screen recording, short-video makers, stock media)?

### Takeaway
There are usable, actively maintained options for most creative steps, but several well-known 2025 names have since been archived or replaced by hosted servers: gyoridavid/short-video-maker is archived, the local ElevenLabs MCP is archived in favour of a hosted OAuth server, and ahujasid/blender-mcp is now `mcp-for-blender`. The most actively maintained local options for a Windows pipeline are KyaniteLabs/kinocut (FFmpeg editing with an approve-the-cut step), ahujasid/mcp-for-blender, artokun/comfyui-mcp, and the vendor-hosted fal, ElevenLabs, Canva and Figma servers. FFmpeg, Manim, stock-media and OpenAI-image MCPs are mostly small single-maintainer projects.

### Cited Findings

**Video editing / FFmpeg**
- KyaniteLabs/kinocut (formerly mcp-video): 302 stars, last push 2026-12-07, Apache-2.0, Python. Described as a "guardrailed video editing MCP server" with the tagline "Your agent edits the video. You approve the cut." Install: `claude mcp add kinocut -- uvx --from kinocut==2.2.0 kino --mcp`. README states it runs on macOS, Linux and Windows with Python 3.11+ and FFmpeg. Edits are proposed as a plan and applied only with `video_direct_apply(plan=plan, confirm=true)`. The README says it never overwrites files without permission and uploads nothing to the cloud. The contributor list includes several merged Windows fixes (drive-path handling, filter-path escaping, MCP mode without a TTY). — [GitHub: KyaniteLabs/kinocut](https://github.com/KyaniteLabs/kinocut)
- video-creator/ffmpeg-mcp: 158 stars, last push 2026-05-20, MIT, Python. Wraps the ffmpeg command line. — [GitHub](https://github.com/video-creator/ffmpeg-mcp)
- egoist/ffmpeg-mcp: 122 stars, last push 2025-03-29, no licence file. Stale. — [GitHub](https://github.com/egoist/ffmpeg-mcp)
- kevinwatt/ffmpeg-mcp-lite: 29 stars, last push 2026-05-08, MIT. Convert, compress, trim, extract audio, add subtitles. — [GitHub](https://github.com/kevinwatt/ffmpeg-mcp-lite)
- yubraaj11/ffmpeg-mcp: 12 stars, last push 2026-11-27, MIT, Python. Advertises auto captions and Reels/Shorts/TikTok formatting. — [GitHub](https://github.com/yubraaj11/ffmpeg-mcp)
- dubnium0/ffmpeg-mcp (24 stars, 2026-02-09, no licence); AmolDerickSoans/ffmpeg-mcp (15 stars, 2025-03-04, MIT, stale); misbahsy/video-audio-mcp (91 stars, 2025-05-24, MIT, stale). — [dubnium0](https://github.com/dubnium0/ffmpeg-mcp); [AmolDerickSoans](https://github.com/AmolDerickSoans/ffmpeg-mcp); [misbahsy](https://github.com/misbahsy/video-audio-mcp)
- burningion/video-editing-mcp: 297 stars, last push 2025-10-09, no licence file. It is an MCP interface to the hosted "Video Jungle" service, not a local editor. — [GitHub](https://github.com/burningion/video-editing-mcp)
- cutfac/cutfac: 19 stars, last push 2026-11-30, AGPL-3.0. Described as a "video editing MCP server and Mac app for Claude Code and Codex". Mac-only app, so not a fit for Windows. — [GitHub](https://github.com/cutfac/cutfac)

**Short-video makers**
- gyoridavid/short-video-maker: 1,538 stars, last push 2026-12-01, MIT, TypeScript. **Archived**: the README says "This repository is archived, feel free to fork it!" It combines Kokoro TTS, whisper.cpp captions, Pexels background video and Remotion rendering, and exposes both MCP and REST. Docker is the recommended install (`gyoridavid/short-video-maker:latest-tiny`, `latest`, `latest-cuda`). It needs at least 3 GB of free memory and a free Pexels API key. The README states: "Windows is **NOT** supported at the moment (whisper.cpp installation fails occasionally)." On Windows, the only route is Docker Desktop. — [GitHub](https://github.com/gyoridavid/short-video-maker)
- No maintained successor with significant adoption turned up. The GitHub search for "short video maker mcp" returned only tiny wrappers, for example luisitoys12/short-video-maker-wrapper (0 stars, a Docker Compose wrapper) and Sarathi7777/Short-Video-Maker-MCP-Server (1 star). — [GitHub search results, 2026-12-08](https://github.com/luisitoys12/short-video-maker-wrapper)

**Remotion**
- remotion-dev/remotion: 78,242 stars, last push 2026-12-07. GitHub reports the licence as NOASSERTION (a custom licence, not an OSI one). — [GitHub](https://github.com/remotion-dev/remotion)
- Remotion's official MCP is a Streamable HTTP server at `https://remotion.dev/mcp`. Its listed tools are account and licence tools (`list_projects`, `create_project`, `buy_license`, `list_team_members`, `invite_team…`), not rendering tools. The page heading is "You don't need our MCP for creating videos". The page was last updated 2026-12-07. — [Remotion docs: MCP](https://www.remotion.dev/docs/ai/mcp); [Remotion docs: agents/MCP](https://www.remotion.dev/docs/agents/mcp)
- Conflict: search snippets describe a Remotion page saying the hosted MCP was "shut down on October 26, 2026" and recommending `npx remotion skills add`. The live pages fetched on 2026-12-08 (updated 2026-12-07) describe the server as live, and an MCP `initialize` POST to `https://remotion.dev/mcp` returned HTTP 200 in my own probe on 2026-12-08. The most likely reading is that the older `remotion-documentation` docs server was retired in October 2026 and replaced by the account/licence server. — [Remotion docs: agents/MCP](https://www.remotion.dev/docs/agents/mcp)
- Community Remotion MCPs exist, including chrishayuk/chuk-mcp-remotion, stephengpope/remotion-media-mcp and mcp-use/remotion-mcp-app. They are not official, and I did not check their stats. — [Glama listing](https://glama.ai/mcp/servers/@chrishayuk/chuk-mcp-remotion); [GitHub: remotion-media-mcp](https://github.com/stephengpope/remotion-media-mcp); [GitHub: remotion-mcp-app](https://github.com/mcp-use/remotion-mcp-app)

**Blender**
- ahujasid/mcp-for-blender (formerly ahujasid/blender-mcp; the old URL redirects): 37,761 stars, last push 2026-12-04, GPL-3.0, Python. The PyPI package is now `mcp-for-blender`, and `uvx blender-mcp` still works. Install commands documented for both clients: `claude mcp add blender uvx mcp-for-blender` and `codex mcp add blender -- uvx mcp-for-blender`. Windows setup is documented (`winget install --id=astral-sh.uv -e`, then `uvx mcp-for-blender setup`). The README warns against `pip install uv`, because it may not create `uvx`. A Blender add-on starts the socket server when Blender opens. The disclaimer reads "third-party integration and not made by Blender". It also routes to paid generators (Meshy, Hunyuan3D, Tripo, Hyper3D Rodin, World Labs, Nano Banana, MiniMax H3). — [GitHub](https://github.com/ahujasid/mcp-for-blender)
- Alternatives: EL4CTEO/rust-blender-mcp (730 stars, 2026-12-07, Apache-2.0); seehiong/blender-mcp-bridge (153 stars, 2026-09-13, MIT, 93 tools); mifsopo1/MifBlender (119 stars, 2026-12-07, "other" licence, 737 tools). — [rust-blender-mcp](https://github.com/EL4CTEO/rust-blender-mcp); [blender-mcp-bridge](https://github.com/seehiong/blender-mcp-bridge); [MifBlender](https://github.com/mifsopo1/MifBlender)

**Manim**
- abhiemj/manim-mcp-server: 667 stars, last push 2025-05-19, MIT. Stale (about 19 months without a push). — [GitHub](https://github.com/abhiemj/manim-mcp-server)
- paulnegz/manim-mcp: 22 stars, last push 2026-02-25, MIT. Text → code → video, with CLI, agent and MCP modes. Other Manim MCPs (wstcpyt, Avik-creator) were last pushed in May 2025. — [GitHub](https://github.com/paulnegz/manim-mcp); [wstcpyt/manim-mcp](https://github.com/wstcpyt/manim-mcp)

**Image / video generation**
- fal-ai/fal-mcp (official fal org): repo pushed 2026-12-03, MIT, 0 stars (new). A hosted remote server at `https://mcp.fal.ai/mcp-relay`. "Transport: Streamable HTTP · Auth: OAuth (browser sign-in)". No API key and nothing runs locally. Covers 1,000+ models (Kling, Veo, Seedance, FLUX, Nano Banana). Its installer adds fal to Claude Code, Codex CLI, Cursor, VS Code and others. Generations spend fal credits from the active MCP account. — [GitHub: fal-ai/fal-mcp](https://github.com/fal-ai/fal-mcp)
- artokun/comfyui-mcp: 985 stars, last push 2026-12-07, MIT, TypeScript, run via `npx`. Supports macOS, Linux and Windows and auto-detects the local ComfyUI. Windows caveat: `restart_comfyui action:"start"` is "refused on Windows". `--tunnel` creates an "authenticated, publicly reachable Streamable-HTTP server". API keys are stored in `~/.comfyui-mcp/panel-secrets.json`. OAuth is listed as a planned follow-up. — [GitHub](https://github.com/artokun/comfyui-mcp)
- joenorton/comfyui-mcp-server: 411 stars, last push 2026-02-17, Apache-2.0, Python, lightweight. ATH-MaaS/Pixelle-MCP: 1,134 stars, last push 2025-12-17, MIT (slowing). — [joenorton](https://github.com/joenorton/comfyui-mcp-server); [Pixelle-MCP](https://github.com/ATH-MaaS/Pixelle-MCP)
- Replicate: deepfates/mcp-replicate (94 stars) is **archived** (last push 2025-09-24). `replicate/replicate-mcp` returned 404. The largest remaining community option found was sena-labs/replicate-mcp-server (6 stars). — [deepfates/mcp-replicate](https://github.com/deepfates/mcp-replicate); [sena-labs](https://github.com/sena-labs/replicate-mcp-server)
- fal community servers: luminarylane/fal-mcp-server (65 stars, 2026-05-04, MIT); el-el-san/fal-mcp-server is archived. — [luminarylane](https://github.com/luminarylane/fal-mcp-server)
- OpenAI image-generation MCPs: every repo found had 0–1 stars (for example rogadev/openai-image-mcp, meet30997/codex-openai-image-mcp, lpenguin/openai-image-mcp). — [rogadev](https://github.com/rogadev/openai-image-mcp); [meet30997](https://github.com/meet30997/codex-openai-image-mcp)

**TTS / voice**
- elevenlabs/elevenlabs-mcp: 1,559 stars, MIT, Python (`uvx`). **Archived** 2026-08-20. The README says: "This local MCP server is deprecated in favor of the ElevenLabs hosted MCP server … available at `https://api.elevenlabs.io/v1/mcp` … It authenticates with OAuth, so no API keys are copied into your client," and "This repository is no longer actively maintained." The old README's Windows notes (Claude Desktop "Developer Mode", the `spawn uvx ENOENT` fix) apply only to the deprecated local server. — [GitHub: elevenlabs/elevenlabs-mcp](https://github.com/elevenlabs/elevenlabs-mcp); [ElevenLabs hosted MCP docs (linked from README)](https://elevenlabs.io/docs/agents-platform/operate/hosted-mcp)
- mamertofabian/elevenlabs-mcp-server: 119 stars, last push 2026-10-27, MIT (community). — [GitHub](https://github.com/mamertofabian/elevenlabs-mcp-server)
- Free local TTS: mberg/kokoro-tts-mcp (83 stars, last push 2025-09-12, Apache-2.0, stale-ish). Edge-TTS MCPs all have under 10 stars. — [kokoro-tts-mcp](https://github.com/mberg/kokoro-tts-mcp); [yuiseki/edge_tts_mcp_server](https://github.com/yuiseki/edge_tts_mcp_server)
- A repo named `elevenlabs-mcp/elevenlabs-mcp.github.io` (7 stars) describes itself as "ElevenLabs MCP, reviewed independently". It is a lookalike namespace, not the vendor. — [GitHub](https://github.com/elevenlabs-mcp/elevenlabs-mcp.github.io)

**Canva / Figma**
- Canva official "AI Connector" is a remote MCP at `https://mcp.canva.com/mcp`. Claude Code command: `claude mcp add --transport http Canva https://mcp.canva.com/mcp`, then approve in the browser. It requires Canva Pro, Teams, Business or Nonprofit. The same setup page also says the MCP option is "only available on Claude Desktop", which contradicts the Claude Code command on that page. — [Canva dev: AI Connector setup](https://www.canva.dev/docs/connect/canva-mcp-server-setup); [Canva help: MCP agent setup](https://www.canva.com/en/help/mcp-agent-setup/)
- Canva Dev MCP is a separate product for building Canva apps (`claude mcp add canva-dev -- npx -y @canva/cli@latest mcp`), not for creating designs. — [Canva dev: Dev MCP server](https://www.canva.dev/docs/apps/dev-mcp-server/)
- Figma official remote MCP: the Codex docs use `url = "https://mcp.figma.com/mcp"` as their streamable-HTTP example. figma/mcp-server-guide: 2,489 stars, last push 2026-12-03. — [Codex MCP docs](https://learn.chatgpt.com/docs/extend/mcp.md?surface=cli); [GitHub: figma/mcp-server-guide](https://github.com/figma/mcp-server-guide)
- Community Figma: GLips/Figma-Context-MCP ("Framelink"; 16,404 stars, 2026-11-15, MIT, read-only layout context); grab/cursor-talk-to-figma-mcp (7,149 stars, 2026-07-26, MIT, two-way via a Figma plugin); awdr74100/figwright (1,670 stars, 2026-12-07, MIT). — [Figma-Context-MCP](https://github.com/GLips/Figma-Context-MCP); [cursor-talk-to-figma-mcp](https://github.com/grab/cursor-talk-to-figma-mcp); [figwright](https://github.com/awdr74100/figwright)

**Screen recording**
- No mature cross-platform screen-recorder MCP was found. Takinggg/watch-mcp (30 stars, 2026-10-18, MIT) lets agents "watch your videos and screen recordings" through timestamped storyboards. clipy-recorder/clipy-mcp (24 stars, 2026-12-07, MIT) searches recordings made in the Clipy app. scottopell/screen-recorder-mcp and viktor-silakov/mac-screen-recording-mcp are macOS-only. HeeyunCho/record_gemini_cli claims Windows support but has 0 stars. — [watch-mcp](https://github.com/Takinggg/watch-mcp); [clipy-mcp](https://github.com/clipy-recorder/clipy-mcp); [screen-recorder-mcp](https://github.com/scottopell/screen-recorder-mcp); [record_gemini_cli](https://github.com/HeeyunCho/record_gemini_cli)
- microsoft/playwright-mcp (40,696 stars, 2026-12-07, Apache-2.0) is the main maintained browser-automation MCP (useful for capturing web UIs). — [GitHub](https://github.com/microsoft/playwright-mcp)

**Stock media**
- Pexels: garylab/pexels-mcp-server (35 stars, 2025-11-02, no licence); CaullenOmdahl/pexels-mcp-server (**archived**); developer-ishan/mcp-pexels (4 stars, 2026-05-18, MIT); hanoak/pexels-mcp-server (2 stars, 2026-11-01, MIT). — [garylab](https://github.com/garylab/pexels-mcp-server); [CaullenOmdahl](https://github.com/CaullenOmdahl/pexels-mcp-server); [developer-ishan](https://github.com/developer-ishan/mcp-pexels)
- Pixabay: Unlock-MCP/pixabay-mcp-server (16 stars, 2025-06-29, MIT); zym9863/pixabay-mcp (10 stars, 2026-03-22, MIT); maccydee/pixabay-mcp (1 star, 2026-08-18, MIT, adds a 24-hour cache). — [Unlock-MCP](https://github.com/Unlock-MCP/pixabay-mcp-server); [zym9863](https://github.com/zym9863/pixabay-mcp); [maccydee](https://github.com/maccydee/pixabay-mcp)

### Inferences
- On Windows 11 without Docker, the most practical creative stack is: kinocut (local FFmpeg plus approval step, uvx) + fal hosted MCP and/or comfyui-mcp for generation + ElevenLabs hosted MCP (OAuth) or Kokoro for voice + mcp-for-blender only if 3D is needed. short-video-maker now needs Docker Desktop on Windows and would be running unmaintained code.
- Remotion is better driven directly (Remotion Agent Skills plus `npx remotion render` through the agent's shell) than through an MCP. The official MCP only manages projects and licences, and Remotion's licence (NOASSERTION on GitHub) should be checked for company use.
- Stock-media MCPs are thin wrappers over a free REST API with low adoption. A self-written tool, or a hub-side tool, may be safer than installing a 2–35-star package that receives the API key.
- Hosted vendor servers (ElevenLabs, fal, Canva, Figma) move keys out of local config files (OAuth), but OAuth cannot be completed inside a headless `claude -p` run (see Q4). They need a one-time interactive login per client.

### Gaps
- No official Replicate MCP repo was confirmed (`replicate/replicate-mcp` is 404). Replicate may publish one elsewhere, for example on npm; not verified.
- I did not open the ElevenLabs hosted-MCP docs page itself, so its tool list, scopes and pricing are unverified. The claims above come from the archived repo's README.
- Whether OpenAI has an official image-generation MCP was not established. Only tiny community repos were found.
- Stars and licence for the community Remotion MCPs (chuk-mcp-remotion, remotion-media-mcp) were not checked.
- Not verified: whether mcp-for-blender still exposes a raw "execute arbitrary Blender Python" tool (the 2025 version did, from memory). Treat it as likely and check the tool list before enabling it.

## Q2. Which social-platform MCP servers exist (YouTube, Instagram, LinkedIn, TikTok, multi-platform), which use official APIs and which scrape or automate browsers, and which act on public accounts without an approval step?

### Takeaway
For publishing, the low-risk paths go through official APIs: Ayrshare's hosted MCP, Postiz's built-in MCP (cloud or self-hosted, AGPL), YouTube Data API servers with OAuth (anwerj/youtube-uploader-mcp), and Instagram Graph API servers (jlbadano/ig-mcp, adelaidasofia/instagram-mcp). No official or official-API LinkedIn posting MCP with real adoption was found. The popular LinkedIn MCP (stickerdaniel, 4.4k stars) drives your logged-in browser session, which carries account-restriction risk. Most publishing servers have no built-in approval gate. Ayrshare's Claude Code plugin hook and solomonneas/postiz-mcp's "writes off by default" setting are the exceptions, and Codex gets no hook from the Ayrshare plugin.

### Cited Findings

**YouTube**
- ZubeidHendricks/youtube-mcp-server: 618 stars, last push 2026-08-08, MIT, TypeScript, run via `npx` (npm `zubeid-youtube-mcp-server`). Auth is `YOUTUBE_API_KEY`, with optional fallback keys `YOUTUBE_API_KEY2`/`3`. The Docker image "copies `.env` into the runtime image", baking secrets into the image. — [GitHub](https://github.com/ZubeidHendricks/youtube-mcp-server)
- anwerj/youtube-uploader-mcp: 78 stars, last push 2026-11-22, MIT, Go. "Upload, Update or Schedule videos". OAuth2 with a `client_secret.json` from Google Developer Console, multi-channel support, auto-refreshing tokens. It ships a Windows binary (`youtube-uploader-mcp-windows-amd64.exe`) and notes a "Sensitive OAuth Scope & Re-Authentication" requirement. — [GitHub](https://github.com/anwerj/youtube-uploader-mcp)
- pauling-ai/youtube-mcp-server: 41 stars, 2026-10-23, MIT; 40 tools over YouTube Data API v3, Analytics API and Reporting API. kirbah/mcp-youtube: 39 stars, 2026-12-01, MIT, token-optimised Data API output. — [pauling-ai](https://github.com/pauling-ai/youtube-mcp-server); [kirbah](https://github.com/kirbah/mcp-youtube)
- Transcripts: kimtaeyoon83/mcp-server-youtube-transcript (611 stars, 2026-11-21, MIT, TS); jkawamoto/mcp-youtube-transcript (507 stars, 2026-12-05, MIT, Python). — [kimtaeyoon83](https://github.com/kimtaeyoon83/mcp-server-youtube-transcript); [jkawamoto](https://github.com/jkawamoto/mcp-youtube-transcript)

**Instagram**
- jlbadano/ig-mcp: 211 stars, last push 2026-12-08, MIT, Python. Instagram Graph API with hybrid auth: Facebook Login (Page-linked Business account) or Instagram Login. Includes tools to validate, exchange, refresh and debug tokens. Transport is stdio by default. Optional streamable HTTP binds `127.0.0.1:8000/mcp` with DNS-rebinding protection; non-loopback binds need `MCP_HTTP_ALLOW_REMOTE=true` plus an authenticating reverse proxy. — [GitHub](https://github.com/jlbadano/ig-mcp)
- adelaidasofia/instagram-mcp: 24 stars, last push 2026-11-17, MIT, Python (FastMCP, stdio). "Official Instagram Graph API", 29 tools covering publishing, insights, comments and DMs. Requires a Business or Creator account and a long-lived token with `instagram_basic`, `instagram_content_publish`, `instagram_manage_comments` and `instagram_manage_insights`. DMs need `instagram_manage_messages` via Meta App Review ("typically weeks"). A scrubber strips `EAA…`/`IGQV…` tokens from results before they reach the model. Its README warns that unofficial private-API tools (username plus password) violate Instagram's Terms and "risk a ban". — [GitHub](https://github.com/adelaidasofia/instagram-mcp)
- trypeggy/instagram_dm_mcp: 192 stars, last push 2025-08-13, MIT, "Instagram Direct messages MCP". Stale. Not on the Graph API list above. — [GitHub](https://github.com/trypeggy/instagram_dm_mcp)
- HasData/instagram-mcp and HasData/tiktok-mcp are hosted scraping services for public profiles and posts. pipeboard-co/meta-ads-mcp (1,406 stars) covers Meta ads, not organic posting. — [HasData/instagram-mcp](https://github.com/HasData/instagram-mcp); [meta-ads-mcp](https://github.com/pipeboard-co/meta-ads-mcp)

**LinkedIn**
- stickerdaniel/linkedin-mcp-server: 4,421 stars, last push 2026-12-07, Apache-2.0, Python (`uvx mcp-server-linkedin@latest`, plus Docker). It works "through your own browser session" using a Patchright Chromium browser. It reads profiles, companies and jobs, sends messages, and handles connection requests. `send_message` and `reply_to_conversation` send "after confirmation"; `dismiss_job` is "Irreversible". The README recommends the `@latest` tag for auto-updates so the server keeps up with "LinkedIn's current page structure", and tells AI agents to get user confirmation before enabling auto-updates. — [GitHub](https://github.com/stickerdaniel/linkedin-mcp-server)
- Other LinkedIn MCPs found: eliasbiondo/linkedin-mcp-server (228 stars, scraping profiles), gtm-api/linkedin-mcp (62 stars, managed service), felipfr/linkedin-mcpserver (104 stars, last push 2025-03-28, stale). adhikasp/mcp-linkedin returned 404 (deleted or renamed). — [eliasbiondo](https://github.com/eliasbiondo/linkedin-mcp-server); [gtm-api](https://github.com/gtm-api/linkedin-mcp); [felipfr](https://github.com/felipfr/linkedin-mcpserver)

**TikTok**
- Seym0n/tiktok-mcp: 212 stars, last push 2026-08-19, MIT. Analysis only (subtitles, virality factors) through the third-party TikNeuron API key. postoncehq/tiktok-mcp (6 stars, 2026-11-16) and 0xArtex/tiktok-mcp (3 stars) advertise publishing and scheduling. — [Seym0n](https://github.com/Seym0n/tiktok-mcp); [postoncehq](https://github.com/postoncehq/tiktok-mcp); [0xArtex](https://github.com/0xArtex/tiktok-mcp)

**Multi-platform posting**
- Ayrshare (commercial SaaS on official platform APIs): the official "Action MCP" is hosted at `https://api.ayrshare.com/mcp`, Streamable HTTP, stateless, API-key auth. Its 35 tools publish posts, fetch history and analytics, manage comments and DMs, and create profiles. Sub-profiles need a Business plan. A separate Documentation MCP is read-only. — [Ayrshare docs: MCP action server](https://www.ayrshare.com/docs/additional/mcp-action-server)
- Ayrshare Claude Code plugin: `claude plugin marketplace add ayrshare/ayrshare-social-media-api-claude-plugin`, then `claude plugin install ayrshare@ayrshare`. It bundles the MCP config, agents and a "safety hook": "Before anything goes live, the agent validates each post against the target network's rules and asks you to confirm." It includes a read-only `insights-analyst` agent. X/Twitter calls need your own X developer credentials (the "X BYO-key mandate, effective March 31, 2026"). — [Ayrshare docs: Claude Code plugin](https://www.ayrshare.com/docs/additional/mcp-claude-code-plugin.md)
- Ayrshare pricing per a third-party comparison: "$129/mo" Launch plan with a 28-day trial. Not verified on Ayrshare's own site. Ayrshare is also reachable through Pipedream and Composio hosted MCPs, and a community server, vanman2024/ayrshare-mcp, has 2 stars. — [SocialPilot comparison](https://www.socialpilot.co/insights/best-social-media-mcp-servers); [Pipedream MCP: Ayrshare](https://mcp.pipedream.com/app/ayrshare); [Composio: Ayrshare + Claude Code](https://composio.dev/toolkits/ayrshare/framework/claude-code); [vanman2024](https://github.com/vanman2024/ayrshare-mcp)
- Postiz (open-source scheduler): gitroomhq/postiz-app has 43,273 stars, last push 2026-12-07, AGPL-3.0, and is self-hostable. The official MCP is at `https://api.postiz.com/mcp` with an `Authorization: Bearer <API key>` header, or with the key in the URL path (`/mcp/your-api-key`). One setup page uses `https://mcp.postiz.com/mcp/your-api-key` instead (hostname conflict, unresolved). Self-hosted instances use their `NEXT_PUBLIC_BACKEND_URL`. OAuth tokens (prefix `pos_`) are also accepted. Regenerating a key breaks every client using it. — [GitHub: postiz-app](https://github.com/gitroomhq/postiz-app); [Postiz MCP intro](https://docs.postiz.com/mcp/introduction); [Postiz MCP setup](https://docs.postiz.com/mcp/setup)
- solomonneas/postiz-mcp (community, 2 stars, 2026-12-01, MIT, Node 20+, stdio plus HTTP): "writes off by default". It needs `POSTIZ_ENABLE_WRITE=true` to post, and `POSTIZ_ENABLE_DELETE=true` plus `confirm: true` on each delete. It includes a 30-per-hour rate-limit guard and points to gitroomhq/postiz-agent as the official Postiz CLI. antoniolg/postiz-mcp is archived. — [solomonneas/postiz-mcp](https://github.com/solomonneas/postiz-mcp); [antoniolg/postiz-mcp](https://github.com/antoniolg/postiz-mcp)
- Aggregators: ComposioHQ/composio (31,493 stars, 2026-12-08, MIT; "1000+ toolkits") and PipedreamHQ/pipedream (11,809 stars, 2026-12-07) both offer hosted MCP connectors, including Canva and Ayrshare. Composio's Claude Code route needs a Composio API key and an extra auth step. — [Composio](https://github.com/ComposioHQ/composio); [Pipedream](https://github.com/PipedreamHQ/pipedream); [Composio: Canva + Claude Code](https://composio.dev/toolkits/canva/framework/claude-code)

**Official API vs scraping / browser automation (summary of the above)**
- Official APIs: Ayrshare, Postiz (platform OAuth inside Postiz), anwerj/youtube-uploader-mcp (YouTube Data API OAuth), ZubeidHendricks/pauling-ai/kirbah (YouTube Data API key), jlbadano/ig-mcp and adelaidasofia/instagram-mcp (Graph API), Composio and Pipedream connectors.
- Browser session or scraping: stickerdaniel/linkedin-mcp-server (your logged-in session), eliasbiondo/linkedin-mcp-server (scraping), HasData Instagram and TikTok (hosted scraping), Seym0n/tiktok-mcp (third-party TikNeuron API).

### Inferences
- Servers that can publish or message on public accounts and showed **no built-in approval step** in their README excerpts: Ayrshare hosted MCP when used without the Claude Code plugin (for example from Codex), the Postiz official MCP, anwerj/youtube-uploader-mcp, jlbadano/ig-mcp, adelaidasofia/instagram-mcp (publishing; only DMs are gated by App Review), and postoncehq/0xArtex TikTok. Under headless `codex exec` with `default_tools_approval_mode = "approve"`, or `claude -p` with the tool allow-listed, these post with no human in the loop. Gate them in the hub's own approval queue, expose only read tools via `enabled_tools`/`disabled_tools` or `--allowedTools`, or use a server with write-off defaults (solomonneas/postiz-mcp).
- stickerdaniel's "after confirmation" sends likely depend on the client showing an MCP elicitation or confirmation. In a headless run, confirm how that resolves before allowing `send_message`. Not verified.
- Browser-session LinkedIn automation is the highest account-risk item. LinkedIn's terms prohibit automated access (general knowledge; not fetched here), and the server's need to track LinkedIn's page structure confirms it is scraping the web UI.
- For a single creator, the simplest official-API route covering YouTube, Instagram, LinkedIn and TikTok in one MCP is Ayrshare (paid) or self-hosted Postiz (free, AGPL; you register each platform's developer app yourself).

### Gaps
- No official YouTube (Google) or LinkedIn (Microsoft) MCP server for posting was found. Whether one exists as of December 2026 is unconfirmed.
- Zapier's MCP (hosted) was not researched in this run, so it has no citation here.
- Postiz MCP hostname (`api.postiz.com` vs `mcp.postiz.com`) and its exact tool list were not resolved.
- I did not confirm whether trypeggy/instagram_dm_mcp uses the unofficial private API with username and password (likely, from memory), or what auth Seym0n/postoncehq TikTok servers use against TikTok's Content Posting API.
- Ayrshare's own pricing page was not checked.

## Q3. Per-server metadata and known security concerns (tokens, prompt injection, over-broad permissions)

### Takeaway
2026 security literature ranks tool poisoning and indirect prompt injection as the top MCP risk, with command injection and path traversal as the largest class of reported server bugs. For this pipeline, the concrete risks are: social-posting tools that act publicly without a gate, keys placed in URLs or baked into Docker images, publicly tunnelled servers, `@latest` auto-updating packages, browser-session cookies, and arbitrary-code tools (Blender, ComfyUI custom nodes, FFmpeg filter strings).

### Cited Findings

**Catalogue summary (GitHub data as of 2026-12-08; details and sources in Q1 and Q2)**

| Server | Maintainer | Stars / last push | Licence | Transport / runtime | Auth | Windows | Status / flags |
|---|---|---|---|---|---|---|---|
| KyaniteLabs/kinocut | community | 302 / 2026-12-07 | Apache-2.0 | stdio, Python 3.11+ via uvx, FFmpeg | none (local) | yes (stated) | approve-the-cut step |
| video-creator/ffmpeg-mcp | community | 158 / 2026-05-20 | MIT | stdio, Python | none | not stated | — |
| gyoridavid/short-video-maker | community | 1,538 / 2026-12-01 | MIT | MCP + REST, Docker | Pexels key | **not supported natively**; Docker only | **archived** |
| remotion.dev/mcp | official | (remotion repo 78,242) | custom (NOASSERTION) | Streamable HTTP | account sign-in | n/a (remote) | projects/licences only |
| ahujasid/mcp-for-blender | community (not Blender Fdn) | 37,761 / 2026-12-04 | GPL-3.0 | stdio, uvx + Blender add-on socket | optional paid generators | yes (winget uv) | renamed from blender-mcp |
| abhiemj/manim-mcp-server | community | 667 / 2025-05-19 | MIT | stdio, Python | none | not stated | **stale** |
| artokun/comfyui-mcp | community | 985 / 2026-12-07 | MIT | stdio via npx; optional HTTP/tunnel | keys in local JSON | yes (restart limited) | `--tunnel` exposes publicly |
| fal-ai/fal-mcp | official (fal) | 0 / 2026-12-03 | MIT | Streamable HTTP (hosted) | OAuth | n/a (remote) | spends fal credits |
| elevenlabs/elevenlabs-mcp | official | 1,559 / 2026-08-20 | MIT | stdio, uvx | API key | yes | **archived**; use hosted `api.elevenlabs.io/v1/mcp` (OAuth) |
| Canva AI Connector | official | n/a | proprietary | Streamable HTTP `mcp.canva.com/mcp` | OAuth | n/a | paid Canva plan |
| Figma remote MCP | official | guide repo 2,489 / 2026-12-03 | — | Streamable HTTP `mcp.figma.com/mcp` | OAuth / bearer | n/a | — |
| GLips/Figma-Context-MCP | community | 16,404 / 2026-11-15 | MIT | stdio, npx | Figma token | — | read-only context |
| ZubeidHendricks/youtube-mcp-server | community | 618 / 2026-08-08 | MIT | stdio npx; HTTP in Docker | API key(s) | yes (config path given) | Docker bakes `.env` |
| anwerj/youtube-uploader-mcp | community | 78 / 2026-11-22 | MIT | stdio, Go binary | Google OAuth2 | yes (.exe) | **publishes, no gate seen** |
| kimtaeyoon83/mcp-server-youtube-transcript | community | 611 / 2026-11-21 | MIT | stdio, Node | none | — | read-only |
| jlbadano/ig-mcp | community | 211 / 2026-12-08 | MIT | stdio; optional loopback HTTP | Graph API token | — | **publishes, no gate seen** |
| adelaidasofia/instagram-mcp | community | 24 / 2026-11-17 | MIT | stdio, Python | Graph API token | — | token scrubber; DMs review-gated |
| stickerdaniel/linkedin-mcp-server | community | 4,421 / 2026-12-07 | Apache-2.0 | stdio/HTTP, uvx/Docker | **your browser session** | — | account risk; `@latest` auto-update |
| Ayrshare Action MCP | official (SaaS) | n/a | proprietary | Streamable HTTP | API key (+ X BYO keys) | n/a | confirm hook only in Claude Code plugin |
| Postiz MCP | official (OSS app) | postiz-app 43,273 / 2026-12-07 | AGPL-3.0 | Streamable HTTP (cloud or self-host) | API key (header **or URL path**) / OAuth | n/a | **publishes, no gate documented** |
| solomonneas/postiz-mcp | community | 2 / 2026-12-01 | MIT | stdio/HTTP, Node 20+ | Postiz API key | yes (config path given) | writes off by default |
| Seym0n/tiktok-mcp | community | 212 / 2026-08-19 | MIT | stdio, Node | TikNeuron key (3rd party) | — | analysis only |

**Security literature**
- Microsoft's June 2026 "State of MCP security" lists prompt injection and tool poisoning as the first risk. It says unsanitised input passed to a shell or file path (command injection, path traversal) has been one of the largest classes of MCP vulnerabilities reported in 2026. — [Microsoft Security blog](https://techcommunity.microsoft.com/blog/microsoft-security-blog/the-state-of-mcp-security-in-2026/4531327)
- A March 2026 arXiv paper tested seven MCP clients, including Claude Desktop and Claude Code, against tool poisoning. It found tool poisoning (malicious instructions in tool descriptions, parameters or prompts) to be the most prevalent and impactful client-side vulnerability. It was published in May 2026 in the *Journal of Cybersecurity and Privacy*. — [arXiv 2603.22489](https://arxiv.org/html/2603.22489v1); [MDPI JCP](https://www.mdpi.com/2624-800X/6/3/84)
- Elastic Security Labs cites a March 2025 survey in which 43% of tested MCP implementations had command-injection flaws (an older figure). — [Elastic Security Labs](https://www.elastic.co/security-labs/mcp-tools-attack-defense-recommendations)
- A systematisation-of-knowledge paper separates adversarial threats (tool poisoning) from "epistemic" hazards, such as a model wrongly believing it is authorised to act. — [arXiv 2512.08290](https://arxiv.org/html/2512.08290v1)
- Claude Code's MCP docs: "Verify you trust each server before connecting it. Servers that fetch external content can expose you to prompt injection risk." — [Claude Code MCP docs](https://code.claude.com/docs/en/mcp)

**Server-specific concerns observed in READMEs or docs**
- Postiz allows the API key in the URL path (`/mcp/your-api-key`). Keys in URLs tend to end up in logs and config files that get shared. — [Postiz MCP setup](https://docs.postiz.com/mcp/setup)
- The ZubeidHendricks YouTube Docker build copies `.env` into the image. — [GitHub](https://github.com/ZubeidHendricks/youtube-mcp-server)
- `comfyui-mcp --tunnel` creates a "publicly reachable Streamable-HTTP server", and keys are stored in plaintext JSON under the user profile. — [GitHub](https://github.com/artokun/comfyui-mcp)
- The LinkedIn MCP stores a logged-in browser session and recommends `@latest` auto-updates, so a compromised release would run with your LinkedIn session. — [GitHub](https://github.com/stickerdaniel/linkedin-mcp-server)
- Positive patterns: adelaidasofia/instagram-mcp scrubs tokens from tool output; jlbadano/ig-mcp binds HTTP to loopback with DNS-rebinding protection; kinocut and solomonneas/postiz-mcp require explicit confirm or apply flags; ElevenLabs and fal hosted servers use OAuth so "no API keys are copied into your client". — [adelaidasofia](https://github.com/adelaidasofia/instagram-mcp); [jlbadano](https://github.com/jlbadano/ig-mcp); [kinocut](https://github.com/KyaniteLabs/kinocut); [solomonneas](https://github.com/solomonneas/postiz-mcp); [elevenlabs-mcp](https://github.com/elevenlabs/elevenlabs-mcp); [fal-mcp](https://github.com/fal-ai/fal-mcp)

### Inferences
- Read-heavy servers (YouTube comments and transcripts, Instagram comments, LinkedIn messages, web pages) are the main prompt-injection inlets. Untrusted text in comments can steer an agent that also holds posting tools. Separating read agents from write agents, as Ayrshare's read-only `insights-analyst` agent does, is a sensible pattern.
- Pin versions (`uvx --from pkg==x.y.z`, `npx pkg@x.y.z`) rather than `@latest` for anything holding social-account credentials.

### Gaps
- No CVE or advisory search was done for the specific servers listed. Their individual vulnerability history is unknown.
- I found no independent audit of the hosted Ayrshare, Postiz, fal, Canva or ElevenLabs MCP servers.

## Q4. How are MCP servers configured in Claude Code vs Codex CLI (headless), and can one server be shared by both?

### Takeaway
Both clients support stdio and Streamable HTTP servers, but they use separate config stores: Claude Code uses JSON (`~/.claude.json`, project `.mcp.json`, `--mcp-config`), and Codex uses TOML (`~/.codex/config.toml`, trusted-project `.codex/config.toml`, `-c` overrides). Headless runs need explicit tool approval in both: `--allowedTools mcp__<server>__<tool>` in Claude, and `default_tools_approval_mode = "approve"` (or per-tool `approval_mode`) in Codex, because `codex exec` otherwise rejects MCP calls. One server can be shared. A stdio server is spawned once per client from each client's config, and a single HTTP server instance can be connected to by both. OAuth logins have to be done once per client, interactively.

### Cited Findings

**Claude Code**
- Add commands: `claude mcp add --transport http <name> <url>`; stdio: `claude mcp add [options] <name> -- <command> [args...]`, for example `claude mcp add --env AIRTABLE_API_KEY=YOUR_KEY --transport stdio airtable -- npx -y airtable-mcp-server`; and `claude mcp add-json <name> '<json>'`. SSE is deprecated. A `url` entry without `type` is read as stdio, which is a configuration error. `streamable-http` is accepted as an alias for `http`. — [Claude Code MCP docs](https://code.claude.com/docs/en/mcp)
- Scopes: local (default, `~/.claude.json`, this project only), project (`.mcp.json` in the repo, shared via version control), user (`~/.claude.json`, all projects). Entries are not merged; the highest-precedence source wins (local > project > user > plugin > claude.ai connectors). — [Claude Code MCP docs](https://code.claude.com/docs/en/mcp)
- `.mcp.json` supports `${VAR}` and `${VAR:-default}` expansion in `command`, `args`, `env`, `url` and `headers`. — [Claude Code MCP docs](https://code.claude.com/docs/en/mcp)
- Headless: "In `claude -p` runs, Agent SDK sessions, and cloud sessions … Claude Code can't show that prompt: it loads project-scoped servers without asking." To exclude them, use `disabledMcpjsonServers`, `--setting-sources`, or `--strict-mcp-config` (which loads only the `--mcp-config` servers). OAuth "can't run … there"; complete sign-in interactively first. — [Claude Code MCP docs](https://code.claude.com/docs/en/mcp)
- Timeouts: `MCP_TIMEOUT` sets the startup timeout (ms). A per-server `"timeout"` field (ms) in `.mcp.json` overrides `MCP_TOOL_TIMEOUT`. — [Claude Code MCP docs](https://code.claude.com/docs/en/mcp)
- Output limits: a warning appears when a tool output exceeds 10,000 tokens. The default maximum is 25,000 tokens (`MAX_MCP_OUTPUT_TOKENS`). Text results over 50,000 characters are saved to a file. Tools with full names over 128 characters (`mcp__<server>__<tool>`) are left out. — [Claude Code MCP docs](https://code.claude.com/docs/en/mcp)
- Windows-specific: on shutdown, Claude Code on Windows closes the server's stdin, then ends the process tree after 300 ms (before v2.1.296 it killed the tree immediately). — [Claude Code MCP docs (mcp.md)](https://code.claude.com/docs/en/mcp.md)
- OAuth: `/mcp` in a session or `claude mcp login <name>`; `--callback-port` for pre-registered redirect URIs; Client ID Metadata Documents (CIMD) and pre-configured client credentials are supported. — [Claude Code MCP docs](https://code.claude.com/docs/en/mcp)
- `claude mcp serve` exposes Claude Code itself as an MCP server. — [Claude Code MCP docs](https://code.claude.com/docs/en/mcp)

**Codex CLI**
- Config is `~/.codex/config.toml`; project-scoped `.codex/config.toml` applies in "trusted projects only". Each server is a `[mcp_servers.<name>]` table. stdio keys: `command`, `args`, `env`, `env_vars` (forward named variables), `cwd`. HTTP keys: `url`, `bearer_token_env_var`, `http_headers`, `env_http_headers`, `auth` (`oauth` default, or `chatgpt`). Shared keys: `startup_timeout_sec` (default 10), `tool_timeout_sec` (default 60), `enabled`, `required`, `enabled_tools`, `disabled_tools` (applied after `enabled_tools`), `default_tools_approval_mode` (`auto`, `prompt`, `writes` — prompts for tools not marked read-only — or `approve`), and per-tool `[mcp_servers.<name>.tools.<tool>] approval_mode`. — [Codex MCP docs](https://learn.chatgpt.com/docs/extend/mcp.md?surface=cli)
- Doc example (verbatim):
  ```toml
  [mcp_servers.figma]
  url = "https://mcp.figma.com/mcp"
  bearer_token_env_var = "FIGMA_OAUTH_TOKEN"
  ```
  — [Codex MCP docs](https://learn.chatgpt.com/docs/extend/mcp.md?surface=cli)
- CLI commands: `codex mcp add <server-name> --env VAR1=VALUE1 -- <stdio server-command>`, `codex mcp list`, and `codex mcp login <server-name>` (add `--no-browser` on a terminal without a local browser). OAuth supports CIMD and Dynamic Client Registration, `--oauth-client-id`, `--scopes`, `mcp_oauth_callback_port` and `mcp_oauth_callback_url`. — [Codex MCP docs](https://learn.chatgpt.com/docs/extend/mcp.md?surface=cli)
- The config reference documents `approval_policy.granular.mcp_elicitations` and other granular approval keys, says `approval_policy = "untrusted"` is no longer supported, and documents a native `windows.sandbox` key. — [Codex config reference](https://learn.chatgpt.com/docs/config-file/config-reference.md)
- A GitHub issue reported `default_tools_approval_mode = "never"` being accepted silently while MCP calls were still cancelled. "never" is not one of the documented values. — [openai/codex #24135](https://github.com/openai/codex/issues/24135)
- Local evidence from this project (agent-hub, Windows 11): `codex exec` "otherwise rejects every MCP call". The hub passes per-run overrides `-c mcp_servers.hub.command=…`, `-c mcp_servers.hub.args=…`, `-c mcp_servers.hub.env=…`, `-c mcp_servers.hub.default_tools_approval_mode="approve"` with `sandbox_mode = "workspace-write"`. For Claude it uses `-p --mcp-config <file> --strict-mcp-config --permission-mode dontAsk --allowedTools mcp__hub__<tool>,…`. — [agent-hub lib/adapters.mjs (local file C:\Users\csdee\PESU\agent-hub\lib\adapters.mjs, lines 62–90)](file:///C:/Users/csdee/PESU/agent-hub/lib/adapters.mjs); [agent-hub README.md line 45](file:///C:/Users/csdee/PESU/agent-hub/README.md)

**Sharing one server between both clients**
- Vendors document both clients side by side: mcp-for-blender gives `claude mcp add blender uvx mcp-for-blender` and `codex mcp add blender -- uvx mcp-for-blender`. fal's installer writes config for both Claude Code and Codex CLI. comfyui-mcp mentions a "loopback streamable-HTTP MCP that the orchestrator hosts for Codex". solomonneas/postiz-mcp ships a "Codex streamable HTTP configuration". — [mcp-for-blender](https://github.com/ahujasid/mcp-for-blender); [fal-mcp](https://github.com/fal-ai/fal-mcp); [comfyui-mcp](https://github.com/artokun/comfyui-mcp); [solomonneas/postiz-mcp](https://github.com/solomonneas/postiz-mcp)

### Inferences
- Sharing pattern for a headless hub: keep one canonical server list in the hub. Render it to a JSON `--mcp-config` file for Claude (with `--strict-mcp-config` so stray `.mcp.json` files in a task folder cannot add servers), and to `-c mcp_servers.<name>.*` overrides for Codex. This is what agent-hub already does for its own `hub` server.
- For stdio servers, each client spawns its own process, so stateful servers (Blender add-on socket, ComfyUI instance, browser session) may contend for the same resource when both agents run at once. Running such servers once as loopback Streamable HTTP and pointing both clients at the URL avoids duplicate processes.
- Approval parity: Claude's `--allowedTools` is an allow-list by tool name. Codex's equivalent is `enabled_tools` (visibility) plus `approval_mode` (auto-approval). Writes to public accounts should be neither allow-listed in Claude nor set to `approve` in Codex. Route them through the hub's own approval queue instead (the repo's current branch adds an "Approve all" button for waiting approvals).
- OAuth-based hosted servers (ElevenLabs, fal, Canva, Figma, Remotion) need a one-time interactive `/mcp` or `claude mcp login` and `codex mcp login` per client before headless runs. Tokens are stored separately by each client.

### Gaps
- The current Claude Code docs page did not show a Windows `cmd /c` wrapper requirement for `npx`-based stdio servers. Older guidance had one. Whether it is still needed on Windows 11 with current versions was not verified, so test `npx`-launched servers directly.
- Whether Codex `writes` mode behaves well in `codex exec` (it would prompt, so it may be rejected like `prompt`) was not verified.
- Codex documentation fetched here had no Windows-specific MCP notes.

## Q5. Which MCP registries and directories are worth searching, and how trustworthy are they?

### Takeaway
Use the official MCP Registry for provenance (namespace ownership is verified) and the large awesome lists (punkpeye) for discovery. Treat Smithery, Glama, mcp.so, LobeHub, mcpservers.org and trust badges as discovery aids, not security vetting. None of them reliably scans code, and lookalike or typosquatted listings exist.

### Cited Findings
- The official MCP Registry verifies namespace ownership: only the owner of a GitHub account or domain can publish under that namespace. It leaves security scanning to downstream marketplaces, and maintainers can manually remove spam or malicious entries. — [modelcontextprotocol.io registry about](https://modelcontextprotocol.io/registry/about)
- modelcontextprotocol/registry: 7,544 stars, last push 2026-12-06. Several servers above carry registry names in their READMEs, for example `io.github.stickerdaniel/linkedin-mcp-server`, `tech.kyanitelabs/kinocut` and `io.github.adelaidasofia/instagram-mcp`. — [GitHub: registry](https://github.com/modelcontextprotocol/registry); [stickerdaniel README](https://github.com/stickerdaniel/linkedin-mcp-server); [kinocut README](https://github.com/KyaniteLabs/kinocut); [adelaidasofia README](https://github.com/adelaidasofia/instagram-mcp)
- Awesome lists: punkpeye/awesome-mcp-servers (98,919 stars, last push 2026-12-07, MIT, active); punkpeye/awesome-remote-mcp-servers (5,136 stars, 2026-12-07); jaw9c/awesome-remote-mcp-servers (1,224 stars, 2026-11-09); wong2/awesome-mcp-servers (4,421 stars, last push 2026-07-13); appcypher/awesome-mcp-servers (5,854 stars, **archived**). — [punkpeye](https://github.com/punkpeye/awesome-mcp-servers); [punkpeye remote](https://github.com/punkpeye/awesome-remote-mcp-servers); [jaw9c](https://github.com/jaw9c/awesome-remote-mcp-servers); [wong2](https://github.com/wong2/awesome-mcp-servers); [appcypher](https://github.com/appcypher/awesome-mcp-servers)
- An arXiv study of mcp.so, Smithery, npm and other registries found that the lack of vetting let attackers hijack benign servers or trick users into installing malicious ones. — [arXiv 2510.16558](https://arxiv.org/html/2510.16558v1)
- UpGuard found only about 8% of a sample of 847 Smithery servers carried its "official" badge, in a post about typosquatting in the MCP ecosystem (one vendor's sample). — [UpGuard](https://www.upguard.com/blog/typosquatting-in-the-mcp-ecosystem)
- A third-party analysis hosted on Glama argued the registry does no code review and advised reading source before installing. This conflicts in part with the registry's own description of moderation (manual removal). — [Glama-hosted registry security analysis](https://glama.ai/mcp/servers/@portel-dev/ncp/blob/290845e3bef09f59d08c3e58660d36de9fb0b3d8/docs/REGISTRY-SECURITY-ANALYSIS.md)
- Example of a lookalike: the `elevenlabs-mcp` GitHub org (not ElevenLabs) hosts an "independent review" site for the ElevenLabs MCP. Trust-score badges (MseeP, archestra.ai) appear in READMEs such as jlbadano/ig-mcp and anwerj/youtube-uploader-mcp; they are vendor signals, not audits. — [elevenlabs-mcp.github.io repo](https://github.com/elevenlabs-mcp/elevenlabs-mcp.github.io); [jlbadano/ig-mcp](https://github.com/jlbadano/ig-mcp); [anwerj/youtube-uploader-mcp](https://github.com/anwerj/youtube-uploader-mcp)

### Inferences
- Practical vetting rule for this pipeline: prefer vendor-org repos or vendor docs (elevenlabs, fal-ai, canva.dev, figma, ayrshare.com, docs.postiz.com, remotion.dev). Next, check the GitHub org, stars, last push, archived flag and licence (as in the table above). Read the tool list before allowing any write tool. Install by pinned version, not by a directory's one-click installer (for example the `npx -y @smithery/cli install …` line in the ZubeidHendricks README).

### Gaps
- I did not inspect Smithery's, Glama's or mcp.so's current (December 2026) verification features directly.
- No count of confirmed malicious servers in any registry was found. Sources describe weak vetting rather than measured prevalence.
