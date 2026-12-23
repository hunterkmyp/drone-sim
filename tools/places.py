# 넓은 구역의 정자 · 산불 감시탑 · 호수 나루를 만들어 assets/places.glb 로 내보낸다. 도형 도구는 models.py 앞부분을 빌려 쓴다.
import os,math
HERE=os.path.dirname(os.path.abspath(__file__));src=open(os.path.join(HERE,'models.py'),encoding='utf-8').read();__file__=os.path.join(HERE,'models.py')
exec(src[:src.index('def empty(')]);OUT=os.path.join(HERE,'..','assets','places.glb')
stone=lambda:mat('pstone',0x9a968c,.9);red=lambda:mat('pwood',0x8a3f2a,.7);plank=lambda:mat('pplank',0x8f6f4c,.8);tile=lambda:mat('ptile',0x3a4148,.65);green=lambda:mat('pgreen',0x2f6b57,.6);cream=lambda:mat('pcream',0xe8dfc8,.7);iron=lambda:mat('piron',0x8e979c,.5,.6);panel=lambda:mat('ppanel',0xd9dcd6,.6);roofr=lambda:mat('proof',0xb5432a,.6);win=lambda:mat('pwin',0x16242c,.12,.3)
# ---- 육각 정자(처마 지름 약 7m) ----
b=B('pavilion');N=6
b.cyl(stone(),3.1,.5,(0,0,.05),n=6);b.cyl(plank(),2.75,.14,(0,0,.37),n=6)
P=[(math.cos(i/N*2*pi)*2.35,math.sin(i/N*2*pi)*2.35) for i in range(N)]
for x,y in P:b.cyl(stone(),.2,.16,(x,y,.5),n=10);b.cyl(red(),.115,2.5,(x,y,1.75),n=12)
for i in range(N):
    a,c=P[i],P[(i+1)%N];b.rod(green(),(*a,2.9),(*c,2.9),.10,6);b.rod(red(),(*a,2.68),(*c,2.68),.05,6)
    if i!=1:
        b.rod(red(),(*a,1.0),(*c,1.0),.045,6);b.rod(red(),(*a,.62),(*c,.62),.035,6)
        for t in(.2,.4,.6,.8):b.rod(red(),(a[0]+(c[0]-a[0])*t,a[1]+(c[1]-a[1])*t,.45),(a[0]+(c[0]-a[0])*t,a[1]+(c[1]-a[1])*t,1.0),.022,5)
V=[];F=[];K=7;S2=8   # 처마 끝이 들린 기와지붕
for k in range(K):
    t=k/(K-1);r=3.6*(1-t)+.12;z=3.02+1.75*t**1.55
    for i in range(N*S2):
        a=i/(N*S2)*2*pi;q=(i%S2)/S2*2-1;ri=r*math.cos(pi/N)/math.cos((q)*pi/N);ri*=1+.05*q*q*(1-t);V.append((ri*math.cos(a+pi/N*1-pi/N),ri*math.sin(a),z+.34*abs(q)**2.6*(1-t)**1.5))
# 꼭짓점 방향(기둥)과 맞추기 위해 30도 돌린다
c,s=math.cos(pi/N),math.sin(pi/N);V=[(x*c-y*s,x*s+y*c,z) for x,y,z in V];M_=N*S2
for k in range(K-1):
    for i in range(M_):j=(i+1)%M_;F.append((k*M_+i,k*M_+j,(k+1)*M_+j,(k+1)*M_+i))
b.mesh(tile(),V,F,True);b.mesh(cream(),[(x*.985,y*.985,z-.09) for x,y,z in V[:M_*3]],[f[::-1] for f in F[:M_*2]],True)
for i in range(N):
    a=i/N*2*pi
    pts=[V[k*M_+((i*S2+S2//2)%M_)] for k in range(K)]
    for p,q in zip(pts,pts[1:]):b.rod(tile(),(p[0],p[1],p[2]+.05),(q[0],q[1],q[2]+.05),.085,6)
b.sph(tile(),.2,(0,0,4.95),(1,1,1.3),10);b.cyl(tile(),.2,.3,(0,0,4.75),n=10);b.done()
# ---- 산불 감시탑(높이 약 15m) ----
b=B('tower');H=11.5;w0,w1=2.1,1.35
for sx in(-1,1):
    for sy in(-1,1):b.rod(iron(),(sx*w0,sy*w0,-.6),(sx*w1,sy*w1,H),.085,8);b.box(stone(),(.7,.7,.7),(sx*w0,sy*w0,-.15))
lv=[0,2.9,5.8,8.7,H];W_=lambda z:w0+(w1-w0)*z/H
for z0,z1 in zip(lv,lv[1:]):
    a,c=W_(z0),W_(z1)
    for q in range(4):
        R=lambda x,y:[(x,y),(-y,x),(-x,-y),(y,-x)][q]
        b.rod(iron(),(*R(-c,-c),z1),(*R(c,-c),z1),.045,6);b.rod(iron(),(*R(-a,-a),z0),(*R(c,-c),z1),.03,5);b.rod(iron(),(*R(a,-a),z0),(*R(-c,-c),z1),.03,5)
b.box(plank(),(4.4,4.4,.14),(0,0,H));b.box(panel(),(2.7,2.7,1.0),(0,0,H+.55),bevel=.03,seg=1);b.box(win(),(2.62,2.62,.95),(0,0,H+1.5))
for sx in(-1,1):
    for sy in(-1,1):b.box(panel(),(.12,.12,1.0),(sx*1.3,sy*1.3,H+1.5))
    b.box(panel(),(.08,2.7,.08),(sx*1.32,0,H+1.5));b.box(panel(),(2.7,.08,.08),(0,sx*1.32,H+1.5))
b.cyl(roofr(),2.45,.95,(0,0,H+2.5),(0,0,pi/4),4,.12);b.rod(iron(),(0,0,H+2.9),(0,0,H+4.6),.03,6);b.sph(mat('ledred',0xff2a1a,.4,0,4),.07,(0,0,H+4.65),n=8)
for q in range(4):
    R=lambda x,y:[(x,y),(-y,x),(-x,-y),(y,-x)][q]
    for z in(.55,1.05):b.rod(iron(),(*R(-2.15,-2.15),H+z),(*R(2.15,-2.15),H+z),.025,5)
    for x in(-2.15,-.7,.7):b.rod(iron(),(*R(x,-2.15),H),(*R(x,-2.15),H+1.05),.025,5)
for i in range(34):b.rod(iron(),(-.28,-w0-.1+(w0-w1)*(i*.34)/H,.2+i*.34),(.28,-w0-.1+(w0-w1)*(i*.34)/H,.2+i*.34),.015,4)
for s in(-1,1):b.rod(iron(),(s*.28,-w0-.1,0),(s*.28,-w1-.1,H),.022,5)
b.done()
# ---- 나루(길이 14m, +y 로 뻗음, 원점=물가) ----
b=B('pier');rng=random.Random(3)
for i in range(46):b.box(plank(),(1.9+rng.uniform(-.05,.05),.27,.05),(rng.uniform(-.03,.03),i*.3+.1,.42+rng.uniform(-.006,.006)),(0,0,rng.uniform(-.012,.012)))
for y in(1,4.4,7.8,11.2,13.6):
    for s in(-1,1):b.cyl(red(),.085,2.9,(s*.92,y,-.55),n=8)
    b.box(plank(),(2.1,.14,.14),(0,y,.32))
for s in(-1,1):b.box(plank(),(.12,13.8,.12),(s*.8,6.9,.34))
b.done()
tri=lambda o:sum(len(p.vertices)-2 for p in o.data.polygons)
for o in S.objects:
    if o.type=='MESH':print(o.name,tri(o),[round(v,1) for v in o.dimensions])
bpy.ops.export_scene.gltf(filepath=OUT,export_format='GLB',export_apply=True,export_yup=True,export_texcoords=False,export_animations=False,export_cameras=False,export_lights=False);print(os.path.getsize(OUT)//1024,'KB')
