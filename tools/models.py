# 블렌더(bpy)로 기체 10종 · 게이트 · 시설물 · 터널을 만들어 assets/models.glb 로 내보낸다.
# 실행: python models.py  (또는 blender -b -P models.py)
# 좌표: 블렌더 x=게임 x, y=-게임 z(앞쪽 +y), z=게임 y
import bpy,bmesh,math,os,random
from mathutils import Vector,Matrix
HERE=os.path.dirname(os.path.abspath(__file__));OUT=os.path.join(HERE,'..','assets','models.glb')
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene;pi=math.pi
def lin(h):
    f=lambda c:c/12.92 if c<=.04045 else((c+.055)/1.055)**2.4
    return tuple(f(((h>>s)&255)/255) for s in(16,8,0))
MT={}
def mat(name,col,ro=.5,me=0,em=0,al=1):
    if name in MT:return MT[name]
    m=bpy.data.materials.new(name);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];c=lin(col)
    b.inputs['Base Color'].default_value=(*c,al);b.inputs['Roughness'].default_value=ro;b.inputs['Metallic'].default_value=me
    if em:b.inputs['Emission Color'].default_value=(*c,1);b.inputs['Emission Strength'].default_value=em
    if al<1:b.inputs['Alpha'].default_value=al;m.surface_render_method='BLENDED'
    MT[name]=m;return m
carbon=lambda:mat('carbon',0x1b1e22,.38,.25)
black=lambda:mat('black',0x14171a,.55)
rubber=lambda:mat('rubber',0x202326,.9)
steel=lambda:mat('steel',0xb9c0c6,.28,.95)
dark=lambda:mat('darkmetal',0x3a4046,.35,.8)
copper=lambda:mat('copper',0xb8703a,.35,.9)
glass=lambda:mat('lens',0x0a1420,.06,.4)
white=lambda:mat('white',0xe9edef,.42)
orange=lambda:mat('orange',0xf25c05,.45)
ledr=lambda:mat('ledred',0xff2a1a,.4,0,4)
ledg=lambda:mat('ledgreen',0x25ff6a,.4,0,4)
ledw=lambda:mat('ledwhite',0xffffff,.4,0,5)
class B:  # 여러 도형을 재질별로 모아 한 물체로 만든다
    def __init__(s,name,parent=None,loc=(0,0,0)):
        s.name=name;s.parts=[];s.parent=parent;s.loc=loc
    def _add(s,bm,m,M,smooth=False,bevel=0,seg=2):
        if bevel:
            bmesh.ops.bevel(bm,geom=[e for e in bm.edges if e.is_manifold and e.calc_face_angle(0)>.6],offset=bevel,segments=seg,profile=.6,affect='EDGES',clamp_overlap=True)
            smooth=True
        for f in bm.faces:f.smooth=smooth
        bm.transform(M);me=bpy.data.meshes.new('t');bm.to_mesh(me);bm.free();me.materials.append(m)
        s.parts.append(bpy.data.objects.new('t',me));return s
    def box(s,m,size,loc=(0,0,0),rot=(0,0,0),bevel=0,seg=2,taper=None):
        bm=bmesh.new();bmesh.ops.create_cube(bm,size=1)
        for v in bm.verts:
            v.co=Vector((v.co.x*size[0],v.co.y*size[1],v.co.z*size[2]))
            if taper:   # (앞쪽 폭 배율, 앞쪽 높이 배율, 위쪽 폭 배율)
                if v.co.y>0:v.co.x*=taper[0];v.co.z*=taper[1]
                if v.co.z>0:v.co.x*=taper[2];v.co.y*=(1+taper[2])/2
        from mathutils import Euler
        return s._add(bm,m,Matrix.Translation(loc)@Euler(rot).to_matrix().to_4x4(),False,bevel,seg)
    def cyl(s,m,r,h,loc=(0,0,0),rot=(0,0,0),n=16,r2=None,bevel=0,cap=True):
        from mathutils import Euler
        bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=cap,segments=n,radius1=r,radius2=r if r2 is None else r2,depth=h)
        s._add(bm,m,Matrix.Translation(loc)@Euler(rot).to_matrix().to_4x4(),True,bevel,1);me=s.parts[-1].data
        for p in me.polygons:
            if len(p.vertices)>4:p.use_smooth=False
        return s
    def sph(s,m,r,loc=(0,0,0),sc=(1,1,1),n=16):
        bm=bmesh.new();bmesh.ops.create_uvsphere(bm,u_segments=n,v_segments=max(6,n*2//3),radius=r)
        return s._add(bm,m,Matrix.Translation(loc)@Matrix.Diagonal((*sc,1)),True)
    def tor(s,m,R,r,loc=(0,0,0),rot=(0,0,0),n=32,k=8,sq=1):
        from mathutils import Euler
        bm=bmesh.new();vs=[]
        for i in range(n):
            a=i/n*2*pi;row=[]
            for j in range(k):
                b=j/k*2*pi;q=R+r*math.cos(b);row.append(bm.verts.new((q*math.cos(a),q*math.sin(a),r*sq*math.sin(b))))
            vs.append(row)
        for i in range(n):
            for j in range(k):bm.faces.new((vs[i][j],vs[(i+1)%n][j],vs[(i+1)%n][(j+1)%k],vs[i][(j+1)%k]))
        return s._add(bm,m,Matrix.Translation(loc)@Euler(rot).to_matrix().to_4x4(),True)
    def rod(s,m,a,b,r,n=8,r2=None):
        a=Vector(a);b=Vector(b);d=b-a;bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r,radius2=r if r2 is None else r2,depth=d.length)
        return s._add(bm,m,Matrix.Translation((a+b)/2)@d.to_track_quat('Z','Y').to_matrix().to_4x4(),True)
    def poly(s,m,pts,h,loc=(0,0,0),bevel=0):   # 평면 윤곽을 두께 h 로 민다
        bm=bmesh.new();vs=[bm.verts.new((x,y,0)) for x,y in pts];f=bm.faces.new(vs)
        g=bmesh.ops.extrude_face_region(bm,geom=[f]);bmesh.ops.translate(bm,verts=[v for v in g['geom'] if isinstance(v,bmesh.types.BMVert)],vec=(0,0,h))
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces);return s._add(bm,m,Matrix.Translation(loc),False,bevel,1)
    def mesh(s,m,V,F,smooth=True,M=None):
        bm=bmesh.new();vs=[bm.verts.new(v) for v in V]
        for f in F:bm.faces.new([vs[i] for i in f])
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces);return s._add(bm,m,M or Matrix(),smooth)
    def done(s):
        for p in s.parts:S.collection.objects.link(p)
        bpy.ops.object.select_all(action='DESELECT')
        for p in s.parts:p.select_set(True)
        bpy.context.view_layer.objects.active=s.parts[0]
        if len(s.parts)>1:bpy.ops.object.join()
        o=bpy.context.object;o.name=s.name;o.data.name=s.name;o.location=s.loc
        if s.parent:o.parent=s.parent
        return o
def empty(name,parent=None,loc=(0,0,0)):
    o=bpy.data.objects.new(name,None);S.collection.objects.link(o);o.location=loc;o.parent=parent;return o
def blade(b,m,R,n=2,ch=.2,th=.012,twist=.42,z=0,d=1):   # 비틀린 프로펠러 날
    for k in range(n):
        A=k/n*2*pi;V=[];F=[];K=7
        for i in range(K+1):
            t=i/K;r=R*(.1+.9*t);c=R*ch*(.55+1.5*t-1.55*t*t*t+.1)*(1 if i<K else .35);an=twist*(1.15-t)*d
            for u,w in((-.42,0),(.0,1),(.58,0),(.0,-.4)):
                x=r;y=c*u;zz=R*th*w*(1.4-t);y2=y*math.cos(an)-zz*math.sin(an);z2=y*math.sin(an)+zz*math.cos(an)
                V.append((x*math.cos(A)-y2*math.sin(A),x*math.sin(A)+y2*math.cos(A),z+z2))
        for i in range(K):
            for j in range(4):F.append((i*4+j,i*4+(j+1)%4,i*4+4+(j+1)%4,i*4+4+j))
        F.append((3,2,1,0));q=K*4;F.append((q,q+1,q+2,q+3));b.mesh(m,V,F)
def motor(b,x,y,z,r,h,bell):
    b.cyl(black(),r*1.02,h*.3,(x,y,z+h*.15),n=16);b.cyl(copper(),r*.8,h*.22,(x,y,z+h*.4),n=12)
    b.cyl(bell,r,h*.5,(x,y,z+h*.75),n=18,bevel=r*.12);b.cyl(steel(),r*.2,h*.35,(x,y,z+h*1.15),n=8)
def prop(root,i,x,y,z,R,n,m,d,ch=.2):
    b=B(f'P{i}',root,(x,y,z));blade(b,m,R,n,ch,d=d);b.cyl(black(),R*.11,R*.1,n=12,bevel=R*.015);b.done()
def cam(b,x,y,z,r,shell):
    b.box(shell,(r*2.2,r*1.7,r*2),(x,y,z),bevel=r*.35);b.cyl(black(),r*.8,r*.7,(x,y+r*1.0,z),(pi/2,0,0),n=18);b.sph(glass(),r*.66,(x,y+r*1.22,z),(1,.45,1),14);b.tor(steel(),r*.72,r*.07,(x,y+r*1.36,z),(pi/2,0,0),n=20,k=6)
def pos(n,arm):return [(math.sin((i+.5)/n*2*pi)*arm,-math.cos((i+.5)/n*2*pi)*arm) for i in range(n)]
def drone(idx,sp,n,col,kind):
    lift={'heavy':.22,'agri':.22,'insp':.2}.get(kind,0)*sp
    root=empty(f'D{idx}');g=empty(f'D{idx}_body',root,(0,0,lift));b=B(f'D{idx}_mesh',g);body=mat(f'body{idx}',col,.36)
    arm=sp*.33;R=sp*(.14 if n==6 else .18);PP=pos(n,arm);pz=sp*.07;u=sp
    pm=[mat('propgrey',0x2b3036,.4),mat('propclear',0xd6dde2,.3)]
    if kind in('toy','whoop','cine'):
        guard=body if kind!='cine' else black()
        if kind=='toy':
            b.box(body,(u*.26,u*.4,u*.11),(0,0,u*.02),bevel=u*.045,seg=3,taper=(.8,.85,.82));b.box(white(),(u*.17,u*.2,u*.035),(0,-u*.03,u*.075),bevel=u*.014)
            for i in range(5):
                for j in range(5):
                    if (i,j) in((0,1),(0,3),(1,1),(1,3),(3,0),(4,1),(4,2),(4,3),(3,4)):b.box(ledw(),(u*.014,u*.014,u*.006),((j-2)*u*.026,u*.035-(i)*u*.03,u*.094))
            cam(b,0,u*.195,u*.005,u*.032,black())
        else:
            for z in(-.012,.062):b.poly(carbon(),[(-.1*u,-.17*u),(.1*u,-.17*u),(.13*u,0),(.1*u,.19*u),(-.1*u,.19*u),(-.13*u,0)],u*.014,(0,0,z*u),bevel=u*.003)
            for x in(-.085,.085):
                for y in(-.14,.0,.15):b.cyl(orange() if kind=='cine' else steel(),u*.011,u*.07,(x*u,y*u,u*.034),n=8)
            b.box(mat('pcb',0x12402c,.5),(u*.11,u*.11,u*.01),(0,-.01*u,u*.018));b.box(black(),(u*.05,u*.05,u*.01),(0,-.01*u,u*.028))
            b.box(mat('batt',0x23282d,.6),(u*.13,u*.25,u*.075),(0,-u*.02,u*.115 if kind=='cine' else -u*.055),bevel=u*.012);b.box(body,(u*.135,u*.05,u*.078),(0,-u*.02,u*.115 if kind=='cine' else -u*.055),bevel=u*.006)
            if kind=='whoop':b.sph(body,u*.1,(0,u*.02,u*.075),(1,1.35,.75),18)
            cam(b,0,u*.2,u*.04,u*.034,black())
            if kind=='cine':cam(b,0,u*.13,u*.2,u*.05,dark());b.box(black(),(u*.1,u*.09,u*.03),(0,u*.1,u*.155),bevel=u*.006)
            for sx in(-1,1):b.rod(black(),(sx*u*.04,-u*.17,u*.03),(sx*u*.08,-u*.25,u*.17),u*.006);b.cyl(body,u*.016,u*.03,(sx*u*.08,-u*.25,u*.175),n=10)
        for i,(x,y) in enumerate(PP):
            for q in range(4):
                a=q*pi/2+pi/4;b.rod(guard,(x,y,u*.02),(x+math.cos(a)*R*1.07,y+math.sin(a)*R*1.07,u*.03),u*.009,6)
            H=u*(.1 if kind!='cine' else .12)
            b.cyl(guard,R*1.1,H,(x,y,u*.065),n=36,cap=False);b.cyl(guard,R*1.06,H,(x,y,u*.065),n=36,cap=False)
            b.tor(guard,R*1.085,u*.011,(x,y,u*.065+H/2),n=36,k=6);b.tor(guard,R*1.085,u*.011,(x,y,u*.065-H/2),n=36,k=6)
            if kind=='cine':b.tor(body,R*1.13,u*.012,(x,y,u*.065),n=36,k=6)
            motor(b,x,y,u*.02,R*.2,u*.055,steel() if kind=='cine' else body)
    elif kind=='ball':
        b.box(body,(u*.17,u*.22,u*.09),(0,0,0),bevel=u*.03,seg=3);b.box(black(),(u*.1,u*.17,u*.05),(0,0,u*.06),bevel=u*.01)
        for x,y in PP:b.rod(carbon(),(0,0,0),(x*.86,y*.86,u*.005),u*.016)
        for x,y in PP:motor(b,x*.86,y*.86,0,R*.2,u*.055,steel())
        # 오각·육각 그물 공
        bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=2,radius=1);bm.verts.ensure_lookup_table()
        R0=u*.56;cs=[f.calc_center_median().normalized()*R0 for f in bm.faces]
        for e in bm.edges:
            if len(e.link_faces)==2:
                i,j=[f.index for f in e.link_faces];b.rod(body if (i+j)%5 else white(),cs[i],cs[j],u*.0095,6)
        bm.free()
        for q in range(8):
            a=q/8*2*pi;b.sph(ledg(),u*.014,(math.cos(a)*R0*.55,math.sin(a)*R0*.55,-u*.02),n=8)
        for s_ in(-1,1):b.rod(carbon(),(0,0,s_*u*.03),(0,0,s_*u*.54),u*.012)
        PP=[(x*.86,y*.86) for x,y in PP]
    elif kind in('mini','camera','insp'):
        big=kind=='insp';k=1
        b.box(body,(u*.2,u*.42,u*.1),(0,-u*.01,u*.0),bevel=u*.035,seg=4,taper=(.78,.8,.82))
        b.box(mat('trim',0x596169,.4,.3) if kind!='mini' else mat('trim2',0x8d979f,.4),(u*.13,u*.2,u*.02),(0,-u*.06,u*.054),bevel=u*.009)
        b.box(black(),(u*.15,u*.06,u*.05),(0,-u*.2,u*.0),bevel=u*.012)
        for q in range(4):b.sph(ledg(),u*.0055,((q-1.5)*u*.02,-u*.232,u*.008),n=6)
        for sx in(-1,1):b.sph(glass(),u*.017,(sx*u*.05,u*.19,u*.022),(1,.5,1),10);b.sph(glass(),u*.012,(sx*u*.04,-u*.05,-u*.052),(1,1,.5),8)
        for i in range(5):b.box(black(),(u*.2,u*.008,u*.01),(0,-u*.11+i*u*.02,u*.022))
        for x,y in PP:
            f=1 if y>0 else -1;sx=1 if x>0 else -1
            b.box(body,(u*.05,u*.07,u*.05),(sx*u*.095,f*u*.13,u*.0),(0,0,-sx*f*.5),bevel=u*.014)
            b.rod(body if kind!='insp' else carbon(),(sx*u*.09,f*u*.13,u*.005),(x,y,u*.012),u*.021,12,u*.016)
            b.cyl(body,R*.24,u*.045,(x,y,u*.012),n=18,bevel=u*.006);motor(b,x,y,u*.026,R*.21,u*.042,dark())
            b.sph(ledr() if f>0 else ledg(),u*.009,(x,y,-u*.014),(1,1,.6),8)
            if not big:b.box(body,(u*.016,u*.03,u*.06),(x,y,-u*.035),bevel=u*.006)
        gy=u*.2;gz=-u*.075;b.box(dark(),(u*.08,u*.03,u*.02),(0,gy-u*.04,-u*.045),bevel=u*.005)
        b.rod(dark(),(u*.055,gy-u*.02,-u*.045),(u*.055,gy,gz),u*.009);b.cyl(dark(),u*.02,u*.02,(u*.05,gy,gz),(0,pi/2,0),n=14)
        cam(b,0,gy,gz,u*.032,black())
        if big:
            cam(b,-u*.085,gy,gz,u*.026,dark());b.cyl(white(),u*.05,u*.035,(0,-u*.05,u*.085),n=24,bevel=u*.012);b.cyl(black(),u*.018,u*.05,(0,-u*.05,u*.05),n=10)
            for sx in(-1,1):b.rod(black(),(sx*u*.07,-u*.18,u*.04),(sx*u*.09,-u*.21,u*.19),u*.006)
            b.box(orange(),(u*.202,u*.03,u*.03),(0,u*.06,u*.022),bevel=u*.005)
    elif kind=='race':
        for x,y in PP:
            d=Vector((x,y,0)).normalized();q=Vector((-d.y,d.x,0))
            P=[d*u*.03+q*u*.04,d*u*.03-q*u*.04,d*arm*.9-q*u*.022,d*arm*1.06-q*u*.03,d*arm*1.1,d*arm*1.06+q*u*.03,d*arm*.9+q*u*.022]
            b.poly(carbon(),[(p.x,p.y) for p in P],u*.02,(0,0,-u*.02),bevel=u*.003)
            b.box(ledr() if y<0 else mat('ledblue',0x2a7fff,.4,0,4),(u*.012,u*.09,u*.006),(x*.62,y*.62,u*.004),(0,0,math.atan2(-x,y)))
            motor(b,x,y,0,R*.22,u*.055,body)
        for z in(-.03,.058):b.poly(carbon(),[(-.055*u,-.2*u),(.055*u,-.2*u),(.07*u,-.05*u),(.06*u,.17*u),(.03*u,.21*u),(-.03*u,.21*u),(-.06*u,.17*u),(-.07*u,-.05*u)],u*.014,(0,0,z*u),bevel=u*.003)
        for x in(-.048,.048):
            for y in(-.17,-.05,.07,.16):b.cyl(body,u*.009,u*.075,(x*u,y*u,u*.022),n=8)
        b.box(mat('pcb',0x12402c,.5),(u*.085,u*.085,u*.009),(0,0,-u*.005));b.box(black(),(u*.04,u*.04,u*.01),(0,0,u*.004));b.box(mat('pcb',0x12402c),(u*.07,u*.07,u*.008),(0,0,u*.022))
        b.box(mat('batt',0x23282d,.6),(u*.1,u*.24,u*.075),(0,-u*.02,u*.112),bevel=u*.01);b.box(body,(u*.106,u*.045,u*.081),(0,-u*.04,u*.112),bevel=u*.005);b.box(white(),(u*.102,u*.05,u*.06),(0,u*.05,u*.112),bevel=u*.004)
        cam(b,0,u*.19,u*.018,u*.03,body)
        for x,y in((-.05,-.22),):b.rod(black(),(x*u,-u*.18,u*.05),(x*u*1.6,-u*.29,u*.17),u*.006);b.cyl(body,u*.021,u*.034,(x*u*1.6,-u*.29,u*.18),n=12,bevel=u*.005)
        for sx in(-1,1):b.rod(orange(),(sx*u*.03,-u*.19,0),(sx*u*.09,-u*.3,u*.06),u*.004)
    elif kind in('heavy','agri'):
        b.cyl(carbon(),u*.13,u*.014,(0,0,-u*.02),n=n*2);b.cyl(carbon(),u*.13,u*.014,(0,0,u*.026),n=n*2)
        for i in range(n*2):
            a=i/(n*2)*2*pi;b.cyl(orange(),u*.006,u*.045,(math.cos(a)*u*.115,math.sin(a)*u*.115,u*.003),n=8)
        b.sph(body,u*.115,(0,0,u*.034),(1,1.15,.62),24);b.box(black(),(u*.08,u*.11,u*.045),(0,-u*.02,u*.095),bevel=u*.01)
        b.cyl(steel(),u*.004,u*.09,(u*.05,u*.03,u*.13),n=8);b.cyl(white(),u*.024,u*.014,(u*.05,u*.03,u*.18),n=18,bevel=u*.004)
        for i,(x,y) in enumerate(PP):
            b.rod(carbon(),(x*.18,y*.18,u*.003),(x,y,u*.003),u*.0125,14);d=Vector((x,y,0)).normalized()
            b.box(dark(),(u*.034,u*.06,u*.036),tuple(d*u*.15+Vector((0,0,u*.003))),(0,0,math.atan2(-x,y)),bevel=u*.006)
            b.cyl(dark(),R*.2,u*.03,(x,y,u*.003),n=18,bevel=u*.004);motor(b,x,y,u*.018,R*.2,u*.042,dark())
            b.sph(ledr() if y>0 else ledg(),u*.009,(x,y,-u*.018),(1,1,.6),8)
            b.box(orange() if y>0 else white(),(u*.029,u*.05,u*.029),(x*.72,y*.72,u*.003),(0,0,math.atan2(-x,y)))
        for sx in(-1,1):
            b.rod(carbon(),(sx*u*.07,0,-u*.02),(sx*u*.19,0,-lift+u*.015),u*.0085,10);b.rod(carbon(),(sx*u*.19,-u*.2,-lift+u*.013),(sx*u*.19,u*.2,-lift+u*.013),u*.0085,10)
            for f in(-1,1):b.rod(rubber(),(sx*u*.19,f*u*.2,-lift+u*.013),(sx*u*.19,f*u*.14,-lift+u*.013),u*.013,10);b.rod(carbon(),(sx*u*.13,0,-u*.1),(sx*u*.19,f*u*.1,-lift+u*.013),u*.005,8)
        if kind=='agri':
            t=mat('tank',0xf3f7f8,.25,0,0,.72);b.cyl(t,u*.095,u*.1,(0,0,-u*.1),n=28,bevel=u*.022);b.cyl(mat('liquid',0x58b7a4,.2),u*.086,u*.05,(0,0,-u*.12),n=28,bevel=u*.012);b.cyl(orange(),u*.028,u*.02,(0,u*.06,-u*.044),n=16)
            b.rod(steel(),(-u*.42,-u*.1,-u*.135),(u*.42,-u*.1,-u*.135),u*.006,8)
            for q in range(6):
                x=(q-2.5)*u*.16;b.cyl(orange(),u*.012,u*.02,(x,-u*.1,-u*.147),n=10);b.cyl(black(),u*.007,u*.016,(x,-u*.1,-u*.163),n=8,r2=u*.011)
            for sx in(-1,1):b.rod(rubber(),(sx*u*.06,-u*.05,-u*.14),(sx*u*.2,-u*.1,-u*.132),u*.005,6)
        else:b.box(white(),(u*.09,u*.13,u*.05),(0,0,-u*.055),bevel=u*.01)
    if kind=='insp':
        for sx in(-1,1):
            b.rod(carbon(),(sx*u*.07,0,-u*.03),(sx*u*.16,0,-lift+u*.014),u*.009,10);b.rod(rubber(),(sx*u*.16,-u*.18,-lift+u*.014),(sx*u*.16,u*.18,-lift+u*.014),u*.011,10)
    b.done()
    for i,(x,y) in enumerate(PP):prop(g,i,x,y,(pz if kind not in('ball',) else u*.062),R*(1 if kind not in('toy','whoop','cine') else .97),3 if kind in('race','cine','whoop','ball') else 2,pm[1] if kind in('toy','whoop') else (body if kind=='race' else pm[0]),1 if i%2 else -1,.24 if kind in('race','cine','whoop','ball') else .17)
for i,(sp,n,c,k) in enumerate([(.36,4,0x2a6fe0,'toy'),(.32,4,0xe0457a,'whoop'),(.44,4,0x2fc472,'ball'),(.5,4,0xc3ccd3,'mini'),(.75,4,0x3a434c,'camera'),(.5,4,0xffa21a,'cine'),(.6,4,0xff4322,'race'),(1.6,4,0xf2f5f7,'heavy'),(2.2,6,0xdfe5e8,'agri'),(1.3,4,0x4a545d,'insp')]):drone(i,sp,n,c,k)

# ---------- 게이트(반지름 1 = 통과 반지름, 게임에서 크기 맞춤) ----------
b=B('gate')
for i in range(24):   # 푹신한 테두리: 주황/흰색 번갈아
    a0=i/24*2*pi;a1=(i+1)/24*2*pi;V=[];F=[];K=4;L=10
    for q in range(K+1):
        a=a0+(a1-a0)*q/K
        for j in range(L):
            t=j/L*2*pi;r=1+.062*math.cos(t);V.append((r*math.cos(a),.062*1.35*math.sin(t),r*math.sin(a)))
    for q in range(K):
        for j in range(L):F.append((q*L+j,q*L+(j+1)%L,(q+1)*L+(j+1)%L,(q+1)*L+j))
    b.mesh(orange() if i%2 else white(),V,F)
for i in range(24):
    a=i/24*2*pi;b.box(dark(),(.02,.19,.15),(math.cos(a)*1.0,0,math.sin(a)*1.0),(0,-a,0),bevel=.006)
b.done()
b=B('gateled');b.tor(ledw(),.945,.014,(0,0,0),(pi/2,0,0),n=64,k=6);b.tor(ledw(),1.075,.010,(0,0,0),(pi/2,0,0),n=64,k=6);b.done()
b=B('gatepole');b.cyl(dark(),.055,1,(0,0,.5),n=14);b.done()
b=B('gatebase');b.cyl(dark(),.09,.22,(0,0,.11),n=16,bevel=.02)
for q in range(4):
    a=q*pi/2+pi/4;b.rod(dark(),(0,0,.16),(math.cos(a)*.62,math.sin(a)*.62,.03),.03,8);b.cyl(rubber(),.07,.05,(math.cos(a)*.62,math.sin(a)*.62,.025),n=12);b.box(mat('sandbag',0xb99a5b,.95),(.36,.2,.12),(math.cos(a)*.4,math.sin(a)*.4,.13),(0,0,a),bevel=.05,seg=3)
b.done()

# ---------- 시설물 ----------
wood=lambda:mat('wood',0x9a6b42,.8);woodd=lambda:mat('woodd',0x6d472a,.85);roof=lambda:mat('roof',0x3f6a63,.45,.3);wall=lambda:mat('wall',0xe8e2d2,.85)
b=B('hut')   # 조종사 쉼터: 목재 데크 · 골함석 지붕 · 큰 창
b.box(woodd(),(8.4,6.6,.18),(0,0,.14))
for i in range(28):b.box(wood(),(8.4,.215,.05),(0,-3.2+i*.237,.25),bevel=.008,seg=1)
b.box(wall(),(5.6,3.4,2.5),(-1,1.2,1.5))
for i in range(19):b.box(wood(),(.05,3.46,.05),(-3.8+i*.311,1.2,2.76))
for sx in(-3.82,1.82):
    for y in(-.52,2.92):b.box(woodd(),(.16,.16,2.6),(sx,y,1.5),bevel=.015)
for x in(-2.6,-.7):
    b.box(woodd(),(1.6,.1,1.2),(x,-.52,1.75),bevel=.015);b.box(mat('window',0x27424f,.08,.5),(1.42,.12,1.02),(x,-.53,1.75));b.box(woodd(),(.05,.14,1.02),(x,-.53,1.75))
b.box(woodd(),(1.0,.1,2.05),(1.0,-.52,1.3),bevel=.015);b.box(mat('door',0xd9702e,.5),(.86,.12,1.92),(1.0,-.53,1.28),bevel=.01);b.sph(steel(),.035,(1.33,-.62,1.28),n=10)
def slab(x0,x1,y0,z0,y1,z1,m,n):
    V=[];F=[]
    for i in range(n+1):
        x=x0+(x1-x0)*i/n;z=.035*math.sin(i*pi/2)
        V+=[(x,y0,z0+z),(x,y1,z1+z)]
    for i in range(n):F.append((2*i,2*i+2,2*i+3,2*i+1))
    b.mesh(m,V,F,False);b.mesh(m,[(x,y,z-.05) for x,y,z in V],F,False)
slab(-4.5,4.5,-3.6,2.75,1.2,3.95,roof(),108);slab(-4.5,4.5,3.4,2.95,1.2,3.95,roof(),108);b.box(roof(),(9.05,.3,.07),(0,1.2,3.97),bevel=.02)
for x in(-4.1,0,4.1):b.box(woodd(),(.14,.14,2.6),(x,-3.1,1.55),bevel=.015);b.box(woodd(),(.1,.1,.75),(x,-2.85,2.55),(.8,0,0))
b.box(woodd(),(8.6,.14,.16),(0,-3.1,2.78),bevel=.01);b.mesh(wall(),[(-3.8,-.5,2.75),(-3.8,2.9,2.75),(-3.8,1.2,3.85)],[(0,1,2)],False);b.mesh(wall(),[(1.8,-.5,2.75),(1.8,2.9,2.75),(1.8,1.2,3.85)],[(0,1,2)],False)
for y0 in(-1,0,1):  # 작업대와 선반
    pass
b.box(wood(),(1.9,.75,.06),(3.0,.6,1.05),bevel=.01)
for x in(2.15,3.85):
    for y in(.3,.9):b.box(woodd(),(.07,.07,.8),(x,y,.65))
b.box(black(),(.5,.36,.24),(2.6,.62,1.2),bevel=.03);b.box(orange(),(.42,.3,.2),(3.35,.6,1.18),bevel=.03);b.box(orange(),(.7,.5,.4),(3.1,2.0,.48),bevel=.04)
for i,x in enumerate((-2.9,-1.7)):   # 의자
    b.box(orange() if i else roof(),(.5,.5,.05),(x,-2.0,.72),bevel=.015);b.box(orange() if i else roof(),(.5,.05,.5),(x,-1.76,1.02),(-.2,0,0),bevel=.015)
    for dx in(-.2,.2):
        for dy in(-.2,.2):b.rod(steel(),(x+dx,-2.0+dy,.27),(x+dx,-2.0+dy,.7),.014)
b.done()
b=B('tent')  # 정비 천막
for x in(-1.5,1.5):
    for y in(-1.5,1.5):b.rod(steel(),(x,y,0),(x,y,2.2),.025);b.cyl(rubber(),.14,.12,(x,y,.06),n=12)
c=mat('canvas',0xf25c05,.8);c2=mat('canvasw',0xf1efe8,.8)
E=[(-1.6,-1.6,2.2),(1.6,-1.6,2.2),(1.6,1.6,2.2),(-1.6,1.6,2.2)]
for i in range(4):
    p,q=Vector(E[i]),Vector(E[(i+1)%4]);t=Vector((0,0,3.05));K=6
    for k in range(K):
        V=[];a,bb=k/K,(k+1)/K
        for h in(0,.35,.7,1):
            for w in(a,bb):
                e=p.lerp(q,w).lerp(t,h);e.z-=.16*math.sin(h*pi);V.append(tuple(e))
        b.mesh(c if (k+i*0)%2 else c2,V,[(0,1,3,2),(2,3,5,4),(4,5,7,6)],True)
    d=(q-p)
    for k in range(8):
        a,bb=p+d*(k/8),p+d*((k+1)/8);m=(a+bb)/2;b.mesh(c if k%2 else c2,[tuple(a),tuple(bb),(bb.x,bb.y,2.06),(m.x,m.y,1.96),(a.x,a.y,2.06)],[(0,1,2,3,4)],False)
b.box(wood(),(2.2,.8,.05),(0,.4,.86),bevel=.01)
for x in(-1,1):
    for y in(.1,.7):b.rod(steel(),(x,y,0),(x,y,.85),.018)
b.box(black(),(.62,.42,.2),(-.55,.42,.98),bevel=.03);b.box(mat('screen',0x1b5f8a,.2,0,1.2),(.5,.02,.3),(.1,.55,1.08),(-.25,0,0));b.box(black(),(.54,.02,.34),(.1,.565,1.075),(-.25,0,0),bevel=.005)
b.box(white(),(.3,.2,.12),(.75,.35,.95),bevel=.02);b.done()
b=B('table')
b.box(wood(),(1.9,.24,.05),(0,-.27,.76),bevel=.01)
for y in(0,.27):b.box(wood(),(1.9,.24,.05),(0,y,.76),bevel=.01)
for sy in(-1,1):b.box(wood(),(1.9,.27,.05),(0,sy*.78,.44),bevel=.01)
for x in(-.7,.7):
    b.box(woodd(),(.07,1.75,.09),(x,0,.4));b.box(woodd(),(.07,.8,.08),(x,0,.7))
    for sy in(-1,1):b.rod(woodd(),(x,sy*.62,0),(x,sy*.28,.74),.045,6)
b.done()
b=B('cone');b.box(orange(),(.36,.36,.03),(0,0,.015),bevel=.008);b.cyl(orange(),.13,.22,(0,0,.14),n=20,r2=.092);b.cyl(white(),.092,.12,(0,0,.31),n=20,r2=.062);b.cyl(orange(),.062,.12,(0,0,.43),n=20,r2=.03);b.done()
b=B('fence')
for x in(-1.5,1.5):b.box(woodd(),(.12,.12,1.15),(x,0,.52),bevel=.015)
for z in(.42,.86):b.box(wood(),(3.0,.045,.13),(0,-.06,z),bevel=.01)
b.done()
b=B('windpole');b.cyl(white(),.055,6,(0,0,3),n=14,r2=.035)
for i in range(4):b.cyl(orange(),.058-.0033*i*1.5+.002,.75,(0,0,.375+i*1.5),n=14,r2=.053-.0033*i*1.5+.002)
b.sph(steel(),.05,(0,0,6.03),n=12);b.cyl(mat('conc',0xa7a9a5,.9),.3,.12,(0,0,.06),n=20,bevel=.02);b.done()
b=B('sock')   # 바람자루: 원점=기둥 꼭대기, +y 로 뻗음 (게임에서 흔들림)
for i in range(5):
    V=[];F=[];L=16;K=3
    for q in range(K+1):
        t=(i+q/K)/5;r=.3-.15*t
        for j in range(L):a=j/L*2*pi;V.append((r*math.cos(a),.12+t*2.0,r*math.sin(a)))
    for q in range(K):
        for j in range(L):F.append((q*L+j,q*L+(j+1)%L,(q+1)*L+(j+1)%L,(q+1)*L+j))
    b.mesh(orange() if i%2==0 else white(),V,F)
b.tor(steel(),.3,.012,(0,.12,0),(pi/2,0,0),n=24,k=6);b.rod(steel(),(0,0,0),(0,.12,.3),.01);b.rod(steel(),(0,0,0),(0,.12,-.3),.01);b.done()
b=B('board')   # 안내판(판은 게임에서 글씨를 그림)
for x in(-1.15,1.15):b.box(woodd(),(.12,.12,2.3),(x,.08,1.1),bevel=.015)
b.box(woodd(),(2.7,.07,1.4),(0,0,1.5),bevel=.02);b.done()
b=B('rock0');random.seed(4)
def rock(name,seed):
    r=random.Random(seed);bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=3,radius=1);pl=[(Vector((r.gauss(0,1),r.gauss(0,1),r.gauss(0,1))).normalized(),r.uniform(.55,.92)) for _ in range(16)]
    for v in bm.verts:
        for n,d in pl:
            k=v.co.dot(n)-d
            if k>0:v.co-=n*k
        v.co*=1+r.uniform(-.012,.012)
    b=B(name);b._add(bm,mat('stone',0x8b8a84,.92),Matrix.Diagonal((1,.8,.62,1)),False);b.done()
b.parts=[];[rock(f'rock{i}',10+i) for i in range(3)]
# ---------- 터널 한 토막(20m, 폭10 높이10, 원점=가운데 바닥) ----------
conc=lambda:mat('tconc',0x767d83,.85);cyan=lambda:mat('tled',0x7fd8ff,.4,0,3.2)
b=B('tunnel')
b.box(conc(),(10.6,20,.3),(0,0,-.15));b.box(conc(),(10.6,20,.3),(0,0,10.15))
for sx in(-1,1):b.box(conc(),(.3,20,10),(sx*5.15,0,5))
for y in(-10,-5,0,5):
    for sx in(-1,1):b.box(dark(),(.24,.55,10),(sx*4.9,y+2.5,5),bevel=.05,seg=1);b.box(dark(),(.9,.5,.24),(sx*4.55,y+2.5,9.55),(0,sx*.78,0),bevel=.03,seg=1)
    b.box(dark(),(10,.55,.24),(0,y+2.5,9.9),bevel=.05,seg=1)
    for sx in(-1,1):b.box(conc(),(.1,4.2,2.9),(sx*4.97,y,2.0),bevel=.04,seg=1);b.box(conc(),(.1,4.2,2.9),(sx*4.97,y,6.9),bevel=.04,seg=1)
for sx in(-1,1):
    b.box(cyan(),(.06,20,.09),(sx*4.88,0,4.45));b.box(black(),(.09,20,.2),(sx*4.93,0,4.45))
    b.box(mat('tyel',0xe7a91c,.6),(.12,20,.015),(sx*4.2,0,.01))
    for k,(z,r) in enumerate(((8.5,.14),(8.95,.09),(8.1,.07))):
        b.rod(steel() if k else orange(),(sx*4.75,-10,z),(sx*4.75,10,z),r,12)
        for y in(-7.5,-2.5,2.5,7.5):b.tor(dark(),r*1.12,.025,(sx*4.75,y+.6,z),(pi/2,0,0),n=16,k=6)
for y in(-5,5):b.box(mat('tlamp',0xfff2d8,.4,0,3),(2.4,.28,.08),(0,y,9.86));b.box(dark(),(2.6,.42,.1),(0,y,9.93),bevel=.02,seg=1)
for y in range(-9,10,2):b.box(mat('twhite',0xdadfe2,.6),(.1,1,.012),(0,y,.008))
b.done()
for o in S.objects:
    if o.type=='MESH':o.data.validate()
tri=lambda o:sum(len(p.vertices)-2 for p in o.data.polygons)
for o in S.objects:
    if o.type=='MESH' and not o.name.startswith('P'):print(o.name,tri(o))
bpy.ops.export_scene.gltf(filepath=OUT,export_format='GLB',export_apply=True,export_yup=True,export_texcoords=False,export_animations=False,export_cameras=False,export_lights=False)
print('size',os.path.getsize(OUT))
