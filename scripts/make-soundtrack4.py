#!/usr/bin/env python3
"""Pista del v4: cama chiptune + secos de earshot (<=0,35 s) nivelados a -22 LUFS. Sin whoosh."""
import subprocess, json, pathlib, tempfile
import numpy as np, soundfile as sf

ROOT = pathlib.Path(__file__).resolve().parent.parent
SFX = ROOT / 'lab/pilot-v4/sfx'
OUT = ROOT / 'lab/pilot-v4'
SR = 48000
DUR = 6.0

def lufs(p):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(p), '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'],
                       capture_output=True, text=True)
    txt = r.stderr
    i = txt.rfind('I:')
    return float(txt[i+2:].split()[0]) if i > 0 else float('nan')

def norm(src, dst, target=-22.0, loops=12):
    """Mide el LUFS integrado del sonido repetido (un golpe suelto no llega a la ventana) y aplica esa ganancia al golpe."""
    p = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-stream_loop', str(loops - 1), '-i', str(src),
                        '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'], capture_output=True, text=True)
    txt = p.stderr
    i = txt.rfind('I:')
    measured = float(txt[i + 2:].split()[0])
    gain = target - measured
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(src), '-af',
                    'volume=%.2fdB,atrim=0:0.35,afade=t=out:st=0.28:d=0.07' % gain,
                    '-ar', str(SR), '-ac', '2', str(dst)], check=True)
    return round(gain, 2)

def load(p):
    d, sr = sf.read(str(p), always_2d=True)
    if d.shape[1] == 1: d = np.repeat(d, 2, axis=1)
    if sr != SR:
        n = int(round(d.shape[0] * SR / sr))
        d = np.stack([np.interp(np.linspace(0, d.shape[0] - 1, n), np.arange(d.shape[0]), d[:, c]) for c in range(2)], axis=1)
    return d

tmp = pathlib.Path(tempfile.mkdtemp())
CUES = [
    ('impact.wav', 0.02, 'golpe del gancho'),
    ('click.wav', 1.50, 'corte al marco'),
    ('click.wav', 2.88, 'clic en la B'),
    ('tick.wav', 3.18, 'arranca el desarme'),
    ('impact.wav', 3.95, 'cierra el interruptor'),
    ('blip.wav', 4.48, 'enciende la ampolleta'),
    ('impact.wav', 5.00, 'aterriza el logo'),
    ('tick.wav', 5.55, 'pulso del CTA'),
]
report = []
for f, at, why in CUES:
    dst = tmp / ('n_%s_%s.wav' % (f.replace('.wav', ''), str(at).replace('.', '_')))
    g = norm(SFX / f, dst)
    chk = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-stream_loop', '11', '-i', str(dst), '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'], capture_output=True, text=True).stderr
    j = chk.rfind('I:')
    report.append({'file': f, 'at': at, 'why': why, 'gain_db': g, 'lufs_loop': round(float(chk[j + 2:].split()[0]), 1)})

bed = tmp / 'bed.wav'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', '16.208', '-t', str(DUR), '-i', str(ROOT / 'assets/chiptune-16bit.m4a'),
                '-af', 'loudnorm=I=-26:TP=-3', '-ar', str(SR), '-ac', '2', str(bed)], check=True)

n = int(DUR * SR)
mix = np.zeros((n, 2))
b = load(bed)[:n]
mix[:len(b)] += b
for f, at, why in CUES:
    dst = tmp / ('n_%s_%s.wav' % (f.replace('.wav', ''), str(at).replace('.', '_')))
    s = load(dst)
    off = int(round(at * SR))
    a = max(0, off); z = min(n, off + len(s))
    if z > a: mix[a:z] += s[a - off:z - off]

peak = np.max(np.abs(mix)) or 1.0
if peak > 0.891: mix = mix * (0.891 / peak)
sf.write(str(OUT / 'soundtrack.wav'), mix.astype(np.float32), SR)
print(json.dumps({'out': 'lab/pilot-v4/soundtrack.wav', 'dur': round(len(mix) / SR, 3), 'mix_lufs': round(lufs(OUT / 'soundtrack.wav'), 1),
                  'peak': round(float(np.max(np.abs(mix))), 4), 'cues': report}, indent=1))
