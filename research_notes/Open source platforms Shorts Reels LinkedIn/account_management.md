# Self-hosted open-source platforms for maintaining YouTube, Instagram and LinkedIn accounts (scheduling, approval, comments), as of 13 December 2026

Scope: pick a self-hosted base for one Short + one Reel + one LinkedIn post a day, plus one fallback. Constraints: Windows 11 Home laptop (Ryzen 5 8640HS, 15 GB RAM, Docker Desktop + WSL2, 171 GB free), own tools on 127.0.0.1, official APIs only, and every public post stops for Deepak's approval. This extends `research_notes\Short form content pipeline tools\publishing_apis.md` (section 4), `mcp_servers.md` and `reports\Pipeline architecture.md`. It does not repeat their platform-API facts (quotas, token lifetimes, Reels specs).

Method: repo facts were read with `gh api` on 2026-12-13, and source files with `gh api repos/.../contents/...`. Postiz docs were read from their source repo, gitroomhq/postiz-docs (MIT, pushed 2026-12-11), which builds docs.postiz.com. Nothing was installed, run or signed into.

**Updates to earlier notes:**
- Postiz's MCP host is now documented as `mcp.postiz.com`, which settles the earlier `api.` vs `mcp.` conflict.
- The default `docker-compose.yaml` sets `API_LIMIT: 30`, which explains the "30/hour" figure. The docs give 90/hour as the default.
- Postiz's personal-LinkedIn connector needs the vetted **Advertising API** product (see Q1). That is new, and it blocks the plan.
- **TryPost** (trypostit/trypost), a 2026 newcomer, is the only open-source scheduler found that **enforces approval on the server**, including for MCP.

## Q1. Postiz in depth: YouTube Shorts, Instagram Login, LinkedIn video, drafts and approval, comments, analytics, Public API, MCP, CLI, AI agent

### Takeaway
Postiz publishes all three formats through official APIs. YouTube uses the Data API resumable upload with privacy, made-for-kids, AI-disclosure and thumbnail fields. Instagram uses Instagram Login (no Facebook Page) with Reels, `is_ai_generated` and trial reels. LinkedIn uses the Videos and Posts APIs. Two gaps matter for this plan:
1. **Approval is a convention, not a state.** Nothing blocks publishing, and the MCP, API and CLI all accept `type: "now"`.
2. **The personal LinkedIn connector refuses to connect** unless the LinkedIn app holds Advertising API scopes. Those are vetted, not self-serve.

Comment handling is thin. It can post comments and has Instagram reply/DM automations. There is no YouTube comment support and no unified inbox. Analytics cover YouTube and Instagram, but not personal LinkedIn.

### Cited Findings
**Repo status (gh, 2026-12-13)**
- gitroomhq/postiz-app: 43,665 stars, 8,444 forks, last push 2026-12-13T05:29Z, AGPL-3.0, not archived, 73.9 MB, 232 open issues. Releases are frequent: v2.26.0 (2026-11-13) through v2.26.4 (2026-12-11). Top-level `apps/` holds backend, commands, extension, frontend, orchestrator and sdk. — [GitHub: postiz-app](https://github.com/gitroomhq/postiz-app); [releases](https://github.com/gitroomhq/postiz-app/releases)
- The providers folder has 37 providers, including `youtube`, `instagram` (Facebook-linked), `instagram.standalone`, `linkedin`, `linkedin.page`, `tiktok`, `threads` and `x`. — [providers dir](https://github.com/gitroomhq/postiz-app/tree/main/libraries/nestjs-libraries/src/integrations/social)

**YouTube (Shorts)**
- OAuth scopes requested: `userinfo.profile`, `userinfo.email`, `youtube`, `youtube.force-ssl`, `youtube.readonly`, `youtube.upload`, `youtubepartner`, `yt-analytics.readonly`, with `access_type: 'offline'`. — [youtube.provider.ts](https://github.com/gitroomhq/postiz-app/blob/main/libraries/nestjs-libraries/src/integrations/social/youtube.provider.ts)
- Upload: a resumable session to `upload/youtube/v3/videos?uploadType=resumable&part=id,snippet,status&notifySubscribers=true`. The body sets `snippet.title`, `description` and `tags`, plus `status.privacyStatus` (from setting `type`), `selfDeclaredMadeForKids` and `containsSyntheticMedia: true` when `made_with_ai` is set. **No `publishAt`, no `categoryId`, and `notifySubscribers` is hard-coded to true.** Postiz holds the post and uploads at the scheduled time. — [youtube.provider.ts](https://github.com/gitroomhq/postiz-app/blob/main/libraries/nestjs-libraries/src/integrations/social/youtube.provider.ts)
- Settings DTO: `title` (1–100 characters), `type` ∈ {`public`, `private`, `unlisted`}, `selfDeclaredMadeForKids` ∈ {`yes`, `no`}, optional `thumbnail`, `tags` (≤500 characters in total), `made_with_ai`. — [youtube.settings.dto.ts](https://github.com/gitroomhq/postiz-app/blob/main/libraries/nestjs-libraries/src/dtos/posts/providers-settings/youtube.settings.dto.ts)
- Shorts thumbnails: the code waits for YouTube processing before setting a custom thumbnail ("YouTube only applies a custom thumbnail to a Short once the video finished processing"). It reports an error if the channel is not phone-verified. — [youtube.provider.ts](https://github.com/gitroomhq/postiz-app/blob/main/libraries/nestjs-libraries/src/integrations/social/youtube.provider.ts)
- Built-in agent rule: "If the video was made or altered with AI, ask the user if they want to mark it as AI, and set made_with_ai to true only when they say yes." YouTube posts take exactly one mp4. — [youtube.provider.ts](https://github.com/gitroomhq/postiz-app/blob/main/libraries/nestjs-libraries/src/integrations/social/youtube.provider.ts)
- Self-host setup: create a Google "Web application" OAuth client; add yourself as a test user; enable YouTube Data API v3, YouTube Analytics API and YouTube Reporting API. Brand accounts need extra steps (external app, test user, Workspace admin trust; "Wait at least 5 hours"). — [Postiz docs: YouTube](https://docs.postiz.com/self-host/providers/youtube)

**Instagram**
- Two connectors share one Meta app:
  - "Instagram (Facebook Business)" uses `FACEBOOK_APP_ID`/`SECRET` and needs `instagram_basic`, `pages_show_list`, `pages_read_engagement`, `business_management`, `instagram_content_publish`, `instagram_manage_comments` and `instagram_manage_insights`.
  - "Instagram Standalone" uses Instagram Business Login with `INSTAGRAM_APP_ID`/`SECRET` and needs a professional account.

  — [Postiz docs: Instagram](https://docs.postiz.com/self-host/providers/instagram); [Provider overview](https://docs.postiz.com/self-host/providers/overview)
- Standalone scopes: `instagram_business_basic`, `instagram_business_content_publish`, `instagram_business_manage_comments`, `instagram_business_manage_insights`, plus optional `instagram_business_manage_messages`. It calls `graph.instagram.com`. — [instagram.standalone.provider.ts](https://github.com/gitroomhq/postiz-app/blob/main/libraries/nestjs-libraries/src/integrations/social/instagram.standalone.provider.ts)
- Reel container: `video_url=${m.path}&media_type=REELS` with `cover_url` or `thumb_offset`, optional `trial_params`, `collaborators`, and `&is_ai_generated=true`. The AI flag is not sent on carousel children. Stories are supported. — [instagram.provider.ts](https://github.com/gitroomhq/postiz-app/blob/main/libraries/nestjs-libraries/src/integrations/social/instagram.provider.ts)
- Supported: feed posts, Reels, Stories, and reel audio (Facebook Business connection only). Not supported: story link stickers, and "Automatic comment auto-reply: there is no agent that watches for incoming comments and replies on your behalf." Replies need "an explicit user action." — [Postiz docs: Instagram](https://docs.postiz.com/self-host/providers/instagram)
- Conflict: the standalone provider source has comment/DM "automations". It subscribes to `['comments', 'messages']` webhooks and offers "Reply to the comment" (a public reply) and a private-DM action. The schema has `Automation`/`AutomationRun` models. This looks like a keyword-triggered automation feature that the provider docs do not describe. — [instagram.standalone.provider.ts](https://github.com/gitroomhq/postiz-app/blob/main/libraries/nestjs-libraries/src/integrations/social/instagram.standalone.provider.ts); [schema.prisma](https://github.com/gitroomhq/postiz-app/blob/main/libraries/nestjs-libraries/src/database/prisma/schema.prisma)
- Meta app notes: "for public applications, you will need to verify your business." Accounts may need an "Instagram Tester" role, with the invitation accepted in Instagram settings. "Channel connects, but posts fail with permission errors" until advanced permissions are approved or the account is a developer/tester. — [Postiz docs: Instagram](https://docs.postiz.com/self-host/providers/instagram)

**LinkedIn (personal profile)**
- Scopes requested by the *personal* provider: `openid`, `profile`, `w_member_social`, `r_basicprofile`, `rw_organization_admin`, `w_organization_social` and `r_organization_social`. `LINKEDIN_API_VERSION = '202611'`. It uses `/rest/videos?action=initializeUpload` → chunked upload → `finalizeUpload` → `/rest/posts`, allows at most one attachment per video post, and can add text comments. — [linkedin.provider.ts](https://github.com/gitroomhq/postiz-app/blob/main/libraries/nestjs-libraries/src/integrations/social/linkedin.provider.ts)
- `checkScopes` throws `NotEnoughScopes` unless **every** requested scope was granted. — [social.abstract.ts](https://github.com/gitroomhq/postiz-app/blob/main/libraries/nestjs-libraries/src/integrations/social.abstract.ts)
- Postiz docs require three LinkedIn products: "Share on LinkedIn", "Advertising API" and "Sign In with LinkedIn using OpenID Connect". The docs say the "last four [scopes] come from the Advertising API product" and that "The organization scopes are required for the regular LinkedIn provider too". They also warn: "request the Advertising API permissions and fill up the request form, or you will not have the ability to refresh your tokens." — [Postiz docs: LinkedIn](https://docs.postiz.com/self-host/providers/linkedin)
- LinkedIn's table lists Advertising API as "Available to all developers approved for Advertising API access", applied for through a form. Development tier is for building end-to-end workflows. "LinkedIn reserves the right to review applications…" — [LinkedIn: Increasing Access](https://learn.microsoft.com/en-us/linkedin/marketing/increasing-access)
- Issue #1580 ("LinkedIn connect fails with 'Not enough scopes' — OAuth flow uses prompt=none…") was opened 2026-06-05 and closed 2026-10-21. — [Postiz issue #1580](https://github.com/gitroomhq/postiz-app/issues/1580)

**Drafts, approval and team**
- Post states are only `QUEUE`, `PUBLISHED`, `ERROR` and `DRAFT`. Roles are `SUPERADMIN`, `ADMIN` and `USER`. There is a `Comments` model (internal notes on posts). — [schema.prisma](https://github.com/gitroomhq/postiz-app/blob/main/libraries/nestjs-libraries/src/database/prisma/schema.prisma)
- The approval doc describes a workflow, not a gate: "Save as Draft so nothing can publish while it is under review"; the "Preview" link "is not password protected. Anyone with the URL can read the post and comment"; and "Approval is a conversation, not a state: there is no 'approved' flag that blocks publishing. You move the post from draft to scheduled yourself." — [Postiz docs: Approvals](https://docs.postiz.com/general/approvals)
- Thread parts: LinkedIn comments are text-only, Instagram comments cannot carry media, and YouTube allows "No extra parts at all". Delays between parts range from 1 minute to 2 hours. — [Postiz docs: Threads and comments](https://docs.postiz.com/general/composer/threads-and-comments)
- "Plugs" (auto-repost or auto follow-up at a likes threshold) exist only for X, LinkedIn **Page**, Bluesky and Threads. — [Postiz docs: Plugs](https://docs.postiz.com/general/automations/plugs)

**Analytics**
- Periods: YouTube 7/30/90 days, Instagram (both connectors) 7/30 days, and LinkedIn Page 7/30/90 days. "LinkedIn analytics are available for **Pages**, not personal profiles". Reel metrics include views, reach, likes, comments, saves, shares, average seconds watched and skip rate. YouTube metrics include estimated minutes watched, average view duration and subscribers gained/lost. — [Postiz docs: Analytics](https://docs.postiz.com/general/analytics)

**Public API**
- `type` is `"now"` (publish immediately), `"schedule"` or `"draft"`. A draft "is created and stored against the integration but not scheduled or published", which suits "content review workflows". `PUT /posts/{id}/status` changes status. Per-platform settings use `__type`: `youtube` needs `title` and `type`; `instagram-standalone` needs `post_type`; both take an optional `made_with_ai`. — [Create Post](https://docs.postiz.com/public-api/posts/create); [Change Post Status](https://docs.postiz.com/public-api/posts/change-status)
- Rate limit: "90 requests per hour (100 for the cloud)" on create-post only, adjustable with `API_LIMIT`. The shipped compose file sets `API_LIMIT: 30`. Auth is the `Authorization: <api key>` header or a `pos_` OAuth token. — [API Overview](https://docs.postiz.com/public-api/introduction); [docker-compose.yaml](https://github.com/gitroomhq/postiz-app/blob/main/docker-compose.yaml)

**MCP server**
- There are 22 tools. `integrationSchedulePostTool` takes `type` = `draft`, `schedule` or `now`, so one tool both drafts and publishes. Other tools: `postSettingsTool`/`postAttachmentsTool` (edit unpublished posts), `deletePostTool` ("a post that was already published stays live"), `integrationAnalyticsTool`, `postAnalyticsTool`, `uploadFromUrlTool`, and `clippingTool`. `clippingTool` drafts clips only: "Nothing is scheduled or published." — [MCP introduction](https://docs.postiz.com/mcp/introduction); [MCP tools](https://docs.postiz.com/mcp/tools)
- Endpoints: `/mcp` (Bearer API key or `pos_` token), `/mcp/:apiKey` (key in the URL) and `/mcp-oauth-dynamic`. The OAuth endpoint uses RFC 7591 dynamic client registration with scopes `mcp:read` and `mcp:write`, accepts loopback callbacks, and its tokens "don't expire". Revoke them under Settings → Apps. Self-hosted, the MCP server "starts as part of the Postiz backend". — [MCP introduction](https://docs.postiz.com/mcp/introduction)
- In source, a static API-key token is validated as `scopes: ['mcp:read', 'mcp:write']`. — [oauth-middleware.ts](https://github.com/gitroomhq/postiz-app/blob/main/libraries/nestjs-libraries/src/chat/oauth-middleware.ts); [start.mcp.ts](https://github.com/gitroomhq/postiz-app/blob/main/libraries/nestjs-libraries/src/chat/start.mcp.ts)

**CLI and agent skill (gitroomhq/postiz-agent)**
- 615 stars, last push 2026-12-12. GitHub reports the licence as NOASSERTION, but the LICENSE file is GNU AGPL v3 ("Copyright (C) 2024 Nevo David"). The repo ships `SKILL.md`, Claude, Cursor and Grok plugin folders, and `mcp.json`. — [GitHub: postiz-agent](https://github.com/gitroomhq/postiz-agent); [LICENSE](https://github.com/gitroomhq/postiz-agent/blob/main/LICENSE)
- Install with `npm install -g postiz`, and the skill with `npx skills add gitroomhq/postiz-agent`. It wraps the Public API. Auth is either `postiz auth:login` or `POSTIZ_API_KEY` + `POSTIZ_API_URL` (self-hosted). `auth:login` uses an OAuth device flow through the **hosted `cli-auth.postiz.com` by default, "whether your Postiz is cloud or self-hosted"**, and saves `~/.postiz/credentials.json`. — [CLI introduction](https://docs.postiz.com/cli/introduction); [CLI authentication](https://docs.postiz.com/cli/authentication)

**AI features**
- I found no feature named "Smart Agent". The docs call it "The AI agent". It is a chat that can "Schedule a post", generate media and clip videos. The docs advise: "Ask it to draft rather than publish… nothing reaches an audience until you promote it." It cannot "Read or reply to comments". "Self-hosted installs need AI keys configured on the instance." — [Postiz docs: The AI agent](https://docs.postiz.com/general/agents)
- The composer has AI Image, AI Video (Veo3 and image/text slides), and whole-post generation that "drops finished posts onto the calendar as drafts". Self-hosted has "no credits, but AI features only work if the instance has the relevant API keys". The compose file exposes `OPENAI_API_KEY`. — [Postiz docs: AI generation](https://docs.postiz.com/general/composer/ai-and-imports); [docker-compose.yaml](https://github.com/gitroomhq/postiz-app/blob/main/docker-compose.yaml)

### Inferences
- For one Short a day, Postiz's YouTube path is complete (privacy, made-for-kids, AI flag, Shorts-safe thumbnail). Approval has to come from keeping posts as drafts, because Postiz has no `publishAt` hand-off. Uploads happen at publish time, so a video is never on YouTube before approval.
- **The LinkedIn requirement is the biggest Postiz problem for a student.** Posting to his own profile needs only `w_member_social` (self-serve). Postiz insists on all 7 scopes and rejects the connection otherwise. Without Advertising API approval, which needs an application and which LinkedIn grants at its discretion, he would have to fork `linkedin.provider.ts` to request only `openid profile w_member_social`, build his own image, and re-check any code that reads `r_basicprofile`.
- No MCP tool-level separation of draft vs publish exists. `enabled_tools`/`--allowedTools` cannot allow drafting while blocking publishing, because both use `integrationSchedulePostTool`. I found no per-tool check of `mcp:read`/`mcp:write` (inferred from a source grep, not confirmed).

### Gaps
- Did not confirm whether Postiz's AI agent can use non-OpenAI providers (Anthropic, local models) with own keys. Only `OPENAI_API_KEY` appears in the compose file.
- Whether the comment-reply/DM "automations" appear in the self-hosted UI, and whether they need Meta webhooks (which require a public HTTPS callback), was not verified.
- Did not check whether `linkedin.provider.ts` actually uses `r_basicprofile` data. This decides how small the LinkedIn fork would be.

## Q2. Postiz self-hosting reality on his laptop: services, RAM, Docker Desktop/WSL2, 127.0.0.1-only, OAuth redirect URIs, media storage

### Takeaway
The official compose stack runs **9 containers**:
- Postiz (frontend, backend and Temporal worker in one), Postgres 17, Redis 7.2
- a Sentry Spotlight debug container
- the Temporal stack: Elasticsearch 7.17 (256 MB heap), Postgres 16, Temporal 1.28.1, admin tools and UI

Docs give a 2 GB "floor" and 8 GB "recommended", and say to plan for 4 GB or more. That fits in WSL2's default VM (50% of 15 GB ≈ 7.5 GB) if capped. Binding to 127.0.0.1 is possible: Temporal ports already are, and Postiz's `4007:5000` needs a `127.0.0.1:` prefix.

Two things break a purely local setup:
1. **Instagram Login on a plain-HTTP `FRONTEND_URL`** sends the OAuth redirect through the third-party `redirectmeto.com`.
2. **Instagram fetches the Reel from `video_url`**, which is a `localhost` URL under local storage. Meta cannot reach it, so Instagram needs Cloudflare R2 (the only other storage backend) or a public HTTPS URL.

YouTube (Google allows `http://localhost` redirects) and LinkedIn work locally.

### Cited Findings
**Compose services and ports (default compose)**
- `postiz`: image `ghcr.io/gitroomhq/postiz-app:latest`, ports `'4007:5000'`. Env: `MAIN_URL`/`FRONTEND_URL` `http://localhost:4007`, `NEXT_PUBLIC_BACKEND_URL` `http://localhost:4007/api`, `TEMPORAL_ADDRESS: temporal:7233`, `DISABLE_REGISTRATION: 'false'`, `STORAGE_PROVIDER: 'local'`, `UPLOAD_DIRECTORY: '/uploads'`. Named volumes `postiz-config` and `postiz-uploads`.
- `postiz-postgres` (postgres:17-alpine) and `postiz-redis` (redis:7.2).
- `spotlight` (`ghcr.io/getsentry/spotlight:latest`, `pull_policy: always`, `127.0.0.1:8969`).
- `temporal-elasticsearch` (elasticsearch:7.17.27, `ES_JAVA_OPTS=-Xms256m -Xmx256m`, `xpack.security.enabled=false`) and `temporal-postgresql` (postgres:16), both using anonymous volumes.
- `temporal` (temporalio/auto-setup:1.28.1, `127.0.0.1:7233:7233`), `temporal-admin-tools`, and `temporal-ui` (2.34.0, `127.0.0.1:8080:8080`).

— [docker-compose.yaml](https://github.com/gitroomhq/postiz-app/blob/main/docker-compose.yaml)
- The canonical install is the separate gitroomhq/postiz-docker-compose repo (87 stars, last push 2026-07-30, AGPL-3.0). Temporal has been required since v2.12.0. The backend "embeds a Temporal worker" and needs a long-running Node host. — [System Requirements](https://docs.postiz.com/self-host/installation/system-requirements); [Self-Host Gotchas](https://docs.postiz.com/self-host/troubleshooting); [GitHub: postiz-docker-compose](https://github.com/gitroomhq/postiz-docker-compose)

**RAM and hardware**
- Docs: CPU 2 vCPU floor / 4 recommended; RAM "2 GB (all-in-one, light use)" floor / "8 GB" recommended; disk 20 GB / 50 GB. The compose stack was "tested on a 2 GB / 2 vCPU Ubuntu VM… leaves no headroom… plan for **4 GB or more**." Building from source "can OOM on 2 GB VMs". — [System Requirements](https://docs.postiz.com/self-host/installation/system-requirements)
- Third-party anecdotes (unverified, via search summaries):
  - A Korean Lightsail guide says Temporal's Elasticsearch "alone takes 1GB" and replaced the stack with three containers without Temporal. — [imseankim blog](https://blog.imseankim.com/postiz-n8n-docker-aws-lightsail-self-hosting-guide/)
  - Another guide's `docker stats` showed the Postiz container at about 280 MiB. — [dev.to guide](https://dev.to/pratikpathak/the-cheapest-and-safest-way-to-host-postiz-self-hosted-tutorial-4n3g)
- WSL2 `.wslconfig` `[wsl2]` settings:
  - `memory` default "50% of total memory on Windows"
  - `swap` default "25% of memory size on Windows rounded up to the nearest GB"
  - `localhostForwarding` default `true` ("ports bound to wildcard or localhost in the WSL 2 VM should be connectable from the host via localhost:port")

  The file lives at `%UserProfile%\.wslconfig`; apply changes with `wsl --shutdown`. — [Microsoft Learn: WSL config](https://learn.microsoft.com/en-us/windows/wsl/wsl-config)

**Running on localhost / 127.0.0.1**
- Login cookie: "You are accessing Postiz over plain HTTP on a host other than `localhost`, so the browser drops the `Secure` login cookie". So HTTP on `localhost` itself is fine. `FRONTEND_URL` must exactly match the browser URL, or you get "Origin not allowed". — [Self-Host Gotchas](https://docs.postiz.com/self-host/troubleshooting)
- With the Docker image, the container exposes one port, 5000, which compose maps to 4007. `NEXT_PUBLIC_BACKEND_URL` "must be reachable from your users' browsers". The backend makes outbound HTTPS calls to `googleapis.com`, `graph.instagram.com`, `graph.facebook.com`, `api.linkedin.com` and others. — [System Requirements](https://docs.postiz.com/self-host/installation/system-requirements)

**OAuth redirect URIs**
- Postiz shape: `{FRONTEND_URL}/integrations/social/{provider}`. Provider docs list `http://localhost:4200/...` (dev) and `http://localhost:5000/...` (Docker) for youtube, linkedin, instagram and instagram-standalone. — [Provider overview](https://docs.postiz.com/self-host/providers/overview); [YouTube](https://docs.postiz.com/self-host/providers/youtube); [LinkedIn](https://docs.postiz.com/self-host/providers/linkedin); [Instagram](https://docs.postiz.com/self-host/providers/instagram)
- Google: "Redirect URIs must use the HTTPS scheme, not plain HTTP. Localhost URIs (including localhost IP address URIs) are exempt from this rule." Also "Hosts cannot be raw IP addresses. Localhost IP addresses are exempted," and wildcards are not allowed. — [Google OAuth 2.0 for Web Server Apps](https://developers.google.com/identity/protocols/oauth2/web-server)
- Meta / Instagram Login: Meta's Business Login page says only that the URI must "exactly match" a dashboard entry (watch for an auto-added trailing slash). It is set under "Business login settings > OAuth redirect URIs". It is silent on HTTPS and localhost. — [Meta: Business Login for Instagram](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login)
- Postiz on the same question: "When `FRONTEND_URL` is plain HTTP, several social providers (Slack, TikTok, Threads, VK, Instagram standalone) refuse to register your redirect URI. Postiz works around this by wrapping the redirect through `https://redirectmeto.com/`". The fix it suggests is a TLS tunnel (ngrok or Cloudflared) with an `https://` `FRONTEND_URL`. The source confirms the wrapping in both the authorize URL and the token exchange of the standalone provider. — [Postiz docs: WebSockets, HMR, and Dev Tunnels](https://docs.postiz.com/self-host/reverse-proxies/websockets-and-dev); [instagram.standalone.provider.ts](https://github.com/gitroomhq/postiz-app/blob/main/libraries/nestjs-libraries/src/integrations/social/instagram.standalone.provider.ts)
- Strapi's docs state "Facebook doesn't accept `localhost` urls" and use ngrok. That is a different app, and it conflicts with Postiz listing `http://localhost` redirects for the Facebook-linked connector. — [Strapi: Instagram provider](https://docs.strapi.io/cms/configurations/users-and-permissions-providers/instagram)
- LinkedIn: Strapi's guide registers `http://localhost:1337/...` and says LinkedIn accepts localhost URLs. LinkedIn's native PKCE docs support HTTP or HTTPS loopback IPs (`http://127.0.0.1:{port}`). LinkedIn's web-flow docs did not state the rule in what I found. — [Strapi: LinkedIn provider](https://docs.strapi.io/cms/configurations/users-and-permissions-providers/linkedin); [LinkedIn native auth flow](https://learn.microsoft.com/en-us/linkedin/shared/authentication/authorization-code-flow-native)

**Media storage**
- There are two backends: `STORAGE_PROVIDER="local"` (default) or `"cloudflare"` (R2). Local files are served at `/uploads/...`. "TikTok (and a few others) fetch media via 'pull from URL'… Your local `/uploads` path must therefore be reachable from the public internet over HTTPS… If Postiz is on a private network, those providers will fail and you should use Cloudflare R2." Also: "R2 gives you public HTTPS URLs out of the box." — [Uploads & Storage](https://docs.postiz.com/self-host/configuration/uploads)
- Instagram is one of these "pull" providers: the container is created with `video_url=${m.path}` (the stored media URL). — [instagram.provider.ts](https://github.com/gitroomhq/postiz-app/blob/main/libraries/nestjs-libraries/src/integrations/social/instagram.provider.ts)

### Inferences
- **Laptop recipe (Postiz):**
  1. Use the official compose, but pin the image (for example `v2.26.4`, not `latest`).
  2. Change the Postiz port to `127.0.0.1:4007:5000` and remove `spotlight`.
  3. After creating the one account, set `DISABLE_REGISTRATION: 'true'`.
  4. Cap WSL2 with `.wslconfig` `memory=6GB` so Docker cannot take the default ~7.5 GB.

  The 9 containers should fit in about 3–4 GB idle, going by the docs' "4 GB or more" plus a 256 MB ES heap. Expect startup to be slow on a laptop.
- YouTube and LinkedIn redirects can stay at `http://localhost:4007/integrations/social/{youtube|linkedin}`. Instagram Login either goes through `redirectmeto.com` (it sees the one-time auth code in a URL, though exchanging the code also needs his app secret) or needs an HTTPS tunnel during the one-off connect. Afterwards the token refreshes server-to-server.
- Under Postiz with R2, the Reel is uploaded to a public bucket URL when the media is added. It is therefore reachable by anyone with the URL **before approval**. Media can also only live in Cloudflare (no generic S3 option documented). His own-script design in Pipeline architecture.md (a short-lived signed URL at publish time) is tighter.
- Temporal's Postgres and Elasticsearch use anonymous volumes, so recreating those containers may lose workflow history. Postiz's own data lives in named volumes. (Inferred from the compose file; not tested.)

### Gaps
- No measured RAM figure for the full 9-container stack on Docker Desktop/WSL2. The numbers above are docs and anecdotes.
- Not verified whether Meta accepts `https://localhost` (for example with mkcert) as an Instagram Login redirect. That would avoid both the tunnel and redirectmeto.
- Cloudflare R2 free-tier limits were not checked this session.

## Q3. Mixpost: Lite vs Pro/Enterprise, platforms in free Lite, activity, requirements, Windows

### Takeaway
**Mixpost Lite cannot do this job.** Its source has providers only for Facebook Pages, Mastodon and X. YouTube, Instagram and LinkedIn need Pro ($299 one-time) or a Cloud plan. Approvals are advertised only on the Business and Agency cloud plans, and the "Engagement Inbox" is "Coming soon". The repo's last push was 2026-03-16 (v2.6.0), about 9 months ago.

### Cited Findings
- inovector/mixpost: 4,008 stars, last push 2026-03-16, MIT, not archived, 17.5 MB. Releases: 2.6.0 (2026-03-16), 2.5.0 (2026-02-24), 2.4.0 (2025-11-13). The latest commits apply X API changes and code style. — [GitHub: mixpost](https://github.com/inovector/mixpost); [releases](https://github.com/inovector/mixpost/releases)
- `src/SocialProviders/` contains only `Mastodon`, `Meta` (`FacebookPageProvider.php`, `MetaProvider.php`) and `Twitter`. — [Mixpost SocialProviders](https://github.com/inovector/mixpost/tree/main/src/SocialProviders)
- README: "This repository contains the Lite version of Mixpost Pro, a commercial product… It's essential that Lite version features remain distinct from those in Mixpost Pro." — [GitHub: mixpost README](https://github.com/inovector/mixpost)
- Requirements: `composer.json` requires `"php": "^8.2"` and `illuminate/contracts` `^10.47|^11.0|^12.0` (a Laravel package). Install options are Docker, manual PHP, or inside an existing Laravel app. Docs: "we strongly recommend using a public domain or subdomain prior to installation". — [composer.json](https://github.com/inovector/mixpost/blob/main/composer.json); [Mixpost Lite docs](https://docs.mixpost.app/lite/)
- Pricing page: Lite is "free forever"; Pro is $299 one-time, "with every social platform"; Enterprise price is not listed. Cloud: Spark $29, Momentum $49, Business $79, Agency $149 per month. "Collaboration & approvals" is on Business and Agency only. "Engagement Inbox" is "Coming soon". The API is on Momentum and above. — [Mixpost pricing](https://mixpost.app/pricing)

### Inferences
- On Windows, Mixpost would run only through its Docker image (PHP and MySQL/Redis in containers). That is feasible but pointless, because Lite lacks all three target platforms. Adding YouTube, Instagram and LinkedIn providers to Lite would mean writing them himself, against the project's stated Lite/Pro split.
- Pro ($299) is not "free and local first". Its self-hosted approval features are not documented on the pricing page.

### Gaps
- Exact Mixpost Lite server requirements (MySQL version, Redis, FFmpeg, Supervisor) were not read. The docs page fetched did not list them.
- Whether self-hosted Pro includes approvals and comment management is unknown.

## Q4. Other open-source options: TryPost and newer 2025–2026 schedulers, Socioboard, n8n, langchain-ai/social-media-agent, comment-management tools

### Takeaway
- **TryPost** (trypostit/trypost) is the strongest newcomer and the best fit. It has AGPL with every feature self-hosted, a Laravel + Postgres + Redis stack (1 GB minimum, 2 GB+ recommended), and official APIs for YouTube, Instagram (both login paths) and LinkedIn. Its personal-LinkedIn scope is self-serve `w_member_social`. Its MCP has 80+ tools, and server-enforced approvals cover web, API and MCP. Its risk: a young (Jan 2026), mostly single-maintainer project.
- **Socioboard** is effectively dormant.
- **n8n** (fair-code) can post to YouTube (with `publishAt`) and has strong human-in-the-loop nodes. Its LinkedIn node cannot post video, and it has no Instagram node, so those parts would be custom HTTP flows.
- **social-media-agent** is a text-post (X/LinkedIn) drafting pattern, not a publisher for video.
- **No maintained open-source comment-management tool on official APIs** turned up.

### Cited Findings
**TryPost (trypostit/trypost)**
- 1,667 stars, 363 forks, last push 2026-12-13, AGPL-3.0, not archived, 49.3 MB, 80 open issues. Created 2026-01-17. Releases v2.0.0 (2026-10-10), v2.0.1 (2026-11-01), v2.1.0 (2026-11-19). Contributors: paulocastellano 313 commits, the next highest 16. — [GitHub: trypost](https://github.com/trypostit/trypost)
- README: "Every post is published natively through each network's official API". Network icons: Bluesky, Discord, Facebook, Instagram, LinkedIn, Mastodon, Pinterest, Telegram, Threads, TikTok, X, YouTube. "The self-hosted version has every feature of TryPost Cloud: no paid tiers, no locked features." Features: an MCP server with "80+ tools", a REST API, webhooks, "Approvals: members who need a review send posts for approval, and admins approve or reject in one click", and "Notes: leave feedback on a post". — [TryPost README](https://github.com/trypostit/trypost)
- Stack: `laravel/framework ^13.0`, `laravel/horizon`, `laravel/reverb` and `laravel/socialite`. Docs require PHP 8.4.1+ (the Docker image ships 8.5), "PostgreSQL or MySQL", Redis ("queues, cache and locks"), Horizon ("the queue workers that publish posts"), `schedule:run` every minute, and Reverb WebSockets. RAM: "1 GB" minimum, "2+ GB" recommended. CPU: 1 core / 2+. Disk: 10 GB / 20+ GB. SSL is optional. Media can go to local storage, S3, R2 or any S3-compatible service. — [composer.json](https://github.com/trypostit/trypost/blob/main/composer.json); [TryPost requirements](https://docs.trypost.it/self-hosting/requirements)
- Compose files:
  - `compose.prod.yaml` runs `ghcr.io/trypostit/trypost:latest` + postgres:16-alpine + redis:7-alpine + caddy:2-alpine.
  - The dev `compose.yaml` builds from source with a bind mount and publishes ports `8000:80`, `8080` (Reverb), `5173` (Vite), `5432` (Postgres), `6379` (Redis) and `1025/8025` (Mailpit), all without a `127.0.0.1` prefix.

  — [compose.yaml](https://github.com/trypostit/trypost/blob/main/compose.yaml); [compose.prod.yaml](https://github.com/trypostit/trypost/blob/main/compose.prod.yaml)
- Scopes (env-overridable):
  - LinkedIn personal: `openid,profile,email,w_member_social`; publish permission needs only `w_member_social`.
  - LinkedIn Page: adds the org scopes, with `rw_organization_admin` required.
  - YouTube: `youtube.upload`, `youtube.readonly`, `youtube.force-ssl`, `yt-analytics.readonly`.
  - Instagram: `instagram_business_basic`, `…content_publish`, `…manage_insights`, `…manage_comments`.

  — [config/trypost.php](https://github.com/trypostit/trypost/blob/main/config/trypost.php)
- YouTube publisher: sets `privacyStatus`, `selfDeclaredMadeForKids`, `containsSyntheticMedia` (from `is_ai_generated`), `categoryId`, and an optional `notifySubscribers=false`. It uses `uploadType => 'media'` and returns a `youtube.com/shorts/{id}` URL. No `publishAt` usage was found. — [YouTubePublisher.php](https://github.com/trypostit/trypost/blob/main/app/Services/Social/YouTubePublisher.php)
- Instagram: supports "Instagram" (Instagram Login) and "Instagram via Facebook" (needed for music). Reels take one vertical video up to 300 MB and 15 minutes. There is an AI label (`meta.is_ai_generated`) and trial reels (Off/Auto/Manual). The redirect is `{APP_URL}/accounts/instagram/callback`. The publisher sends `video_url => $media->url`. — [TryPost docs: Instagram](https://docs.trypost.it/platforms/instagram); [InstagramPublisher.php](https://github.com/trypostit/trypost/blob/main/app/Services/Social/InstagramPublisher.php)
- LinkedIn video: `/rest/videos?action=initializeUpload` → `finalizeUpload` → `/rest/posts`. — [AbstractLinkedInPublisher.php](https://github.com/trypostit/trypost/blob/main/app/Services/Social/AbstractLinkedInPublisher.php)
- `.env.example`: `APP_URL=http://localhost` ("set a tunnel URL (e.g. ngrok) for local development"); `FILESYSTEM_DISK=local` (or `s3`/`r2`/`spaces`); AI keys `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` and `GEMINI_API_KEY`, plus "Any OpenAI-compatible endpoint (LM Studio, vLLM, LocalAI, ...)". — [.env.example](https://github.com/trypostit/trypost/blob/main/.env.example)
- No platform-comment inbox was found in the code tree. Comment-related classes are internal notes and mentions (`PostCommentCreated`, `MentionedInComment`) and an Instagram first-comment exception. — [TryPost repo tree](https://github.com/trypostit/trypost)

**Other 2025–2026 schedulers found (gh search "social media scheduler", sorted by stars)**
- SamurAIGPT/postiz-cheap: 1,458 stars, pushed 2026-11-25, MIT. It is a "Postiz alternative" for 8 platforms (YouTube with privacy and made-for-kids, Instagram Reels, LinkedIn profile/page), on Postgres + Prisma, but "external provider charges may apply". — [GitHub](https://github.com/SamurAIGPT/postiz-cheap)
- cogsend/cogsend: 319 stars, pushed 2026-12-06, MIT. "Runs on your own Cloudflare account", so it is not local. It has preview links and an MCP, and points to the paid Zernio API as an alternative connector. — [GitHub](https://github.com/cogsend/cogsend)
- Smaller AGPL newcomers, all under 40 stars and pushed in December 2026: lumizone/postsider, AstaBlackClove/posthive, postbasehq/postbase, postfalcon/postfalcon, FerdiKT/postflare, indiefleet/social0-oss. Also ndesv21/socialclaw (115 stars, MIT), a CLI/MCP backed by getsocialclaw.com. — [postsider](https://github.com/lumizone/postsider); [posthive](https://github.com/AstaBlackClove/posthive); [postbase](https://github.com/postbasehq/postbase); [postfalcon](https://github.com/postfalcon/postfalcon); [socialclaw](https://github.com/ndesv21/socialclaw)

**Socioboard**
- `socioboard/Socioboard-4.0` now resolves to Socioboard-developers/Socioboard-5.0: 1,532 stars, last push 2026-11-11, licence "Other" (NOASSERTION), 507 MB. The latest commits (2026-08-17) are Dependabot bumps. The stack is Node.js/Express with Mongoose and Sequelize, plus a PHP frontend. The README still says "The configuration links will be added soon." — [GitHub: Socioboard-5.0](https://github.com/Socioboard-developers/Socioboard-5.0)

**n8n**
- n8n-io/n8n: 213,989 stars, last push 2026-12-13, licence NOASSERTION (Sustainable Use License: "You may use or modify the software only for your own internal business purposes or for non-commercial or personal use"). — [GitHub: n8n](https://github.com/n8n-io/n8n); [LICENSE.md](https://github.com/n8n-io/n8n/blob/master/LICENSE.md)
- The YouTube node's video fields include `privacyStatus`, `publishAt` ("you must also set… privacyStatus… to private"), `selfDeclaredMadeForKids`, `license`, `embeddable` and `notifySubscribers`. No `containsSyntheticMedia` field was found. — [VideoDescription.ts](https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/Google/YouTube/VideoDescription.ts)
- The LinkedIn node's `shareMediaCategory` options are `NONE`, `ARTICLE` and `IMAGE`. There is no video option. — [LinkedIn PostDescription.ts](https://github.com/n8n-io/n8n/blob/master/packages/nodes-base/nodes/LinkedIn/PostDescription.ts)
- There is no Instagram node. Instagram-related nodes are `FacebookGraphApi` and `FacebookTrigger`. Human-in-the-loop "send and wait" operations exist in the Email, Gmail, Slack, Telegram, Discord, Microsoft Teams/Outlook, WhatsApp and Google Chat nodes. — [n8n nodes-base](https://github.com/n8n-io/n8n/tree/master/packages/nodes-base/nodes)

**langchain-ai/social-media-agent**
- 3,093 stars, last push 2026-12-09, MIT. It takes "a URL, and generate[s] a Twitter & LinkedIn post", using a "human-in-the-loop (HITL) flow… to accept/reject the generated post" through Agent Inbox. It needs a LangSmith API key, Arcade ("authentication… and scheduling") or your own X/LinkedIn developer accounts, and Vertex AI for YouTube URL content. It runs on the LangGraph server (`npx @langchain/langgraph-cli dev`). — [GitHub: social-media-agent](https://github.com/langchain-ai/social-media-agent)

**Comment management**
- GitHub searches for "youtube comments reply", "instagram comments graph api" and "social media inbox self-hosted" returned only repos with ≤9 stars, or no results. — [gh search results, 2026-12-13](https://github.com/search?q=youtube+comments+reply&type=repositories)
- Postiz's agent cannot "Read or reply to comments". Its Instagram replies are explicit user actions. — [Postiz docs: agent](https://docs.postiz.com/general/agents); [Postiz docs: Instagram](https://docs.postiz.com/self-host/providers/instagram)
- Mixpost's "Engagement Inbox" is "Coming soon" (cloud only). — [Mixpost pricing](https://mixpost.app/pricing)

### Inferences
- For comments, the practical open-source route is small scripts or MCPs on official APIs, run read-only by default with replies behind approval: YouTube `commentThreads.list`/`comments.insert` and the Instagram comments edge (`instagram_business_manage_comments`). Earlier notes list adelaidasofia/instagram-mcp and pauling-ai/youtube-mcp-server as candidates. Personal-LinkedIn comment reading is not available to a student (`r_member_social` is closed, per earlier notes).
- n8n fits as glue (HITL via Telegram "send and wait", YouTube upload with `publishAt`). As a base it would need custom HTTP flows for Instagram Reels and LinkedIn video, which duplicates what the pipeline's own publish scripts already plan.

### Gaps
- TryPost's MCP endpoint path for self-hosted installs, its 80+ tool list, and whether self-hosted MCP over `http://localhost` works with Claude Code and Codex OAuth were not verified. The docs show only the cloud URL `https://app.trypost.it/mcp/trypost`.
- Did not check what "external provider charges may apply" means for postiz-cheap. It might rely on a paid API.
- Quota costs for YouTube `commentThreads.list` and `comments.insert` were not re-checked this session.
- Chatwoot and other omnichannel inboxes were not researched for Instagram comments.

## Q5. How a human approves each post, and whether Claude Code and Codex can prepare drafts without being able to publish

### Takeaway
**Only TryPost enforces this on the server.** A workspace member set to "Needs approval" can write posts. Any attempt by that member to schedule, queue or publish is stored as "pending approval", whether it comes through the web app, the API or MCP. Connecting Claude Code and Codex over MCP *as that member* therefore makes them draft-only by construction, and Deepak approves in one click.

Postiz has drafts and preview links, but "no 'approved' flag that blocks publishing". Its API key, MCP and CLI can all `type: "now"`. Agent-safety would need a wrapper that strips or rejects non-draft writes.

### Cited Findings
- TryPost's core approval rule (source comment): "The one approval rule shared by every post write (web, API, MCP, repurpose): a member who needs approval may save drafts, and any attempt to schedule, queue or publish is stored as pending approval instead." `isRequired()` returns true when the actor requests `Scheduled` or `Publishing` and `requiresApprovalIn($workspace)`. Approvals take a lock so that approving, rejecting and editing never interleave. — [PostApproval.php](https://github.com/trypostit/trypost/blob/main/app/Support/PostApproval.php)
- TryPost members: each member has an Admin setting and a Publishing setting ("Publishes directly" or "Needs approval"). "Posts from members who need approval wait for an admin or a member who publishes directly." Such members can "Connect their own AI assistant through MCP", and "This applies to posts created through MCP as well". They cannot approve, manage API keys, or connect channels. — [TryPost: Members and permissions](https://docs.trypost.it/knowledge-base/settings/members-and-permissions)
- TryPost API keys: "A key acts as the person who created it". Only the owner and admins can create keys. Expiry is optional. "API keys do not work with the MCP server"; MCP sign-in goes through the browser. — [TryPost: API keys](https://docs.trypost.it/knowledge-base/settings/api-keys)
- TryPost has an MCP approve tool and an API approve endpoint. — [ApprovePostTool.php](https://github.com/trypostit/trypost/blob/main/app/Mcp/Tools/Post/ApprovePostTool.php); [Approve post API](https://docs.trypost.it/api-reference/approvals/approve-post.md)
- TryPost Codex setup: `codex mcp add trypost --url https://app.trypost.it/mcp/trypost`, then `codex mcp login trypost` (browser: pick a Workspace, Authorize). `mcp_oauth_callback_port`/`url` are available for sandboxes. — [TryPost: Codex](https://docs.trypost.it/ai/codex)
- Postiz: "Approval is a conversation, not a state". The preview link is unlisted and comment-only. — [Postiz docs: Approvals](https://docs.postiz.com/general/approvals)
- Postiz: `integrationSchedulePostTool` takes `type` = `draft`/`schedule`/`now`. The API `type: "now"` publishes immediately. — [MCP tools](https://docs.postiz.com/mcp/tools); [Create Post](https://docs.postiz.com/public-api/posts/create)
- solomonneas/postiz-mcp (2 stars, pushed 2026-12-08, MIT) keeps writes off unless `POSTIZ_ENABLE_WRITE=true`, but "A successful `postiz_create_post` with `type: "now"`… lands on real social accounts". Once writes are on, its `postiz_create_post` covers "schedule / publish-now / draft". — [GitHub: solomonneas/postiz-mcp](https://github.com/solomonneas/postiz-mcp)
- n8n: approval is built from "send and wait" nodes (Telegram, Slack, Gmail and others). — [n8n nodes-base](https://github.com/n8n-io/n8n/tree/master/packages/nodes-base/nodes)
- social-media-agent: Agent Inbox accept/edit/reject. — [GitHub: social-media-agent](https://github.com/langchain-ai/social-media-agent)
- Mixpost: approvals only on the Business/Agency cloud plans. — [Mixpost pricing](https://mixpost.app/pricing)

### Inferences
- **TryPost pattern:**
  - Deepak is owner/admin and connects the channels.
  - He invites a second user, "agents", set to *Needs approval*.
  - Claude Code and Codex each run `mcp login` once as "agents". Headless runs then reuse the cached token, per earlier notes on `claude mcp login`/`codex mcp login`.
  - No admin API key is ever given to an agent, and the hub never holds Deepak's own MCP session, because his session could use the approve tool.
- **Postiz pattern (fallback):**
  - Agents never get the Postiz API key directly.
  - The hub exposes its own tool that calls `POST /public/v1/posts` with `type` forced to `draft`.
  - Deepak promotes drafts in the Postiz UI.
  - Tool allow-lists cannot do this, because draft and publish share one MCP tool.
- Either way, keep the pipeline's own hash-based approval file (Pipeline architecture.md) for the video itself. A scheduler's approval proves the post was approved; it does not prove the approved file is the one rendered.

### Gaps
- Not verified that TryPost's API (non-MCP) path is reachable by a needs-approval member. Keys are admin-only, so in practice an agent can reach TryPost only through MCP.
- Not verified whether TryPost MCP OAuth tokens expire, or how its Passport OAuth behaves on a `http://localhost` self-hosted `APP_URL`.

## Q6. Which tools use unofficial methods and should be avoided

### Takeaway
Postiz, TryPost, Mixpost, n8n's built-in nodes and social-media-agent all use official OAuth APIs for YouTube, Instagram and LinkedIn. Avoid browser-automation uploaders (wanghaisheng/easy-uploader), Postiz's cookie-based Skool connector and browser extension (irrelevant here, so leave them off), and the browser-session LinkedIn MCPs already flagged in earlier notes. Hosted "CLI" wrappers (socialclaw, cogsend's Zernio path) are official-API but add a third party that holds tokens.

### Cited Findings
- Postiz: "Postiz talks to each platform through that platform's own API". Its one session-cookie provider is Skool ("Session cookies, via the browser extension"). — [Postiz: Provider API keys](https://docs.postiz.com/self-host/providers/overview)
- TryPost: "Every post is published natively through each network's official API". — [TryPost README](https://github.com/trypostit/trypost)
- wanghaisheng/easy-uploader (387 stars, pushed 2026-05-13, MIT) uploads to YouTube with "a headless uploader using Selenium and Playwright", rather than the API. — [GitHub: easy-uploader](https://github.com/wanghaisheng/easy-uploader)
- cogsend runs on the user's Cloudflare account and offers Zernio (a paid third-party API) as a connector option. socialclaw ties to getsocialclaw.com. — [cogsend](https://github.com/cogsend/cogsend); [socialclaw](https://github.com/ndesv21/socialclaw)
- social-media-agent's quickest setup routes LinkedIn/X auth through Arcade (a third party). — [GitHub: social-media-agent](https://github.com/langchain-ai/social-media-agent)

### Inferences
- Earlier "avoid" items (instagrapi, stickerdaniel/linkedin-mcp-server, HasData scrapers) still apply. Nothing in this round changes them.
- Third-party hops inside official tools are worth noting even though they are not ToS violations: Postiz's `redirectmeto.com` (plain-HTTP Instagram connect) and `cli-auth.postiz.com` (default CLI login).

### Gaps
- Did not inspect SamurAIGPT/postiz-cheap's publishing backend.

## Q7. Recommendation: base platform, fallback, and what it takes on his laptop

### Takeaway
On the evidence above, the stronger base for "every public post stops for his approval" is **TryPost**. It enforces approval on the server for MCP, uses self-serve LinkedIn `w_member_social`, needs 4 containers and 1–2 GB of RAM, and is AGPL with every feature included. **Postiz** is the fallback, or the base if maturity matters more: 43.7k stars and a far larger contributor base. Postiz on this plan needs either Advertising API approval or a LinkedIn-scope fork, plus a draft-forcing wrapper.

Both require public HTTPS media for Instagram (R2/S3 or a tunnel). Neither manages comments well. Mixpost Lite is out, because it lacks YouTube, Instagram and LinkedIn.

### Cited Findings (comparison; sources in Q1–Q6)
| | Postiz | TryPost | Mixpost Lite | n8n |
|---|---|---|---|---|
| Stars / last push / licence / archived / size | 43,665 / 2026-12-13 / AGPL-3.0 / no / 73.9 MB | 1,667 / 2026-12-13 / AGPL-3.0 / no / 49.3 MB | 4,008 / 2026-03-16 / MIT / no / 17.5 MB | 213,989 / 2026-12-13 / Sustainable Use / no / ~1 GB repo |
| YouTube Short | yes: privacy, kids, AI flag, Shorts thumbnail; no `publishAt` | yes: privacy, kids, AI flag, category; no `publishAt` | no | yes: privacy, `publishAt`, kids; no AI flag |
| Instagram Reel (Instagram Login) | yes; AI flag, trial reels; needs public media URL | yes; AI flag, trial reels; needs public media URL | no | HTTP/Graph node only |
| LinkedIn personal video | yes, but needs **Advertising API** scopes | yes, `w_member_social` only | no | no video |
| Enforced approval | no (draft convention) | **yes** (needs-approval members, incl. MCP) | no | build with send-and-wait |
| Agent surfaces | MCP, REST, CLI + skill | MCP (80+ tools, OAuth), REST (admin keys) | none in Lite | REST + MCP trigger (not checked) |
| Comments | post comments; IG replies/automations; no YouTube | internal notes only | none | build it |
| Analytics | YouTube, IG, LinkedIn Page (not personal) | per channel/post insights | n/a | build it |
| Containers / RAM (docs) | 9 / 2 GB floor, 8 GB recommended, plan ≥4 GB | 4 (prod) / 1 GB min, 2+ GB recommended | Docker / n/a | 1+ / not checked |

### Inferences
- **What it takes (TryPost base):**
  1. Use `compose.prod.yaml` with a pinned image tag and every port prefixed `127.0.0.1:`. Caddy can be dropped for localhost.
  2. Set `APP_URL=http://localhost:8000`.
  3. Register his own Google, Meta (Instagram Login) and LinkedIn (Share on LinkedIn + OpenID Connect) apps with `{APP_URL}/accounts/{youtube|instagram|linkedin}/callback`. Google is fine on localhost. Instagram may need a one-off HTTPS tunnel for the connect.
  4. Set `FILESYSTEM_DISK=r2` or `s3` so Instagram can fetch Reels.
  5. Create the "agents" needs-approval member and log Claude Code and Codex in over MCP once.
  6. Cap WSL2 memory at about 4–6 GB.

  Customising is light, because LinkedIn and YouTube scopes are env-overridable (`LINKEDIN_SCOPES`, `YOUTUBE_SCOPES`).
- **Risks (TryPost):** about 11 months old, one main maintainer (313 of about 350 top commits), and self-hosted MCP not yet verified. Keep the pipeline's own publish scripts (Pipeline architecture.md) as the escape hatch, since all three platforms are reachable with ~3 small scripts.
- **What it takes (Postiz fallback):** the 9-container compose with the 127.0.0.1 port fix and registration disabled. Either apply for the LinkedIn Advertising API or fork the scopes, which means a custom image build that needs ≥4 GB Node heap. Use R2 for Instagram, and route agents through a draft-only wrapper.

### Gaps
- Neither TryPost nor Postiz was run. RAM, Windows path behaviour (bind mounts on NTFS) and OAuth on `http://localhost` are untested.
- No independent security review of either project was found.
