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
  frames.cta.style.visibility = 'hidden';   // el CTA se pinta entero en la capa FX
  const cd = frames.cta.contentDocument;
  cd.body.style.position = 'relative';
  const btn = cd.querySelector('button') || cd.querySelector('[class*="cta"]') || cd.querySelector('[class*="btn"]') || cd.body.firstElementChild;
  if (btn) {
    const r0 = btn.getBoundingClientRect();
    const under = cd.createElement('div');
    void r0;
    btn.style.setProperty('visibility', 'hidden');
    btn.style.setProperty('background', 'transparent', 'important');
    btn.style.setProperty('background-image', 'none', 'important');
    btn.style.setProperty('box-shadow', 'none', 'important');
    btn.style.setProperty('border', '0', 'important');
    btn.style.position = 'relative';
    btn.style.zIndex = '1';
  }
  const st2 = frames.cta.contentDocument.createElement('style');
  st2.textContent = `button,[class*="cta"],[class*="btn"],[class*="boton"]{background-image:none !important;background:${hex('orange')} !important;background-color:${hex('orange')} !important;border-color:${hex('orange')} !important}`;
  frames.cta.contentDocument.head.appendChild(st2);
} catch (e) { console.warn('cta style', e.message); }

const CARD_IN = b(1.6), CARD_READY = b(3), CLICK = b(6), OK = b(6) + 0.12, PULSE = b(7), LAB_IN = b(7) + 0.16, SWEEP = b(8);
const TARGET = { x: 540, y: 750, w: 600, h: 112, rx: 240, ry: 694 };            // la alternativa que se toca

let logged = false;
function logOnce() {
  if (logged) return; logged = true;
  console.log(`[lab-v2] BPM=${BPM} beat=${B.toFixed(4)} paleta=${Object.keys(P).join(',')} OM=${OM.version}`);
}

const ptsOf = (v) => { try { const d = frames.hud.contentDocument; if (!d) return; d.querySelectorAll('[data-hud="pts"]').forEach(el => { el.textContent = `${Math.round(v)} PTS`; }); } catch {} };


// la alternativa B se mide en el DOM del mockup: nada de coordenadas a mano
let CTA_BTN = null;
function ctaRect() {
  try {
    const d = frames.cta.contentDocument; if (!d) return null;
    if (!CTA_BTN) CTA_BTN = d.querySelector('button') || d.querySelector('[class*="cta"]') || d.body.firstElementChild;
    if (!CTA_BTN) return null;
    const r = CTA_BTN.getBoundingClientRect(), ir = frames.cta.getBoundingClientRect();
    const st = document.getElementById('stage').getBoundingClientRect();
    const ks = st.width / 1080;
    const k = ir.width / 390 / ks;
    const z = 1 + 0.10 * clamp(OM.spring(tGlobal - SWEEP - 0.02, 0.5, 14), 0, 1);
    const x0 = (ir.left - st.left) / ks + r.left * k, y0 = (ir.top - st.top) / ks + r.top * k, w = r.width * k, h = r.height * k;
    const cx = 540, cy = (ir.top - st.top) / ks + ir.height / 2 / ks;
    return { x: cx + (x0 - cx) * z, y: cy + (y0 - cy) * z, w: w * z, h: h * z };
  } catch (e) { return null; }
}

function measureTarget() {
  try {
    const ifr = frames.card, d = ifr.contentDocument; if (!d) return;
    const row = d.querySelector('.correct') || d.querySelector('[data-correct]');
    if (!row) return;
    const r = row.getBoundingClientRect(), ir = ifr.getBoundingClientRect();
    const st = document.getElementById('stage').getBoundingClientRect();
    const ks = st.width / 1080;
    const k = ir.width / 390 / ks;
    TARGET.rx = (ir.left - st.left) / ks + r.left * k;
    TARGET.ry = (ir.top - st.top) / ks + r.top * k;
    TARGET.w = r.width * k;
    TARGET.h = r.height * k;
    TARGET.x = TARGET.rx + TARGET.w / 2;
    TARGET.y = TARGET.ry + TARGET.h / 2;
    window.__marked = { text: (row.textContent || '').trim().slice(0, 24), cls: String(row.className || '') };
    window.__target = { x: +TARGET.rx.toFixed(1), y: +TARGET.ry.toFixed(1), w: +TARGET.w.toFixed(1), h: +TARGET.h.toFixed(1) };
    window.__row = { x: +(ir.left + r.left * k).toFixed(1), y: +(ir.top + r.top * k).toFixed(1), w: +(r.width * k).toFixed(1), h: +(r.height * k).toFixed(1) };
  } catch (e) {}
}

window.addEventListener('error', (e) => console.log('[lab-v2] ERROR', e.message, 'line', e.lineno));

let tGlobal = 0;
function renderAt(t) {
  tGlobal = t;
  logOnce();
  const f = Math.round(t * FPS);

  // ── encuadre fijo 1080x1920 con margenes de 72: el layout no se mueve, la camara si ──
  const sweep = OM.ease.expoIn(seg(t, SWEEP, SWEEP + 0.28));
  const hudK = OM.spring(t + 0.10, 0.5, 7);
  const counterK = eo(seg(t, 0.18, b(2)));
  const cardK = OM.spring(t + 0.18, 0.5, 15);   // las cuatro piezas viven desde el frame 0
  const labK = OM.spring(t + 0.20, 0.48, 14);
  const ctaK = OM.spring(t - SWEEP - 0.02, 0.42, 26);
  const zoomCard = 1 + 0.10 * clamp(OM.spring(t - CARD_IN, 0.6, 9), 0, 1);
  const zoomLab = 1 + 0.10 * clamp(OM.spring(t - LAB_IN, 0.55, 10), 0, 1);
  const zoomCta = 1 + 0.10 * clamp(OM.spring(t - SWEEP - 0.02, 0.5, 14), 0, 1);
  const fadeOut = eo(seg(t, SWEEP, SWEEP + 0.22));

  // camara: deriva continua y golpe corto en cada beat
  let shake = 0;
  for (let n = 0; n <= Math.floor(DURATION / B); n++) {
    const d = t - b(n);
    if (d >= 0) shake += Math.exp(-d * 16) * Math.sin(d * 26) * 3.5;
  }
  const driftX = Math.sin(t * 0.9) * 10 + Math.cos(t * 1.7) * 3 + shake;
  const driftY = Math.cos(t * 0.7) * 8 + Math.sin(t * 1.3) * 3 + shake * 0.6;
  const push = 1 + 0.075 * (t / DURATION) + 0.035 * (1 - Math.exp(-Math.max(0, t - b(Math.floor(t / B))) * 9));
  world.style.transform = `translate3d(${driftX.toFixed(2)}px, ${driftY.toFixed(2)}px, 0) scale(${push.toFixed(4)})`;

  hud.style.opacity = String(clamp(hudK * 1.4, 0, 1));
  hud.style.transform = `translate3d(0, ${(Math.sin(t * 2.3) * 3).toFixed(2)}px, 0) scale(${(1 + 0.012 * Math.sin(t * 3.1)).toFixed(4)})`;
  ptsOf(1000 * counterK);

  card.style.opacity = String(clamp(cardK, 0, 1));
  const settle = Math.exp(-Math.max(0, t - CLICK) * 4) * Math.sin(Math.max(0, t - CLICK) * 26) * 0.6;
  card.style.transform = `translateZ(${(1 - clamp(cardK, 0, 1)) * -180}px) scale(${zoomCard}) rotate(${(Math.sin(t * 2.1) * 0.18 + settle).toFixed(3)}deg)`;

  lab.style.opacity = String(clamp(labK, 0, 1));
  lab.style.transform = `translateZ(${(1 - clamp(labK, 0, 1)) * -220}px) scale(${(zoomLab * (1 + 0.008 * Math.sin(t * 4.3))).toFixed(4)})`;

  cta.style.opacity = String(clamp(ctaK * 1.5, 0, 1));
  cta.style.transform = `translateZ(${(1 - clamp(ctaK, 0, 1)) * -160}px) scale(${(zoomCta * (1 + 0.006 * Math.sin(t * 5.1))).toFixed(4)})`;

  measureTarget();

  // ── cursor humanizado con estela ─────────────────────────────────────────
  const knots = [[b(3) + 0.05, 980, 1720], [b(4), 760, 1500], [b(5), 600, 1300], [CLICK, TARGET.x, TARGET.y], [PULSE, TARGET.x + 24, TARGET.y - 10], [DURATION, TARGET.x + 60, TARGET.y - 40]];
  const cur = OM.cursor(t, knots, [CLICK], { down: 0.8, hold: 0.16 });

  // ── capa FX ──────────────────────────────────────────────────────────────
  ctx.clearRect(0, 0, W, H);

  // frame 0 nunca negro: el golpe de apertura ya esta en pantalla
  const openK = 1 - clamp(seg(t, 0, 0.16), 0, 1);
  ctx.fillStyle = alpha('cyan', 0.55 * openK);
  ctx.fillRect(72, 240, 936, 1440);   // inset: los bordes del cuadro quedan limpios
  const barK = 1 - clamp(seg(t, 0, 0.34), 0, 1);
  ctx.fillStyle = alpha('cyan', 0.9 * barK);
  ctx.fillRect(0, 940, W, 40 * barK + 4);

  // golpe visible en cada beat
  let beatFlash = 0;
  for (let n = 0; n <= Math.floor(DURATION / B); n++) {
    const d = t - b(n);
    if (d >= 0) beatFlash += Math.exp(-d * 16);
  }
  if (beatFlash > 0.01) {
    ctx.fillStyle = alpha('cyan', Math.min(0.16, 0.05 * beatFlash));
    ctx.fillRect(0, 0, W, H);
  }

  // acierto: verde semántico + pulso naranja
  const okK = clamp(seg(t, CLICK + 0.02, CLICK + 0.14), 0, 1) * (1 - seg(t, SWEEP + 0.06, SWEEP + 0.24));
  if (okK > 0.01) {
    ctx.globalAlpha = okK;
    ctx.strokeStyle = hex('success');
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.roundRect(TARGET.rx, TARGET.ry, TARGET.w, TARGET.h, 20);
    ctx.stroke();
    ctx.fillStyle = hex('success');
    ctx.beginPath();
    ctx.roundRect(TARGET.rx + TARGET.w - 90, TARGET.y - 30, 60, 60, 14);
    ctx.fill();
    ctx.globalAlpha = 1;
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
    ctx.strokeStyle = hex('cyan');
    ctx.globalAlpha = 1 - rip;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(TARGET.x, TARGET.y, 12 + 120 * OM.ease.expoOut(rip), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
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
  ctx.fillStyle = alpha('fg', 0.05);
  for (let i = 0; i < 8000; i++) ctx.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), 4, 4);
  ctx.fillStyle = alpha('bg', 0.10);
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);

  // viñeta
  const vg = ctx.createRadialGradient(540, 960, 420, 540, 960, 1200);
  vg.addColorStop(0, alpha('bg', 0));
  vg.addColorStop(1, alpha('bg', 0.5));
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  // luz que recorre el cuadro: da movimiento de estructura, no de ruido
  const gx = 540 + 330 * Math.sin(t * 0.9);
  const gy = 900 + 430 * Math.cos(t * 0.75);
  const gl = ctx.createRadialGradient(gx, gy, 60, gx, gy, 820);
  gl.addColorStop(0, alpha('cyan', 0.11));
  gl.addColorStop(1, alpha('cyan', 0));
  ctx.fillStyle = gl;
  ctx.fillRect(0, 0, W, H);

  // barrido de luz que cruza el cuadro en cada beat
  const sweepY = ((t / B) % 1) * (H + 300) - 150;
  const sg = ctx.createLinearGradient(0, sweepY - 140, 0, sweepY + 140);
  sg.addColorStop(0, alpha('fg', 0));
  sg.addColorStop(0.5, alpha('fg', 0.05));
  sg.addColorStop(1, alpha('fg', 0));
  ctx.fillStyle = sg;
  ctx.fillRect(0, sweepY - 140, W, 280);

  // riel cian del HUD: progreso del contador, alineado al ancho de la card
  const barW = 700 * clamp(counterK, 0, 1);
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = hex('cyan');
  ctx.fillRect(190, 204, 700, 6);
  ctx.globalAlpha = 1;
  if (barW > 1) { ctx.fillStyle = hex('cyan'); ctx.fillRect(190, 204, barW, 6); }


  // CTA pintado desde tokens en la capa FX, encima del iframe, texto incluido
  const cr = ctaRect();
  if (cr && ctaK > 0.01) {
    ctx.globalAlpha = clamp(ctaK * 1.5, 0, 1);
    ctx.fillStyle = hex('orange');
    ctx.beginPath();
    ctx.roundRect(cr.x, cr.y, cr.w, cr.h, 20);
    ctx.fill();
    ctx.fillStyle = hex('bg');
    let fs = Math.round(cr.h * 0.44);
    ctx.font = `bold ${fs}px system-ui, -apple-system, Arial, sans-serif`;
    while (ctx.measureText('JUEGA AHORA').width > cr.w * 0.86 && fs > 18) { fs -= 2; ctx.font = `bold ${fs}px system-ui, -apple-system, Arial, sans-serif`; }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('JUEGA AHORA', cr.x + cr.w / 2, cr.y + cr.h / 2 + 2);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'start';
    ctx.textBaseline = 'alphabetic';
  }

}

window.DEMO = { width: W, height: H, fps: FPS, duration: DURATION, motionBlur: { samples: 3, shutter: 0.5 } };
window.renderAt = renderAt;
renderAt(0);
window.__ready = true;
