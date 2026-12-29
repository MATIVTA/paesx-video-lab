#!/usr/bin/env node
/**
 * scripts/check-pilot.mjs
 *
 * Verifica el mp4 del piloto con ffprobe, sin exigir el tamaño del render final:
 *   - resolucion: la del piloto (540x960 por defecto, PILOT_RES para cambiarla;
 *     el render final usa PILOT_RES=1080x1920 y no es obligatorio para el piloto)
 *   - 180 frames y 6,000 s
 *   - avisa (sin fallar) si el mp4 pasa de 2 MB, que es el tope del piloto liviano
 *
 *   node scripts/check-pilot.mjs <video.mp4>
 *
 * Sale con 1 solo si la resolucion, los frames o la duracion no son los esperados.
 */

import { execFileSync } from 'node:child_process';

const entrada = process.argv[2] ?? 'lab/pilot-v2/out/paesx-arcade-piloto.mp4';
const [wEsperado, hEsperado] = (process.env.PILOT_RES ?? '540x960').split('x').map(Number);
const MB_MAX = Number(process.env.PILOT_MB_MAX ?? 2);

const leer = (args) => execFileSync('ffprobe', ['-v', 'error', ...args, entrada], { encoding: 'utf8' }).trim();
const stream = Object.fromEntries(leer(['-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate,nb_frames', '-of', 'default=nw=1']).split('\n').map((l) => l.split('=')));
const formato = Object.fromEntries(leer(['-show_entries', 'format=duration,size', '-of', 'default=nw=1']).split('\n').map((l) => l.split('=')));

const width = Number(stream.width);
const height = Number(stream.height);
const frames = Number(stream.nb_frames);
const dur = Number(formato.duration);
const bytes = Number(formato.size);
const mb = bytes / (1024 * 1024);

let ok = true;
const linea = (bien, texto) => { console.log((bien ? 'OK   ' : 'FALLA') + ' ' + texto); if (!bien) ok = false; };

linea(width === wEsperado && height === hEsperado, `resolucion ${width}x${height} (esperada ${wEsperado}x${hEsperado} para el piloto)`);
linea(frames === 180, `frames ${frames} (esperados 180)`);
linea(Math.abs(dur - 6) < 0.01, `duracion ${dur.toFixed(3)} s (esperados 6,000)`);
linea(stream.r_frame_rate === '30/1', `fps ${stream.r_frame_rate} (esperado 30/1)`);
if (mb > MB_MAX) console.log(`AVISO el mp4 pesa ${mb.toFixed(2)} MB y el tope del piloto liviano es ${MB_MAX} MB`);
else console.log(`OK    peso ${mb.toFixed(2)} MB (tope ${MB_MAX} MB)`);

process.exit(ok ? 0 : 1);
