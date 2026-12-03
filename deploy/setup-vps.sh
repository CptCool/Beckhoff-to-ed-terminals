#!/bin/sh
# One-time setup on the VPS (run as root). Same layout as the other apps behind Traefik:
#   /docker/beckhoff-ed/repo       clone of this public repo (no deploy key needed)
#   /docker/beckhoff-ed/update.sh  git pull --ff-only && docker compose up -d --build
set -eu
DIR=/docker/beckhoff-ed
mkdir -p "$DIR"
if [ ! -d "$DIR/repo/.git" ]; then
  git clone https://github.com/CptCool/Beckhoff-to-ed-terminals.git "$DIR/repo"
fi
cp "$DIR/repo/deploy/update.sh" "$DIR/update.sh"
chmod +x "$DIR/update.sh"
"$DIR/update.sh"
echo "Fertig. DNS: A-Record beckhoff-ed.drei-e.tech -> IP dieses Servers (bei Cloudflare: nur DNS, graue Wolke)."
