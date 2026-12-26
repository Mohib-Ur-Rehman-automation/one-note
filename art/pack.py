import json,numpy as np
from PIL import Image
L=json.load(open('out/layout.json'));C={};its=[];
for n,(a,b,c,d) in L['crops'].items():
    im=Image.open(f'out/{n}.png').convert('RGB');w,h=im.size;y,x=np.mgrid[0:h,0:w];e=np.minimum(np.minimum(x,w-1-x),np.minimum(y,h-1-y));f=11 if n.endswith('-lit') else 7
    al=np.clip(e/f,0,1);al=al*al*(3-2*al);its.append((n,Image.fromarray(np.dstack([np.array(im),(al*255).astype(np.uint8)])),a,b,w,h))
its.sort(key=lambda t:-t[5]);X=Y=R=0;AW=2048;pos=[]
for n,im,a,b,w,h in its:
    if X+w>AW:X=0;Y+=R+2;R=0
    pos.append((im,X,Y));C[n]=[a,b,a+w,b+h,X,Y];X+=w+2;R=max(R,h)
A=Image.new('RGBA',(AW,Y+R));[A.paste(im,(x,y)) for im,x,y in pos];A.save('web/atlas.webp',quality=90,method=6);Image.open('out/base.png').convert('RGB').save('web/base.webp',quality=91,method=6)
L['crops']=C;json.dump(L,open('web/layout.json','w'),separators=(',',':'));print(A.size,len(C))
