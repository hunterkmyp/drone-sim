/* 그래픽(gfx): 지형 · 나무 · 풀 · 물 · 하늘 · 기체 · 터널. 게임 규칙은 game.js 에 있다.
   모형과 그림은 tools/ 의 블렌더 스크립트로 만들어 assets/pack-*.js 에 담았다(file:// 로 열어도 되게 data URL 사용). */
(function(){
'use strict';
var T=THREE,PK=window.PK||{},G={},DEG=Math.PI/180;window.GFX=G;
var SUN=new T.Vector3(.55,.62,.56).normalize(),FOG=0xc3d6e6,WATER=-.55;
var U={time:{value:0},wind:{value:new T.Vector2(1,0)},fogC:{value:new T.Color(FOG)},fogD:{value:.00062},
  sn:{value:0},wet:{value:0},ov:{value:0},lit:{value:new T.Vector3(1,1,1)},gT:{value:new T.Vector3(1,1,1)},gD:{value:0},fT:{value:new T.Vector3(1,1,1)},aut:{value:0},flw:{value:0},rain:{value:0},skyD:{value:new T.Vector3(.7,.74,.78)},flash:{value:0}};
var EU='uniform float sn,wet,ov,gD,aut,flw,rain,flash;uniform vec3 lit,gT,fT,skyD;';
function envU(o){['sn','wet','ov','lit','gT','gD','fT','aut','flw','rain','skyD','flash'].forEach(function(k){o[k]=U[k];});return o;}
function clamp(v,a,b){return v<a?a:v>b?b:v;}
var renderer,scene,cam,sun,hemi,lamp,field,tunnel,models={},tex={},mats={},trees=[],grass=null,env,envT,ready=false;
var QS={low:{dpr:1,shadow:0,grass:0},mid:{dpr:1.5,shadow:1024,grass:3600},high:{dpr:2,shadow:2048,grass:11000}};

/* ---------- 불러오기 ---------- */
function b64(n){var s=atob(PK[n].split(',')[1]),a=new Uint8Array(s.length);for(var i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return a.buffer;}
function loadTex(n,srgb,rep){return new Promise(function(ok,no){var im=new Image();im.onload=function(){var t=new T.Texture(im);t.needsUpdate=true;if(srgb)t.encoding=T.sRGBEncoding;
  if(rep){t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());}tex[n]=t;ok(t);};im.onerror=function(){no(new Error('그림 '+n));};im.src=PK[n];});}
G.init=function(cv){
  renderer=new T.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'});
  renderer.outputEncoding=T.sRGBEncoding;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.92;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  scene=new T.Scene();scene.fog=new T.FogExp2(FOG,U.fogD.value);cam=new T.PerspectiveCamera(75,1,.12,5200);
  hemi=new T.HemisphereLight(0xcfe2f5,0x6f7a4c,.35);scene.add(hemi);
  sun=new T.DirectionalLight(0xfff0db,2.5);scene.add(sun);scene.add(sun.target);
  sun.shadow.camera.left=sun.shadow.camera.bottom=-42;sun.shadow.camera.right=sun.shadow.camera.top=42;sun.shadow.camera.near=10;sun.shadow.camera.far=260;sun.shadow.bias=-.0004;sun.shadow.normalBias=.03;
  lamp=new T.PointLight(0xfff1dc,0,38,1.6);scene.add(lamp);
  field=new T.Group();tunnel=new T.Group();scene.add(field);scene.add(tunnel);tunnel.visible=false;
  G.renderer=renderer;G.scene=scene;G.cam=cam;G.field=field;G.tunnel=tunnel;G.sunDir=SUN;
  return G;
};
G.build=function(){PK=window.PK;
  var L=[loadTex('sky'),loadTex('grass',0,1),loadTex('forest',0,1),loadTex('gravel',0,1),loadTex('rock',0,1),loadTex('concrete',1,1),loadTex('splat'),loadTex('light'),loadTex('lightfar'),loadTex('tuft'),loadTex('splatmid'),loadTex('lightmid'),loadTex('bare'),
    loadTex('tree0'),loadTex('tree1'),loadTex('tree2')];
  L.push(new Promise(function(ok,no){new T.GLTFLoader().parse(b64('models'),'',function(g){g.scene.children.slice().forEach(function(o){models[o.name]=o;});ok();},no);}));
  L.push(new Promise(function(ok,no){new T.GLTFLoader().parse(b64('places'),'',function(g){g.scene.children.slice().forEach(function(o){models[o.name]=o;});ok();},no);}));
  return Promise.all(L).then(function(){readHeights();G.map=PK.map;G.wildBuf=b64('wild');makeSky();makeTerrain();makeWater();makeTrees();makeProps();makeTunnel();makeFall();G.env('summer','clear',true);ready=true;PK=window.PK={};});
};

/* ---------- 지형 높이(물리와 같은 값) ---------- */
var NH,MH,FH,TR,TM,PL;
function readHeights(){var b=b64('height'),n=new Int16Array(b,0,129*129);NH=new Float32Array(n.length);for(var i=0;i<n.length;i++)NH[i]=n[i]*.02;
  n=new Int16Array(b64('mid'));MH=new Float32Array(n.length);for(i=0;i<n.length;i++)MH[i]=n[i]*.02;FH=new Float32Array(b64('far'));TR=PK.trees;TM=new Uint16Array(b64('treesmid'));PL=G.places=PK.spots;}
function samp(a,n,half,x,z){var u=clamp((x+half)/(2*half)*(n-1),0,n-1.0001),v=clamp((z+half)/(2*half)*(n-1),0,n-1.0001),i=u|0,j=v|0,f=u-i,g=v-j,k=j*n+i;
  // 화면의 삼각형과 똑같이 나눠 계산
  var h00=a[k],h10=a[k+1],h01=a[k+n],h11=a[k+n+1];
  return f+g<1?h00+(h10-h00)*f+(h01-h00)*g:h11+(h01-h11)*(1-f)+(h10-h11)*(1-g);}
G.ground=function(x,z){return NH?(Math.abs(x)<256&&Math.abs(z)<256?samp(NH,129,256,x,z):Math.abs(x)<1280&&Math.abs(z)<1280?samp(MH,321,1280,x,z):samp(FH,81,2560,x,z)):0;};
G.nearPlace=function(x,z,r){return ['camp','pavilion','tower'].some(function(k){return Math.hypot(x-PL[k][0],z-PL[k][1])<r;});};
G.WATER=WATER;
function gridGeo(a,n,half,skip){
  var p=new Float32Array(n*n*3),ix=[],i,j,st=2*half/(n-1);
  for(j=0;j<n;j++)for(i=0;i<n;i++){var k=(j*n+i)*3;p[k]=-half+i*st;p[k+1]=a[j*n+i];p[k+2]=-half+j*st;}
  for(j=0;j<n-1;j++)for(i=0;i<n-1;i++){if(skip&&skip(-half+i*st,-half+j*st,st))continue;var q=j*n+i;ix.push(q,q+n,q+1,q+1,q+n,q+n+1);}
  var g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setIndex(n*n>65535?new T.Uint32BufferAttribute(ix,1):new T.Uint16BufferAttribute(ix,1));g.computeVertexNormals();return g;}
var NOISE='float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\n'+
 'float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}\n';
function terrainMat(kind){   // 0 연습장 · 1 먼 산 · 2 넓은 구역
  var far=kind===1,mid=kind===2,HF=far?2560:mid?1280:256,hs=HF.toFixed(1),hd=(HF*2).toFixed(1);
  var m=new T.MeshLambertMaterial({color:0xffffff});
  m.onBeforeCompile=function(s){
    var u=s.uniforms;u.tG={value:tex.grass};u.tF={value:tex.forest};u.tD={value:tex.gravel};u.tR={value:tex.rock};u.tS={value:mid?tex.splatmid:tex.splat};u.tL={value:far?tex.lightfar:mid?tex.lightmid:tex.light};envU(u);
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW;varying vec3 vNn;').replace('#include <begin_vertex>','#include <begin_vertex>\nvW=position;vNn=normal;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vW;varying vec3 vNn;uniform sampler2D tG,tF,tD,tR,tS,tL;'+EU+'\n'+NOISE+'vec3 L(vec3 c){return c*c*(c*.3+.7);}')
    .replace('#include <map_fragment>',[
      'vec2 p=vW.xz;float dist=length(cameraPosition-vW);',
      'float n1=vn(p*.045),n2=vn(p*.013+7.),n3=vn(p*.31);',
      'vec3 g=mix(texture2D(tG,p/4.).rgb,texture2D(tG,p.yx/17.3+.37).rgb,.35+.3*smoothstep(20.,140.,dist));g=L(g);',
      far?'vec3 S=vec3(smoothstep(.40,.52,vn(p*.0125+vec2(8.,2.))*.6+vn(p*.031)*.4),0.,smoothstep(.75,1.2,length(vNn.xz)/max(vNn.y,.2)+(n1-.5)*.5)*.85);':'vec3 S=texture2D(tS,vec2(p.x+'+hs+','+hs+'-p.y)/'+hd+').rgb;',
      'g*=mix(vec3(.82,.92,.70),vec3(1.02,1.06,.86),n1)*(.82+.36*n2);',
      // 연습장: 5 m 간격으로 깎은 잔디 무늬(거리 짐작용)
      'g=mix(g,vec3(dot(g,vec3(.35,.55,.1)))*vec3(1.75,1.28,.62),gD*(.75+.5*n1));g*=gT;',
      kind?'':'vec2 zd=max(abs(p-vec2(24.,-28.))-vec2(56.,68.),0.);float zn=1.-smoothstep(0.,9.,length(zd));vec2 fw=max(fwidth(p)*.8,.12);vec2 q=abs(fract(p/10.)-.5)*10.;vec2 st=smoothstep(2.5-fw,2.5+fw,q);float ck=mix(st.x,1.-st.x,st.y);g=mix(g,g*mix(vec3(.86,.9,.8),vec3(1.16,1.13,1.1),ck),zn*.75);',
      'vec3 r;vec3 f=L(texture2D(tF,p/3.6).rgb)*vec3(.72,.86,.5)*1.1;f=mix(f,g*.62,.35+.4*n3);'+(far?'f=mix(f,vec3(.030,.056,.022)*(.7+.6*n3),.75);g*=vec3(.62,.72,.62);':'')+'f*=fT;f=mix(f,mix(vec3(.17,.062,.016),vec3(.20,.115,.022),n2)*(.6+.8*n3),aut*'+(far?'smoothstep(.30,.60,n1)*.85':'.45')+');',
      'vec3 d=L(texture2D(tD,p/3.1).rgb)*vec3(1.02,.96,.86);d=mix(d,L(texture2D(tD,p/11.7).rgb),.3);',
      'vec3 an=abs(normalize(vNn));r=L(texture2D(tR,(an.x>an.z?vW.zy:vW.xy)/9.).rgb);r=mix(r,L(texture2D(tR,p/14.).rgb),an.y*an.y);r=mix(vec3(dot(r,vec3(.33))),r,.4)*vec3(.60,.62,.54)*(.62+.62*vn(p*.034+3.))*(.80+.40*vn(vec2(vW.y*.42+n1*3.,n2*4.)));r=mix(r,vec3(.075,.095,.035)*(.7+.6*n3)*mix(vec3(1.),vec3(1.7,1.1,.5),gD),smoothstep(.52,.74,vn(p*.09)*.6+vn(p*.027+9.)*.4)*.75);',
      (far?'r=vec3(.12,.125,.11)*(.7+.6*n1);':'')+'vec3 c=mix(g,f,smoothstep(.25,.75,S.r+(n3-.5)*.4));c=mix(c,r,smoothstep(.3,.7,S.b));c=mix(c,d,smoothstep(.32,.68,S.g+(n3-.5)*.25));',
      'c=mix(c,c*vec3(.42,.46,.42),smoothstep('+(WATER+.35).toFixed(2)+','+(WATER-.1).toFixed(2)+',vW.y));',
      'vec3 lm=L(texture2D(tL,vec2(p.x+'+hs+','+hs+'-p.y)/'+hd+').rgb)*2.15;lm=mix(lm,vec3(.50,.54,.60)*(.55+.45*min(dot(lm,vec3(.4)),1.2)),ov)*lit;',
      'float uy=normalize(vNn).y;c*=mix(1.,.60,wet);'+(far?'':'if(flw>.01&&dist<70.){vec2 fc=floor(p*5.);float h=h21(fc),q=length(fract(p*5.)-.5);c=mix(c,h>.993?vec3(.55,.42,.03):h>.987?vec3(.50,.20,.32):vec3(.55,.55,.50),step(.978,h)*(1.-smoothstep(.12,.3,q))*flw*(1.-smoothstep(.2,.5,max(S.g,S.b)))*(1.-smoothstep(35.,70.,dist))*smoothstep(.35,.6,n1));}')+'float sw=sn*smoothstep(.46,.74,uy+(n3-.5)*.34)*(1.-.45*smoothstep(.3,.8,S.r)*n3)*smoothstep('+(WATER+.02).toFixed(2)+','+(WATER+.3).toFixed(2)+',vW.y);sw*=1.-.55*smoothstep(.4,.8,S.g)*n3;c=mix(c,vec3(.53,.57,.63)*(.93+.10*n3+.04*n1),sw);diffuseColor.rgb=c;'].join('\n'))
    .replace('vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.emissive;','float sm=getShadowMask();vec3 outgoingLight=diffuseColor.rgb*lm*mix(mix(vec3(.40,.47,.60),vec3(1.),ov),vec3(1.),sm);');
  };
  m.customProgramCacheKey=function(){return 'terr'+kind;};m.extensions={derivatives:true};return m;
}
function makeTerrain(){
  var n=new T.Mesh(gridGeo(NH,129,256),terrainMat(0));n.receiveShadow=true;field.add(n);
  // 넓은 구역은 320m 칸으로 나눠 보이는 칸만 그린다(점은 함께 쓴다)
  var g=gridGeo(MH,321,1280),mm=terrainMat(2),a,b,i,j,ix,q;
  for(b=0;b<8;b++)for(a=0;a<8;a++){ix=[];for(j=b*40;j<b*40+40;j++)for(i=a*40;i<a*40+40;i++){if(i>=128&&i<192&&j>=128&&j<192)continue;q=j*321+i;ix.push(q,q+321,q+1,q+1,q+321,q+322);}
    if(!ix.length)continue;var t=new T.BufferGeometry();t.setAttribute('position',g.attributes.position);t.setAttribute('normal',g.attributes.normal);t.setIndex(new T.Uint32BufferAttribute(ix,1));
    t.boundingSphere=new T.Sphere(new T.Vector3(-1120+a*320,130,-1120+b*320),340);var m=new T.Mesh(t,mm);m.receiveShadow=true;field.add(m);}
  var f=new T.Mesh(gridGeo(FH,81,2560,function(x,z,s){return x>=-1280&&z>=-1280&&x+s<=1280&&z+s<=1280;}),terrainMat(1));field.add(f);
}
/* ---------- 하늘 ---------- */
function makeSky(){
  tex.sky.wrapS=T.RepeatWrapping;tex.sky.generateMipmaps=false;tex.sky.minFilter=T.LinearFilter;
  var vs='varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}',
   body='vec3 v=normalize(d);v.z+=step(abs(v.x)+abs(v.z),1e-4)*1e-3;float u=.5+atan(v.x,-v.z)/6.2831853,e=asin(clamp(v.y,-1.,1.))/1.5707963;vec3 c=texture2D(t,vec2(u,clamp((e+.04)/1.04,.002,.998))).rgb;if(ov>.001){vec2 w=v.xz/(max(v.y,0.)+.22);float k=vn(w*1.3+time*.012)*.55+vn(w*2.9-time*.02)*.30+vn(w*6.3+time*.03)*.15;c=mix(c,skyD*(.80+.42*k)+flash*vec3(.45,.48,.55)*(.4+k),ov);}c=mix(c,fogC,1.-smoothstep(-.005,.085+.12*ov,v.y));';
  var m=new T.ShaderMaterial({uniforms:envU({t:{value:tex.sky},fogC:U.fogC,time:U.time}),vertexShader:vs,fragmentShader:'varying vec3 d;uniform sampler2D t;uniform vec3 fogC;uniform float time;'+EU+'\n'+NOISE+'void main(){'+body+'gl_FragColor=vec4(c,1.);}',side:T.BackSide,depthWrite:false,toneMapped:false});
  var s=new T.Mesh(new T.SphereGeometry(10,48,24),m);s.frustumCulled=false;s.renderOrder=-10;field.add(s);
  // 금속·플라스틱에 비칠 주변 풍경
  var pm=new T.PMREMGenerator(renderer),es=new T.Scene(),em=new T.ShaderMaterial({uniforms:m.uniforms,side:T.BackSide,vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec3 d;uniform sampler2D t;uniform vec3 fogC;uniform float time;'+EU+'\n'+NOISE+'void main(){'+body+'c*=c;if(v.y<0.)c=vec3(.13,.17,.07);gl_FragColor=vec4(c,1.);\n#include <encodings_fragment>\n}'});
  es.add(new T.Mesh(new T.SphereGeometry(10,32,16),em));var oe=renderer.outputEncoding,ot=renderer.toneMapping;renderer.outputEncoding=T.LinearEncoding;renderer.toneMapping=T.NoToneMapping;
  env=pm.fromScene(es,0,.1,100).texture;
  var et=new T.Scene();et.background=new T.Color(0x05080b);[[0,9,0,14,1,.3,0xfff0d8,1.6],[-9,0,0,.3,.5,14,0x7fd8ff,1.2],[9,0,0,.3,.5,14,0x7fd8ff,1.2]].forEach(function(a){var q=new T.Mesh(new T.BoxGeometry(a[3],a[4],a[5]),new T.MeshBasicMaterial({color:new T.Color(a[6]).multiplyScalar(a[7])}));q.position.set(a[0],a[1],a[2]);et.add(q);});
  envT=pm.fromScene(et,.03,.1,100).texture;renderer.outputEncoding=oe;renderer.toneMapping=ot;scene.environment=env;
}
/* ---------- 개울 ---------- */
function sstep(a,b,x){x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x);}
function riverx(z){var a=Math.abs(z),k=sstep(262,620,a);return -66+9*Math.sin(z/47)+5*Math.sin(z/21+1)+k*(z<0?150*Math.sin((a-262)/250):-120*Math.sin((a-262)/210));}G.riverx=riverx;
var LZ=-640,LR=86;G.riverW=function(z){var d=LR+7.5,e=z-LZ;return Math.max(7.5,Math.abs(e)<d?Math.sqrt(d*d-e*e):0);};   // 물 폭의 절반(호수 포함)
G.waterDist=function(x,z){var a=Math.max(0,Math.abs(x-riverx(z))-7),e=Math.max(0,Math.hypot(x-riverx(LZ),z-LZ)-LR-5);return Math.min(a,e);};
function makeWater(){
  var p=[],ed=[],ix=[],k=0;for(var z=-2500;z<=2500;z+=Math.abs(z-LZ)<130?3:8,k++){var x=riverx(z),hw=G.riverW(z)+3;p.push(x-hw,WATER,z,x+hw,WATER,z);ed.push(-hw,hw,hw,hw);if(k)ix.push(2*k-2,2*k,2*k-1,2*k-1,2*k,2*k+1);}
  var g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('ed',new T.Float32BufferAttribute(ed,2));g.setIndex(ix);
  var m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:envU({t:{value:tex.sky},time:U.time,fogC:U.fogC,fogD:U.fogD,sd:{value:SUN}}),
    vertexShader:'attribute vec2 ed;varying vec2 ve;varying vec3 w;void main(){w=position;ve=ed;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec3 w;varying vec2 ve;uniform sampler2D t;uniform float time,fogD;uniform vec3 fogC,sd;'+EU+'\n'+NOISE+
    'float drop(vec2 p){vec2 i=floor(p),f=fract(p)-.5;float h=h21(i),t=fract(time*1.4+h*7.),r=length(f+vec2(h-.5,h21(i+3.)-.5)*.4);return sin((r-t*.5)*44.)*smoothstep(.10,0.,abs(r-t*.45))*(1.-t);}'+
    'float hh(vec2 p){return vn(p*vec2(1.6,.8)+vec2(0.,-time*1.5))*.6+vn(p*vec2(3.7,2.1)+vec2(time*.4,-time*2.4))*.3+vn(p*vec2(9.,6.)+vec2(0.,-time*4.))*.12+(rain>.01?(drop(p*1.7)+drop(p*2.3+7.))*.22*rain:0.);}'+
    'void main(){vec2 p=w.xz;float ds=length(cameraPosition-w),e=.06;float a=hh(p),nf=1./(1.+ds*.11);vec2 dv=vec2(hh(p+vec2(e,0.))-a,hh(p+vec2(0.,e))-a)/e;vec3 n=normalize(vec3(-dv.x*.14*nf,1.,-dv.y*.14*nf));'+
    'vec3 v=normalize(cameraPosition-w),r=reflect(-v,n);r.y=abs(r.y);float u=.5+atan(r.x,-r.z)/6.2831853,el=asin(clamp(r.y,0.,1.))/1.5707963;vec3 c=texture2D(t,vec2(u,clamp((el+.04)/1.04,.01,.99))).rgb;c=mix(c,skyD*(.85+.2*el),ov);'+
    'float f=.04+.96*pow(1.-max(dot(n,v),0.),5.);c=mix(vec3(.13,.24,.21),c,clamp(f*1.3+.12,0.,.74));c+=pow(max(dot(r,sd),0.),260.)*vec3(1.,.95,.8)*1.4*nf*(1.-ov);c*=mix(vec3(1.),lit,.6);float wd=ve.y-abs(ve.x)-3.,ic=sn*(1.-smoothstep(.6,3.4,wd+(vn(p*.45)-.5)*4.5+(vn(p*1.7)-.5)*1.2));c=mix(c,vec3(.80,.86,.92)*lit*(.88+.16*vn(p*2.3)),ic*.9);f=mix(f,1.,ic);'+
    'c+=smoothstep(.62,.8,a)*.10*nf*(1.-ic);float fg=1.-exp(-fogD*fogD*ds*ds);gl_FragColor=vec4(mix(c,fogC,fg),clamp(.62+f,0.,.97));}'});
  var w=new T.Mesh(g,m);w.frustumCulled=false;field.add(w);
}
/* ---------- 나무(블렌더에서 16방향으로 구운 그림) ---------- */
var KIND=[{h:20,w:9,cr:1.7,c0:6.5,c1:18},{h:18,w:9.4,cr:2,c0:5.5,c1:16.5},{h:12.2,w:9.4,cr:3,c0:5,c1:11.5}],hash={};
function makeTrees(){
  var all=[{},{},{}],add=function(x,z,sc,k){var y=G.ground(x,z),c=Math.floor((x+1280)/320)+','+Math.floor((z+1280)/320),h=Math.floor(x/8)+','+Math.floor(z/8);(all[k][c]=all[k][c]||[]).push(x,y-.15,z,sc);(hash[h]=hash[h]||[]).push([x,y,z,sc,k]);};
  TR.near.forEach(function(t){add(t[0],t[1],t[2],t[3]);});for(var n=0;n<TM.length;n+=3)add(TM[n]/25-1280,TM[n+1]/25-1280,(TM[n+2]>>2)/1000,TM[n+2]&3);
  all.forEach(function(C,k){
    var K=KIND[k],size=Math.max(K.h,K.w),bp=new T.Float32BufferAttribute([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0],3);
    var t=tex['tree'+k];t.anisotropy=4;
    var m=new T.ShaderMaterial({uniforms:envU({t:{value:t},time:U.time,wind:U.wind,fogC:U.fogC,fogD:U.fogD,sz:{value:new T.Vector2(K.w,K.h)},tA:{value:new T.Vector3()},tB:{value:new T.Vector3()},tp:{value:new T.Vector4()},sk:{value:1}}),side:T.DoubleSide,alphaToCoverage:true,
      vertexShader:'attribute vec4 inst;uniform vec2 sz,wind;uniform float time;varying vec2 a,b;varying float f,br,ds,rd,ht;'+
      'vec2 cell(float i,vec2 q){i=mod(i,16.);return (vec2(mod(i,4.),3.-floor(i/4.))+q)/4.;}'+
      'void main(){vec3 o=inst.xyz,c=cameraPosition-o;float an=atan(c.x,c.z)/6.2831853*16.;float i0=floor(an);f=an-i0;vec2 q=vec2(position.x+.5,position.y);vec2 q2=mix(vec2(.004),vec2(.996),q);a=cell(i0+16.,q2);b=cell(i0+17.,q2);'+
      'vec3 r=normalize(vec3(c.z,0.,-c.x)),dr=normalize(c-vec3(0.,sz.y*.5*inst.w,0.)),up=normalize(mix(vec3(0.,1.,0.),cross(dr,r),clamp(dr.y,0.,.75)));'+
      'vec3 p=o+r*position.x*sz.x*inst.w+up*position.y*sz.y*inst.w;float sw=position.y*position.y*(.10+.05*length(wind));p.xz+=sw*vec2(sin(time*1.3+o.x*.3),sin(time*1.1+o.z*.37))*.8+wind*sw*.5;'+
      'br=.80+.42*fract(sin(dot(o.xz,vec2(12.98,78.23)))*43758.5);rd=fract(sin(dot(o.xz,vec2(39.3,11.1)))*24634.6);ht=position.y;ds=length(cameraPosition-p);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
      fragmentShader:'uniform sampler2D t;uniform vec3 fogC,tA,tB;uniform vec4 tp;uniform float fogD,sk;varying vec2 a,b;varying float f,br,ds,rd,ht;'+EU+'vec3 L(vec3 c){return c*c*(c*.3+.7);}'+
      'void main(){float k=smoothstep(.25,.75,f);vec4 c=mix(texture2D(t,a),texture2D(t,b),k);float al=clamp((c.a-.38)/max(fwidth(c.a),.05)+.5,0.,1.);if(al<.02)discard;vec3 q=L(c.rgb);float l=dot(q,vec3(.3,.6,.1)),se=smoothstep(tp.x-tp.y,tp.x+tp.y,rd);'+
      'q=mix(q,mix(tA,tB,se)*l,mix(tp.z,tp.w,se)*smoothstep(.12,.34,ht));q=mix(q,vec3(.50,.55,.63)*(.55+3.*l),sn*sk*smoothstep(.015,.075,l+(ht-.5)*.02)*(.7+.3*rd));q=mix(q,q*.72,wet);'+
      'gl_FragColor=vec4(q*br*1.45*mix(lit,lit*.82,ov),al);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\ngl_FragColor.rgb=mix(gl_FragColor.rgb,fogC,1.-exp(-fogD*fogD*ds*ds));}',extensions:{derivatives:true}});
    tmat.push(m);
    Object.keys(C).forEach(function(c){var L=C[c],N=L.length/4,g=new T.InstancedBufferGeometry(),p=c.split(','),lo=1e9,hi=-1e9;for(var i=1;i<L.length;i+=4){lo=Math.min(lo,L[i]);hi=Math.max(hi,L[i]);}
      g.setAttribute('position',bp);g.setIndex([0,1,2,0,2,3]);g.setAttribute('inst',new T.InstancedBufferAttribute(new Float32Array(L),4));g.instanceCount=N;
      var v=new T.Vector3(-1120+p[0]*320,(lo+hi)/2+9,-1120+p[1]*320);g.boundingSphere=new T.Sphere(v,Math.hypot(228,(hi-lo)/2+16));var me=new T.Mesh(g,m);me.userData={c:v,n:N};field.add(me);trees.push(me);});
  });
}
var tmat=[];
G.treeHit=function(p,r){
  var i=Math.floor(p.x/8),j=Math.floor(p.z/8);
  for(var a=-1;a<2;a++)for(var b=-1;b<2;b++){var L=hash[(i+a)+','+(j+b)];if(L)for(var n=0;n<L.length;n++){var t=L[n],K=KIND[t[4]],h=(p.y-t[1])/t[3];if(h<0||h>K.c1)continue;
    var d=Math.hypot(p.x-t[0],p.z-t[2]);if(d<.28*t[3]+r)return true;
    if(h>K.c0){var q=t[4]===2?Math.sin(Math.PI*clamp((h-K.c0)/(K.c1-K.c0),0,1)):1-.8*(h-K.c0)/(K.c1-K.c0);if(d<K.cr*q*t[3]+r*.5)return true;}}}
  return false;};
var CV={k:'',v:0};G.canopy=function(p){var i=Math.floor(p.x/8),j=Math.floor(p.z/8),k=i+','+j;if(CV.k!==k){CV.k=k;var n=0;for(var a=-4;a<5;a++)for(var b=-4;b<5;b++){var L=hash[(i+a)+','+(j+b)];if(L)n+=L.length;}CV.v=Math.min(1,n/26);}return CV.v*clamp(1.4-p.y/50,.15,1);};   // 둘레 숲의 빽빽함(0~1)
var BOX=[[-34.6,0,15.6,-25.2,4.1,22.6],[-19.2,1.9,20.2,-15.8,3.1,23.8]];   // 쉼터 · 천막
function boxes(){   // 정자 기둥과 지붕, 감시탑, 천막, 나루
  var a=PL.pavilion,y=a[3],i,q;for(i=0;i<6;i++){q=i/6*Math.PI*2;var x=a[0]+Math.cos(q)*2.35,z=a[1]-Math.sin(q)*2.35;BOX.push([x-.13,y,z-.13,x+.13,y+3,z+.13]);}
  BOX.push([a[0]-2.6,y,a[1]-2.6,a[0]+2.6,y+.45,a[1]+2.6],[a[0]-3.3,y+3,a[1]-3.0,a[0]+3.3,y+3.6,a[1]+3.0],[a[0]-1.6,y+3.6,a[1]-1.6,a[0]+1.6,y+5,a[1]+1.6]);
  a=PL.tower;y=a[3];BOX.push([a[0]-2.2,y+11.4,a[1]-2.2,a[0]+2.2,y+12.6,a[1]+2.2],[a[0]-1.45,y+12.6,a[1]-1.45,a[0]+1.45,y+14.6,a[1]+1.45]);for(i=0;i<4;i++){var sx=i&1?1:-1,sz=i&2?1:-1;for(q=0;q<4;q++){var w=2.1-.75*(q+.5)/4;BOX.push([a[0]+sx*w-.2,y+q*2.88,a[1]+sz*w-.2,a[0]+sx*w+.2,y+q*2.88+2.88,a[1]+sz*w+.2]);}}
  CAMP.forEach(function(t){var g=G.ground(t[0],t[1]);BOX.push([t[0]-1.6,g+1.95,t[1]-1.6,t[0]+1.6,g+3,t[1]+1.6]);});
  BOX.push([PIER[0]-1,WATER-1,PIER[1]-13.8,PIER[0]+1,WATER+1.0,PIER[1]]);}
var CAMP=[[58,462],[66,454],[78,456],[86,466],[62,480]],PIER=[0,0];
G.boxHit=function(p,r){for(var i=0;i<BOX.length;i++){var b=BOX[i];if(p.x>b[0]-r&&p.x<b[3]+r&&p.y>b[1]-r&&p.y<b[4]+r&&p.z>b[2]-r&&p.z<b[5]+r)return true;}return false;};
/* ---------- 풀 ---------- */
function makeGrass(n){
  if(grass){field.remove(grass);grass.geometry.dispose();grass.material.dispose();grass=null;}
  if(!n||!renderer.capabilities.isWebGL2)return;
  if(!tex.h){tex.h=new T.DataTexture(NH,129,129,T.RedFormat,T.FloatType);tex.h.internalFormat='R32F';tex.h.minFilter=tex.h.magFilter=T.NearestFilter;tex.h.needsUpdate=true;tex.h2=new T.DataTexture(MH,321,321,T.RedFormat,T.FloatType);tex.h2.internalFormat='R32F';tex.h2.minFilter=tex.h2.magFilter=T.NearestFilter;tex.h2.needsUpdate=true;}
  var g=new T.InstancedBufferGeometry(),P=[],UV=[],I=[];[0,Math.PI/2].forEach(function(a,k){var c=Math.cos(a)*.5,s=Math.sin(a)*.5;P.push(-c,0,-s,c,0,s,c,1,s,-c,1,-s);UV.push(0,0,1,0,1,1,0,1);I.push(k*4,k*4+1,k*4+2,k*4,k*4+2,k*4+3);});
  g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('uv',new T.Float32BufferAttribute(UV,2));g.setIndex(I);
  var A=new Float32Array(n*4);for(var i=0;i<n*4;i++)A[i]=Math.random();g.setAttribute('inst',new T.InstancedBufferAttribute(A,4));g.instanceCount=n;
  var R=n>5000?34:26;
  var m=new T.ShaderMaterial({side:T.DoubleSide,alphaToCoverage:true,extensions:{derivatives:true},uniforms:envU({t:{value:tex.tuft},tS:{value:tex.splat},tL:{value:tex.light},tH:{value:tex.h},tS2:{value:tex.splatmid},tL2:{value:tex.lightmid},tH2:{value:tex.h2},time:U.time,wind:U.wind,fogC:U.fogC,fogD:U.fogD,R:{value:R},ct:{value:new T.Vector2()}}),
    vertexShader:'attribute vec4 inst;uniform sampler2D tS,tL,tH,tS2,tL2,tH2;uniform vec2 wind,ct;uniform float time,R;varying vec2 vu;varying vec3 lm;varying float dry,vd;'+EU+'\n'+NOISE+
    'float H2(vec2 p){vec2 u=clamp((p+1280.)/8.,0.,319.999),i=floor(u),f=u-i;ivec2 k=ivec2(i);float a=texelFetch(tH2,k,0).r,b=texelFetch(tH2,k+ivec2(1,0),0).r,c=texelFetch(tH2,k+ivec2(0,1),0).r,d=texelFetch(tH2,k+ivec2(1,1),0).r;return f.x+f.y<1.?a+(b-a)*f.x+(c-a)*f.y:d+(c-d)*(1.-f.x)+(b-d)*(1.-f.y);}'+
    'float H(vec2 p){vec2 u=clamp((p+256.)/4.,0.,127.999),i=floor(u),f=u-i;ivec2 k=ivec2(i);float a=texelFetch(tH,k,0).r,b=texelFetch(tH,k+ivec2(1,0),0).r,c=texelFetch(tH,k+ivec2(0,1),0).r,d=texelFetch(tH,k+ivec2(1,1),0).r;return f.x+f.y<1.?a+(b-a)*f.x+(c-a)*f.y:d+(c-d)*(1.-f.x)+(b-d)*(1.-f.y);}'+
    'void main(){vec2 w=ct+mod(inst.xy*2.*R-ct+R,2.*R)-R;bool nr=max(abs(w.x),abs(w.y))<255.9;vec2 u1=vec2(w.x+256.,256.-w.y)/512.,u2=vec2(w.x+1280.,1280.-w.y)/2560.;vec3 S=nr?textureLod(tS,u1,0.).rgb:textureLod(tS2,u2,0.).rgb;float ds=length(w-ct)/R;'+
    'vec2 zd=max(abs(w-vec2(24.,-28.))-vec2(56.,68.),0.);float zn=1.-smoothstep(0.,9.,length(zd));'+
    'float s=(.45+.65*inst.z)*(1.-smoothstep(.72,1.,ds))*(1.-smoothstep(.2,.5,max(S.g,max(S.r*.75,S.b))))*mix(1.5,0.,zn)*smoothstep(.1,.4,vn(w*.22)+.2);if(max(abs(w.x),abs(w.y))>1270.)s=0.;s*=1.-.62*sn;'+
    'float y=nr?H(w):H2(w);if(y<'+(WATER+.2).toFixed(2)+')s=0.;float an=inst.w*6.283;vec2 q=mat2(cos(an),sin(an),-sin(an),cos(an))*position.xz*(1.+.5*zn);'+
    'float gu=sin(time*2.1+w.x*.35+w.y*.21)*.5+.5;vec2 bend=(wind*.055*(.4+gu)+vec2(sin(time*3.+inst.w*40.),cos(time*2.6+inst.z*30.))*.018)*position.y*position.y;'+
    'vec3 p=vec3(w.x,y-.05,w.y)+vec3(q.x*.9+bend.x,position.y*1.7,q.y*.9+bend.y)*s;vu=vec2((uv.x+floor(inst.w*3.999))/4.,uv.y);lm=nr?textureLod(tL,u1,0.).rgb:textureLod(tL2,u2,0.).rgb;lm=lm*lm*2.15;lm=mix(lm,vec3(.50,.54,.60)*(.55+.45*min(dot(lm,vec3(.4)),1.2)),ov)*lit;vd=length(cameraPosition-p);dry=vn(w*.045);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
    fragmentShader:'uniform sampler2D t;uniform vec3 fogC;uniform float fogD;varying vec2 vu;varying vec3 lm;varying float dry,vd;'+EU+'vec3 L(vec3 c){return c*c*(c*.3+.7);}void main(){vec4 c=texture2D(t,vu);float al=clamp((c.a-.35)/max(fwidth(c.a),.05)+.5,0.,1.);if(al<.02)discard;'+
    'vec3 tc=L(c.rgb)*mix(vec3(1.7,2.1,1.15),vec3(2.2,2.2,1.4),dry);tc=mix(vec3(.122,.178,.040),tc*1.12,smoothstep(.0,.32,vu.y)*.80);tc=mix(tc,vec3(dot(tc,vec3(.35,.55,.1)))*vec3(1.75,1.28,.62),gD);tc*=gT*mix(1.,.92,wet)*mix(1.,1.28,ov);tc=mix(tc,vec3(.53,.57,.63),sn*.86);gl_FragColor=vec4(tc*lm,al);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\ngl_FragColor.rgb=mix(gl_FragColor.rgb,fogC,1.-exp(-fogD*fogD*vd*vd));}'});
  grass=new T.Mesh(g,m);grass.frustumCulled=false;field.add(grass);
}
/* ---------- 시설물 ---------- */
function shade(o,c,r){o.traverse(function(m){if(m.isMesh){m.castShadow=c!==false;m.receiveShadow=r!==false;}});return o;}
var SM={};function snowy(m){   // 위를 보는 면에 눈이 쌓이는 재질(기체와 섞이지 않게 따로 만든다)
  if(!m.isMeshStandardMaterial)return m;if(SM[m.uuid])return SM[m.uuid];var c=SM[m.uuid]=m.clone();c.onBeforeCompile=function(s){s.uniforms.sn=U.sn;s.uniforms.wet=U.wet;s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform float sn,wet;').replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nfloat upy=inverseTransformDirection(normal,viewMatrix).y;diffuseColor.rgb=mix(diffuseColor.rgb*mix(1.,.72,wet),vec3(.72,.76,.82),sn*smoothstep(.35,.72,upy));');};c.customProgramCacheKey=function(){return 'snowy';};return c;}
function put(n,x,z,ry,s){var o=shade(models[n].clone());o.traverse(function(m){if(m.isMesh)m.material=Array.isArray(m.material)?m.material.map(snowy):snowy(m.material);});o.position.set(x,G.ground(x,z),z);o.rotation.y=ry||0;if(s)o.scale.setScalar(s);field.add(o);return o;}
function inst(n,L,far){models[n].traverse(function(m){if(!m.isMesh)return;var im=new T.InstancedMesh(m.geometry,snowy(m.material),L.length),M=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler();
  L.forEach(function(a,i){e.set(0,a[2]||0,0);q.setFromEuler(e);M.compose(new T.Vector3(a[0],G.ground(a[0],a[1])+(a[4]||0),a[1]),q,new T.Vector3(1,1,1).multiplyScalar(a[3]||1));im.setMatrixAt(i,M);});im.castShadow=!far;im.receiveShadow=!far;im.frustumCulled=false;field.add(im);if(far)FR.push({m:im,a:im.instanceMatrix.array.slice(),n:L.length});});}
/* 넓은 구역의 바위는 드론 둘레 것만 그린다 */
var FR=[],FRp=new T.Vector3(1e9,0,0);
function nearRocks(){if(Math.hypot(FRp.x-cam.position.x,FRp.z-cam.position.z)<50)return;FRp.copy(cam.position);var R=q==='low'?260:q==='mid'?380:620;FR.forEach(function(f){var o=f.m.instanceMatrix.array,k=0;for(var i=0;i<f.n;i++){var j=i*16;if(Math.hypot(f.a[j+12]-FRp.x,f.a[j+14]-FRp.z)<R){for(var t=0;t<16;t++)o[k*16+t]=f.a[j+t];k++;}}f.m.count=k;f.m.instanceMatrix.needsUpdate=true;});}
var sock;
function makeProps(){
  put('hut',-30,19,Math.PI);put('tent',-17.5,22,.5);put('table',-22,13,.3);put('windpole',-12,16);
  sock=shade(models.sock);sock.position.set(-12,G.ground(-12,16)+5.9,16);field.add(sock);
  var bd=put('board',-6.5,8.5,Math.PI-.35),c=document.createElement('canvas');c.width=1024;c.height=512;var g=c.getContext('2d');
  g.fillStyle='#f4f7f4';g.fillRect(0,0,1024,512);g.fillStyle='#17303b';g.fillRect(0,0,1024,120);g.fillStyle='#fff';g.font='800 66px "DS",sans-serif';g.fillText('드론 비행 연습장',44,82);
  g.fillStyle='#17303b';g.font='700 46px "DS",sans-serif';['잔디 무늬 한 칸은 5 m','바람자루로 바람 방향을 확인하세요','개울과 숲에 닿으면 추락합니다'].forEach(function(t,i){g.fillStyle='#f25c05';g.beginPath();g.arc(62,206+i*96,13,0,7);g.fill();g.fillStyle='#17303b';g.fillText(t,96,222+i*96);});
  var t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.anisotropy=8;var p=new T.Mesh(new T.PlaneGeometry(2.6,1.3),new T.MeshStandardMaterial({map:t,roughness:.6}));p.position.set(0,1.5,-.045);p.rotation.y=Math.PI;bd.add(p);
  p=p.clone();p.position.z=.045;p.rotation.y=0;bd.add(p);
  var F=[];for(var i=0;i<34;i++)F.push([-37+i*3,44,0]);for(i=0;i<15;i++)F.push([-38.5,42.5-i*3-0,Math.PI/2]);F=F.filter(function(a){return !(a[1]===44&&a[0]<-31&&a[0]>-38);});inst('fence',F);
  inst('cone',[[3,1.8],[-3,1.8],[3,-3],[-3,-3],[-20,17],[-20,24],[-9,-9],[9,-9],[-14,-25],[14,-25]].map(function(a,i){return [a[0],a[1],i*.7];}));
  var R=[[],[],[]],r=mulberry(5);for(i=0;i<150;i++){var z=-250+r()*500,s=r()<.5?-1:1,x=riverx(z)+s*(5.2+r()*4.5);R[i%3].push([x,z,r()*6.3,.25+r()*r()*1.3,-.1]);}
  for(i=0;i<110;i++){var X=-245+r()*490,Z=-245+r()*490;if(Math.abs(X-24)<78&&Math.abs(Z+28)<90)continue;if(Math.abs(X-riverx(Z))<10)continue;R[i%3].push([X,Z,r()*6.3,.4+r()*r()*2.6,-.25]);}
  R.forEach(function(L,i){inst('rock'+i,L);});
  R=[[],[],[]];for(i=0;i<620;i++){var bk=i<240;z=-1240+r()*2480;x=bk?riverx(z)+(r()<.5?-1:1)*(G.riverW(z)-2+r()*6):-1240+r()*2480;if(Math.max(Math.abs(x),Math.abs(z))<262||G.nearPlace(x,z,36))continue;R[i%3].push([x,z,r()*6.3,bk?.3+r()*r()*1.8:.6+r()*r()*4.2,-.3]);}
  R.forEach(function(L,i){inst('rock'+i,L,true);});
  put('pavilion',PL.pavilion[0],PL.pavilion[1]);put('tower',PL.tower[0],PL.tower[1]);CAMP.forEach(function(t,i){put('tent',t[0],t[1],i*1.3);});put('table',70,468,.4);put('table',74,474,1.2);
  z=LZ+LR-1;x=riverx(LZ);while(G.ground(x,z)<WATER+.05&&z<LZ+LR+14)z+=.5;PIER[0]=x;PIER[1]=z;put('pier',x,z).position.y=WATER;boxes();
}
function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
/* 착륙장 */
G.pad=function(r,moving){
  var c=document.createElement('canvas');c.width=c.height=512;var g=c.getContext('2d'),C=256;function d(R,f){g.fillStyle=f;g.beginPath();g.arc(C,C,R,0,7);g.fill();}
  d(254,moving?'#17303b':'#f25c05');d(236,'#f4f7f4');d(214,moving?'#1f6f8b':'#2b3a40');
  if(moving){d(128,'#f4f7f4');d(118,'#f25c05');d(44,'#f4f7f4');}else{g.strokeStyle='#f4f7f4';g.lineWidth=9;g.beginPath();g.arc(C,C,168,0,7);g.stroke();g.fillStyle='#f4f7f4';g.fillRect(186,150,40,212);g.fillRect(286,150,40,212);g.fillRect(200,236,112,40);
    g.fillStyle='#f25c05';g.beginPath();g.moveTo(C,24);g.lineTo(C+26,64);g.lineTo(C-26,64);g.fill();}
  var t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.anisotropy=8;
  var o=new T.Group(),m=new T.Mesh(new T.CylinderGeometry(r,r*1.01,.035,48),[new T.MeshStandardMaterial({color:0x2b3a40,roughness:.9}),new T.MeshStandardMaterial({map:t,roughness:.85}),new T.MeshStandardMaterial({color:0x222222})]);
  m.position.y=.012;m.rotation.y=Math.PI/2;m.receiveShadow=true;o.add(m);field.add(o);return o;};
/* 게이트 */
var gLed=[new T.MeshBasicMaterial({color:0x3dff9a,toneMapped:false}),new T.MeshBasicMaterial({color:0xaab6bb})],
 portal=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{time:U.time},vertexShader:'varying vec2 u;void main(){u=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 u;uniform float time;void main(){float r=length(u);float w=smoothstep(.06,0.,abs(fract(r*2.-time*.7)-.5)-.02)*.16;gl_FragColor=vec4(.25,1.,.62,(smoothstep(.35,1.,r)*.24+w*r)*step(r,.98));}'});
G.gate=function(r,h,pole){
  var o=new T.Group(),ring=shade(models.gate.clone()),led=models.gateled.clone(),po=new T.Mesh(new T.CircleGeometry(.96,48),portal);ring.scale.setScalar(r);led.scale.setScalar(r);po.scale.setScalar(r);
  o.add(ring);o.add(led);o.add(po);
  o.userData={set:function(on){led.traverse(function(m){if(m.isMesh)m.material=gLed[on?0:1];});po.visible=on;}};
  if(pole&&h>r){var g=new T.Group(),p=shade(models.gatepole.clone()),b=shade(models.gatebase.clone());p.scale.set(1,Math.max(h-r*1.05,.05),1);g.add(p);g.add(b);o.userData.pole=g;}
  return o;};
/* 표시 구: 가장자리만 빛나는 공 + 바닥까지 내려오는 줄 */
G.marker=function(op){
  var u={c:{value:new T.Color(0xffb020)},o:{value:op}},m=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:u,vertexShader:'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}',
    fragmentShader:'varying vec3 n,v;uniform vec3 c;uniform float o;void main(){float f=1.-abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(c,(.10+.75*pow(f,2.2))*o);}'});
  m.color=u.c.value;var s=new T.Mesh(new T.SphereGeometry(1,40,28),m);
  var lm=new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.55*op,depthWrite:false}),l=new T.Mesh(new T.CylinderGeometry(.012,.012,1,6),lm),r=new T.Mesh(new T.RingGeometry(.86,1,48),lm);r.rotation.x=-Math.PI/2;
  var o=new T.Group();o.add(s);o.add(l);o.add(r);o.material=m;field.add(o);
  o.userData.fit=function(){var y=o.position.y-G.ground(o.position.x,o.position.z)-.05,k=o.scale.x;l.scale.set(1/k,Math.max(y-k,.01)/k,1/k);l.position.y=-(y+k)/2/k;r.position.y=-y/k;};
  return o;};
/* 기체 */
var discT;
function disc(){if(!discT){var c=document.createElement('canvas');c.width=c.height=128;var g=c.getContext('2d'),q=g.createRadialGradient(64,64,6,64,64,63);q.addColorStop(0,'rgba(210,220,226,.05)');q.addColorStop(.55,'rgba(205,216,224,.20)');q.addColorStop(.93,'rgba(230,238,242,.40)');q.addColorStop(1,'rgba(230,238,242,0)');g.fillStyle=q;g.fillRect(0,0,128,128);discT=new T.CanvasTexture(c);}
  return new T.MeshBasicMaterial({map:discT,transparent:true,depthWrite:false,side:T.DoubleSide});}
G.drone=function(i){
  var o=shade(models['D'+i].clone()),P=[],bx=new T.Box3().setFromObject(o),w=new T.Group();o.position.y=-bx.min.y-.12;w.add(o);
  o.traverse(function(n){if(/^P\d/.test(n.name)&&(n.isMesh||n.isGroup)&&!/^P\d/.test(n.parent.name))P.push(n);});
  P.forEach(function(n){var b=new T.Box3().setFromObject(n),z=b.getSize(new T.Vector3()),d=new T.Mesh(new T.CircleGeometry(Math.max(z.x,z.z)/2*1.02,28),disc());d.rotation.x=-Math.PI/2;d.position.copy(n.position);d.position.y+=.004;n.parent.add(d);n.userData.disc=d;});
  w.userData={props:P,top:bx.max.y-bx.min.y};return w;};
/* ---------- 터널 ---------- */
var tIM=[],TS=9;
function triConcrete(m){
  m.onBeforeCompile=function(s){s.uniforms.tC={value:tex.concrete};
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vP,vQ;').replace('#include <begin_vertex>','#include <begin_vertex>\nvP=position;vQ=normal;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vP,vQ;uniform sampler2D tC;').replace('#include <map_fragment>','vec3 q=abs(vQ);vec2 uu=q.y>.6?vP.xz:(q.x>.6?vP.zy:vP.xy);vec3 tc=texture2D(tC,uu/5.).rgb;tc=pow(tc,vec3(2.2));'+
      'float ao=smoothstep(-.2,1.6,5.-abs(vP.x)+(q.x>.6?2.:0.))*smoothstep(-.4,1.4,min(vP.y,10.-vP.y)+(q.y>.6?2.:0.));diffuseColor.rgb=tc*.62*(.35+.65*ao);');};
  m.customProgramCacheKey=function(){return 'tric';};return m;}
function makeTunnel(){
  models.tunnel.traverse(function(m){if(!m.isMesh)return;var mt=m.material.clone();if(m.material.name==='tconc')triConcrete(mt);if(m.material.name==='tled'){mt.color.setHex(0);mt.emissive.setHex(0x35c4ff);mt.emissiveIntensity=2.4;}if(m.material.name==='darkmetal'){mt.roughness=.6;mt.envMapIntensity=.6;}var im=new T.InstancedMesh(m.geometry,mt,TS);im.frustumCulled=false;tunnel.add(im);tIM.push(im);});
}
var MM=new T.Matrix4();G.segAt=function(i,z){MM.makeTranslation(0,0,z);tIM.forEach(function(m){m.setMatrixAt(i,MM);m.instanceMatrix.needsUpdate=true;});};
var obG=new T.BoxGeometry(1,1,1),obM=[0xff5a1e,0xffb020,0xff3d78].map(function(c){var m=new T.MeshStandardMaterial({color:0x3b444b,roughness:.5,metalness:.4,emissive:c});
  m.onBeforeCompile=function(s){s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vP,vH,vQ;').replace('#include <begin_vertex>','#include <begin_vertex>\nvH=vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz))*.5;vP=position*2.*vH;vQ=normal;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vP,vH,vQ;').replace('#include <emissivemap_fragment>','vec3 e=vH-abs(vP);vec3 k=abs(vQ);float ed=k.z>.5?min(e.x,e.y):(k.x>.5?min(e.y,e.z+.02):min(e.x,e.z+.02));'+
      'float gl=1.-smoothstep(.05,.085,ed);float sp=step(.5,fract((vP.x+vP.y+vP.z)*.9));vec3 hz=mix(vec3(.02),emissive,sp);float bn=step(ed,.55);diffuseColor.rgb=mix(diffuseColor.rgb*(.8+.2*step(.03,abs(fract(vP.x*.5)-.5))),hz,bn);totalEmissiveRadiance*=gl*2.6+bn*sp*.22;');};
  m.customProgramCacheKey=function(){return 'obst';};return m;});
G.obst=function(k){return new T.Mesh(obG,obM[Math.abs(k)%3]);};
/* ---------- 계절과 날씨 ---------- */
var SEA={ // gT 풀 색 · gD 마른 정도 · fT 숲바닥 · 나무 셋: [색A, 색B, 경계, 섞임, 세기A, 세기B]
  spring:{gT:[1.14,1.12,.86],gD:.04,fT:[1.05,1.12,.9],aut:0,sn:0,flw:1,fog:[.775,.845,.895],t:[[[1,1,1],[1.2,1.35,.45],.55,.02,0,.35],[[1,1,1],[1.45,1.75,.42],.60,.02,0,.7],[[1.35,1.75,.40],[4.6,3.05,3.5],.52,.02,.75,.95]]},
  summer:{gT:[1,1,1],gD:0,fT:[1,1,1],aut:0,sn:0,flw:.15,fog:[.765,.839,.902],t:[[[1,1,1],[1,1,1],.5,.1,0,0],[[1,1,1],[1,1,1],.5,.1,0,0],[[1,1,1],[1,1,1],.5,.1,0,0]]},
  autumn:{gT:[1.04,.98,.86],gD:.55,fT:[1.9,1.15,.55],aut:1,sn:0,flw:0,fog:[.815,.845,.868],t:[[[1,1,1],[1,1,1],.5,.1,0,0],[[1,1,1],[2.7,1.35,.16],.42,.02,.0,.92],[[3.4,.62,.10],[3.2,1.65,.12],.5,.42,.95,.95]]},
  winter:{gT:[.95,.92,.9],gD:.85,fT:[1.2,1.0,.85],aut:.1,sn:1,flw:0,fog:[.80,.852,.905],t:[[[1,1,1],[1,1,1],.5,.1,0,0],[[1,1,1],[1.5,1.05,.62],.62,.02,0,.8],[[1,1,1],[1,1,1],.5,.1,0,0]]}},
 WEA={ // 구름 · 밝기 · 안개색 · 안개 · 비 · 눈발 · 젖음 · 하늘색 · 바람
  clear:{ov:0,lit:[1,1,1],fog:null,fd:.00062,rain:0,snow:0,wet:0,sky:[.7,.74,.78],wind:0},
  cloudy:{ov:.94,lit:[.98,.99,1.02],fog:[.70,.745,.78],fd:.00095,rain:0,snow:0,wet:0,sky:[.70,.735,.765],wind:0},
  fog:{ov:.97,lit:[1.02,1.03,1.05],fog:[.80,.825,.835],fd:.0082,rain:0,snow:0,wet:.25,sky:[.80,.825,.835],wind:0},
  rain:{ov:1,lit:[.72,.75,.80],fog:[.565,.61,.645],fd:.0021,rain:.62,snow:0,wet:1,sky:[.545,.585,.62],wind:.4},
  storm:{ov:1,lit:[.44,.48,.55],fog:[.345,.385,.42],fd:.0030,rain:1,snow:0,wet:1,sky:[.33,.365,.405],wind:1.5},
  snow:{ov:.96,lit:[.95,.98,1.03],fog:[.765,.80,.835],fd:.0030,rain:0,snow:.6,wet:0,sky:[.745,.78,.815],wind:.3},
  blizzard:{ov:1,lit:[.80,.84,.90],fog:[.715,.755,.80],fd:.0088,rain:0,snow:1,wet:0,sky:[.70,.74,.785],wind:1.6}},
 EV={sea:'summer',wea:'clear',c:null,g:null,wind:0,bolt:6};
function envGoal(){var a=SEA[EV.sea],w=WEA[EV.wea],o=[w.ov,w.fd*1000,w.rain,w.snow,w.wet,w.wind].concat(w.lit,w.fog||a.fog,w.sky,a.gT,a.fT,[a.gD,a.aut,a.sn,a.flw]);return o;}
function envSet(){var c=EV.c,i;U.ov.value=c[0];U.fogD.value=c[1]/1000;U.rain.value=c[2];U.wet.value=c[4];EV.wind=c[5];U.lit.value.set(c[6],c[7],c[8]).multiplyScalar(1+U.flash.value*1.6);U.fogC.value.setRGB(c[9],c[10],c[11]);U.fogC.value.offsetHSL(0,0,U.flash.value*.22);U.skyD.value.set(c[12],c[13],c[14]);U.gT.value.set(c[15],c[16],c[17]);U.fT.value.set(c[18],c[19],c[20]);U.gD.value=c[21];U.aut.value=c[22];U.sn.value=c[23];U.flw.value=c[24];
  if(!isTun){var l=(c[6]+c[7]+c[8])/3;scene.fog.color.copy(U.fogC.value);scene.fog.density=U.fogD.value;sun.intensity=2.5*(1-c[0]*.86)*l;hemi.intensity=(.35+c[0]*1.0+c[23]*.15)*l*(1+U.flash.value*2);}
  for(i=0;i<2;i++)if(fall[i]){fall[i].visible=c[2+i]>.01;fall[i].material.uniforms.am.value=c[2+i];}}
/* 비행 제한 구역 빨간 띠: 지형을 따라 두르고, 가까이 가면 드론 높이에도 띠가 나타난다 */
G.fence=function(FL){var T=THREE,P=[],H=[],D=[],I=[],N=230,side,i,k=0,d=0;
  var C=[[-FL,-FL],[FL,-FL],[FL,FL],[-FL,FL]];
  for(side=0;side<4;side++){var a=C[side],b=C[(side+1)%4];
    for(i=0;i<=N;i++){var x=a[0]+(b[0]-a[0])*i/N,z=a[1]+(b[1]-a[1])*i/N,y=Math.max(G.ground(x,z),G.WATER);
      P.push(x,y-2,z,x,y+16,z);H.push(0,1);d=side*2*FL+2*FL*i/N;D.push(d,d);
      if(i<N)I.push(k,k+2,k+1,k+1,k+2,k+3);k+=2;}}
  var g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('h',new T.Float32BufferAttribute(H,1));g.setAttribute('d',new T.Float32BufferAttribute(D,1));g.setIndex(I);
  var u={dy:{value:0},near:{value:0},t:{value:0}};
  var m=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:'attribute float h;attribute float d;varying float vh;varying float vd;varying float vy;varying float vr;void main(){vh=h;vd=d;vec4 w=modelMatrix*vec4(position,1.);vy=w.y;vr=distance(w.xz,cameraPosition.xz);gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:'uniform float dy;uniform float near;uniform float t;varying float vh;varying float vd;varying float vy;varying float vr;void main(){float edge=max(smoothstep(.8,.86,vh),1.-smoothstep(.16,.22,vh));float st=step(.5,fract((vd+vh*18.+t*6.)/24.));float a=mix(.3+.22*st,.92,edge);a*=1.-.4*smoothstep(700.,2400.,vr);gl_FragColor=vec4(mix(vec3(.93,.07,.05),vec3(1.,.3,.2),st*(1.-edge)),a);}'});
  var mesh=new T.Mesh(g,m);mesh.frustumCulled=false;mesh.renderOrder=5;
  /* 드론 높이의 띠 (띠보다 높이 날 때도 경계가 보이게) */
  var P2=[],H2=[],D2=[],I2=[];k=0;
  for(side=0;side<4;side++){var a2=C[side],b2=C[(side+1)%4];
    P2.push(a2[0],-4,a2[1],a2[0],4,a2[1],b2[0],-4,b2[1],b2[0],4,b2[1]);H2.push(0,1,0,1);D2.push(side*2*FL,side*2*FL,(side+1)*2*FL,(side+1)*2*FL);I2.push(k,k+2,k+1,k+1,k+2,k+3);k+=4;}
  var g2=new T.BufferGeometry();g2.setAttribute('position',new T.Float32BufferAttribute(P2,3));g2.setAttribute('h',new T.Float32BufferAttribute(H2,1));g2.setAttribute('d',new T.Float32BufferAttribute(D2,1));g2.setIndex(I2);
  var m2=m.clone();m2.uniforms=u;m2.fragmentShader='uniform float near;uniform float t;varying float vh;varying float vd;void main(){float st=step(.5,fract((vd+vh*8.+t*6.)/12.));float e=max(step(.85,vh),1.-step(.15,vh));gl_FragColor=vec4(.95,.08,.05,near*mix(.12+.3*st,.85,e));}';
  var band=new T.Mesh(g2,m2);band.frustumCulled=false;band.renderOrder=6;
  var grp=new T.Group();grp.add(mesh);grp.add(band);grp.visible=false;scene.add(grp);
  return {show:function(v){grp.visible=v;},update:function(pos,now){var dist=FL-Math.max(Math.abs(pos.x),Math.abs(pos.z));u.t.value=now%24000/1000;u.near.value=Math.max(0,Math.min(1,(150-dist)/110));band.position.y=pos.y;band.visible=u.near.value>0;return dist;}};
};
G.env=function(sea,wea,now){
  var ch=sea!==EV.sea||!EV.c;EV.sea=sea;EV.wea=wea;EV.g=envGoal();
  if(ch){SEA[sea].t.forEach(function(t,k){var u=tmat[k].uniforms;u.tA.value.fromArray(t[0]);u.tB.value.fromArray(t[1]);u.tp.value.set(t[2],t[3],t[4],t[5]);u.sk.value=k===2?.45:.95;});tmat[2].uniforms.t.value=sea==='winter'?tex.bare:tex.tree2;tex.bare.anisotropy=4;}
  if(now||!EV.c||ch){EV.c=EV.g.slice();U.flash.value=0;}envSet();};
G.envNow=function(){return EV.c?{rain:EV.c[2],snow:EV.c[3]}:{rain:0,snow:0};};G.envWind=function(){return EV.wind;};G.onBolt=null;
var fall=[],foff=[new T.Vector3(),new T.Vector3()],lc=new T.Vector3(),cv=new T.Vector3();
function makeFall(){
  var N=6500,S=new Float32Array(N*2*4),i,j;for(i=0;i<N;i++){var a=Math.random(),b=Math.random(),c=Math.random();for(j=0;j<2;j++)S.set([a,b,c,i/N+(j?2:0)],(i*2+j)*4);}
  var g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(N*6),3));g.setAttribute('s',new T.BufferAttribute(S,4));
  var head='attribute vec4 s;uniform vec3 off,vel,bx;uniform float am,time,px;varying float al;vec3 P(vec3 q){return mod(q*bx+off-cameraPosition,bx)+cameraPosition-bx*.5;}';
  var m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{off:{value:foff[0]},vel:{value:new T.Vector3()},bx:{value:new T.Vector3(34,24,34)},am:{value:0},time:U.time,px:{value:1},col:U.fogC},
    vertexShader:head+'void main(){float e=step(1.5,s.w),id=s.w-e*2.;vec3 p=P(s.xyz);float d=length(p-cameraPosition);p-=vel*.045*e;al=(.55-.35*e)*smoothstep(17.,6.,d)*smoothstep(.4,1.6,d);gl_Position=id>am?vec4(0.,0.,9.,1.):projectionMatrix*viewMatrix*vec4(p,1.);}',
    fragmentShader:'varying float al;uniform vec3 col;void main(){gl_FragColor=vec4(col*.55+.45,al);}'});
  fall[0]=new T.LineSegments(g,m);
  N=5200;S=new Float32Array(N*4);for(i=0;i<N;i++)S.set([Math.random(),Math.random(),Math.random(),i/N],i*4);g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(N*3),3));g.setAttribute('s',new T.BufferAttribute(S,4));
  m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{off:{value:foff[1]},vel:{value:new T.Vector3()},bx:{value:new T.Vector3(30,20,30)},am:{value:0},time:U.time,px:{value:1},lit:U.lit},
    vertexShader:head+'void main(){vec3 q=s.xyz;vec3 p=P(q);p.x+=sin(time*1.3+s.w*80.)*.35;p.z+=cos(time*1.1+s.w*57.)*.35;float d=length(p-cameraPosition);al=smoothstep(14.8,9.,d)*smoothstep(.25,1.,d);gl_PointSize=clamp(px*(.026+.03*fract(s.w*37.))/d,1.4,px*.05);gl_Position=s.w>am?vec4(0.,0.,9.,1.):projectionMatrix*viewMatrix*vec4(p,1.);}',
    fragmentShader:'varying float al;uniform vec3 lit;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(.96,.98,1.)*min(lit*1.05,1.),al*.9*(1.-smoothstep(.28,.5,r)));}'});
  fall[1]=new T.Points(g,m);fall.forEach(function(f){f.frustumCulled=false;f.visible=false;f.renderOrder=5;field.add(f);});
}
function envTick(dt){
  var c=EV.c,g=EV.g,i,mv=false;if(!c)return;for(i=0;i<c.length;i++){var d=g[i]-c[i];if(Math.abs(d)>1e-4){c[i]+=d*Math.min(1,dt*.45);mv=true;}else c[i]=g[i];}
  if(EV.wea==='storm'&&!isTun&&dt){EV.bolt-=dt;if(EV.bolt<=0){EV.bolt=5+Math.random()*13;EV.f=.55;var far=Math.random();EV.fp=1-.6*far;if(G.onBolt)G.onBolt(far);}}
  if(EV.f>0){EV.f-=dt;var t=.55-EV.f;U.flash.value=Math.max(0,EV.fp*(Math.exp(-t*16)+.8*Math.exp(-Math.pow((t-.17)*22,2))));mv=true;}else if(U.flash.value){U.flash.value=0;mv=true;}
  if(mv)envSet();
  cv.copy(cam.position).sub(lc);lc.copy(cam.position);if(dt>0&&cv.length()<4)cv.divideScalar(dt);else cv.set(0,0,0);var W=U.wind.value,h=innerHeight*renderer.getPixelRatio();
  if(fall[0].visible){fall[0].material.uniforms.vel.value.set(W.x*1.2,-11,W.y*1.2).addScaledVector(cv,-1);foff[0].x+=W.x*1.2*dt;foff[0].y-=11*dt;foff[0].z+=W.y*1.2*dt;}
  if(fall[1].visible){foff[1].x+=W.x*1.5*dt;foff[1].y-=(1.3+W.length()*.12)*dt;foff[1].z+=W.y*1.5*dt;fall[1].material.uniforms.px.value=h*1.1;}
  nearRocks();
  var qk=q==='high'?1:q==='mid'?.75:.45;for(i=0;i<trees.length;i++){var o=trees[i],D=Math.hypot(o.userData.c.x-cam.position.x,o.userData.c.z-cam.position.z);o.visible=D<2300;o.geometry.instanceCount=D<420?o.userData.n:Math.ceil(o.userData.n*(D<900?.4+.6*qk:qk));}
}
/* ---------- 화면 설정 ---------- */
var q='high',scaleK=1,isTun=false;
G.setTunnel=function(on){isTun=on;field.visible=!on;tunnel.visible=on;scene.background=on?new T.Color(0x0b1116):null;scene.fog.color.setHex(0x0b1116);scene.fog.density=.0105;
  sun.visible=!on;scene.environment=on?envT:env;hemi.intensity=on?.30:.35;hemi.color.setHex(on?0xbfe2ff:0xcfe2f5);hemi.groundColor.setHex(on?0x3a4650:0x6f7a4c);lamp.intensity=on?1.7:0;if(!on&&EV.c)envSet();};
G.quality=function(n){q=n;var Q=QS[n];renderer.shadowMap.enabled=Q.shadow>0;sun.castShadow=Q.shadow>0;if(Q.shadow&&sun.shadow.mapSize.x!==Q.shadow){sun.shadow.mapSize.set(Q.shadow,Q.shadow);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}}
  scene.traverse(function(o){if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(function(m){m.needsUpdate=true;});});if(ready)makeGrass(Q.grass);G.resize();};
G.scale=function(k){if(k!==undefined){scaleK=k;G.resize();}return scaleK;};
G.resize=function(){var w=innerWidth,h=innerHeight;renderer.setPixelRatio(Math.max(.6,Math.min(devicePixelRatio||1,QS[q].dpr)*scaleK));renderer.setSize(w,h,false);cam.aspect=w/h;cam.fov=w>h?75:95;cam.updateProjectionMatrix();};
var fc=new T.Vector3(),sq=new T.Vector3();
G.render=function(dt,focus,wind){
  envTick(dt);U.time.value+=dt;U.wind.value.x+=(wind.x-U.wind.value.x)*Math.min(1,dt*2);U.wind.value.y+=(wind.z-U.wind.value.y)*Math.min(1,dt*2);
  if(isTun)lamp.position.set(focus.x*.6,focus.y*.6+2,focus.z-2);
  else{ // 그림자 칸을 한 점씩 맞춰 떨림을 줄인다
    var st=84/Math.max(sun.shadow.mapSize.x,1)*4;fc.set(Math.round(focus.x/st)*st,0,Math.round(focus.z/st)*st);sun.target.position.copy(fc);sun.position.copy(fc).addScaledVector(SUN,130);sun.target.updateMatrixWorld();
    if(sock){var W=U.wind.value,sp=W.length(),t=U.time.value;sock.rotation.set(0,Math.atan2(-W.x,-W.y)+Math.sin(t*1.7)*.06,0,'YXZ');sock.rotation.x=-(1.15*Math.exp(-sp*.55))+Math.sin(t*4.3)*.04*sp;}
    if(grass)grass.material.uniforms.ct.value.set(cam.position.x-Math.sin(0),cam.position.z);
  }
  renderer.render(scene,cam);};
G.info=function(){return renderer.info.render;};
})();
