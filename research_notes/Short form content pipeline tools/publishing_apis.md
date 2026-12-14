# Publishing and Scheduling Short-Form Video via Official APIs (YouTube Shorts, Instagram Reels, LinkedIn) and Open-Source Schedulers — as of December 2026

Context: solo student creator in India; local AI agents prepare posts; publishing happens only after his approval. Research done 8 December 2026. Several key facts changed in 2025-2026 and are flagged as **[CHANGED]**.

## 1. YouTube Data API v3 uploads (OAuth, quota, Shorts, private-lock/audit, publishAt, thumbnails, captions, terms)

### Takeaway
Two big 2025-2026 changes make YouTube the easiest of the three: (a) since 1 June 2026 `videos.insert` has its own quota bucket of **100 upload calls per day per project (1 unit each)**, separate from the 10,000-unit pool for everything else, and (b) on **2 November 2026** YouTube **reversed the July 2020 rule** that locked uploads from unverified/unaudited API projects to private. A solo creator can therefore upload and schedule (`privacyStatus=private` + `status.publishAt`) with the default quota and no audit; an audit is now only needed for more quota.

### Cited Findings
**Quota [CHANGED]**
- Revision history, 4 Dec 2025: video upload cost changed "from approximately 1600 units to approximately 100 units." — [YouTube Data API revision history](https://developers.google.com/youtube/v3/revision_history)
- Revision history, 1 Jun 2026: granular quota buckets began; `videos.insert` and `search.list` "will be charged to their own respective quota buckets"; all other methods stay in the existing bucket. — [YouTube Data API revision history](https://developers.google.com/youtube/v3/revision_history)
- Quota cost table: `videos.insert` "100 quota per day. Each call costs 1 quota"; `search.list` same (own bucket); other endpoints share "10,000 units per day combined"; `videos.update` 50 units, `thumbnails.set` 50 units, `captions.insert` 400 units, `videos.list` 1 unit. — [Determine quota cost](https://developers.google.com/youtube/v3/determine_quota_cost)
- `videos.insert` reference: uses "the dedicated Video Uploads quota bucket", default limits 100 uploads per day and 100 per minute per project. — [Videos: insert](https://developers.google.com/youtube/v3/docs/videos/insert)
- Default allocation restated on the audit page: "100 `videos.insert` calls, and 10,000 units per day combined for all other endpoints," plus 100 `search.list` calls; usage visible on the Quotas page in Google Cloud console. — [Quota and compliance audits](https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits)
- Note: a third-party Sept 2026 guide and older Google text still mention "default quota allocation of 10,000 units" as the only figure; the current official pages above supersede this. — [YouTube API Services revision history](https://developers.google.com/youtube/terms/revision-history); [Upload-Post developer guide](https://www.upload-post.com/youtube-api/)

**Private-lock for unverified projects [CHANGED]**
- Revision history, 2 Nov 2026: unverified-project uploads are no longer forced private; the change "reverses the policy announced on July 28, 2020." If `privacyStatus` is omitted it defaults to `public` (account settings may still default some uploads to private). — [YouTube Data API revision history](https://developers.google.com/youtube/v3/revision_history)
- Audit page now says videos uploaded via `videos.insert` from unverified projects "aren't restricted to private viewing mode"; public/unlisted uploads within the default quota don't require an audit. — [Quota and compliance audits](https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits)
- Before this reversal, videos locked private via an unverified API service could not be appealed; remedy was re-uploading via a verified service (historical context, third-party quote of YouTube help). — [codewords.ai blog](https://www.codewords.ai/blog/automatic-youtube-uploader.md); [porjo/youtubeuploader issue #86](https://github.com/porjo/youtubeuploader/issues/86)

**Audit / quota extension**
- Audit verifies compliance with the YouTube API Services Terms of Service and Developer Policies; it "ensures that YouTube's API services are being used in a manner that is free from abuse." Submit via the [Audit and Quota Extension Form](https://support.google.com/youtube/contact/yt_api_form); appeals via [Appeals Form](https://support.google.com/youtube/contact/yt_api_appeals); team contacts you "as soon as possible" (no SLA stated). — [Quota and compliance audits](https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits)
- Revision history (terms): developers must complete an API Compliance Audit to be granted more than the default quota. — [YouTube API Services revision history](https://developers.google.com/youtube/terms/revision-history)

**OAuth**
- Required scope for upload is any one of `youtube`, `youtubepartner`, `youtube.force-ssl`, `youtube.upload`. — [Videos: insert](https://developers.google.com/youtube/v3/docs/videos/insert)
- Google OAuth consent screen in "Testing" publishing status: authorizations by test users expire seven days after consent, and refresh tokens obtained with offline access expire too. — [Google Cloud help: OAuth consent screen](https://support.google.com/cloud/answer/10311615) (via search summary)
- Forum reports: switching to "In production" stops the 7-day expiry, but tokens minted while in Testing must be regenerated; some users report continued expiry. — [Google Ads API forum](https://groups.google.com/g/adwords-api/c/EXh0Cjg5auw); [forum thread](https://groups.google.com/g/adwords-api/c/WDgwEZT6Cd0)

**Shorts classification**
- YouTube help: a Short is "Up to 3 minutes" long "With a square or vertical aspect ratio"; copyrighted material may get a Content ID claim and, after takedown, a strike. — [YouTube Help: Upload YouTube Shorts](https://support.google.com/youtube/answer/12779649)
- Revision history, 26 Mar 2025 (effective 31 Mar 2025): Shorts views count every play/replay "with no minimum watch time requirement." — [YouTube Data API revision history](https://developers.google.com/youtube/v3/revision_history)

**Upload fields, scheduling, limits**
- Max file 256 GiB; MIME `video/*` or `application/octet-stream`; metadata-only requests fail with 400; `notifySubscribers` defaults to true. — [Videos: insert](https://developers.google.com/youtube/v3/docs/videos/insert)
- `status.publishAt`: ISO 8601; "can be set only if the video's privacy status is `private` and the video has never been published"; on update you must also set `privacyStatus` to private; "Scheduling a time in the past publishes the video immediately." — [Videos resource](https://developers.google.com/youtube/v3/docs/videos)
- Title max 100 chars, description max 5,000 chars (no `<` or `>`), tags max 500 chars total (tags >100 chars, single-char, duplicates silently dropped); `recordingDetails.location` deprecated. — [Videos resource](https://developers.google.com/youtube/v3/docs/videos)
- `status.selfDeclaredMadeForKids` lets the owner designate child-directed content; `status.containsSyntheticMedia` lets the owner disclose realistic Altered or Synthetic content (introduced 30 Oct 2024; not returned by `videos.list`). — [Videos resource](https://developers.google.com/youtube/v3/docs/videos); [revision history](https://developers.google.com/youtube/v3/revision_history)
- 15 Oct 2026: `selfDeclaredMadeForKids`/`madeForKids` "only updated if specified in the request." 7 Jul 2026: new `brandPartner` part. Nov 2026: `paidProductPlacementDetails.hasPaidProductPlacement` "no longer defaults to `false`." — [revision history](https://developers.google.com/youtube/v3/revision_history)

**Thumbnails and captions [CHANGED]**
- 3 Nov 2026: `thumbnails.set` now supports custom thumbnails for Shorts after processing completes; new `shortsAspectRatio` property. — [revision history](https://developers.google.com/youtube/v3/revision_history)
- 14 Sep 2026: thumbnail upload limit rose from 2 MB to 50 MB. — [revision history](https://developers.google.com/youtube/v3/revision_history)
- `captions.insert` costs 400 units from the shared 10,000 pool; no caption-related API changes since 2024. — [Determine quota cost](https://developers.google.com/youtube/v3/determine_quota_cost); [revision history](https://developers.google.com/youtube/v3/revision_history)

### Inferences
- Daily budget for one Short/day: upload (own bucket, 1 of 100) + thumbnails.set (50) + captions.insert (400) + a few videos.list calls ≈ 450 units of the 10,000 shared pool. No audit needed.
- Approval gate pattern: agent uploads with `privacyStatus=private` (or `private` + `publishAt` after approval); the creator approves, then the agent sets `publishAt` or flips to public via `videos.update` (50 units). Uploading privately before approval is safe because nothing is public until approved.
- There is no API "isShort" flag in the docs reviewed; a vertical/square video ≤3 min appears to be classified as a Short automatically.
- For a single-user personal tool, publish the OAuth consent screen to "In production" (accepting the unverified-app warning) or re-consent weekly; keeping it in "Testing" will break refresh tokens every 7 days.
- Always set `containsSyntheticMedia=true` for realistic AI visuals/voices (see Q5).

### Gaps
- Exact date YouTube extended Shorts from 60 s to 3 min not shown on the help page (believed Oct 2024; unverified here).
- No official source found on whether `youtube.upload` needs Google OAuth app verification for a single-user app in production, or whether unverified production apps keep long-lived refresh tokens; only forum evidence.
- Did not read the full YouTube API Services Developer Policies (e.g., rules on storing data, required privacy policy) — needed before any future audit.
- Music eligibility rules for Shorts (linked help article) not read.

## 2. Instagram Reels via Instagram Graph API / Instagram API with Instagram Login

### Takeaway
A **professional (Business or Creator) Instagram account** can publish Reels through the **Instagram API with Instagram Login** without linking a Facebook Page, and an app that serves only accounts the developer owns/manages needs only **Standard Access — no App Review**. Constraints: the video must be at a **public URL** (resumable/binary upload is only for Facebook Login apps), there is **no native scheduling** (your app must hold the post and publish at the right time), and the limit is **100 API-published posts per rolling 24 h** (doc also says 50 in one place). A new `is_ai_generated` flag (June 2026) applies Meta's AI label at publish time.

### Cited Findings
**Account and login paths**
- Instagram Login "serves Instagram professional accounts without requiring a linked Facebook Page"; Facebook Login serves accounts "linked to a Facebook Page." A professional account "can represent a business or creator." — [Instagram Platform overview](https://developers.facebook.com/docs/instagram-platform/overview)
- Instagram Login uses `graph.instagram.com` and `instagram_business_*` permissions; not supported on this path: hashtag search, product tagging, partnership ads. — [Instagram Platform overview](https://developers.facebook.com/docs/instagram-platform/overview)
- Publishing permissions: Instagram Login → `instagram_business_basic`, `instagram_business_content_publish`; Facebook Login → `instagram_basic`, `instagram_content_publish`, `pages_read_engagement` (+`ads_management`/`ads_read` if Business Manager role). A Page requiring Page Publishing Authorization cannot be published to until PPA is complete. — [Content Publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing)
- Note naming inconsistency: the App Review page lists `instagram_business_content_publishing`. — [App Review for Instagram API](https://developers.facebook.com/docs/instagram-platform/app-review)
- Old scope names (`business_basic`, `business_content_publish`, …) deprecated 27 Jan 2025. — [Instagram Platform changelog](https://developers.facebook.com/documentation/instagram-platform/changelog)

**App review / development mode**
- App Review table: "My app is only for a business I own or manage" → Standard Access → App Review "Not required" (both Instagram Login and Facebook Login). Tech providers serving multiple businesses need Advanced Access + App Review. — [App Review for Instagram API](https://developers.facebook.com/docs/instagram-platform/app-review)
- "Your app can either use Facebook Login or Instagram Login but not both"; "Web or mobile Web is the only platform that currently supports Instagram API with Instagram Login." App review requires 1024x1024 icon, privacy policy URL, category, business email. — [App Review for Instagram API](https://developers.facebook.com/docs/instagram-platform/app-review)
- Tokens for your own professional accounts and tester accounts can be generated from the App Dashboard; Standard Access may leave "some features" not working until Advanced Access. — [Meta docs via search summary](https://developers.facebook.com/documentation/instagram-platform/overview)
- Long-lived token "valid for 60 days and can be refreshed before they expire." — [Instagram Platform overview](https://developers.facebook.com/docs/instagram-platform/overview)

**Rate limits**
- "Instagram accounts are limited to 100 API-published posts within a 24-hour moving period" (carousel = 1 post), enforced on `media_publish`; check via `GET /<IG_ID>/content_publishing_limit`. Same page's carousel section says "50 published posts within a 24-hour period" — unreconciled conflict. — [Content Publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing)
- General call limit: "Calls within 24 hours = 4800 * Number of Impressions" per app-user (Business Use Case rate limiting). — [Instagram Platform overview](https://developers.facebook.com/docs/instagram-platform/overview)

**Reels publishing flow**
- Step 1 `POST /<IG_ID>/media` with `media_type=REELS` + `video_url` (public server). Optional `upload_type=resumable` to `rupload.facebook.com` — "Only for apps that have implemented Facebook Login for Business." Step 2 poll `GET /<CONTAINER_ID>?fields=status_code` ("once per minute, for no more than 5 minutes"; values EXPIRED, ERROR, FINISHED, IN_PROGRESS, PUBLISHED). Step 3 `POST /<IG_ID>/media_publish` with `creation_id`. Published reels return `media_type=VIDEO`; check `media_product_type`. — [Content Publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing)
- Limitations: no shopping tags, no filters, JPEG-only images. No native scheduling; doc only tells apps that schedule to respect the limit. — [Content Publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing)

**Reels parameters and specs**
- Params: `caption` ("Maximum 2200 characters, 30 hashtags, and 20 @ tags"), `cover_url` (wins over `thumb_offset`), `thumb_offset` (ms, default 0), `share_to_feed` (no guarantee of Reels-tab placement), `collaborators` (up to 3), `audio_name` (rename once), `user_tags`, `location_id`, `trial_params` (`MANUAL` or `SS_PERFORMANCE`). — [IG User Media reference](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media)
- Video spec: MOV/MP4, moov atom at front, no edit lists; H.264 or HEVC, progressive, closed GOP, 4:2:0; AAC ≤48 kHz mono/stereo, 128 kbps; 23–60 fps; max width 1920 px; aspect 0.01:1–10:1, 9:16 recommended; VBR ≤25 Mbps; **3 s to 15 min; max 300 MB**. Cover: JPEG ≤8 MB, sRGB, 9:16 recommended. — [IG User Media reference](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media)
- Trial Reels via API added 3 Dec 2025; Instagram Audio API (attach licensed audio) launched 1 Jun 2026 for Facebook Login apps only; 22 Jun 2026 **`is_ai_generated`** param on container creation applies the AI info label; 30 Jul 2026 `media_url` may be omitted for licensed-audio reels; insights available to Instagram Login apps since 21 Jan 2025; `DELETE /{ig_media_id}` added Dec 2025. — [Instagram Platform changelog](https://developers.facebook.com/documentation/instagram-platform/changelog)
- A vendor glossary claims `is_ai_generated` cannot be changed after creation (unverified). — [inro.social glossary](https://www.inro.social/glossary/ai-content-disclosure)

### Inferences
- For this creator: switch Instagram to a Creator/Business account, create a Meta app with the Instagram use case + Instagram Login, add his own account, and stay on Standard Access (no review, no business verification) since only his own account is served.
- Public video hosting is required on the Instagram Login path: the local pipeline needs a temporary public URL (e.g., a signed object-storage link or tunnel) at publish time. Using Facebook Login + a linked Page would unlock resumable binary upload instead.
- Approval gate: create the container only after approval (containers can EXPIRE), poll, then publish; scheduling has to live in the local agent hub (cron/queue).
- 100/day is far above a one-Reel-per-day plan; rate limit is not a practical concern.
- Set `is_ai_generated=true` for realistic AI visuals/voices to avoid the Dec 2026 recommendation penalty (Q5).

### Gaps
- Container expiry time (e.g., 24 h) not stated in pages read.
- Whether a Meta app must be switched to "Live" mode to publish to the owner's own account, and whether Business Verification is needed for Standard Access — not stated explicitly on pages read.
- No India-specific restriction on the Instagram API found.
- Whether personal (non-professional) accounts can use any publishing API: docs only cover professional accounts (implying no).

## 3. LinkedIn personal-profile posting, video upload, limits, analytics, Community Management API, company pages

### Takeaway
Posting to a **personal profile** needs only the self-serve **"Share on LinkedIn"** product (`w_member_social`), no review. Video posts use the Videos API (initialize → upload 4 MB parts → finalize) and then the Posts API (or legacy ugcPosts/assets). LinkedIn has **no API scheduling** (only `PUBLISHED` accepted at creation), access tokens last **60 days with no refresh token** for non-partner apps, and **personal-profile analytics** (`r_member_postAnalytics`, `memberCreatorPostAnalytics`) and **company-page posting** sit inside the **vetted Community Management API**, which requires an application with a company page and a screencast for Standard tier — realistic for a business, hard for a solo student.

### Cited Findings
**Share on LinkedIn (personal profile)**
- Add the "Share on LinkedIn" product in the Developer Portal to get `w_member_social`, "Required to create a LinkedIn post on behalf of the authenticated member." Page (last updated Dec 2023) still documents `POST /v2/ugcPosts` and `POST /v2/assets?action=registerUpload` with `feedshare-video` recipe; visibility `CONNECTIONS` or `PUBLIC`. — [Share on LinkedIn](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/share-on-linkedin)
- Rate limits for Share on LinkedIn: Member 150 requests/day, Application 100,000 requests/day (UTC). — [Share on LinkedIn](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/share-on-linkedin)

**Posts API and Videos API (current)**
- "The Posts API replaces the ugcPosts API"; requires `Linkedin-Version: YYYYMM` and `X-Restli-Protocol-Version: 2.0.0`; permission table includes `w_member_social` ("Post, comment, and like posts on behalf of an authenticated member") and `w_organization_social` (company page roles ADMINISTRATOR, DIRECT_SPONSORED_CONTENT_POSTER, CONTENT_ADMIN). — [Posts API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api)
- Video posts: upload via Videos API to get `urn:li:video:{id}`, then `content.media.id` in `POST /rest/posts`. `lifecycleState`: "PUBLISHED is the only accepted field during creation" (DRAFT/PUBLISH_REQUESTED/PUBLISH_FAILED only appear in responses). — [Posts API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api)
- `r_member_social` (read a member's posts) is "restricted" / "closed… not accepting access requests." — [Posts API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api); [Community Management overview](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-overview)
- Videos API: owner can be a person URN (caller must match owner) or organization URN (ADMIN/DSC); spec "Three seconds to 30 minutes", "Between 75kb and 500MB", MP4; but `fileSizeBytes` says "Maximum allowed Videos size is 5GB" (internal inconsistency). Flow: `initializeUpload` → PUT 4 MB parts → collect ETags → `finalizeUpload`. Optional one English-only caption file (SRT) and custom thumbnail. Upload URLs typically expire 30 days. Videos API replaces Assets API. Doc updated Mar 2026. — [Videos API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/videos-api)
- Marketing version 202601 sunsets 15 Jan 2027 — pin a recent `Linkedin-Version`. — [Videos API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/videos-api)

**Tokens**
- "By default, access tokens are valid for 60 days and programmatic refresh tokens are valid for a year"; programmatic refresh tokens are for "approved Marketing Developer Platform (MDP) partners." — [LinkedIn programmatic refresh tokens](https://learn.microsoft.com/en-us/linkedin/shared/authentication/programmatic-refresh-tokens)

**Personal analytics [NEW 2025]**
- `memberCreatorPostAnalytics` with permission `r_member_postAnalytics` returns single-post (`q=entity`) or aggregate (`q=me`) stats; metrics IMPRESSION, MEMBERS_REACHED, RESHARE, REACTION, COMMENT, and from version 202604 also POST_SAVE, POST_SEND, LINK_CLICKS, PREMIUM_CTA_CLICKS, FOLLOWER_GAINED_FROM_CONTENT, PROFILE_VIEW_FROM_CONTENT; DAILY or TOTAL aggregation; "best-effort accurate." — [Member Post Statistics](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/members/post-statistics)
- Member Analytics (follower stats, post stats, member video analytics) is listed as an approved use case of the Community Management API. — [Community Management overview](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-overview)
- Member Post Analytics API launched July 2025 for tools like Hootsuite, Buffer, Sprinklr, Metricool, Later; vendors apply via a form at no cost. — [Social Media Today](https://www.socialmediatoday.com/news/linkedin-provides-analytics-data-members-third-party-platforms/752638/); [ppc.land](https://ppc.land/linkedin-enables-third-party-analytics-access-with-new-member-post-api/)

**Community Management API access**
- "Vetted Product with development and standard tiers"; Development tier = limited call volume (500 requests/app, 100/member); Standard tier requires a screencast demonstrating each use case; request only on new developer apps "that don't have access to other API products"; apps are tied to a company page (FAQ). — [Community Management overview](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-overview)
- Company page posting uses `w_organization_social` (CM API) with ADMINISTRATOR/CONTENT_ADMIN/DSC roles. — [Posts API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api)

### Inferences
- Minimal path: LinkedIn app (needs an associated LinkedIn Page — standard for any LinkedIn dev app) + "Share on LinkedIn" + "Sign In with LinkedIn using OpenID Connect" → `w_member_social` → Videos API + Posts API to his own profile. Since tokens die at 60 days with no refresh token, the agent hub must prompt him to re-authorize about every 55 days.
- Scheduling must be done locally (hold until approval/time, then call `POST /rest/posts`).
- Personal analytics by API is effectively out of reach for a solo student unless the CM API application succeeds; the native LinkedIn creator analytics UI or a scheduler that already holds `r_member_postAnalytics` (e.g., Buffer/Metricool per press) are the practical options.
- 150 member requests/day is ample for one video post/day (init + finalize + post ≈ 3-5 calls, part uploads go to upload URLs).

### Gaps
- Not confirmed in official docs that a Share-on-LinkedIn-only app may call `/rest/videos` and `/rest/posts` (versioned Marketing endpoints) rather than legacy `/v2/ugcPosts` + `/v2/assets`; the Posts/Videos pages list `w_member_social`, which suggests yes.
- Whether individuals (no registered company) are eligible for CM API Development tier — not stated on pages read.
- Commentary character limit (commonly 3,000) not confirmed in pages read.
- No India-specific LinkedIn API restriction found.

## 4. Open-source and low-cost schedulers (Postiz, Mixpost, Buffer/Later/Metricool APIs, n8n, Ayrshare)

### Takeaway
**Postiz** (AGPL-3.0, ~43k GitHub stars) is the strongest self-hosted fit: Docker deployment, YouTube/Instagram/LinkedIn among 14+ channels, official OAuth flows, a public API, webhooks, an **MCP server/CLI** and an n8n node — so local agents can draft posts into Postiz and the creator approves there. **Mixpost** (MIT Lite; paid Pro) is a Laravel alternative. **Buffer** opened a public GraphQL API with personal API keys in May 2026 (video by public URL). **n8n** has built-in YouTube upload and LinkedIn post nodes but no official Instagram node. **Ayrshare** is a paid API (~US$149/month Premium) — expensive for a student. All of these use the official platform APIs, so the platform-side limits in Q1-Q3 still apply.

### Cited Findings
**Postiz**
- Licence "AGPL-3.0"; open-source edition "Free forever"; channels: Instagram, YouTube, Dribbble, LinkedIn, Reddit, TikTok, Facebook, Pinterest, Threads, X, Slack, Discord, Mastodon, Bluesky; deploy "with Docker / Coolify / Railway / any VPS; you configure Postgres, Redis, storage and env vars"; repo has `docker-compose.yaml`; "uses official, platform-approved OAuth flows" and "does not automate or scrape"; public API + webhooks; "Agentic surfaces (MCP, CLI, Claude / ChatGPT / Codex / OpenClaw / Cursor connectors)"; NodeJS SDK, n8n custom node, Make.com; 43.3k stars, 8.3k forks. — [gitroomhq/postiz-app](https://github.com/gitroomhq/postiz-app)
- Public API: "90 requests per hour (100 for the cloud)" on the create-post endpoint; self-hosters can change it with `API_LIMIT`; base URL `https://{NEXT_PUBLIC_BACKEND_URL}/public/v1`; key from Settings > Developers > Public API. — [Postiz public API docs](https://docs.postiz.com/public-api/introduction); contradicted by a mirror stating 30 requests/hour across all endpoints (likely outdated) — [Mintlify mirror](https://www.mintlify.com/gitroomhq/postiz-app/api/rate-limits)
- A GitHub issue requests LinkedIn `r_member_postAnalytics` support, noting it's part of the CM API product. — [Postiz issue #1680](https://github.com/gitroomhq/postiz-app/issues/1680)

**Mixpost**
- MIT License (sponsored by Inovector); self-hosted; deploy via Docker Compose, LAMP/LEMP, Ansible; official site lists Instagram, LinkedIn, YouTube, Facebook, Threads, Mastodon, Pinterest, TikTok, X, Bluesky. — [inovector/mixpost](https://github.com/inovector/mixpost); [linux-server-admin wiki](https://wiki.linux-server-admin.com/web-apps/social-media/mixpost)
- Lite is free and "deliberately limited" (claim: 3 platforms only), Pro US$299 — from a competitor with commercial interest; unconfirmed. — [Blotato comparison](https://www.blotato.com/blog/mixpost-vs-postiz)

**Buffer**
- Public API opened May 2026 with a CLI; any Buffer account (free or paid) can generate a personal API key at publish.buffer.com/settings/api; video posts via `video` asset with optional `thumbnailUrl`; video must be at a public URL (no binary upload); roadmap notes video not supported in `createIdea`. — [Buffer: API is open](https://buffer.com/resources/buffer-api-is-here/); [Buffer create video post example](https://developers.buffer.com/examples/create-video-post.html); [Buffer API roadmap](https://developers.buffer.com/roadmap)

**n8n**
- Built-in YouTube node includes "Upload a video"; a community bug report says it fails on some .mp4 files with "Media type 'application/mp4' is not supported." — [n8n YouTube node docs](https://docs.n8n.io/nodes/n8n-nodes-base.youTube); [n8n community](https://community.n8n.io/t/automate-video-publishing-across-various-social-media-platforms/145003)
- Built-in LinkedIn node: one operation, Post → Create, "Post As" Person or Organization, Media Category for "images or article URLs"; video not mentioned. — [n8n LinkedIn node docs](https://docs.n8n.io/integrations/builtin/app-nodes/n8n-nodes-base.linkedin/)
- No official Instagram publishing node found; templates use HTTP Request to the Meta Graph API, or third-party nodes (Zernio, Upload-Post, Blotato, Postiz). — [n8n template 4478](https://n8n.io/workflows/4478-auto-publish-youtube-videos-to-facebook-and-instagram-with-ai-generated-captions/); [Zernio n8n docs](https://docs.zernio.com/resources/integrations/n8n); [Upload-Post n8n](https://n8n.io/integrations/upload-post)

**Ayrshare**
- Premium ~US$149/month (1 social profile) or ~US$129/month annual; Launch ~US$299 (10 profiles); Business ~US$599 (30 profiles) — third-party price trackers, Sept-Nov 2026; confirm on ayrshare.com/pricing. — [Upload-Post Ayrshare pricing](https://www.upload-post.com/ayrshare-pricing/); [Blotato Ayrshare pricing](https://www.blotato.com/blog/ayrshare-pricing); [Ayrshare pricing](https://ayrshare.com/pricing)
- Ayrshare publishes guidance on the Google "unverified app" 403 and audit pipeline (vendor page). — [Ayrshare](https://www.ayrshare.com/solutions/google-api-error-403-unverified-app-how-to-fix-the-audit-pipeline/)

### Inferences
- Self-hosted Postiz/Mixpost still require the creator to register **his own** Google Cloud project, Meta app and LinkedIn app and paste client IDs/secrets — they do not bypass Q1-Q3 requirements; they only add a UI, queue, calendar and approval workflow.
- AGPL-3.0 is fine for personal self-hosting; it only matters if he modifies Postiz and offers it as a network service to others.
- On Windows, Postiz should run via Docker Desktop (WSL2) using the repo's docker-compose; the Postiz MCP server would let local agents create draft/scheduled posts while he approves in the Postiz UI — a good match for "prepare then approve."
- Hosted APIs (Ayrshare, Upload-Post, Zernio, Blotato) avoid app setup but cost money and add a third party holding his tokens.

### Gaps
- No source read on running Postiz specifically on Windows, or on Postiz's built-in approval/"preview" workflow.
- Later and Metricool public API details (availability, price, posting support) not researched.
- Mixpost Lite's exact platform limits unconfirmed.

## 5. Terms-of-service risks: unofficial automation, AI-disclosure labels, reused-content/spam policies (and India rules)

### Takeaway
Unofficial methods (instagrapi/private mobile API, Selenium/browser uploaders, LinkedIn automation extensions) violate platform terms and carry real restriction/ban risk with no reliable ban-rate data; official APIs remove that risk. In 2026 AI disclosure became enforceable: YouTube requires the altered/synthetic flag (`containsSyntheticMedia` via API), Instagram since **2 Dec 2026** removes unlabeled realistic AI content from recommendations (API flag `is_ai_generated`), YouTube's **inauthentic/"generic or repetitive" content** policy can demonetize whole channels for templated mass production, and India's **IT Rules amendment (in force 20 Feb 2026)** mandates labelling of synthetically generated content.

### Cited Findings
**Unofficial automation (all flagged BAN RISK)**
- instagrapi (Instagram private API wrapper) says it is "best suited for testing, research, and controlled internal automation"; account trust, proxies, device state, challenges and rate limits change independently of the library; Meta restricted the project's Telegram group. — [instagrapi on PyPI](https://pypi.org/project/instagrapi)
- Maintainers advise treating a shared IP pool as higher risk. — [instagrapi best practices](https://subzeroid.github.io/instagrapi/usage-guide/best-practices.html)
- Vendors claim instagrapi accounts are routinely shadowbanned/suspended (marketing, no data). — [bot.space blog](https://www.bot.space/blog/the-dangers-of-unofficial-instagram-dm-apis-why-theyll-get-you-banned)
- LinkedIn does not permit third-party crawlers, bots, browser plug-ins or extensions that scrape or automate activity; members using them risk restriction or shutdown (User Agreement §8.2). — [LinkedIn Help: Prohibited software and extensions](https://www.linkedin.com/help/linkedin/answer/a1341387); [LinkedIn Help: Automated activity](https://www.linkedin.com/help/linkedin/answer/90586)

**AI disclosure**
- YouTube: must disclose realistic AI content that makes a real person appear to say/do something, alters real events/places, generates realistic scenes, or AI music as main focus; not required for clearly unrealistic/animated content, beauty filters, caption creation, or AI help with "outline, script, thumbnail, title, or infographic." Disclosure via "AI use" at upload; repeated non-disclosure can bring penalties incl. removal or YPP suspension; disclosure itself doesn't limit audience/monetization; content from YouTube's GenAI tools may be auto-labelled. — [YouTube Help: Disclosing altered or synthetic content](https://support.google.com/youtube/answer/14328491)
- API equivalent: `status.containsSyntheticMedia` on `videos.insert`/`videos.update`. — [Videos resource](https://developers.google.com/youtube/v3/docs/videos)
- Meta: may require AI label for photorealistic video or realistic-sounding audio that was digitally created/altered; stylized/cartoon content exempt; penalties unspecified on help page. — [Meta Help: AI content](https://www.meta.com/help/artificial-intelligence/1783222608822690/)
- Instagram, 2 Dec 2026: unlabeled realistic AI content becomes "ineligible for recommendations to new audiences"; profiles that repeatedly post undisclosed AI content lose recommendation eligibility; creators are notified and can fix by adding the label; files with industry-standard AI signals trigger pre-publish warnings; new "Captured with a camera" label. Reports conflict on whether still images are now included. — [TechCrunch](https://techcrunch.com/2026/12/02/instagram-cracks-down-on-undisclosed-realistic-ai-generated-content/); [Digital Trends](https://www.digitaltrends.com/social-media/instagram-unlabeled-ai-posts-recommendations/)
- API: `is_ai_generated=true` on container creation applies the AI info label (22 Jun 2026). — [Instagram Platform changelog](https://developers.facebook.com/documentation/instagram-platform/changelog)

**Reused/repetitive content and spam**
- YouTube renamed "repetitious" to "inauthentic content" on 15 Jul 2025 to clarify it includes repetitive or mass-produced content; July 2026 clarification reorganised it (section renamed "Generic or Repetitive Content"); AI use does not automatically disqualify monetization; template content "with little to no variation" or "easily replicable at scale" is targeted; violations can remove monetization from the entire channel. — [Tubefilter](https://www.tubefilter.com/2026/07/13/youtube-inauthentic-content-monetization-policy-update/); [TechCrunch](https://techcrunch.com/2026/07/20/youtube-clarifies-policies-around-ai-slop-and-upsetting-videos/); [YouTube Help: channel monetization policies](https://support.google.com/youtube/answer/1311392?hl=en)

**India**
- IT (Intermediary Guidelines and Digital Media Ethics Code) Amendment Rules, 2026 notified 10 Feb 2026, in force 20 Feb 2026: define "synthetically generated information", require prominent labels, require Significant Social Media Intermediaries to obtain user declarations on whether content is synthetic and verify them, and shorten takedown timelines (law-firm/news summaries, not Gazette text). — [Business Today](https://www.businesstoday.in/technology/story/govt-tightens-rules-on-ai-generated-content-mandates-labels-and-faster-takedowns-515505-2026-02-10); [Bar & Bench](https://www.barandbench.com/news/law-policy/centre-amends-it-rules-to-regulate-ai-generated-content-takedown-timelines-reduced); [Chambers](https://chambers.com/articles/government-notifies-information-technology-amendment-rules-2026)

### Inferences
- Use only official APIs (directly or via Postiz/Mixpost/Buffer). Do not use instagrapi, Selenium/Playwright uploaders or LinkedIn automation extensions on his real accounts.
- Build disclosure into the approval step: each draft carries an "AI realistic?" checkbox that maps to YouTube `containsSyntheticMedia`, Instagram `is_ai_generated`, and a caption note for LinkedIn (no LinkedIn API AI flag was found).
- Daily automated uploads are allowed by the APIs, but templated, low-variation AI Shorts risk YouTube's inauthentic-content enforcement and Instagram reach penalties; human editing and varied, original content reduce risk.
- India's rules mostly bind platforms, but YouTube/Instagram are expected to surface declaration prompts to Indian uploaders; labelling realistic AI content keeps him compliant.

### Gaps
- Did not read YouTube Terms of Service text on automated/non-API access (Selenium uploaders); risk is inferred, not quoted.
- No reliable data on ban likelihood for any unofficial tool.
- No LinkedIn API field or policy page for AI-content labels found; LinkedIn's own AI disclosure rules (C2PA "Cr" badge) not researched.
- Official MeitY Gazette text not read; SSMI threshold (reportedly 50 lakh users) unverified.
