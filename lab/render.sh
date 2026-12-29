#!/bin/bash
# Render del piloto: usa el renderer determinista de mg-styles-15 tal como viene.
set -e
cd "$(dirname "$0")/../refs/Vincentwei1021_mg-styles-15" || exit 1
MG_CHROME=/usr/bin/google-chrome VERBOSE=1 node harness/render.mjs labroot/lab/pilot \
  --w 1080 --h 1920 --fps 30 --duration 6 --mb 3 --shutter 0.5 --workers 2 \
  --out "$(dirname "$0")/../lab/pilot/out/paesx-arcade-piloto.mp4"
