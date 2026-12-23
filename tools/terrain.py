# 지형 높이·칠(splat)·나무 자리를 만든다. 게임 좌표(x 오른쪽, z 뒤쪽, y 위)를 쓴다.
# 결과: assets/height.bin (int16, 1단위=2cm) · assets/splat.png · assets/trees.json
import numpy as np, json, os, sys
from PIL import Image
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets');os.makedirs(OUT,exist_ok=True)
rng=np.random.default_rng(20261223)
P=rng.random((256,256))
def vn(x,y):  # 값 잡음(value noise)
    xi=np.floor(x).astype(int);yi=np.floor(y).astype(int);fx=x-xi;fy=y-yi
    fx=fx*fx*fx*(fx*(fx*6-15)+10);fy=fy*fy*fy*(fy*(fy*6-15)+10)
    g=lambda a,b:P[(xi+a)&255,(yi+b)&255]
    return (g(0,0)*(1-fx)+g(1,0)*fx)*(1-fy)+(g(0,1)*(1-fx)+g(1,1)*fx)*fy
def fbm(x,y,o=5):
    s=0;a=.5
    for i in range(o):
        s=s+a*vn(x+i*17.3,y+i*31.7);x,y=x*1.6+y*1.2,-x*1.2+y*1.6;a*=.5
    return s
def ridge(x,y,o=6):
    s=0;a=.5;w=1
    for i in range(o):
        n=1-np.abs(2*vn(x+i*11.1,y+i*7.7)-1);n=n*n*w;w=np.clip(n*1.8,0,1);s=s+a*n
        x,y=x*1.6+y*1.2,-x*1.2+y*1.6;a*=.5
    return s
def ss(a,b,x):
    t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def riverx(z):return -66+9*np.sin(z/47)+5*np.sin(z/21+1)
def zone(x,z):  # 평평한 연습장까지의 거리(m). 안쪽은 0
    qx=np.maximum(np.abs(x-24)-62,0);qz=np.maximum(np.abs(z+28)-74,0);return np.hypot(qx,qz)
def H(x,z):
    d=zone(x,z);r=np.hypot(x,z)
    hills=ss(0,110,d)*(4+34*fbm(x/95+3,z/95+9)*ss(20,220,d))+1.2*ss(0,30,d)*(fbm(x/14,z/14,3)-.45)
    mt=ss(190,900,r)*(60+330*ridge(x/620+4.2,z/620+1.7))
    h=hills+mt*(.35+.65*ss(300,900,r))
    rv=np.abs(x-riverx(z))                          # 개울: 골짜기를 파고 바닥은 -1.6m
    fade=1-ss(330,520,np.abs(z))
    v=ss(7,46,rv);h=h*(1-fade*(1-v))
    h=h-fade*1.8*(1-ss(3.5,9,rv))
    return h
if __name__=='__main__':
    N=129;g=np.linspace(-256,256,N);X,Z=np.meshgrid(g,g);near=H(X,Z)
    M=97;f=np.linspace(-1536,1536,M);FX,FZ=np.meshgrid(f,f);far=H(FX,FZ)
    ins=(np.abs(FX)<250)&(np.abs(FZ)<250);far[ins]-=6
    f2=lambda a:np.clip(np.round(a/.02),-32768,32767).astype('<i2').tobytes()
    open(OUT+'/height.bin','wb').write(f2(near)+far.astype('<f4').tobytes())
    print('near',near.min(),near.max(),'far',far.max())
    # splat: R 숲바닥 · G 자갈/흙길 · B 바위 · A 없음(풀은 나머지)
    n=1024;t=np.linspace(-256,256,n);SX,SZ=np.meshgrid(t,t);h=H(SX,SZ)
    gz,gx=np.gradient(h,t[1]-t[0]);sl=np.hypot(gx,gz)
    nz=fbm(SX/7,SZ/7,4);d=zone(SX,SZ);rv=np.abs(SX-riverx(SZ))
    dens=ss(14,60,d)*ss(.40,.58,fbm(SX/48+8,SZ/48+2,3))*ss(9,20,rv)
    forest=np.clip(dens*1.25+(nz-.5)*.6,0,1)*ss(4,16,d)
    rock=ss(.75,1.15,sl+(nz-.5)*.5)
    bank=(1-ss(5,10.5,rv+(nz-.5)*5))
    pad=1-ss(4.2,5.6,np.hypot(SX,SZ)+(nz-.5)*2.6)
    # 길: 이륙장 → 오두막 → 남서쪽
    pts=[(0,0),(-14,12),(-27,20),(-34,40),(-30,70),(-38,110),(-30,170),(-40,256)]
    pd=np.full_like(SX,1e9)
    for (ax,az),(bx,bz) in zip(pts,pts[1:]):
        ux,uz=bx-ax,bz-az;k=np.clip(((SX-ax)*ux+(SZ-az)*uz)/(ux*ux+uz*uz),0,1);pd=np.minimum(pd,np.hypot(SX-ax-k*ux,SZ-az-k*uz))
    path=1-ss(1.1,2.3,pd+(nz-.5)*1.8)
    yard=1-ss(7,10,np.maximum(np.abs(SX+29)*.9,np.abs(SZ-19))+(nz-.5)*4)
    dirt=np.maximum.reduce([bank,pad,path*.9,yard*.9])
    im=np.stack([forest*(1-dirt),dirt,rock*(1-dirt)],-1)
    Image.fromarray((np.clip(im,0,1)*255).astype('uint8')).save(OUT+'/splat.png')
    # 나무: [x, z, 크기, 종류]
    T=[];cell={}
    def ok(x,z,r):
        cx,cz=int(x//6),int(z//6)
        for i in range(-1,2):
            for j in range(-1,2):
                for a,b in cell.get((cx+i,cz+j),[]):
                    if (a-x)**2+(b-z)**2<r*r:return False
        cell.setdefault((cx,cz),[]).append((x,z));return True
    tries=0
    while len(T)<1500 and tries<200000:
        tries+=1;x,z=rng.uniform(-252,252,2);dd=float(zone(np.float64(x),np.float64(z)))
        if dd<9 or abs(x-riverx(z))<10:continue
        if min(np.hypot(x-a,z-b) for a,b in pts)<8:continue
        px=np.interp(z,[p[1] for p in pts],[p[0] for p in pts])
        if z>0 and abs(x-px)<5:continue
        iz=int((z+256)/512*(n-1));ix=int((x+256)/512*(n-1));p=dens[iz,ix]*.95+.035
        if rng.random()>p or rock[iz,ix]>.6 or not ok(x,z,4.6):continue
        hh=h[iz,ix];pine=.35+.5*ss(4,30,np.float64(hh))
        k=0 if rng.random()<pine*.6 else (1 if rng.random()<pine else 2)
        T.append([round(float(x),1),round(float(z),1),round(float(rng.uniform(.75,1.3)),2),k])
    # 멀리 있는 산 숲
    F=[]
    while len(F)<1700:
        a=rng.uniform(0,2*np.pi);r=256+rng.random()**1.3*520;x,z=np.cos(a)*r,np.sin(a)*r
        if max(abs(x),abs(z))<258 or abs(x-riverx(z))<14:continue
        if fbm(np.float64(x/80+8),np.float64(z/80+2),3)<.40:continue
        F.append([round(float(x)),round(float(z)),round(float(rng.uniform(.95,1.5)),2),int(rng.choice([0,1,1,2]))])
    json.dump({'near':T,'far':F},open(OUT+'/trees.json','w'),separators=(',',':'))
    print('trees',len(T),len(F),'min zone d',min(zone(np.float64(t[0]),np.float64(t[1])) for t in T))
    c=np.zeros((n,n,3),'uint8');c[...]=(110,150,80);c[forest>.5]=(60,90,40);c[rock>.5]=(130,130,125);c[dirt>.5]=(180,160,120);c[(h<-.7)]=(70,130,170)
    sh=np.clip(1+(gx*.5+gz*.5),.4,1.5)[...,None];c=np.clip(c*sh,0,255).astype('uint8')
    for t_ in T:
        a,b=int((t_[0]+256)*2),int((t_[1]+256)*2);c[max(b-3,0):b+3,max(a-3,0):a+3]=[(20,60,40),(30,80,30),(80,120,30)][t_[3]]
    Image.fromarray(c).save('/tmp/map.png')
