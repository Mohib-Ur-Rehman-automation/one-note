# "Five Sticks": a typeface made only of straight knife cuts. Three versions of every letter, so no two cuts repeat.
import random,math
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
random.seed(11)
O=[(150,705,0,480),(0,490,4,205),(0,215,150,-5),(150,0,300,220),(300,210,296,495),(300,480,145,705)]
G={'A':[(165,705,0,0),(165,705,335,0),(62,225,285,300)],'B':[(0,705,0,0),(0,700,225,545),(225,545,0,385),(0,385,265,195),(265,195,0,0)],'C':[(255,700,25,515),(25,530,25,175),(25,190,260,0)],
'D':[(0,705,0,0),(0,700,285,430),(285,445,285,265),(285,280,0,0)],'E':[(0,705,0,0),(0,695,235,625),(0,390,195,330),(0,5,245,70)],'F':[(0,705,0,0),(0,695,240,610),(0,410,200,335)],
'G':[(255,700,25,515),(25,530,25,175),(25,190,190,0),(265,310,265,-5),(120,335,280,300)],'H':[(0,705,0,0),(290,705,290,0),(0,400,290,315)],'I':[(0,705,0,0)],'J':[(205,705,205,130),(205,145,95,0),(95,0,0,125)],
'K':[(0,705,0,0),(255,700,0,320),(55,400,275,0)],'L':[(0,705,0,0),(0,5,235,75)],'M':[(20,705,0,0),(20,700,195,300),(370,700,195,300),(370,705,390,0)],'N':[(0,705,0,0),(0,700,290,5),(290,705,290,0)],'O':O,
'P':[(0,705,0,0),(0,700,245,515),(245,515,0,310)],'Q':O+[(175,200,335,-70)],'R':[(0,705,0,0),(0,700,240,525),(240,525,0,340),(60,370,270,0)],'S':[(245,700,20,530),(20,535,250,200),(250,205,5,0)],
'T':[(160,695,160,0),(0,640,325,705)],'U':[(0,705,0,165),(0,180,150,0),(150,0,295,180),(295,705,295,165)],'V':[(0,705,160,0),(320,705,160,0)],'W':[(0,705,105,0),(200,470,105,0),(200,470,300,0),(405,705,300,0)],
'X':[(0,705,290,0),(285,705,0,0)],'Y':[(0,705,150,340),(300,705,150,340),(150,355,150,0)],'Z':[(0,700,280,650),(280,655,0,50),(0,55,285,5)],
'0':[(130,705,5,480),(5,490,5,210),(5,220,130,-5),(130,0,255,220),(255,210,255,490),(255,480,130,705)],'1':[(110,705,110,0),(110,705,0,560)],'2':[(0,555,125,705),(125,705,245,535),(245,540,0,45),(0,50,265,5)],'3':[(10,700,235,560),(235,560,85,385),(85,390,255,205),(255,205,0,0)],
'4':[(195,705,0,245),(0,255,285,205),(200,430,200,0)],'5':[(30,690,240,705),(30,700,30,390),(30,400,250,225),(250,230,10,0)],'6':[(225,705,10,300),(10,320,20,140),(20,150,130,0),(130,0,250,175),(250,170,130,350),(130,350,15,240)],'7':[(0,655,270,700),(270,700,80,0)],
'8':[(130,705,10,540),(10,545,250,185),(250,190,130,0),(130,0,10,190),(10,185,250,545),(250,540,130,705)],'9':[(30,0,245,405),(245,385,235,565),(235,555,125,705),(125,705,5,530),(5,535,125,355),(125,355,240,465)],
'.':[(10,95,40,-5)],',':[(45,95,5,-90)],"'":[(35,710,10,540)],'’':[(35,710,10,540)],'!':[(20,705,20,230),(10,95,35,-5)],'?':[(0,560,115,705),(115,705,230,540),(230,545,105,330),(105,340,105,220),(95,95,120,-5)],'-':[(0,300,180,330)],':':[(10,480,35,385),(10,95,35,-5)],';':[(10,480,35,385),(45,95,5,-90)],'/':[(210,720,0,-20)],'"':[(25,710,5,560),(125,710,105,560)],'(':[(110,740,0,500),(0,520,0,190),(0,210,110,-40)],')':[(0,740,110,500),(110,520,110,190),(110,210,0,-40)],'+':[(120,460,120,170),(0,300,240,335)],'%':[(270,705,0,0),(30,650,60,540),(210,160,240,50)],'#':[(110,680,60,20),(230,680,180,20),(0,440,290,480),(0,220,290,260)],'&':[(250,0,40,540),(40,540,130,705),(130,705,200,560),(200,560,0,190),(0,200,110,0),(110,0,280,260)]}
W=74
def cut(p,s,k,j,w):
    x0,y0,x1,y1=[(v*k+random.uniform(-j,j)) for v in s];dx,dy=x1-x0,y1-y0;L=math.hypot(dx,dy) or 1;dx/=L;dy/=L;nx,ny=-dy,dx;w*=random.uniform(.88,1.1);e=min(26,L*.2);m=random.uniform(.34,.5);b=random.uniform(-.08,.08)*w
    if L<150:
        q=[(x0-nx*w*.42,y0-ny*w*.42),(x0+nx*w*.42+dx*8,y0+ny*w*.42+dy*8),(x1+dx*22,y1+dy*22)]
    else:
        f=random.uniform(.46,.56);h=random.uniform(.15,.21);sl=random.uniform(-9,9);q=[(x0-dx*7-nx*w*.10,y0-dy*7-ny*w*.10),(x0+dx*(6+sl)+nx*w*f,y0+dy*(6+sl)+ny*w*f),(x0+dx*L*.55+nx*w*.40,y0+dy*L*.55+ny*w*.40),(x1+dx*(6+sl)+nx*w*h,y1+dy*(6+sl)+ny*w*h),(x1+dx*(6-sl)-nx*w*h,y1+dy*(6-sl)-ny*w*h),(x0+dx*L*.45-nx*w*.36,y0+dy*L*.45-ny*w*.36),(x0+dx*(10-sl)-nx*w*(.94-f),y0+dy*(10-sl)-ny*w*(.94-f))]
    p.moveTo(tuple(map(round,(q[0][0]+SB,q[0][1]))));[p.lineTo(tuple(map(round,(a+SB,c)))) for a,c in q[1:]];p.closePath()
SB=62;glyphs={};adv={};cmap={};names=[]
def empty(n,a):p=TTGlyphPen(None);glyphs[n]=p.glyph();adv[n]=a;names.append(n)
empty('.notdef',400);empty('space',250);cmap[32]='space';cmap[160]='space'
base=[]
for ch,S in G.items():
    vs=[(ch,1,'g%04X'%ord(ch))]
    if ch.isalpha() and ch!='’':vs.append((ch.lower(),.80,'g%04X'%ord(ch.lower())))
    for c,k,n in vs:
        base.append(n);cmap[ord(c)]=n
        for v in range(3):
            p=TTGlyphPen(None);wd=max(max(s[0],s[2]) for s in S)*k
            for s in S:cut(p,s,k,0 if v is None else 9,W*(1 if k==1 else .95))
            m=n+('' if v==0 else '.a%d'%v);glyphs[m]=p.glyph();adv[m]=round(wd+SB*2-(14 if k<1 else 6));names.append(m)
fb=FontBuilder(1000,isTTF=True);fb.setupGlyphOrder(names);fb.setupCharacterMap(cmap);fb.setupGlyf(glyphs)
gl=fb.font['glyf'];fb.setupHorizontalMetrics({n:(adv[n],getattr(gl[n],'xMin',0) if gl[n].numberOfContours else 0) for n in names});fb.setupHorizontalHeader(ascent=860,descent=-200)
fb.setupNameTable({'familyName':'Five Sticks','styleName':'Regular','copyright':'2026 Mohib Ur Rehman. Made for One Note.'});fb.setupOS2(sTypoAscender=860,sTypoDescender=-200,usWinAscent=900,usWinDescent=240);fb.setupPost()
b=' '.join(base);a1=' '.join(n+'.a1' for n in base);a2=' '.join(n+'.a2' for n in base)
kern={'A':'V W T Y','T':'A','V':'A','L':'T V Y','P':'A','F':'A','Y':'A'};kr=''
for l,rs in kern.items():
    for r in rs.split():
        for A in(l,l.lower()):
            for B in(r,r.lower()):
                f=lambda c:'[%s]'%' '.join('g%04X%s'%(ord(c),s) for s in('','.a1','.a2'));kr+='pos %s %s -55;'%(f(A),f(B))
addOpenTypeFeaturesFromString(fb.font,f'''languagesystem DFLT dflt;languagesystem latn dflt;@B=[{b}];@C=[{a1}];@D=[{a2}];@X=[@B @C @D];
lookup one {{sub @B by @C;}} one;lookup two {{sub @B by @D;}} two;
feature calt {{ lookup c1 {{ sub @C @B' lookup two; sub @C space @B' lookup two; sub @B @B' lookup one; sub @B space @B' lookup one; }} c1; }} calt;
feature kern {{ {kr} }} kern;''')
fb.save('FiveSticks.ttf');fb.font.flavor='woff2';fb.font.save('FiveSticks.woff2')
from PIL import Image,ImageDraw,ImageFont
im=Image.new('RGB',(1500,900),'#c9a873');d=ImageDraw.Draw(im)
for i,(t,z) in enumerate([('One Note',170),('The chest is in the loft.',88),('Light the lamp, storeroom',88),('the code is 2607. believe me',88),('Don’t trust line 3!',88),('ABCDEFGHIJKLMNOPQRSTUVWXYZ',70),('0123456789 & ? ! , . : ( ) # %',70)]):d.text((40,20+[0,185,285,385,485,600,700][i]),t,font=ImageFont.truetype('FiveSticks.ttf',z,layout_engine=ImageFont.Layout.RAQM if __import__('PIL.features',fromlist=['x']).check('raqm') else None),fill='#2a160a')
im.save('p.png')
