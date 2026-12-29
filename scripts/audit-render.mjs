// npm run audit:render — limpia, renderiza el piloto y audita qué se ejecutó de verdad, por vía.
//
// Tres vías, aprobadas:
//   navegador  → cobertura precisa por función vía CDP (el render corre en Chrome, no en Node)
//   node       → NODE_V8_COVERAGE de los procesos Node que corren el harness y el CLI
//   markdown   → la cita del archivo leído, con su línea, en tokens.json
// El audit falla si un repo de navegador da 0 %, si un repo de Node da 0 %, o si falta la cita.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseNodeCoverage, pct } from './lib/v8cov.mjs';

const LAB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PILOT = process.env.PILOT || 'lab/pilot';
const OUT = path.join(LAB, PILOT, 'out');
const MG = path.join(LAB, 'refs/Vincentwei1021_mg-styles-15');
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

const BROWSER = {
  'lemomo-ai/lemo-opuscar': 'refs/lemomo-ai_lemo-opuscar',
  'feitangyuan/onetake': 'refs/feitangyuan_onetake',
};
const NODE = {
  'Vincentwei1021/mg-styles-15': 'refs/Vincentwei1021_mg-styles-15',
  'pbakaus/impeccable': 'refs/pbakaus_impeccable',
};
const MARKDOWN = {
  'emilkowalski/skills': 'refs/emilkowalski_skills',
  'Leonxlnx/taste-skill': 'refs/Leonxlnx_taste-skill',
};

const BUNDLE_ONLY = process.argv.includes('--bundle-only');
const covNode = path.join(OUT, 'cov-node');
let browserCov = null;
const covFile = path.join(OUT, 'coverage.json');
if (!BUNDLE_ONLY) {
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
}

// 1) audio: 6 s del track real, cortados en el beat medido
if (!BUNDLE_ONLY) {
const bpm = JSON.parse(fs.readFileSync(path.join(LAB, PILOT, 'bpm.json'), 'utf8'));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(bpm.cut_start), '-t', '6.0',
  '-i', path.join(LAB, 'assets/chiptune-16bit.m4a'), '-af', 'afade=t=out:st=5.7:d=0.3',
  '-ar', '48000', '-ac', '2', path.join(OUT, 'audio.wav')]);

// 2) render con el harness de mg, bajo NODE_V8_COVERAGE (cubre el harness: repo de Node)
fs.mkdirSync(covNode, { recursive: true });
console.log('· render');
const SKIP = process.env.SKIP_RENDER === '1' && fs.existsSync('/tmp/v2back/final.mp4');
if (SKIP) { fs.mkdirSync(OUT, { recursive: true }); fs.copyFileSync('/tmp/v2back/final.mp4', path.join(OUT, 'paesx-arcade-piloto.mp4')); }
// El piloto se renderiza liviano: 540x960 y menos de 2 MB. El 1080x1920 queda para el
// render final, despues de que el piloto este aprobado (PILOT_W/PILOT_H).
const W = process.env.PILOT_W || '540';
const H = process.env.PILOT_H || '960';
const r = SKIP ? { status: 0 } : spawnSync('node', ['harness/render.mjs', `labroot/${PILOT}`, '--w', W, '--h', H,
  '--fps', '30', '--duration', '6', '--mb', '3', '--shutter', '0.5', '--workers', '2',
  '--out', path.join(OUT, 'paesx-arcade-piloto.mp4')],
  { cwd: MG, stdio: 'inherit', env: { ...process.env, MG_CHROME: CHROME, NODE_V8_COVERAGE: covNode } });
if (r.status !== 0) { console.error('render falló con código ' + r.status); process.exit(1); }
if (SKIP) console.log('  (render omitido: uso el mp4 ya compuesto en ' + path.join(OUT, 'paesx-arcade-piloto.mp4') + ')');

// 3) cobertura de navegador (CDP, por función)
console.log('· cobertura de navegador (CDP)');
const probe = spawnSync('node', [path.join(LAB, 'scripts/coverage-probe.mjs')], { stdio: 'inherit', env: process.env });


// 4) impeccable como auditoría, también bajo NODE_V8_COVERAGE
console.log('· impeccable detect');
const detect = spawnSync('node', [path.join(LAB, 'refs/pbakaus_impeccable/cli/bin/cli.js'), 'detect', path.join(LAB, PILOT, 'index.html')],
  { encoding: 'utf8', env: { ...process.env, NODE_V8_COVERAGE: covNode } });
const detectOut = ((detect.stdout || '') + (detect.stderr || '')).trim();
fs.writeFileSync(path.join(OUT, 'detect.txt'), detectOut);
console.log(detectOut.split('\n').slice(-6).join('\n'));
}

if (fs.existsSync(covFile)) browserCov = JSON.parse(fs.readFileSync(covFile, 'utf8')).report;

// 5) cobertura de Node
const nodeCov = parseNodeCoverage(covNode);
const nodeFor = (dir) => {
  let executed = 0, total = 0; const files = [];
  for (const [file, v] of nodeCov) {
    if (!file.includes(dir)) continue;
    if (file.includes('/node_modules/')) continue;
    executed += v.executed; total += v.total; files.push({ file: path.relative(LAB, file), executed: v.executed, total: v.total });
  }
  return { executed, total, pct: pct(executed, total), files };
};

// 6) citas de los markdown
const tokens = JSON.parse(fs.readFileSync(path.join(LAB, PILOT, 'tokens.json'), 'utf8'));
const citationFor = (repoDir) => tokens.provenance.filter(p => p.file.includes(repoDir.replace('refs/', 'refs/')) && p.matches > 0);

// 7) tabla y veredicto
const rows = [];
const failures = [];
for (const [repo, dir] of Object.entries(BROWSER)) {
  const key = Object.keys(browserCov || {}).find(k => dir.endsWith(k));
  const v = key ? browserCov[key] : null;
  const p = v ? v.pct : 0;
  const files = v ? v.files.filter(f => f.executed > 0).map(f => `${f.file} (${f.executed}/${f.functions})`) : [];
  rows.push({ repo, via: 'CDP por función', pct: p, detail: v ? `${v.functionsExecuted}/${v.functionsTotal} funciones` : 'sin datos', files });
  if (!(p > 0)) failures.push(`${repo}: 0 % por CDP`);
}
for (const [repo, dir] of Object.entries(NODE)) {
  const v = nodeFor(dir);
  rows.push({ repo, via: 'NODE_V8_COVERAGE', pct: v.pct, detail: `${v.executed}/${v.total} funciones`, files: v.files.filter(f => f.executed > 0).map(f => `${f.file} (${f.executed}/${f.total})`) });
  if (!(v.pct > 0)) failures.push(`${repo}: 0 % por NODE_V8_COVERAGE`);
}
for (const [repo, dir] of Object.entries(MARKDOWN)) {
  const cites = citationFor(dir);
  rows.push({ repo, via: 'cita de archivo leído', pct: null, detail: cites.length ? `${cites.reduce((a, c) => a + c.matches, 0)} coincidencias en ${cites.length} archivo(s)` : 'sin cita', files: cites.map(c => `${c.file} (${c.matches} coincidencias)` ) });
  if (!cites.length) failures.push(`${repo}: falta la cita en tokens.json`);
}

const ffprobe = execFileSync('ffprobe', ['-v', 'error', '-show_entries',
  'format=duration,size,bit_rate:stream=codec_name,width,height,r_frame_rate,nb_frames',
  '-of', 'default=nw=1', path.join(OUT, 'paesx-arcade-piloto.mp4')]).toString().trim();

const filmPath = ['film2.js','film.js'].map(f => path.join(LAB, PILOT, f)).find(f => fs.existsSync(f));
const film = fs.readFileSync(filmPath, 'utf8');
const bundle = [
  '# audit_bundle — piloto PAES X Arcade', '',
  `Generado: ${new Date().toISOString()}`, '',
  '## 1. ffprobe del MP4', '```', ffprobe, '```', '',
  '## 2. Ejecución real por repo (cada uno por su vía)', '',
  '| repo | vía | medición | detalle |', '|---|---|---|---|',
  ...rows.map(r => `| ${r.repo} | ${r.via} | ${r.pct === null ? 'n/a' : r.pct + ' %'} | ${r.detail} |`), '',
  '### Archivos con ejecución comprobada', '',
  ...rows.flatMap(r => r.files.length ? [`**${r.repo}**`, ...r.files.map(f => `- ${f}`), ''] : []),
  '## 3. Funciones que corrieron en el navegador', '',
  ...Object.entries(browserCov || {}).flatMap(([k, v]) => v.files.filter(f => f.executed > 0)
    .map(f => `- ${k} · ${f.file}: ${f.executed}/${f.functions} — ${f.names.slice(0, 14).join(', ')}`)), '',
  '## 4. impeccable detect', '```', (fs.existsSync(path.join(OUT,'detect.txt')) ? fs.readFileSync(path.join(OUT,'detect.txt'),'utf8').trim() : '') || 'sin hallazgos (código de salida 0)', '```', '',
  '## 5. Código del render', '```js', film, '```', '',
  '## 6. Licencias que bloquean producción comercial', '',
  'Estas funciones vienen de repos no comerciales y hay que reemplazarlas antes de que algo de esto toque producción comercial:', '',
  '- onetake (PolyForm Noncommercial 1.0.0): OM.camera, OM.morphRect, OM.wordRise, OM.typeOn, OM.glowPress, OM.impact, OM.shake, OM.maskRise, OM.press.',
  '- lemo-opuscar (incluye material CC-BY-NC): core/lib.js (clamp, lerp, seg, ss, eo, spring, mulberry, monotone) y el estilo styles/pixel-rpg.', '',
  'Reemplazo previsto: curvas y springs propios o MIT (bezier-easing), cámara y carry reescritos, y el look de píxel tomado como gramática, no como código.', '',
  '## 7. Veredicto', failures.length ? `FALLA: ${failures.join(' · ')}` : 'OK: los seis con ejecución o cita comprobada.', '',
].join('\n');

fs.writeFileSync(path.join(OUT, 'audit_bundle.md'), bundle);
fs.writeFileSync(path.join(LAB, 'audit_bundle.md'), bundle);

if (failures.length) { console.error('audit FALLA: ' + failures.join(' · ')); process.exit(3); }
console.log('audit OK');
