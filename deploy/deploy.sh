#!/usr/bin/env bash
# Deploy one PopReels image to this machine, rolling back if it doesn't come up healthy.
#   Usage: /srv/apps/popreels/deploy.sh <image-tag>     (the GitHub workflow runs this via SSM)
#   Roll back by hand: /srv/apps/popreels/deploy.sh "$(cat /srv/apps/popreels/.previous-tag)"
# Needs: docker + compose plugin, AWS CLI v2, and the instance role described in docs/DEPLOYMENT.md.
set -euo pipefail

TAG="${1:?usage: deploy.sh <image-tag>}"
APP_DIR=/srv/apps/popreels
SSM_PATH=/popreels/
HEALTH_TIMEOUT=90 # seconds

cd "$APP_DIR"

# Region from instance metadata (IMDSv2)
IMDS_TOKEN=$(curl -sf -X PUT http://169.254.169.254/latest/api/token -H "X-aws-ec2-metadata-token-ttl-seconds: 60")
AWS_REGION=$(curl -sf -H "X-aws-ec2-metadata-token: $IMDS_TOKEN" http://169.254.169.254/latest/meta-data/placement/region)
export AWS_REGION
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
REGISTRY="$ACCOUNT.dkr.ecr.$AWS_REGION.amazonaws.com"
REPO="$REGISTRY/popreels"

echo "==> Pulling $REPO:$TAG"
aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "$REGISTRY" >/dev/null
docker pull --quiet "$REPO:$TAG"

echo "==> Writing .env from SSM $SSM_PATH"
# Single-quoted values so compose doesn't interpolate '$' inside secrets (e.g. passwords)
aws ssm get-parameters-by-path --path "$SSM_PATH" --with-decryption --region "$AWS_REGION" \
  --query 'Parameters[*].[Name,Value]' --output text |
  while IFS=$'\t' read -r name value; do
    case "$value" in *"'"*) echo "SSM value ${name} contains a single quote, which .env can't hold; change it" >&2; exit 1 ;; esac
    printf "%s='%s'\n" "${name##*/}" "$value"
  done >.env.new
[ -s .env.new ] || { echo "No parameters found under $SSM_PATH" >&2; rm -f .env.new; exit 1; }
chmod 600 .env.new && mv .env.new .env

PREVIOUS=$(cat .current-tag 2>/dev/null || true)

up() { POPREELS_IMAGE="$REPO:$1" docker compose -f compose.yml up -d --remove-orphans popreels; }

wait_healthy() {
  local waited=0 status
  while [ "$waited" -lt "$HEALTH_TIMEOUT" ]; do
    status=$(docker inspect -f '{{.State.Health.Status}}' popreels 2>/dev/null || echo missing)
    [ "$status" = healthy ] && return 0
    sleep 3
    waited=$((waited + 3))
  done
  return 1
}

echo "==> Starting $TAG (previous: ${PREVIOUS:-none})"
up "$TAG"

if wait_healthy; then
  echo "$TAG" >.current-tag
  if [ -n "$PREVIOUS" ] && [ "$PREVIOUS" != "$TAG" ]; then echo "$PREVIOUS" >.previous-tag; fi
  # Old images can always be pulled again from ECR
  docker image prune -af --filter "until=168h" >/dev/null || true
  echo "==> Deployed $TAG"
  exit 0
fi

echo "!! $TAG did not become healthy within ${HEALTH_TIMEOUT}s. Last logs:" >&2
docker logs --tail 50 popreels >&2 || true
if [ -n "$PREVIOUS" ]; then
  echo "==> Rolling back to $PREVIOUS" >&2
  up "$PREVIOUS"
  wait_healthy && echo "==> Rolled back to $PREVIOUS" >&2 || echo "!! Rollback is not healthy either" >&2
fi
exit 1
