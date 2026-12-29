#!/usr/bin/env python3
"""Mezcla la cama chiptune con los SFX de earshot en los beats del piloto v3."""
import subprocess, sys, json, pathlib
import numpy as np, soundfile as sf

ROOT = pathlib.Path(__file__).resolve().parent.parent
SFX = ROOT / 'lab/pilot-v3/sfx'
OUT = ROOT / 'lab/pilot-v3/out'
OUT.mkdir(parents=True, exist_ok=True)
SR = 48000
DUR = 6.0

def load(p):
    d, sr = sf.read(str(p), always_2d=True)
    if d.shape[1] == 1: d = np.repeat(d, 2, axis=1)
    if sr != SR:
        n = int(round(d.shape[0] * SR / sr))
        d = np.stack([np.interp(np.linspace(0, d.shape[0] - 1, n), np.arange(d.shape[0]), d[:, c]) for c in range(2)], axis=1)
    return d

bed_path = OUT / 'bed.wav'
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', '16.208', '-t', str(DUR),
                '-i', str(ROOT / 'assets/chiptune-16bit.m4a'), '-ar', str(SR), '-ac', '2', str(bed_path)], check=True)

n = int(DUR * SR)
mix = np.zeros((n, 2), dtype=np.float64)
bed = load(bed_path)[:n]
mix[:len(bed)] += bed * 0.22

# (archivo, tiempo del pico en el archivo, tiempo objetivo en el piloto, ganancia)
CUES = [
    ('whoosh.wav', 1.50, 1.50, 0.55),   # zoom -> card
    ('click.wav',  0.12, 2.88, 0.85),   # clic en la B (beat 5)
    ('whoosh.wav', 1.50, 3.42, 0.45),   # giro de la card -> lab
    ('success.wav', 0.20, 4.48, 0.40),  # se enciende el circuito (beat 8)
    ('whoosh.wav', 1.50, 4.72, 0.50),   # barrido vertical
    ('impact.wav', 0.15, 5.00, 0.80),   # aterriza el logo
]
for f, peak, at, g in CUES:
    s = load(SFX / f)
    off = int(round((at - peak) * SR))
    a = max(0, off); b = min(n, off + len(s))
    if b > a:
        mix[a:b] += s[a - off:b - off] * g

# normaliza a -1 dBFS de pico
peak = np.max(np.abs(mix)) or 1.0
mix = mix / peak * 0.891
sf.write(str(OUT / 'soundtrack.wav'), mix.astype(np.float32), SR)
print(json.dumps({'out': str(OUT / 'soundtrack.wav'), 'dur': round(len(mix) / SR, 3), 'peak_dbfs': -1.0, 'cues': [{'file': c[0], 'at': c[2], 'gain': c[3]} for c in CUES]}))
