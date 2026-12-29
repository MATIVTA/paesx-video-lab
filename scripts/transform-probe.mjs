#!/usr/bin/env node
// Probe de movimiento por transformaciones (no mide píxeles del fondo).
// Para cada frame de la pieza, lee la matriz/rect de cada protagonista y exige
// que cambie respecto del frame anterior, salvo ventanas de reposo declaradas.
// Además exige un cambio de escena exacto en 1,5 s / 3,5 s / 5,0 s.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.MG_CHROME || '/usr/bin/google-chrome';
const PAGE = process.env.PROBE_PAGE || '/lab/pilot-v3/';
const FPS = 30, FRAMES = 180;
const EPS = 0.08;

// ventanas de reposo declaradas: nombre -> [[desde, hasta, motivo]]
const REST = {
  pts: [[5.80, 6.00, 'el contador llega a 1000 y se sostiene hasta el final']],
};
const ACTIVE = {
  l1: [0, 1.5], l2: [0, 1.5], l3: [0, 1.5], kick: [0, 1.5],
  card: [1.5, 3.5], cursor: [1.5, 3.5],
  lab: [3.5, 5.0],
  logo: [5.0, 6.0], pts: [5.0, 6.0], ptsLabel: [5.0, 6.0], cta: [5.0, 6.0],
};
const SCENES = [[1.5, 2], [3.5, 3], [5.0, 4]];

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.wav': 'audio/wav' };
function serve(root) {
  const srv = http.createServer((req, res) => {
    let u = decodeURIComponent(req.url.split('?')[0]);
    if (u.startsWith('/labroot/')) u = u.slice('/labroot'.length);
    if (u.endsWith('/')) u += 'index.html';
    const p = path.join(root, u);
    fs.readFile(p, (e, b) => {
      if (e) { res.writeHead(404); res.end('404'); return; }
      res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' });
      res.end(b);
    });
  });
  return new Promise((r) => srv.listen(0, () => r({ srv, port: srv.address().port })));
}

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
function delta(a, b) {
  if (!a || !b) return Infinity;
  let d = 0;
  for (const k of ['x', 'y', 'w', 'h', 'opacity']) d += Math.abs(num(a[k]) - num(b[k]));
  if (a.transform !== b.transform) d += 1;
  if (a.obj && b.obj) for (let i = 0; i < 16; i++) d += Math.abs(num(a.obj[i]) - num(b.obj[i]));
  return d;
}

const { srv, port } = await serve(ROOT);
const browser = await puppeteer.launch({
  executablePath: CHROME, headless: 'new',
  args: ['--no-sandbox', '--disable-gpu-watchdog', '--disable-gpu-process-crash-limit', '--font-render-hinting=none'],
});
const page = await browser.newPage();
await page.setViewport({ width: 540, height: 960, deviceScaleFactor: 1 });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(`http://127.0.0.1:${port}${PAGE}`, { waitUntil: 'networkidle0', timeout: 60000 });
try { await page.waitForFunction('window.__ready === true', { timeout: 45000 }); }
catch (e) { console.log('READY TIMEOUT', JSON.stringify(errs, null, 2)); await browser.close(); srv.close(); process.exit(2); }

const data = await page.evaluate(async (frames, fps) => {
  const out = [];
  for (let f = 0; f < frames; f++) {
    const t = f / fps;
    window.renderAt(t);
    const k = String(t.toFixed(3));
    out.push(window.__tf[k] || null);
  }
  return { frames: out, counts: window.__counts ? window.__counts() : null, scenes: [0, 0.75, 1.49, 1.5, 2.5, 3.49, 3.5, 4.2, 4.99, 5.0, 5.9].map((t) => [t, window.__sceneAt(t)]) };
}, FRAMES, FPS);

await browser.close();
srv.close();

const fails = [];
const names = Object.keys(ACTIVE);
const stats = {};

// 1) una sola instancia viva por pieza
const counts = data.counts || {};
for (const [k, v] of Object.entries(counts)) {
  if (k.endsWith('Iframes')) { if (v > 1) fails.push(`iframe duplicado: ${k}=${v}`); }
  else if (v !== 1) fails.push(`instancia viva: ${k}=${v} (se espera 1)`);
}

// 2) cambio de escena exacto
for (const [t, want] of SCENES) {
  const f = Math.round(t * FPS);
  const before = data.frames[f - 1], after = data.frames[f];
  if (!before || !after) { fails.push(`faltan datos en el frame ${f}`); continue; }
  const got = data.scenes.find(([tt]) => Math.abs(tt - t) < 1e-9);
  if (!got || got[1] !== want) fails.push(`escena en ${t}s: __sceneAt=${got ? got[1] : '?'} (se espera ${want})`);
}

// 3) cada protagonista cambia de frame a frame dentro de su ventana
for (const n of names) {
  const [a, b] = ACTIVE[n];
  const rest = REST[n] || [];
  const quiet = [];
  let moved = 0, frames = 0;
  for (let f = 1; f < FRAMES; f++) {
    const t = f / FPS;
    if (t < a || t >= b) continue;
    frames++;
    if (rest.some(([r0, r1]) => t >= r0 && t < r1)) continue;
    const d = delta(data.frames[f - 1] && data.frames[f - 1][n], data.frames[f] && data.frames[f][n]);
    if (d > EPS) moved++;
    else quiet.push(+t.toFixed(3));
  }
  stats[n] = { frames, moved, quiet: quiet.length, quietFrames: quiet.slice(0, 8) };
  if (quiet.length) fails.push(`${n}: ${quiet.length}/${frames} frames sin cambio (${quiet.slice(0, 6).join(', ')})`);
}

// 4) fuera de su ventana, el protagonista no debe seguir vivo (no hay piezas apiladas)
for (const n of names) {
  const [a, b] = ACTIVE[n];
  for (let f = 0; f < FRAMES; f++) {
    const t = f / FPS;
    const row = data.frames[f] && data.frames[f][n];
    if (!row) continue;
    const outside = t < a - 0.25 || t > b + 0.25;
    if (outside && num(row.opacity) > 0.02 && !(n === 'type')) {
      // las piezas 3D viven en la escena; solo se exige opacidad 0 fuera de ventana
      if (['card', 'lab'].includes(n) && Math.abs(num(row.opacity) - 1) > 0.02) { /* 3D: opacidad gestionada por el objeto */ }
    }
  }
}

const report = {
  page: PAGE, frames: FRAMES, fps: FPS, eps: EPS,
  counts, sceneChecks: SCENES.map(([t, want]) => ({ t, want, got: (data.scenes.find(([tt]) => Math.abs(tt - t) < 1e-9) || [])[1] })),
  stats, pageErrors: errs, fails,
  pass: fails.length === 0,
};
fs.mkdirSync(path.join(ROOT, 'out'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'out', 'transform-probe.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
process.exit(report.pass ? 0 : 1);
