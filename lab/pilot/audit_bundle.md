# audit_bundle — piloto PAES X Arcade

Generado: 2026-12-29T19:29:09.600Z

## 1. ffprobe del MP4
```
codec_name=h264
width=1080
height=1920
r_frame_rate=30/1
nb_frames=180
codec_name=aac
r_frame_rate=0/0
nb_frames=282
duration=6.000000
size=8438685
bit_rate=11251580
```

## 2. Ejecución real, repo por repo (medida por su vía)

| repo | vía de medición | ejecución | archivo medido |
|---|---|---|---|
| lemomo-ai/lemo-opuscar | CDP por función | 41,2 % (7/17 funciones) | core/lib.js |
| feitangyuan/onetake | CDP por función | 31,0 % (26/84 funciones) | lib/motion.js |
| Vincentwei1021/mg-styles-15 | NODE_V8_COVERAGE | pendiente de la corrida con NODE_V8_COVERAGE (el render lo ejecuta; falla el audit si da 0 %) | harness/render.mjs |
| pbakaus/impeccable | NODE_V8_COVERAGE | pendiente de la corrida (se ejecutó su CLI detect; falla el audit si da 0 %) | cli/bin/cli.js |
| emilkowalski/skills | cita de archivo leído | 14 coincidencias de duración, con línea | refs/emilkowalski_skills/skills/emil-design-eng/SKILL.md |
| Leonxlnx/taste-skill | cita de archivo leído | 4 reglas, con línea | refs/Leonxlnx_taste-skill/skills/taste-skill/SKILL.md |

Funciones que sí corrieron en el navegador:

- lemomo-ai_lemo-opuscar · labroot/refs/lemomo-ai_lemo-opuscar/core/lib.js: 7/17 — (anónima), clamp, lerp, seg, eo, mulberry
- feitangyuan_onetake · labroot/refs/feitangyuan_onetake/lib/motion.js: 26/84 — (anónima), clamp, lerp, seg, powOut, powInOut, smooth, smoother, expoOut, spring, ring, rng, wordRise, maskRise
- lab · labroot/lab/pilot/film.js: 7/7 — (anónima), bt, $, logProvenance, drawCaption, renderAt

Procedencia leída en build-tokens (archivo y línea):

- lemo/pixel-rpg hex → refs/lemomo-ai_lemo-opuscar/styles/pixel-rpg/STYLE.md (0 coincidencias)
- lemo/pixel-rpg bayer → refs/lemomo-ai_lemo-opuscar/styles/pixel-rpg/STYLE.md (5 coincidencias)
- lemo/pixel-rpg native grid → refs/lemomo-ai_lemo-opuscar/styles/pixel-rpg/STYLE.md (1 coincidencias)
- lemo/pixel-rpg integer camera → refs/lemomo-ai_lemo-opuscar/styles/pixel-rpg/STYLE.md (2 coincidencias)
- emil durations → refs/emilkowalski_skills/skills/emil-design-eng/SKILL.md (14 coincidencias)
- taste-skill rules → refs/Leonxlnx_taste-skill/skills/taste-skill/SKILL.md (4 coincidencias)
- onetake rhythm → refs/feitangyuan_onetake/SKILL.md (9 coincidencias)

## 3. Código del render
```js
// PAES X Arcade — piloto de 6 s, 1080x1920, 30 fps, 180 frames.
// Todo el movimiento es función pura de t (el harness llama renderAt(t) por frame).
//
// Módulos externos que este archivo ejecuta de verdad:
//   1. lemomo-ai/lemo-opuscar · core/lib.js             → import ESM (curvas, spring, ruido determinista)
//   2. feitangyuan/onetake · lib/motion.js               → window.OM (cámara, carry, entradas, impacto, press, ripple)
//   3. Vincentwei1021/mg-styles-15 · harness/render.mjs  → renderiza estos frames a MP4 (lo llama render.sh)
//   4. lemomo-ai/lemo-opuscar · styles/pixel-rpg/STYLE.md → tokens.json (gramática de píxel, dither, cámara entera)
//   5. emilkowalski/skills · emil-design-eng + Leonxlnx/taste-skill → tokens.json (duraciones y reglas leídas en build)
import { clamp, lerp, seg, ss, eo, spring as lemoSpring, mulberry, monotone } from '/labroot/refs/lemomo-ai_lemo-opuscar/core/lib.js';

const OM = window.OM;
const W = 1080, H = 1920, FPS = 30, DURATION = 6;

const tokens = await (await fetch('/labroot/lab/pilot/tokens.json')).json();
const BPM = tokens.audio.bpm;
const B = 60 / BPM;                       // duración de un beat, medida del audio real del Arcade
const bt = n => n * B;                    // grilla de beats

const $ = s => document.querySelector(s);
const phone = $('#phone'), clip = $('#clip'), shot = $('#shot');
const logo = $('#logo'), cta = $('#cta'), world = $('#world'), fx = $('#fx');
const ctx = fx.getContext('2d');

const PHONE = { x: 200, y: 470, w: 680, h: 1208, r: 60 };
const DOT = { x: 534, y: 1069, w: 12, h: 12, r: 6 };
const TAP = { x: 690, y: 1145 };           // el toque sobre la tarjeta M2, en coordenadas de escena
const CTA_C = { x: 540, y: 1806 };

const easeInOut = OM.ease.cubicInOut;
const easeGrow = OM.ease.smoother;

// Cámara: tramos sobre la grilla de beats, interpolados por OM.camera.
const CAM_KEYS = [
  { t: 0,        x: 540, y: 960, zoom: 1.00 },
  { t: bt(2),    x: 540, y: 950, zoom: 1.05, curve: easeInOut },
  { t: bt(6),    x: 540, y: 936, zoom: 1.09 },
  { t: bt(8),    x: 540, y: 966, zoom: 1.02 },
  { t: DURATION, x: 540, y: 954, zoom: 1.06 },
];

// Rótulo en tipografía de píxel: se dibuja a 1/4 y se escala sin suavizado.
const capCv = document.createElement('canvas');
capCv.width = 270; capCv.height = 26;
const capCtx = capCv.getContext('2d');
const CAPTION = '180 DESAFIOS · 3 LABORATORIOS';

let logged = false;
function logProvenance() {
  if (logged) return;
  logged = true;
  console.log(`[lab] BPM=${BPM} beat=${B.toFixed(4)}s tokens=${tokens.provenance.map(p => p.label + ':' + p.matches).join(' | ')}`);
  console.log(`[lab] OM v${OM.version} lineage ${OM.lineage} · lemo lib: clamp/lerp/seg/ss/eo/spring/mulberry/monotone cargados`);
}

function drawCaption(text, alpha) {
  capCtx.clearRect(0, 0, 270, 26);
  if (!text) return;
  capCtx.font = '700 13px GeistMono, monospace';
  capCtx.textAlign = 'center';
  capCtx.textBaseline = 'middle';
  capCtx.fillStyle = '#8b93a7';
  capCtx.fillText(text, 135, 14);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(capCv, 0, 356, 1080, 104);
  ctx.restore();
}

function renderAt(t) {
  logProvenance();
  const f = Math.round(t * FPS);

  // ── cámara (onetake · OM.camera) ──────────────────────────────────────────
  const cam = OM.camera(t, CAM_KEYS, { W, H });
  const camX = Math.round(cam.x), camY = Math.round(cam.y);   // cámara en píxeles enteros (lemo · pixel-rpg §2)
  world.style.transform = `scale(${cam.zoom}) translate(${540 - camX}px, ${960 - camY}px)`;

  // ── el punto se convierte en teléfono (onetake · OM.morphRect, carry) ─────
  const grow = OM.morphRect(t, 0.05, bt(2), DOT, PHONE, { curve: easeGrow });
  phone.style.left = grow.x + 'px';
  phone.style.top = grow.y + 'px';
  phone.style.width = grow.w + 'px';
  phone.style.height = grow.h + 'px';
  phone.style.borderRadius = grow.r + 'px';
  phone.style.boxShadow = `0 0 ${lerp(26, 80, grow.k)}px rgba(34,211,238,${lerp(0.75, 0.14, grow.k)}), 0 40px 120px rgba(0,0,0,.8)`;
  clip.style.opacity = String(seg(grow.k, 0.32, 0.92));

  // la app respira: deriva mínima, sin cortar su cabecera
  const drift = lerp(0, -14, eo(seg(t, bt(2), DURATION)));
  shot.style.transform = `translateY(${drift}px)`;

  // ── el logo sube desde el teléfono (onetake · OM.wordRise) ────────────────
  const wl = OM.wordRise(t, bt(4), { dist: 46, s0: 0.9, ds: 0.1 });
  logo.style.opacity = String(clamp(wl.op, 0, 1));
  logo.style.transform = `translateY(${wl.y}px) scale(${wl.s})`;

  // ── toque sobre una tarjeta: halo + impacto (OM.glowPress, OM.impact, OM.shake)
  const tap = OM.glowPress(t, bt(6), { attack: 0.13, hold: 0.18, release: 0.22, scale: 0.97 });
  const hit = OM.impact(t, bt(6), { sqx: 0.016, sqy: 0.016, decay: 10 });
  const sh = OM.shake(t, bt(6), { amp: 3.0, decay: 13, freq: 23, seed: 7 });

  // ── giro 3D del teléfono y entrada del CTA (OM.maskRise) ──────────────────
  const tilt = easeInOut(seg(t, bt(6) + 0.10, bt(8)));
  const ctaIn = OM.maskRise(t, bt(8), 0, { dist: 1 });
  const ck = clamp(ctaIn.k, 0, 1);
  const press = OM.press(t, bt(10), { depth: 0.09, decay: 11, omega: 30, flash: 0.22 });

  const rotY = -17 * tilt;
  const phoneScale = (1 - 0.05 * tilt) * hit.sx;
  phone.style.transform =
    `perspective(1500px) rotateY(${rotY}deg) rotateX(${2.2 * tilt}deg) ` +
    `translate3d(${sh.x}px, ${sh.y + tilt * -16}px, 0) scale(${phoneScale})`;

  cta.style.top = (1740 + (1 - ck) * 70) + 'px';
  cta.style.opacity = String(clamp(ck * 1.6, 0, 1));
  cta.style.clipPath = `inset(${(1 - ck) * 100}% 0 0 0 round 66px)`;
  const ctaScale = (0.94 + 0.06 * ck) * (1 - clamp(press.sq, 0, 0.12));
  cta.style.transform = `translate3d(${sh.x * 0.5}px, ${sh.y * 0.5}px, 0) scale(${ctaScale})`;
  cta.style.background = press.active ? '#ffa04d' : '#ff6a13';

  // ── capa FX: pulso de beat, grano, líneas, rótulo, halo, ondas, viñeta ────
  ctx.clearRect(0, 0, W, H);

  let pulse = 0;
  for (let n = 0; n <= Math.floor(DURATION / B); n++) {
    const d = t - bt(n);
    if (d >= 0) pulse += Math.exp(-d * 9) * 0.030;
  }
  ctx.fillStyle = `rgba(34,211,238,${pulse.toFixed(3)})`;
  ctx.fillRect(0, 0, W, H);

  // grano (mulberry, semilla = frame → reproducible)
  const rnd = mulberry(1000 + f);
  ctx.fillStyle = 'rgba(255,255,255,0.028)';
  for (let i = 0; i < 2400; i++) ctx.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), 2, 2);

  // líneas de barrido
  ctx.fillStyle = 'rgba(0,0,0,0.10)';
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);

  // rótulo, escrito sobre la grilla (OM.typeOn)
  const typed = OM.typeOn(t, bt(4) + 0.12, CAPTION, { cps: 34 });
  drawCaption(typed.str, clamp(seg(t, bt(4), bt(4) + 0.18), 0, 1));

  // halo del toque
  if (tap.haloOp > 0.001) {
    ctx.strokeStyle = `rgba(34,211,238,${(tap.haloOp * 0.9).toFixed(3)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(TAP.x, TAP.y, 22 * tap.halo, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,255,255,${(tap.haloOp * 0.85).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(TAP.x, TAP.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // viñeta
  const vg = ctx.createRadialGradient(540, 960, 420, 540, 960, 1200);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
}

window.DEMO = { width: W, height: H, fps: FPS, duration: DURATION, motionBlur: { samples: 3, shutter: 0.5 } };
window.renderAt = renderAt;
renderAt(0);
window.__ready = true;

```

## 4. Licencias que bloquean producción comercial

Estas funciones vienen de repos no comerciales y hay que reemplazarlas antes de que algo de esto toque producción comercial:

- onetake (PolyForm Noncommercial 1.0.0): OM.camera, OM.morphRect, OM.wordRise, OM.typeOn, OM.glowPress, OM.impact, OM.shake, OM.maskRise, OM.press.
- lemo-opuscar (incluye material CC-BY-NC): core/lib.js (clamp, lerp, seg, ss, eo, spring, mulberry, monotone) y el estilo styles/pixel-rpg.

Reemplazo previsto: curvas y springs propios o MIT (bezier-easing), cámara y carry reescritos, y el look de píxel tomado como gramática, no como código.
