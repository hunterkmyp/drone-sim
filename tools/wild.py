# 산짐승 8종과 새 10종을 블렌더(bpy)로 만들어 assets/wild.bin 으로 내보낸다.
# 메타볼로 몸을 빚고 → 메시로 바꿔 다듬은 뒤 → 점마다 색과 움직일 부위(다리·목·꼬리·날개)를 적는다. 움직임은 wild.js 의 셰이더가 만든다.
# 좌표(게임): x 오른쪽, y 위, 앞 = -z. 단위 m, 실제 크기
# 파일: uint32 머리말 길이 · JSON 머리말 · 종마다 [위치 int16x3 · 법선 int8x3 · 색 uint8x3 · 부위 uint8x2] · 삼각형 uint16
import bpy,json,os,struct,numpy as np
from mathutils import Vector
HERE=os.path.dirname(os.path.abspath(__file__));OUT=os.path.join(HERE,'..','assets','wild.bin')
def reset():bpy.ops.wm.read_factory_settings(use_empty=True)
def h2(c):return np.array([(c>>16)&255,(c>>8)&255,c&255],'f4')
def ss(a,b,x):
    t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def hsh(p,f):   # 점 위치로 만드는 얼룩(0~1)
    q=np.floor(p*f);return np.modf(np.abs(np.sin(q@np.array([12.98,78.23,37.71]))*43758.5))[0]
def blob(name,balls,res,tris,smooth=2):
    """balls: [(x,y,z,r)] 또는 두 점을 잇는 [(a),(b),r0,r1]. 게임 좌표로 받는다."""
    reset();mb=bpy.data.metaballs.new(name);mb.resolution=res;mb.threshold=.6;o=bpy.data.objects.new(name,mb);bpy.context.collection.objects.link(o)
    def add(p,r):
        e=mb.elements.new();e.co=(p[0],-p[2],p[1]);e.radius=r*1.55;e.stiffness=2
    for b in balls:
        if len(b)==4 and not hasattr(b[0],'__len__'):add(b[:3],b[3])
        else:
            a,c,r0,r1=b;a=np.array(a,'f8');c=np.array(c,'f8');L=np.linalg.norm(c-a);n=max(2,int(np.ceil(L/(min(r0,r1)*.6)))+1)
            for t in np.linspace(0,1,n):add(a+(c-a)*t,r0+(r1-r0)*t)
    bpy.context.view_layer.update();me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    q=bpy.data.objects.new('m',me);bpy.context.collection.objects.link(q);bpy.context.view_layer.objects.active=q;q.select_set(True)
    if smooth:
        m=q.modifiers.new('s','SMOOTH');m.factor=.5;m.iterations=smooth
    c=sum(len(p.vertices)-2 for p in me.polygons);m=q.modifiers.new('d','DECIMATE');m.ratio=min(1,tris/c)
    e=q.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh();e.calc_loop_triangles()
    V=np.empty(len(e.vertices)*3,'f4');e.vertices.foreach_get('co',V);V=V.reshape(-1,3);N=np.empty(len(e.vertices)*3,'f4');e.vertices.foreach_get('normal',N);N=N.reshape(-1,3)
    F=np.empty(len(e.loop_triangles)*3,'i4');e.loop_triangles.foreach_get('vertices',F)
    g=lambda a:np.stack([a[:,0],a[:,2],-a[:,1]],-1)
    return g(V),g(N),F.reshape(-1,3)
def tube(a,b,r0,r1,n=5):   # 뿔·부리·다리 같은 가는 부분
    a=np.array(a,'f4');b=np.array(b,'f4');d=(b-a)/np.linalg.norm(b-a);u=np.cross(d,[0,1,0] if abs(d[1])<.9 else [1,0,0]);u/=np.linalg.norm(u);w=np.cross(d,u)
    V=[];N=[]
    for p,r in((a,r0),(b,r1)):
        for i in range(n):
            t=i/n*2*np.pi;q=np.cos(t)*u+np.sin(t)*w;V.append(p+q*r);N.append(q)
    V.append(b+d*r1*.6);N.append(d);F=[]
    for i in range(n):
        j=(i+1)%n;F+=[(i,i+n,j),(j,i+n,j+n),(i+n,2*n,j+n)]
    F=np.array(F);V=np.array(V,'f4');c=np.cross(V[F[0][1]]-V[F[0][0]],V[F[0][2]]-V[F[0][0]])
    if c@N[F[0][0]]<0:F=F[:,::-1]
    return V,np.array(N,'f4'),F
def sheet(P,thick=0):   # 격자 점(행=앞뒤, 열=바깥쪽)을 양면으로 보이는 얇은 판으로
    P=np.array(P,'f4');r,c=P.shape[:2];V=P.reshape(-1,3);F=[]
    for i in range(r-1):
        for j in range(c-1):
            a=i*c+j;F+=[(a,a+c,a+1),(a+1,a+c,a+c+1)]
    F=np.array(F);n=np.zeros_like(V);k=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])
    for q in range(3):np.add.at(n,F[:,q],k)
    n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
    if n[:,1].mean()<0:F=F[:,::-1];n=-n
    return V,n,F
SP={}
def emit(name,parts,info):
    """parts: [(V,N,F,색(n,3),부위 번호(n),가중치 0~1(n))]"""
    V=np.concatenate([p[0] for p in parts]);N=np.concatenate([p[1] for p in parts]);F=[];k=0
    for p in parts:F.append(np.asarray(p[2])+k);k+=len(p[0])
    F=np.concatenate(F);C=np.concatenate([np.broadcast_to(p[3],p[0].shape) for p in parts])
    A=np.concatenate([np.stack([np.broadcast_to(p[4],len(p[0])),np.broadcast_to(np.asarray(p[5])*255,len(p[0]))],-1) for p in parts])
    SP[name]=(V,N,F,np.clip(C,0,255),A,info);print(name,'점',len(V),'삼각형',len(F),'크기',np.round(V.max(0)-V.min(0),2))
def eyes(x,y,z,r,c=0x120d0a):
    out=[]
    for s in(-1,1):
        V,N,F=tube((s*(x-r*.5),y,z),(s*(x+r*.35),y,z),r*.8,r*.8,6);out.append((V,N,F,h2(c),5,1.))
    return out
# ---------- 네발짐승 ----------
def beast(name,L,sh,bh,br,neck,head,leg,ears,tail,col,extra=(),tris=1500,fat=1,back=0,info=None,paint=None):
    """L 몸통 길이, sh 어깨 높이, bh 엉덩이 높이, br 몸통 반지름(가슴, 배, 엉덩이), neck (길이, 각도, 굵기), head (길이, 두개골, 주둥이 굵기), leg (위 굵기, 발목 굵기, 벌림)"""
    zf=-L*.36;zb=L*.36;yF=sh-br[0]*1.05;yB=bh-br[2]*1.0;B=[]
    B+=[((0,yF,zf),(0,(yF+yB)/2-br[1]*.12+back,0),br[0],br[1]),((0,(yF+yB)/2-br[1]*.12+back,0),(0,yB,zb),br[1],br[2])]
    nl,na,nr=neck;n0=np.array((0,yF+br[0]*.35,zf-br[0]*.35));n1=n0+np.array((0,np.sin(na),-np.cos(na)))*nl
    B+=[(tuple(n0),tuple(n1),nr*1.25,nr)]
    hl,hr,mr=head;m1=n1+np.array((0,-hl*.33,-hl*.86));B+=[tuple(n1)+(hr,),(tuple(n1+np.array((0,-hl*.05,-hl*.2))),tuple(m1),hr*.82,mr)]
    lt,lb,sp=leg;hipF=yF-br[0]*.25;hipB=yB-br[2]*.05;kF=hipF*.50;kB=hipB*.52
    for s in(-1,1):
        x=s*sp;B+=[((x,hipF,zf),(x,kF,zf+L*.015),lt,lb*1.35),((x,kF,zf+L*.015),(x,lb*.9,zf),lb*1.15,lb)]
        B+=[((x,hipB,zb),(x*1.02,hipB*.72,zb-L*.04),lt*1.35,lt*.95),((x*1.02,hipB*.72,zb-L*.04),(x,kB*.86,zb+L*.09),lt*.8,lb*1.2),((x,kB*.86,zb+L*.09),(x,lb*.9,zb+L*.03),lb*1.15,lb)]
    if tail:
        t0=np.array((0,yB+br[2]*.55,zb+br[2]*.75));B+=[(tuple(t0),tuple(t0+np.array(tail[0])),tail[1],tail[2])]
    res=max(min(lb*.95,L/26),.007);V,N,F=blob(name,B,res,tris)
    # 부위 나누기
    part=np.zeros(len(V));w=np.zeros(len(V));below=ss(hipF*1.02,hipF*.72,V[:,1]);bb=ss(hipB*1.0,hipB*.66,V[:,1])
    f=(np.abs(V[:,2]-zf)<L*.17)&(V[:,1]<hipF*1.02);b=(V[:,2]>zb-L*.2)&(V[:,1]<hipB*1.0)
    if tail and tail[0][1]<0:b&=~((np.abs(V[:,0])<tail[1]*1.4)&(V[:,2]>zb+br[2]*.7)&(V[:,1]>hipB*.45))
    part=np.where(f,np.where(V[:,0]<0,1,2),part);w=np.where(f,below,w);part=np.where(b,np.where(V[:,0]<0,3,4),part);w=np.where(b,bb,w)
    d=n1-n0;t=((V-n0)@d)/(d@d);nk=(V[:,2]<n0[2]+nr*.6)&(t>-.1)&(V[:,1]>hipF*.9);part=np.where(nk,5,part);w=np.where(nk,ss(-.1,.45,t),w)
    if tail:
        tk=(V[:,2]>zb+br[2]*.8)&(part==0);part=np.where(tk,6,part);w=np.where(tk,ss(0,.6,np.linalg.norm(V-t0,axis=1)/(np.linalg.norm(tail[0])+1e-6)),w)
    # 색: 등 · 배 · 다리 · 주둥이
    ct,cb,cl,cm=[h2(c) for c in col];ny=N[:,1:2];mix=ss(-.55,.15,ny);C=cb*(1-mix)+ct*mix
    lk=(ss(hipF*.75,hipF*.35,V[:,1])*np.isin(part,(1,2,3,4)))[:,None];C=C*(1-lk)+cl*lk
    mz=ss(.35,.95,((V-n1)@(m1-n1))/((m1-n1)@(m1-n1)))[:,None]*(part==5)[:,None];C=C*(1-mz)+cm*mz
    nose=(np.linalg.norm(V-(m1+np.array((0,mr*.1,-mr*.7))),axis=1)<mr*.62)[:,None];C=np.where(nose,h2(0x17120f),C)
    hoof=(V[:,1]<lb*1.4)[:,None];C=np.where(hoof,h2(0x1d1814),C)
    C=C*(.90+.2*hsh(V,37/max(L,.4)))[:,None]
    if paint is not None:C=paint(V,N,C,dict(n1=n1,m1=m1,zf=zf,zb=zb,part=part,hipF=hipF,yF=yF))
    P=[(V,N,F,C,part,w)]
    # 귀
    el,ew,ea,ec=ears
    for s in(-1,1):
        a=n1+np.array((s*hr*.55,hr*.62,hr*.25));tip=a+np.array((s*np.sin(ea)*el,np.cos(ea)*el,el*.12));sd=np.array((np.cos(ea)*ew*s,-np.sin(ea)*ew,0));bk=np.array((0,0,ew*.45))
        for g,c in((bk,ct*.85),(np.array((0,0,0)),h2(ec))):
            Q=np.array([[a-sd*.6,a+sd*.6],[a+(tip-a)*.5-sd+g,a+(tip-a)*.5+sd+g],[tip-sd*.12,tip+sd*.12]],'f4');v,n,ff=sheet(Q);n=np.broadcast_to(np.array((0,.35,.94 if g[2] else -.94),'f4'),v.shape)
            P.append((v,n,np.concatenate([ff,ff[:,::-1]]),c,5,1.))
    ey=n1+np.array((hr*.80,hr*.10,-hr*.62));P+=eyes(ey[0],ey[1],ey[2],hr*.17)
    for e in extra:
        a,b_,r0,r1,c=e;v,n,ff=tube(n1+np.array(a)*hr,n1+np.array(b_)*hr,r0,r1);P.append((v,n,ff,h2(c),5,1.))
    I=dict(yf=float(yF),hf=[hipF,zf],kf=[kF,zf+L*.015],hb=[hipB,zb],kb=[kB*.86,zb+L*.09],nk=[float(n0[1]),float(n0[2])],tl=[float(t0[1]),float(t0[2])] if tail else [bh,zb],len=L,h=sh,neck=nl+hl);I.update(info or {});emit(name,P,{k:(np.round(v,4).tolist() if isinstance(v,(list,np.ndarray)) else v) for k,v in I.items()})
def antler(k):   # 꽃사슴 뿔(머리 반지름 단위)
    o=[];c=0x8a6f50
    for s in(-1,1):
        p=[(s*.45,.8,.1),(s*.95,2.1,.55),(s*1.45,3.6,.75),(s*1.35,5.2,.45)]
        for i in range(3):o.append((p[i],p[i+1],.013-.002*i,.011-.003*i,c))
        o+=[(p[0],(s*.7,1.6,-1.0),.010,.004,c),(p[1],(s*1.5,3.0,-.5),.009,.004,c),(p[2],(s*2.1,4.5,.1),.008,.003,c)]
    return o
def spots(V,N,C,k):
    r=(k['part']!=5)&(V[:,2]>k['zb']+.12);return np.where((r&(N[:,2]>.55)&(V[:,1]>k['hipF']))[:,None],h2(0xf1ebdf),C)   # 점무늬는 셰이더(wild.js)가 그린다
def bearv(V,N,C,k):   # 반달가슴곰의 가슴 무늬
    x=np.abs(V[:,0]);y=V[:,1]-(k['yF']-.13)-x*.55;return np.where(((V[:,2]<k['zf']-.12)&(np.abs(y)<.045)&(k['part']!=5)&(x<.24)&(N[:,2]<-.2))[:,None],h2(0xefe6d2),C)
def raccoon(V,N,C,k):
    d=V-k['n1'];m=(k['part']==5)&(np.abs(d[:,1]+.012)<.026)&(d[:,2]<-.02)&(np.abs(d[:,0])>.018);C=np.where(m[:,None],h2(0x231c18),C);return np.where(((V[:,1]>k['yF']+.02)&(np.abs(V[:,0])<.05)&(k['part']==0))[:,None],C*.6,C)
def fox(V,N,C,k):
    d=V-k['n1'];C=np.where(((k['part']==5)&(d[:,1]<-.012)&(d[:,2]<.05))[:,None],h2(0xf0e6d8),C);return np.where(((k['part']==6)&(V[:,2]>k['zb']+.36))[:,None],h2(0xf5efe6),C)
def boarp(V,N,C,k):   # 등 갈기
    return np.where(((N[:,1]>.8)&(np.abs(V[:,0])<.07)&(V[:,2]<.25))[:,None],h2(0x2a221c),C)
def build():
    beast('gorani',.86,.55,.60,(.118,.112,.125),(.24,1.02,.055),(.17,.062,.034),(.052,.017,.062),(.115,.036,.5,0xd8c3a4),((0,-.05,.05),.022,.014),(0x8c6c48,0xbfa883,0x7c5a38,0x5e4632),
        extra=[((s*.42,-1.05,-2.0),(s*.42,-2.0,-1.75),.006,.002,0xf5f0e2) for s in(-1,1)],info=dict(ko='고라니',walk=.9,run=11,shy=34))
    beast('sika',1.18,.90,.92,(.17,.165,.175),(.40,.95,.085),(.24,.085,.045),(.075,.025,.09),(.15,.045,.75,0xdcc8aa),((0,-.13,.05),.03,.018),(0x94603a,0xcdb899,0x8a5a34,0x6d4c34),
        extra=antler(1),tris=1700,paint=spots,info=dict(ko='꽃사슴',walk=1.0,run=13,shy=42))
    beast('sikaf',1.08,.82,.85,(.15,.15,.165),(.37,.95,.072),(.22,.076,.042),(.068,.023,.082),(.15,.045,.75,0xdcc8aa),((0,-.12,.05),.028,.016),(0x9c683f,0xcdb899,0x8a5a34,0x6d4c34),tris=1600,paint=spots,info=dict(ko='꽃사슴',walk=1.0,run=13,shy=42))
    beast('boar',1.30,.82,.72,(.235,.225,.20),(.20,.02,.17),(.40,.145,.062),(.085,.032,.11),(.13,.055,.35,0x5a463a),((0,-.20,.05),.018,.012),(0x4a3b30,0x5e4c40,0x2b231e,0x6f5a4c),
        extra=[((s*.42,-1.2,-2.05),(s*.62,-.62,-2.15),.011,.004,0xf3ecda) for s in(-1,1)],paint=boarp,back=.03,info=dict(ko='멧돼지',walk=.9,run=10,shy=24))
    beast('hare',.38,.23,.25,(.052,.058,.070),(.060,.95,.032),(.085,.036,.020),(.024,.0115,.032),(.115,.014,.16,0xa98868),((0,.02,.025),.024,.022),(0x85705a,0xd8cfc0,0x7d6950,0x8d7455),tris=1100,info=dict(ko='산토끼',walk=.8,run=9,shy=20,hop=1))
    beast('fox',.66,.40,.41,(.092,.085,.088),(.14,.70,.055),(.155,.058,.021),(.040,.017,.05),(.085,.034,.32,0x2a1d16),((0,-.12,.36),.050,.058),(0xa8622f,0xf0e2d0,0x3a2a20,0xe9dccb),paint=fox,info=dict(ko='여우',walk=1.2,run=11,shy=30))
    beast('bear',1.35,.86,.84,(.27,.29,.28),(.22,.28,.17),(.30,.155,.070),(.125,.072,.15),(.105,.055,.75,0x2c2622),((0,-.04,.05),.05,.04),(0x1f1b1a,0x262120,0x1a1716,0x6b543f),tris=1700,paint=bearv,info=dict(ko='반달가슴곰',walk=.9,run=8,shy=18))
    beast('goral',.98,.66,.68,(.155,.155,.160),(.24,.98,.075),(.20,.072,.040),(.062,.026,.078),(.13,.034,.6,0xd6cbbb),((0,-.17,.05),.028,.020),(0x85776a,0xada092,0x9a8570,0x6d6258),
        extra=[((s*.35,.75,.2),(s*.45,2.35,1.3),.013,.004,0x1c1916) for s in(-1,1)],info=dict(ko='산양',walk=.8,run=9,shy=30))
    beast('raccoon',.54,.31,.32,(.098,.108,.102),(.075,.55,.060),(.115,.056,.022),(.036,.019,.055),(.045,.026,.45,0x2a211c),((0,-.05,.15),.042,.034),(0x8d7a66,0x5b4c40,0x2c2420,0xb9a892),paint=raccoon,info=dict(ko='너구리',walk=.7,run=6,shy=18))
    # ---------- 새 ----------
    def bird(name,ko,L,r,span,ch,cb,cu,cw,ct,ck,neck=(0,0,0),bill=(.25,.12,0x222222),legs=(0,0),tail=(.3,.25,0),tip=None,headc=None,tuck=0,taper=.55,sweep=.25,fingers=0,info=None,paint=None):
        """L 몸길이(꼬리 뺀 것), r 몸 굵기, span 날개 편 길이, ch 날개 안쪽 폭. 색: 등 배 날개 꼬리 머리"""
        nl,na,nr=neck;B=[((0,.0,-L*.28),(0,-.02*L,L*.06),r*.82,r),((0,-.02*L,L*.06),(0,.03*L,L*.42),r*.92,r*.34)]
        n0=np.array((0,r*.25,-L*.36));n1=n0+(np.array((0,np.sin(na),-np.cos(na)))*nl if nl else np.array((0,r*.28,-r*.62)));hr=nr*1.5 if nl else r*.62
        if nl:B+=[(tuple(n0),tuple(n1),nr*1.7,nr)]
        B+=[tuple(n1)+(hr,)];V,N,F=blob(name,B,max(r*.17,.004),560,1)
        ny=N[:,1:2];m=ss(-.35,.25,ny);C=h2(cu)*(1-m)+h2(cb)*m;hd=ss(hr*1.9,hr*1.1,np.linalg.norm(V-n1,axis=1))[:,None]
        if nl:
            d=n1-n0;t=((V-n0)@d)/(d@d);hd=np.maximum(hd,ss(-.05,.15,t)[:,None]*(V[:,2]<n0[2]+nr)[:,None])
        C=C*(1-hd)+h2(headc if headc is not None else cb)*hd
        if paint:C=paint(V,N,C,n0,n1,hr)
        C=C*(.93+.14*hsh(V,9/L))[:,None];part=np.where(hd[:,0]>.05,5,0);w=np.where(part==5,ss(0,.5,hd[:,0]),0) if nl else np.zeros(len(V));P=[(V,N,F,C,part,w)]
        bl,br_,bc=bill;v,n,f=tube(n1+np.array((0,-hr*.05,-hr*.7)),n1+np.array((0,-hr*.2,-hr*.7-bl*L)),br_*r,br_*r*.22,5);P.append((v,n,f,h2(bc),5,1. if nl else 0.))
        for s in(-1,1):
            v,n,f=tube(n1+np.array((s*hr*.72,hr*.16,-hr*.45)),n1+np.array((s*hr*.98,hr*.16,-hr*.45)),hr*.17,hr*.15,5);P.append((v,n,f,h2(0x0c0a09),5,1. if nl else 0.))
        # 날개: 바깥으로 갈수록 좁고 뒤로 젖혀진 얇은 면. 가중치=몸에서 떨어진 정도
        nx=9;half=span/2
        for s in(-1,1):
            G=[];CC=[]
            for j in range(5):
                row=[];cr=[]
                for i in range(nx):
                    t=i/(nx-1);x=r*.45+(half-r*.45)*t;cc=ch*(1-(1-taper)*t**1.5)*(1 if t<.86 else 1-(t-.86)/.14*(.35 if fingers else .72));zl=-L*.20-ch*.10*np.sin(t*np.pi)*1.6+sweep*half*max(t-.35,0)**1.4;u=j/4
                    z=zl+cc*u;y=r*.42+ch*.09*np.sin(np.pi*min(u*1.4,1))*(1-t*.7)
                    if fingers and t>.80 and j==4:z-=cc*.18*(i%2)
                    row.append((s*x,y,z));e=(t>.72 or u>.72);cr.append(h2(tip if tip is not None and e else cw)*(1-.10*(u>.4)))
                G.append(row);CC.append(cr)
            v,n,f=sheet(np.array(G));cc=np.array(CC).reshape(-1,3);w=np.tile(np.linspace(0,1,nx),5);pt=7 if s<0 else 8
            P.append((v,n,f,cc,pt,w));P.append((v-np.array((0,.004*L+.0008,0)),-n,f[:,::-1],cc*.80+h2(cu)*.20,pt,w))
        tl,tw,fk=tail;G=[]
        for j in range(4):
            u=j/3;G.append([(tw*L*(k-2)/2*(.45+.55*u),r*.12+.02*L,L*.38+tl*L*u-(fk*L*(1-abs(k-2)/2) if j==3 else 0)) for k in range(5)])
        v,n,f=sheet(np.array(G));P.append((v,n,f,h2(ct),6,0.));P.append((v-np.array((0,.003*L,0)),-n,f[:,::-1],h2(ct)*.8,6,0.))
        lh,lc=legs   # 다리: 부위 9(날 때는 뒤로 접음)
        for s in(-1,1):
            if lh:v,n,f=tube((s*r*.42,-r*.6,L*.08),(s*r*.42,-r*.6-lh,L*.08),max(.0035,lh*.022),max(.003,lh*.017),4);P.append((v,n,f,h2(lc),9,np.clip((-r*.6-v[:,1])/lh,0,1)));v,n,f=tube((s*r*.42,-r*.6-lh,L*.10),(s*r*.42,-r*.6-lh,L*.08-max(lh*.16,L*.10)),max(.003,lh*.02),.002,4);P.append((v,n,f,h2(lc),9,1.))
        emit(name,P,dict(ko=ko,bird=1,span=span,stand=r*.6+lh,rt=r*.45,sh=[r*.42,-L*.1],nk=[float(n0[1]),float(n0[2])],leg=[-r*.6,L*.08],**(info or {})))
    def pie(V,N,C,n0,n1,hr):return np.where(((N[:,1]<.35)&(V[:,2]>-.02))[:,None],h2(0xf4f4f0),C)
    def mall(V,N,C,n0,n1,hr):
        d=np.linalg.norm(V-n1,axis=1);return np.where(((V[:,2]<n0[2]+.005)&(d<hr*2.3)&(d>hr*1.75))[:,None],h2(0xf2f2ee),C)
    def crn(V,N,C,n0,n1,hr):C=np.where(((V[:,1]>n1[1]+hr*.35)&(V[:,2]<n0[2]))[:,None],h2(0xb5261e),C);d=n1-n0;t=((V-n0)@d)/(d@d);return np.where(((t>.12)&(t<.80)&(V[:,2]<n0[2]+.02))[:,None],h2(0x1a1a1c),C)
    bird('magpie','까치',.24,.052,.56,.15,0x14161c,0xf4f4f0,0x18202e,0x10202a,0x0f1014,tail=(1.05,.42,-.12),bill=(.13,.20,0x111111),legs=(.055,0x1a1a1a),tip=None,taper=.75,headc=0x0f1014,paint=pie,info=dict(flap=5.5,spd=9))
    bird('crow','까마귀',.34,.070,1.0,.22,0x16171c,0x16171c,0x17181f,0x131418,0x131418,tail=(.55,.42,0),bill=(.17,.24,0x0d0d0d),legs=(.06,0x111111),taper=.7,fingers=1,info=dict(flap=3.6,spd=11))
    bird('kestrel','황조롱이',.23,.050,.76,.13,0xa9643a,0xe0c9a4,0xa8623a,0x8a93a0,0x8a93a0,tail=(.75,.36,-.1),bill=(.06,.16,0x3a3f48),legs=(.02,0xd8a52c),tip=0x2a2320,headc=0x8a93a0,taper=.42,sweep=.42,info=dict(flap=6,spd=9))
    bird('vulture','독수리',.80,.165,2.75,.58,0x2f2622,0x3a2f29,0x2c2420,0x2a221e,0x6a5a50,tail=(.32,.42,-.08),bill=(.10,.20,0x5a5a60),legs=(.10,0x8a8a86),headc=0x5d4e46,taper=.82,sweep=.12,fingers=1,info=dict(flap=1.5,spd=12))
    bird('egret','중대백로',.44,.085,1.5,.30,0xf7f7f3,0xf7f7f3,0xf8f8f4,0xf5f5f0,0xf7f7f3,neck=(.46,1.15,.020),bill=(.27,.13,0xe0a81e),legs=(.40,0x1c1c1c),tail=(.22,.26,0),taper=.72,sweep=.2,info=dict(flap=2.3,spd=9))
    bird('crane','두루미',.68,.135,2.35,.42,0xf6f6f3,0xf6f6f3,0xf7f7f4,0xf2f2ee,0xf6f6f3,neck=(.62,1.20,.030),bill=(.23,.11,0x6d6a4e),legs=(.62,0x222222),tail=(.24,.34,0),tip=0x1a1a1c,taper=.72,sweep=.15,fingers=1,headc=0xf4f4f0,paint=crn,info=dict(flap=1.9,spd=13))
    bird('goose','쇠기러기',.52,.110,1.45,.26,0x6d5c4c,0xa7998a,0x6a5a4c,0x3e352e,0x5a4a3e,neck=(.22,.62,.034),bill=(.10,.22,0xe08a5a),legs=(.06,0xe08030),tail=(.2,.3,0),tip=0x2b2622,taper=.55,sweep=.3,info=dict(flap=3.4,spd=16))
    bird('duck','청둥오리',.40,.092,.90,.17,0x8d8a86,0xc9c6c0,0x7c746a,0x2a2a2c,0x14573a,neck=(.12,.85,.030),bill=(.14,.24,0xd8b22c),legs=(.03,0xe08030),tail=(.2,.28,0),tip=0x4a453f,headc=0x155a3c,taper=.5,sweep=.35,paint=mall,info=dict(flap=7,spd=15))
    bird('swallow','제비',.115,.022,.33,.055,0x18243c,0xf2ede2,0x1a2236,0x182036,0x18243c,tail=(.85,.5,.55),bill=(.05,.2,0x111111),taper=.22,sweep=.62,info=dict(flap=8,spd=13))
    bird('tit','박새',.10,.028,.22,.055,0x6d7f72,0xeeeade,0x5a6a74,0x39424c,0x121214,tail=(.55,.3,0),bill=(.08,.16,0x151515),legs=(.016,0x4a5560),headc=0x141416,taper=.7,info=dict(flap=13,spd=8))
if __name__=='__main__':
    build();head=[];body=b''
    for n,(V,N,F,C,A,info) in SP.items():
        sc=float(np.abs(V).max());N=N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-9)
        head.append(dict(id=n,n=len(V),t=len(F),s=sc,o=len(body),**info))
        for a in((V/sc*32767).round().astype('<i2'),(N*127).round().astype('i1'),C.round().astype('u1'),A.round().astype('u1'),F.astype('<u2')):
            body+=a.tobytes();body+=b'\0'*(-len(body)%4)
    j=json.dumps(head,ensure_ascii=False).encode();j+=b' '*(-len(j)%4);open(OUT,'wb').write(struct.pack('<I',len(j))+j+body);print('wild.bin',os.path.getsize(OUT)//1024,'KB')
