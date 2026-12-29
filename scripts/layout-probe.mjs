// Vuelca el layout real del piloto v2 en los tiempos de muestra: rects de las
// cuatro piezas, de la fila marcada y del anillo verde, medidos en la pagina.
// Uso: node scripts/layout-probe.mjs [t1,t2,...] [--json salida.json]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const LAB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MG = path.join(LAB, 'refs/Vincentwei1021_mg-styles-15');
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const PILOT = process.env.PILOT || 'lab/pilot-v2';
const args = process.argv.slice(2);
const allFrames = args.includes('--all');
const times = allFrames ? Array.from({ length: 180 }, (_, i) => i / 30) : (args.find((a) => /^[\d.,]+$/.test(a)) || '0.20,1.20,2.20,3.20,4.40,5.70').split(',').map(Number);
const outIdx = args.indexOf('--json');
const outFile = outIdx >= 0 ? args[outIdx + 1] : null;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.css': 'text/css', '.m4a': 'audio/mp4', '.woff2': 'font/woff2' };

function serve() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p.startsWith('/labroot/')) p = path.join(LAB, p.slice('/labroot'.length));
    else p = path.join(MG, p);
    if (p.endsWith('/')) p += 'index.html';
    fs.readFile(p, (err, buf) => {
      if (err) { res.writeHead(404); res.end('404'); return; }
      res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' });
      res.end(buf);
    });
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

const server = await serve();
const port = server.address().port;
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error('[pageerror]', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.error('[console]', m.text()); });
await page.goto(`http://127.0.0.1:${port}/labroot/${PILOT}/`, { waitUntil: 'networkidle0' });
await page.waitForFunction('window.__ready === true', { timeout: 8000 }).catch(() => console.error('no __ready'));

const rows = [];
for (const t of times) {
  const data = await page.evaluate((tt) => {
    window.renderAt(tt);
    const R = (e) => { const r = e.getBoundingClientRect(); return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) }; };
    const piece = (id) => { const e = document.getElementById(id); const r = R(e); r.opacity = +getComputedStyle(e).opacity; return r; };
    const out = { t: tt, hud: piece('hud'), card: piece('card'), lab: piece('lab'), cta: piece('cta') };
    const cardDoc = document.getElementById('card').querySelector('iframe').contentDocument;
    const cand = [...cardDoc.querySelectorAll('*')].filter((e) => /^\s*[ABCD]\b/.test((e.textContent || '').trim()) && e.children.length <= 3);
    out.rows = cand.map((e) => ({ text: (e.textContent || '').trim().slice(0, 24), ...R(e) }));
    out.marked = window.__marked || null;
    out.ring = window.__target || null;
    out.row = window.__row || null;
    out.instances = {};
    for (const id of ['hud', 'card', 'lab', 'cta']) {
      const el = document.getElementById(id);
      const live = [...el.querySelectorAll('iframe, canvas')].filter((e) => +getComputedStyle(e).opacity > 0 && e.getBoundingClientRect().width > 0).length;
      out.instances[id] = { iframes: el.querySelectorAll('iframe').length, vivos: live, opacidad: +getComputedStyle(el).opacity };
    }
    return out;
  }, t);
  // las filas viven dentro del iframe: se pasan a coordenadas de escena
  const cardEl = await page.evaluate(() => { const c = document.getElementById('card'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, scale: +(r.width / c.offsetWidth).toFixed(4), zoom: 1 }; });
  const sc = 1.795;
  data.rowsScene = (data.rows || []).map((r) => ({ text: r.text, x: +(cardEl.x + r.x * sc).toFixed(1), y: +(cardEl.y + r.y * sc).toFixed(1), w: +(r.w * sc).toFixed(1), h: +(r.h * sc).toFixed(1) }));
  rows.push(data);
}
await browser.close();
server.close();
const json = JSON.stringify(rows, null, 2);
if (outFile) fs.writeFileSync(outFile, json);
console.log(json);
