# paesx-video-lab

Laboratorio de video aparte del Arcade. Nada de aquí toca `paes-x-arcade`: no hay gates heredados, no hay UI_RULES,
no hay Worker ni claves. Es un banco de pruebas para ver qué sale cuando se usan **enteros** los repositorios de
referencia en vez de sintetizar una skill propia.

## Qué hay

```
refs/                      los seis repos, clonados tal como vienen (git completo, rama main)
  pbakaus_impeccable/      skill + CLI + detector (Apache-2.0)
  emilkowalski_skills/     skills de animación y performance (MIT)
  Leonxlnx_taste-skill/    skill de gusto/arte + tests (MIT)
  lemomo-ai_lemo-opuscar/  estilos de film en código: styles/, core/lib.js (licencia propia, ver LICENSE)
  Vincentwei1021_mg-styles-15/ 15 estilos de motion design + harness/render.mjs (MIT)
  feitangyuan_onetake/     composición + lib/motion.js + oráculo de ritmo (PolyForm Noncommercial 1.0.0)
assets/                    activos reales del Arcade: logo y CTA (SVG), captura 1080x1920, pista de música
lab/pilot/                 el piloto de 6 s: index.html, film.js, tokens.json, bpm.json, out/
lab/build-tokens.mjs       lee los repos y escribe tokens.json con la procedencia de cada valor
lab/render.sh              corre el renderer de mg-styles-15 sobre el piloto
bpm.py / bpm2.py           tempo y fase medidos del audio
```

## El piloto

6,00 s · 1080x1920 · 30 fps · 180 frames · BPM medido del audio (112,347 → beat 0,53406 s, fase 0,208 s).

Módulos externos que el render ejecuta de verdad:

| Repo | Qué se ejecuta | Dónde |
|---|---|---|
| lemo-opuscar | `core/lib.js` (clamp, lerp, seg, ss, eo, spring, mulberry, monotone) | import ESM en `lab/pilot/film.js` |
| onetake | `lib/motion.js` → `window.OM` (camera, morphRect, wordRise, typeOn, glowPress, impact, shake, maskRise, press) | `<script>` + llamadas por frame |
| mg-styles-15 | `harness/render.mjs` (renderer determinista HTML→MP4 con puppeteer + ffmpeg) | `lab/render.sh` |
| lemo-opuscar | `styles/pixel-rpg/STYLE.md` (grilla de píxel, dither Bayer, cámara entera) | `lab/build-tokens.mjs` → `tokens.json` |
| emilkowalski/skills | `skills/emil-design-eng/SKILL.md` (duraciones) | `lab/build-tokens.mjs` → `tokens.json` |
| taste-skill | `skills/taste-skill/SKILL.md` (reglas) | `lab/build-tokens.mjs` → `tokens.json` |

`impeccable` se usa como auditoría, no como librería: `node refs/pbakaus_impeccable/cli/bin/cli.js detect lab/pilot/index.html`.
Su primer pase encontró dos `dark-glow` (sombra de color sobre fondo oscuro en el CTA); se cambió a elevación neutra y
el segundo pase salió limpio.

## Cómo se corre

```bash
cd refs/Vincentwei1021_mg-styles-15 && npm install       # puppeteer-core, d3, three…
node /workspace/video-lab/lab/build-tokens.mjs
bash /workspace/video-lab/lab/render.sh                  # deja el MP4 en lab/pilot/out/
```

El renderer sirve los archivos por HTTP con raíz en el repo de mg-styles-15; el enlace `labroot` dentro de ese repo
apunta a `/workspace/video-lab` para que la página pueda importar los otros repos.

## Licencias

Cada repo conserva la suya. `feitangyuan/onetake` es PolyForm Noncommercial 1.0.0: este laboratorio es un experimento
interno, no un producto. Nada de lo que salga de aquí se publica ni se vende sin revisar eso primero.
