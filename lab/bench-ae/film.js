// bench AE — NOVA. Tipografía cinética con máscaras, tarjeta de vidrio en Three.js y cierre de datos.
// Determinista: todo se posiciona con tl.seek(t) y las funciones de t; el cuadro N es siempre el mismo.
import * as THREE from 'three';

const W = 1080, H = 1920, FPS = 30, DURATION = 8;
const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const eOut = (x) => 1 - Math.pow(1 - x, 3);
const eInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

const tokens = await (await fetch('./tokens.json')).json();
const P = tokens.palette;
const hex = (k) => P[k].hex;
for (const [k, v] of Object.entries(P)) document.documentElement.style.setProperty('--c-' + k, v.hex);

const el = {
  w0: $('#w0'), w1: $('#w1'), w2: $('#w2'), w3: $('#w3'), w4: $('#w4'),
  m0: $('#m0'), m1: $('#m1'), m2: $('#m2'), m3: $('#m3'), m4: $('#m4'),
  panel: $('#panel'), tx: $('#tx'), txLabel: $('#txLabel'), txAmt: $('#txAmt'),
  chart: $('#chart'), total: $('#total'), totNum: $('#totNum'), totLabel: $('#totLabel'),
  brand: $('#brand'), cta: $('#cta'), ripple: $('#ripple'), wave: $('#wave'),
};
const bars = [...document.querySelectorAll('.bar')];

// ── Three.js: la tarjeta de vidrio ───────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, alpha: true });
renderer.setSize(W, H, false);
renderer.setPixelRatio(1);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, W / H, 1, 20000);
camera.position.set(0, 0, 3583);

// la cara de la tarjeta se dibuja en un canvas 2D y viaja como textura
const CW = 1440, CH = 904;
const cv = document.createElement('canvas'); cv.width = CW; cv.height = CH;
const c2 = cv.getContext('2d');
function drawCardFace() {
  c2.clearRect(0, 0, CW, CH);
  c2.fillStyle = 'rgba(255,255,255,0.92)';
  c2.font = '800 132px Ubuntu, sans-serif';
  c2.fillText('NOVA', 96, 196);
  c2.fillStyle = hex('violet');
  c2.beginPath(); c2.arc(96 + c2.measureText('NOVA').width + 30, 172, 17, 0, Math.PI * 2); c2.fill();
  // chip
  c2.strokeStyle = 'rgba(255,255,255,0.35)'; c2.lineWidth = 3;
  c2.beginPath(); c2.roundRect(96, 250, 132, 96, 16); c2.stroke();
  c2.beginPath(); c2.moveTo(96, 298); c2.lineTo(228, 298); c2.moveTo(162, 250); c2.lineTo(162, 346); c2.stroke();
  c2.fillStyle = 'rgba(255,255,255,0.80)';
  c2.font = '500 74px Ubuntu, sans-serif';
  c2.fillText('••••  ••••  ••••  4242', 96, 706);
  c2.fillStyle = 'rgba(255,255,255,0.55)';
  c2.font = '500 46px Ubuntu, sans-serif';
  c2.fillText('MATÍAS ARCE', 96, 800);
  c2.textAlign = 'right';
  c2.fillText('NOVA BLACK', CW - 96, 790);
  c2.textAlign = 'left';
}
drawCardFace();
const tex = new THREE.CanvasTexture(cv);
tex.colorSpace = THREE.SRGBColorSpace;

const mat = new THREE.ShaderMaterial({
  transparent: true,
  uniforms: {
    uTex: { value: tex }, uSweep: { value: -1.5 }, uOpacity: { value: 0 }, uGlow: { value: 0.55 },
    uSize: { value: new THREE.Vector2(720, 452) }, uRadius: { value: 44 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    precision highp float;
    uniform sampler2D uTex; uniform float uSweep, uOpacity, uGlow, uRadius; uniform vec2 uSize;
    varying vec2 vUv;
    void main(){
      vec2 p = (vUv - 0.5) * uSize;
      vec2 q = abs(p) - (uSize * 0.5 - vec2(uRadius));
      float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
      float inside = smoothstep(1.2, -1.2, d);
      vec3 base = mix(vec3(0.030,0.033,0.048), vec3(0.115,0.125,0.165), pow(vUv.y, 0.75));
      base += vec3(0.10,0.06,0.18) * smoothstep(0.55, 0.0, vUv.y) * 0.5;
      vec4 tx = texture2D(uTex, vUv);
      base = mix(base, tx.rgb, tx.a);
      // borde iluminado
      float edge = smoothstep(4.0, 0.0, abs(d));
      base += vec3(0.42,0.48,0.66) * edge * uGlow;
      // reflejo que cruza la superficie
      float band = exp(-pow((vUv.x * 0.85 + vUv.y * 0.35 - uSweep) / 0.085, 2.0));
      base += vec3(1.0) * band * 0.85 * inside;
      // brillo especular arriba
      base += vec3(0.18) * smoothstep(0.55, 1.0, vUv.y) * inside;
      gl_FragColor = vec4(base, inside * uOpacity);
    }`,
});
const card = new THREE.Mesh(new THREE.PlaneGeometry(720, 452), mat);
scene.add(card);

// ── timeline ────────────────────────────────────────────────────────────────
const tl = gsap.timeline({ paused: true });
tl.set([el.ripple, el.wave, el.tx, el.total, el.brand, el.cta], { opacity: 0 }, 0);
tl.set(el.panel, { height: 0, opacity: 0 }, 0);
tl.set(el.chart, { opacity: 0 }, 0);

const words = ['w0', 'w1', 'w2', 'w3', 'w4'];
words.forEach((k, i) => {
  const node = el[k];
  tl.fromTo(node, { yPercent: 52, filter: 'blur(18px)', opacity: 0.001 },
    { yPercent: 0, filter: 'blur(0px)', opacity: 1, duration: 0.62, ease: 'power4.out' }, 0.10 + i * 0.13);
});
// las palabras se van y la tarjeta toma su lugar
tl.to(['#m0', '#m1', '#m2', '#m3', '#m4'], { scale: 0.74, opacity: 0, transformOrigin: '0% 50%', duration: 0.5, ease: 'power2.inOut' }, 1.78);

// toque
tl.fromTo(el.ripple, { scale: 0.2, opacity: 0.95 }, { scale: 1.9, opacity: 0, duration: 0.55, ease: 'power2.out', immediateRender: false }, 3.34);
// pago aprobado
tl.fromTo(el.tx, { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.42, ease: 'power3.out', immediateRender: false }, 3.70);
tl.fromTo(el.wave, { scale: 0.35, opacity: 0.85 }, { scale: 2.3, opacity: 0, duration: 0.75, ease: 'power2.out', immediateRender: false }, 3.74);
// la tarjeta se expande en panel
tl.to(el.panel, { height: 740, opacity: 1, duration: 0.8, ease: 'power3.inOut' }, 4.45);
tl.to(el.tx, { y: -190, duration: 0.8, ease: 'power3.inOut' }, 4.45);
tl.to(el.total, { opacity: 1, duration: 0.4 }, 4.80);
tl.to(el.chart, { opacity: 1, duration: 0.4 }, 5.20);
tl.to(el.panel, { top: 700, duration: 0.8, ease: 'power3.inOut' }, 4.45);

// barras con inercia
const BAR_TARGETS = [0.42, 0.62, 0.35, 0.78, 0.55, 0.92];
bars.forEach((b, i) => {
  tl.to(b, { height: BAR_TARGETS[i] * 250, duration: 0.95, ease: 'elastic.out(1, 0.55)' }, 5.32 + i * 0.09);
});
// contador fluido
const counter = { v: 0 };
tl.to(counter, { v: 1240000, duration: 1.55, ease: 'power2.out', onUpdate: () => { el.totNum.textContent = fmt(counter.v); } }, 5.42);

// cierre
tl.to([el.panel, el.chart, el.total, el.tx], { opacity: 0, duration: 0.42, ease: 'power2.in' }, 6.96);
tl.fromTo(el.brand, { opacity: 0, y: 40, filter: 'blur(10px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.6, ease: 'power3.out', immediateRender: false }, 7.16);
tl.fromTo(el.cta, { opacity: 0, y: 34 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out', immediateRender: false }, 7.42);
tl.to(el.cta, { scale: 1.04, duration: 0.22, yoyo: true, repeat: 1, ease: 'power2.inOut' }, 7.78);

function fmt(v) { return Math.round(v).toLocaleString('es-CL'); }

// ── render ──────────────────────────────────────────────────────────────────
function cardPose(t) {
  // entra girando y se asienta; después se achica al expandirse en panel
  const rIn = eOut(seg(t, 1.86, 3.05));
  const ry = -0.46 * (1 - rIn), rx = 0.24 * (1 - rIn);
  const pop = seg(t, 1.80, 2.30);
  const op = pop * (1 - seg(t, 6.96, 7.24));
  const expand = eInOut(seg(t, 4.45, 5.25));
  const scale = (0.88 + 0.12 * pop) * (1 - 0.22 * expand);
  const y = 800 - 320 * expand;      // sube mientras el panel crece
  const z = -160 * expand;
  return { ry, rx, scale, op, y, z };
}

function renderAt(t) {
  tl.seek(t, false);
  const pose = cardPose(t);
  card.rotation.y = pose.ry;
  card.rotation.x = pose.rx;
  card.scale.setScalar(pose.scale);
  // 1080x1920 con 1 unidad = 1 px en z=0: y positivo hacia arriba
  card.position.set(405 - 540, 960 - pose.y, pose.z);
  mat.uniforms.uOpacity.value = pose.op;
  mat.uniforms.uSweep.value = -0.4 + 1.9 * (eInOut(seg(t, 2.30, 3.30)) + eInOut(seg(t, 3.70, 4.20)) * 0.7);
  mat.uniforms.uGlow.value = 0.55 + 0.45 * Math.exp(-Math.pow((t - 3.75) / 0.22, 2));
  renderer.render(scene, camera);
  record(t);
}

// ── registro por frame para el probe ─────────────────────────────────────────
const tf = {};
const SAFE_IDS = ['w0', 'w1', 'w2', 'w3', 'w4', 'tx', 'totNum', 'brand', 'cta'];
const stageEl = $('#stage');
function record(t) {
  const sr = stageEl.getBoundingClientRect();
  const k = sr.width / W;
  const pieces = {}; let count = 0;
  const box = (node) => {
    const r = node.getBoundingClientRect();
    return { x: +((r.left - sr.left) / k).toFixed(1), y: +((r.top - sr.top) / k).toFixed(1), w: +(r.width / k).toFixed(1), h: +(r.height / k).toFixed(1) };
  };
  for (const [id, node] of Object.entries(el)) {
    if (!node) continue;
    const op = parseFloat(getComputedStyle(node).opacity);
    const b = box(node);
    pieces[id] = { ...b, opacity: +op.toFixed(3) };
    if (op > 0.02) count++;
  }
  pieces.card = { ...box($('#gl')), opacity: +mat.uniforms.uOpacity.value.toFixed(3) };
  if (pieces.card.opacity > 0.02) count++;
  const safe = SAFE_IDS.map((id) => ({ id, ...box(el[id]), opacity: +parseFloat(getComputedStyle(el[id]).opacity).toFixed(3) }))
    .filter((s) => s.opacity > 0.05);
  tf[String(t.toFixed(3))] = { t: +t.toFixed(3), pieces, count, safe, iframes: document.querySelectorAll('iframe').length };
}

window.__tl = tl; window.renderAt = (t) => { renderAt(t); window.__tf = tf; };
window.DEMO = { width: W, height: H, fps: FPS, duration: DURATION };
window.__safeArea = { x0: 0, x1: Math.round(W * (1 - tokens.safe.right)), y0: Math.round(H * tokens.safe.top), y1: Math.round(H * (1 - tokens.safe.bottom)) };
window.__probe = {
  active: {
    w0: [0.10, 0.72], w1: [0.23, 0.85], w2: [0.36, 0.98], w3: [0.49, 1.11], w4: [0.62, 1.24],
    ripple: [3.34, 3.88], wave: [3.74, 4.48],
    tx: [3.70, 4.12], panel: [4.45, 5.25], total: [4.80, 5.20],
    brand: [7.16, 7.76], cta: [7.42, 8.0],
  },
  rest: {
    panel: [[5.30, 6.95, 'el panel se sostiene mientras crecen las barras']],
    total: [[5.30, 6.95, 'el saldo se sostiene mientras corre el contador']],
  },
  scenes: [
    { t: 2.2, must: [['card', 0.9]], gone: ['w4'] },
    { t: 5.2, must: [['panel', 0.9]], gone: [] },
    { t: 7.0, must: [['brand', 0.02]], gone: ['panel'] },
  ],
};

document.fonts.ready.then(() => {
  drawCardFace(); tex.needsUpdate = true;
  renderAt(0);
  window.__ready = true;
});
