#!/usr/bin/env python3
"""Pista del bench NOVA: whoosh, clic y timbre de pago de earshot, secos y nivelados a -22 LUFS."""
import subprocess, json, pathlib, tempfile
import numpy as np, soundfile as sf

ROOT = pathlib.Path(__file__).resolve().parent.parent
SFX = ROOT / 'lab/bench-ae/sfx'
OUT = ROOT / 'lab/bench-ae'
SR = 48000
DUR = 8.0

def norm(src, dst, target=-22.0, loops=12, dur=0.45):
    p = subprocess.run(['ffmpeg','-hide_banner','-nostats','-stream_loop',str(loops-1),'-i',str(src),
                        '-af','ebur128=framelog=quiet','-f','null','-'], capture_output=True, text=True)
    t = p.stderr; i = t.rfind('I:')
    measured = float(t[i+2:].split()[0]); gain = target - measured
    subprocess.run(['ffmpeg','-v','error','-y','-i',str(src),'-af',
                    'volume=%.2fdB,atrim=0:%.2f,afade=t=out:st=%.2f:d=0.10' % (gain, dur, max(0.0, dur-0.10)),
                    '-ar',str(SR),'-ac','2',str(dst)], check=True)
    return round(gain, 2)

def load(p):
    d, sr = sf.read(str(p), always_2d=True)
    if d.shape[1] == 1: d = np.repeat(d, 2, axis=1)
    if sr != SR:
        n = int(round(d.shape[0] * SR / sr))
        d = np.stack([np.interp(np.linspace(0, d.shape[0]-1, n), np.arange(d.shape[0]), d[:, c]) for c in range(2)], axis=1)
    return d

tmp = pathlib.Path(tempfile.mkdtemp())
CUES = [
    ('whoosh.wav', 0.10, 0.42, 'entra la primera palabra'),
    ('click.wav',  1.86, 0.30, 'las palabras se vuelven tarjeta'),
    ('click.wav',  3.35, 0.30, 'el toque en la tarjeta'),
    ('chime.wav',  3.72, 0.90, 'pago aprobado'),
    ('whoosh.wav', 4.45, 0.42, 'la tarjeta se expande en panel'),
    ('click.wav',  5.34, 0.30, 'arrancan las barras'),
    ('whoosh.wav', 6.98, 0.42, 'entra el cierre'),
    ('click.wav',  7.42, 0.30, 'el botón aparece'),
]
report = []
for i, (f, at, dur, why) in enumerate(CUES):
    dst = tmp / ('n%d.wav' % i)
    g = norm(SFX / f, dst, dur=dur)
    chk = subprocess.run(['ffmpeg','-hide_banner','-nostats','-stream_loop','11','-i',str(dst),'-af','ebur128=framelog=quiet','-f','null','-'],
                         capture_output=True, text=True).stderr
    j = chk.rfind('I:')
    report.append({'file': f, 'at': at, 'why': why, 'dur': dur, 'gain_db': g, 'lufs_loop': round(float(chk[j+2:].split()[0]), 1)})

n = int(DUR * SR)
mix = np.zeros((n, 2))
for i, (f, at, dur, why) in enumerate(CUES):
    s = load(tmp / ('n%d.wav' % i))
    off = int(round(at * SR)); a = max(0, off); z = min(n, off + len(s))
    if z > a: mix[a:z] += s[a-off:z-off]
peak = np.max(np.abs(mix)) or 1.0
if peak > 0.891: mix = mix * (0.891 / peak)
sf.write(str(OUT / 'soundtrack.wav'), mix.astype(np.float32), SR)
print(json.dumps({'out': 'lab/bench-ae/soundtrack.wav', 'dur': round(len(mix)/SR, 3),
                  'peak': round(float(np.max(np.abs(mix))), 4), 'cues': report}, ensure_ascii=False, indent=1))
