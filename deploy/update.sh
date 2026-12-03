#!/bin/sh
# Redeploy: pull main and rebuild the container. Lives on the VPS as /docker/beckhoff-ed/update.sh.
set -eu
cd "$(dirname "$0")/repo"
git pull --ff-only
docker compose up -d --build
docker image prune -f >/dev/null 2>&1 || true
