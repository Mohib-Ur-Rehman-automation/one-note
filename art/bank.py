import numpy as np,glob,os,re
from scipy.io import wavfile
from scipy.signal import butter,sosfilt,resample_poly
SR=44100;V='/home/claude/vcsl/';O='/home/claude/vsco/'
NS=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']
def load(p,trim=.03):
    sr,x=wavfile.read(p)
    if x.dtype==np.uint8:x=(x.astype(float)-128)/128
    elif x.dtype.kind=='i':x=x.astype(float)/np.iinfo(x.dtype).max
    x=x.astype(np.float64)
    if x.ndim==1:x=np.stack([x,x],1)
    x=x[:,:2]
    if sr!=SR:
        from math import gcd;g=gcd(sr,SR);x=resample_poly(x,SR//g,sr//g,axis=0)
    e=np.abs(x).max(1);i=int(np.argmax(e>e.max()*trim));x=x[max(0,i-40):];return x/np.abs(x).max()
def spec(x,a=.12,n=1<<16):
    q=x[int(a*SR):int(a*SR)+n].mean(1);q=np.pad(q,(0,max(0,n-len(q))))*np.hanning(n);return np.abs(np.fft.rfft(q,1<<19))
def peak(S,f,w=.045):
    k=lambda h:int(h*(1<<19)/SR);a,b=k(f*(1-w)),k(f*(1+w))+2;
    if a>=len(S)-3:return 0.0,f
    i=a+np.argmax(S[a:b]);return S[i],i*SR/(1<<19)
def true(x,m):
    # lowest octave whose ODD harmonics are really there, then exact tuning from its strongest harmonic
    S=spec(x);best=None
    for o in(-12,0,12,24):
        f=440*2**((m+o-69)/12)
        if f<25:continue
        h=[peak(S,f*k)[0] for k in range(1,9)];tot=sum(h)+1e-9;odd=h[0]+h[2]+h[4]
        if odd/tot>.10 and max(h)>.25*S[int(25*(1<<19)/SR):].max():best=(o,f,h);break
    if best is None:best=(0,440*2**((m-69)/12),[1]+[0]*7)
    o,f,h=best;k=int(np.argmax(h[:6]))+1;return o,69+12*np.log2(peak(S,f*k)[1]/k/440)
def bank(root,pat,rx,force=None,trim=.03):
    o=[]
    for p in sorted(glob.glob(root+'/**/'+pat,recursive=True)):
        r=re.search(rx,os.path.basename(p))
        if r:m=12*(int(r[2])+1)+NS.index(r[1].upper());x=load(p,trim);o.append([m,x,*true(x,m),os.path.basename(p)])
    vote=[t[2] for t in o];off=max(set(vote),key=vote.count) if force is None else force
    out=[]
    for m,x,oc,mi,n in o:
        t=mi if oc==off else mi+(off-oc)
        if abs(t-(m+off))>.8:t=m+off
        out.append((t,x,n))
    return sorted(out,key=lambda t:t[0]),off,{v:vote.count(v) for v in set(vote)}
