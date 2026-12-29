#!/bin/bash
# Render del piloto: usa el renderer determinista de mg-styles-15 tal como viene.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/refs/Vincentwei1021_mg-styles-15"
MG_CHROME="${MG_CHROME:-${CHROME_PATH:-/usr/bin/google-chrome}}" VERBOSE=1 node harness/render.mjs labroot/lab/pilot \
  --w 1080 --h 1920 --fps 30 --duration 6 --mb 3 --shutter 0.5 --workers 2 \
  --out "$ROOT/lab/pilot/out/paesx-arcade-piloto.mp4"
