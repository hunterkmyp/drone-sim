# 실제 녹음(CC0, D:\Data\Assets\Openverse)을 잘게 이어 붙여 끊김 없는 자연음을 만든다.
# 사용: python sound.py <Openverse 폴더> <출력 폴더>
import sys,os,subprocess,numpy as np
from scipy.ndimage import uniform_filter
from scipy.signal import stft,istft,butter,sosfilt,sosfiltfilt
SR=32000;SRC,OUT=sys.argv[1:3];os.makedirs(OUT,exist_ok=True);rng=np.random.default_rng(7)
def load(p):return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',os.path.join(SRC,p),'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True,check=True).stdout,'<f4').astype('f8')
def filt(x,t,f,o=4):return sosfiltfilt(butter(o,f,t,fs=SR,output='sos'),x)
def flat(x,win):   # 크기 변화를 고르게
    k=int(win*SR);e=np.sqrt(np.convolve(x*x,np.hanning(k)/np.hanning(k).sum(),'same'))+1e-5;return x/e*.1
def grains(srcs,dur,g,ov,rate,ch=2):   # 앞뒤가 이어지는 반복음
    n=int(dur*SR);out=np.zeros((n,ch));hop=int(g*SR/ov)
    for c in range(ch):
        for p in range(0,n,hop):
            s=srcs[rng.integers(len(srcs))];r=rng.uniform(*rate);L=int(g*SR*rng.uniform(.8,1.2));need=int(L*r)+2
            if need>=len(s):L=int((len(s)-3)/r);need=int(L*r)+2
            a=rng.integers(0,len(s)-need+1);y=np.interp(np.arange(L)*r,np.arange(need),s[a:a+need])*np.hanning(L)
            i=(p+rng.integers(-hop//3,hop//3)+np.arange(L))%n;np.add.at(out[:,c],i,y)
    return out
def save(name,x,peak,loop=False,br='80k'):
    if x.ndim==1:x=x[:,None]
    x=x/np.abs(x).max()*peak
    if loop:p=int(.25*SR);x=np.concatenate([x[-p:],x,x[:p]])
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac',str(x.shape[1]),'-i','-','-b:a',br,os.path.join(OUT,name)],input=x.astype('<f4').tobytes(),check=True)
    print(name,round(len(x)/SR,2),'s rms %.1f dB'%(20*np.log10(np.sqrt((x*x).mean()))),os.path.getsize(os.path.join(OUT,name)))
w=load('wind/01 Wind Gust.mp3');w=w[int(1.6*SR):int(4.2*SR)];w=filt(flat(w,.5),'highpass',55)
save('wind.mp3',grains([w],20,1.5,4,(.8,1.15)),.7,True)
save('leaves.mp3',filt(grains([w],14,.6,5,(2.4,3.6))[:,0],'highpass',900)[:,None]*1.0,.6,True,'64k')
a=load('water/05 Water splash, emptying a bucket 1.mp3')[int(1.7*SR):int(3.9*SR)];b=load('water/07 Water splash, emptying a bucket 3.mp3')[int(1.0*SR):int(2.7*SR)]
save('stream.mp3',grains([filt(flat(a,.25),'highpass',180),filt(flat(b,.25),'highpass',180)],16,.55,4,(.82,1.2)),.7,True)
def bird(src,name,t0,t1,hp=1500,pk=.8):
    x=filt(load(src),'highpass',hp)[int(t0*SR):int(t1*SR)];k=int(.02*SR);x[:k]*=np.linspace(0,1,k);q=min(int(.12*SR),len(x)//3);x[-q:]*=np.linspace(1,0,q)**2
    # 주파수마다 바닥 잡음을 재서 그보다 뚜렷이 큰 소리만 남긴다
    f,t,Z=stft(x,SR,nperseg=512,noverlap=384);A=np.abs(Z);fl=np.percentile(A,35,axis=1,keepdims=True)*3.2
    G=np.clip((A-fl)/(A+1e-9),0,1);G=np.maximum(uniform_filter(G,(3,5)),0);_,y=istft(Z*G**1.5,SR,nperseg=512,noverlap=384);x=y[:len(x)]
    e=np.sqrt(np.convolve(x*x,np.ones(800)/800,'same'));th=e.max()*.06;x=x*np.clip((e/th),.0,1)**2
    save(name,x,pk,br='56k')
bird('bird/01 Single Bird Chirp.mp3','b0.mp3',0,.33);bird('bird/03 Single Bird Chirp 2.mp3','b1.mp3',.1,.98,900)
bird('bird/02 Bird Chirp.mp3','b2.mp3',1.55,3.35,2000);bird('bird/04 Bird chirping.mp3','b3.mp3',.55,2.85,2000);bird('bird/05 Happy Bird Chirp.mp3','b4.mp3',0,1.7,1800);bird('bird/05 Happy Bird Chirp.mp3','b5.mp3',1.8,3.55,1800)
c=load('crash/02 Plastic Toy Car Crash _ Impact.mp3');t=load('thud/07 Light Thud 4.mp3')[int(.35*SR):];m=np.zeros(int(.7*SR));m[:len(c)]+=c/np.abs(c).max()*.8;q=min(len(m),len(t));m[:q]+=t[:q]/np.abs(t).max()*.6;save('crash.mp3',m,.9,br='64k')
s=load('water/08 water splash.mp3')[int(5*0):int(1.6*SR)];save('splash.mp3',s*np.linspace(1,0,len(s))**.6,.85,br='64k')
# 비: 물 튀는 녹음을 아주 잘게 겹친다 · 천둥: 녹음의 낮은 소리를 살린다
r=[filt(flat(a,.08),'highpass',700),filt(flat(b,.08),'highpass',700)];x=grains(r,12,.16,6,(1.3,2.4))+.35*grains([filt(flat(a,.2),'highpass',250)],12,.5,4,(.6,.9));save('rain.mp3',x,.7,True,'72k')
import glob as _g
t=load(os.path.relpath(_g.glob(os.path.join(SRC,'thunder','01*'))[0],SRC));t=filt(t,'highpass',28);n=len(t);y=np.interp(np.arange(int(n/.8))*.8,np.arange(n),t);y=y*np.minimum(1,np.arange(len(y))/400)*np.minimum(1,(len(y)-np.arange(len(y)))/(SR*.8));save('thunder.mp3',np.tanh(y/np.abs(y).max()*2.2),.9,br='64k');print('천둥 길이',len(y)/SR)
