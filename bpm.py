import subprocess, sys, numpy as np
def load(p, sr=22050):
    raw = subprocess.run(["ffmpeg","-v","error","-i",p,"-ac","1","-ar",str(sr),"-f","s16le","-"],capture_output=True).stdout
    x = np.frombuffer(raw, dtype=np.int16).astype(np.float32)/32768.0
    return x, sr
def tempo(p):
    x, sr = load(p)
    hop, n = 512, 2048
    frames = 1 + (len(x)-n)//hop
    win = np.hanning(n)
    S = np.array([np.abs(np.fft.rfft(x[i*hop:i*hop+n]*win)) for i in range(frames)])
    flux = np.diff(S, axis=0).clip(min=0).sum(axis=1)
    flux = flux - flux.mean()
    ac = np.correlate(flux, flux, mode='full')[len(flux)-1:]
    ac /= ac[0]
    fps = sr/hop
    lo, hi = int(fps*60/200), int(fps*60/60)   # 60..200 BPM
    lag = lo + int(np.argmax(ac[lo:hi]))
    bpm = 60.0*fps/lag
    # refine with a second candidate (half/double)
    peaks = sorted([(ac[l], 60.0*fps/l) for l in range(lo,hi)], reverse=True)[:5]
    return bpm, peaks
for p in sys.argv[1:]:
    bpm, peaks = tempo(p)
    print(p, "BPM=%.2f"%bpm, "candidates:", ["%.1f(%.2f)"%(b,a) for a,b in peaks])
