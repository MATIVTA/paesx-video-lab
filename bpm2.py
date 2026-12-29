import subprocess, numpy as np, json
p='assets/chiptune-16bit.m4a'; sr=22050
raw=subprocess.run(["ffmpeg","-v","error","-i",p,"-ac","1","-ar",str(sr),"-f","s16le","-"],capture_output=True).stdout
x=np.frombuffer(raw,dtype=np.int16).astype(np.float32)/32768.0
hop,n=512,2048; frames=1+(len(x)-n)//hop; win=np.hanning(n)
S=np.array([np.abs(np.fft.rfft(x[i*hop:i*hop+n]*win)) for i in range(frames)])
flux=np.diff(S,axis=0).clip(min=0).sum(axis=1); flux=flux-flux.mean()
ac=np.correlate(flux,flux,mode='full')[len(flux)-1:]; ac/=ac[0]
fps=sr/hop; lo,hi=int(fps*60/200),int(fps*60/60)
lag=lo+int(np.argmax(ac[lo:hi])); bpm=60.0*fps/lag; B=60.0/bpm
# fase: buscar el inicio del compás en una ventana de 4 s alrededor de 16 s
best=(None,-1)
for phi in np.arange(0,B,0.004):
    t=16.0+phi; s=0.0; k=0
    while t<20.0:
        i=int(t*fps); s+=max(0.0,flux[i]) if i<len(flux) else 0; t+=B; k+=1
    if s>best[1]: best=(phi,s)
phi=float(best[0])
print(json.dumps({"bpm":round(bpm,3),"B":round(B,5),"phase":round(phi,4),"cut_start":round(16.0+phi,4),"score":round(float(best[1]),2)}))
json.dump({"bpm":round(bpm,3),"B":round(B,5),"phase":round(phi,4),"cut_start":round(16.0+phi,4)},open('/tmp/bpm.json','w'))
