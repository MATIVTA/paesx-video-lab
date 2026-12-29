#!/usr/bin/env node
/**
 * scripts/check-pilot.mjs
 *
 * Verifica el mp4 del piloto con ffprobe, sin exigir el tamaño del render final:
 *   - resolucion: la del piloto (540x960 por defecto, PILOT_RES para cambiarla;
 *     el render final usa PILOT_RES=1080x1920 y no es obligatorio para el piloto)
 *   - 180 frames y 6,000 s
 *   - informa el peso: el piloto puede pesar lo que necesite para verse nitido a 540x960
 *
 *   node scripts/check-pilot.mjs <video.mp4>
 *
 * Sale con 1 solo si la resolucion, los frames o la duracion no son los esperados.
 */

import { execFileSync } from 'node:child_process';

const entrada = process.argv[2] ?? 'lab/pilot-v2/out/paesx-arcade-piloto.mp4';
const [wEsperado, hEsperado] = (process.env.PILOT_RES ?? '540x960').split('x').map(Number);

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
// La duracion que manda es la del VIDEO: frames / fps. El contenedor puede estirarse por
// el audio (un AAC de 6,08 s con 180 frames de video es normal y no es un defecto).
const fpsNum = Number(String(stream.r_frame_rate).split('/')[0]) || 30;
const durVideo = frames / fpsNum;
linea(Math.abs(durVideo - 6) < 0.01, `duracion del video ${durVideo.toFixed(3)} s (esperados 6,000 = ${frames} frames a ${fpsNum} fps)`);
if (Math.abs(dur - 6) > 0.2) console.log(`AVISO el contenedor dura ${dur.toFixed(3)} s; si es por el audio, revisar que no sobre mas de 0,2 s`);
else if (Math.abs(dur - 6) > 0.01) console.log(`INFO  contenedor ${dur.toFixed(3)} s (el audio estira el mp4; el video son 6,000 exactos)`);
linea(stream.r_frame_rate === '30/1', `fps ${stream.r_frame_rate} (esperado 30/1)`);
console.log(`INFO  peso ${mb.toFixed(2)} MB (sin tope: el piloto pesa lo que necesite para verse nitido)`);

process.exit(ok ? 0 : 1);
