// Piloto v5 — componentes HTML/CSS reales + timeline de GSAP con seek(t) determinista + cámara 3D de Three.js.
// Nada de primitivas de canvas para las piezas: cada componente es DOM con su superficie, borde y sombras.
// pixelfx sigue aportando el arco del interruptor y la carga de la ampolleta, compuestos encima.
import * as THREE from 'three';
import { createFrame, clearFrame, createFx, composite } from '/labroot/refs/patch-gg_pixelfx/src/core/index.js';
import * as chargeUp from '/labroot/refs/patch-gg_pixelfx/src/fx/lightning/charge-up.js';
import * as sparkArc from '/labroot/refs/patch-gg_pixelfx/src/fx/lightning/spark-arc.js';
// helpers de curvas y ruido: los del repo de lemo, importados, no copias locales
import { clamp, seg, mulberry } from '/labroot/refs/lemomo-ai_lemo-opuscar/core/lib.js';

const W = 1080, H = 1920, FPS = 30, DURATION = 6;
const $ = (s) => document.querySelector(s);

const tokens = await (await fetch('./tokens.json')).json();
const bpm = await (await fetch('./bpm.json')).json();
const BPM = bpm.bpm, PHASE = bpm.phase ?? 0, B = 60 / BPM;
const b = (n) => PHASE + n * B;
const P = tokens.palette;
const hex = (k) => P[k].hex;
const root = document.documentElement.style;
for (const [k, v] of Object.entries(P)) root.setProperty('--c-' + k, v.hex);

const S = { s1: [0, 1.5], s2: [1.5, 3.5], s3: [3.5, 5.0], s4: [5.0, 6.0] };
const CLICK = b(5), GREEN = CLICK + 0.06, DIS = 3.18, SWITCH = b(7), LIGHT = b(8), PAN = 4.72, CTA_PULSE = b(10);

// ── Three.js: la cámara que mueve el film ─────────────────────────────────────
const camera = new THREE.PerspectiveCamera(50, W / H, 1, 8000);
const stageEl = $('#scene');
stageEl.style.transformOrigin = '50% 50%';
const _v = new THREE.Vector3(0, 0, 0);
function applyCamera(t) {
  const whip = Math.pow(seg(t, 1.02, 1.49), 2) * (1 - seg(t, 1.45, 1.8));
  const push = Math.pow(seg(t, 3.3, 3.6), 2) * (1 - seg(t, 4.4, 5.0));
  const pan = Math.pow(seg(t, PAN, 5.0), 2);
  camera.position.set(Math.sin(t * 1.7) * 6, -1450 * pan + Math.cos(t * 2.1) * 5, 2059 - 150 * whip - 90 * push);
  camera.lookAt(0, -1450 * pan, 0);
  camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  _v.set(0, 0, 0).project(camera);
  const s = (H / 2) / (Math.tan((camera.fov * Math.PI) / 360) * camera.position.z);
  stageEl.style.transform = `translate(${(_v.x * W / 2).toFixed(2)}px, ${(-_v.y * H / 2).toFixed(2)}px) scale(${s.toFixed(5)})`;
}

// ── piezas ────────────────────────────────────────────────────────────────────
const el = {
  l1: $('#l1'), l2: $('#l2'), l3: $('#l3'),
  frame: $('#frame'), q: $('#q'),
  rowA: $('#rowA'), rowB: $('#rowB'), rowC: $('#rowC'), rowD: $('#rowD'),
  fillB: $('#fillB'), cursor: $('#cursor'),
  switch: $('#switch'), bulb: $('#bulb'), battery: $('#battery'),
  lb1: $('#lb1'), lb2: $('#lb2'), lb3: $('#lb3'),
  el0: $('#el0'), el1: $('#el1'), el2: $('#el2'), el3: $('#el3'), el4: $('#el4'), el5: $('#el5'),
  logo: $('#logo'), pts: $('#pts'), ptsLabel: $('#ptsLabel'), cta: $('#cta'),
};
// títulos dentro del hook (líneas de texto sueltas, no en el HTML base)
const titleWrap = document.createElement('div');
titleWrap.id = 'title';
titleWrap.className = 'pc';
titleWrap.style.cssText = 'left:0;top:640px;width:1080px;text-align:center;font-family:PXTitle,PXBody,sans-serif;font-weight:900;line-height:.92;letter-spacing:-0.02em;color:var(--c-fg)';
titleWrap.innerHTML = '<div id="l1" style="font-size:186px">SUBE TU</div>' +
  '<div id="l2" style="font-size:186px;color:var(--c-cyan)">PUNTAJE</div>' +
  '<div id="l3" style="font-size:150px">JUGANDO</div>';
stageEl.appendChild(titleWrap);
el.l1 = $('#l1'); el.l2 = $('#l2'); el.l3 = $('#l3');

const fx = $('#fx'), fxg = fx.getContext('2d');

// ── línea de tiempo GSAP (seek determinista) ──────────────────────────────────
const tl = gsap.timeline({ paused: true });
const set = (k, v) => tl.set(el[k], v, 0);
const tween = (k, v, at, dur = 0.4, ease = 'power3.out') => tl.to(el[k], { ...v, duration: dur, ease }, at);
const tweenTo = (k, v, at, dur = 0.4, ease = 'power3.out') => tl.fromTo(el[k], v.from, { ...v.to, duration: dur, ease }, at);

// estado inicial
tl.set(titleWrap, { opacity: 1 }, 0);
tl.set(el.frame, { left: 430, top: 1180, width: 220, height: 14, borderRadius: 7, borderWidth: 14, backgroundColor: 'transparent', opacity: 1 }, 0);
tl.set([el.q], { opacity: 0, y: 24 }, 0);
tl.set([el.rowA, el.rowB, el.rowC, el.rowD], { opacity: 0, y: 150 }, 0);
tl.set(el.fillB, { width: 0, opacity: 0 }, 0);
tl.set(el.cursor, { x: 0, y: 0, opacity: 0, scaleX: 1, scaleY: 1, transformOrigin: '0% 0%' }, 0);
tl.set([el.switch, el.bulb, el.battery, el.lb1, el.lb2, el.lb3], { opacity: 0 }, 0);
tl.set(el.switch, { rotation: -0.72, transformOrigin: '6px 13px' }, 0);
tl.set([el.logo, el.pts, el.ptsLabel, el.cta], { opacity: 0 }, 0);

// escena 1: el gancho entra ya legible en el frame 0 (la entrada arranca antes de 0)
// el gancho ya es legible en el frame 0: la opacidad arranca en 1 y lo que se mueve es el asentado
tl.set([el.l1, el.l2, el.l3], { opacity: 1 }, 0);
tl.fromTo([el.l1, el.l2, el.l3], { y: 70, scale: 0.94 }, { y: 0, scale: 1, duration: 0.5, stagger: 0.04, ease: 'power3.out' }, 0);
tween('frame', { width: 220 }, 0.30, 0.28);
// la barra se estira y se convierte en el marco: morphing real de la caja
tween('frame', { left: 70, top: 520, width: 940, height: 820, borderRadius: 40, borderWidth: 4, duration: 0.86, ease: 'power2.inOut' }, 0.58);
// whip: la tipografía sale y la card ya está entrando
tl.to([titleWrap], { scale: 1.06, opacity: 0, duration: 0.46, ease: 'power2.in' }, 1.02);

// escena 2: la card
tween('q', { opacity: 1, y: 0 }, 1.40, 0.16);
['rowA', 'rowB', 'rowC', 'rowD'].forEach((k, i) => tween(k, { opacity: 1, y: 0 }, 1.56 + i * 0.07, 0.42, 'back.out(1.4)'));
tween('fillB', { width: '100%', opacity: 1 }, GREEN, 0.24, 'power2.out');
tl.set(el.fillB, { opacity: 0, width: 0 }, DIS + 0.02);
// el cursor viaja, presiona la B y se deforma
tween('cursor', { opacity: 1 }, 1.62, 0.12);
tl.to(el.cursor, { x: 220, y: -595, duration: CLICK - 1.62, ease: 'power2.inOut' }, 1.62);
tl.to(el.cursor, { scaleX: 1.35, scaleY: 0.62, duration: 0.06, ease: 'power2.out' }, CLICK);
tl.to(el.cursor, { scaleX: 1, scaleY: 1, duration: 0.22, ease: 'elastic.out(1,0.45)' }, CLICK + 0.06);

// desarme: cada fila se convierte en su cable (misma caja, otra geometría)
const WIRE = [
  { left: 246, top: 687, width: 588, height: 18, borderRadius: 9, rotation: 0 },
  { left: 825, top: 696, width: 18, height: 488, borderRadius: 9, rotation: 0 },
  { left: 246, top: 1175, width: 588, height: 18, borderRadius: 9, rotation: 0 },
  { left: 237, top: 696, width: 18, height: 488, borderRadius: 9, rotation: 0 },
];
['rowA', 'rowB', 'rowC', 'rowD'].forEach((k, i) => {
  tl.to(el[k], { ...WIRE[i], backgroundColor: hex('fg'), borderColor: hex('fg'), borderWidth: 0, paddingLeft: 0, duration: 0.32, ease: 'power2.inOut' }, DIS + i * 0.012);
});
tl.to(el.q, { opacity: 0, duration: 0.12 }, DIS);
['rowA', 'rowB', 'rowC', 'rowD'].forEach((k) => { tl.to(el[k].querySelectorAll('b, span'), { opacity: 0, duration: 0.10 }, DIS); tl.set(el[k].querySelectorAll('b, span'), { display: 'none' }, DIS + 0.13); });
tl.to(el.frame, { opacity: 0, duration: 0.18 }, 3.28);
tl.to(el.cursor, { opacity: 0, duration: 0.12 }, 3.24);

// escena 3: el circuito
tl.to([el.switch, el.bulb, el.battery], { opacity: 1, duration: 0.14 }, 3.34);
tl.to([el.lb1, el.lb2, el.lb3], { opacity: 1, duration: 0.16 }, 3.46);
tl.to(el.switch, { rotation: 0, duration: 0.5, ease: 'back.out(1.6)' }, SWITCH - 0.46);
tl.to(el.bulb.querySelectorAll('circle, path'), { stroke: hex('cyan'), duration: 0.3, ease: 'power2.out' }, LIGHT);
tl.to(el.bulb, { filter: `drop-shadow(0 0 34px ${hex('cyan')})`, duration: 0.3, ease: 'power2.out' }, LIGHT);
tl.to(el.bulb, { scale: 1.12, duration: 0.16, yoyo: true, repeat: 1, ease: 'power2.out' }, LIGHT);

// cierre: logo con su proporción real, contador que termina clavado en 1000
tl.to([el.logo, el.pts, el.ptsLabel, el.cta], { opacity: 1, duration: 0.18 }, 4.94);
const counter = { v: 0 };
tl.to(counter, {
  v: 1000, duration: 0.42, ease: 'power3.out', onUpdate: () => { el.pts.textContent = String(Math.round(counter.v)); },
}, 5.08);
tl.set(el.pts, { textContent: '1000' }, 5.52);
tl.to(el.cta, { scale: 1.09, duration: 0.14, yoyo: true, repeat: 1, ease: 'power2.out' }, CTA_PULSE);

// ── pixelfx encima ────────────────────────────────────────────────────────────
const fxArc = createFrame(124, 120, 62, 108);
const fxCharge = createFrame(272, 184, 124, 148);
const fxOut = { arc: new Uint8ClampedArray(124 * 120 * 4), charge: new Uint8ClampedArray(272 * 184 * 4) };
const fxc = document.createElement('canvas'), fxg2 = fxc.getContext('2d');
function blitFx(fr, out, w, h, inst, cx, cy, scale, alphaK = 1) {
  if (!inst) return;
  clearFrame(fr); inst.draw(fr, 'front'); composite(fr, out, null, 1);
  fxc.width = w; fxc.height = h;
  fxg2.putImageData(new ImageData(out, w, h), 0, 0);
  fxg.save();
  fxg.globalCompositeOperation = 'lighter'; fxg.globalAlpha = alphaK;
  fxg.translate(cx, cy); fxg.scale(scale, scale);
  fxg.drawImage(fxc, -w / 2, -h / 2);
  fxg.restore();
}
let instArc = null, instCharge = null;
// posición de una pieza en coordenadas del stage (1080x1920), ya con la cámara aplicada
const kScale = () => (document.getElementById('stage').getBoundingClientRect().width || W) / W;
const stageX = (n) => (n.getBoundingClientRect().left - document.getElementById('stage').getBoundingClientRect().left) / kScale();
const stageY = (n) => (n.getBoundingClientRect().top - document.getElementById('stage').getBoundingClientRect().top) / kScale();

// ── cámara: función del tiempo, determinista ──────────────────────────────────


// ── registro por frame para el probe ─────────────────────────────────────────
const tf = {};
function record(t) {
  const pieces = {};
  let count = 0;
  for (const [k, node] of Object.entries(el)) {
    if (!node) continue;
    const r = node.getBoundingClientRect();
    const cs = getComputedStyle(node);
    const op = parseFloat(cs.opacity);
    pieces[k] = { x: +r.x.toFixed(2), y: +r.y.toFixed(2), w: +r.width.toFixed(2), h: +r.height.toFixed(2), opacity: +op.toFixed(3), transform: cs.transform };
    if (op > 0.02) count++;
  }
  tf[String(t.toFixed(3))] = { t: +t.toFixed(3), pieces, count, iframes: document.querySelectorAll('iframe').length };
}

// recorrido por el perímetro del cable: 0 arriba-izq, sigue por arriba, derecha, abajo e izquierda
const WIRE_BOX = { x0: 246, y0: 696, x1: 834, y1: 1184 };
function posOnWire(u) {
  const w = WIRE_BOX.x1 - WIRE_BOX.x0, h = WIRE_BOX.y1 - WIRE_BOX.y0, per = 2 * (w + h);
  let d = ((u % 1) + 1) % 1 * per;
  if (d < w) return [WIRE_BOX.x0 + d, WIRE_BOX.y0];
  d -= w;
  if (d < h) return [WIRE_BOX.x1, WIRE_BOX.y0 + d];
  d -= h;
  if (d < w) return [WIRE_BOX.x1 - d, WIRE_BOX.y1];
  d -= w;
  return [WIRE_BOX.x0, WIRE_BOX.y1 - d];
}
const ELECTRONES = ['el0', 'el1', 'el2', 'el3', 'el4', 'el5'];
const E_ON = 3.52, E_OFF = LIGHT + 0.05;

function renderAt(t) {
  tl.seek(t, false);
  applyCamera(t);

  // electrones: viajan por el cable desde que se arma hasta que enciende
  const eOp = t < E_ON || t > E_OFF + 0.2 ? 0 : Math.min(1, (t - E_ON) / 0.12) * Math.min(1, (E_OFF + 0.2 - t) / 0.18);
  ELECTRONES.forEach((k, i) => {
    const node = el[k];
    if (!node) return;
    const u = t * 0.42 + i / ELECTRONES.length;
    const [x, y] = posOnWire(u);
    node.style.opacity = String(eOp);
    node.style.transform = `translate(${(x - 9).toFixed(2)}px, ${(y - 9).toFixed(2)}px)`;
  });

  // capa de efectos
  fxg.setTransform(1, 0, 0, 1, 0, 0);
  fxg.clearRect(0, 0, W, H);
  if (t >= SWITCH - 0.05 && t <= SWITCH + 1.2) {
    if (!instArc) instArc = createFx(sparkArc, { x: 0, y: 0, seed: 2 });
    instArc.update(1 / FPS);
    blitFx(fxArc, fxOut.arc, 124, 120, instArc, stageX(el.switch) + 52, stageY(el.switch) + 13, 1.7, 1);
  }
  if (t >= LIGHT - 0.05 && t <= LIGHT + 1.4) {
    if (!instCharge) instCharge = createFx(chargeUp, { x: 0, y: 0, seed: 4 });
    instCharge.update(1 / FPS);
    blitFx(fxCharge, fxOut.charge, 272, 184, instCharge, stageX(el.bulb) + 74, stageY(el.bulb) + 74, 2.1, 1);
  }
  // grano y viñeta (los únicos trazos de canvas que quedan: no son piezas)
  const rnd = mulberry(3000 + Math.round(t * FPS));
  fxg.fillStyle = hex('fg') + '08';
  for (let i = 0; i < 1600; i++) fxg.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), 3, 3);
  const vg = fxg.createRadialGradient(540, 960, 480, 540, 960, 1240);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.5)');
  fxg.fillStyle = vg; fxg.fillRect(0, 0, W, H);

  record(t);
}

window.__tl = tl; window.__gsap = () => gsap.version;
window.DEMO = { width: W, height: H, fps: FPS, duration: DURATION };
window.renderAt = (t) => { renderAt(t); window.__tf = tf; };
window.__sceneAt = (t) => (t < S.s1[1] ? 1 : t < S.s3[0] ? 2 : t < S.s4[0] ? 3 : 4);
window.__probe = {
  // ventanas donde cada pieza se mueve de verdad (lo que se mide); las pausas quedan fuera
  active: {
    l1: [0, 0.50], l2: [0.04, 0.50], l3: [0.08, 0.50],
    frame: [1.06, 1.40], q: [1.40, 1.82],
    rowA: [1.56, 2.03], rowB: [1.56, 2.03], rowC: [1.56, 2.03], rowD: [1.56, 2.03],
    fillB: [2.94, 3.18], cursor: [1.62, 3.00],
    bulb: [4.60, 4.92], switch: [3.54, 4.02], battery: [3.34, 3.50],
    el0: [3.60, 4.50], el1: [3.60, 4.50], el2: [3.60, 4.50], el3: [3.60, 4.50], el4: [3.60, 4.50], el5: [3.60, 4.50],
    lb1: [3.34, 3.50], lb2: [3.34, 3.50], lb3: [3.34, 3.50],
  },
  rest: {
    logo: [[5.04, 5.60, 'aparece y queda quieto, sin transformación']],
    ptsLabel: [[5.04, 5.60, 'aparece y queda quieto, sin transformación']],
    cta: [[5.04, 5.60, 'late en el box-shadow, no en la transformación']],
    pts: [[5.06, 6.0, 'el contador cambia de número, no de transformación; queda clavado en 1000']],
    q: [[2.00, 3.16, 'la pregunta se sostiene quieta para que se lea']],
    rowA: [[2.10, 3.16, 'las opciones se sostienen quietas para que se lean']],
    rowB: [[2.10, 3.16, 'las opciones se sostienen quietas para que se lean']],
    rowC: [[2.10, 3.16, 'las opciones se sostienen quietas para que se lean']],
    rowD: [[2.10, 3.16, 'las opciones se sostienen quietas para que se lean']],
    frame: [[1.45, 3.16, 'el marco se sostiene mientras se lee la card']],
  },
  scenes: [
    { t: 1.5, must: [['q', 0.9]], gone: [] },
    { t: 3.5, must: [['lb1', 0.01]], gone: ['q'] },
    { t: 5.0, must: [['logo', 0.12]], gone: [] },
  ],
};

// ajuste por tamaño de fuente: se mide el texto ya renderizado (DOM, fuente real cargada) y se baja el font-size
let probeFit = null;
function fitText(node, maxW, start) {
  const cs = getComputedStyle(node);
  const parts = (node.innerHTML || '').split(/<br\s*\/?>/i).map((x) => x.replace(/<[^>]+>/g, '')).filter(Boolean);
  const txt = parts.length ? parts.reduce((a, b) => (a.length >= b.length ? a : b)) : (node.textContent || '').trim();
  if (!probeFit) {
    probeFit = document.createElement('span');
    probeFit.style.cssText = 'position:absolute;left:-99999px;top:0;white-space:nowrap;visibility:hidden;padding:0;margin:0';
    document.body.appendChild(probeFit);
  }
  probeFit.style.fontFamily = cs.fontFamily;
  probeFit.style.fontWeight = cs.fontWeight;
  probeFit.style.letterSpacing = cs.letterSpacing;
  probeFit.textContent = txt;
  let size = start;
  for (let i = 0; i < 120; i++) {
    probeFit.style.fontSize = size + 'px';
    if (probeFit.getBoundingClientRect().width <= maxW || size <= 18) break;
    size -= 2;
  }
  node.style.fontSize = size + 'px';
  return size;
}
document.fonts.ready.then(() => {
  [['l1', 860, 200], ['l2', 860, 200], ['l3', 860, 180]].forEach(([id, w, s]) => fitText(document.getElementById(id), w, s));
  fitText(el.q, 800, 56);
  fitText(el.pts, 520, 130);
  renderAt(0);
  window.__ready = true;
});
