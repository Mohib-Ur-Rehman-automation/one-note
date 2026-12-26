# One Note: the globe. Renders the dark house, the house lit from each room, and every puzzle object in every room.
import bpy,sys,math,random,numpy as np
from scipy.ndimage import map_coordinates
from mathutils import Vector
random.seed(4);R=np.random.default_rng(4)
def hx(h,k=1):
    c=[int(h[i:i+2],16)/255 for i in(1,3,5)];return np.array([(v/12.92 if v<=.04045 else((v+.055)/1.055)**2.4)*k for v in c])
def ns(x,y,s,seed):
    g=np.random.default_rng(seed).random((64,64));return map_coordinates(g,[np.asarray(y)*s+17.3,np.asarray(x)*s+31.7],order=3,mode='grid-wrap')*2-1
def fbm(x,y,s,seed,o=5):return sum(ns(x,y,s*2**i,seed+i)*.5**i for i in range(o))
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;C=bpy.context.collection
def mat(n,col=None,rough=.7,vc=False,bump=0,bs=60,emit=0,sss=0,coat=0,metal=0,alpha=None):
    m=bpy.data.materials.new(n);m.use_nodes=True;N=m.node_tree.nodes;L=m.node_tree.links;b=N['Principled BSDF']
    if col is not None:b.inputs['Base Color'].default_value=(*col,1)
    b.inputs['Roughness'].default_value=rough;b.inputs['Coat Weight'].default_value=coat;b.inputs['Metallic'].default_value=metal
    if sss:b.inputs['Subsurface Weight'].default_value=sss;b.inputs['Subsurface Scale'].default_value=.02;b.inputs['Subsurface Radius'].default_value=(.6,.8,1)
    if vc:a=N.new('ShaderNodeVertexColor');a.layer_name='c';L.new(a.outputs[0],b.inputs['Base Color'])
    if emit:b.inputs['Emission Color'].default_value=(*col,1);b.inputs['Emission Strength'].default_value=emit
    if bump:
        t=N.new('ShaderNodeTexCoord');q=N.new('ShaderNodeTexNoise');q.inputs['Scale'].default_value=bs;q.inputs['Detail'].default_value=6;u=N.new('ShaderNodeBump');u.inputs['Strength'].default_value=bump;u.inputs['Distance'].default_value=.004;L.new(t.outputs['Object'],q.inputs[0]);L.new(q.outputs[0],u.inputs['Height']);L.new(u.outputs[0],b.inputs['Normal'])
    return m
def mesh(n,V,F,m,col=None,smooth=True):
    me=bpy.data.meshes.new(n);V=np.asarray(V,np.float32);F=np.asarray(F,np.int32);k=F.shape[1]
    me.vertices.add(len(V));me.vertices.foreach_set('co',V.ravel());me.loops.add(F.size);me.loops.foreach_set('vertex_index',F.ravel());me.polygons.add(len(F));me.polygons.foreach_set('loop_start',np.arange(0,F.size,k,dtype=np.int32))
    me.update(calc_edges=True)
    if smooth:me.polygons.foreach_set('use_smooth',np.ones(len(F),bool))
    if col is not None:
        a=me.color_attributes.new('c','FLOAT_COLOR','POINT');a.data.foreach_set('color',np.c_[col,np.ones(len(V))].astype(np.float32).ravel())
    me.materials.append(m);o=bpy.data.objects.new(n,me);C.objects.link(o);return o
def grid(X,Y,Z,keep=None):
    h,w=X.shape;i=np.arange(h*w).reshape(h,w);F=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1)
    if keep is not None:F=F[keep[:-1,:-1]&keep[1:,1:]&keep[:-1,1:]&keep[1:,:-1]]
    return np.c_[X.ravel(),Y.ravel(),Z.ravel()],F.reshape(-1,4)
def box(x,y,z,a,b,c,m,bev=.004,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z),rotation=rot);o=bpy.context.object;o.scale=(a,b,c);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m)
    d=o.modifiers.new('b','BEVEL');d.width=min(bev,min(a,b,c)*.4);d.segments=2;return o
def cyl(x,y,z,r,h,m,rot=(0,0,0),r2=None,v=20):
    bpy.ops.mesh.primitive_cone_add(radius1=r,radius2=r if r2 is None else r2,depth=h,location=(x,y,z),rotation=rot,vertices=v);o=bpy.context.object;o.data.materials.append(m)
    d=o.modifiers.new('b','BEVEL');d.width=min(.003,r*.3);d.segments=2;bpy.ops.object.shade_auto_smooth() if False else None;return o
def ball(x,y,z,r,m,s=(1,1,1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r,location=(x,y,z),segments=24,ring_count=14);o=bpy.context.object;o.scale=s;o.data.materials.append(m);bpy.ops.object.shade_smooth();return o
def wood(n,a,b,ax):
    m=mat(n,hx(a),.62);N=m.node_tree.nodes;L=m.node_tree.links;P=N['Principled BSDF'];t=N.new('ShaderNodeTexCoord');oi=N.new('ShaderNodeObjectInfo');mp=N.new('ShaderNodeMapping');mp.inputs['Scale'].default_value={'x':(3,40,40),'z':(40,40,3)}[ax];ad=N.new('ShaderNodeVectorMath');sc=N.new('ShaderNodeVectorMath');sc.operation='SCALE';sc.inputs[0].default_value=(9,9,9)
    q=N.new('ShaderNodeTexNoise');q.inputs['Scale'].default_value=2;q.inputs['Detail'].default_value=8;q.inputs['Distortion'].default_value=.8;r=N.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.3;r.color_ramp.elements[1].position=.7;r.color_ramp.elements[0].color=(*hx(b),1);r.color_ramp.elements[1].color=(*hx(a),1);u=N.new('ShaderNodeBump');u.inputs['Strength'].default_value=.6;u.inputs['Distance'].default_value=.003;hs=N.new('ShaderNodeHueSaturation');mr=N.new('ShaderNodeMapRange');mr.inputs['To Min'].default_value=.55;mr.inputs['To Max'].default_value=1.25
    L.new(oi.outputs['Random'],sc.inputs['Scale']);L.new(t.outputs['Object'],ad.inputs[0]);L.new(sc.outputs[0],ad.inputs[1]);L.new(ad.outputs[0],mp.inputs[0]);L.new(mp.outputs[0],q.inputs[0]);L.new(q.outputs[0],r.inputs[0]);L.new(oi.outputs['Random'],mr.inputs[0]);L.new(mr.outputs[0],hs.inputs['Value']);L.new(r.outputs[0],hs.inputs['Color']);L.new(hs.outputs[0],P.inputs['Base Color']);L.new(q.outputs[0],u.inputs['Height']);L.new(u.outputs[0],P.inputs['Normal']);return m
WV=wood('wv','#6b5540','#2b2018','z');WH=wood('wh','#75604a','#33271d','x');DR=wood('dr','#8d8071','#4a4038','z');DRH=wood('drh','#8d8071','#4a4038','x')
IRON=mat('iron',hx('#23262a'),.5,bump=.6,bs=90,metal=.8);STONE=mat('stone',hx('#3d4144'),.8,bump=1,bs=45);SNOW=mat('snow',hx('#dfe9f2'),.55,sss=.5,bump=.35,bs=160);ICE=mat('ice',hx('#bfe0ee'),.12,sss=.5,coat=1)
# ---- rooms x,z,w,h
DARK=mat('dark',hx('#0c0806'),1);RM=dict(passage=(-.03,-.10,.46,.33),kitchen=(-.565,-.12,.36,.29),sleeping=(.50,-.09,.40,.30),loft=(.33,.285,.31,.25),storeroom=(-.27,-.52,.38,.27),smithy=(.29,-.52,.38,.27))
SH=[(-.322,-.185,.105,.17),(.25,-.17,.08,.18),(.01,-.565,.16,.17),(-.14,-.325,.10,.09),(.35,.105,.09,.07)]  # tunnels, shafts
hill=lambda x:.53*np.exp(-(np.abs(x-.06)/.86)**2.6)+.02*np.sin(5*x+1)-.03
YC=-.16
def sd(X,Z,r,arch=.0):
    x,z,w,h=r;top=z+h/2-arch*((X-x)/(w/2))**2;return np.maximum(np.abs(X-x)-w/2,np.maximum(Z-top,(z-h/2)-Z))
# ---- cut face: stacked turf
xs=np.linspace(-1,1,1150);zs=np.linspace(-.80,.52,760);X,Z=np.meshgrid(xs,zs)
D=np.minimum.reduce([sd(X,Z,r,.05) for r in RM.values()]+[sd(X,Z,r,.0) for r in SH])
W=Z+.030*fbm(X,Z,2.0,3,4);T=.047;L=np.floor(W/T);f=W/T-L
off=np.random.default_rng(9).random(200)[(L%200).astype(int)]
blk=ns(X*1.0+L*3.7,L*.7,7,21)
bul=(1-np.abs(2*f-1)**3.5)
Y=YC-.020*bul*(.7+.5*off)-.008*blk-.012*fbm(X,Z,9,30,5)-.004*ns(X,Z,90,55)
Y+=.03*np.exp(-np.clip(D,0,1)/.012)
tone=np.clip(.5+.5*fbm(X,Z,4,70,4),0,1)[...,None];lay=off[...,None]
col=hx('#3a2a1e')*(1-lay)+hx('#5a4024')*lay;col=col*(1-.45*tone)+hx('#2c2f1e')*.45*tone
gr=np.clip((f-.62)/.3,0,1)[...,None]*np.clip(.6+.6*blk,0,1)[...,None];col=col*(1-gr*.7)+hx('#6a6a3c')*gr*.7
ms=np.clip(fbm(X,Z,2.6,500,5)*1.6,0,1)[...,None];col=col*(1-ms*.6)+hx('#3c4a26')*ms*.6;col*=(.25+.75*np.clip(bul*1.3,0,1))[...,None]*(.75+.5*(ns(X,Z,60,88)*.5+.5))[...,None]
inside=(X**2+Z**2+YC**2)<.965**2
keep=(D>0)&(Z<hill(X)+.01)&inside
V,F=grid(X,Y,Z,keep);mesh('turf',V,F,mat('turf',rough=.95,vc=True,bump=.8,bs=130),col.reshape(-1,3))
# grass: every turf edge has a fringe, roots hang over rooms
def blades(P,Ln,dirs,cols,w=.0016):
    n=len(P);s=np.c_[np.ones(n),np.zeros(n),np.zeros(n)]*w*(.6+R.random((n,1)));a=dirs*Ln[:,None];g=np.c_[np.zeros(n),np.zeros(n),-Ln*.45]
    V=np.stack([P-s,P+s,P+a*.55+s*.7,P+a*.55-s*.7,P+a+g+s*.1,P+a+g-s*.1],1).reshape(-1,3);b=np.arange(n)[:,None]*6;F=np.concatenate([b+[0,1,2,3],b+[3,2,4,5]]);return V,F,np.repeat(cols,6,0)
n=70000;i=R.integers(0,X.size,n*3);pt=fbm(X,Z,3.2,400,4);ok=keep.ravel()[i]&(R.uniform(-.55,.75,n*3)<pt.ravel()[i])&(np.abs(f.ravel()[i]-.86)<.1)&(D.ravel()[i]>.004);i=i[ok][:n];P=np.c_[X.ravel()[i],Y.ravel()[i]-.001,Z.ravel()[i]];n=len(P)
d=np.c_[R.normal(0,.45,n),-R.uniform(.35,1,n),R.normal(.15,.45,n)];pal=np.array([hx('#8b8148'),hx('#5c6233'),hx('#a08a55'),hx('#3f4826'),hx('#7b5a33')]);
V,F,c=blades(P,R.uniform(.010,.030,n),d,pal[R.integers(0,5,n)]*R.uniform(.5,1.1,(n,1)));G=mat('grass',rough=.8,vc=True);mesh('fringe',V,F,G,c)
# ---- hill top with one snow blanket and wind drifts
u=np.linspace(-1,1,520);v=np.linspace(0,1,260);U,Vv=np.meshgrid(u,v);YY=YC-.018+Vv*1.05
lip=1-np.exp(-Vv*1.05/.022);hz=hill(U)-.10*np.clip(YY-.1,0,1)
sn=hz+(.034+.020*fbm(U,YY,2.5,5,3)+.006*np.sin(38*(U+.35*YY)+4*ns(U,YY,3,6)))*np.sqrt(lip)
k=(U**2+YY**2+sn**2)<.97**2;V,F=grid(U,YY,sn,k);mesh('snow',V,F,SNOW)
n=5000;gx=R.uniform(-.85,.85,n);P=np.c_[gx,np.full(n,YC-.012)+R.uniform(-.006,.02,n),hill(gx)+R.uniform(-.012,.012,n)];ok=(P**2).sum(1)<.95**2;P=P[ok];n=len(P)
V,F,c=blades(P,R.uniform(.02,.055,n),np.c_[R.normal(.25,.35,n),-R.uniform(.2,.9,n),R.uniform(.1,1,n)],pal[R.integers(0,5,n)]*.9);mesh('edge',V,F,G,c)
# ---- mountains: ridged, snow by slope
u=np.linspace(-1,1,620);v=np.linspace(.22,.97,260);U,Vv=np.meshgrid(u,v)
rid=sum((1-np.abs(ns(U,Vv,2.3*2**i,100+i)))**2.0*.46**i for i in range(6))
env=np.exp(-((Vv-.53)/.17)**2);pk=.47*np.exp(-((U+.42)/.24)**2)+.41*np.exp(-((U-.52)/.17)**2)+.36*np.exp(-((U-.12)/.22)**2)
H=.12+env*pk*(.42+.52*rid);cap=np.sqrt(np.clip(.93**2-U**2-Vv**2,0,1));H=np.where(cap>.02,np.minimum(H,cap*.97-.012*np.exp(-np.clip(cap-H,0,1)/.02)),-.3);k=(U**2+Vv**2<.90**2)
gy,gx=np.gradient(H,v,u);sl=np.sqrt(gx**2+gy**2);sm=np.clip((1.9+.9*fbm(U,Vv,14,140,4)-sl)/.6,0,1)[...,None];rock=hx('#20262b')*(.6+.6*(np.sin(H*170+4*ns(U,Vv,6,9))*.5+.5))[...,None]
V,F=grid(U,Vv,H,k);mesh('mtn',V,F,mat('mtn',rough=.8,vc=True,bump=.5,bs=80),(rock*(1-sm)+hx('#cfdde8')*sm).reshape(-1,3))
# ---- rooms
def room(r,main=True):
    x,z,w,h=r;y0=YC+.015;dp=.30 if main else .20;b=z-h/2
    if main:
        box(x,y0+dp+.016,z,w+.06,.012,h+.09,DARK);n=int(w/.043)
        for i in range(n):box(x-w/2+(i+.5)*w/n,y0+dp+R.uniform(-.004,.004),z,w/n-.0025,.016,h+.05,WV,.003)
        for i in range(6):box(x,y0+(i+.5)*dp/6,b-.006,w+.03,dp/6-.003,.016,WH,.003)
        for s in(-1,1):
            for i in range(6):box(x+s*(w/2+.010),y0+(i+.5)*dp/6,z,.016,dp/6-.003,h+.03,WV,.003)
        for i in range(5):box(x,y0+(i+.5)*dp/5,z+h/2+.004,w+.03,dp/5-.004,.016,WH,.003)
        for q in(.05,.75):cyl(x,y0+dp*q,z+h/2-.018,.012,w+.03,DRH,(0,math.pi/2,0))
        for s in(-1,1):cyl(x+s*(w/2-.004),YC-.004,z-.005,.0145,h+.01,DR,(0,s*.02,0))
        cyl(x,YC-.008,z+h/2-.008,.018,w+.075,DRH,(0,math.pi/2+R.uniform(-.02,.02),0))
        a=x-w/2-.02
        while a<x+w/2+.02:
            q=R.uniform(.017,.028);ball(a+q,YC-.006+R.uniform(-.006,.004),b-.019,q,STONE,(1,.8,R.uniform(.55,.75)));a+=q*1.85
    else:
        E=mat('earth',hx('#1c140e'),.95,bump=1,bs=40);box(x,y0+dp,z,w-.004,.02,h-.004,E);box(x,y0+dp/2,b-.006,w-.004,dp,.012,E);box(x,y0+dp/2,z+h/2+.004,w-.004,dp,.012,E)
for r in RM.values():room(r)
for r in SH:room(r,False)
def ladder(x,z0,z1,y):
    for s in(-1,1):cyl(x+s*.026,y,(z0+z1)/2,.0055,z1-z0,DR,v=10)
    for q in np.arange(z0+.03,z1-.01,.036):cyl(x,y,q,.0042,.056,DRH,(0,math.pi/2,0),v=8)
ladder(-.14,-.655,-.245,YC+.07);ladder(.35,-.24,.18,YC+.07)
fl=lambda k:RM[k][1]-RM[k][3]/2+.002
# passage: frozen door
x,z=.10,fl('passage');yb=YC+.295
for i in range(4):box(x-.048+i*.032,yb,z+.118,.030,.018,.236,WH if i<0 else DR,.003)
for q in(.05,.19):box(x,yb-.012,z+q,.13,.006,.014,IRON,.002)
for s in(-1,1):cyl(x+s*.074,yb-.005,z+.125,.010,.25,DR)
cyl(x,yb-.005,z+.25,.012,.18,DRH,(0,math.pi/2,0));box(x+.036,yb-.014,z+.11,.02,.01,.03,IRON,.002)
B0=set(bpy.data.objects)
for i in range(22):
    q=R.uniform(-.08,.08);l=R.uniform(.02,.10);cyl(x+q,yb-.02-R.uniform(0,.01),z+.247-l/2,.0008,l,ICE,r2=R.uniform(.003,.006),v=8)
ball(x-.05,yb-.03,z,.05,SNOW,(1.4,.7,.28));ball(x+.06,yb-.03,z,.04,SNOW,(1.4,.7,.3));FROST=[o for o in bpy.data.objects if o not in B0];XD,YB,ZD=x,yb,z
# kitchen: hearth, pot on chain, shelf
x,z=RM['kitchen'][0]+.095,fl('kitchen')
for i in range(11):a=i/11*6.283;ball(x+.062*math.cos(a),YC+.17+.045*math.sin(a),z+.010,.019,STONE,(1,1,.8))
EMB=mat('ember',hx('#ff5a14'),.9,emit=6)
for i in range(9):ball(x+R.uniform(-.035,.035),YC+.17+R.uniform(-.02,.02),z+.012,R.uniform(.005,.010),EMB if i%2 else IRON)
ball(x,YC+.17,z+.095,.040,IRON,(1,1,.85));cyl(x,YC+.17,z+.124,.036,.008,IRON);cyl(x,YC+.17,z+.20,.0025,.15,IRON,v=8)
box(x-.13,YC+.275,z+.20,.13,.045,.009,DRH,.002)
for i in range(4):cyl(x-.175+i*.030,YC+.27,z+.217,.007,.022,DR if i%2 else IRON,r2=.012)
# sleeping: bed closet, wool blanket
x,z=RM['sleeping'][0],fl('sleeping');WO=mat('wool',hx('#6d2f27'),.98,bump=1,bs=260);W2=mat('wool2',hx('#b7ab94'),.98,bump=1,bs=260)
box(x+.105,YC+.22,z+.035,.17,.13,.07,DRH);box(x+.105,YC+.22,z+.082,.158,.118,.030,W2,.014);box(x+.075,YC+.213,z+.092,.10,.130,.030,WO,.013);ball(x+.158,YC+.22,z+.105,.030,W2,(.8,1.5,.55));box(x+.192,YC+.22,z+.08,.014,.14,.16,DR)
# loft: chest
def chest(x,y,z):
    box(x,y,z+.030,.125,.078,.058,WH,.004);cyl(x,y,z+.060,.039,.125,WH,(0,math.pi/2,0),v=24)
    for q in(-.045,.045):box(x+q,y,z+.03,.012,.083,.062,IRON,.002);cyl(x+q,y,z+.060,.0415,.012,IRON,(0,math.pi/2,0),v=24)
    box(x,y-.043,z+.050,.026,.008,.030,mat('brass',hx('#a4783a'),.35,metal=1),.003)

# store: barrels, fish, unlit lamp
x,z=RM['storeroom'][0],fl('storeroom')
for q,s in((-.135,1.05),(.155,.62)):
    cyl(x+q,YC+.21,z+.055*s,.037*s,.11*s,DR,v=24)
    for g in(.022,.085):cyl(x+q,YC+.21,z+g*s,.0385*s,.007,IRON,v=24)
for i in range(3):ball(x-.165+i*.034,YC+.16,z+.195+R.uniform(-.006,.006),.010,mat('fish',hx('#8c8a80'),.6),(.9,.4,3))
# smithy: anvil, forge, tools
x,z=RM['smithy'][0],fl('smithy')
cyl(x+.055,YC+.20,z+.028,.032,.056,DR,v=14);box(x+.055,YC+.20,z+.075,.05,.030,.022,IRON,.005);cyl(x+.010,YC+.20,z+.079,.012,.05,IRON,(0,-math.pi/2,0),r2=.001);box(x+.055,YC+.20,z+.092,.075,.036,.013,IRON,.003)
for i in range(16):ball(x+.142+R.uniform(-.036,.036),YC+.21+R.uniform(-.03,.03),z+R.uniform(.01,.08),.024,STONE,(1,1,.75))
for i in range(5):cyl(x-.14+i*.03,YC+.285,z+.17,.003,R.uniform(.06,.10),IRON,v=8);box(x-.14+i*.03,YC+.283,z+.13,.016,.008,.012,IRON,.002)
# ---- three farm gables on the hill
WIN=mat('win',hx('#ffb45a'),.5,emit=2.2)
for gx,gy,s in((-.33,.05,.9),(-.10,.02,1.1),(.13,.06,.95)):
    b=float(hill(np.array(gx)))-.02;w,h,rf,dp=.15*s,.10*s,.12*s,.24
    for i in range(7):
        q=-w/2+(i+.5)*w/7;t=h+rf*(1-abs(q)/(w/2));box(gx+q,gy-.03,b+t/2,w/7-.0015,.012,t,DR,.002)
    box(gx,gy-.040,b+h*.70,.030*s,.006,.036*s,WIN,.001);box(gx,gy-.044,b+h*.70,.003,.004,.036*s,DR,.001);box(gx,gy-.044,b+h*.70,.030*s,.004,.003,DR,.001)
    an=math.atan2(rf,w/2);ln=math.hypot(rf,w/2)
    for sd_ in(-1,1):
        box(gx+sd_*w*.27,gy+dp/2-.05,b+h+rf*.46,ln*1.16,dp,.022,mat('sod',hx('#3a3520'),.95,bump=1,bs=70),.008,(0,sd_*an,0))
        uu,vv=np.meshgrid(np.linspace(-.62,.62,60),np.linspace(0,1,60));th=.030*s*np.clip(1-np.abs(uu/.62)**6,0,1)*np.clip(1-np.abs(2*vv-1)**8,0,1)+.004*fbm(uu,vv,4,int(200+gx*99),3)
        lx=uu*ln;V,F=grid(gx+sd_*w*.27+sd_*0+lx*math.cos(an)+np.sin(an)*sd_*(th+.008),gy-.062+vv*dp,b+h+rf*.46-sd_*lx*math.sin(an)+np.cos(an)*(th+.008));mesh('rs',V,F,SNOW)
        box(gx+sd_*w*.27,gy-.046,b+h+rf*.47,ln*1.12,.010,.012,DRH,.002,(0,sd_*an,0))
# ---- aurora: one open curtain with rays
def aurora(pts,z0,h,c1,c2,st,seed):
    t=np.linspace(0,1,500);px=np.interp(t,np.linspace(0,1,len(pts)),[p[0] for p in pts]);py=np.interp(t,np.linspace(0,1,len(pts)),[p[1] for p in pts]);ke=np.hanning(70);ke/=ke.sum();pd=lambda a:np.convolve(np.pad(a,35,'edge'),ke,'same')[35:-35]
    px=pd(px)+.018*np.sin(t*46);py=pd(py)+.03*np.sin(t*31+1);vv=np.linspace(0,1,60);T_,V_=np.meshgrid(t,vv);ht=h*(.75+.35*ns(t*1.0,0*t,9,seed));XX=np.tile(px,(60,1))*(1+.05*V_);YY=np.tile(py,(60,1));ZZ=z0+.05*np.sin(T_*7+seed)+V_*ht
    ray=np.clip(.45+.75*ns(T_,V_*.02,34,seed+2)+.35*ns(T_,0*V_,90,seed+3),0.03,1.4);I=ray*np.exp(-V_*3.1)*(1-np.exp(-V_*22))*np.clip(np.minimum(T_,1-T_)*7,0,1)*(1-V_)
    c=(hx(c1)*(1-V_[...,None]**.7)+hx(c2)*V_[...,None]**.7)*I[...,None]*st;rr=np.sqrt(XX**2+YY**2+ZZ**2);c*=np.clip((.985-rr)/.16,0,1)[...,None]**1.3;k=rr<.99;V,F=grid(XX,YY,ZZ,k)
    m=bpy.data.materials.new('au');m.use_nodes=True;N=m.node_tree.nodes;Q=m.node_tree.links;N.clear();a=N.new('ShaderNodeVertexColor');a.layer_name='c';e=N.new('ShaderNodeEmission');tp=N.new('ShaderNodeBsdfTransparent');ad=N.new('ShaderNodeAddShader');ou=N.new('ShaderNodeOutputMaterial');Q.new(a.outputs[0],e.inputs[0]);Q.new(e.outputs[0],ad.inputs[0]);Q.new(tp.outputs[0],ad.inputs[1]);Q.new(ad.outputs[0],ou.inputs[0]);mesh('aur',V,F,m,c.reshape(-1,3))
aurora([(-.85,.30),(-.45,.62),(-.1,.45),(.25,.66),(.55,.50),(.85,.25)],.40,.80,'#35f0a0','#5a4fd0',1.9,41);aurora([(-.5,.74),(0,.62),(.6,.70)],.52,.6,'#2fc8b0','#7a3fc0',.8,77)
a=np.linspace(0,2*np.pi,161);b=np.linspace(0,np.pi,81);A,B=np.meshgrid(a,b);SX,SY,SZ=.995*np.sin(B)*np.cos(A),.995*np.sin(B)*np.sin(A),.995*np.cos(B)
q=np.clip(1-(SZ-.1)/.9,0,1)[...,None];cs=(hx('#07131f')*(1-q)+hx('#123c4a')*q)*(.75+.35*fbm(SX*1.5,SZ*1.5,2,900,4))[...,None];V,F=grid(SX,SY,SZ,(SY>.05)&(SZ>-.2));m=bpy.data.materials.new('sky');m.use_nodes=True;N=m.node_tree.nodes;Q=m.node_tree.links;N.clear();vc=N.new('ShaderNodeVertexColor');vc.layer_name='c';e=N.new('ShaderNodeEmission');e.inputs[1].default_value=.55;ou=N.new('ShaderNodeOutputMaterial');Q.new(vc.outputs[0],e.inputs[0]);Q.new(e.outputs[0],ou.inputs[0]);sk=mesh('sky',V,F,m,cs.reshape(-1,3));sk.visible_shadow=False
# ---- falling snow
P=R.uniform(-1,1,(900,3));P=P[((P**2).sum(1)<.93)];P=P[(P[:,2]>hill(P[:,0])+.05)|(P[:,1]<YC-.10)][:330]
for p in P:ball(*p,float(R.uniform(.0018,.0048)),SNOW)
# ---- base: packed basalt, frost by the shader
def basalt():
    m=mat('bas',hx('#1a1d20'),.55,bump=1,bs=22);N=m.node_tree.nodes;L=m.node_tree.links;P=N['Principled BSDF'];g=N.new('ShaderNodeNewGeometry');s=N.new('ShaderNodeSeparateXYZ');q=N.new('ShaderNodeTexNoise');q.inputs['Scale'].default_value=14;q.inputs['Detail'].default_value=8;mu=N.new('ShaderNodeMath');mu.operation='MULTIPLY';r=N.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.40;r.color_ramp.elements[1].position=.56;mx=N.new('ShaderNodeMixRGB');mx.inputs[1].default_value=(*hx('#1d2124'),1);mx.inputs[2].default_value=(*hx('#c3d2dd'),1)
    L.new(g.outputs['Normal'],s.inputs[0]);L.new(g.outputs['Position'],q.inputs[0]);L.new(s.outputs['Z'],mu.inputs[0]);L.new(q.outputs[0],mu.inputs[1]);L.new(mu.outputs[0],r.inputs[0]);L.new(r.outputs[0],mx.inputs[0]);L.new(mx.outputs[0],P.inputs['Base Color']);return m
BA=basalt();r0=.064
for a in range(-14,15):
    for b in range(-14,15):
        x=(a+b*.5)*r0*1.755;y=b*r0*1.52;d=math.hypot(x,y)
        if d>.98 or y>.6:continue
        top=-.985+.30*max(0,(d-.55))/.45 if d<.84 else -.80-(d-.84)*1.9
        if d<.55:continue
        top+=R.uniform(-.05,.05)
        if d<.86 and x*x+y*y+top*top<1.045**2:top=-math.sqrt(max(0,1.055**2-d*d))-.01 if d<1.05 else top
        o=cyl(x,y,(top-1.45)/2,r0*.985,top+1.45,BA,(0,0,math.pi/6),v=6)
o=cyl(0,0,-.90,.80,.24,mat('floor',hx('#17120d'),.9));o.scale=(.72,.72,1)
# ---- doll: horn lantern
import os
def doll(x,z,y=YC+.10,on=True):
    m=bpy.data.materials.new('horn');m.use_nodes=True;N=m.node_tree.nodes;L=m.node_tree.links;P=N['Principled BSDF'];P.inputs['Base Color'].default_value=(*hx('#9a6a22'),1);P.inputs['Roughness'].default_value=.32;P.inputs['Coat Weight'].default_value=.4
    t=N.new('ShaderNodeTexCoord');q=N.new('ShaderNodeSeparateXYZ');mr=N.new('ShaderNodeMapRange');mr.inputs['From Min'].default_value=-.05;mr.inputs['From Max'].default_value=.05;mr.inputs['To Min'].default_value=.80;mr.inputs['To Max'].default_value=.10;P.inputs['Emission Color'].default_value=(*hx('#ff9a22'),1);L.new(t.outputs['Object'],q.inputs[0]);L.new(q.outputs[2],mr.inputs[0]);L.new(mr.outputs[0],P.inputs['Emission Strength'])
    K=1.38;before=set(bpy.data.objects)
    prof=[(.0,0),(.040,.0),(.041,.012),(.034,.05),(.026,.085),(.017,.100),(.0,.102)];a=np.linspace(0,2*np.pi,49)
    rr=np.interp(np.linspace(0,1,40),np.linspace(0,1,7),[p[0] for p in prof]);zz=np.interp(np.linspace(0,1,40),np.linspace(0,1,7),[p[1] for p in prof]);AA,I=np.meshgrid(a,np.arange(40));V,F=grid(rr[I]*np.cos(AA),rr[I]*np.sin(AA),zz[I]-.05);o=mesh('body',V,F,m);o.location=(x,y,z+.056)
    CR=mat('crack',hx('#ffcf70'),.5,emit=5);rc=np.random.default_rng(12);zp=[p[1] for p in prof];rp=[p[0] for p in prof]
    for a0,z0,ln in((-1.95,.012,.070),(-1.25,.088,.062),(-1.62,.050,.046),(-2.35,.080,.050),(-.85,.030,.050),(-1.45,.014,.026),(-2.0,.090,.030)):
        aa,zz_=a0,z0;d=1 if z0<.05 else -1;pts=[];n=int(ln/.0055)
        for i in range(n+1):
            rr_=float(np.interp(zz_,zp[1:-1],rp[1:-1]))+.0007;w=.00125*(1-i/(n+1))**.6+.0003;pts.append((aa,zz_,rr_,w));aa+=rc.uniform(-.17,.17)+.03*np.sign(a0+1.6);zz_=float(np.clip(zz_+d*rc.uniform(.003,.008),.013,.097))
        Vc=[];
        for aa,zz_,rr_,w in pts:
            for sg in(-1,1):b_=aa+sg*w/rr_;Vc.append((x+rr_*math.cos(b_),y+rr_*math.sin(b_),z+.006+zz_))
        mesh('crack',Vc,[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(pts)-1)],CR,smooth=False)
    h=ball(x,y,z+.128,.0245,m,(1,1,1.05))
    for q,rr_ in((.010,.0425),(.104,.019)):cyl(x,y,z+q,rr_,.007,IRON,v=32)
    cyl(x,y,z+.153,.012,.007,IRON,r2=.007);bpy.ops.mesh.primitive_torus_add(major_radius=.011,minor_radius=.0014,location=(x,y,z+.168),rotation=(math.pi/2,0,0));bpy.context.object.data.materials.append(IRON)
    for s_ in(-1,1):ball(x+s_*.0085,y-.0225,z+.130,.0031,mat('eye',hx('#050403'),.2))
    from mathutils import Matrix
    bpy.context.view_layer.update();T_=Matrix.Translation((x,y,z))@Matrix.Scale(K,4)@Matrix.Translation((-x,-y,-z))
    for q in set(bpy.data.objects)-before:q.matrix_world=T_@q.matrix_world
    li=bpy.data.lights.new('dl','POINT');li.energy=1.9;li.color=(1,.56,.20);li.shadow_soft_size=.03;ob=bpy.data.objects.new('dl',li);ob.location=(x+.075,y-.06,z+.165);C.objects.link(ob);ob.visible_transmission=False;ob.visible_glossy=False

def pl(p,e,c,r=.03):
    li=bpy.data.lights.new('p','POINT');li.energy=e;li.color=c;li.shadow_soft_size=r;o=bpy.data.objects.new('p',li);o.location=p;C.objects.link(o);o.visible_transmission=False;o.visible_glossy=False
pl((RM['kitchen'][0],YC+.09,fl('kitchen')+.035),.09,(1,.33,.08))
# ---- glass
g=bpy.data.materials.new('glass');g.use_nodes=True;N=g.node_tree.nodes;Q=g.node_tree.links;N.clear();ou=N.new('ShaderNodeOutputMaterial');rf=N.new('ShaderNodeBsdfRefraction');rf.inputs['IOR'].default_value=1.06;rf.inputs['Roughness'].default_value=0;gl=N.new('ShaderNodeBsdfGlossy');gl.inputs['Roughness'].default_value=.02;fr=N.new('ShaderNodeFresnel');fr.inputs['IOR'].default_value=1.38;mx=N.new('ShaderNodeMixShader');tp=N.new('ShaderNodeBsdfTransparent');lp=N.new('ShaderNodeLightPath');m2=N.new('ShaderNodeMixShader')
Q.new(fr.outputs[0],mx.inputs[0]);Q.new(rf.outputs[0],mx.inputs[1]);Q.new(gl.outputs[0],mx.inputs[2]);Q.new(lp.outputs['Is Shadow Ray'],m2.inputs[0]);Q.new(mx.outputs[0],m2.inputs[1]);Q.new(tp.outputs[0],m2.inputs[2]);ge=N.new('ShaderNodeNewGeometry');m3=N.new('ShaderNodeMixShader');Q.new(ge.outputs['Backfacing'],m3.inputs[0]);lw=N.new('ShaderNodeLayerWeight');lw.inputs[0].default_value=.5;pw=N.new('ShaderNodeMath');pw.operation='POWER';pw.inputs[1].default_value=9;ml=N.new('ShaderNodeMath');ml.operation='MULTIPLY';ml.inputs[1].default_value=.16;em=N.new('ShaderNodeEmission');em.inputs[0].default_value=(.35,.85,.95,1);ad=N.new('ShaderNodeAddShader');Q.new(lw.outputs['Facing'],pw.inputs[0]);Q.new(pw.outputs[0],ml.inputs[0]);Q.new(ml.outputs[0],em.inputs[1]);Q.new(m2.outputs[0],ad.inputs[0]);Q.new(em.outputs[0],ad.inputs[1]);Q.new(ad.outputs[0],m3.inputs[1]);Q.new(tp.outputs[0],m3.inputs[2]);Q.new(m3.outputs[0],ou.inputs[0])
bpy.ops.mesh.primitive_uv_sphere_add(radius=1.03,segments=160,ring_count=96);o=bpy.context.object;o.data.materials.append(g);bpy.ops.object.shade_smooth()
# ---- table, light, camera
box(0,1,-1.27,30,30,.1,mat('table',hx('#0a0c0e'),.32,bump=.5,bs=25,coat=.2),.01)
W_=bpy.data.worlds.new('w');S.world=W_;W_.use_nodes=True;W_.node_tree.nodes['Background'].inputs[0].default_value=(.0012,.0030,.0048,1)
def area(p,to,e,c,sz,sy=None,vis=False):
    li=bpy.data.lights.new('a','AREA');li.energy=e;li.color=c;li.size=sz
    if sy:li.shape='RECTANGLE';li.size_y=sy
    o=bpy.data.objects.new('a',li);o.location=p;o.rotation_euler=(Vector(to)-Vector(p)).to_track_quat('-Z','Y').to_euler();C.objects.link(o);o.visible_glossy=vis;o.visible_camera=False;o.visible_transmission=False
area((-3.2,-2.2,3.0),(0,0,0),95,(.45,.72,1),1.6);area((2.6,1.6,2.2),(0,.3,.2),130,(.22,.85,.70),1.6);area((-.3,.75,.93),(0,.2,.2),5,(.3,1,.75),.5)
area((-3.0,-1.5,2.4),(0,0,.1),9,(.75,.9,1),.14,1.5,True);area((-1.8,-3.6,.6),(0,-.4,-1.0),26,(.55,.78,1),.9);area((1.9,-3.0,-.3),(0,-.4,-1.0),13,(1,.55,.25),.6);area((0,-4.5,.4),(0,0,-.15),24,(.6,.78,1),1.2)
cam=bpy.data.cameras.new('c');cam.lens=84;co=bpy.data.objects.new('c',cam);co.location=(0,-6.1,.42);co.rotation_euler=(Vector((0,0,-.12))-co.location).to_track_quat('-Z','Y').to_euler();C.objects.link(co);S.camera=co
from bpy_extras.object_utils import world_to_camera_view as wcv
import json,os,time
for k,(x,z,w,h) in RM.items():pl((x,YC-.02,z+h/2-.03),.045 if k!='passage' else .03,(.45,.72,1),.05)
S.render.engine='CYCLES';c=S.cycles;c.use_denoising=True;c.denoiser='OPENIMAGEDENOISE';c.max_bounces=7;c.transparent_max_bounces=14;c.caustics_reflective=c.caustics_refractive=False;c.sample_clamp_indirect=3;c.adaptive_threshold=.03
S.view_settings.view_transform='AgX';S.view_settings.look='AgX - Medium High Contrast';S.view_settings.exposure=.9
W_PX,H_PX=1200,1350;S.render.resolution_x,S.render.resolution_y=W_PX,H_PX;S.render.image_settings.file_format='PNG';S.render.use_persistent_data=True
def made(f):
    b=set(bpy.data.objects);f();return [o for o in bpy.data.objects if o not in b]
def show(g,on):
    for o in g:o.hide_render=not on
DX=dict(passage=-.045,kitchen=-.545,sleeping=.615,loft=.430,storeroom=-.215,smithy=.262);IX=dict(kitchen=-.675,sleeping=.452,loft=.243,storeroom=-.330,smithy=.172);DY=dict(sleeping=YC+.075,storeroom=YC+.135)
DOLL={k:made(lambda:doll(DX[k],fl(k),DY.get(k,YC+.10))) for k in RM}
IY=YC+.19
def chest2(x,z,op):
    if not op:return chest(x,IY,z)
    box(x,IY,z+.030,.125,.078,.058,WH,.004);box(x,IY,z+.0585,.112,.064,.003,DARK,.001);cyl(x,IY+.052,z+.088,.039,.125,WH,(0,math.pi/2,0),v=24)
    for q in(-.045,.045):box(x+q,IY,z+.03,.012,.083,.062,IRON,.002)
def lamp(x,z,on):
    BR=mat('brassl',hx('#8a6a3a'),.4,metal=1,bump=.4);cyl(x,IY,z+.05,.030,.100,DR,v=14);cyl(x,IY,z+.105,.026,.010,BR,v=28);cyl(x,IY,z+.114,.020,.014,BR,r2=.013,v=28)
    if on:
        ball(x,IY,z+.142,.010,mat('flame',hx('#ffb347'),.5,emit=30),(.8,.8,1.9));li=bpy.data.lights.new('l','POINT');li.energy=.55;li.color=(1,.62,.26);li.shadow_soft_size=.02;o=bpy.data.objects.new('l',li);o.location=(x,IY-.05,z+.155);C.objects.link(o);o.visible_transmission=o.visible_glossy=False
    else:cyl(x,IY,z+.128,.0016,.016,IRON,v=8)
PALE=wood('pale','#c2a47a','#7d6242','x')
def board(x,z):
    box(x,YC+.288,z+.150,.124,.012,.066,PALE,.004)
    for q in(-.048,.048):cyl(x+q,YC+.280,z+.150,.003,.006,IRON,(math.pi/2,0,0),v=10)
ITEM={(k,n):made(lambda:f(IX[k],fl(k))) for k in IX for n,f in dict(chest=lambda x,z:chest2(x,z,0),chestopen=lambda x,z:chest2(x,z,1),lamp=lambda x,z:lamp(x,z,0),lampon=lambda x,z:lamp(x,z,1),board=board).items()}
def outside():
    e=bpy.data.materials.new('out');e.use_nodes=True;N=e.node_tree.nodes;L=e.node_tree.links;P=N['Principled BSDF'];P.inputs['Base Color'].default_value=(0,0,0,1);t=N.new('ShaderNodeTexCoord');sp=N.new('ShaderNodeSeparateXYZ');rp=N.new('ShaderNodeValToRGB');rp.color_ramp.elements[0].color=(*hx('#7fa9b8'),1);rp.color_ramp.elements[1].color=(*hx('#0a3f3c'),1);L.new(t.outputs['Generated'],sp.inputs[0]);L.new(sp.outputs[2],rp.inputs[0]);L.new(rp.outputs[0],P.inputs['Emission Color']);P.inputs['Emission Strength'].default_value=1.0
    box(XD,YB-.018,ZD+.120,.128,.004,.236,e,.0005);box(XD+.076,YB-.075,ZD+.118,.014,.118,.236,DR,.003);li=bpy.data.lights.new('o','AREA');li.energy=.45;li.color=(.5,.85,.95);li.size=.12;o=bpy.data.objects.new('o',li);o.location=(XD,YB-.03,ZD+.13);o.rotation_euler=(math.pi/2,0,0);C.objects.link(o);o.visible_transmission=o.visible_glossy=o.visible_camera=False
def yard():
    outside();uu,vv=np.meshgrid(np.linspace(-1,1,60),np.linspace(0,1,30));zz=ZD+.004+vv*(.055+.018*np.sin(uu*2.2+1)+.010*fbm(uu,vv,2,777,3));V,F=grid(XD+uu*.062,YB-.030+vv*.006,zz);sm=mat('yard',hx('#cfe2ea'),.6,sss=.3);mesh('yard',V,F,sm)
    for i in range(14):ball(XD+R.uniform(-.055,.055),YB-.034,ZD+R.uniform(.07,.22),float(R.uniform(.0012,.0026)),SNOW)
OPEN=made(yard);show(OPEN,False)
for g in list(DOLL.values())+list(ITEM.values()):show(g,False)
bpy.context.view_layer.update()
def px(x,y,z):v=wcv(S,co,Vector((x,y,z)));return v.x*W_PX,(1-v.y)*H_PX
def shot(name,sp,crop=None):
    c.samples=sp;t=time.time();S.render.use_border=S.render.use_crop_to_border=bool(crop)
    if crop:x0,y0,x1,y1=crop;S.render.border_min_x,S.render.border_max_x=x0/W_PX,x1/W_PX;S.render.border_min_y,S.render.border_max_y=1-y1/H_PX,1-y0/H_PX
    S.render.filepath=os.path.abspath('out/'+name+'.png');bpy.ops.render.render(write_still=True);print('SHOT',name,round(time.time()-t,1),'s',crop,flush=True)
def area_of(k,m):
    x,z,w,h=RM[k];a=px(x-w/2-m,YC,z+h/2+m);b=px(x+w/2+m,YC,z-h/2-m);return [max(0,int(a[0])),max(0,int(a[1])),min(W_PX,int(b[0])),min(H_PX,int(b[1]))]
def slot(k):a=px(IX[k]-.092,IY,fl(k)+.215);b=px(IX[k]+.092,IY,fl(k)-.012);return [int(a[0]),int(a[1]),int(b[0]),int(b[1])]
