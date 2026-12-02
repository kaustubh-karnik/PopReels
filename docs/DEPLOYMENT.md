# Deploying PopReels on AWS

PopReels runs on one shared EC2 machine together with your other projects. Cloudflare sits in front, and the portfolio stays on Vercel. The machine is stopped from **1:00 to 8:00 AM IST**; during that time a Cloudflare Worker shows the portfolio's "offline" page.

```
yourdomain.com ──────────► Vercel (portfolio, and its /offline page)
popreels.yourdomain.com ─► Cloudflare ─► Worker "offline-gate" ─► EC2 :443 ─► nginx ─► popreels:3000
                                             │ 1–8 AM IST, or origin down
                                             └► portfolio /offline page (503)
Managed: MongoDB Atlas · Pusher · ImageKit       AWS: ECR · SSM Parameter Store · CloudWatch · EventBridge Scheduler
```

| What | Where |
|---|---|
| App image | `Dockerfile` (Next.js standalone, non-root, healthcheck on `/api/health`) |
| App on the machine | `deploy/compose.yml` + `deploy/deploy.sh` → `/srv/apps/popreels/` |
| Shared nginx | `deploy/edge/` → `/srv/edge/` |
| Offline page Worker | `deploy/cloudflare/` |
| CI/CD | `.github/workflows/deploy.yml` |

Throughout, replace `yourdomain.com`, `REGION` (e.g. `ap-south-1`), `ACCOUNT` (12-digit AWS account id), `INSTANCE_ID` and `OWNER/REPO`.

---

## One-time setup

Do these in order. Steps 1 to 7 can happen while Vercel keeps serving; step 9 is the switch-over.

### 1. Region and account
- Compare `t4g.small` on-demand prices for **us-east-1** and **ap-south-1** in the [AWS Pricing Calculator](https://calculator.aws/). Pick the cheaper one, or Mumbai if the difference is under about $2/month (much lower latency for users in India).
- Turn on MFA for the root user, create an IAM Identity Center (SSO) user for yourself, and set an **AWS Budgets** alert at $25/month.

### 2. MongoDB Atlas
- If the cluster isn't in the chosen region, create a new M0 cluster there and move the data (`mongodump` / `mongorestore`).
- **Backups:** M0 has no automatic backups. Run `mongodump` yourself now and then until you move to a paid tier.
- Network Access: add the machine's Elastic IP once you have it (step 4). Remove `0.0.0.0/0` after the switch-over.

### 3. ECR and secrets
```bash
aws ecr create-repository --repository-name popreels --region REGION
aws ecr put-lifecycle-policy --repository-name popreels --region REGION --lifecycle-policy-text \
  '{"rules":[{"rulePriority":1,"description":"keep last 10","selection":{"tagStatus":"any","countType":"imageCountMoreThan","countNumber":10},"action":{"type":"expire"}}]}'
```
Secrets go in **SSM Parameter Store** under `/popreels/`. The parameter name becomes the variable name. Use `SecureString` for secrets.
```bash
p() { aws ssm put-parameter --region REGION --overwrite --name "/popreels/$1" --type "$2" --value "$3"; }
p MONGODB_URI                      SecureString 'mongodb+srv://…/popreels?retryWrites=true'
p NEXTAUTH_SECRET                  SecureString "$(openssl rand -base64 32)"
p NEXTAUTH_URL                     String       'https://popreels.yourdomain.com'
p IMAGEKIT_PRIVATE_KEY             SecureString '…'
p NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY  String       '…'
p NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT String      'https://ik.imagekit.io/…'
p PUSHER_APP_ID                    String       '…'
p PUSHER_SECRET                    SecureString '…'
p NEXT_PUBLIC_PUSHER_KEY           String       '…'
p NEXT_PUBLIC_PUSHER_CLUSTER       String       '…'
p MONGODB_MAX_POOL_SIZE            String       '20'
```
Keep the same `NEXTAUTH_SECRET` as on Vercel if you want existing logins to survive the switch. Values must not contain a single quote (`'`); `deploy.sh` refuses them. No Upstash values: without them the chat rate limit is off (an accepted trade-off for now).

### 4. The EC2 machine
1. **Instance role** `apps-server-role` (trusted entity: EC2) with the managed policies `AmazonSSMManagedInstanceCore` and `AmazonEC2ContainerRegistryReadOnly`, plus this inline policy:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       { "Effect": "Allow", "Action": ["ssm:GetParametersByPath", "ssm:GetParameters"],
         "Resource": ["arn:aws:ssm:REGION:ACCOUNT:parameter/popreels", "arn:aws:ssm:REGION:ACCOUNT:parameter/popreels/*"] },
       { "Effect": "Allow", "Action": "kms:Decrypt", "Resource": "*",
         "Condition": { "StringEquals": { "kms:ViaService": "ssm.REGION.amazonaws.com" } } },
       { "Effect": "Allow", "Action": ["logs:CreateLogGroup", "logs:CreateLogStream", "logs:PutLogEvents", "logs:DescribeLogStreams"],
         "Resource": "arn:aws:logs:REGION:ACCOUNT:log-group:/apps/*" }
     ]
   }
   ```
2. **Security group** `apps-server-sg`: inbound TCP 443 and 80 **only from [Cloudflare's IP ranges](https://www.cloudflare.com/ips/)** (IPv4 and IPv6), no SSH rule. Outbound: all.
3. **Launch** `t4g.small` with Ubuntu Server 24.04 LTS (**arm64**), a 30 GB gp3 disk, the role and security group above, and the tag `Name=apps-server`. Don't add a key pair.
4. **Elastic IP:** allocate one and associate it with the instance. Add it to the Atlas allowlist.
5. **Connect** with Session Manager (EC2 console → Connect → Session Manager), then:
   ```bash
   sudo -i
   fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
   echo '/swapfile none swap sw 0 0' >> /etc/fstab
   timedatectl set-timezone Asia/Kolkata
   curl -fsSL https://get.docker.com | sh       # Docker + compose plugin
   systemctl enable --now docker
   snap install aws-cli --classic
   docker network create edge
   mkdir -p /srv/edge/certs /srv/apps/popreels
   ```
6. **Recovery:** t4g instances recover automatically from host failures by default. Optionally add a CloudWatch alarm on `StatusCheckFailed_System` with the "Recover this instance" action.

### 5. Cloudflare
1. Add the domain to Cloudflare (free plan) and change the nameservers at your registrar to the two Cloudflare gives you.
2. DNS:
   - `@` and `www`: the records Vercel shows for the portfolio, **DNS only (grey cloud)**.
   - `popreels`: `A` record → Elastic IP, **Proxied (orange cloud)**.
3. SSL/TLS → Overview: **Full (strict)**. Edge Certificates: **Always Use HTTPS** on.
4. SSL/TLS → Origin Server → **Create Certificate** for `*.yourdomain.com, yourdomain.com` (15 years). On the machine, save the certificate as `/srv/edge/certs/origin.pem` and the private key as `/srv/edge/certs/origin.key` (`chmod 600` the key).

### 6. Shared nginx
Copy `deploy/edge/` from this repo to `/srv/edge/` on the machine. For example, in the Session Manager shell with a read-only GitHub token:
```bash
git clone --depth 1 https://<token>@github.com/OWNER/REPO.git /tmp/src && cp -r /tmp/src/deploy/edge/. /srv/edge/ && rm -rf /tmp/src
cd /srv/edge
echo 'DOMAIN=yourdomain.com' > .env
chmod +x update-cloudflare-ips.sh && ./update-cloudflare-ips.sh
docker compose up -d
docker exec edge-nginx nginx -t
(crontab -l 2>/dev/null; echo '0 9 1 * * /srv/edge/update-cloudflare-ips.sh') | crontab -
```
Until the app is deployed, `popreels.yourdomain.com` returns 502, which the Worker turns into the "updating" page.

### 7. GitHub Actions → AWS (OIDC, no keys)
1. IAM → Identity providers → add **OpenID Connect**: `https://token.actions.githubusercontent.com`, audience `sts.amazonaws.com`.
2. Role `github-deploy-popreels` with this trust policy:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [{
       "Effect": "Allow",
       "Principal": { "Federated": "arn:aws:iam::ACCOUNT:oidc-provider/token.actions.githubusercontent.com" },
       "Action": "sts:AssumeRoleWithWebIdentity",
       "Condition": {
         "StringEquals": { "token.actions.githubusercontent.com:aud": "sts.amazonaws.com" },
         "StringLike": { "token.actions.githubusercontent.com:sub": "repo:OWNER/REPO:ref:refs/heads/main" }
       }
     }]
   }
   ```
   And this permissions policy:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       { "Effect": "Allow", "Action": "ecr:GetAuthorizationToken", "Resource": "*" },
       { "Effect": "Allow", "Resource": "arn:aws:ecr:REGION:ACCOUNT:repository/popreels",
         "Action": ["ecr:BatchCheckLayerAvailability", "ecr:BatchGetImage", "ecr:CompleteLayerUpload", "ecr:GetDownloadUrlForLayer",
                    "ecr:InitiateLayerUpload", "ecr:PutImage", "ecr:UploadLayerPart"] },
       { "Effect": "Allow", "Action": ["ec2:DescribeInstances", "ssm:GetCommandInvocation"], "Resource": "*" },
       { "Effect": "Allow", "Action": "ssm:SendCommand",
         "Resource": ["arn:aws:ssm:REGION::document/AWS-RunShellScript", "arn:aws:ec2:REGION:ACCOUNT:instance/*"],
         "Condition": { "StringEqualsIfExists": { "ssm:resourceTag/Name": "apps-server" } } }
     ]
   }
   ```
3. Repo → Settings → Secrets and variables → Actions:
   - **Secret:** `AWS_DEPLOY_ROLE_ARN` = the role's ARN.
   - **Variables:** `AWS_REGION`, `EC2_INSTANCE_NAME=apps-server`, `DOMAIN=yourdomain.com`, and the four public `NEXT_PUBLIC_*` values (same as in SSM).

   The build and deploy jobs skip themselves until `AWS_REGION` is set, so pushes don't fail before this.

### 8. Nightly stop/start and the offline page
**Scheduler role** `apps-server-scheduler` (trusted service: `scheduler.amazonaws.com`) with:
```json
{ "Version": "2012-10-17", "Statement": [{ "Effect": "Allow", "Action": ["ec2:StartInstances", "ec2:StopInstances"],
  "Resource": "arn:aws:ec2:REGION:ACCOUNT:instance/INSTANCE_ID" }] }
```
```bash
for action in stop start; do
  [ $action = stop ] && cron='cron(0 1 * * ? *)' api=stopInstances || { cron='cron(0 8 * * ? *)'; api=startInstances; }
  aws scheduler create-schedule --region REGION --name "apps-server-$action" \
    --schedule-expression "$cron" --schedule-expression-timezone Asia/Kolkata \
    --flexible-time-window Mode=OFF \
    --target "{\"Arn\":\"arn:aws:scheduler:::aws-sdk:ec2:$api\",\"RoleArn\":\"arn:aws:iam::ACCOUNT:role/apps-server-scheduler\",\"Input\":\"{\\\"InstanceIds\\\":[\\\"INSTANCE_ID\\\"]}\"}"
done
```
Containers have `restart: unless-stopped` and Docker starts at boot, so every app comes back by itself a minute or two after 8:00.

**Worker:** edit `deploy/cloudflare/wrangler.toml` (domain, portfolio URL), then from that folder run `npx wrangler login && npx wrangler deploy`.

**Portfolio `/offline` page** (in the portfolio's Vercel repo, Next.js App Router), for example `app/offline/page.tsx`:
```tsx
export const metadata = { robots: { index: false } };

export default async function Offline({ searchParams }: { searchParams: Promise<{ app?: string; reason?: string }> }) {
  const { app = "This project", reason } = await searchParams;
  const night = reason !== "unavailable";
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", textAlign: "center", padding: 24 }}>
      {!night && <meta httpEquiv="refresh" content="15" />}
      <div>
        <h1>{night ? `${app} is sleeping 😴` : `${app} is updating`}</h1>
        <p>{night ? "Back at 8:00 AM IST." : "Refresh in a few seconds."}</p>
        <a href="https://yourdomain.com">← Back to the portfolio</a>
      </div>
    </main>
  );
}
```

### 9. Switch-over from Vercel
1. Push to `main` (or run the **Deploy** workflow by hand). To test first, add a proxied `popreels-aws` A record, copy the nginx site with that hostname, temporarily set `NEXTAUTH_URL` to it, and add a Worker route for it.
2. Fill the stored profile totals once, from your own computer with `.env` pointing at the production database: `node --env-file=.env scripts/backfill-profile-totals.mjs`. (Your IP must be on the Atlas allowlist while you run it.) Until then, existing profiles show 0 reels, likes and comments.
3. Point `popreels.yourdomain.com` at the Elastic IP (step 5). Set the final `NEXTAUTH_URL` in SSM and run the **Deploy** workflow again.
4. Pusher dashboard → Webhooks: `https://popreels.yourdomain.com/api/webhooks/pusher`.
5. Atlas: remove `0.0.0.0/0`.
6. Keep the Vercel project for a week as a fallback, then delete it and the Vercel Upstash integration.

---

## Day to day

| Task | How |
|---|---|
| Deploy | Push to `main`. During 1–8 AM the deploy step is skipped with a warning; re-run the workflow after 8. |
| Roll back | Session Manager → `sudo /srv/apps/popreels/deploy.sh "$(cat /srv/apps/popreels/.previous-tag)"`, or re-run an older workflow run. A deploy that doesn't become healthy in 90 s rolls back by itself. |
| Change a secret | `aws ssm put-parameter --overwrite …`, then re-run the Deploy workflow (it rewrites `.env`). |
| Logs | CloudWatch Logs → `/apps/popreels`, or `docker logs -f popreels` / `docker logs -f edge-nginx` on the machine. |
| Status | `docker ps` should show `popreels` as `healthy`. Database check: `docker exec popreels wget -qO- "localhost:3000/api/health?deep=1"`. |
| Bigger machine | Stop → Actions → Instance settings → Change instance type (`t4g.medium`) → Start. Fits in the nightly window. |

### Adding another project to the machine
1. Give it a Dockerfile and its own `compose.yml` on the `edge` network with `container_name: <project>` (copy `deploy/compose.yml`).
2. Add `/srv/edge/sites/<project>.conf.template` (copy `popreels.conf.template`, change the subdomain and container) and run `docker compose -f /srv/edge/compose.yml restart nginx`.
3. Cloudflare: a proxied `A` record for the subdomain, and a Worker route (or a copy of the Worker with its own `APP_NAME`).
4. Its own SSM path (`/<project>/`), ECR repository and workflow. Add the SSM path to the instance role.
5. When the second project arrives, move `deploy/edge/` into its own small repo.

## Upload pipeline (for reference)
1. The browser compresses big videos (`lib/compress-video.ts`, Mediabunny) to 1080p H.264 at 2.5 Mbps, about 19 MB per minute. Files that are already small are uploaded unchanged.
2. It gets a short-lived token from `/api/auth/imagekit-auth` (login required) and uploads straight to ImageKit.
3. `POST /api/video` checks the file against ImageKit's own record of it (`lib/services/media.ts`): at most 100 MB and 3 minutes, a real video, in `/videos/`. If any check fails, the file is deleted. Limits live in `lib/media.ts`.
