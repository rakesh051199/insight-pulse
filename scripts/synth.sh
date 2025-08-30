# !/usr/bin/env bash
set -e # Fail fast
set -x # Echo commands as executed

corepack enable

npm rebuild
npm ci
npm run build
