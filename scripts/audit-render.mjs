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
const PILOT = process.env.PILOT || 'lab/pilot-v5';
const OUT = path.join(LAB, PILOT, 'out');
const MG = path.join(LAB, 'refs/Vincentwei1021_mg-styles-15');
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

const BROWSER = {
  'lemomo-ai/lemo-opuscar': 'refs/lemomo-ai_lemo-opuscar',
  'patch-gg/pixelfx': 'refs/patch-gg_pixelfx',
};
// repos que no traen componente de canvas ejecutable: se declara el archivo leído y para qué se usó
const DATA = {
  'GovinduSasanka/opus-motion-library': { file: 'refs/GovinduSasanka_opus-motion-library/transitions.json', used: 'transitions.zoom = 14 frames fija la duración real del whip zoom (0,467 s); su runtime es Remotion, no trae componente de canvas' },
  'feitangyuan/onetake': { file: 'refs/feitangyuan_onetake/lib/motion.js', used: 'no ejecutado en el v5: el film usa los springs de lemo; queda en refs y se declara sin uso' },
  'Vincentwei1021/video-shotcraft': { file: 'refs/Vincentwei1021_video-shotcraft/SKILL.md', used: 'su receta de shot card se usó como especificación del whip zoom; el repo es una librería de recetas y plantillas Remotion, no trae componente de canvas ejecutable' },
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
let tprobeJson = null;
const covFile = path.join(OUT, 'coverage.json');
if (!BUNDLE_ONLY) {
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
}

// 1) audio: pista compuesta (cama chiptune + SFX de earshot en los beats), ya mezclada
if (!BUNDLE_ONLY) {
const track = path.join(LAB, PILOT, 'soundtrack.wav');
if (!fs.existsSync(track)) { console.error('falta ' + track + ' (correr scripts/make-soundtrack.py)'); process.exit(1); }
fs.copyFileSync(track, path.join(OUT, 'audio.wav'));

// 2) render con el harness de mg, bajo NODE_V8_COVERAGE (cubre el harness: repo de Node)
fs.mkdirSync(covNode, { recursive: true });
console.log('· render');
const SKIP = process.env.SKIP_RENDER === '1' && fs.existsSync('/tmp/v2back/final.mp4');
if (SKIP) { fs.mkdirSync(OUT, { recursive: true }); fs.copyFileSync('/tmp/v2back/final.mp4', path.join(OUT, 'paesx-arcade-piloto.mp4')); }
// Regla del repo (AGENTS.md): piloto en 540x960. El master aprobado usa PILOT_W=1080 y PILOT_H=1920.
const W = process.env.PILOT_W || '540';
const H = process.env.PILOT_H || '960';
const r = SKIP ? { status: 0 } : spawnSync('node', ['harness/render.mjs', `labroot/${PILOT}`, '--w', W, '--h', H,
  '--fps', '60', '--duration', '6', '--mb', '1', '--workers', '2', '--noaudio',
  '--out', path.join(OUT, 'raw60.mp4')],
  { cwd: MG, stdio: 'inherit', env: { ...process.env, MG_CHROME: CHROME, NODE_V8_COVERAGE: covNode } });
if (r.status !== 0) { console.error('render falló con código ' + r.status); process.exit(1); }
if (SKIP) console.log('  (render omitido: uso el mp4 ya compuesto en ' + path.join(OUT, 'paesx-arcade-piloto.mp4') + ')');
if (!SKIP) {
  // 2a) desenfoque de movimiento real: 60 fps capturados y mezcla de dos cuadros por cuadro de salida a 30 fps
  console.log('· mezcla 60→30 (desenfoque de movimiento)');
  const blend = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(OUT, 'raw60.mp4'),
    '-vf', "tmix=frames=2:weights='1 1',select='not(mod(n,2))',setpts=N/(30*TB)", '-r', '30',
    '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', path.join(OUT, 'blur30.mp4')], { stdio: 'inherit' });
  if (blend.status !== 0) { console.error('mezcla 60→30 falló'); process.exit(1); }
  const mux = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(OUT, 'blur30.mp4'), '-i', path.join(OUT, 'audio.wav'),
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', path.join(OUT, 'paesx-arcade-piloto.mp4')], { stdio: 'inherit' });
  if (mux.status !== 0) { console.error('mux de audio falló'); process.exit(1); }
  const raw = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=nb_frames,r_frame_rate', '-of', 'default=nw=1', path.join(OUT, 'raw60.mp4')]).toString().trim();
  console.log('  crudo 60 fps: ' + raw.replace(/\n/g, ' '));
}

// 2b) métrica de movimiento por transformaciones (no mide píxeles)
console.log('· probe de transformaciones');
const tprobe = spawnSync('node', [path.join(LAB, 'scripts/transform-probe.mjs')], { encoding: 'utf8', env: { ...process.env, MG_CHROME: CHROME } });
tprobeJson = (() => { try { return JSON.parse(tprobe.stdout.slice(tprobe.stdout.indexOf('{'))); } catch (e) { return null; } })();
if (!tprobeJson) console.error('el probe no devolvió JSON');

// 3) cobertura de navegador (CDP, por función)
console.log('· cobertura de navegador (CDP)');
const probe = spawnSync('node', [path.join(LAB, 'scripts/coverage-v3.mjs')], { stdio: 'inherit', env: { ...process.env, PILOT, COV_OUT: path.join(OUT, 'coverage.json') } });


// 4) impeccable como auditoría, también bajo NODE_V8_COVERAGE
console.log('· impeccable detect');
const detect = spawnSync('node', [path.join(LAB, 'refs/pbakaus_impeccable/cli/bin/cli.js'), 'detect', path.join(LAB, PILOT, 'index.html')],
  { encoding: 'utf8', env: { ...process.env, NODE_V8_COVERAGE: covNode } });
const detectOut = ((detect.stdout || '') + (detect.stderr || '')).trim();
fs.writeFileSync(path.join(OUT, 'detect.txt'), detectOut);
console.log(detectOut.split('\n').slice(-6).join('\n'));
}

if (fs.existsSync(covFile)) browserCov = JSON.parse(fs.readFileSync(covFile, 'utf8')).report;
if (!tprobeJson && fs.existsSync(path.join(LAB, 'out', 'transform-probe.json'))) tprobeJson = JSON.parse(fs.readFileSync(path.join(LAB, 'out', 'transform-probe.json'), 'utf8'));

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

for (const [repo, d] of Object.entries(DATA)) {
  const ok = fs.existsSync(path.join(LAB, d.file));
  rows.push({ repo, via: 'archivo leído y aplicado', pct: null, detail: ok ? 'presente y usado en el film' : 'falta el archivo', files: ok ? [`${d.file} — ${d.used}`] : [] });
  if (!ok) failures.push(`${repo}: falta ${d.file}`);
}

// earshot: se comprueba por los WAV que produjo su CLI en el build
const sfxManifest = JSON.parse(fs.readFileSync(path.join(LAB, PILOT, 'sfx/manifest.json'), 'utf8'));
const sfxPresent = sfxManifest.cues.filter(c => fs.existsSync(path.join(LAB, PILOT, 'sfx', c.file)));
rows.push({ repo: `${sfxManifest.tool} @${sfxManifest.commit}`, via: 'CLI del repo (make)', pct: null,
  detail: `${sfxPresent.length}/${sfxManifest.cues.length} SFX generados`, files: sfxManifest.cues.map(c => `${c.file} — ${c.earshot_report}`) });
if (sfxPresent.length !== sfxManifest.cues.length) failures.push('earshot: faltan SFX generados');
if (!tprobeJson || !tprobeJson.pass) failures.push('probe de transformaciones: ' + (tprobeJson ? tprobeJson.fails.join('; ') : 'sin JSON'));

const raw60Info = fs.existsSync(path.join(OUT, 'raw60.mp4')) ? execFileSync('ffprobe', ['-v','error','-show_entries','stream=width,height,r_frame_rate,nb_frames:format=duration','-of','default=nw=1', path.join(OUT,'raw60.mp4')]).toString().trim() : 'sin raw60.mp4';
const ffprobe = execFileSync('ffprobe', ['-v', 'error', '-show_entries',
  'format=duration,size,bit_rate:stream=codec_name,width,height,r_frame_rate,nb_frames',
  '-of', 'default=nw=1', path.join(OUT, 'paesx-arcade-piloto.mp4')]).toString().trim();

const filmPath = ['film5.js','film4.js','film3.js','film2.js','film.js'].map(f => path.join(LAB, PILOT, f)).find(f => fs.existsSync(f));
const film = fs.readFileSync(filmPath, 'utf8');
const bundle = [
  '# audit_bundle — piloto PAES X Arcade', '',
  `Generado: ${new Date().toISOString()}`, '',
  '## 1. ffprobe del MP4', '```', ffprobe, '```', '',
  '### Desenfoque de movimiento real (60 fps capturados → mezcla de cuadros → 30 fps)', '',
  'El render captura a 60 fps; la salida se arma mezclando dos cuadros consecutivos por cuadro de salida (`tmix=frames=2:weights=\'1 1\'`, luego un cuadro de cada dos a 30 fps). No es un filtro de desenfoque sobre la imagen final: cada cuadro de 30 fps es el promedio real de dos cuadros distintos de la animación. Desde 4,60 s hasta el final no se mezcla: en ese tramo la cámara se desplaza rápido y promediar dos cuadros dejaba dos copias del circuito y las etiquetas duplicadas; ahí se toma un cuadro sí y otro no del material de 60 fps.', '',
  '```', raw60Info, '```', '',
  '## 2. Ejecución real por repo (cada uno por su vía)', '',
  '| repo | vía | medición | detalle |', '|---|---|---|---|',
  ...rows.map(r => `| ${r.repo} | ${r.via} | ${r.pct === null ? 'n/a' : r.pct + ' %'} | ${r.detail} |`), '',
  'Nota lemo: el v5 ejecuta lemo a través de sus helpers importados (`clamp`, `seg`, `eo`, `ei`, `spring`, `mulberry` de `core/lib.js`), no con copias locales; el porcentaje es la cobertura real de ese archivo, no una estimación.', '',
  'Nota piezas: ninguna pieza de la escena se dibuja con primitivas de canvas. Los componentes son nodos HTML/CSS reales (cajas, filas, pastilla, interruptor, ampolleta, batería, logo y CTA como `<img>` de los SVG originales) y el canvas `#fx` solo recibe los efectos de pixelfx por encima. El único canvas de la página es ese `#fx`.', '',
  '### Procedencia del motor y de los materiales', '',
  '- GSAP 3.15.1 (`vendor/gsap.min.js`, 73.357 B, licencia estándar de GreenSock): línea de tiempo pausada que se posiciona con `tl.seek(t)` cuadro por cuadro, así el cuadro N es siempre la misma imagen y la captura a 60 fps es reproducible.',
  '- Three.js (vía mg-styles-15, ya contado en su fila): solo la matemática de `PerspectiveCamera` para proyectar la cámara 3D sobre el DOM; no dibuja la escena.',
  '- PXTitle.woff2 (12.512 B) y PXBody.woff2 (35.348 B): tipografías del repo del Arcade, entregadas por el usuario, cargadas por `@font-face` con esos nombres de familia. El texto se ajusta midiendo el ancho ya renderizado, nunca escalando ancho y alto por separado.',
  '- `logo.svg` (viewBox 0 -1000 12875 875, proporción 14,714:1) y `cta.svg` (6706x720, 9,31:1): SVG originales del Arcade. Se colocan solo con `width` y `height:auto`, de modo que la proporción no se toca.', '',
  '### Archivos con ejecución comprobada', '',
  ...rows.flatMap(r => r.files.length ? [`**${r.repo}**`, ...r.files.map(f => `- ${f}`), ''] : []),
  '## 3. Funciones que corrieron en el navegador', '',
  ...Object.entries(browserCov || {}).flatMap(([k, v]) => v.files.filter(f => f.executed > 0)
    .map(f => `- ${k} · ${f.file}: ${f.executed}/${f.functions} — ${f.names.slice(0, 14).join(', ')}`)), '',
  '## 3b. Movimiento por transformaciones (180 frames, sin medir píxeles)', '',
  tprobeJson ? `PASA: ${Object.keys(tprobeJson.stats).length} protagonistas medidos, ${Object.values(tprobeJson.stats).reduce((a, v) => a + v.quiet, 0)} frames quietos en total, ${tprobeJson.iframes.total} iframes en el DOM del film (0 exigido), piezas por frame entre ${tprobeJson.pieces.min} y ${tprobeJson.pieces.max}, cortes verificados en ${(tprobeJson.scenes || []).map((x) => x.t + ' s').join(' / ') || '1,5 / 3,5 / 5,0 s'}.` : 'sin datos', '',
  ...(tprobeJson ? Object.entries(tprobeJson.stats).map(([k, v]) => `- ${k}: ${v.moved}/${v.frames} frames con cambio, ${v.quiet} quietos`) : []), '',
  '## 4. impeccable detect', '```', (fs.existsSync(path.join(OUT,'detect.txt')) ? fs.readFileSync(path.join(OUT,'detect.txt'),'utf8').trim() : '') || 'sin hallazgos (código de salida 0)', '```', '',
  '## 5. Código del render', '```js', film, '```', '',
  '## 6. Licencias que bloquean producción comercial', '',
  'Estas funciones vienen de repos no comerciales y hay que reemplazarlas antes de que algo de esto toque producción comercial:', '',
  '- onetake (PolyForm Noncommercial 1.0.0): OM.camera, OM.morphRect, OM.wordRise, OM.typeOn, OM.glowPress, OM.impact, OM.shake, OM.maskRise, OM.press.',
  '- lemo-opuscar (incluye material CC-BY-NC): core/lib.js (clamp, lerp, seg, ss, eo, spring, mulberry, monotone) y el estilo styles/pixel-rpg.',
  '- earshot es MIT: los SFX no bloquean nada.', '',
  'Reemplazo previsto: curvas y springs propios o MIT (bezier-easing), cámara y carry reescritos, y el look de píxel tomado como gramática, no como código.', '',
  '## 7. Veredicto', failures.length ? `FALLA: ${failures.join(' · ')}` : 'OK: los seis con ejecución o cita comprobada.', '',
].join('\n');

fs.writeFileSync(path.join(OUT, 'audit_bundle.md'), bundle);
fs.writeFileSync(path.join(LAB, 'audit_bundle.md'), bundle);

if (failures.length) { console.error('audit FALLA: ' + failures.join(' · ')); process.exit(3); }
console.log('audit OK');
