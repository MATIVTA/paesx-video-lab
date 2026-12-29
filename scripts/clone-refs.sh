#!/usr/bin/env bash
# Clona los nueve repos en los commits fijados (no se versionan en este repo).
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p refs
clone() { # url dir sha
  local url="$1" dir="refs/$2" sha="$3"
  [ -d "$dir/.git" ] || git clone --quiet "$url" "$dir"
  git -C "$dir" fetch --quiet origin "$sha" || true
  git -C "$dir" checkout --quiet "$sha"
  echo "$2 @ $(git -C "$dir" rev-parse --short HEAD)"
}
clone https://github.com/pbakaus/impeccable.git        pbakaus_impeccable         98b3a9d
clone https://github.com/emilkowalski/skills.git       emilkowalski_skills        3ee2f06
clone https://github.com/Leonxlnx/taste-skill.git      Leonxlnx_taste-skill       033b4aa
clone https://github.com/lemomo-ai/lemo-opuscar.git    lemomo-ai_lemo-opuscar     439b98a
clone https://github.com/Vincentwei1021/mg-styles-15.git Vincentwei1021_mg-styles-15 e57d80a
clone https://github.com/feitangyuan/onetake.git       feitangyuan_onetake        10ca725
clone https://github.com/patch-gg/pixelfx.git              patch-gg_pixelfx           5294518
clone https://github.com/GovinduSasanka/opus-motion-library.git GovinduSasanka_opus-motion-library 7bde15a
clone https://github.com/Leonxlnx/earshot.git            Leonxlnx_earshot           613c867
clone https://github.com/Vincentwei1021/video-shotcraft.git Vincentwei1021_video-shotcraft 7c8f06b
ln -sfn "$(pwd)" refs/Vincentwei1021_mg-styles-15/labroot
(cd refs/Vincentwei1021_mg-styles-15 && npm install --no-audit --no-fund --silent)
