#!/bin/sh
# Deploys SemGen to Cloudflare Workers (docs/DECISIONS.md D24) from a clean copy of the last commit.
# Why a copy: OpenNext packs every .env* file it finds into the Worker, so building here would ship
# the DEV secrets of .env.local. Secrets live in Cloudflare (`wrangler secret put`), never in files.
# Usage: sh scripts/deploy-cloudflare.sh   (commit first: only committed code is deployed)
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${TMPDIR:-/tmp}/semgen-cf-deploy"
rm -rf "$WORK"
git -C "$ROOT" worktree prune
git -C "$ROOT" worktree add -f "$WORK" HEAD
cd "$WORK"
npm ci --legacy-peer-deps
# Windows only: Next's standalone output holds a symlink that Windows refuses without Developer Mode.
cp "$ROOT/node_modules/@opennextjs/aws/dist/build/copyTracedFiles.js" node_modules/@opennextjs/aws/dist/build/ 2>/dev/null || true
npm rebuild workerd
export SEMGEN_TARGET=cloudflare MSYS_NO_PATHCONV=1 MSYS2_ENV_CONV_EXCL='*'
export NEXT_PUBLIC_BASE_PATH=/semgen
# Public values only (shipped to every browser anyway)
export NEXT_PUBLIC_SUPABASE_URL=https://dxrsgnuyehewkooszonk.supabase.co
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_squ6OozVv9FjIyN5gKK8Yg_MVi3-ZwI
export NEXT_PUBLIC_TURNSTILE_SITE_KEY=0x4AAAAAAFZsMlKBK50seaqO
export NEXT_PUBLIC_SENTRY_DSN=https://7a2b4a441edbc45a45d913a4a0a460de@o4512273844404224.ingest.de.sentry.io/4512273870946384
export NEXT_PUBLIC_POSTHOG_KEY=phc_vPDUT8xdaGCobQDJPBUJj2333SsYUM2WxcN8mgoN7oe6
export NEXT_PUBLIC_POSTHOG_HOST=https://eu.i.posthog.com
npx opennextjs-cloudflare build
npx opennextjs-cloudflare deploy
cd "$ROOT" && git worktree remove --force "$WORK"
