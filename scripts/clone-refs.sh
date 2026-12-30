#!/usr/bin/env bash
# Clona los diez repos externos en refs/, cada uno en su commit fijado (no se versionan acá).
# Se usa en CI: `npm run refs`. Si cambia un pin, cambia acá y en el bundle.
set -uo pipefail
cd "$(dirname "$0")/.."
mkdir -p refs
clone() { # dir url sha
  local dir="refs/$1" url="$2" sha="$3"
  if [ -d "$dir/.git" ] && [ "$(git -C "$dir" rev-parse --short HEAD 2>/dev/null)" = "${sha:0:7}" ]; then
    echo "SKIP $1 @ $sha"; return 0
  fi
  rm -rf "$dir"
  if GIT_TERMINAL_PROMPT=0 git clone --quiet --filter=blob:none --no-checkout "$url" "$dir" 2>/dev/null \
     && git -C "$dir" checkout --quiet "$sha" 2>/dev/null; then
    echo "OK $1 @ $(git -C "$dir" rev-parse --short HEAD)"
  else
    echo "FAIL $1 @ $sha"; return 1
  fi
}
fail=0
clone pbakaus_impeccable            https://github.com/pbakaus/impeccable.git                98b3a9d || fail=1
clone emilkowalski_skills           https://github.com/emilkowalski/skills.git               3ee2f06 || fail=1
clone Leonxlnx_taste-skill          https://github.com/Leonxlnx/taste-skill.git              033b4aa || fail=1
clone lemomo-ai_lemo-opuscar        https://github.com/lemomo-ai/lemo-opuscar.git            439b98a || fail=1
clone Vincentwei1021_mg-styles-15   https://github.com/Vincentwei1021/mg-styles-15.git       e57d80a || fail=1
clone feitangyuan_onetake           https://github.com/feitangyuan/onetake.git               10ca725 || fail=1
clone Leonxlnx_earshot              https://github.com/Leonxlnx/earshot.git                 613c867 || fail=1
clone patch-gg_pixelfx              https://github.com/patch-gg/pixelfx.git                 5294518 || fail=1
clone GovinduSasanka_opus-motion-library https://github.com/GovinduSasanka/opus-motion-library.git 7bde15a || fail=1
clone Vincentwei1021_video-shotcraft https://github.com/Vincentwei1021/video-shotcraft.git   7c8f06b || fail=1
clone latent-spaces_brag           https://github.com/latent-spaces/brag.git               51a7c5a || fail=1
ln -sfn "$(pwd)" refs/Vincentwei1021_mg-styles-15/labroot
# el harness del mg-styles necesita sus propias dependencias (three + puppeteer-core)
(cd refs/Vincentwei1021_mg-styles-15 && npm install --no-audit --no-fund --silent) || fail=1
echo "REFS $( [ $fail -eq 0 ] && echo OK || echo FAIL )"
exit $fail
