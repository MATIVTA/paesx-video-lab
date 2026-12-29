#!/bin/bash
# Clone the six reference repos into refs/ (junto a este script)
cd "$(dirname "$0")/refs" || exit 1
clone() {
  r="$1"
  n=$(echo "$r" | tr '/' '_')
  echo "START $r $(date +%T)"
  rm -rf "$n"
  if GIT_TERMINAL_PROMPT=0 git clone --quiet --depth 1 --recurse-submodules --shallow-submodules "https://github.com/$r.git" "$n" 2>".err_$n"; then
    echo "OK $r $(du -sh "$n" | cut -f1) $(date +%T)"
  else
    echo "FAIL $r $(date +%T) $(tail -2 ".err_$n")"
  fi
}
export -f clone
printf '%s\n' pbakaus/impeccable emilkowalski/skills Leonxlnx/taste-skill lemomo-ai/lemo-opuscar Vincentwei1021/mg-styles-15 feitangyuan/onetake Leonxlnx/earshot Vincentwei1021/video-shotcraft GovinduSasanka/opus-motion-library patch-gg/pixelfx \
  | xargs -P 6 -I{} bash -c 'clone "$@"' _ {}
echo ALLDONE
