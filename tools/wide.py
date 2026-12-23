# 넓은 자유비행 구역(한 변 2.56km)의 높이·칠·나무 자리를 만든다. 가운데 512m(연습장)는 terrain.py 결과를 그대로 쓴다.
# 결과: assets/mid.bin (int16 321x321, 1단위=2cm) · far.bin (float32 81x81) · splatmid.png · treesmid.bin · places.json
import numpy as np, json, os
from PIL import Image
import terrain as T
from terrain import fbm,ridge,ss,zone,OUT
LAKE=(-640,86)          # 호수 가운데 z, 반지름
PL={'camp':(70,470,30),'pavilion':(372,-330,11),'tower':(-505,-215,8)}   # 평평하게 다질 곳: x, z, 반지름
def riverx(z):
    a=np.abs(z);k=ss(262,620,a)
    return T.riverx(z)+k*(np.where(z<0,150*np.sin((a-262)/250),-120*np.sin((a-262)/210)))
def rdist(x,z):         # 물가까지 거리(개울 가운데 기준). 호수 안쪽은 0
    rv=np.abs(x-riverx(z));dl=np.hypot(x-riverx(z),z-LAKE[0]);return np.minimum(rv,np.maximum(dl-LAKE[1],0))
def raw(x,z):
    d=zone(x,z);r=np.hypot(x,z);a=np.abs(z)
    hills=ss(0,110,d)*(4+34*fbm(x/95+3,z/95+9)*ss(20,220,d))+1.2*ss(0,30,d)*(fbm(x/14,z/14,3)-.45)
    mt=ss(190,900,r)*(60+330*ridge(x/620+4.2,z/620+1.7))
    h=hills+mt*(.35+.65*ss(300,900,r))
    h=h+ss(30,120,h)*ss(270,420,np.maximum(np.abs(x),np.abs(z)))*(46*(ridge(x/190+9,z/190+3,5)-.42)+16*(fbm(x/38,z/38,3)-.44))   # 바위 굴곡
    rv=rdist(x,z);w=46+np.clip(a-250,0,700)*.30            # 멀리 갈수록 골짜기를 넓게
    v=ss(7,1,(rv-0)/1)*0+ss(7,46,rv)*(1-ss(250,420,a))+ss(250,420,a)*(ss(9,w,rv)*.93+.07*ss(9,40,rv))
    h=h*v;h=h-1.8*(1-ss(3.5,9,rv))
    lk=np.hypot(x-riverx(z),z-LAKE[0]);h=h-2.5*(1-ss(40,LAKE[1],lk))
    return h
LV={}
def H(x,z):
    h=raw(x,z)
    for k,(px,pz,r) in PL.items():
        if k not in LV:
            t=np.linspace(-r,r,9);A,B=np.meshgrid(px+t,pz+t);q=raw(A,B);LV[k]=float(q.max() if k!='camp' else max(q.mean(),1.5))
        w=1-ss(r,r*2.6,np.hypot(x-px,z-pz));h=h*(1-w)+LV[k]*w
    return h
if __name__=='__main__':
    rng=np.random.default_rng(77)
    hb=open(OUT+'/height.bin','rb').read();old=np.frombuffer(hb,'<i2',129*129).reshape(129,129)*.02
    N=321;g=np.linspace(-1280,1280,N);X,Z=np.meshgrid(g,g);mid=H(X,Z)
    c=slice(128,193);mid[c,c]=old[::2,::2]                 # 겹치는 가운데는 연습장 값과 똑같이
    near=old.copy()                                        # 연습장 가장자리의 사이 점을 이웃 평균으로 맞춰 틈을 없앤다
    for e in(0,-1):near[e,1::2]=(near[e,0:-1:2]+near[e,2::2])/2;near[1::2,e]=(near[0:-1:2,e]+near[2::2,e])/2
    M=81;f=np.linspace(-2560,2560,M);FX,FZ=np.meshgrid(f,f);far=H(FX,FZ);far[20:61,20:61]=mid[::8,::8]
    for e in(0,-1):                                        # 넓은 구역 가장자리도 먼 산의 직선에 맞춘다
        for k in range(8):
            i=np.arange(0,N-1,8);t=k/8
            mid[e,i+k]=mid[e,i]*(1-t)+mid[e,i+8]*t;mid[i+k,e]=mid[i,e]*(1-t)+mid[i+8,e]*t
    q=lambda a:np.clip(np.round(a/.02),-32768,32767).astype('<i2')
    open(OUT+'/height.bin','wb').write(q(near).tobytes()+hb[129*129*2:]);open(OUT+'/mid.bin','wb').write(q(mid).tobytes());open(OUT+'/far.bin','wb').write(far.astype('<f4').tobytes())
    print('mid',mid.min(),mid.max(),'far',far.max(),LV)
    n=2048;t=np.linspace(-1280,1280,n);SX,SZ=np.meshgrid(t,t);h=H(SX,SZ);st=t[1]-t[0]
    gz,gx=np.gradient(h,st);sl=np.hypot(gx,gz);nz=fbm(SX/7,SZ/7,4);d=zone(SX,SZ);rv=rdist(SX,SZ)
    dens=ss(14,60,d)*ss(.36,.55,fbm(SX/48+8,SZ/48+2,3))*ss(9,22,rv)*(1-ss(230,330,h)*.85)
    forest=np.clip(dens*1.25+(nz-.5)*.6,0,1)*ss(4,16,d)
    rock=np.clip(ss(.78,1.2,sl+(nz-.5)*.5)+ss(.55,.9,sl)*ss(170,290,h+(nz-.5)*90)*.8,0,1)
    bank=1-ss(5,11.5,rv+(nz-.5)*5)
    trail=[[(-40,250),(-48,300),(-34,360),(8,410),(52,452)],[(60,30),(110,-10),(160,-60),(215,-120),(262,-190),(318,-262),(366,-318)]]
    pd=np.full_like(SX,1e9)
    for pts in trail:
        for (ax,az),(bx,bz) in zip(pts,pts[1:]):
            ux,uz=bx-ax,bz-az;k=np.clip(((SX-ax)*ux+(SZ-az)*uz)/(ux*ux+uz*uz),0,1);pd=np.minimum(pd,np.hypot(SX-ax-k*ux+(nz-.5)*5,SZ-az-k*uz))
    clear=np.full_like(SX,1e9)
    for k,(px,pz,r) in PL.items():clear=np.minimum(clear,np.hypot(SX-px,SZ-pz)-r)
    path=1-ss(1.1,2.6,pd);yard=1-ss(-8,-2,clear+(nz-.5)*7)
    dirt=np.maximum.reduce([bank,path*.9,yard*.62]);forest*=ss(0,14,clear)*ss(3,7,pd)
    # 가운데는 연습장 칠과 이어지게
    so=np.asarray(Image.open(OUT+'/splat.png').convert('RGB').resize((410,410),Image.LANCZOS)).astype('f4')/255
    im=np.stack([forest*(1-dirt),dirt,rock*(1-dirt)],-1);a=int(round((1280-256)/2560*n));im[a:a+410,a:a+410]=so
    Image.fromarray((np.clip(im,0,1)*255).astype('uint8')).save(OUT+'/splatmid.png')
    # 나무(연습장 밖)
    L=[];cell={};R2=5.4**2
    P=rng.uniform(-1272,1272,(900000,2));ix=((P+1280)/2560*(n-1)).astype(int);I,J=ix[:,1],ix[:,0]
    p=(dens[I,J]*.95+.02)*(clear[I,J]>6)*(pd[I,J]>4.5)*(rv[I,J]>11)*(rock[I,J]<.72)*(np.abs(P).max(1)>259)
    u=rng.random(len(P));hh=h[I,J];pine=.35+.5*ss(4,30,hh)*(1-.35*ss(60,160,hh))
    for i in np.nonzero(u<p)[0]:
        x,z=P[i];cx,cz=int(x//6),int(z//6);bad=False
        for a_ in(-1,0,1):
            for b_ in(-1,0,1):
                for q0,q1 in cell.get((cx+a_,cz+b_),()):
                    if (q0-x)**2+(q1-z)**2<R2:bad=True
        if bad:continue
        cell.setdefault((cx,cz),[]).append((x,z))
        k=2 if rng.random()<.30 else(0 if rng.random()<pine[i]*.62 else(1 if rng.random()<pine[i] else 2));L.append((x,z,rng.uniform(.8,1.4),k))
        if len(L)>=38000:break
    A=np.array(L);print('trees',len(A),[int((A[:,3]==k).sum()) for k in range(3)])
    b=np.zeros((len(A),3),'<u2');b[:,0]=np.round((A[:,0]+1280)*25);b[:,1]=np.round((A[:,1]+1280)*25);b[:,2]=np.round(A[:,2]*1000)*4+A[:,3]
    open(OUT+'/treesmid.bin','wb').write(b.tobytes())
    json.dump({'lake':[float(riverx(np.float64(LAKE[0]))),LAKE[0],LAKE[1]],**{k:[v[0],v[1],v[2],round(LV[k],2)] for k,v in PL.items()}},open(OUT+'/places.json','w'))
    c=np.zeros((n,n,3),'f4');c[...]=(118,150,84);c=c*(1-forest[...,None])+np.array((62,92,46))*forest[...,None];c=c*(1-rock[...,None])+np.array((140,138,130))*rock[...,None];c=c*(1-dirt[...,None])+np.array((178,160,122))*dirt[...,None];c[h<-.55]=(70,130,170)
    c=c*np.clip(1-(gx*.55+gz*.55)*.8,.45,1.45)[...,None];im=Image.fromarray(np.clip(c,0,255).astype('uint8'));im.resize((512,512),Image.LANCZOS).save(OUT+'/map.png');im.resize((1024,1024)).save('/tmp/mapw.png')
