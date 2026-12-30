# Ajusta a cota de alagamento pelas cotas publicadas (Defesa Civil/imprensa) menos 0,2 m de folga.
import numpy as np,cv2,json,re,unicodedata
from mframe import *
F=0.2;SITE='/home/claude/site/';O='orig_thr/'
hi=json.load(open(SITE+'m_meta.json'))['hi'];im=cv2.imread(O+'thr_hi.webp',cv2.IMREAD_UNCHANGED).astype(np.float32);V=(im[...,2]*256+im[...,1])/50
cb=cv2.imread(O+'city_b.webp',cv2.IMREAD_UNCHANGED);C=(cb[...,2].astype(np.float32)*256+cb[...,1])/50
seeds=np.load('seeds.npy')
x0,z0=-7637.691750375715,-9119.81135265946;px=16.63728406754443;p4=px/4
XX=x0+(np.arange(hi['W'])+hi['c0']+.5)*p4;ZZ=z0+(np.arange(hi['H'])+hi['r0']+.5)*p4;XX,ZZ=np.meshgrid(XX.astype(np.float32),ZZ.astype(np.float32))
sd=cv2.resize(seeds.astype(np.uint8),(seeds.shape[1]*4,seeds.shape[0]*4),interpolation=cv2.INTER_NEAREST)[hi['r0']:hi['r0']+hi['H'],hi['c0']:hi['c0']+hi['W']]>0
ok=(V>0)&~sd
r=json.load(open(SITE+'m_roads.json'));N=r['names']
def st(name):
    i=N.index(name);out=[]
    for e in r['edges']:
        if e[4]==i:
            P=np.array(e[6]).reshape(-1,2)
            for a,b in zip(P,P[1:]):
                k=max(2,int(np.hypot(*(b-a))/2)+1);out+= [a+(b-a)*t for t in np.linspace(0,1,k)]
    P=np.array(out);return P[np.hypot(P[:,0]+100,P[:,1]+100)<6000]
def cell(P):
    c=((P[:,0]-x0)/p4-.5-hi['c0']).round().astype(int);w=((P[:,1]-z0)/p4-.5-hi['r0']).round().astype(int)
    m=(c>=0)&(w>=0)&(c<hi['W'])&(w<hi['H']);c,w,P=c[m],w[m],P[m];m=ok[w,c];return w[m],c[m],P[m]
def cross(a,b):
    A,B=st(a),st(b);D=np.hypot(A[:,None,0]-B[None,:,0],A[:,None,1]-B[None,:,1]);k=np.unravel_index(D.argmin(),D.shape);return A[k[0]],D.min()
def first(A,G,near=None):
    w,c,P=cell(A)
    if near is not None:
        m=np.hypot(*(P-near).T)<35;w,c,P=w[m],c[m],P[m]
    u=np.unique(np.stack([w,c],1),axis=0);v=G[u[:,0],u[:,1]];s=np.argsort(v);k=min(len(v)-1,4)
    return v[s[k]],np.array([XX[u[s[:k+1],0],u[s[:k+1],1]].mean(),ZZ[u[s[:k+1],0],u[s[:k+1],1]].mean()])
D='Avenida Décio Martins Costa';H='Rua Capitão Leopoldo Heineck'
AT='Rua Alberto Torres';JB='Rua Coronel João Batista de Mello';JM='Rua Coronel Júlio May';FK='Rua Coronel Francisco Oscar Karnal'
EX=[(D,None,19.0),(AT,D,19.5),(JB,D,19.5),('Rua João Pessoa',D,19.5),(JM,None,19.5),('Rua Santos Filho',None,19.5),('Rua Arnoldo Uhry',None,19.5),('Rua Pedro Petry',None,19.5),('Rua Carlos Spohr Filho',None,19.7),(FK,None,20.0),('Avenida Beira Rio',None,20.3)]
UB=[(JB,H,21.46),(AT,H,21.46),(JM,'Rua São Sebastião',21.46),(JB,'Rua João Abott',21.46)]+[(n,None,24.0) for n in ('Rua João Abott','Rua Bento Rosa','Rua Ethel Maria Malmann','Rua General Osório','Rua Marechal Deodoro','Rua São Sebastião','Rua José Bonifácio','Rua Padre Theodoro Amstad','Rua Carlos von Koseritz')]
G=V.copy();pts=[]
def lower(A,near,tau):
    global G
    for it in range(12):
        v,p=first(A,G,near)
        if v<=tau+.015: return
        p=near if near is not None else p
        w=np.exp(-((XX-p[0])**2+(ZZ-p[1])**2)/70**2);t=np.clip((v+3-G)/3,0,1)
        G=np.where(ok&(G>tau),np.maximum(G+(tau-v)*w*t,tau),G)   # nunca passa do alvo
def raise_(A,tau,keep):
    global G
    w,c,_=cell(A);m=np.ones(G.shape,np.uint8);m[w,c]=0;d=cv2.distanceTransform(m,cv2.DIST_L2,5)*p4
    k=np.clip((20-d)/10,0,1)*keep;G=np.where(ok&(G<tau)&(V>=18.9),G+(tau-G)*k,G)   # só a faixa logo abaixo de 19 m, onde a fonte não detalha; beira do rio não muda
for n in {e[0] for e in EX+UB}: print(n,'pontos',len(st(n)),'na grade',len(cell(st(n))[0]), st(n).mean(0).round() if len(st(n)) else '')
anch={}
for n,x,q in EX+UB:
    try:
        near=None
        if x:
            near,dd=cross(n,x)
            if dd>40: print('sem esquina',n,x,round(dd));continue
        anch[(n,x)]=near
    except ValueError: print('sem nome',n,x)
for _ in range(2):
    keep=np.ones(G.shape,np.float32)
    for n,x,q in EX:
        for y in [(n,x)]:
            pass
    # primeiro sobe (só nas ruas com cota publicada mais alta), depois baixa: o aviso mais cedo prevalece
    if _==0:
        for n,x,q in sorted(EX,key=lambda e:-e[2]):
            if x is None and first(st(n),V)[0]<q-F: raise_(st(n),q-F,keep)
    for n,x,q in sorted(EX+UB,key=lambda e:-e[2]):
        if (n,x) in anch: lower(st(n),anch[(n,x)],q-F)
print('%-36s %-10s %7s %7s %7s'%('rua','publicada','alvo','antes','agora'))
J=[]
for n,x,q in EX+UB:
    if (n,x) not in anch: continue
    a,_p=first(st(n),V,anch[(n,x)]);b,p=first(st(n),G,anch[(n,x)]);e=(n,x,q) in EX
    print('%-36s %s%5.2f %8.2f %7.2f %7.2f'%(n[:24]+(' x '+x.split()[-1] if x else ''),'  ' if e else '<=',q,q-F,a,b))
    if e: p=anch[(n,x)] if x else p; J.append([n,q,round(float(p[0])),round(float(p[1]))])
d=(G-V)[ok];print('células mudadas %.2f km² | desceu até %.2f, subiu até %.2f'%((abs(d)>.05).sum()*p4*p4/1e6,d.min(),d.max()))
qq=np.where(V>0,np.clip(np.round(G*50),0,65535),0).astype(np.uint32)
im2=np.dstack([np.zeros_like(qq,np.uint8),(qq&255).astype(np.uint8),(qq>>8).astype(np.uint8)]);cv2.imwrite(SITE+'thr_hi.webp',im2,[cv2.IMWRITE_WEBP_QUALITY,101]);assert np.array_equal(cv2.imread(SITE+'thr_hi.webp',cv2.IMREAD_UNCHANGED)[...,:3],im2)
# grade geral (16,6 m)
full=np.zeros((C.shape[0]*4,C.shape[1]*4),np.float32);full[hi['r0']:hi['r0']+hi['H'],hi['c0']:hi['c0']+hi['W']]=np.where(ok,G-V,0)
dc=cv2.resize(full,(C.shape[1],C.shape[0]),interpolation=cv2.INTER_AREA);ch=np.abs(dc)>.01;C2=np.where(ch&~seeds,C+dc,C)
ca=cv2.imread(O+'city_a.webp',cv2.IMREAD_UNCHANGED);E=(ca[...,2].astype(np.float32)*256+ca[...,1])/50-20;off=(cb[...,0].astype(np.float32)-128)/20
off2=np.where(ch&(C2<C)&(E-off>C2),E-C2,off);B=np.clip(np.round(off2*20+128),0,255).astype(np.uint8);B=np.where(ch,B,cb[...,0])
q2=np.round(C2*50).astype(np.uint32);ib=np.dstack([B,(q2&255).astype(np.uint8),(q2>>8).astype(np.uint8)]);cv2.imwrite(SITE+'city_b.webp',ib,[cv2.IMWRITE_WEBP_QUALITY,101]);assert np.array_equal(cv2.imread(SITE+'city_b.webp',cv2.IMREAD_UNCHANGED)[...,:3],ib)
cm=json.load(open(O+'city_meta.json'));u=np.load('urban.npy');k=(cm['px']/1000)**2
A2=[[l,round(float(((C2<l)&~seeds).sum()*k),2),round(float(((C2<l)&(u>.5)).sum()*k),3)] for l,_,_ in cm['area']];print('área em 20 m antes/depois',[a for a in cm['area'] if a[0]==20.0],[a for a in A2 if a[0]==20.0]);cm['area']=A2;json.dump(cm,open(SITE+'city_meta.json','w'),ensure_ascii=False)
json.dump(J,open('cotas_pub.json','w'),ensure_ascii=False);print(json.dumps(J,ensure_ascii=False))
