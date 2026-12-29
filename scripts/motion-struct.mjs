// Medición de estructura: exactamente el método del usuario.
// ffmpeg -i video.mp4 -vf "scale=108:192,gblur=sigma=2" -pix_fmt rgb24 -f rawvideo out.rgb
// y cuenta los píxeles que cambian más de 4 entre frames consecutivos.
import { execFileSync } from 'node:child_process';

const mp4 = process.argv[2];
const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', mp4, '-vf', 'scale=108:192,gblur=sigma=2', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 30 });
const N = 108 * 192 * 3;
const n = Math.floor(raw.length / N);
const frames = [];
for (let f = 0; f < n; f++) frames.push(raw.subarray(f * N, (f + 1) * N));
const pct = [];
for (let f = 1; f < n; f++) {
  let c = 0;
  const a = frames[f], b = frames[f - 1];
  for (let i = 0; i < N; i++) if (Math.abs(a[i] - b[i]) > 4) c++;
  pct.push((c / N) * 100);
}
const sorted = [...pct].sort((x, y) => x - y);
const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
let worst = 0, run = 0, start = 0, worstStart = 0;
pct.forEach((v, i) => {
  if (v < 0.5) { if (run === 0) start = i + 1; run++; if (run > worst) { worst = run; worstStart = start; } } else run = 0;
});
console.log(`frames=${n} mediana_estructura=${median.toFixed(2)}% ventana_quieta=${worst} (desde frame ${worstStart}) <0.5%=${pct.filter((v) => v < 0.5).length}`);
console.log('perfil: ' + pct.map((v, i) => `${i + 1}:${v.toFixed(1)}`).join(' '));
const ok = worst <= 4 && median > 2;
console.log(ok ? 'PASA' : 'FALLA');
process.exit(ok ? 0 : 3);
