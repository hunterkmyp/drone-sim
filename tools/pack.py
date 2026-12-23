# 구운 그림·모형·소리를 게임용 크기로 줄여 assets/pack-*.js 로 묶는다.
# 사용: python pack.py <_work 폴더> <Assets 폴더(D:\Data\Assets)> [wide]   (wide = pack-wide.js 만 다시)
import sys,os,base64,json,glob,io,numpy as np
from PIL import Image,ImageFilter
from scipy import ndimage as nd
W,AS=sys.argv[1:3];H=os.path.dirname(os.path.abspath(__file__));A=os.path.join(H,'..','assets')
def enc(im,fmt,q):
    b=io.BytesIO();im.save(b,fmt,quality=q,**({'method':6} if fmt=='WEBP' else {}));return 'data:image/%s;base64,'%fmt.lower()+base64.b64encode(b.getvalue()).decode()
def raw(p,mt):return 'data:%s;base64,'%mt+base64.b64encode(open(p,'rb').read()).decode()
def write(n,d):
    V='PKS' if n=='sound' else 'PK';s='window.%s=window.%s||{};'%(V,V)+''.join('%s[%s]=%s;'%(V,json.dumps(k),v if v[0]=='{' else json.dumps(v)) for k,v in d.items());p=os.path.join(A,'pack-%s.js'%n);open(p,'w').write(s);print(n,{k:len(v)//1024 for k,v in d.items()},os.path.getsize(p)//1024,'KB')
op=lambda n:Image.open(os.path.join(W,n))
def bleed(im):   # 투명한 곳의 색을 가장 가까운 잎 색으로 채워 가장자리 띠를 없앤다
    a=np.array(im.convert('RGBA'));m=a[...,3]>140;i=nd.distance_transform_edt(~m,return_distances=False,return_indices=True);a[...,:3]=a[i[0],i[1],:3];return Image.fromarray(a)
def level(im,mean,lowk=60,amt=.8,con=1.0):   # 큰 얼룩을 눌러 반복 무늬가 덜 보이게
    a=np.asarray(im.convert('RGB')).astype('f4');low=nd.gaussian_filter(a,(lowk,lowk,0),mode='wrap');m=a.mean((0,1));a=(a-low*amt-m*(1-amt))*con+np.array(mean);return Image.fromarray(np.clip(a,0,255).astype('uint8'))
ph=lambda n:Image.open(glob.glob(os.path.join(AS,'polyhaven','textures',n,'textures','*_diff_1k.jpg'))[0])
def wide():   # 넓은 구역 · 겨울 나무 · 동물
    S=2048;C=512;at=Image.new('RGBA',(S,S))
    for i in range(16):at.paste(bleed(op('tree_bare_%02d.png'%i).resize((C,C),Image.LANCZOS)),(i%4*C,i//4*C))
    r=lambda n:raw(os.path.join(A,n),'application/octet-stream')
    write('wide',{'mid':r('mid.bin'),'far':r('far.bin'),'treesmid':r('treesmid.bin'),'wild':r('wild.bin'),'places':raw(os.path.join(A,'places.glb'),'model/gltf-binary'),'spots':open(os.path.join(A,'places.json')).read(),
     'splatmid':enc(Image.open(os.path.join(A,'splatmid.png')),'WEBP',74),'lightmid':enc(op('lightmid.png').convert('RGB'),'WEBP',80),'lightfar':enc(op('lightfar.png').convert('RGB').resize((512,512),Image.LANCZOS),'WEBP',84),
     'map':enc(Image.open(os.path.join(A,'map.png')).resize((384,384),Image.LANCZOS),'WEBP',80),'bare':enc(at,'WEBP',84)})
wide()
if len(sys.argv)>3 and sys.argv[3]=='wide':sys.exit()
sky=op('sky.png').convert('RGB');h=sky.height;e0=int(h/2*1.04);sky=sky.crop((0,0,sky.width,e0))
g=np.asarray(op('grass_tile.png').convert('RGB')).astype('f4');print('grass mean',g.mean((0,1)))
write('sky',{'sky':enc(sky,'JPEG',88)})
write('world',{'models':raw(os.path.join(A,'models.glb'),'model/gltf-binary'),'height':raw(os.path.join(A,'height.bin'),'application/octet-stream'),'trees':open(os.path.join(A,'trees.json')).read(),
 'grass':enc(level(op('grass_tile.png'),(104,122,62),50,.85,1.15),'JPEG',84),'forest':enc(level(ph('forest_leaves_03'),(98,86,60)),'JPEG',80),'gravel':enc(level(ph('gravel_ground_01'),(160,148,126),80,.6),'JPEG',80),
 'rock':enc(level(ph('rock_face_03'),(136,128,116),150,.3),'JPEG',80),'concrete':enc(ph('concrete_wall_008').resize((512,512),Image.LANCZOS),'JPEG',82),
 'splat':enc(Image.open(os.path.join(A,'splat.png')),'WEBP',88),'light':enc(op('light.png').convert('RGB'),'WEBP',86)})
t=Image.new('RGBA',(1024,256))
for i in range(4):t.paste(bleed(op('tuft%d.png'%i)),(i*256,0))
d={'tuft':enc(t,'WEBP',90)}
for k,n in enumerate(('fir','pine','leaf')):
    S=2048;C=512;at=Image.new('RGBA',(S,S))
    for i in range(16):
        im=bleed(op('tree_%s_%02d.png'%(n,i)).resize((C,C),Image.LANCZOS));at.paste(im,(i%4*C,i//4*C))
    d['tree%d'%k]=enc(at,'WEBP',86)
write('trees',d)
write('sound',{f[:-4]:raw(os.path.join(A,'snd',f),'audio/mpeg') for f in sorted(os.listdir(os.path.join(A,'snd')))})
