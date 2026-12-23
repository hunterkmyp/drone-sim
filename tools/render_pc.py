# 메인컴 블렌더(Cycles)로 굽는 그림들. 실행: blender -b -P render_pc.py -- <작업> [시험]
# 작업: lightwide(넓은 구역 빛) · bare(겨울 잎나무) · sky(구름 하늘) · trees(나무 16방향) · grass(풀밭 무늬·풀포기) · light(지형 그림자·빛)
import bpy,sys,os,json,math,numpy as np
from mathutils import Vector,Matrix
A=sys.argv[sys.argv.index('--')+1:];JOB=A[0];TEST='시험' in A or 'test' in A
HERE=os.path.dirname(os.path.abspath(__file__));W=os.path.join(HERE,'..','_work');os.makedirs(W,exist_ok=True)
PH=r'D:\Data\Assets\polyhaven\models'
SUN=Vector((.55,-.56,.62)).normalized()   # 블렌더 좌표(게임 x,y,z → x,-z,y)
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene;s.render.engine='CYCLES'
    p=bpy.context.preferences.addons['cycles'].preferences
    for t in('OPTIX','CUDA'):
        try:
            p.compute_device_type=t;p.get_devices()
            for d in p.devices:d.use=d.type==t
            s.cycles.device='GPU';break
        except Exception as e:print(e)
    s.cycles.use_denoising=True
    s.view_settings.view_transform='Standard';s.view_settings.look='None'
    return s
def nodes(tree):
    n=tree.nodes;l=tree.links
    def add(t,**k):
        x=n.new(t)
        for a,b in k.items():setattr(x,a,b)
        return x
    return n,l,add
def sun(st,ang=.6):
    d=bpy.data.lights.new('sun','SUN');d.energy=st;d.angle=math.radians(ang);d.color=(1,.945,.86)
    o=bpy.data.objects.new('sun',d);bpy.context.collection.objects.link(o);o.rotation_mode='QUATERNION';o.rotation_quaternion=SUN.to_track_quat('Z','Y');return o
def world(col,st):
    w=bpy.data.worlds.new('w');bpy.context.scene.world=w;w.use_nodes=True
    n,l,add=nodes(w.node_tree);n.clear();b=add('ShaderNodeBackground');b.inputs[0].default_value=(*col,1);b.inputs[1].default_value=st
    o=add('ShaderNodeOutputWorld');l.new(b.outputs[0],o.inputs[0]);return w
def cam_ortho(sc,loc,look,scale):
    c=bpy.data.cameras.new('c');c.type='ORTHO';c.ortho_scale=scale;c.clip_end=5000;o=bpy.data.objects.new('c',c);bpy.context.collection.objects.link(o)
    o.location=loc;o.rotation_mode='QUATERNION';o.rotation_quaternion=(Vector(look)-Vector(loc)).to_track_quat('-Z','Y');sc.camera=o;return o
def out(sc,name,w,h,alpha=False,smp=64):
    r=sc.render;r.resolution_x=w;r.resolution_y=h;r.resolution_percentage=100;r.film_transparent=alpha
    r.image_settings.file_format='PNG';r.image_settings.color_mode='RGBA' if alpha else 'RGB'
    sc.cycles.samples=smp;r.filepath=os.path.join(W,name);bpy.ops.render.render(write_still=True)
def load(name,node=0,mats_tint={}):
    d=os.path.join(PH,name);g=json.load(open(os.path.join(d,name+'_1k.gltf')));buf=os.path.join(d,g['buffers'][0]['uri'])
    def acc(i):
        a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];t={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']]
        k={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        x=np.fromfile(buf,t,a['count']*k,offset=v.get('byteOffset',0)+a.get('byteOffset',0));return x.reshape(-1,k) if k>1 else x
    nd=[n for n in g['nodes'] if 'mesh' in n][node];objs=[]
    for p in g['meshes'][nd['mesh']]['primitives']:
        P=acc(p['attributes']['POSITION']);U=acc(p['attributes']['TEXCOORD_0']);N=acc(p['attributes']['NORMAL']);I=acc(p['indices']).astype('i4')
        P=np.stack([P[:,0],-P[:,2],P[:,1]],-1);N=np.stack([N[:,0],-N[:,2],N[:,1]],-1)
        m=bpy.data.meshes.new(nd['name']);nt=len(I)//3
        m.vertices.add(len(P));m.vertices.foreach_set('co',P.ravel().astype('f4'));m.loops.add(len(I));m.loops.foreach_set('vertex_index',I)
        m.polygons.add(nt);m.polygons.foreach_set('loop_start',np.arange(0,nt*3,3,dtype='i4'))
        uv=m.uv_layers.new();uu=U[I].copy();uu[:,1]=1-uu[:,1];uv.data.foreach_set('uv',uu.ravel().astype('f4'));m.update()
        m.normals_split_custom_set_from_vertices(N)
        gm=g['materials'][p['material']];pb=gm['pbrMetallicRoughness']
        im=g['images'][g['textures'][pb['baseColorTexture']['index']]['source']]['uri']
        mt=bpy.data.materials.new(gm['name']);mt.use_nodes=True;n,l,add=nodes(mt.node_tree);b=n['Principled BSDF']
        t=add('ShaderNodeTexImage');t.image=bpy.data.images.load(os.path.join(d,im));h=add('ShaderNodeHueSaturation')
        l.new(t.outputs[0],h.inputs['Color']);l.new(h.outputs[0],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.65
        for k,(hu,sa,va) in mats_tint.items():
            if k in gm['name']:h.inputs['Hue'].default_value=hu;h.inputs['Saturation'].default_value=sa;h.inputs['Value'].default_value=va
        if any(k in gm['name'] for k in('twig','leaves','grass','flower','dandelion')):
            tr=add('ShaderNodeBsdfTranslucent');mx=add('ShaderNodeMixShader');mx.inputs[0].default_value=.35;l.new(h.outputs[0],tr.inputs[0])
            if 'grass' in gm['name']:   # 검은 바탕 = 투명
                sp=add('ShaderNodeSeparateColor');l.new(t.outputs[0],sp.inputs[0]);gt=add('ShaderNodeMath',operation='GREATER_THAN');gt.inputs[1].default_value=.022
                l.new(sp.outputs[1],gt.inputs[0]);tp=add('ShaderNodeBsdfTransparent');m2=add('ShaderNodeMixShader');l.new(gt.outputs[0],m2.inputs[0]);l.new(tp.outputs[0],m2.inputs[1]);l.new(mx.outputs[0],m2.inputs[2])
            l.new(b.outputs[0],mx.inputs[1]);l.new(tr.outputs[0],mx.inputs[2]);l.new((m2 if 'grass' in gm['name'] else mx).outputs[0],n['Material Output'].inputs[0])
        m.materials.append(mt);o=bpy.data.objects.new(nd['name'],m);bpy.context.collection.objects.link(o);objs.append(o)
    return objs
def ground(col,z=0,size=400,cam=False):
    bpy.ops.mesh.primitive_plane_add(size=size,location=(0,0,z));o=bpy.context.object;m=bpy.data.materials.new('g');m.use_nodes=True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(*col,1);o.data.materials.append(m);o.visible_camera=cam;return o

if JOB=='sky':
    sc=reset();S=.25 if TEST else 1
    w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;n,l,add=nodes(w.node_tree);n.clear()
    sk=add('ShaderNodeTexSky');sk.sky_type='MULTIPLE_SCATTERING';sk.sun_disc=False
    sk.sun_elevation=math.asin(SUN.z);sk.sun_rotation=math.atan2(SUN.x,SUN.y);sk.altitude=300
    try:sk.air_density=1.0;sk.aerosol_density=.8;sk.ozone_density=1.6
    except Exception as e:print(e)
    b=add('ShaderNodeBackground');b.inputs[1].default_value=.10;o=add('ShaderNodeOutputWorld');l.new(sk.outputs[0],b.inputs[0]);l.new(b.outputs[0],o.inputs[0])
    sun(7.5,.5)
    # 구름층(단위 km)
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,2.0));c=bpy.context.object;c.scale=(44,44,1.3)
    m=bpy.data.materials.new('cloud');m.use_nodes=True;c.data.materials.append(m);n,l,add=nodes(m.node_tree);n.clear()
    geo=add('ShaderNodeNewGeometry');mp=add('ShaderNodeMapping');mp.inputs['Location'].default_value=(3.1,7.7,0);l.new(geo.outputs['Position'],mp.inputs['Vector'])
    def noise(sc_,det,ro,z=1):
        q=add('ShaderNodeMapping');q.inputs['Scale'].default_value=(1,1,z);l.new(mp.outputs[0],q.inputs['Vector'])
        x=add('ShaderNodeTexNoise');x.inputs['Scale'].default_value=sc_;x.inputs['Detail'].default_value=det;x.inputs['Roughness'].default_value=ro;l.new(q.outputs[0],x.inputs['Vector']);return x.outputs[0]
    def M(op,a,b_,clamp=False):
        x=add('ShaderNodeMath',operation=op,use_clamp=clamp)
        for i,v in enumerate((a,b_)):
            if isinstance(v,(int,float)):x.inputs[i].default_value=v
            else:l.new(v,x.inputs[i])
        return x.outputs[0]
    sep=add('ShaderNodeSeparateXYZ');l.new(geo.outputs['Position'],sep.inputs[0]);z=sep.outputs[2]
    hz=M('DIVIDE',M('SUBTRACT',z,1.36),1.05,True)               # 0 바닥 ~ 1 꼭대기
    big=noise(.52,2.5,.5,.0);det=noise(2.7,11,.66)
    cov=M('MULTIPLY',M('SUBTRACT',big,.515),3.6)                 # 뭉게구름 자리
    prof=M('SUBTRACT',cov,M('MULTIPLY',M('POWER',hz,1.3),.85))
    edge=M('SUBTRACT',prof,M('MULTIPLY',M('SUBTRACT',1,det),.62))
    base=M('MULTIPLY',hz,9,True)
    dens=M('MULTIPLY',M('MULTIPLY',M('ADD',edge,.16),5,True),M('MULTIPLY',base,11))
    v=add('ShaderNodeVolumeScatter');v.inputs['Anisotropy'].default_value=.25;v.inputs['Color'].default_value=(1,1,1,1);l.new(dens,v.inputs['Density'])
    o=add('ShaderNodeOutputMaterial');l.new(v.outputs[0],o.inputs['Volume'])
    sc.cycles.volume_bounces=24;sc.cycles.max_bounces=28
    ca=bpy.data.cameras.new('c');ca.type='PANO'
    try:ca.panorama_type='EQUIRECTANGULAR'
    except Exception:ca.cycles.panorama_type='EQUIRECTANGULAR'
    co=bpy.data.objects.new('c',ca);bpy.context.collection.objects.link(co);co.rotation_euler=(math.pi/2,0,0);sc.camera=co;ca.clip_end=1000
    out(sc,'sky_test.png' if TEST else 'sky.png',int(4096*S),int(2048*S),smp=48 if TEST else 160)
if JOB in('trees','bare'):
    for name,node,scale,H,WD,tint in [('fir',0,1,20,9,{'twig':(.5,1.15,1.35)}),('pine',2,1,18,9.4,{'twig':(.49,1.1,1.2)}),('leaf',0,2.5,12.2,9.4,{'leaves':(.5,1.05,1.1)})]:
        if JOB=='bare' and name!='leaf':continue
        if len(A)>1 and A[1] in('fir','pine','leaf') and A[1]!=name:continue
        sc=reset();objs=load({'fir':'fir_tree_01','pine':'pine_tree_01','leaf':'tree_small_02'}[name],node,tint)
        if JOB=='bare':
            for o in objs:
                print('재질',o.name,[m.name for m in o.data.materials])
                if any(k in m.name for m in o.data.materials for k in('leaves','leaf','twig')):o.hide_render=True
            name_out='bare'
        else:name_out=name
        for o in objs:o.scale=(scale*(1.22 if name=='leaf' else 1),scale*(1.22 if name=='leaf' else 1),scale)
        if name=='leaf':
            for o in objs:o.location=(-.4,-1.0,0)
        world((.50,.66,.92),.75);so=sun(3.6,1.5);ground((.10,.15,.05))
        size=max(H,WD);views=2 if TEST else 16
        for k in range(views):
            a=k/16*2*math.pi   # 0 = 게임 +z 쪽에서 봄
            d=Vector((math.sin(a),-math.cos(a),0));cam_ortho(sc,d*60+Vector((0,0,H/2-.1)),(0,0,H/2-.1),size)
            px=512;out(sc,f'tree_{name_out}_{k:02d}.png',int(px*WD/size) if WD<size else px,int(px*H/size) if H<size else px,True,48)
if JOB=='grass':
    sc=reset();rng=np.random.default_rng(5);world((.55,.68,.9),1.0);sun(2.2,20)
    src=load('grass_medium_01',0,{'grass':(.49,1.05,2.3)});s0=src[0]
    # 위에서 본 풀밭 무늬(이어 붙는 4m 타일)
    ground((.10,.17,.045),cam=True);T=4.0;ob=[]
    allm=[]
    g=json.load(open(os.path.join(PH,'grass_medium_01','grass_medium_01_1k.gltf')));nn=len([1 for x in g['nodes'] if 'mesh' in x])
    for i in range(nn):allm+= [o.data for o in load('grass_medium_01',i,{'grass':(.49,1.05,2.3)})]
    print('grass variants',nn,[tuple(round(v,2) for v in bpy.data.objects[0].dimensions)])
    for o in list(bpy.data.objects):
        if o.type=='MESH' and o.name.startswith('grass'):o.hide_render=True
    for i in range(700 if TEST else 8000):
        x,y=rng.uniform(0,T,2);m=allm[rng.integers(len(allm))];r=rng.uniform(0,6.28);s=rng.uniform(.5,1.05)
        for dx in(-T,0,T):
            for dy in(-T,0,T):
                X,Y=x+dx,y+dy
                if -.6<X<T+.6 and -.6<Y<T+.6:
                    o=bpy.data.objects.new('i',m);o.location=(X-T/2,Y-T/2,0);o.rotation_euler=(0,0,r);o.scale=(s,s,s*.55);bpy.context.collection.objects.link(o)
    cam_ortho(sc,(0,0,20),(0,0,0),T);out(sc,'grass_tile.png',1024,1024,smp=64)
    # 옆에서 본 풀포기 4칸
    for name,mods in(('tuft0',[0,1,2]),('tuft1',[2,3,4]),('tuft2',[1,4,5,0]),('tuft3',[3,5,2,1,0])):
        for o in list(bpy.data.objects):
            if o.type=='MESH' and o.name.split('.')[0] in('i','Plane'):bpy.data.objects.remove(o)
        ground((.06,.09,.03),cam=False)
        for q in range(16):
            o=bpy.data.objects.new('i',allm[int(rng.integers(len(allm)))]);o.location=(rng.normal(0,.13),rng.normal(0,.13),0);o.rotation_euler=(0,0,rng.uniform(0,6.28));s=rng.uniform(.75,1.25);o.scale=(s,s,s);bpy.context.collection.objects.link(o)
        cam_ortho(sc,(0,-20,.38),(0,0,.38),.8);out(sc,name+'.png',256,256,True,64)
if JOB in('light','lightwide'):
    sc=reset();raw=open(os.path.join(HERE,'..','assets','height.bin'),'rb').read()
    N=129;h=np.frombuffer(raw,'<i2',N*N).reshape(N,N)*.02;M=97;f=np.frombuffer(raw,'<f4',M*M,offset=N*N*2).reshape(M,M)
    def grid(h,half,name):
        k=len(h);g=np.linspace(-half,half,k);X,Z=np.meshgrid(g,g);V=np.stack([X,-Z,h],-1).reshape(-1,3)
        i=np.arange(k*k).reshape(k,k);F=np.stack([i[1:,:-1],i[1:,1:],i[:-1,1:],i[:-1,:-1]],-1).reshape(-1,4)
        m=bpy.data.meshes.new(name);m.from_pydata(V.tolist(),[],F.tolist());m.update()
        for p in m.polygons:p.use_smooth=True
        o=bpy.data.objects.new(name,m);bpy.context.collection.objects.link(o)
        mt=bpy.data.materials.new(name);mt.use_nodes=True;b=mt.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(.8,.8,.8,1);b.inputs['Roughness'].default_value=1;b.inputs['Specular IOR Level'].default_value=0;m.materials.append(mt);return o
    WD=JOB=='lightwide'
    if WD:
        NM=321;h=np.fromfile(os.path.join(HERE,'..','assets','mid.bin'),'<i2').reshape(NM,NM)*.02;f=np.fromfile(os.path.join(HERE,'..','assets','far.bin'),'<f4').reshape(81,81).copy();f[21:60,21:60]-=25
        near=grid(h,1280,'near');far=grid(f,2560,'far')
    else:
        near=grid(h,256,'near');far=grid(f-np.where(np.abs(np.linspace(-1536,1536,M))[:,None]<250,np.where(np.abs(np.linspace(-1536,1536,M))[None]<250,20,0),0),1536,'far')
    world((.50,.66,.92),.62);sun(3.3,1.2)
    # 나무 그림자용 모양(카메라에는 안 보임)
    def proxy(kind):
        parts=[]
        if kind<2:
            n=7
            for q in range(n):
                t=q/n;zz=(4.5+t*13)*(1 if kind==0 else .85);r=(2.9*(1-t)**.8+.3)*(1 if kind==0 else 1.1)
                bpy.ops.mesh.primitive_cone_add(vertices=9,radius1=r,radius2=.1,depth=2.4,location=(0,0,zz));parts.append(bpy.context.object)
        else:
            rg=np.random.default_rng(3)
            for q in range(14):
                bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=rg.uniform(1.0,1.7),location=(rg.normal(0,1.6),rg.normal(0,1.6),7.6+rg.normal(0,1.5)));parts.append(bpy.context.object)
        bpy.ops.mesh.primitive_cylinder_add(vertices=6,radius=.24,depth=8,location=(0,0,4));parts.append(bpy.context.object)
        bpy.ops.object.select_all(action='DESELECT')
        for p in parts:p.select_set(True)
        bpy.context.view_layer.objects.active=parts[0];bpy.ops.object.join();o=bpy.context.object;bpy.ops.object.transform_apply(location=True,rotation=True,scale=True);o.location=(0,0,-500);return o.data
    px=[proxy(k) for k in range(3)];T=json.load(open(os.path.join(HERE,'..','assets','trees.json')))
    def hh(x,z):
        k=1280 if WD else 256;st=8 if WD else 4;m=len(h)-2;u=(x+k)/st;v=(z+k)/st;i=min(int(u),m);j=min(int(v),m);a=u-i;b=v-j
        return (h[j,i]*(1-a)+h[j,i+1]*a)*(1-b)+(h[j+1,i]*(1-a)+h[j+1,i+1]*a)*b
    TL=list(T['near'])
    if WD:
        q=np.fromfile(os.path.join(HERE,'..','assets','treesmid.bin'),'<u2').reshape(-1,3);TL+=[(a/25-1280,b/25-1280,(c>>2)/1000,c&3) for a,b,c in q.tolist()]
    for x,z,s,k in TL:
        o=bpy.data.objects.new('t',px[k]);o.location=(x,-z,hh(x,z));o.scale=(s,s,s);o.visible_camera=False;bpy.context.collection.objects.link(o)
    sc.view_settings.exposure=-.5
    if WD:
        cam_ortho(sc,(0,0,1200),(0,0,0),2560);out(sc,'lightmid.png',2048,2048,smp=192);sc.camera.data.ortho_scale=5120;out(sc,'lightfar.png',1024,1024,smp=128);print('DONE');sys.exit()
    cam_ortho(sc,(0,0,900),(0,0,0),512);out(sc,'light.png',2048,2048,smp=32 if TEST else 192)
    near.location.z=-100;sc.camera.data.ortho_scale=3072;out(sc,'lightfar.png',1024,1024,smp=128)
print('DONE',JOB)
