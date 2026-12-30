# paesx-video-lab

Laboratorio de video aparte del Arcade. Nada de aquí toca `paes-x-arcade`: no hay gates heredados, no hay UI_RULES,
no hay Worker ni claves. Es un banco de pruebas para ver qué sale cuando se usan **enteros** los repositorios de
referencia en vez de sintetizar una skill propia.

## Qué hay

```
refs/                      los repos de referencia, clonados tal como vienen (commit fijado, sin versionar)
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
node lab/build-tokens.mjs
bash lab/render.sh                  # deja el MP4 en lab/pilot/out/
```

El renderer sirve los archivos por HTTP con raíz en el repo de mg-styles-15; el enlace `labroot` dentro de ese repo
apunta a la raíz de este repo (donde estén los refs) para que la página pueda importar los otros repos.

## /brag (video de lanzamiento)

`latent-spaces/brag` (MIT) se usa entero, como los demás repos de `refs/`: la skill con su plan y sus
referencias, los assets de música y SFX, `/brag-slim` y los ejemplos, sin recortes.

```bash
npm run brag:install      # clona brag en refs/latent-spaces_brag (commit fijado) y deja las skills
```

Deja `brag` y `brag-slim` descubribles en `.agents/skills/`, `.claude/skills/` y `.opencode/skills/`
(por symlink: el contenido vive una sola vez, en `refs/`) e instala las skills de Hyperframes, que es el
motor de composición y render. Comprobación del entorno: `npx hyperframes doctor` (Node 22, FFmpeg, Chrome).

Después, dentro del repo: `/brag`. Deja el plan, el brief, la composición, `brag.mp4`, `brag.jpg` y
`share-copy.txt` en `brag-output/`, que no se versiona.

La guía completa para el agente que hace los videos (dónde se sirve el build, puerto, formato,
resolución, qué archivos se usan y cuáles no) está en [`docs/brag.md`](docs/brag.md).

### Apuntar /brag al build local del Arcade

Lo que muestre la app se captura del build servido en localhost, no de la app publicada: producción pide
llave y el preview no está arriba. El build va en `brag-arcade/`, ignorado por git porque el completo lleva
preguntas premium y este repo es público, y se sirve con el servidor del repo del Arcade:

```bash
node servir-arcade.mjs          # completo en http://127.0.0.1:8787/
node servir-arcade.mjs 3000     # gratis en http://127.0.0.1:3000/gratis
```

En local las rondas oficiales no traen preguntas (el stub de `/api/*` responde `{}`). El video se arma con
lo que sí corre: Home, Simulaciones, Laboratorios y minijuegos.

## Licencias

Cada repo conserva la suya. `feitangyuan/onetake` es PolyForm Noncommercial 1.0.0: este laboratorio es un experimento
interno, no un producto. Nada de lo que salga de aquí se publica ni se vende sin revisar eso primero.
