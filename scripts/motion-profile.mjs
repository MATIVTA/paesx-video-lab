// Perfil de cambio por frame del piloto: % de píxeles que cambian más de 10 sobre 255
// entre frames consecutivos, medido sobre una copia reducida.
// Uso: node scripts/motion-profile.mjs <mp4> [ancho]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const mp4 = process.argv[2];
const W = Number(process.argv[3] || 270);
const H = Math.round((W * 16) / 9);
const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', mp4, '-vf', `scale=${W}:${H}`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 30 });
const n = Math.floor(raw.length / (W * H));
const frames = [];
for (let f = 0; f < n; f++) frames.push(raw.subarray(f * W * H, (f + 1) * W * H));

const pct = [];
for (let f = 1; f < n; f++) {
  let c = 0;
  const a = frames[f], b = frames[f - 1];
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 10) c++;
  pct.push((c / a.length) * 100);
}
const sorted = [...pct].sort((x, y) => x - y);
const median = sorted[Math.floor(sorted.length / 2)];
let worstRun = 0, run = 0, runStart = 0, worstStart = 0;
pct.forEach((v, i) => {
  if (v < 0.5) { if (run === 0) runStart = i + 1; run++; if (run > worstRun) { worstRun = run; worstStart = runStart; } }
  else run = 0;
});
const below = pct.filter((v) => v < 1).length;
const below02 = pct.filter((v) => v < 0.2).length;
console.log(`frames=${n} mediana=${median.toFixed(2)}% <1%=${below} <0.2%=${below02}`);
console.log(`ventana quieta mas larga: ${worstRun} frames desde el frame ${worstStart}`);
console.log('perfil: ' + pct.map((v, i) => `${i + 1}:${v.toFixed(1)}`).join(' '));
const ok = worstRun <= 4 && median > 2;
console.log(ok ? 'PASA' : 'FALLA');
process.exit(ok ? 0 : 3);
