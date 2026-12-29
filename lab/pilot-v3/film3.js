// Piloto v3 — cuatro escenas protagonistas encadenadas, sin piezas apiladas.
// Three.js (CSS3DRenderer) para el giro de la card y la perspectiva del lab.
import * as THREE from 'three';
import { CSS3DRenderer, CSS3DObject } from '/labroot/refs/Vincentwei1021_mg-styles-15/node_modules/three/examples/jsm/renderers/CSS3DRenderer.js';
// helpers de easing y azar tomados de lemo (repo completo, sin reescribir)
import { clamp, seg, eo, ei, mulberry } from '/labroot/refs/lemomo-ai_lemo-opuscar/core/lib.js';

const W = 1080, H = 1920, FPS = 30, DURATION = 6;
const $ = (s) => document.querySelector(s);
const eiq = (u) => u * u;

const tokens = await (await fetch('./tokens.json')).json();
const bpm = await (await fetch('./bpm.json')).json();
const BPM = bpm.bpm, PHASE = bpm.phase ?? 0, B = 60 / BPM;
const b = (n) => PHASE + n * B;

const P = tokens.palette;
const hex = (k) => P[k].hex;
const rgb = (k) => { const h = hex(k).replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
const alpha = (k, a) => { const [r, g, bl] = rgb(k); return `rgba(${r},${g},${bl},${a})`; };
const root = document.documentElement.style;
root.setProperty('--c-bg', hex('bg'));
root.setProperty('--c-fg', hex('fg'));
root.setProperty('--c-cyan', hex('cyan'));
root.setProperty('--c-orange', hex('orange'));
root.setProperty('--c-success', hex('success'));

// ── escenas: cada pieza vive sola en su ventana ────────────────────────────────
const S = { s1: [0, 1.5], s2: [1.5, 3.5], s3: [3.5, 5.0], s4: [5.0, 6.0] };
const CLICK = b(5);            // 2,88 s: clic en la B
const GREEN = CLICK + 0.06;
const FLIP = 3.18;             // giro 3D de la card hacia el lab
const SWITCH = b(7);           // 3,95 s: se cierra el interruptor
const LIGHT = b(8);            // 4,48 s: se enciende el circuito
const PAN = 4.72;              // barrido vertical al cierre
const CTA_PULSE = b(10);       // 5,55 s

// ── Three.js: escena y cámara reales ──────────────────────────────────────────
const host = $('#css3d');
const renderer = new CSS3DRenderer();
renderer.setSize(W, H);
renderer.domElement.style.position = 'absolute';
renderer.domElement.style.top = '0';
renderer.domElement.style.left = '0';
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, W / H, 1, 8000);
camera.position.set(0, 0, 2059);            // la pieza de 1920 px llena el alto

function makePiece(src, id) {
  const el = document.createElement('div');
  el.className = 'piece';
  el.id = id;
  el.style.width = W + 'px';
  el.style.height = H + 'px';
  const ifr = document.createElement('iframe');
  ifr.src = src;
  el.appendChild(ifr);
  const obj = new CSS3DObject(el);
  scene.add(obj);
  return { el, ifr, obj };
}

const card = makePiece('/labroot/assets/kit-mockups/card-pregunta.html', 'p-card');
card.ifr.style.setProperty('--dy', '193px');
card.ifr.style.setProperty('--sc', '2.95');
const lab = makePiece('/labroot/assets/kit-mockups/lab-circuito.html', 'p-lab');
lab.ifr.style.setProperty('--dy', '260px');
lab.ifr.style.setProperty('--sc', '3.2');

// el mockup ya trae la respuesta correcta marcada: la pintamos desde tokens
function paintCorrect() {
  try {
    const d = card.ifr.contentDocument;
    if (!d || d.__painted) return;
    const st = d.createElement('style');
    st.textContent = `
      li.correct, .correct { background:${hex('success')} !important; border-color:${hex('success')} !important; }
      li.correct *, .correct * { color:${hex('bg')} !important; }
    `;
    d.head.appendChild(st);
    d.__painted = true;
  } catch (e) {}
}

// ── FX en canvas ──────────────────────────────────────────────────────────────
const fx = $('#fx');
const ctx = fx.getContext('2d');
const stageEl = $('#stage'), typeEl = $('#type'), closeEl = $('#close'), ptsEl = $('#pts'), ctaEl = $('#cta'), logoEl = $('#logo'),
      kickEl = $('#type .kick'), ptsLabelEl = $('#ptsLabel');
const words = [...document.querySelectorAll('#type .ln')];

const tf = {};   // transformaciones por pieza y frame, para el probe
let curX = 0, curY = 0, curOn = 0;
function rec(t, name, el, extra = {}) {
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  tf[name] = {
    x: +r.x.toFixed(2), y: +r.y.toFixed(2), w: +r.width.toFixed(2), h: +r.height.toFixed(2),
    opacity: +cs.opacity, transform: cs.transform === 'none' ? 'none' : cs.transform.slice(0, 120),
    ...extra,
  };
}

function renderAt(t) {
  const f = Math.round(t * FPS);
  paintCorrect();

  // ── cámara: deriva constante, nunca quieta ─────────────────────────────────
  const driftX = Math.sin(t * 1.05) * 26 + Math.sin(t * 2.3) * 7;
  const driftY = Math.cos(t * 0.85) * 18;
  const panK = ei(seg(t, PAN, S.s4[1]));
  camera.position.x = driftX;
  camera.position.y = -driftY + panK * 2100;
  camera.position.z = 2059 - 40 * seg(t, S.s2[0], S.s3[1]);
  camera.lookAt(driftX * 0.6, -driftY * 0.6 + panK * 2100, 0);

  // ── escena 1: tipografía gigante ──────────────────────────────────────────
  const t1 = seg(t, 0, S.s1[1]);
  const typeIn = OM.spring(t + 0.26, 0.42, 11);   // ya entrando en el frame 1: nunca se abre en negro
  const whip = eiq(seg(t, 1.12, S.s1[1]));
  typeEl.style.opacity = String(clamp(typeIn * 1.6, 0, 1) * (1 - clamp(seg(t, 1.34, S.s1[1] + 0.06), 0, 1)));
  typeEl.style.transform =
    `translate3d(${Math.sin(t * 3.1) * 8}px, ${Math.cos(t * 2.4) * 10}px, 0) ` +
    `scale(${(0.82 + 0.18 * clamp(typeIn, 0, 1) + 0.06 * t1 + whip * 5.2).toFixed(3)}) rotate(${(Math.sin(t * 1.7) * 0.8).toFixed(2)}deg)`;
  words.forEach((w, i) => {
    const k = OM.spring(t + 0.26 - i * 0.045, 0.5, 16);
    w.style.transform = `translateY(${((1 - clamp(k, 0, 1)) * 120).toFixed(1)}px) skewY(${((1 - clamp(k, 0, 1)) * -6).toFixed(2)}deg)`;
    w.style.opacity = String(clamp(k * 1.5, 0, 1));
  });

  // ── escena 2: la card emerge del whip y hace clic ──────────────────────────
  const cardIn = OM.spring(t - S.s1[1], 0.5, 9);
  const flipK = eiq(seg(t, FLIP, S.s3[0]));
  const cardOn = seg(t, S.s1[1] - 0.02, S.s1[1] + 0.06) * (1 - clamp(seg(t, S.s3[0] - 0.02, S.s3[0] + 0.04), 0, 1));
  card.el.style.opacity = String(cardOn);
  card.obj.rotation.set(
    (1 - clamp(cardIn, 0, 1)) * 0.55 + Math.sin(t * 2.2) * 0.02,
    -flipK * 1.85 + Math.sin(t * 1.8) * 0.03,
    Math.sin(t * 1.3) * 0.01
  );
  card.obj.position.set(Math.sin(t * 2.6) * 14, Math.cos(t * 1.9) * 10, (1 - clamp(cardIn, 0, 1)) * -1500 + flipK * 900);
  card.obj.scale.setScalar(0.25 + 0.75 * clamp(cardIn, 0, 1) + 0.02 * Math.sin(t * 4.1));

  // ── escena 3: lab en perspectiva inclinada ────────────────────────────────
  const labIn = OM.spring(t - S.s3[0], 0.55, 10);
  const labOn = seg(t, S.s3[0] - 0.04, S.s3[0] + 0.05) * (1 - clamp(seg(t, S.s4[0] - 0.02, S.s4[0] + 0.05), 0, 1));
  lab.el.style.opacity = String(labOn);
  const litK = eo(seg(t, LIGHT, LIGHT + 0.35));
  lab.obj.rotation.set(-0.62 + 0.24 * clamp(labIn, 0, 1) + Math.sin(t * 1.6) * 0.03, Math.sin(t * 1.1) * 0.06, Math.sin(t * 0.9) * 0.02);
  lab.obj.position.set(Math.cos(t * 2.1) * 18, 110 + Math.sin(t * 1.7) * 14, (1 - clamp(labIn, 0, 1)) * -900);
  lab.obj.scale.setScalar(0.55 + 0.60 * clamp(labIn, 0, 1) + 0.04 * litK);

  // ── escena 4: logo, contador con inercia y CTA ────────────────────────────
  const closeK = OM.spring(t - S.s4[0], 0.45, 12);
  closeEl.style.opacity = String(clamp(closeK * 1.4, 0, 1));
  closeEl.style.transform = `translate3d(${(3 * Math.sin(t * 2.1)).toFixed(2)}px, ${((1 - clamp(closeK, 0, 1)) * 420 + 2.5 * Math.sin(t * 1.7)).toFixed(1)}px, 0) rotate(${(0.45 * Math.sin(t * 2.3)).toFixed(3)}deg) scale(${(0.9 + 0.1 * clamp(closeK, 0, 1) + 0.004 * Math.sin(t * 3.1)).toFixed(3)})`;
  const countK = seg(t, S.s4[0] + 0.08, 5.72);
  const over = Math.sin(Math.PI * Math.min(1, countK * 1.15)) * 60;
  ptsEl.textContent = String(Math.round(1000 * eo(countK) + over));
  ptsEl.style.transform = `scale(${(1 + 0.16 * Math.exp(-Math.max(0, t - 5.72) * 12) * (t > 5.7 ? 1 : 0)).toFixed(3)})`;
  logoEl.style.transform = `scale(${(1 + 0.04 * Math.sin(t * 3.4)).toFixed(3)})`;
  const pulse = Math.exp(-Math.max(0, t - CTA_PULSE) * 6) * (t >= CTA_PULSE ? 1 : 0);
  ctaEl.style.transform = `scale(${(1 + 0.09 * pulse + 0.012 * Math.sin(t * 5.2)).toFixed(3)})`;

  // ── capa FX ──────────────────────────────────────────────────────────────
  ctx.clearRect(0, 0, W, H);

  // flash de cada beat: golpe visible
  let flash = 0;
  for (let n = 0; n <= Math.floor(DURATION / B); n++) { const d = t - b(n); if (d >= 0) flash += Math.exp(-d * 15); }
  if (flash > 0.01) { ctx.fillStyle = alpha('cyan', Math.min(0.2, 0.06 * flash)); ctx.fillRect(0, 0, W, H); }

  // golpe de cada transformación
  const hit = (at, a = 0.35, dur = 0.22) => (t >= at ? Math.exp(-(t - at) * (1 / dur)) : 0);
  const hits = hit(S.s1[1]) + hit(S.s3[0]) + hit(S.s4[0]) + hit(FLIP, 0.25);
  if (hits > 0.01) { ctx.fillStyle = alpha('fg', 0.14 * Math.min(1, hits)); ctx.fillRect(0, 0, W, H); }

  // cursor con estela en la escena 2
  if (t >= S.s2[0] && t < S.s3[0]) {
    const k = eo(seg(t, 1.52, CLICK));
    const post = seg(t, CLICK, S.s3[0]);
    const cx = 300 + 240 * k + 26 * Math.sin(post * 7) + 7 * Math.sin(t * 13.1), cy = 1500 - 620 * k + 16 * Math.sin(post * 9) + 5 * Math.sin(t * 11.7);
    curX = cx; curY = cy; curOn = 1;
    for (let i = 6; i >= 1; i--) {
      const kk = eo(seg(t - i * 0.045, 1.52, CLICK));
      ctx.fillStyle = alpha('cyan', 0.05 * (7 - i));
      ctx.beginPath(); ctx.arc(300 + 240 * kk, 1500 - 620 * kk, 14 - i, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = hex('fg');
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 40, cy + 52); ctx.lineTo(cx + 14, cy + 55); ctx.closePath(); ctx.fill();
    const rip = seg(t, CLICK, CLICK + 0.42);
    if (rip > 0 && rip < 1) {
      ctx.strokeStyle = hex('success'); ctx.globalAlpha = 1 - rip; ctx.lineWidth = 12;
      ctx.beginPath(); ctx.arc(cx, cy, 16 + 190 * eo(rip), 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }

  // destello cian del circuito
  const lit = t >= LIGHT ? Math.exp(-(t - LIGHT) * 3.2) : 0;
  if (lit > 0.01) {
    const g = ctx.createRadialGradient(540, 980, 40, 540, 980, 900);
    g.addColorStop(0, alpha('cyan', 0.5 * lit));
    g.addColorStop(1, alpha('cyan', 0));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  // pulso del CTA
  if (pulse > 0.01) {
    // el anillo se ancla al rect real del CTA (stage en px de viewport: se divide por la escala)
    const cr = ctaEl.getBoundingClientRect(), sr = stageEl.getBoundingClientRect();
    const k = (sr.width || W) / W;
    const x = (cr.x - sr.x) / k, y = (cr.y - sr.y) / k, w = cr.width / k, h = cr.height / k;
    const pad = 26 * pulse;
    ctx.strokeStyle = alpha('orange', 0.85 * pulse); ctx.lineWidth = 10;
    ctx.beginPath(); ctx.roundRect(x - 30 - pad, y - 20 - pad, w + 60 + 2 * pad, h + 40 + 2 * pad, 24 + pad); ctx.stroke();
  }

  // grano y viñeta
  const rnd = mulberry(3000 + f);
  ctx.fillStyle = alpha('fg', 0.03);
  for (let i = 0; i < 2600; i++) ctx.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), 3, 3);
  const vg = ctx.createRadialGradient(540, 960, 460, 540, 960, 1240);
  vg.addColorStop(0, alpha('bg', 0)); vg.addColorStop(1, alpha('bg', 0.55));
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

  renderer.render(scene, camera);

  // transformaciones registradas para el probe (no se mide el fondo)
  rec(t, 'type', typeEl);
  rec(t, 'card', card.el, { obj: card.obj.matrixWorld.elements.slice(0, 16).map((v) => +v.toFixed(3)) });
  rec(t, 'lab', lab.el, { obj: lab.obj.matrixWorld.elements.slice(0, 16).map((v) => +v.toFixed(3)) });
  rec(t, 'close', closeEl);
  // una fila por protagonista: el probe falla si alguna no cambia de frame a frame
  rec(t, 'l1', words[0]); rec(t, 'l2', words[1]); rec(t, 'l3', words[2]); rec(t, 'kick', kickEl);
  rec(t, 'logo', logoEl); rec(t, 'pts', ptsEl); rec(t, 'ptsLabel', ptsLabelEl); rec(t, 'cta', ctaEl);
  tf.cursor = { x: +curX.toFixed(2), y: +curY.toFixed(2), w: 40, h: 52, opacity: curOn };
  window.__tf = window.__tf || {};
  window.__tf[String(t.toFixed(3))] = { t: +t.toFixed(3), ...tf, camera: [+camera.position.x.toFixed(2), +camera.position.y.toFixed(2), +camera.position.z.toFixed(2)] };
}

window.DEMO = { width: W, height: H, fps: FPS, duration: DURATION };
window.renderAt = renderAt;
window.__counts = () => ({
  type: document.querySelectorAll('#type').length, card: document.querySelectorAll('#p-card').length,
  lab: document.querySelectorAll('#p-lab').length, close: document.querySelectorAll('#close').length,
  typeIframes: document.querySelectorAll('#type iframe').length,
  cardIframes: document.querySelectorAll('#p-card iframe').length,
  labIframes: document.querySelectorAll('#p-lab iframe').length,
});
window.__sceneAt = (t) => (t < S.s1[1] ? 1 : t < S.s3[0] ? 2 : t < S.s4[0] ? 3 : 4);
renderAt(0);
window.__ready = true;
