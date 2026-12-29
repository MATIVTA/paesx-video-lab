// PAES X Arcade — piloto v2 (6 s · 1080x1920 · 30 fps · 180 frames)
// Físicas: onetake (OM) + lemo-opuscar (core/lib.js). Capas reales de studio/kit-mockups.
// Regla de color: NINGÚN literal. Todo sale de tokens.palette y los rgba se derivan de ese hex.
import { clamp, lerp, seg, ss, eo, spring as lemoSpring, mulberry } from '/labroot/refs/lemomo-ai_lemo-opuscar/core/lib.js';

const OM = window.OM;
const W = 1080, H = 1920, FPS = 30, DURATION = 6;

const tokens = await (await fetch('/labroot/lab/pilot-v2/tokens.json')).json();
const P = tokens.palette;
const BPM = tokens.audio.bpm, B = 60 / BPM, b = n => n * B;

const hex = (k) => P[k].hex;
const alpha = (k, a) => {
  const h = hex(k).slice(1);
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), bl = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${bl},${a})`;
};
document.documentElement.style.setProperty('--c-bg', hex('bg'));

const $ = s => document.querySelector(s);
const hud = $('#hud'), card = $('#card'), lab = $('#lab'), cta = $('#cta'), world = $('#world'), fx = $('#fx');
const ctx = fx.getContext('2d');
const curEl = document.createElement('div');
curEl.style.cssText = 'position:absolute;left:0;top:0;width:34px;height:44px;pointer-events:none;z-index:9;';
document.getElementById('stage').appendChild(curEl);
const frames = { hud: hud.querySelector('iframe'), card: card.querySelector('iframe'), lab: lab.querySelector('iframe'), cta: cta.querySelector('iframe') };

await Promise.all(Object.values(frames).map(f => new Promise(res => { if (f.contentDocument?.readyState === 'complete') res(); else f.onload = res; })));
const hudDoc = frames.hud.contentDocument;
try {
  const st = frames.cta.contentDocument.createElement('style');
  st.textContent = 'html,body{height:100%;margin:0;display:flex;align-items:center;justify-content:center}';
  frames.cta.contentDocument.head.appendChild(st);
} catch (e) { console.warn('cta style', e.message); }

const CARD_IN = b(1.6), CARD_READY = b(3), CLICK = b(6), OK = b(6) + 0.12, PULSE = b(7), LAB_IN = b(7) + 0.16, SWEEP = b(8);
const TARGET = { x: 540, y: 730 };            // la alternativa que se toca

let logged = false;
function logOnce() {
  if (logged) return; logged = true;
  console.log(`[lab-v2] BPM=${BPM} beat=${B.toFixed(4)} paleta=${Object.keys(P).join(',')} OM=${OM.version}`);
}

const ptsOf = (v) => { try { const el = hudDoc.querySelector('[data-hud="pts"]'); if (el) el.textContent = `${Math.round(v)} PTS`; } catch {} };

function renderAt(t) {
  logOnce();
  const f = Math.round(t * FPS);

  // ── foco de cámara: el punto de acción queda centrado y crece a 1,30× ──────
  const zoomIn = OM.spring(t - CARD_READY, 0.55, 9);        // inercia al entrar al foco
  const zoomOut = seg(t, LAB_IN, LAB_IN + 0.35);
  const zoom = 1 + 0.30 * clamp(zoomIn, 0, 1.12) * (1 - eo(zoomOut));
  const sweep = OM.ease.expoIn(seg(t, SWEEP, SWEEP + 0.28));
  world.style.transformOrigin = `${TARGET.x}px ${TARGET.y}px`;
  world.style.transform = `scale(${zoom})`;

  // ── HUD: entrada explosiva + contador al beat ─────────────────────────────
  const hudK = OM.spring(t + 0.10, 0.5, 7);   // arranca ya dentro: el frame 0 no sale negro
  hud.style.opacity = String(clamp(hudK * 1.4, 0, 1) * (1 - sweep));
  const hero = 1 + (1 - clamp(hudK, 0, 1)) * 1.35;
  hud.style.transform = `translate3d(${Math.sin(t * 2.1) * 6 - 1200 * sweep}px, ${(1 - hudK) * 240 + Math.sin(t * 1.7) * 5}px, -60) scale(${hero})`;

  const counterK = eo(seg(t, 0.18, b(2)));
  ptsOf(1000 * counterK);

  // ── card-pregunta: entra desde el fondo en 3D y sale al llegar el lab ─────
  const cardK = OM.spring(t - CARD_IN, 0.5, 15);
  const cardOut = eo(seg(t, LAB_IN, LAB_IN + 0.42));
  card.style.opacity = String(clamp(cardK, 0, 1) * (1 - cardOut) * (1 - sweep));
  card.style.transform =
    `translate3d(${-260 * cardOut - 1200 * sweep}px, ${(1 - cardK) * 160}px, ${(1 - cardK) * -720 - cardOut * 260 - 140}px) ` +
    `rotateY(${(1 - cardK) * 16 + cardOut * 12}deg) rotateX(${(1 - cardK) * -6}deg)`;

  // ── lab-circuito: entra desde más atrás, más profundo ─────────────────────
  const labK = OM.spring(t - LAB_IN, 0.48, 14);
  lab.style.opacity = String(clamp(labK, 0, 1) * (1 - sweep));
  lab.style.transform =
    `translate3d(${(1 - labK) * 300 - 1200 * sweep}px, ${Math.sin(t * 1.9) * 7}px, ${(1 - labK) * -900 + 160}px) ` +
    `rotateY(${(1 - labK) * -18}deg) rotateX(${(1 - labK) * 8}deg)`;

  // ── CTA: entra en el barrido, con sobreimpulso ────────────────────────────
  const ctaK = OM.spring(t - SWEEP - 0.02, 0.42, 26);
  cta.style.opacity = String(clamp(ctaK * 1.5, 0, 1));
  cta.style.transform = `translate3d(${900 * (1 - clamp(ctaK, 0, 1))}px, ${(1 - ctaK) * 120}px, 40) scale(${0.86 + 0.14 * ctaK})`;

  // ── cursor humanizado con estela ─────────────────────────────────────────
  const knots = [[b(3) + 0.05, 980, 1720], [b(4), 760, 1500], [b(5), 600, 1300], [CLICK, TARGET.x, TARGET.y], [PULSE, TARGET.x + 24, TARGET.y - 10], [DURATION, TARGET.x + 60, TARGET.y - 40]];
  const cur = OM.cursor(t, knots, [CLICK], { down: 0.8, hold: 0.16 });

  // ── capa FX ──────────────────────────────────────────────────────────────
  ctx.clearRect(0, 0, W, H);

  // frame 0 nunca negro: el golpe de apertura ya esta en pantalla
  const openK = 1 - clamp(seg(t, 0, 0.16), 0, 1);
  ctx.fillStyle = alpha('cyan', 0.55 * openK);
  ctx.fillRect(0, 0, W, H);
  const barK = 1 - clamp(seg(t, 0, 0.34), 0, 1);
  ctx.fillStyle = alpha('cyan', 0.9 * barK);
  ctx.fillRect(0, 940, W, 40 * barK + 4);

  // flash cian al golpe del beat 2 (contador)
  const flash = Math.exp(-Math.max(0, t - b(2)) * 14) * (t >= b(2) ? 1 : 0);
  if (flash > 0.01) { ctx.fillStyle = alpha('cyan', 0.22 * flash); ctx.fillRect(0, 0, W, H); }

  // acierto: verde semántico + pulso naranja
  const okK = clamp(seg(t, OK, OK + 0.16), 0, 1) * (1 - seg(t, LAB_IN, LAB_IN + 0.2));
  if (okK > 0.01) {
    ctx.strokeStyle = alpha('success', 0.9 * okK);
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(TARGET.x - 300, TARGET.y - 54, 600, 108, 18);
    ctx.stroke();
    ctx.fillStyle = alpha('success', 0.18 * okK);
    ctx.fill();
  }
  const pulseK = seg(t, PULSE, PULSE + 0.7);
  if (pulseK > 0 && pulseK < 1) {
    ctx.strokeStyle = alpha('orange', 0.75 * (1 - pulseK));
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(TARGET.x, TARGET.y, 40 + 420 * OM.ease.expoOut(pulseK), 0, Math.PI * 2);
    ctx.stroke();
  }

  // clic: onda corta
  const rip = seg(t, CLICK, CLICK + 0.42);
  if (rip > 0 && rip < 1) {
    ctx.strokeStyle = alpha('cyan', 0.8 * (1 - rip));
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(TARGET.x, TARGET.y, 12 + 120 * OM.ease.expoOut(rip), 0, Math.PI * 2);
    ctx.stroke();
  }

  // estela del cursor (6 fantasmas hacia atrás)
  for (let i = 6; i >= 1; i--) {
    const past = OM.cursor(t - i * 0.045, knots, [CLICK], { down: 0.8, hold: 0.16 });
    ctx.fillStyle = alpha('cyan', 0.05 * (7 - i) * clamp(seg(t, CARD_READY, CARD_READY + 0.2), 0, 1) * (1 - sweep));
    ctx.beginPath();
    ctx.arc(past.x, past.y, 13 - i, 0, Math.PI * 2);
    ctx.fill();
  }
  // el cursor (DOM, para que no dependa del canvas)
  const curA = clamp(seg(t, CARD_READY, CARD_READY + 0.18), 0, 1) * (1 - sweep);
  curEl.style.opacity = String(curA);
  curEl.style.transform = `translate(${cur.x - 6}px, ${cur.y - 4}px)`;
  curEl.innerHTML = `<svg width="34" height="44" viewBox="0 0 34 44" style="display:block"><path d="M0 0 L30 30 L15 32 Z" fill="${hex('fg')}" stroke="${hex('bg')}" stroke-width="2.5" stroke-linejoin="round"/></svg>`;

  // grano determinista y líneas
  const rnd = mulberry(2000 + f);
  ctx.fillStyle = alpha('fg', 0.022);
  for (let i = 0; i < 2200; i++) ctx.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), 2, 2);
  ctx.fillStyle = alpha('bg', 0.10);
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);

  // viñeta
  const vg = ctx.createRadialGradient(540, 960, 420, 540, 960, 1200);
  vg.addColorStop(0, alpha('bg', 0));
  vg.addColorStop(1, alpha('bg', 0.5));
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
}

window.DEMO = { width: W, height: H, fps: FPS, duration: DURATION, motionBlur: { samples: 3, shutter: 0.5 } };
window.renderAt = renderAt;
renderAt(0);
window.__ready = true;
