/* 그래픽(gfx): 지형 · 나무 · 풀 · 물 · 하늘 · 기체 · 터널. 게임 규칙은 game.js 에 있다.
   모형과 그림은 tools/ 의 블렌더 스크립트로 만들어 assets/pack-*.js 에 담았다(file:// 로 열어도 되게 data URL 사용). */
(function(){
'use strict';
var T=THREE,PK=window.PK||{},G={},DEG=Math.PI/180;window.GFX=G;
var SUN=new T.Vector3(.55,.62,.56).normalize(),FOG=0xc3d6e6,WATER=-.55;
var U={time:{value:0},wind:{value:new T.Vector2(1,0)},fogC:{value:new T.Color(FOG)},fogD:{value:.00082}};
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
  scene=new T.Scene();scene.fog=new T.FogExp2(FOG,U.fogD.value);cam=new T.PerspectiveCamera(75,1,.1,3200);
  hemi=new T.HemisphereLight(0xcfe2f5,0x6f7a4c,.35);scene.add(hemi);
  sun=new T.DirectionalLight(0xfff0db,2.5);scene.add(sun);scene.add(sun.target);
  sun.shadow.camera.left=sun.shadow.camera.bottom=-42;sun.shadow.camera.right=sun.shadow.camera.top=42;sun.shadow.camera.near=10;sun.shadow.camera.far=260;sun.shadow.bias=-.0004;sun.shadow.normalBias=.03;
  lamp=new T.PointLight(0xfff1dc,0,38,1.6);scene.add(lamp);
  field=new T.Group();tunnel=new T.Group();scene.add(field);scene.add(tunnel);tunnel.visible=false;
  G.renderer=renderer;G.scene=scene;G.cam=cam;G.field=field;G.tunnel=tunnel;G.sunDir=SUN;
  return G;
};
G.build=function(){PK=window.PK;
  var L=[loadTex('sky'),loadTex('grass',0,1),loadTex('forest',0,1),loadTex('gravel',0,1),loadTex('rock',0,1),loadTex('concrete',1,1),loadTex('splat'),loadTex('light'),loadTex('lightfar'),loadTex('tuft'),
    loadTex('tree0'),loadTex('tree1'),loadTex('tree2')];
  L.push(new Promise(function(ok,no){new T.GLTFLoader().parse(b64('models'),'',function(g){g.scene.children.slice().forEach(function(o){models[o.name]=o;});ok();},no);}));
  return Promise.all(L).then(function(){readHeights();makeSky();makeTerrain();makeWater();makeTrees();makeProps();makeTunnel();ready=true;PK=window.PK={};});
};

/* ---------- 지형 높이(물리와 같은 값) ---------- */
var NH,FH,TR;
function readHeights(){var b=b64('height'),n=new Int16Array(b,0,129*129);NH=new Float32Array(n.length);for(var i=0;i<n.length;i++)NH[i]=n[i]*.02;
  FH=new Float32Array(b.slice(129*129*2));TR=PK.trees;}
function samp(a,n,half,x,z){var u=clamp((x+half)/(2*half)*(n-1),0,n-1.0001),v=clamp((z+half)/(2*half)*(n-1),0,n-1.0001),i=u|0,j=v|0,f=u-i,g=v-j,k=j*n+i;
  // 화면의 삼각형과 똑같이 나눠 계산
  var h00=a[k],h10=a[k+1],h01=a[k+n],h11=a[k+n+1];
  return f+g<1?h00+(h10-h00)*f+(h01-h00)*g:h11+(h01-h11)*(1-f)+(h10-h11)*(1-g);}
G.ground=function(x,z){return NH?(Math.abs(x)<256&&Math.abs(z)<256?samp(NH,129,256,x,z):samp(FH,97,1536,x,z)):0;};
G.WATER=WATER;
function gridGeo(a,n,half,skip){
  var p=new Float32Array(n*n*3),ix=[],i,j,st=2*half/(n-1);
  for(j=0;j<n;j++)for(i=0;i<n;i++){var k=(j*n+i)*3;p[k]=-half+i*st;p[k+1]=a[j*n+i];p[k+2]=-half+j*st;}
  for(j=0;j<n-1;j++)for(i=0;i<n-1;i++){if(skip&&skip(-half+i*st,-half+j*st,st))continue;var q=j*n+i;ix.push(q,q+n,q+1,q+1,q+n,q+n+1);}
  var g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setIndex(n*n>65535?new T.Uint32BufferAttribute(ix,1):new T.Uint16BufferAttribute(ix,1));g.computeVertexNormals();return g;}
var NOISE='float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\n'+
 'float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}\n';
function terrainMat(far){
  var m=new T.MeshLambertMaterial({color:0xffffff});
  m.onBeforeCompile=function(s){
    var u=s.uniforms;u.tG={value:tex.grass};u.tF={value:tex.forest};u.tD={value:tex.gravel};u.tR={value:tex.rock};u.tS={value:tex.splat};u.tL={value:far?tex.lightfar:tex.light};
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW;varying vec3 vNn;').replace('#include <begin_vertex>','#include <begin_vertex>\nvW=position;vNn=normal;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vW;varying vec3 vNn;uniform sampler2D tG,tF,tD,tR,tS,tL;\n'+NOISE+'vec3 L(vec3 c){return c*c*(c*.3+.7);}')
    .replace('#include <map_fragment>',[
      'vec2 p=vW.xz;float dist=length(cameraPosition-vW);',
      'float n1=vn(p*.045),n2=vn(p*.013+7.),n3=vn(p*.31);',
      'vec3 g=mix(texture2D(tG,p/4.).rgb,texture2D(tG,p.yx/17.3+.37).rgb,.35+.3*smoothstep(20.,140.,dist));g=L(g);',
      far?'vec3 S=vec3(smoothstep(.40,.52,vn(p*.0125+vec2(8.,2.))*.6+vn(p*.031)*.4),0.,smoothstep(.75,1.2,length(vNn.xz)/max(vNn.y,.2)+(n1-.5)*.5)*.85);':'vec3 S=texture2D(tS,vec2(p.x+256.,256.-p.y)/512.).rgb;',
      'g*=mix(vec3(.82,.92,.70),vec3(1.02,1.06,.86),n1)*(.82+.36*n2);',
      // 연습장: 5 m 간격으로 깎은 잔디 무늬(거리 짐작용)
      far?'':'vec2 zd=max(abs(p-vec2(24.,-28.))-vec2(56.,68.),0.);float zn=1.-smoothstep(0.,9.,length(zd));vec2 fw=max(fwidth(p)*.8,.12);vec2 q=abs(fract(p/10.)-.5)*10.;vec2 st=smoothstep(2.5-fw,2.5+fw,q);float ck=mix(st.x,1.-st.x,st.y);g=mix(g,g*mix(vec3(.86,.9,.8),vec3(1.16,1.13,1.1),ck),zn*.75);',
      'vec3 r;vec3 f=L(texture2D(tF,p/3.6).rgb)*vec3(.72,.86,.5)*1.1;f=mix(f,g*.62,.35+.4*n3);'+(far?'f=mix(f,vec3(.030,.056,.022)*(.7+.6*n3),.75);g*=vec3(.62,.72,.62);':''),
      'vec3 d=L(texture2D(tD,p/3.1).rgb)*vec3(1.02,.96,.86);d=mix(d,L(texture2D(tD,p/11.7).rgb),.3);',
      'vec3 an=abs(normalize(vNn));r=L(texture2D(tR,(an.x>an.z?vW.zy:vW.xy)/9.).rgb);r=mix(r,L(texture2D(tR,p/14.).rgb),an.y*an.y);r=mix(vec3(dot(r,vec3(.33))),r,.4)*vec3(.60,.62,.54);',
      (far?'r=vec3(.12,.125,.11)*(.7+.6*n1);':'')+'vec3 c=mix(g,f,smoothstep(.25,.75,S.r+(n3-.5)*.4));c=mix(c,r,smoothstep(.3,.7,S.b));c=mix(c,d,smoothstep(.32,.68,S.g+(n3-.5)*.25));',
      'c=mix(c,c*vec3(.42,.46,.42),smoothstep('+(WATER+.35).toFixed(2)+','+(WATER-.1).toFixed(2)+',vW.y));',
      'vec3 lm=L(texture2D(tL,vec2(p.x+'+(far?'1536.':'256.')+','+(far?'1536.':'256.')+'-p.y)/'+(far?'3072.':'512.')+').rgb)*2.15;',
      'diffuseColor.rgb=c;'].join('\n'))
    .replace('vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.emissive;','float sm=getShadowMask();vec3 outgoingLight=diffuseColor.rgb*lm*mix(vec3(.40,.47,.60),vec3(1.),sm);');
  };
  m.customProgramCacheKey=function(){return 'terr'+(far?1:0);};m.extensions={derivatives:true};return m;
}
function makeTerrain(){
  var n=new T.Mesh(gridGeo(NH,129,256),terrainMat(false));n.receiveShadow=true;field.add(n);
  var f=new T.Mesh(gridGeo(FH,97,1536,function(x,z,s){return x>=-256&&z>=-256&&x+s<=256&&z+s<=256;}),terrainMat(true));field.add(f);
}
/* ---------- 하늘 ---------- */
function makeSky(){
  tex.sky.wrapS=T.RepeatWrapping;tex.sky.generateMipmaps=false;tex.sky.minFilter=T.LinearFilter;
  var vs='varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}',
   body='vec3 v=normalize(d);v.z+=step(abs(v.x)+abs(v.z),1e-4)*1e-3;float u=.5+atan(v.x,-v.z)/6.2831853,e=asin(clamp(v.y,-1.,1.))/1.5707963;vec3 c=texture2D(t,vec2(u,clamp((e+.04)/1.04,.002,.998))).rgb;c=mix(c,fogC,1.-smoothstep(-.005,.085,v.y));';
  var m=new T.ShaderMaterial({uniforms:{t:{value:tex.sky},fogC:U.fogC},vertexShader:vs,fragmentShader:'varying vec3 d;uniform sampler2D t;uniform vec3 fogC;void main(){'+body+'gl_FragColor=vec4(c,1.);}',side:T.BackSide,depthWrite:false,toneMapped:false});
  var s=new T.Mesh(new T.SphereGeometry(10,48,24),m);s.frustumCulled=false;s.renderOrder=-10;field.add(s);
  // 금속·플라스틱에 비칠 주변 풍경
  var pm=new T.PMREMGenerator(renderer),es=new T.Scene(),em=new T.ShaderMaterial({uniforms:m.uniforms,side:T.BackSide,vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec3 d;uniform sampler2D t;uniform vec3 fogC;void main(){'+body+'c*=c;if(v.y<0.)c=vec3(.13,.17,.07);gl_FragColor=vec4(c,1.);\n#include <encodings_fragment>\n}'});
  es.add(new T.Mesh(new T.SphereGeometry(10,32,16),em));var oe=renderer.outputEncoding,ot=renderer.toneMapping;renderer.outputEncoding=T.LinearEncoding;renderer.toneMapping=T.NoToneMapping;
  env=pm.fromScene(es,0,.1,100).texture;
  var et=new T.Scene();et.background=new T.Color(0x05080b);[[0,9,0,14,1,.3,0xfff0d8,1.6],[-9,0,0,.3,.5,14,0x7fd8ff,1.2],[9,0,0,.3,.5,14,0x7fd8ff,1.2]].forEach(function(a){var q=new T.Mesh(new T.BoxGeometry(a[3],a[4],a[5]),new T.MeshBasicMaterial({color:new T.Color(a[6]).multiplyScalar(a[7])}));q.position.set(a[0],a[1],a[2]);et.add(q);});
  envT=pm.fromScene(et,.03,.1,100).texture;renderer.outputEncoding=oe;renderer.toneMapping=ot;scene.environment=env;
}
/* ---------- 개울 ---------- */
function riverx(z){return -66+9*Math.sin(z/47)+5*Math.sin(z/21+1);}G.riverx=riverx;
function makeWater(){
  var p=[],ix=[],k=0;for(var z=-300;z<=300;z+=6,k++){var x=riverx(z);p.push(x-9.5,WATER,z,x+9.5,WATER,z);if(k)ix.push(2*k-2,2*k,2*k-1,2*k-1,2*k,2*k+1);}
  var g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);
  var m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{t:{value:tex.sky},time:U.time,fogC:U.fogC,fogD:U.fogD,sd:{value:SUN}},
    vertexShader:'varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec3 w;uniform sampler2D t;uniform float time,fogD;uniform vec3 fogC,sd;\n'+NOISE+
    'float hh(vec2 p){return vn(p*vec2(1.6,.8)+vec2(0.,-time*1.5))*.6+vn(p*vec2(3.7,2.1)+vec2(time*.4,-time*2.4))*.3+vn(p*vec2(9.,6.)+vec2(0.,-time*4.))*.12;}'+
    'void main(){vec2 p=w.xz;float ds=length(cameraPosition-w),e=.06;float a=hh(p),nf=1./(1.+ds*.11);vec2 dv=vec2(hh(p+vec2(e,0.))-a,hh(p+vec2(0.,e))-a)/e;vec3 n=normalize(vec3(-dv.x*.14*nf,1.,-dv.y*.14*nf));'+
    'vec3 v=normalize(cameraPosition-w),r=reflect(-v,n);r.y=abs(r.y);float u=.5+atan(r.x,-r.z)/6.2831853,el=asin(clamp(r.y,0.,1.))/1.5707963;vec3 c=texture2D(t,vec2(u,clamp((el+.04)/1.04,.01,.99))).rgb;'+
    'float f=.04+.96*pow(1.-max(dot(n,v),0.),5.);c=mix(vec3(.13,.24,.21),c,clamp(f*1.3+.12,0.,.74));c+=pow(max(dot(r,sd),0.),260.)*vec3(1.,.95,.8)*1.4*nf;'+
    'c+=smoothstep(.62,.8,a)*.10*nf;float fg=1.-exp(-fogD*fogD*ds*ds);gl_FragColor=vec4(mix(c,fogC,fg),clamp(.62+f,0.,.97));}'});
  var w=new T.Mesh(g,m);w.frustumCulled=false;field.add(w);
}
/* ---------- 나무(블렌더에서 16방향으로 구운 그림) ---------- */
var KIND=[{h:20,w:9,cr:1.7,c0:6.5,c1:18},{h:18,w:9.4,cr:2,c0:5.5,c1:16.5},{h:12.2,w:9.4,cr:3,c0:5,c1:11.5}],hash={};
function makeTrees(){
  var all=[[],[],[]];
  TR.near.forEach(function(t){var y=G.ground(t[0],t[1]);all[t[3]].push([t[0],y-.15,t[1],t[2]]);var k=Math.floor(t[0]/8)+','+Math.floor(t[1]/8);(hash[k]=hash[k]||[]).push([t[0],y,t[1],t[2],t[3]]);});
  TR.far.forEach(function(t){all[t[3]].push([t[0],G.ground(t[0],t[1])-.6,t[1],t[2]]);});
  all.forEach(function(L,k){
    var K=KIND[k],size=Math.max(K.h,K.w),g=new T.InstancedBufferGeometry(),q=new Float32Array(L.length*4);L.forEach(function(a,i){q.set(a,i*4);});
    g.setAttribute('position',new T.Float32BufferAttribute([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0],3));g.setIndex([0,1,2,0,2,3]);g.setAttribute('inst',new T.InstancedBufferAttribute(q,4));g.instanceCount=L.length;
    var t=tex['tree'+k];t.anisotropy=4;
    var m=new T.ShaderMaterial({uniforms:{t:{value:t},time:U.time,wind:U.wind,fogC:U.fogC,fogD:U.fogD,sz:{value:new T.Vector2(K.w,K.h)}},side:T.DoubleSide,alphaToCoverage:true,
      vertexShader:'attribute vec4 inst;uniform vec2 sz,wind;uniform float time;varying vec2 a,b;varying float f,br,ds;'+
      'vec2 cell(float i,vec2 q){i=mod(i,16.);return (vec2(mod(i,4.),3.-floor(i/4.))+q)/4.;}'+
      'void main(){vec3 o=inst.xyz,c=cameraPosition-o;float an=atan(c.x,c.z)/6.2831853*16.;float i0=floor(an);f=an-i0;vec2 q=vec2(position.x+.5,position.y);vec2 q2=mix(vec2(.004),vec2(.996),q);a=cell(i0+16.,q2);b=cell(i0+17.,q2);'+
      'vec3 r=normalize(vec3(c.z,0.,-c.x)),dr=normalize(c-vec3(0.,sz.y*.5*inst.w,0.)),up=normalize(mix(vec3(0.,1.,0.),cross(dr,r),clamp(dr.y,0.,.75)));'+
      'vec3 p=o+r*position.x*sz.x*inst.w+up*position.y*sz.y*inst.w;float sw=position.y*position.y*(.10+.05*length(wind));p.xz+=sw*vec2(sin(time*1.3+o.x*.3),sin(time*1.1+o.z*.37))*.8+wind*sw*.5;'+
      'br=.80+.42*fract(sin(dot(o.xz,vec2(12.98,78.23)))*43758.5);ds=length(cameraPosition-p);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
      fragmentShader:'uniform sampler2D t;uniform vec3 fogC;uniform float fogD;varying vec2 a,b;varying float f,br,ds;vec3 L(vec3 c){return c*c*(c*.3+.7);}'+
      'void main(){float k=smoothstep(.25,.75,f);vec4 c=mix(texture2D(t,a),texture2D(t,b),k);float al=clamp((c.a-.38)/max(fwidth(c.a),.05)+.5,0.,1.);if(al<.02)discard;gl_FragColor=vec4(L(c.rgb)*br*1.45,al);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\ngl_FragColor.rgb=mix(gl_FragColor.rgb,fogC,1.-exp(-fogD*fogD*ds*ds));}',extensions:{derivatives:true}});
    var me=new T.Mesh(g,m);me.frustumCulled=false;field.add(me);trees.push(me);
  });
}
G.treeHit=function(p,r){
  var i=Math.floor(p.x/8),j=Math.floor(p.z/8);
  for(var a=-1;a<2;a++)for(var b=-1;b<2;b++){var L=hash[(i+a)+','+(j+b)];if(L)for(var n=0;n<L.length;n++){var t=L[n],K=KIND[t[4]],h=(p.y-t[1])/t[3];if(h<0||h>K.c1)continue;
    var d=Math.hypot(p.x-t[0],p.z-t[2]);if(d<.28*t[3]+r)return true;
    if(h>K.c0){var q=t[4]===2?Math.sin(Math.PI*clamp((h-K.c0)/(K.c1-K.c0),0,1)):1-.8*(h-K.c0)/(K.c1-K.c0);if(d<K.cr*q*t[3]+r*.5)return true;}}}
  return false;};
var CV={k:'',v:0};G.canopy=function(p){var i=Math.floor(p.x/8),j=Math.floor(p.z/8),k=i+','+j;if(CV.k!==k){CV.k=k;var n=0;for(var a=-4;a<5;a++)for(var b=-4;b<5;b++){var L=hash[(i+a)+','+(j+b)];if(L)n+=L.length;}CV.v=Math.min(1,n/26);}return CV.v*clamp(1.4-p.y/50,.15,1);};   // 둘레 숲의 빽빽함(0~1)
var BOX=[[-34.6,0,15.6,-25.2,4.1,22.6],[-19.2,1.9,20.2,-15.8,3.1,23.8]];   // 쉼터 · 천막
G.boxHit=function(p,r){for(var i=0;i<BOX.length;i++){var b=BOX[i];if(p.x>b[0]-r&&p.x<b[3]+r&&p.y>b[1]-r&&p.y<b[4]+r&&p.z>b[2]-r&&p.z<b[5]+r)return true;}return false;};
/* ---------- 풀 ---------- */
function makeGrass(n){
  if(grass){field.remove(grass);grass.geometry.dispose();grass.material.dispose();grass=null;}
  if(!n||!renderer.capabilities.isWebGL2)return;
  if(!tex.h){tex.h=new T.DataTexture(NH,129,129,T.RedFormat,T.FloatType);tex.h.internalFormat='R32F';tex.h.minFilter=tex.h.magFilter=T.NearestFilter;tex.h.needsUpdate=true;}
  var g=new T.InstancedBufferGeometry(),P=[],UV=[],I=[];[0,Math.PI/2].forEach(function(a,k){var c=Math.cos(a)*.5,s=Math.sin(a)*.5;P.push(-c,0,-s,c,0,s,c,1,s,-c,1,-s);UV.push(0,0,1,0,1,1,0,1);I.push(k*4,k*4+1,k*4+2,k*4,k*4+2,k*4+3);});
  g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('uv',new T.Float32BufferAttribute(UV,2));g.setIndex(I);
  var A=new Float32Array(n*4);for(var i=0;i<n*4;i++)A[i]=Math.random();g.setAttribute('inst',new T.InstancedBufferAttribute(A,4));g.instanceCount=n;
  var R=n>5000?34:26;
  var m=new T.ShaderMaterial({side:T.DoubleSide,alphaToCoverage:true,extensions:{derivatives:true},uniforms:{t:{value:tex.tuft},tS:{value:tex.splat},tL:{value:tex.light},tH:{value:tex.h},time:U.time,wind:U.wind,fogC:U.fogC,R:{value:R},ct:{value:new T.Vector2()}},
    vertexShader:'attribute vec4 inst;uniform sampler2D tS,tL,tH;uniform vec2 wind,ct;uniform float time,R;varying vec2 vu;varying vec3 lm;varying float dry;\n'+NOISE+
    'float H(vec2 p){vec2 u=clamp((p+256.)/4.,0.,127.999),i=floor(u),f=u-i;ivec2 k=ivec2(i);float a=texelFetch(tH,k,0).r,b=texelFetch(tH,k+ivec2(1,0),0).r,c=texelFetch(tH,k+ivec2(0,1),0).r,d=texelFetch(tH,k+ivec2(1,1),0).r;return f.x+f.y<1.?a+(b-a)*f.x+(c-a)*f.y:d+(c-d)*(1.-f.x)+(b-d)*(1.-f.y);}'+
    'void main(){vec2 w=ct+mod(inst.xy*2.*R-ct+R,2.*R)-R;vec3 S=textureLod(tS,vec2(w.x+256.,256.-w.y)/512.,0.).rgb;float ds=length(w-ct)/R;'+
    'vec2 zd=max(abs(w-vec2(24.,-28.))-vec2(56.,68.),0.);float zn=1.-smoothstep(0.,9.,length(zd));'+
    'float s=(.45+.65*inst.z)*(1.-smoothstep(.72,1.,ds))*(1.-smoothstep(.2,.5,max(S.g,max(S.r*.75,S.b))))*mix(1.5,0.,zn)*smoothstep(.1,.4,vn(w*.22)+.2);if(abs(w.x)>250.||abs(w.y)>250.)s=0.;'+
    'float y=H(w);if(y<'+(WATER+.2).toFixed(2)+')s=0.;float an=inst.w*6.283;vec2 q=mat2(cos(an),sin(an),-sin(an),cos(an))*position.xz*(1.+.5*zn);'+
    'float gu=sin(time*2.1+w.x*.35+w.y*.21)*.5+.5;vec2 bend=(wind*.055*(.4+gu)+vec2(sin(time*3.+inst.w*40.),cos(time*2.6+inst.z*30.))*.018)*position.y*position.y;'+
    'vec3 p=vec3(w.x,y-.05,w.y)+vec3(q.x*.9+bend.x,position.y*1.7,q.y*.9+bend.y)*s;vu=vec2((uv.x+floor(inst.w*3.999))/4.,uv.y);lm=textureLod(tL,vec2(w.x+256.,256.-w.y)/512.,0.).rgb;lm=lm*lm*2.15;dry=vn(w*.045);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
    fragmentShader:'uniform sampler2D t;varying vec2 vu;varying vec3 lm;varying float dry;vec3 L(vec3 c){return c*c*(c*.3+.7);}void main(){vec4 c=texture2D(t,vu);float al=clamp((c.a-.35)/max(fwidth(c.a),.05)+.5,0.,1.);if(al<.02)discard;'+
    'vec3 tc=L(c.rgb)*mix(vec3(1.7,2.1,1.15),vec3(2.2,2.2,1.4),dry);tc=mix(vec3(.105,.155,.035),tc,smoothstep(.0,.3,vu.y)*.8);gl_FragColor=vec4(tc*lm,al);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}'});
  grass=new T.Mesh(g,m);grass.frustumCulled=false;field.add(grass);
}
/* ---------- 시설물 ---------- */
function shade(o,c,r){o.traverse(function(m){if(m.isMesh){m.castShadow=c!==false;m.receiveShadow=r!==false;}});return o;}
function put(n,x,z,ry,s){var o=shade(models[n].clone());o.position.set(x,G.ground(x,z),z);o.rotation.y=ry||0;if(s)o.scale.setScalar(s);field.add(o);return o;}
function inst(n,L){models[n].traverse(function(m){if(!m.isMesh)return;var im=new T.InstancedMesh(m.geometry,m.material,L.length),M=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler();
  L.forEach(function(a,i){e.set(0,a[2]||0,0);q.setFromEuler(e);M.compose(new T.Vector3(a[0],G.ground(a[0],a[1])+(a[4]||0),a[1]),q,new T.Vector3(1,1,1).multiplyScalar(a[3]||1));im.setMatrixAt(i,M);});im.castShadow=true;im.receiveShadow=true;im.frustumCulled=false;field.add(im);});}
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
/* ---------- 화면 설정 ---------- */
var q='high',scaleK=1,isTun=false;
G.setTunnel=function(on){isTun=on;field.visible=!on;tunnel.visible=on;scene.background=on?new T.Color(0x0b1116):null;scene.fog.color.setHex(on?0x0b1116:FOG);scene.fog.density=on?.0105:U.fogD.value;
  sun.visible=!on;scene.environment=on?envT:env;hemi.intensity=on?.30:.35;hemi.color.setHex(on?0xbfe2ff:0xcfe2f5);hemi.groundColor.setHex(on?0x3a4650:0x6f7a4c);lamp.intensity=on?1.7:0;};
G.quality=function(n){q=n;var Q=QS[n];renderer.shadowMap.enabled=Q.shadow>0;sun.castShadow=Q.shadow>0;if(Q.shadow&&sun.shadow.mapSize.x!==Q.shadow){sun.shadow.mapSize.set(Q.shadow,Q.shadow);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}}
  scene.traverse(function(o){if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(function(m){m.needsUpdate=true;});});if(ready)makeGrass(Q.grass);G.resize();};
G.scale=function(k){if(k!==undefined){scaleK=k;G.resize();}return scaleK;};
G.resize=function(){var w=innerWidth,h=innerHeight;renderer.setPixelRatio(Math.max(.6,Math.min(devicePixelRatio||1,QS[q].dpr)*scaleK));renderer.setSize(w,h,false);cam.aspect=w/h;cam.fov=w>h?75:95;cam.updateProjectionMatrix();};
var fc=new T.Vector3(),sq=new T.Vector3();
G.render=function(dt,focus,wind){
  U.time.value+=dt;U.wind.value.x+=(wind.x-U.wind.value.x)*Math.min(1,dt*2);U.wind.value.y+=(wind.z-U.wind.value.y)*Math.min(1,dt*2);
  if(isTun)lamp.position.set(focus.x*.6,focus.y*.6+2,focus.z-2);
  else{ // 그림자 칸을 한 점씩 맞춰 떨림을 줄인다
    var st=84/Math.max(sun.shadow.mapSize.x,1)*4;fc.set(Math.round(focus.x/st)*st,0,Math.round(focus.z/st)*st);sun.target.position.copy(fc);sun.position.copy(fc).addScaledVector(SUN,130);sun.target.updateMatrixWorld();
    if(sock){var W=U.wind.value,sp=W.length(),t=U.time.value;sock.rotation.set(0,Math.atan2(-W.x,-W.y)+Math.sin(t*1.7)*.06,0,'YXZ');sock.rotation.x=-(1.15*Math.exp(-sp*.55))+Math.sin(t*4.3)*.04*sp;}
    if(grass)grass.material.uniforms.ct.value.set(cam.position.x-Math.sin(0),cam.position.z);
  }
  renderer.render(scene,cam);};
G.info=function(){return renderer.info.render;};
})();
