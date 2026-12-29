// Cobertura REAL del render: Chrome DevTools Protocol, precisión por función.
// NODE_V8_COVERAGE no sirve acá: el render corre en Chrome headless, no en Node.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const LAB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = path.join(LAB, 'refs/Vincentwei1021_mg-styles-15');   // igual que el harness: sirve desde el repo de mg
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const OUT = process.env.COV_OUT ? path.resolve(process.env.COV_OUT) : path.join(LAB, 'lab/pilot-v3/out/coverage.json');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.wav': 'audio/wav', '.css': 'text/css' };

const srv = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end('404'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(p).pipe(res);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true,
  args: ['--use-gl=angle', '--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--disable-gpu-process-crash-limit', '--js-flags=--max-old-space-size=4096', '--hide-scrollbars', '--font-render-hinting=none', '--mute-audio'] });
const page = await browser.newPage();
page.on('error', e => console.error('PAGE CRASH: ' + e.message));
page.on('pageerror', e => console.error('PAGE ERROR: ' + e.message));
await page.setViewport({ width: 540, height: 960, deviceScaleFactor: 1 });
await page.coverage.startJSCoverage({ resetOnNavigation: false, reportAnonymousScripts: false, includeRawScriptCoverage: true });
await page.goto(`http://127.0.0.1:${port}/labroot/${process.env.PILOT || 'lab/pilot-v3'}/index.html`, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('window.__ready === true', { timeout: 120000, polling: 100 });
for (let f = 0; f < 180; f += 3) { try { await page.evaluate((t) => window.renderAt(t), f / 30); } catch (e) { console.error('frame ' + f + ': ' + e.message); break; } }
const cov = await page.coverage.stopJSCoverage();
await browser.close(); srv.close();

const repos = {
  'lemomo-ai_lemo-opuscar': /\/refs\/lemomo-ai_lemo-opuscar\//,
  'feitangyuan_onetake': /\/refs\/feitangyuan_onetake\//,
  'patch-gg_pixelfx': /\/refs\/patch-gg_pixelfx\//,
  'Vincentwei1021_mg-styles-15': /\/refs\/Vincentwei1021_mg-styles-15\//,
  'emilkowalski_skills': /\/refs\/emilkowalski_skills\//,
  'Leonxlnx_taste-skill': /\/refs\/Leonxlnx_taste-skill\//,
  'pbakaus_impeccable': /\/refs\/pbakaus_impeccable\//,
  'lab': /\/lab\//,
};
const report = {};
for (const [name] of Object.entries(repos)) report[name] = { files: [], functionsExecuted: 0, functionsTotal: 0, pct: 0 };

for (const e of cov) {
  const url = e.url;
  const repo = Object.keys(repos).find(k => repos[k].test(url));
  if (!repo) continue;
  const raw = e.rawScriptCoverage || e;
  const fns = (raw.functions || []).map(f => ({ name: f.functionName || '(anónima)', count: (f.ranges || []).reduce((a, r) => a + r.count, 0) }));
  const executed = fns.filter(f => f.count > 0);
  const r = report[repo];
  r.functionsTotal += fns.length;
  r.functionsExecuted += executed.length;
  r.files.push({ file: url.replace(/^http:\/\/127\.0\.0\.1:\d+\//, ''), functions: fns.length,
    executed: executed.length, names: [...new Set(executed.map(f => f.name))].slice(0, 40) });
}
for (const r of Object.values(report)) r.pct = r.functionsTotal ? +(100 * r.functionsExecuted / r.functionsTotal).toFixed(1) : 0;

fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), method: 'Chrome DevTools Protocol · Profiler.takePreciseCoverage (por función, 180 frames)', report }, null, 1));
for (const [k, v] of Object.entries(report)) {
  console.log(`${k}: ${v.pct}%  (${v.functionsExecuted}/${v.functionsTotal} funciones, ${v.files.length} archivos)`);
  for (const f of v.files) if (f.executed) console.log(`   ${f.file}  ${f.executed}/${f.functions}`);
}
// el veredicto por vía lo da audit-render.mjs; acá solo se reporta
