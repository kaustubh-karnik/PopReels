<div align="center">

<a href="https://popreels.kaustubhkarnik.dev"><img src="docs/screenshots/banner.png" alt="PopReels: Short videos. Loud vibes." width="100%" /></a>

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://readme-typing-svg.demolab.com/?font=Archivo+Black&size=26&duration=2600&pause=900&center=true&vCenter=true&width=640&height=48&lines=Snap-scroll+the+feed.;Double-tap+to+like.;Slide+into+the+DMs.;Compress+in+the+browser.;Ship+to+AWS+on+every+push.&color=FFDC58" />
  <img src="https://readme-typing-svg.demolab.com/?font=Archivo+Black&size=26&duration=2600&pause=900&center=true&vCenter=true&width=640&height=48&lines=Snap-scroll+the+feed.;Double-tap+to+like.;Slide+into+the+DMs.;Compress+in+the+browser.;Ship+to+AWS+on+every+push.&color=000000" alt="Snap-scroll the feed. Double-tap to like. Slide into the DMs." />
</picture>

A full-stack short-video app in the spirit of Reels and Shorts: a snap-scrolling feed, likes, comments, follows, live direct messages and in-browser video compression. It runs on self-hosted AWS infrastructure.

<a href="https://popreels.kaustubhkarnik.dev"><img src="https://img.shields.io/badge/%E2%96%B6%20Live%20demo-FFDC58?style=for-the-badge&labelColor=000000" alt="Live demo" /></a> <a href="docs/ARCHITECTURE.md"><img src="https://img.shields.io/badge/Architecture-8FD3FF?style=for-the-badge" alt="Architecture" /></a> <a href="docs/DEPLOYMENT.md"><img src="https://img.shields.io/badge/Deployment-FF90C2?style=for-the-badge" alt="Deployment" /></a> <a href="docs/ROADMAP.md"><img src="https://img.shields.io/badge/Roadmap-A3E8A0?style=for-the-badge" alt="Roadmap" /></a>

<a href="https://popreels.kaustubhkarnik.dev"><img src="https://img.shields.io/website?url=https%3A%2F%2Fpopreels.kaustubhkarnik.dev%2Fapi%2Fhealth&style=for-the-badge&label=status&labelColor=000000&up_color=A3E8A0&down_color=FF90C2&up_message=online&down_message=sleeping" alt="Site status" /></a> <a href="https://github.com/kaustubh-karnik/PopReels/actions/workflows/deploy.yml"><img src="https://img.shields.io/github/actions/workflow/status/kaustubh-karnik/PopReels/deploy.yml?branch=main&style=for-the-badge&label=deploy&labelColor=000000&color=A3E8A0" alt="Deploy status" /></a> <a href="https://github.com/kaustubh-karnik/PopReels/commits/main"><img src="https://img.shields.io/github/last-commit/kaustubh-karnik/PopReels?style=for-the-badge&labelColor=000000&color=8FD3FF" alt="Last commit" /></a> <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-FFDC58?style=for-the-badge&labelColor=000000" alt="MIT License" /></a> <a href="https://github.com/kaustubh-karnik/PopReels/stargazers"><img src="https://img.shields.io/github/stars/kaustubh-karnik/PopReels?style=for-the-badge&labelColor=000000&color=FFAD6B" alt="Stars" /></a>

<br />
<br />

<img src="docs/screenshots/demo.gif" alt="A scroll through the PopReels landing page" width="820" />

</div>

---

## 📑 Contents

- [Screenshots](#-screenshots)
- [Features](#-features)
- [Tech stack](#-tech-stack)
- [Architecture](#-architecture)
- [Getting started](#-getting-started)
- [Environment variables](#-environment-variables)
- [Project structure](#-project-structure)
- [API overview](#-api-overview)
- [Deployment](#-deployment)
- [Roadmap](#-roadmap)
- [License](#-license)

---

## 📸 Screenshots

<table>
<tr>
<td width="72%" valign="top">
<img src="docs/screenshots/feed.png" alt="The snap-scrolling feed with For You and Following tabs" />
<p align="center"><sub><b>The feed</b>: full-screen reels, For You and Following, with like, comment and share on the side</sub></p>
</td>
<td width="28%" valign="top">
<img src="docs/screenshots/feed-mobile.png" alt="The feed on a phone" />
<p align="center"><sub><b>On a phone</b></sub></p>
</td>
</tr>
</table>

<table>
<tr>
<td width="50%" valign="top">
<img src="docs/screenshots/creator.png" alt="A creator's public profile with a reel grid" />
<p align="center"><sub><b>Creator profiles</b>: stats, follow button and a reel grid</sub></p>
</td>
<td width="50%" valign="top">
<img src="docs/screenshots/comments.png" alt="The comments sheet open over a reel" />
<p align="center"><sub><b>Comments</b>: a sheet that slides over the reel</sub></p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/screenshots/upload.png" alt="The upload page with drag and drop" />
<p align="center"><sub><b>Upload</b>: drag and drop, compressed in the browser</sub></p>
</td>
<td width="50%" valign="top">
<img src="docs/screenshots/messages.png" alt="The messages inbox" />
<p align="center"><sub><b>Messages</b>: 1:1 and group chats with live updates</sub></p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="docs/screenshots/landing.png" alt="PopReels landing page" />
<p align="center"><sub><b>Landing page</b>: live reel previews</sub></p>
</td>
<td width="50%" valign="top">
<img src="docs/screenshots/login.png" alt="PopReels login page" />
<p align="center"><sub><b>Log in</b>, with reels playing alongside the form</sub></p>
</td>
</tr>
</table>

---

## ✨ Features

<table>
<tr>
<td width="50%" valign="top">

### 🎬 The feed
- Full-screen, **snap-scrolling** vertical feed
- Reels **autoplay** when they come into view
- Tap to pause, **double-tap to like**, keyboard controls
- **For You** and **Following** tabs
- Cursor pagination that loads more before you reach the end
- Shared links open the feed at that exact reel

</td>
<td width="50%" valign="top">

### ❤️ Engagement
- Likes that don't double-count, enforced by a unique index
- Comments (add and delete your own)
- Share menu: copy link, system share sheet, WhatsApp, X, email, or **send to a chat**
- **Follow** creators, with follower and following counts

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 💬 Live messaging
- 1:1 and **group chats**
- Share reels straight into a conversation
- **Typing indicator**, read receipts ("Seen by …") and unread badges
- **Online status** driven by Pusher presence webhooks
- If Pusher isn't configured, chats **poll** instead and still work

</td>
<td width="50%" valign="top">

### ⬆️ Uploads and profiles
- Drag-and-drop upload **directly to ImageKit**, with progress and cancel
- **In-browser compression** (WebCodecs via Mediabunny) to 1080p H.264, about 19 MB per minute
- Server checks every upload against ImageKit's own record of the file (≤ 3 min, ≤ 100 MB)
- Unique `@handles`, public profiles at `/u/[username]`, and editable photos and banners

</td>
</tr>
</table>

> 🎨 **Neobrutalist UI:** thick borders, hard shadows and loud pastels, built on the [neobrutalism.com](https://www.neobrutalism.com) shadcn registry with Archivo Black and Space Grotesk.

---

## 🧰 Tech stack

<p align="center">
  <img src="https://skillicons.dev/icons?i=nextjs,react,ts,tailwind,mongodb,docker,aws,cloudflare,nginx,githubactions" alt="Next.js, React, TypeScript, Tailwind, MongoDB, Docker, AWS, Cloudflare, Nginx, GitHub Actions" />
</p>

| Layer | Technology |
|---|---|
| **Framework** | Next.js 15 (App Router, standalone output), React 19, TypeScript |
| **Styling** | Tailwind CSS v4, Radix UI, shadcn/ui (neobrutalism), lucide-react, sonner |
| **Data** | MongoDB Atlas + Mongoose |
| **Auth** | NextAuth (credentials provider, JWT sessions), bcrypt |
| **Media** | ImageKit (storage, transforms and CDN), Mediabunny (compression in the browser) |
| **Realtime** | Pusher Channels (private and presence channels, webhooks) |
| **Validation** | zod |
| **Rate limiting** | Upstash Redis (optional) |
| **Infrastructure** | Docker, Nginx, AWS EC2 (Graviton), ECR, SSM, EventBridge Scheduler, Cloudflare (DNS, proxy, Workers) |
| **CI/CD** | GitHub Actions with OIDC, so no AWS keys are stored |

---

## 🏗 Architecture

```
 Browser ──► https://popreels.kaustubhkarnik.dev
               │
   ┌────────── Cloudflare ──────────┐
   │ DNS · HTTPS · DDoS · CDN       │
   │ Worker "offline-gate"          │──► friendly "sleeping" page (1–8 AM / during outages)
   └───────────────┬────────────────┘
                   │ HTTPS (origin certificate, Full-strict)
   ┌──── AWS EC2 t4g.small · Docker ────┐
   │  edge-nginx  ──►  popreels (Next.js)│
   └──────────────────┬─────────────────┘
                      ▼
     MongoDB Atlas · ImageKit · Pusher      (all state lives here; the server is stateless)

 GitHub Actions ──OIDC──► ECR (arm64 image) ──SSM──► deploy.sh on EC2 (health-checked, auto-rollback)
```

**Highlights**

- 🔐 **No stored cloud credentials.** GitHub Actions exchanges an OIDC token for a short-lived IAM role, and secrets live in SSM Parameter Store.
- 🧱 **The origin is locked down.** Ports 80/443 accept only Cloudflare IPs, there's no SSH (access is through Session Manager), and IMDSv2 is required.
- 🌙 **Scheduled downtime.** EventBridge stops the server overnight to save about 30% on compute, and a Cloudflare Worker serves an offline page meanwhile.
- ♻️ **Safe deploys.** `deploy.sh` waits for the container's health check and rolls back to the previous image automatically if it fails.
- 📈 **Ready to scale out.** JWT sessions and no in-memory state mean more instances can sit behind a load balancer without rewriting the app.

The [architecture guide](docs/ARCHITECTURE.md) explains every piece and the trade-offs behind it.

---

## 🚀 Getting started

### Prerequisites

- **Node.js 22+** and npm
- A **MongoDB** database (Atlas free tier works)
- An **ImageKit** account
- *Optional:* a **Pusher Channels** app for live messaging, and **Upstash Redis** for rate limiting

### Run locally

```bash
# 1. Clone
git clone https://github.com/kaustubh-karnik/PopReels.git
cd PopReels

# 2. Install
npm install

# 3. Configure
cp .env.example .env      # then fill in the values (see below)

# 4. Start the dev server
npm run dev               # or: npm run dev:turbo
```

Open **http://localhost:3000**, create an account and upload your first reel. 🎉

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run dev:turbo` | Start the dev server with Turbopack |
| `npm run build` | Production build (standalone output) |
| `npm start` | Serve the production build |
| `npm run lint` | Lint with ESLint |

### Database migrations

These are safe to run more than once. Run them against each environment after deploying the matching code:

```bash
node --env-file=.env scripts/backfill-usernames.mjs       # give older accounts a @handle
node --env-file=.env scripts/migrate-phase1.mjs           # likes collection, counters and indexes
node --env-file=.env scripts/backfill-profile-totals.mjs  # stored profile totals
```

---

## 🔑 Environment variables

| Variable | Required | Description |
|---|:---:|---|
| `MONGODB_URI` | ✅ | MongoDB connection string, including a database name |
| `NEXTAUTH_SECRET` | ✅ | Secret used to sign session JWTs |
| `NEXTAUTH_URL` | ✅ | Public URL of the app (`http://localhost:3000` locally) |
| `NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY` | ✅ | ImageKit public key |
| `IMAGEKIT_PRIVATE_KEY` | ✅ | ImageKit private key (server only) |
| `NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT` | ✅ | ImageKit URL endpoint |
| `PUSHER_APP_ID` / `PUSHER_SECRET` | ➖ | Pusher server credentials, for live messaging |
| `NEXT_PUBLIC_PUSHER_KEY` / `NEXT_PUBLIC_PUSHER_CLUSTER` | ➖ | Pusher client key and cluster |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | ➖ | Enables message rate limiting (20 per 10 s) |
| `MONGODB_MAX_POOL_SIZE` | ➖ | MongoDB connection pool size per instance (default 10) |

> [!NOTE]
> `NEXT_PUBLIC_*` values are baked into the browser bundle **at build time**, so in CI they're passed as Docker build arguments. Without the Pusher variables, the app falls back to polling: chats every 3 s, the inbox every 8 s.

<details>
<summary><b>Turning on live messaging with Pusher</b></summary>

<br />

1. Create a free **Channels** app at [dashboard.pusher.com](https://dashboard.pusher.com).
2. In **App Settings**, enable **client events**. The typing indicator uses them.
3. Under **Webhooks**, add `https://<your-domain>/api/webhooks/pusher` with the **Channel existence** event type. This drives online status. For local testing, expose port 3000 with a tunnel such as ngrok.
4. Add the four Pusher variables to `.env` and restart the dev server.

</details>

---

## 📁 Project structure

```
PopReels/
├── app/
│   ├── api/                 # Route handlers: auth, video, users, conversations, pusher, webhooks, health
│   ├── components/          # App components: reels/, messages/, profile/, Navbar, Providers…
│   ├── home/                # The feed
│   ├── messages/            # Inbox and chat pages
│   ├── u/[username]/        # Public profiles
│   ├── profile/ upload/     # Your profile and the upload flow
│   └── login/ register/     # Authentication pages
├── components/ui/           # shadcn / neobrutalism UI primitives
├── lib/
│   ├── services/            # Business logic: videos, likes, comments, follows, media
│   ├── api.ts               # route() wrapper + ApiError, one error format
│   ├── validation.ts        # zod schemas (parseBody / parseQuery)
│   ├── messaging.ts         # Send, fan-out, inbox and read state
│   ├── realtime*.ts         # Pusher on the server and in the browser, with a polling fallback
│   ├── compress-video.ts    # Compression in the browser via WebCodecs
│   └── db.ts auth.ts …      # Mongo connection, NextAuth config
├── models/                  # Mongoose models: User, Video, Like, Comment, Follow, Conversation, Message…
├── scripts/                 # Data migrations and backfills
├── deploy/                  # compose, deploy.sh, edge Nginx, Cloudflare Worker
├── docs/                    # Architecture, deployment and roadmap
├── .github/workflows/       # CI/CD: check, build arm64 image, push to ECR, deploy over SSM
└── Dockerfile               # Multi-stage, non-root, standalone Next.js image
```

---

## 🔌 API overview

Every route uses a shared `route()` wrapper that returns errors as `{ error, details? }` with a proper status. Request bodies and query strings are checked with zod. List endpoints use cursor pagination: `?cursor=<nextCursor>&limit=<n>` returns `{ items, nextCursor }`.

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/video` | The feed (public, paginated) |
| `POST` | `/api/video` | Publish an uploaded reel |
| `GET` | `/api/video/:id` | A single reel, for shared links |
| `POST` | `/api/video/:id/like` | Like or unlike a reel |
| `GET` `POST` `DELETE` | `/api/video/:id/comments` | List, add or delete your comments |
| `POST` | `/api/video/:id/share` | Record a share |
| `GET` `PATCH` | `/api/profile` | Read or edit your profile (username, photo, banner) |
| `GET` | `/api/users/:username/videos` | A user's reels, plus stats |
| `POST` | `/api/users/:username/follow` | Follow or unfollow |
| `GET` | `/api/users/search` | Search users |
| `GET` `POST` | `/api/conversations` | Inbox and starting a chat |
| `GET` `POST` | `/api/conversations/:id/messages` | Chat history and sending |
| `POST` | `/api/conversations/:id/read` | Mark a chat as read |
| `GET` | `/api/health` | Liveness check (`?deep=1` also pings MongoDB) |

---

## ☁️ Deployment

Every push to `main` triggers the [deploy workflow](.github/workflows/deploy.yml):

1. ✅ **Check:** `tsc --noEmit` and ESLint
2. 🐳 **Build:** a multi-stage **linux/arm64** Docker image, pushed to **Amazon ECR**
3. 🚚 **Ship:** finds the running EC2 instance and runs `deploy.sh` through **SSM Run Command**
4. 🩺 **Verify:** waits for the container's health check (with rollback if it fails), then checks `https://popreels.<domain>/api/health?deep=1`

For the one-time AWS, Cloudflare and Nginx setup, see **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

---

## 🗺 Roadmap

- [x] **Phase 1, Foundations:** likes collection, stored counters, cursor pagination, indexes, zod validation and a service layer
- [x] Follows and the Following feed · upload limits checked on the server · compression in the browser
- [ ] Notifications · deleting and editing videos · deleting messages
- [ ] Adaptive HLS streaming · ImageKit processing webhooks
- [ ] Hashtags, search and a ranked **For You** feed
- [ ] Trust and safety: blocking, reporting, moderation, email verification, OAuth
- [ ] Tests (Vitest and Playwright), Sentry and a staging environment

The full plan, including how each layer scales, is in **[docs/ROADMAP.md](docs/ROADMAP.md)**.

---

## 📄 License

Released under the **[MIT License](LICENSE)**. You're free to use, modify and distribute this project, with attribution.

---

<div align="center">

Built with 🍿 by [**Kaustubh Karnik**](https://github.com/kaustubh-karnik)

If you like this project, give it a ⭐!

<img src="https://capsule-render.vercel.app/api?type=waving&color=FFDC58&height=110&section=footer" width="100%" alt="" />

</div>
