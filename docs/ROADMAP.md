# PopReels roadmap

PopReels is a short-video app in the style of TikTok, Reels and Shorts. This document covers what's built, how to switch on live messaging, and the plan for features and scaling.

**Stack:** Next.js 15 (App Router) · MongoDB Atlas + Mongoose · NextAuth (credentials, JWT) · ImageKit (video storage and CDN) · Pusher Channels (live updates) · Upstash Redis (rate limits, optional) · neobrutalism.com UI kit (shadcn registry).

---

## Built so far

- **Feed:** a full-screen, snap-scrolling feed. Reels autoplay when in view, and you can tap to pause, double-tap to like, and use the keyboard.
- **Engagement:** likes, comments (add and delete your own) and a share menu (copy link, system share sheet, WhatsApp, X, Email, Send to a chat). Shared links open the feed at that reel.
- **Upload:** drag-and-drop upload straight to ImageKit with progress and cancel.
- **Accounts:** usernames (unique `@handle`) and profiles with a reel grid and stats.
- **Messages:** 1:1 and group chats, sharing reels into chats, a typing indicator, read receipts ("Seen" / "Seen by …"), unread badges, and online status. Uses Pusher; falls back to polling when Pusher isn't configured.

### Turning on live messaging (Pusher)

1. Create a free **Channels** app at <https://dashboard.pusher.com>.
2. In **App Settings**, enable **client events**. The typing indicator uses them.
3. Under **Webhooks**, add `https://<your-domain>/api/webhooks/pusher` with the **Channel existence** event type. This drives online/offline status. For local testing, expose port 3000 with a tunnel such as ngrok.
4. Add these to `.env` (see `.env.example`):
   ```
   PUSHER_APP_ID=...
   PUSHER_SECRET=...
   NEXT_PUBLIC_PUSHER_KEY=...
   NEXT_PUBLIC_PUSHER_CLUSTER=...
   ```
5. Restart `npm run dev`. Without these variables the app still works: chats poll every 3s, the inbox every 8s, and there's no typing indicator or online status.

### How messaging works

| Piece | Where |
|---|---|
| Data: `Conversation`, `ConversationMember` (per-user unread/read state), `Message` | `models/` |
| Server logic (send, fan-out, inbox, read state) | `lib/messaging.ts` |
| Live updates, server side (the only file that talks to Pusher) | `lib/realtime.ts` |
| Live updates, browser side (shared connection, `useChannel`, polling fallback) | `lib/realtime-client.ts` |
| Channel authorization: you can only join your own user channel and chats you're in | `app/api/pusher/auth` |
| Online-status webhook (signature-verified) | `app/api/webhooks/pusher` |
| API | `app/api/conversations/**`, `app/api/users/search` |
| UI | `app/messages/**`, `app/components/messages/*` |

Channels:
- `private-user-<id>`: your inbox updates and unread counts. Pusher's "occupied/vacated" webhook for this channel means online/offline.
- `presence-conversation-<id>`: new messages, read receipts and typing for an open chat.

Every send carries a `clientId`, so a retried send never creates a duplicate. Unread counts are stored and updated as messages arrive, so the inbox never counts messages.

### Migrations

Run these against each environment (local, staging, production) after deploying the matching code. Both are safe to run more than once.

- `node --env-file=.env scripts/backfill-usernames.mjs` gives users created before usernames existed a handle.
- `node --env-file=.env scripts/migrate-phase1.mjs` moves likes from the old list on each video into the `likes` collection, recalculates `likesCount` and `commentsCount` from the real data, creates the new indexes and drops the redundant `userId_1` index. Rerun it any time to repair counters.

### API conventions (since Phase 1)

- **Errors:** every route wrapped in `route()` (`lib/api.ts`) answers `{ error, details? }` with a proper status. Throw `ApiError(status, message)` from anywhere in a handler. Validation failures return 400 with the field errors in `details`.
- **Validation:** request bodies and query strings are checked with zod schemas in `lib/validation.ts` (`parseBody`, `parseQuery`).
- **Service layer:** routes stay thin and call `lib/services/{videos,likes,comments}.ts`. Messaging logic lives in `lib/messaging.ts`.
- **Pagination:** list endpoints return `{ items, nextCursor }`. Pass `?cursor=<nextCursor>&limit=<n>` (maximum 30) for the next page. `nextCursor: null` means the end.
  - `GET /api/video`: the feed (public).
  - `GET /api/video/:id`: a single reel (for shared links).
  - `GET /api/users/:username/videos`: one user's reels, plus `stats` on the first page.

---

## Phase 1: Foundations ✅ done

- [x] **Likes in their own collection:** `Like {videoId, userId}` (unique) plus a stored `likesCount` on the video. A like changes the count only when a Like record is actually created or deleted, so double-clicks and simultaneous requests can't make the count drift (tested with 5 simultaneous toggles).
- [x] **Stored `commentsCount`:** updated with `$inc` when a comment is added or deleted. The feed no longer counts comments on every request.
- [x] **Feed pagination:** pages of 10, ordered by `(createdAt, _id)`. The next page loads when you're 3 reels from the end. A shared link to an older reel fetches it with `GET /api/video/:id`.
- [x] **Profile API:** `GET /api/users/:username/videos` with server-side totals, plus "Load more" on the profile page.
- [x] **Indexes:** `videos {createdAt:-1,_id:-1}`, `videos {userId:1,createdAt:-1,_id:-1}`, `likes {videoId:1,userId:1}` unique, and `likes {userId:1,createdAt:-1}`.
- [x] **Validation and structure:** zod schemas, one error format, a `route()` wrapper and services. Uploads must point to our ImageKit account and can't set their own counters. Emails are stored and matched in lowercase.
- [x] **Database connections:** `maxPoolSize` (default 10, override with `MONGODB_MAX_POOL_SIZE`), plus timeouts so requests fail fast. See the sizing notes in `lib/db.ts`.

Not done yet, and folded into later phases:
- The messaging routes still use their own try/catch. Move them to `route()` and zod when Phase 2 touches them.
- Comments are capped at the newest 200 per video; add cursor pagination when comment volume needs it.

## Phase 2: Social graph

- [x] Follows: followers and following, with a **Following** feed next to **For You**. (`Follow` collection + denormalised counts on `User`; the Following feed reads on request with `userId $in <followed ids>`.)
- [ ] Public profiles at `/u/[username]` and editing your profile (avatar upload through ImageKit, bio).
- [ ] Notifications for likes, comments, follows and DMs: a `Notification` collection, delivered live through the existing `private-user-<id>` channel.
- [ ] Deleting and editing your own videos; deleting your own messages.

## Phase 3: Video pipeline

- [ ] **Adaptive streaming:** ImageKit HLS (`ik-master.m3u8` with `tr=sr-240_360_480_720_1080`), played with hls.js outside Safari, so quality adjusts to the connection.
- [ ] **ImageKit webhooks:** move a video from `processing` to `ready` when ImageKit finishes. Only ready videos appear in feeds.
- [x] **Upload limits enforced on the server:** maximum length (3 min) and size (100 MB), and checking the file really is a video, against ImageKit's record of the file (`lib/services/media.ts`); rejected files are deleted. Upload tokens need a login.
- [x] **Compression before upload:** big files are re-encoded in the browser (Mediabunny/WebCodecs) to 1080p H.264 at 2.5 Mbps, about 19 MB per minute (`lib/compress-video.ts`).
- [ ] Let uploaders pick the thumbnail frame. Clean up ImageKit files that were uploaded but never published.
- [ ] Load the next reel's first segment in advance, and measure watch time and completion.
- [ ] **ImageKit quota:** the free plan limits video processing. When the limit is hit, ImageKit returns `403 ELIMIT` and the player falls back to the original file (`tr=orig-true`, see `lib/video.ts`). Upgrade the plan or move to HLS before launch.

## Phase 4: Discovery and ranking

- [ ] Hashtags and @mentions in descriptions, and search for users, hashtags and videos (Atlas Search).
- [ ] **Event tracking:** views, watch time, likes and shares, collected through a queue and written in batches.
- [ ] **"For You" v1:** a score from engagement (weighted likes, shares and completion rate) that decays over time, recalculated by a scheduled job.
- [ ] **"For You" v2:** personalised to each user's interests.
- [ ] Trending page; sounds and audio reuse.

## Phase 5: Trust and safety

- [ ] Blocking users (which also blocks DMs), reporting videos, comments and messages, and a moderation queue.
- [ ] Automatic moderation of uploads (AWS Rekognition or ImageKit add-ons).
- [ ] Email verification, password reset, and Google sign-in (another NextAuth provider).
- [ ] Rate limits on login, upload, comment and like. Messages already have one: 20 per 10s, active once Upstash is configured.

## Phase 6: Running it in production

- [ ] Tests: Vitest for API and services, Playwright for full flows (feed, upload, DM), and GitHub Actions to run them.
- [ ] Error tracking (Sentry), structured logs, product analytics (PostHog), and a staging environment.

---

## How it scales

| Layer | Now | Scaling plan |
|---|---|---|
| App servers | Next.js, stateless JWT sessions | Run more copies as traffic grows (Vercel scales automatically). No in-memory state, so any copy can serve any request. |
| Database | Atlas | Proper indexes, stored counters, cursor pagination, and reading from replicas for feeds. At large scale, split (shard) `messages` by conversationId and `events` by time; archive old events. |
| Cache | none | Upstash Redis for cached feed pages and profiles, rate limits, and fast-moving counters (updated in Redis, written to Mongo periodically). |
| Background work | none | A queue (Upstash QStash, later SQS) for sending to many users at once (notifications, large groups), ranking jobs, event collection, and processing webhooks. |
| Live updates | Pusher | Pusher handles the connections (free tier: 100 concurrent, 200k messages/day). Because all calls go through `lib/realtime*`, it can move to Ably or self-hosted Socket.IO + Redis if costs require. |
| Video | ImageKit storage + CDN | Fine for a long time. At very large scale, move to S3 + MediaConvert/Mux + CloudFront for cost, behind a `lib/storage` interface. |
| Feeds | Every request reads the database | "Following" is built on read at first, then built ahead of time for most accounts, with very popular accounts merged in at read time. "For You" is precomputed into Redis. |
| Hosting | One shared EC2 machine (Docker + nginx) behind Cloudflare, stopped 1–8 AM IST; see `docs/DEPLOYMENT.md` | A second container per app for no-downtime deploys, then an ALB + Auto Scaling group (or ECS) running the same ECR images. Sessions are JWTs, so nothing in the app changes. |
