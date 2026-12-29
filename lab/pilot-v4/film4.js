// Piloto v4 — cada pieza se construye y se anima por dentro. Cero iframes, cero pantallas ya hechas.
// Barra naranja que se estira y se morphea en el marco de la pregunta; opciones escalonadas; el cursor
// presiona la B con deformación; las filas se desarman en los cables del circuito; el interruptor cierra,
// los electrones viajan por el cable (pixelfx) y la ampolleta enciende con destello (pixelfx charge-up).
import { clamp, seg, eo, ei, spring, mulberry } from '/labroot/refs/lemomo-ai_lemo-opuscar/core/lib.js';
import { createFrame, clearFrame, createFx, composite } from '/labroot/refs/patch-gg_pixelfx/src/core/index.js';
import * as chargeUp from '/labroot/refs/patch-gg_pixelfx/src/fx/lightning/charge-up.js';
import * as sparkArc from '/labroot/refs/patch-gg_pixelfx/src/fx/lightning/spark-arc.js';

const W = 1080, H = 1920, FPS = 30, DURATION = 6;
const $ = (s) => document.querySelector(s);
const lerp = (a, b, t) => a + (b - a) * t;
const eiq = (u) => u * u;

const tokens = await (await fetch('./tokens.json')).json();
// opus-motion-library: su tabla real de transiciones fija la duración del whip zoom
const opusTx = await (await fetch('/labroot/refs/GovinduSasanka_opus-motion-library/transitions.json')).json();
const WHIP_D = (opusTx.zoom ?? 14) / 30;
const bpm = await (await fetch('./bpm.json')).json();
const BPM = bpm.bpm, PHASE = bpm.phase ?? 0, B = 60 / BPM;
const b = (n) => PHASE + n * B;
const P = tokens.palette;
const hex = (k) => P[k].hex;
const rgb = (k) => { const h = hex(k).replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
const alpha = (k, a) => { const [r, g, bl] = rgb(k); return `rgba(${r},${g},${bl},${a})`; };
const root = document.documentElement.style;
for (const [k, v] of Object.entries(P)) root.setProperty('--c-' + k, v.hex);

const S = { s1: [0, 1.5], s2: [1.5, 3.5], s3: [3.5, 5.0], s4: [5.0, 6.0] };
const CLICK = b(5), GREEN = CLICK + 0.06, DIS = 3.18, SWITCH = b(7), LIGHT = b(8), PAN = 4.72, CTA_PULSE = b(10);

const cv = $('#film'), ctx = cv.getContext('2d');
const logo = new Image();
logo.src = '/labroot/assets/logo-paesx-arcade.svg';
await logo.decode().catch(() => {});

// ── pixelfx: dos efectos reales del repo, compuestos sobre el canvas ──────────
const fxCharge = createFrame(272, 184, 124, 148);
const fxArc = createFrame(124, 120, 62, 108);
const fxOut = { charge: new Uint8ClampedArray(272 * 184 * 4), arc: new Uint8ClampedArray(124 * 120 * 4) };
const fxCanvas = document.createElement('canvas');
const fxG = fxCanvas.getContext('2d');
function blitFx(fr, out, w, h, fx, cx, cy, scale, rot = 0, alphaK = 1) {
  if (!fx) return;
  clearFrame(fr);
  fx.draw(fr, 'front');
  composite(fr, out, null, 1);
  fxCanvas.width = w; fxCanvas.height = h;
  const img = new ImageData(out, w, h);
  fxG.putImageData(img, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alphaK;
  ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(scale, scale);
  ctx.drawImage(fxCanvas, -w / 2, -h / 2);
  ctx.restore();
}
let fxc = null, fxa = null;

// ── geometría de las piezas, calculada por frame y usada también por el probe ─
const tf = {};
const wob = (t, i) => Math.sin(t * (1.7 + i * 0.31) + i) * 1.0;

function rr(x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad); ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad); ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

// recorrido del circuito para los electrones (perímetro, en orden)
const LOOP = [[246, 696], [834, 696], [834, 1184], [246, 1184]];
function loopAt(s) {
  s = ((s % 1) + 1) % 1;
  const segs = [];
  let total = 0;
  for (let i = 0; i < 4; i++) {
    const a = LOOP[i], b2 = LOOP[(i + 1) % 4];
    const d = Math.hypot(b2[0] - a[0], b2[1] - a[1]);
    segs.push({ a, b: b2, d }); total += d;
  }
  let x = s * total;
  for (const sg of segs) {
    if (x <= sg.d) { const k = x / sg.d; return [lerp(sg.a[0], sg.b[0], k), lerp(sg.a[1], sg.b[1], k)]; }
    x -= sg.d;
  }
  return LOOP[0];
}

function renderAt(t) {
  const f = Math.round(t * FPS);
  const cardDy = 2.6 * Math.sin(t * 2.3);
  const cardDx = 2.2 * Math.sin(t * 1.7 + 1);   // la card flota: ninguna pieza queda clavada mientras se lee
  const pc = {};              // piezas de este frame: geometría + opacidad
  const put = (n, x, y, w, h, opacity, extra = {}) => { pc[n] = { x: +x.toFixed(2), y: +y.toFixed(2), w: +w.toFixed(2), h: +h.toFixed(2), opacity: +opacity.toFixed(3), ...extra }; };

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = hex('bg'); ctx.fillRect(0, 0, W, H);

  // ── escena 1: gancho tipográfico ────────────────────────────────────────────
  const lines = [['SUBE TU', 186], ['PUNTAJE', 186], ['JUGANDO', 150]];
  const SAFE_W = 1080 - 2 * 48;
  const maxSc = lines.map(([txt, size]) => {
    ctx.save(); ctx.font = `900 ${size}px system-ui, "Helvetica Neue", sans-serif`;
    const w = ctx.measureText(txt).width; ctx.restore();
    return Math.min(2.4, SAFE_W / Math.max(1, w));
  });
  const whip = ei(seg(t, 1.02, 1.02 + WHIP_D));
  const whipA = 1 - clamp(seg(t, 1.10, 1.48), 0, 1);
  const baseY = [700, 850, 1000];
  lines.forEach(([txt, size], i) => {
    const k = clamp(spring(t + 0.05 - i * 0.04, 6, 0.5), 0, 1.2);
    const y = baseY[i] + (1 - k) * 150 + wob(t, i);
    const sc = Math.min(maxSc[i], (0.86 + 0.14 * k) * (1 + 2.0 * whip)) * (1 + 0.006 * Math.sin(t * 9.3 + i));
    const a = clamp(k * 1.6 + 0.85, 0, 1) * whipA;
    put('l' + (i + 1), 540 - 400 * sc, y - 150 * sc, 800 * sc, 300 * sc, a, { size, sc: +sc.toFixed(3) });
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(540, y + 60); ctx.scale(sc, sc);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `900 ${size}px system-ui, "Helvetica Neue", sans-serif`;
    ctx.fillStyle = i === 1 ? hex('cyan') : hex('fg');
    ctx.fillText(txt, 0, 0);
    ctx.restore();
  });

  // barra naranja → marco de la pregunta (morphing de geometría, no fade)
  const grow = eo(seg(t, 0.30, 0.58));
  const m = eo(seg(t, 0.58, 1.44));
  const bx = lerp(540 - 110 * grow, 70, m);
  const by = lerp(1180, 520, m);
  const bw = lerp(220 * grow, 940, m);
  const bh = lerp(14, 820, m);
  const br = lerp(7, 40, m);
  const barA = m < 0.98 ? 1 : 1 - clamp(seg(t, 1.44, 1.50), 0, 1);
  put('bar', bx, by, bw, bh, barA * clamp(grow * 2, 0, 1), { m: +m.toFixed(3) });
  if (barA > 0.01) {
    ctx.save();
    ctx.globalAlpha = barA;
    const thick = Math.max(3, 14 * (1 - m));
    if (m < 0.55) { ctx.fillStyle = hex('orange'); rr(bx, by, bw, Math.max(bh, thick), br); ctx.fill(); }
    ctx.strokeStyle = hex('orange'); ctx.lineWidth = thick;
    rr(bx + thick / 2, by + thick / 2, Math.max(0, bw - thick), Math.max(0, bh - thick), br); ctx.stroke();
    ctx.restore();
  }

  // marco de la pregunta (la barra ya es el marco: este trazo lo fija cuando llega)
  const frameIn = clamp(seg(t, 1.42, 1.52), 0, 1) * (1 - clamp(seg(t, 3.28, 3.46), 0, 1));
  if (frameIn > 0.01) {
    ctx.save();
    ctx.globalAlpha = frameIn;
    ctx.fillStyle = alpha('fg', 0.09); rr(70 + cardDx, 520 + cardDy, 940, 820, 40); ctx.fill();
    ctx.globalAlpha = frameIn * 0.9;
    ctx.strokeStyle = alpha('cyan', 0.55); ctx.lineWidth = 4;
    rr(70 + cardDx, 520 + cardDy, 940, 820, 40); ctx.stroke();
    ctx.restore();
    put('qframe', 70 + cardDx, 520 + cardDy, 940, 820, frameIn);
  }

  // ── escena 2: la card ──────────────────────────────────────────────────────
  const rv = eo(seg(t, 1.46, 1.90));
  const qA = clamp(seg(t, 1.40, 1.50), 0, 1) * (1 - clamp(seg(t, 3.18, 3.34), 0, 1));
  if (qA > 0.01) {
    ctx.save();
    ctx.globalAlpha = qA;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '800 52px system-ui, "Helvetica Neue", sans-serif';
    ctx.fillStyle = hex('fg');
    ctx.fillText('Si f(x) = 2x² − 3x + 1,', 122 + cardDx, 622 + cardDy);
    ctx.fillStyle = hex('cyan');
    ctx.fillText('¿cuánto vale f(2)?', 122 + cardDx, 684 + cardDy);
    ctx.restore();
  }
  put('qtext', 120 + cardDx, 590 + cardDy, 840, 130, qA);

  const pan = ei(seg(t, PAN, 5.0));
  const fadeClose = clamp(seg(t, 5.0, 5.12), 0, 1);
  const circuitT = () => { ctx.translate(540, 960); ctx.scale(1 + 0.12 * pan, 1 + 0.12 * pan); ctx.translate(-540, -960 - 1500 * pan); };
  const OPTS = [['A', '1'], ['B', '3'], ['C', '4'], ['D', '5']];
  const d = eo(seg(t, DIS, 3.50));
  const WIRE = [[246, 690, 588, 12, 6], [828, 696, 12, 488, 6], [246, 1178, 588, 12, 6], [240, 696, 12, 488, 6]];
  // cada fila es una cápsula: ancho, grosor y ángulo se morphan a los del cable
  const WIREC = [{ cx: 540, cy: 696, len: 588, ang: 0 }, { cx: 834, cy: 940, len: 488, ang: Math.PI / 2 },
                 { cx: 540, cy: 1184, len: 588, ang: 0 }, { cx: 246, cy: 940, len: 488, ang: Math.PI / 2 }];
  OPTS.forEach(([k, v], i) => {
    const kin = clamp(spring(t - (1.56 + i * 0.07), 11, 0.5), 0, 1.1);
    const oy = (1 - kin) * 150;
    const c0 = { cx: 540 + cardDx, cy: 730 + i * 130 + 55 + oy + cardDy, len: 840, ang: 0 };
    const c1 = WIREC[i];
    const cx = lerp(c0.cx, c1.cx, d), cy = lerp(c0.cy, c1.cy, d);
    const len = lerp(c0.len, c1.len, d), th = lerp(110, 18, d), ang = lerp(c0.ang, c1.ang, d), rad = lerp(22, 6, d);
    const bw = Math.abs(Math.cos(ang)) * len + Math.abs(Math.sin(ang)) * th;
    const bh = Math.abs(Math.sin(ang)) * len + Math.abs(Math.cos(ang)) * th;
    const oa = clamp(kin * 1.5, 0, 1) * (d > 0.5 ? 1 - fadeClose : 1);
    put('opt' + k, cx - bw / 2, cy - bh / 2, bw, bh, oa, { d: +d.toFixed(3) });
    if (oa < 0.01) return;
    ctx.save();
    if (d > 0.5) circuitT();
    ctx.translate(cx, cy); ctx.rotate(ang);
    if (d < 0.995) {
      ctx.globalAlpha = oa * (1 - d);
      ctx.fillStyle = alpha('fg', 0.06); rr(-len / 2, -th / 2, len, th, rad); ctx.fill();
      ctx.strokeStyle = alpha('fg', 0.22); ctx.lineWidth = 3; ctx.stroke();
    }
    if (d > 0.005) {
      ctx.globalAlpha = oa * d;
      ctx.fillStyle = hex('fg'); rr(-len / 2, -th / 2, len, th, rad); ctx.fill();
    }
    ctx.restore();
  });

  // relleno verde de la B (wipe) con brillo en movimiento
  const gk = eo(seg(t, GREEN, GREEN + 0.24));
  const gA = clamp(seg(t, GREEN, GREEN + 0.05), 0, 1) * (1 - clamp(seg(t, 3.30, 3.46), 0, 1));
  if (gA > 0.01 && d < 0.6) {
    const gx = 120 + cardDx, gy = 860 + cardDy + 4 * Math.sin(t * 9), gw = 840 * gk;
    ctx.save(); ctx.globalAlpha = gA;
    ctx.fillStyle = hex('success'); rr(gx, gy, Math.max(1, gw), 110, 22); ctx.fill();
    ctx.restore();
    put('greenB', gx, gy, Math.max(1, gw), 110, gA, { g: +gk.toFixed(3) });
  } else put('greenB', 120, 860, Math.max(1, 840 * gk), 110, 0);

  // etiquetas de las opciones (solo mientras son card)
  if (d < 0.6) {
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '800 46px system-ui, sans-serif';
    OPTS.forEach(([k, v], i) => {
      const kin = clamp(spring(t - (1.56 + i * 0.07), 11, 0.5), 0, 1.1);
      const oa = clamp(kin * 1.5, 0, 1) * (1 - d) * (1 - clamp(seg(t, 3.18, 3.30), 0, 1));
      if (oa < 0.01) return;
      const y = 730 + i * 130 + (1 - kin) * 150 + cardDy;
      const x = 160 + cardDx;
      const onGreen = i === 1 && gk > 0.5;
      ctx.globalAlpha = oa;
      ctx.fillStyle = onGreen ? hex('bg') : alpha('fg', 0.75);
      ctx.fillText(k, x, y + 56);
      ctx.fillStyle = onGreen ? hex('bg') : hex('fg');
      ctx.fillText(v, x + 72, y + 56);
    });
    ctx.restore();
  }

  // cursor con deformación al presionar
  const ck = eo(seg(t, 1.92, CLICK));
  const cx = lerp(300, 508, ck) + 8 * Math.sin(t * 13.1);
  const cy = lerp(1520, 915, ck) + 6 * Math.sin(t * 11.7);
  const sq = t >= CLICK ? Math.exp(-(t - CLICK) * 16) : 0;
  const cA = clamp(seg(t, 1.62, 1.74), 0, 1) * (1 - clamp(seg(t, 3.24, 3.36), 0, 1));
  put('cursor', cx - 24, cy - 30, 48, 62, cA, { sq: +sq.toFixed(3) });
  if (cA > 0.01) {
    ctx.save();
    ctx.globalAlpha = cA;
    ctx.translate(cx, cy);
    ctx.scale(1 + 0.4 * sq, 1 - 0.4 * sq);
    ctx.fillStyle = hex('fg');
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(34, 46); ctx.lineTo(12, 48); ctx.closePath(); ctx.fill();
    ctx.restore();
    if (t > CLICK) {
      const rip = seg(t, CLICK, CLICK + 0.40);
      if (rip > 0 && rip < 1) {
        ctx.save();
        ctx.globalAlpha = (1 - rip) * cA; ctx.strokeStyle = hex('success'); ctx.lineWidth = 10;
        ctx.beginPath(); ctx.arc(cx, cy, 18 + 150 * eo(rip), 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }
  }

  // ── escena 3: circuito ─────────────────────────────────────────────────────
  const sceneA = clamp(seg(t, 3.34, 3.50), 0, 1) * (1 - fadeClose);
  if (sceneA > 0.01) {
    ctx.save();
    ctx.globalAlpha = sceneA;
    circuitT();
    // cables (los que ya llegaron desde las filas)
    ctx.fillStyle = hex('fg');
    for (const w of WIREC) {
      ctx.save(); ctx.translate(w.cx, w.cy); ctx.rotate(w.ang);
      if (w.ang === 0 && w.cy === 696) { rr(-w.len / 2, -9, 254, 18, 9); ctx.fill(); rr(90, -9, w.len / 2 - 90, 18, 9); ctx.fill(); }
      else { rr(-w.len / 2, -9, w.len, 18, 9); ctx.fill(); }
      ctx.restore();
    }
    // etiquetas de las piezas del circuito
    const labA = clamp(seg(t, 3.46, 3.58), 0, 1);
    put('labels', 300, 600 + 2 * Math.sin(t * 1.9), 480, 680, sceneA * labA, { transform: 'd ' + (2 * Math.sin(t * 1.9)).toFixed(3) });
    ctx.save();
    ctx.globalAlpha = sceneA * labA;
    ctx.font = '700 34px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = alpha('fg', 0.55);
    ctx.fillText('interruptor', 540, 622 + 2 * Math.sin(t * 1.9));
    ctx.fillText('ampolleta', 834, 1052 + 2 * Math.sin(t * 2.2));
    ctx.fillText('batería', 540, 1258 + 2 * Math.sin(t * 2.5));
    ctx.restore();
    // ampolleta
    const lit = eo(seg(t, LIGHT, LIGHT + 0.16));
    const br = 74 + 2.4 * Math.sin(t * 7.3) + 1.4 * Math.sin(t * 12.7) + 10 * lit;
    put('bulb', 834 - br, 940 - br, br * 2, br * 2, sceneA, { lit: +lit.toFixed(3) });
    ctx.save();
    ctx.strokeStyle = lit > 0.4 ? hex('cyan') : hex('fg'); ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(834, 940, br, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(834 - br * 0.55, 940 - br * 0.55); ctx.lineTo(834 + br * 0.55, 940 + br * 0.55);
    ctx.moveTo(834 + br * 0.55, 940 - br * 0.55); ctx.lineTo(834 - br * 0.55, 940 + br * 0.55); ctx.stroke();
    if (lit > 0.01) {
      const g = ctx.createRadialGradient(834, 940, 20, 834, 940, 520 * lit + 60);
      g.addColorStop(0, alpha('cyan', 0.55 * lit)); g.addColorStop(1, alpha('cyan', 0));
      ctx.fillStyle = g; ctx.fillRect(834 - 600, 940 - 600, 1200, 1200);
    }
    ctx.restore();
    // batería
    ctx.fillStyle = hex('fg');
    ctx.fillRect(520, 1170, 12, 40); ctx.fillRect(544, 1178, 12, 24);
    // interruptor: palanca sobre el cable de arriba
    const sk = clamp(spring(t - (SWITCH - 0.46), 4.5, 0.62), 0, 1);
    const ang = lerp(-0.72, 0, sk) + 0.025 * Math.sin(t * 9.1);
    const px = 500, py = 696;
    put('switch', px - 30, py - 60, 120, 80, sceneA, { ang: +ang.toFixed(3), transform: 'rot ' + ang.toFixed(4) });
    ctx.save();
    ctx.translate(px, py); ctx.rotate(ang);
    ctx.fillStyle = sk > 0.55 ? hex('cyan') : hex('fg');
    rr(0, -7, 96, 14, 7); ctx.fill();
    ctx.restore();
    ctx.beginPath(); ctx.arc(px, py, 11, 0, Math.PI * 2); ctx.fillStyle = hex('fg'); ctx.fill();
    ctx.beginPath(); ctx.arc(px + 96, py, 11, 0, Math.PI * 2); ctx.fill();
    // electrones viajando por el cable (después del cierre del interruptor)
    if (t > 3.44) {
      const run = seg(t, 3.46, LIGHT);
      const n = 9;
      let ex = 0, ey = 0, eA = 0;
      for (let i = 0; i < n; i++) {
        const s = (t - 3.44) * 0.34 + i / n;
        const [x, y] = loopAt(s);
        const pulse = 0.55 + 0.45 * Math.sin(t * 18 + i * 1.7);
        ctx.save();
        ctx.globalAlpha = sceneA * (0.8 + 0.2 * run) * pulse;
        ctx.fillStyle = hex('cyan');
        ctx.beginPath(); ctx.arc(x, y, 13 + 5 * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        if (i === 0) { ex = x; ey = y; eA = (0.45 + 0.55 * run) * pulse; }
      }
      put('electron', ex - 12, ey - 12, 24, 24, sceneA * eA);
    } else put('electron', 0, 0, 1, 1, 0);

    // pixelfx: arco eléctrico en el interruptor al cerrarse, carga en la ampolleta al encender
    if (t >= SWITCH - 0.05 && t <= SWITCH + 1.2) {
      if (!fxa) fxa = createFx(sparkArc, { x: 0, y: 0, seed: 2 });
      fxa.update(1 / FPS);
      blitFx(fxArc, fxOut.arc, 124, 120, fxa, px + 50, py + 40, 1.6, 0, sceneA);
    }
    if (t >= LIGHT - 0.05 && t <= LIGHT + 1.4) {
      if (!fxc) fxc = createFx(chargeUp, { x: 0, y: 0, seed: 4 });
      fxc.update(1 / FPS);
      blitFx(fxCharge, fxOut.charge, 272, 184, fxc, 834, 940, 2.1, 0, sceneA);
    }
    ctx.restore();
  }

  // ── escena 4: remate ───────────────────────────────────────────────────────
  const closeK = clamp(spring(t - (S.s4[0] - 0.06), 8, 0.5), 0, 1);
  const cA2 = clamp(closeK * 1.5, 0, 1);
  const drift = 3 * Math.sin(t * 2.1);
  if (cA2 > 0.01) {
    ctx.save();
    ctx.globalAlpha = cA2;
    const dy = (1 - closeK) * 320 + 2.5 * Math.sin(t * 1.7) + 1.2 * Math.sin(t * 3.3);
    ctx.translate(540 + drift, 0); ctx.rotate(0.004 * Math.sin(t * 2.3));
    const lw = 760 * (0.94 + 0.06 * closeK) * (1 + 0.0025 * Math.sin(t * 7.9));
    put('logo', 540 - lw / 2, 640 + dy, lw, lw * 0.22, cA2);
    if (logo.complete && logo.naturalWidth) ctx.drawImage(logo, -lw / 2, 640 + dy, lw, lw * 0.22);
    const countK = seg(t, S.s4[0] + 0.08, 5.72);
    const over = Math.sin(Math.PI * Math.min(1, countK * 1.15)) * 60;
    const pts = Math.round(1000 * eo(countK) + over);
    const ps = 1 + 0.16 * Math.exp(-Math.max(0, t - 5.72) * 12) * (t > 5.7 ? 1 : 0) + 0.004 * Math.sin(t * 3.1);
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.translate(0, 930 + dy); ctx.scale(ps, ps);
    ctx.font = '900 120px system-ui, sans-serif'; ctx.fillStyle = hex('cyan');
    ctx.fillText(String(pts), 0, 0);
    ctx.restore();
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 40px system-ui, sans-serif'; ctx.fillStyle = alpha('fg', 0.6);
    ctx.fillText('PUNTOS', 0, 1022 + dy + 2.5 * Math.sin(t * 1.7 + 1));
    ctx.restore();
    put('pts', 540 + drift - 240, 930 + dy - 70, 480, 140, cA2, { v: pts });
    // CTA
    const pulse = Math.exp(-Math.max(0, t - CTA_PULSE) * 6) * (t >= CTA_PULSE ? 1 : 0);
    const cs = 1 + 0.09 * pulse + 0.012 * Math.sin(t * 5.2);
    const cw = 600 * cs, ch = 132 * cs, cxp = 0, cyp = 1200 + dy;
    ctx.save();
    ctx.translate(cxp, cyp);
    ctx.fillStyle = hex('orange'); rr(-cw / 2, -ch / 2, cw, ch, 20); ctx.fill();
    ctx.fillStyle = hex('bg');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 58px system-ui, sans-serif';
    ctx.fillText('JUEGA AHORA', 0, 4);
    if (pulse > 0.01) {
      ctx.strokeStyle = alpha('orange', 0.85 * pulse); ctx.lineWidth = 10;
      rr(-cw / 2 - 26 * pulse, -ch / 2 - 22 * pulse, cw + 52 * pulse, ch + 44 * pulse, 26); ctx.stroke();
    }
    ctx.restore();
    put('cta', 540 + drift + cxp - cw / 2, cyp - ch / 2, cw, ch, cA2, { p: +pulse.toFixed(3) });
    ctx.restore();
  }

  // ── FX de pantalla: golpes de beat, grano y viñeta ─────────────────────────
  let flash = 0;
  for (let n = 0; n <= Math.floor(DURATION / B); n++) { const dd = t - b(n); if (dd >= 0) flash += Math.exp(-dd * 15); }
  if (flash > 0.01) { ctx.fillStyle = alpha('cyan', Math.min(0.18, 0.055 * flash)); ctx.fillRect(0, 0, W, H); }
  const rnd = mulberry(3000 + f);
  ctx.fillStyle = alpha('fg', 0.03);
  for (let i = 0; i < 2400; i++) ctx.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), 3, 3);
  const vg = ctx.createRadialGradient(540, 960, 460, 540, 960, 1240);
  vg.addColorStop(0, alpha('bg', 0)); vg.addColorStop(1, alpha('bg', 0.55));
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

  // ── registro para el probe: piezas y sus matrices ──────────────────────────
  let count = 0;
  for (const v of Object.values(pc)) if (v.opacity > 0.02) count++;
  tf[String(t.toFixed(3))] = { t: +t.toFixed(3), pieces: pc, count, iframes: document.querySelectorAll('iframe').length };
}

window.DEMO = { width: W, height: H, fps: FPS, duration: DURATION };
window.renderAt = (t) => { renderAt(t); window.__tf = tf; };
window.__sceneAt = (t) => (t < S.s1[1] ? 1 : t < S.s3[0] ? 2 : t < S.s4[0] ? 3 : 4);
// ventanas de cada protagonista y reposos declarados, para el probe
window.__probe = {
  active: {
    l1: [0, 1.5], l2: [0, 1.5], l3: [0, 1.5], bar: [0.32, 1.50],
    qframe: [1.42, 3.46], qtext: [1.40, 3.34], optA: [1.56, 3.50], optB: [1.63, 3.50], optC: [1.70, 3.50], optD: [1.77, 3.50],
    greenB: [2.94, 3.30], cursor: [1.62, 3.36],
    bulb: [3.34, 5.12], switch: [3.48, 5.12], electron: [3.46, 5.12], labels: [3.50, 5.12],
    logo: [4.94, 6.0], pts: [5.0, 6.0], cta: [5.0, 6.0],
  },
  rest: {
    pts: [[5.80, 6.0, 'el contador llega a 1000 y se sostiene']],
    qframe: [[1.95, 3.18, 'la card se sostiene quieta para que se lea']],
    qtext: [[1.95, 3.18, 'el texto se sostiene quieto para que se lea']],
    optA: [[1.95, 3.18, 'las opciones se sostienen quietas para que se lean']],
    optB: [[1.95, 3.18, 'las opciones se sostienen quietas para que se lean']],
    optC: [[1.95, 3.18, 'las opciones se sostienen quietas para que se lean']],
    optD: [[1.95, 3.18, 'las opciones se sostienen quietas para que se lean']],
  },
  scenes: [
    { t: 1.5, must: [['qtext', 0.9]], gone: ['l1', 'l2', 'l3'] },
    { t: 3.5, must: [['labels', 0.01]], gone: ['qtext'] },
    { t: 5.0, must: [['logo', 0.12]], gone: [] },
  ],
};
renderAt(0);
window.__ready = true;
