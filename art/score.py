# One Note: three full pieces on the Clockwork tune. Each is one night: wakes, works it out, trusts the lie, light runs out.
import sys,subprocess
from bank import *
from bank import bank as mk
E=V+'Electrophones/TX81Z/';I=V+'Idiophones/Struck Idiophones/';rx=r'_([A-G]#?)(\d)_'
FM2=mk(E+'FM Piano','*vl2*',rx,0)[0];FM1=mk(E+'FM Piano','*vl1*',rx,0)[0];CLV=mk(E+'Clavisynth','*vl1*',rx,24)[0];CLV2=mk(E+'Clavisynth','*vl2*',rx,24)[0] or CLV
CHM=mk(I+'Hand Chimes','*',rx,12)[0];BAS=mk(O+'Strings/Solo Contrabass/Pizz','*v1_rr1*',rx,12)[0];PED=mk(V+'Aerophones/Edge-blown Aerophones/Pipe Organ/Quiet Pedal','*',r'_([A-G]#?)(\d)',12)[0]
def flt(y,f,k='low',o=2):return sosfilt(butter(o,min(f,SR*.45),k,fs=SR,output='sos'),y,axis=0)
def note(b,m,dur,rel=.12,dec=None):
    a,x,_=min(b,key=lambda t:abs(t[0]-m));r=2**((m-a)/12);n=int(min((len(x)-2)/r,(dur+rel)*SR));t=np.arange(n)*r;i=t.astype(int);y=x[i]+(x[i+1]-x[i])*(t-i)[:,None]
    if dec:y=y*np.exp(-np.arange(n)/(dec*SR))[:,None]
    k=min(n,int(rel*SR));y[-k:]*=(np.cos(np.linspace(0,np.pi,k))*.5+.5)[:,None];return y
def snow(s):
    r=np.random.default_rng(s);n=int(.24*SR);y=np.zeros((n,2));t=np.arange(n)/SR;d=np.exp(-((t-.02)/.018)**2)+.7*np.exp(-((t-.1)/.035)**2)
    for i in np.nonzero(r.random(n)<d*.03)[0]:k=int(r.uniform(.0008,.0035)*SR);e=min(n,i+k);y[i:e]+=r.normal(0,1,(e-i,1))*np.linspace(1,0,e-i)[:,None]*r.exponential(.5)
    y=sosfilt(butter(1,[700,5200],'band',fs=SR,output='sos'),y,axis=0);return y/np.abs(y).max()
SNOW=[snow(i) for i in range(6)]
rt=load(I+'Ratchet/Ratchet2_Slow_rr1_Mid.wav');e=np.convolve(np.abs(rt).max(1),np.ones(200)/200,'same');on=[];i=0
while i<len(e)-3000:
    if e[i]>.16*e.max():on.append(max(0,i-150));i+=int(.045*SR)
    else:i+=60
KEY=[flt(rt[i:i+2200]*np.exp(-np.arange(2200)/(.012*SR))[:,None],900,'high') for i in on if i+2200<len(rt)][:14];KEY=[k/np.abs(k).max() for k in KEY]
bd=sorted(glob.glob(V+'Membranophones/Struck Membranophones/Bass Drum 1/*.wav'));BD=load(bd[len(bd)//2])[:int(1.1*SR)]
def thud(f,d):y=flt(BD*np.exp(-np.arange(len(BD))/(d*SR))[:,None],f);return y/np.abs(y).max()
SOFT=thud(150,.13);BIG=thud(420,.24)
STR=[0,6,12,16,22];SV=[1,.72,.86,.78,.95]
XY=[(62,65),(61,65),(61,66),(60,66),(60,64),(60,63),(58,63),(58,65)];BA=[38,41,42,42,40,39,39,34]
MEL=[[65,64,62,61,65,64,61],[66,64,61,60,66,64,60],[64,62,60,60,63,62,60],[63,62,58,58,65,None,None]]
R=[(2,4),(6,2),(8,7),(18,5),(24,2),(26,2),(28,4)];LV=[1,.72,.9,.95,.85,.7,.95]
def piece(name):
    rng=np.random.default_rng(5);bpm={'duel':108,'wound':126,'slip':94}[name];S0=60/bpm/4;NS_=512;L=np.full(NS_,S0)
    L[24*16:]*=np.linspace(1,1.75,8*16)**1.0                        # the spring runs down
    if name=='slip':
        for b in(7,11,15,19,23):L[b*16+12]+=.55*(1+.15*(b>15))       # the works catch, then go on
    T=np.r_[0,np.cumsum(L)];N=int((T[-1]+3.5)*SR);sw={'duel':.10,'wound':.0,'slip':.06}[name]
    tm=lambda s:(T[int(s)]+(s-int(s))*L[min(int(s),NS_-1)]+(sw*S0 if int(s)%2 else 0))
    D={k:np.zeros((N,2)) for k in('knock','clock','machine','floor','beat')};W={k:np.zeros((N,2)) for k in D}
    def add(k,s,y,g,pan=0,send=.25,j=.003):
        i=max(0,int((tm(s)+rng.normal(0,j))*SR));y=y[:N-i]*g*np.array([1-max(0,pan),1+min(0,pan)]);D[k][i:i+len(y)]+=y;W[k][i:i+len(y)]+=y*send
    for ph in range(16):
        sec=ph//4;P=ph%4;s0=ph*32;up=1 if sec==2 else 0;fade=[.8,1,1.08,.9-.13*P][sec];sp=S0*(1 if sec<3 else 1.35)
        # the note: five knocks, never moves; in the lie one is forged; at the end they go missing
        keep=[5,5,5,[4,3,2,1][P]][sec]
        for k,s in enumerate(STR):
            if k>=keep:continue
            m=69+(1 if sec==2 and k==3 else 0);g=SV[k]*(1 if sec<3 else .9);last=k==4
            add('knock',s0+s,flt(note(CLV,m,.3,.08,.09),4600),.50*g,.1,.2,.001);add('knock',s0+s,flt(note(CHM,m,.9 if last else .4,.12,.22 if last else .09),3600),.42*g,-.1,.25,.001)
            if name=='wound' and sec in(1,2):add('knock',s0+s,flt(note(FM2,m-12,.4,.1,.12),3000),.40*g,0,.2,.001)
        lead_machine=sec==2 or (sec==3 and name!='wound')
        for j,((s,d),m) in enumerate(zip(R,MEL[P])):
            if m is None or (sec==0 and P in(0,2) and j in(1,5)) or (sec==3 and j>=[7,5,4,2][P]):continue
            m+=up;v=LV[j]*fade*rng.uniform(.95,1.05);dur=d*sp;c='clock';q='machine'
            if name=='slip' and sec>0:
                # one sentence, two hands: they take alternate words, and the second hand is a little wrong
                det=.05+.05*sec
                if j%2==0:add(c,s0+s,note(CLV,m,dur,.1,.7),.62*v,-.42,.25);add(c,s0+s,note(CLV,m-12,dur,.1,.5),.26*v,-.42,.2)
                else:add(q,s0+s,note(FM2,m-det,dur+.5,.5,1.8),.74*v,.42,.4);add(q,s0+s,note(FM1,m-12-det,dur+.5,.5,1.8),.44*v,.42,.4)
                continue
            if not lead_machine:
                add(c,s0+s,note(CLV,m,dur,.08,.6),.60*v,-.1,.25);add(c,s0+s,note(CLV,m-12,dur,.08,.5),.30*v,.1,.2)
                if name=='wound' and sec>0:add(q,s0+s,note(FM2,m-12,dur+.1,.2,1.2),.52*v,.05,.25)
            else:
                add(q,s0+s,note(FM2,m,dur+.25,.3,1.6),.74*v,.05,.35);add(q,s0+s,note(FM2,m-12,dur+.25,.3,1.6),.48*v,-.08,.3)
                if sec==2:add(c,s0+s,note(CLV,m+12 if name=='wound' else m,dur*.7,.08,.3),.62*v,-.2,.25);add(c,s0+s,note(CLV,m-12,dur,.08,.5),.34*v,.1,.2)
        for b in(0,1):
            bar=ph*2+b;x,y=[n+up for n in XY[bar%8]];bs=bar*16;ap=57
            # the machine talks back in the gaps the tune leaves, moving the other way
            if name=='duel' and sec in(1,3) and not(sec==3 and P>1):
                for s,d,m in(((4,5,y-12),(11,3,x-12),(14,4,ap)) if b==0 else ((5,3,x-12),(9,2,y-12),(13,3,ap))):
                    if sec==1:add('machine',bs+s,note(FM2,m,d*sp+.2,.3,1.4),.66*fade,.30,.35);add('machine',bs+s,note(FM1,m+12,d*sp+.2,.3,1),.22*fade,.36,.4)
            if name=='wound' and sec in(1,2):
                for s in((0,3,6,10,13) if sec==1 else (0,3,6,8,11,14)):
                    for m in(x-12,y-12):add('machine',bs+s,flt(note(FM2,m,sp*1.5,.08,.35),1900),.27*(1.25 if s==0 else 1),.25 if m==x-12 else -.25,.2)
            # the works: running keys
            run=[x,ap,y,x,ap,y,x,y,ap,x,y,ap,x,y,ap,x] if b==0 else [y,ap,x,y,ap,x,y,x,ap,y,x,ap,y,x,ap,y]
            dens={'duel':[.0,.62,1,.4],'wound':[.5,1,1,.6],'slip':[0,.5,.75,.3]}[name][sec]
            acc={0,3,6,8,11,14}
            for s in range(16):
                if (s in acc and dens>0) or dens>.9 or (dens>.55 and s%2==0):
                    if sec==3 and (P==3 or s>14-3*P):continue
                    add('clock',bs+s,flt(note(CLV,run[s]-12,sp*.8,.05,.10),[1500,2400,3600,1500][sec]),(.36 if s in acc else .22)*fade*rng.uniform(.88,1.08),(-.35,.35)[s%2],.15,.0015)
            # the floor
            r=BA[bar%8]+up
            if sec in(1,2) or(sec==0 and P>1 and name=='wound'):
                if name=='wound':
                    for s in range(0,16,2):add('floor',bs+s,note(PED,r+(12 if s in(6,14) else 0),sp*1.5,.06),.50 if s in(0,8) else .33,0,.05)
                    add('floor',bs,note(BAS,r,sp*6,.1,.6),.62,0,.05)
                elif name=='duel':
                    for s,m,d,g in((0,r,4,1),(6,r,2,.6),(10,r+12,2,.5),(12,r,3,.8)):add('floor',bs+s,note(BAS,m,d*sp,.1,.6),.78*g,0,.07)
                    for s in(0,8):add('floor',bs+s,note(PED,r,sp*3,.09),.34,0,.06)
                else:
                    for s,d,g in((0,6,1),(10,4,.7)):add('floor',bs+s,note(BAS,r,d*sp,.15,.8),.85*g,0,.1)
            elif sec==3 and P<3:add('floor',bs,note(BAS,r,8*sp,.2,.9),.6*fade,0,.12)
            # the mechanism
            for s in range(0,16,1 if name=='wound' and sec==2 else 2):
                if sec==3 and P==3 and s>7:continue
                if sec==0 and s%4==0:continue
                add('beat',bs+s,KEY[(bar*7+s)%len(KEY)],(.34 if s%4 else .22)*(1.0 if sec else .8)*rng.uniform(.7,1.1),.35 if s%4 else -.25,.1,.001)
            if sec in(1,2):
                hit={'wound':(0,4,8,12),'duel':(0,7,10) if b else (0,10),'slip':(0,)}[name]
                for s in hit:add('beat',bs+s,BIG if sec==2 or name=='wound' and s==0 else SOFT,(.80 if s==0 else .62)*(1.1 if sec==2 else 1),0,.08,.001)
                for s in((4,12) if name!='slip' else (8,)):add('beat',bs+s,SNOW[(bar*3+s)%6],.34,.05,.25,.002)
    # worn tape on the machine, growing through the night
    n=np.arange(N);amt=.0006+.0011*n/N;w=(amt*np.sin(2*np.pi*.62*n/SR)+.0003*np.sin(2*np.pi*1.9*n/SR))*SR
    for Z in(D,W):p=np.clip(n+w,0,N-2);k=p.astype(int);z=Z['machine'];Z['machine']=z[k]+(z[k+1]-z[k])*(p-k)[:,None]
    mg={'duel':.52,'wound':.50,'slip':.92}[name];D['machine']=np.tanh(D['machine']*1.7)/1.7*mg;W['machine']*=mg;D['knock']*=1.35;W['knock']*=1.35
    # the night opens: a low filter on the wake-up, clear by the lie, shut again at the end
    a,b,c,d=(int(T[q*16]*SR) for q in(0,8,16,24));env=np.interp(n,[0,b*.6,b,c,d,N],[0,.25,.62,1,.85,.05])[:,None]
    for k in('clock','machine'):
        for Z in(D,W):z=Z[k];Z[k]=flt(z,900)*(1-env)+flt(z,4600 if k=='clock' else 3800)*env
    r=np.random.default_rng(9);q=int(1.9*SR);t=np.arange(q)/SR;IR=flt(r.normal(0,1,(q,2)),1000)*np.exp(-t/.40)[:,None]*1.5+flt(flt(r.normal(0,1,(q,2)),900,'high'),4500)*np.exp(-t/.18)[:,None];IR[:500]=0;IR/=np.sqrt((IR**2).sum(0))
    F=N+q;rv=lambda x:np.fft.irfft(np.fft.rfft(x,F,axis=0)*np.fft.rfft(IR,F,axis=0),F,axis=0)[:N]
    st={k:flt(D[k]+rv(W[k])*.8,30,'high') for k in D};mix=sum(st.values());db=lambda z:round(20*np.log10(np.sqrt((z**2).mean())+1e-9),1)
    e=[int(T[q*16]*SR) for q in(0,8,16,24,32)];print(name,bpm,'BPM',round(N/SR,1),'s',[round(T[q*16],2) for q in(8,16,24,32)])
    for k in st:print('   ',k,[db(st[k][e[i]:e[i+1]]) for i in range(4)])
    print('    mix',[db(mix[e[i]:e[i+1]]) for i in range(4)],'peak',round(np.abs(mix).max(),2));fo=int(1.5*SR);mix[-fo:]*=np.linspace(1,0,fo)[:,None];return mix
os.makedirs('audio',exist_ok=True)
for nm in(sys.argv[1:] or['duel','wound','slip']):
    x=piece(nm);wavfile.write('/tmp/x.wav',SR,(x/np.abs(x).max()*.9*32767).astype(np.int16))
    subprocess.run(f'ffmpeg -y -loglevel error -i /tmp/x.wav -af "acompressor=threshold=-20dB:ratio=2.2:attack=12:release=180:makeup=2,loudnorm=I=-16:TP=-1.5:LRA=14" -ar 44100 -b:a 160k audio/{nm}.mp3',shell=True,check=True)
    print(subprocess.run(f'ffmpeg -nostats -hide_banner -i audio/{nm}.mp3 -af ebur128=framelog=quiet:peak=true -f null - 2>&1 | grep -E "I:|Peak:|LRA:"',shell=True,capture_output=True,text=True).stdout)
