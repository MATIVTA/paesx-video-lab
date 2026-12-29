#!/usr/bin/env node
// Probe de márgenes seguros: por frame devuelve la caja de cada texto y cada botón y falla si alguna
// entra en la zona reservada de TikTok/Reels (15 % arriba, 25 % abajo, 25 % a la derecha).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.MG_CHROME || '/usr/bin/google-chrome';
const PAGE = process.env.PROBE_PAGE || '/lab/bench-ae/';
const FPS = 30, FRAMES = 240;

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ttf': 'font/ttf', '.wav': 'audio/wav' };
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

const { srv, port } = await serve(ROOT);
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new',
  // El runner de CI no tiene GPU: WebGL va por SwiftShader (software, CPU). Con
  // --use-angle=gl-egl el contexto WebGL no se crea y la pagina nunca queda lista.
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--disable-gpu-process-crash-limit', '--font-render-hinting=none', '--mute-audio'] });
const page = await browser.newPage();
await page.setViewport({ width: 540, height: 960, deviceScaleFactor: 1 });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(`http://127.0.0.1:${port}${PAGE}`, { waitUntil: 'networkidle0', timeout: 60000 });
try { await page.waitForFunction('window.__ready === true', { timeout: 45000 }); }
catch (e) { console.log(JSON.stringify({ pass: false, fails: ['la página no quedó lista: ' + errs.join(' | ')] })); await browser.close(); srv.close(); process.exit(2); }

const data = await page.evaluate(async (frames, fps) => {
  const out = [];
  for (let f = 0; f < frames; f++) {
    const t = f / fps;
    window.renderAt(t);
    out.push(window.__tf[String(t.toFixed(3))] || null);
  }
  return { frames: out, area: window.__safeArea, probe: window.__probe || null,
           iframes: document.querySelectorAll('iframe').length, canvas: document.querySelectorAll('canvas').length };
}, FRAMES, FPS);
await browser.close();
srv.close();

const A = data.area;
const fails = [];
const seen = {};
let worst = null;
for (let f = 0; f < FRAMES; f++) {
  const fr = data.frames[f];
  if (!fr) { fails.push(`frame ${f} sin registro`); continue; }
  for (const s of fr.safe) {
    seen[s.id] = (seen[s.id] || 0) + 1;
    const outX = Math.max(0, A.x0 - s.x, (s.x + s.w) - A.x1);
    const outY = Math.max(0, A.y0 - s.y, (s.y + s.h) - A.y1);
    if (outX > 0.5 || outY > 0.5) {
      fails.push(`${s.id} en ${(f / FPS).toFixed(2)}s se sale del área segura: x ${s.x}..${(s.x + s.w).toFixed(1)} y ${s.y}..${(s.y + s.h).toFixed(1)} (máx x ${A.x1}, y ${A.y0}..${A.y1})`);
      const over = Math.max(outX, outY);
      if (!worst || over > worst.over) worst = { id: s.id, t: +(f / FPS).toFixed(2), over: +over.toFixed(1) };
    }
  }
  if (fr.iframes > 0) fails.push(`frame ${f}: hay iframe`);
}
const counts = data.frames.map((f) => (f ? f.count : 0));
if (counts.some((c) => c < 1)) fails.push('algún frame no tiene ninguna pieza viva');

const boxes = {};
for (const [id, n] of Object.entries(seen)) {
  const all = data.frames.flatMap((fr) => (fr ? fr.safe.filter((s) => s.id === id) : []));
  boxes[id] = {
    frames: n,
    x: [Math.min(...all.map((b) => b.x)), Math.max(...all.map((b) => b.x + b.w))].map((v) => +v.toFixed(1)),
    y: [Math.min(...all.map((b) => b.y)), Math.max(...all.map((b) => b.y + b.h))].map((v) => +v.toFixed(1)),
  };
}

const report = {
  page: PAGE, frames: FRAMES, fps: FPS, safeArea: A,
  rule: 'x 0..' + A.x1 + ', y ' + A.y0 + '..' + A.y1 + ' libres de texto y botones',
  iframes: data.iframes, canvases: data.canvas,
  pieces: { min: Math.min(...counts), max: Math.max(...counts) },
  boxes, worst, pass: fails.length === 0, fails: fails.slice(0, 20), failCount: fails.length,
};
console.log(JSON.stringify(report, null, 1));
process.exit(report.pass ? 0 : 1);
