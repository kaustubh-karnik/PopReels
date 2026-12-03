
---

# 1. The 30-second pitch

> "PopReels is a short-video app (Next.js, MongoDB, ImageKit for video, Pusher for realtime chat). I moved it off Vercel onto my own AWS setup: **one EC2 machine running Docker, with Nginx in front**, and **Cloudflare** in front of that for DNS, HTTPS and DDoS protection. Deploys are **fully automated with GitHub Actions**, using **OIDC instead of stored AWS keys**. Secrets live in **SSM Parameter Store**. To save money and energy, the server **shuts down every night from 1 to 8 AM** on an EventBridge schedule, and a **Cloudflare Worker** shows a friendly 'sleeping' page from my portfolio meanwhile. The app is stateless, so scaling out later means adding a load balancer and more machines, with no app rewrite."

---

# 2. The big picture

```
 Visitor's browser
       │  https://popreels.kaustubhkarnik.dev
       ▼
 ┌──────────────── Cloudflare ────────────────┐
 │ DNS: "popreels" → the server's IP (hidden)  │
 │ HTTPS for the visitor, DDoS protection, CDN │
 │ Worker "offline-gate": 1–8 AM or server     │
 │   down → show the portfolio's /offline page │
 └───────────────┬─────────────────────────────┘
                 │ HTTPS (Cloudflare Origin Certificate)
                 ▼
 ┌──── AWS EC2 (Sydney) t4g.small, Ubuntu, Docker ────┐
 │  Firewall: only Cloudflare's IPs on ports 80/443   │
 │  ┌──────────── edge-nginx container ───────────┐   │
 │  │ reads the Host header: popreels.… → popreels │   │
 │  └──────────────────────┬──────────────────────┘   │
 │  ┌──────────── popreels container ─────────────┐   │
 │  │ Next.js (pages + API), port 3000            │   │
 │  └──────────────────────┬──────────────────────┘   │
 └─────────────────────────┼──────────────────────────┘
                           ▼
   Managed services: MongoDB Atlas (data) · ImageKit (videos + CDN) · Pusher (realtime)

 Around it: GitHub Actions → ECR (images) → SSM (run the deploy on the server)
            SSM Parameter Store (secrets) · EventBridge Scheduler (stop 1 AM / start 8 AM)
            kaustubhkarnik.dev (the root domain) stays on Vercel (portfolio + /offline page)
```

**The key idea:** each layer does one job.
- **Cloudflare** is the front door: DNS, HTTPS, security, and the offline page.
- **Nginx** is the receptionist: it sends each request to the right app on the machine.
- **Docker** packages each app so it runs the same everywhere.
- **AWS** provides the machine, the secrets, the image storage, the schedule and the permissions.
- **Managed services** hold the state: data, videos and realtime. The server itself stores nothing important, which is what makes it safe to switch off every night.

---

# 3. Why move off Vercel at all?

| Reason | Explanation |
|---|---|
| **One machine, many projects** | You plan to put all your projects on subdomains. Vercel's serverless model prices per project and per use; one EC2 machine hosts them all for a fixed, small cost. |
| **Control and learning** | You decide the runtime, the networking, the security rules and the deploy process. It's also real DevOps experience to talk about. |
| **Long-running server** | Serverless functions start and stop constantly (cold starts) and can't keep database connections warm. A container stays up, so connection pooling works properly. |
| **Cost predictability** | Roughly $13–17 a month, fixed. Nightly shutdown cuts compute hours by about 30%. |

**The honest trade-off** (interviewers like hearing this): you gave up Vercel's automatic scaling and zero-ops convenience. You now own patching, monitoring and uptime. There's one machine, so no high availability, and that's acceptable for a portfolio project.

---

# 4. Every piece: what, why, and how

## 4.1 Domain and DNS → Cloudflare

**What you did:** you changed the domain's **nameservers** at Name.com from `ns1–4.name.com` to Cloudflare's two (`kenneth` and `michelle.ns.cloudflare.com`).

**Why:** nameservers decide *who answers* "where is kaustubhkarnik.dev?". Moving them to Cloudflare lets Cloudflare manage DNS **and** sit in front of the traffic.

**Grey cloud vs orange cloud:** this is the most important DNS concept here.
- **Grey (DNS only):** Cloudflare just tells browsers the IP, and traffic goes straight there. Used for `kaustubhkarnik.dev` and `www`, because **Vercel** serves those with its own HTTPS and CDN. Proxying them would double up and cause certificate problems.
- **Orange (proxied):** browsers connect to **Cloudflare**, which forwards to your server. Used for `popreels`. That hides your server's real IP, gives you DDoS protection and caching, and lets the Worker run.

**Interview line:** *"The apex domain stays DNS-only to Vercel, while project subdomains are proxied through Cloudflare to the EC2 origin, so the origin's IP is never exposed."*

## 4.2 HTTPS: two separate encrypted legs

```
Browser ──HTTPS (Cloudflare's public certificate)──► Cloudflare ──HTTPS (Origin Certificate)──► Nginx
```
- **Leg 1:** Cloudflare automatically shows browsers a trusted certificate.
- **Leg 2:** you created a **Cloudflare Origin Certificate** (valid 15 years) and put it on the server (`/srv/edge/certs/origin.pem` and `origin.key`). Nginx uses it.
- **SSL mode "Full (strict)"** means Cloudflare encrypts leg 2 *and* checks that certificate. "Flexible" would leave leg 2 unencrypted, a classic mistake.
- **Why not Let's Encrypt?** Its certificates last 90 days and need renewal automation. The origin certificate lasts 15 years and only Cloudflare needs to trust it, which is fine because only Cloudflare talks to the server.
- `.dev` domains are **HTTPS-only** in every browser (HSTS preload), so this had to be right.

## 4.3 AWS account, region and permissions (IAM)

- **Region Sydney (`ap-southeast-2`).** Everything lives there: the machine, the image registry, the secrets and the schedules. AWS regions are separate worlds, which is why things made in one region are invisible from another.
- **Free plan.** That's why some console features were hidden. We worked within it.
- **IAM: least privilege.** Every actor gets exactly the permissions it needs, and nothing more.

| Identity | Who uses it | Can do |
|---|---|---|
| `AccountFullAccessRole` | You, in the console and CloudShell | Everything (admin) |
| `apps-server-role` | The EC2 machine itself | Pull images from ECR, read `/popreels/*` secrets, write logs, be reached through Session Manager. **Cannot** create users or roles, as you saw when you accidentally ran IAM commands on the server and got `AccessDenied`. |
| `github-deploy-popreels` | GitHub Actions, only for `kaustubh-karnik/PopReels` on `main` | Push images to the `popreels` repository, find the machine, send it the deploy command. Nothing else. |
| `apps-server-scheduler` | EventBridge Scheduler | Start and stop **only this one instance**. |

**Roles vs access keys:** a role gives **temporary credentials** that expire automatically. Access keys are permanent passwords that can leak, for example in a public repo. We created **zero access keys**.

## 4.4 The EC2 machine

**What each setup choice did:**

| Choice | Why |
|---|---|
| **`t4g.small`** (ARM Graviton, 2 vCPU, 2 GB) | ARM is about 20% cheaper than equivalent Intel. 2 GB is enough for Nginx plus a Next.js app. |
| **Ubuntu 24.04 LTS** | Long-term-support Linux with a 5-year security-update window. |
| **30 GB gp3 disk** | Room for Docker images. gp3 is the cheaper, newer SSD type. |
| **2 GB swap file** | Emergency memory on disk, so a memory spike slows things down instead of crashing them. |
| **Elastic IP `52.62.175.153`** | A fixed public IP. Without it, the IP **changes every time the machine stops and starts**, which happens nightly. Cloudflare's DNS points at this fixed IP. |
| **IMDSv2 required** (`HttpTokens=required`) | Instance metadata (where the machine gets its temporary credentials) requires a session token, which blocks a well-known class of attacks (SSRF credential theft). |

**Security group (the firewall):** ports **80/443 open only to Cloudflare's IP ranges**, and **no port 22 (SSH)**.
- Nobody on the internet can reach the server directly, not even by guessing its IP. Traffic **must** come through Cloudflare.
- **No SSH:** you get a shell through **AWS Systems Manager (SSM) Session Manager**. An agent on the machine opens an **outbound** connection to AWS, and your terminal travels through it. There's no open port, no SSH keys to lose, and access is controlled by your AWS login. That's also why "EC2 Instance Connect" failed: it uses SSH, which we deliberately closed.

**Bootstrap commands you ran on the server:**
```bash
fallocate -l 2G /swapfile && mkswap … && swapon …   # create and enable 2 GB swap
echo '/swapfile none swap sw 0 0' >> /etc/fstab     # keep swap after reboots
timedatectl set-timezone Asia/Kolkata               # logs and cron in IST
curl -fsSL https://get.docker.com | sh              # install Docker + the compose plugin
systemctl enable --now docker                       # start Docker now and at every boot (key for nightly restarts)
snap install aws-cli --classic                      # AWS CLI, used by deploy.sh
docker network create edge                          # private network shared by nginx and the apps
mkdir -p /srv/edge/certs /srv/apps/popreels         # folder layout: shared edge + one folder per app
```

## 4.5 Docker: packaging the app

**Why containers:** the image contains the exact Node version, dependencies and built app. "Works on my machine" becomes "works everywhere", and every project on the box is isolated from the others.

**The Dockerfile is a multi-stage build:**
1. **`deps`** installs `node_modules` (`npm ci`, exact versions from the lockfile).
2. **`build`** runs `next build`. The **`NEXT_PUBLIC_*`** values are passed in as **build arguments**, because Next.js bakes them into the browser JavaScript at build time.
3. **`runner`** contains only Next's **standalone** output (`output: "standalone"` in `next.config.ts`): a minimal server with just the files it needs. It runs as a **non-root user** (`nextjs`) and has a **HEALTHCHECK** that calls `/api/health` every 15 seconds.

**Secrets are never inside the image.** They're injected at runtime from `.env`. The image is safe to store and share.

**A real bug we fixed:** `lib/db.ts` crashed **at import time** when `MONGODB_URI` was missing. Docker builds have no secrets, so the build would have failed. We moved the check into `connectToDatabase()`, so the module only fails when it actually connects.

**Why build in CI, not on the server:** `next build` can need more than 2 GB of memory and would compete with the live app. GitHub's **ARM runner** builds a native `linux/arm64` image instead.

## 4.6 Nginx: the reverse proxy

**What it does:** one Nginx container (`edge-nginx`) receives every request on ports 80/443 and routes it by **hostname**:
```
popreels.kaustubhkarnik.dev  → http://popreels:3000
nextproject.kaustubhkarnik.dev → http://nextproject:3000   (later)
```
That's **virtual hosting** (name-based routing), which is how one machine serves many sites.

**Features in our config, and why each matters:**

| Setting | Why |
|---|---|
| TLS with the origin certificate | Ends the encrypted connection from Cloudflare. |
| `real_ip_header CF-Connecting-IP` plus `set_real_ip_from <Cloudflare IPs>` | Without it, every visitor's IP looks like Cloudflare's. This restores the real visitor IP for logs and future rate limits, but only trusts the header when it comes from Cloudflare, so it can't be spoofed. |
| `resolver 127.0.0.11` plus the upstream in a variable | Looks up the app container's IP **per request** through Docker's DNS. When a deploy recreates the container with a new IP, Nginx keeps working, and it doesn't crash at startup if the app is down. We tested this: 502 while the app was stopped, back in 2 seconds after it was recreated. |
| `/_next/static/` → `Cache-Control: immutable, 1 year` | Those files have content hashes in their names, so they never change. Cloudflare and browsers cache them forever. |
| Default server with `ssl_reject_handshake` | Requests for unknown hostnames are refused instead of being served some random project. |
| Port 80 → 301 redirect to HTTPS | Plain HTTP is never served. |
| `templates/*.conf.template` with `${DOMAIN}` | The official Nginx image fills in the domain at startup, so the config isn't hard-coded. |

**Load balancer question.** Nginx *can* load-balance across several copies of an app. An AWS ALB only makes sense with **multiple machines**, costs about $16+ a month, and adds nothing with one machine that sleeps nightly. **Interview line:** *"Nginx handles L7 routing on the single node; an ALB with an Auto Scaling group is the next step when I need horizontal scaling."*

## 4.7 Secrets: SSM Parameter Store

**What:** all 11 secrets (database URL, auth secret, ImageKit and Pusher keys, and so on) are stored in AWS under `/popreels/…`. The sensitive ones are **SecureString** (encrypted with KMS).

**How they reach the app:** `deploy.sh` runs on the server, reads every `/popreels/*` parameter using the machine's role, and writes them to `/srv/apps/popreels/.env` with **permissions 600** (only root can read it). Docker passes that file to the container.

**Why it's better than a `.env` in the repo:** secrets are encrypted, access is controlled per role, they're never in Git, and rotating one is just "update the parameter, redeploy".

**The `put` helper you used:**
```bash
put() { read -rsp "$1: " v; …put-parameter… --value "$v"; unset v; }
```
`read -s` hides what you type, so the secret isn't shown on screen or saved in shell history.

**A lesson you lived through:** pasting real secrets anywhere (like a chat) means **rotating** them. That's why we generated a fresh `NEXTAUTH_SECRET` with `openssl rand -base64 32` instead of keeping "somesecretkey".

## 4.8 CI/CD: GitHub Actions with OIDC

**OIDC (the "no keys" trick):**
1. GitHub issues a short-lived signed token saying, in effect, "this job is running for repo `kaustubh-karnik/PopReels` on branch `main`".
2. AWS trusts GitHub's token issuer (that's the **OIDC provider** you created) and checks the token's claims against the role's **trust policy**.
3. AWS returns **temporary credentials** for about an hour.

The result: **no AWS secret is stored in GitHub at all.** A fork, or another branch, can't use the role.

**The pipeline (`.github/workflows/deploy.yml`), on every push to `main`:**
```
check   →  npm ci, tsc --noEmit (types), eslint (lint)        – fail fast, nothing deployed
build   →  docker build for linux/arm64 on a native ARM runner
           with NEXT_PUBLIC_* build args (from GitHub Variables)
           push to ECR as popreels:<git commit SHA>
deploy  →  find the running instance by its Name tag
           ssm send-command: copy compose.yml + deploy.sh to the server, run deploy.sh <SHA>
           curl https://popreels…/api/health?deep=1 to confirm it's really live
```
- **Images are tagged with the commit SHA,** not `latest`, so you always know exactly which code is running, and rolling back means running an older SHA.
- **ECR** is AWS's private image registry. Its lifecycle policy keeps the last 10 images.
- **If the server is asleep (1–8 AM),** the deploy job skips with a warning instead of failing. The image is still built and waiting.
- **Your first run failed the final check** with `db: down`. That was the Atlas IP allowlist, a classic first-deploy issue. The health check caught it, which is exactly its purpose.

**`deploy.sh` (runs on the server):**
1. Gets the region from instance metadata, logs in to ECR, pulls the image **first** (so downtime is only the restart).
2. Writes `.env` from SSM.
3. Runs `docker compose up -d`, recreating the container with the new image.
4. **Waits for Docker's healthcheck** to report `healthy` (up to 90 seconds).
5. If it's healthy, records the tag in `.current-tag` and `.previous-tag`. If not, prints the logs and **automatically rolls back** to the previous tag.

**Downtime per deploy:** about 10–20 seconds (one container). During that gap, the Worker shows the "in the pits" page. You chose one container over two for simplicity and memory. Two containers with rolling restarts would give zero downtime, and that's the documented next step.

## 4.9 Nightly shutdown: EventBridge Scheduler + Docker restart policy

- Two schedules in time zone **Asia/Kolkata**: `cron(0 1 * * ? *)` calls `ec2:StopInstances`, and `cron(0 8 * * ? *)` calls `ec2:StartInstances`. They use AWS's built-in **universal targets**, so no Lambda function is needed.
- **Coming back by itself in the morning:**
  1. The machine boots, and Docker starts automatically (`systemctl enable docker`).
  2. Both containers have `restart: unless-stopped`, so Docker brings them back.
  3. Nginx resolves the app per request, so the order they start in doesn't matter.
- **What still costs money while it's stopped:** the disk (EBS) and the public IP. Compute is free while stopped.

## 4.10 The Cloudflare Worker and the offline page

**A Worker** is a small piece of JavaScript running on Cloudflare's network, **before** the request reaches your server. Ours (`offline-gate.js`) does this:
1. **Is it 1–8 AM IST?** If so, return the "asleep" page immediately, without even trying the server.
2. **Otherwise,** forward the request to the server with an 8-second timeout.
3. **If the server is unreachable,** or returns 502, 504 or 52x (Cloudflare's "origin is down" codes), return the "in the pits" page instead.

**How the page is served:**
- The Worker fetches `kaustubhkarnik.dev/offline` from **Vercel**, so the page still works when AWS is off.
- It returns it with status **503 plus a `Retry-After` header**. That's the correct HTTP way to say "temporarily unavailable", so Google doesn't index the offline page or drop your site.
- API calls (`/api/*`) get a JSON 503 instead of HTML.
- The page's own CSS and JS (`/assets/…`) are also proxied from the portfolio.

**The bug you found:** the page always showed "asleep". The page read `?reason=` from the **address bar**, but the address bar still showed `popreels.kaustubhkarnik.dev/`. The fix was Cloudflare's **HTMLRewriter**: the Worker stamps `data-offline-app` and `data-offline-reason` onto the `<html>` tag, and the page reads those. That's a nice interview story about how proxied pages behave differently.

**The portfolio page itself** is a second Vite entry point (`offline.html`), with a Vercel **rewrite** mapping `/offline` to `/offline.html`. It reuses your design system and shows a countdown, the server-rack drawing, and estimated energy, water and CO₂ savings with the assumptions shown.

---

# 5. App improvements made along the way

| Feature | How it works | Concept to mention |
|---|---|---|
| **Follows** | A `Follow` collection with a **unique index** on `(followerId, followingId)`. Creating a duplicate fails with error 11000, which we treat as "unfollow". Follower and following counts are **stored** on the user and updated with `$inc`. | **Idempotency** through unique indexes. **Denormalised counters**: reads are O(1) instead of counting every time. |
| **Following feed** | Look up whom you follow, then `videos where userId in [...]`, newest first, with **cursor pagination**. | **Fan-out on read.** Simple and fine at small scale. At large scale, switch to **fan-out on write** (precomputed feeds in Redis), with celebrities merged in at read time. |
| **Profile totals** | Video, like and comment totals are stored on the user (like followers) instead of recomputed on every profile visit. A one-time **backfill script** filled them for existing users. | Avoiding O(n) aggregations on hot paths; data migrations. |
| **Upload security hole** | `/api/auth/imagekit-auth` sat under a path the middleware treated as public, so **anyone could get upload tokens**. It now requires a login. | Auth gaps from path-based middleware rules. |
| **Upload limits on the server** | The browser uploads straight to ImageKit, so the server checks **ImageKit's own record** of the file (size, type, folder, duration) before saving. Anything that fails is deleted from ImageKit. | **Never trust the client.** Server-side validation against the source of truth. |
| **Compression in the browser** | Mediabunny with **WebCodecs** (hardware encoding) re-encodes to 1080p H.264 at 2.5 Mbps (about 19 MB a minute) before upload. Small files skip it. Browsers that can't encode fall back to uploading the original. | Moving work to the edge, to cut upload time, storage and server CPU. Progressive enhancement. |
| **Smaller thumbnails** | ImageKit transforms (`w-360` and so on) per display size. | Bandwidth optimisation through CDN image transforms. |
| **Health endpoint** | `/api/health` checks the process is up; `?deep=1` also pings MongoDB. | Liveness vs readiness checks. |
| **Live online status** | The Pusher **webhook** (channel occupied or vacated) updates the database, then **pushes a `user:presence` event** to everyone who shares a chat with that user. The inbox and chat update their state without reloading. | **Webhooks** with signature verification. Event-driven UI. Server push vs polling. |

---

# 6. Three stories to walk through in an interview

**A. The life of a request** (`https://popreels.kaustubhkarnik.dev/`)
1. The browser asks DNS, and Cloudflare answers with **Cloudflare's own IP**, not the server's.
2. The browser makes an HTTPS connection to Cloudflare.
3. The **Worker** runs: it's daytime, so it forwards the request to the origin.
4. Cloudflare connects to `52.62.175.153:443`. The security group allows it, because the request comes from a Cloudflare IP.
5. **Nginx** checks the certificate and reads `Host: popreels…`, then proxies to `popreels:3000` on the Docker network.
6. **Next.js** renders the page. API calls query **MongoDB Atlas**, and videos load straight from **ImageKit's CDN**, never through your server.
7. The response flows back. Static assets are cached at Cloudflare for next time.

**B. The life of a deploy**
1. `git push` to `main` starts GitHub Actions.
2. The check job passes; the build job gets temporary AWS credentials through **OIDC**, builds the ARM image, and pushes `popreels:<sha>` to ECR.
3. The deploy job calls **SSM send-command**, and `deploy.sh` runs on the server: pull the image, write `.env` from SSM, recreate the container, wait until it's healthy (or roll back).
4. For about 15 seconds the Worker shows "in the pits", then the new version is live and the workflow's health check passes.

**C. The life of a night**
1. **01:00** — the Worker starts serving the "asleep" page; EventBridge stops the instance.
2. **01:00–08:00** — every visitor gets the portfolio's offline page with a live countdown; AWS bills only for the disk and IP.
3. **08:00** — EventBridge starts the instance; Docker brings up Nginx and the app.
4. **About 08:02** — the site is back. The offline page reloads itself, and visitors land on PopReels.

---

# 7. What each tool and command did

| Command or tool | What it did |
|---|---|
| `nslookup -type=ns kaustubhkarnik.dev 1.1.1.1` | Asked a public DNS server which nameservers control the domain (to confirm the Cloudflare switch). |
| `aws sts get-caller-identity` | "Who am I right now?" It caught the moment you were on the server instead of CloudShell. |
| `aws ecr create-repository` / `put-lifecycle-policy` | Created the private image registry, and kept only the last 10 images. |
| `aws ssm put-parameter --type SecureString` | Stored an encrypted secret. |
| `aws ssm get-parameters-by-path` | Listed or read all of the app's secrets (names only, in your checks). |
| `aws iam create-role` / `put-role-policy` / `create-instance-profile` | Created an identity, said what it may do, and attached it to the EC2 machine. |
| `aws ec2 create-security-group` / `authorize-security-group-ingress` | Created the firewall and opened 80/443 to Cloudflare's ranges only. |
| `aws ssm get-parameter --name /aws/service/canonical/…` | Looked up the latest official Ubuntu ARM image ID, so it's never hard-coded. |
| `aws ec2 run-instances` | Launched the server with its size, disk, role, firewall, IMDSv2 and name tag. |
| `aws ec2 allocate-address` / `associate-address` | Reserved the fixed IP and attached it. |
| `aws ssm describe-instance-information` | Confirmed the machine's SSM agent was **Online** (reachable without SSH). |
| `aws ssm start-session` | Opened a shell on the server through SSM. |
| `docker compose up -d` | Started or updated the containers in the background, as described in `compose.yml`. |
| `docker exec edge-nginx nginx -t` | Validated the Nginx config inside the container. |
| `curl --resolve host:443:127.0.0.1` | Tested the site **on the server**, bypassing DNS: this proved Nginx worked before DNS existed. |
| `openssl x509 -noout -subject -enddate` | Inspected the certificate (who issued it, when it expires). |
| `aws iam create-open-id-connect-provider` | Told AWS to trust GitHub's identity tokens. |
| `aws scheduler create-schedule` | Created the 1 AM stop and 8 AM start, in IST. |
| `npx wrangler deploy` | Uploaded the Worker to Cloudflare and attached it to `popreels.kaustubhkarnik.dev/*`. |

---

# 8. Trade-offs, and what I'd do at scale

| Today | Weakness | Next step |
|---|---|---|
| 1 machine, 1 container | Deploy downtime of 10–20 s; no high availability | 2 containers with rolling restarts, then an **ALB + Auto Scaling group or ECS** using the same images. JWT sessions keep the app stateless, so nothing in the code changes. |
| Atlas free tier (M0), different region | No backups; added latency per query | Nightly `mongodump` to S3, then a paid tier in the same region with **read replicas**. |
| No Redis | No chat rate limit; feeds computed on every request | Redis for rate limits, cached feeds, counters and precomputed "For You" feeds. |
| Following feed built when you request it | Slow if someone follows thousands of accounts | Feeds built ahead of time, with celebrities merged in at read time (a hybrid). |
| ImageKit for video | Per-plan quotas | S3 + MediaConvert (HLS) + CloudFront behind a storage interface. |
| Logs only | No alerting | Sentry, CloudWatch alarms, uptime checks (muted 1–8 AM). |

---

# 9. Likely interview questions, with short answers

- **"Why Cloudflare in front of AWS?"** Free DDoS protection and CDN, the origin IP stays hidden, simple long-lived origin TLS, and Workers let me serve an offline page when the origin is down.
- **"How do you keep secrets safe?"** SSM Parameter Store, encrypted with KMS. Only the instance role can read the app's path, they're written to a root-only `.env` at deploy time, never in Git or in the image, and CI uses OIDC so no AWS keys exist at all.
- **"How do you deploy without SSH?"** GitHub Actions assumes a narrowly scoped role through OIDC, pushes the image to ECR, and runs the deploy script on the instance with SSM Run Command.
- **"What happens if a deploy is broken?"** The script waits for the container's healthcheck. If it isn't healthy in 90 seconds, it automatically starts the previous image tag and the workflow fails visibly.
- **"How would you scale this?"** The app is stateless (JWT sessions, data in Atlas, media in ImageKit, realtime in Pusher), so I'd put an ALB in front of an Auto Scaling group or ECS service running the same ECR images, then add Redis and read replicas as load grows.
- **"Why ARM?"** Graviton gives better price-performance. I build native arm64 images on GitHub's ARM runners to avoid slow emulation.
- **"How does the nightly shutdown not break anything?"** All state is in managed services, the IP is fixed with an Elastic IP, Docker restart policies bring the containers back on boot, and Cloudflare serves a 503 + Retry-After page in between.
- **"How does online status work?"** Each logged-in tab subscribes to a private Pusher channel. Pusher's occupied/vacated webhook (signature-verified) updates the database, and the server pushes a presence event to everyone who shares a chat with that user, so their UI updates live.

---

If you'd like, I can save this as a doc in the repo (for example `docs/ARCHITECTURE.md`) or make it a shareable page, so you have it ready to revise from before interviews.