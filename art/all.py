import sys;exec(open('scene.py').read())
os.makedirs('out',exist_ok=True);Lz={'size':[W_PX,H_PX],'base':'base','crops':{}}
def crop(n,a,sp):shot(n,sp,a);Lz['crops'][n]=a
P0=area_of('passage',.06);only=sys.argv[1] if len(sys.argv)>1 else ''
if only:
    show(DOLL['passage'],True);shot('t1',48,P0);show(FROST,False);show(OPEN,True);shot('t2',48,P0);show(DOLL['passage'],False);show(DOLL['sleeping'],True);show(ITEM['sleeping','board'],True);shot('t3',48,area_of('sleeping',.06));sys.exit()
shot('base',72)
for k in RM:
    a=area_of(k,.10);show(DOLL[k],True);crop(k+'-lit',a,96)
    if k!='passage':
        q=slot(k);full=area_of(k,.05)
        for n in('chest','chestopen','lamp','lampon','board'):show(ITEM[k,n],True);crop(f'{k}-lit-{n}',full if n=='lampon' else q,96);show(ITEM[k,n],False)
    else:
        show(FROST,False);crop('passage-lit-thawed',P0,96);show(OPEN,True);crop('passage-lit-open',P0,96);show(OPEN,False);show(FROST,True)
    show(DOLL[k],False)
    if k!='passage':
        for n in('chest','chestopen','lamp','lampon','board'):show(ITEM[k,n],True);crop(f'{k}-dark-{n}',full if n=='lampon' else q,96);show(ITEM[k,n],False)
    else:show(FROST,False);crop('passage-dark-thawed',P0,96);show(OPEN,True);crop('passage-dark-open',P0,96);show(OPEN,False);show(FROST,True)
    json.dump(Lz,open('out/layout.json','w'))
Lz['doll']={k:[round(v) for v in px(DX[k],DY.get(k,YC+.10),fl(k)+.12)] for k in RM};Lz['item']={k:[round(v) for v in px(IX[k],IY,fl(k)+.15)] for k in IX};Lz['rooms']={k:area_of(k,0) for k in RM};json.dump(Lz,open('out/layout.json','w'));print('ALLDONE')
