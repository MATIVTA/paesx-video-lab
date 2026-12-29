#!/usr/bin/env node
// Probe de movimiento por transformaciones (no mide píxeles del fondo).
// Por frame: cuenta las piezas vivas y lee la matriz/rect de cada protagonista; falla si alguna no
// cambia respecto del frame anterior (salvo ventanas de reposo declaradas). Falla también si hay
// cualquier <iframe> en el DOM del film. Exige cambio de escena exacto en 1,5 / 3,5 / 5,0 s.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.MG_CHROME || '/usr/bin/google-chrome';
const PAGE = process.env.PROBE_PAGE || '/lab/pilot-v4/';
const FPS = 30, FRAMES = 180;
const EPS = 0.08;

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
catch (e) { console.log('READY TIMEOUT', JSON.stringify(errs)); await browser.close(); srv.close(); process.exit(2); }

const data = await page.evaluate(async (frames, fps) => {
  const out = [];
  let iframesMax = 0, iframeSnap = null;
  for (let f = 0; f < frames; f++) {
    const t = f / fps;
    window.renderAt(t);
    const k = String(t.toFixed(3));
    out.push(window.__tf[k] || null);
    const n = document.querySelectorAll('iframe').length;
    if (n > iframesMax) { iframesMax = n; iframeSnap = document.querySelectorAll('iframe').length; }
  }
  return { frames: out, iframesMax, iframeSnap, probe: window.__probe || null, totalIframes: document.querySelectorAll('iframe').length };
}, FRAMES, FPS);

await browser.close();
srv.close();

const P = data.probe || { active: {}, rest: {}, scenes: [] };
const fails = [];
const stats = {};

if (data.iframesMax > 0 || data.totalIframes > 0) fails.push(`hay ${Math.max(data.iframesMax, data.totalIframes)} iframe(s) en el DOM del film`);

// conteo de piezas por frame
const counts = data.frames.map((f) => (f ? f.count : 0));
const byScene = P.scenes.length ? P.scenes.map((sc) => {
  const f = Math.round(sc.t * FPS);
  return { desde: sc.t, piezas: counts[f] };
}) : [];
if (counts.some((c) => c < 1)) fails.push('algún frame no tiene ninguna pieza viva');
const alive = (fr, n) => !!(fr && fr.pieces && fr.pieces[n] && fr.pieces[n].opacity > 0.02);
const op = (fr, n) => (fr && fr.pieces && fr.pieces[n] ? fr.pieces[n].opacity : 0);
for (const sc of P.scenes) {
  const f = Math.round(sc.t * FPS);
  if (!data.frames[f - 1] || !data.frames[f]) { fails.push(`faltan datos en el frame ${f}`); continue; }
  for (const [n, min] of sc.must) {
    if (op(data.frames[f], n) < min) fails.push(`corte en ${sc.t}s (frame ${f}): «${n}» no llegó a ${min} (op=${op(data.frames[f], n)})`);
  }
  for (const n of sc.gone) {
    if (alive(data.frames[f], n)) fails.push(`corte en ${sc.t}s (frame ${f}): «${n}» sigue viva`);
  }
}

// cada protagonista cambia de frame a frame dentro de su ventana
for (const [n, [a, b]] of Object.entries(P.active)) {
  const rest = (P.rest && P.rest[n]) || [];
  const quiet = [];
  let moved = 0, frames = 0;
  for (let f = 1; f < FRAMES; f++) {
    const t = f / FPS;
    if (t < a || t >= b) continue;
    frames++;
    if (rest.some(([r0, r1]) => t >= r0 && t < r1)) continue;
    const row = data.frames[f], prev = data.frames[f - 1];
    const d = delta(prev && prev.pieces && prev.pieces[n], row && row.pieces && row.pieces[n]);
    if (d > EPS) moved++; else quiet.push(+t.toFixed(3));
  }
  stats[n] = { frames, moved, quiet: quiet.length, quietFrames: quiet.slice(0, 8) };
  if (quiet.length) fails.push(`${n}: ${quiet.length}/${frames} frames sin cambio (${quiet.slice(0, 6).join(', ')})`);
}

const report = {
  page: PAGE, frames: FRAMES, fps: FPS, eps: EPS,
  iframes: { max: data.iframesMax, total: data.totalIframes },
  pieces: { min: Math.min(...counts), max: Math.max(...counts), porEscena: byScene, serie: counts },
  stats, pageErrors: errs, fails,
  pass: fails.length === 0,
};
fs.mkdirSync(path.join(ROOT, 'out'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'out', 'transform-probe.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
process.exit(report.pass ? 0 : 1);
