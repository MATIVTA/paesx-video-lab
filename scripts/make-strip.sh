#!/usr/bin/env bash
# Tira de 6 fotogramas extraídos del MP4, cada uno con su tiempo exacto estampado.
set -euo pipefail
cd "$(dirname "$0")/.."
MP4=${1:-lab/pilot/out/paesx-arcade-piloto.mp4}
OUT=${2:-lab/pilot/out/tira.png}
FONT=${FONT_PATH:-/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf}
TS=(0.20 1.20 2.20 3.20 4.40 5.70)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
i=0
for t in "${TS[@]}"; do
  label=$(printf 't = %.2f s' "$t" | sed 's/\./,/')
  ffmpeg -v error -y -ss "$t" -i "$MP4" -frames:v 1 \
    -vf "scale=360:640,pad=360:684:0:0:color=0x0a0a0c,drawtext=fontfile=${FONT}:text='${label}':x=(w-text_w)/2:y=648:fontsize=24:fontcolor=white" \
    "$tmp/f${i}.png"
  i=$((i+1))
done
ffmpeg -v error -y -i "$tmp/f0.png" -i "$tmp/f1.png" -i "$tmp/f2.png" -i "$tmp/f3.png" -i "$tmp/f4.png" -i "$tmp/f5.png" \
  -filter_complex "[0][1][2]hstack=inputs=3[top];[3][4][5]hstack=inputs=3[bot];[top][bot]vstack=inputs=2" "$OUT"
echo "tira → $OUT"
