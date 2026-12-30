#!/usr/bin/env bash
# Instala /brag (latent-spaces/brag, MIT) completo en este repo.
#
# Qué hace:
#   1. clona el repo entero en refs/latent-spaces_brag, en el commit fijado (refs/ no se versiona)
#   2. deja las skills brag y brag-slim descubribles en .agents/skills, .claude/skills y .opencode/skills
#   3. instala las skills de Hyperframes que /brag usa para componer y renderizar
#
# Requisitos: Node 22, FFmpeg en PATH y Chrome. Se comprueba con: npx hyperframes doctor
set -uo pipefail
cd "$(dirname "$0")/.."

SHA=51a7c5adb8d8dbd766882b12aa35dd167dfa358f
# Version de Hyperframes probada. Se puede pisar por entorno, pero nunca con "latest":
# una corrida tiene que poder repetirse con la misma version (ver docs/brag.md, seccion 1).
HYPERFRAMES_VERSION="${HYPERFRAMES_VERSION:-0.10.82}"
DIR=refs/latent-spaces_brag
URL=https://github.com/latent-spaces/brag.git

mkdir -p refs
if [ -d "$DIR/.git" ] && [ "$(git -C "$DIR" rev-parse HEAD 2>/dev/null)" = "$SHA" ]; then
  echo "SKIP $DIR @ ${SHA:0:7}"
else
  rm -rf "$DIR"
  if ! GIT_TERMINAL_PROMPT=0 git clone --quiet --filter=blob:none "$URL" "$DIR"; then
    echo "FAIL clonando $URL"; exit 1
  fi
  if ! git -C "$DIR" checkout --quiet "$SHA"; then
    echo "FAIL checkout $SHA"; exit 1
  fi
  echo "OK $DIR @ $(git -C "$DIR" rev-parse --short HEAD)"
fi

# Las skills se descubren por symlink: el contenido vive una sola vez, en refs/.
for agente in .agents .claude .opencode; do
  mkdir -p "$agente/skills"
  for skill in brag brag-slim; do
    ln -sfn "../../refs/latent-spaces_brag/skills/$skill" "$agente/skills/$skill"
  done
done
echo "SKILLS brag + brag-slim -> .agents/skills, .claude/skills, .opencode/skills"

# Hyperframes es el motor de composición y render de /brag. Sus skills se instalan para el agente.
# La telemetría va apagada por defecto: manda uso, no contenido, pero no hay razón para que salga.
export HYPERFRAMES_NO_TELEMETRY=1
if ! npx --yes "hyperframes@$HYPERFRAMES_VERSION" skills; then
  echo "FAIL instalando las skills de Hyperframes"; exit 1
fi

# deja el ajuste escrito en la config del CLI, no solo en esta sesión
npx --yes "hyperframes@$HYPERFRAMES_VERSION" telemetry disable >/dev/null 2>&1 || true

echo "BRAG OK — para correrlo, dentro del repo: /brag"
echo "Telemetría de Hyperframes: apagada. Nunca uses 'hyperframes cloud|share|publish' con builds del producto."
