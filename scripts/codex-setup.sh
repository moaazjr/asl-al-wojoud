#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

if command -v nvm >/dev/null 2>&1 || [ -s "$HOME/.nvm/nvm.sh" ]; then
  . "$HOME/.nvm/nvm.sh"
  nvm install "$(cat .nvmrc)"
  nvm use "$(cat .nvmrc)"
fi

node --version
npm --version

npm ci
npx prisma generate

git fetch --no-tags origin main || true

npm run content:validate -- --no-base
