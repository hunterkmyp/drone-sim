/* 산짐승과 새(wild). 모형은 tools/wild.py 가 만든 assets/wild.bin, 걸음·날갯짓은 셰이더, 행동은 여기서 정한다.
   넓은 산에서 자주 만나도록, 멀어진 무리는 드론 둘레의 알맞은 곳(물가·숲·바위·풀밭)으로 옮긴다. */
(function(){
'use strict';
var T=THREE,W={},G=null,SPC={},GR=[],on=false,season='summer',weather='clear',LIT=null;window.WILD=W;
var P2=Math.PI*2,rnd=Math.random;
function cl(v,a,b){return v<a?a:v>b?b:v;}
function wrap(a){while(a>Math.PI)a-=P2;while(a<-Math.PI)a+=P2;return a;}
function rr(a,b){return a+(b-a)*rnd();}
var CAP={gorani:5,sika:2,sikaf:7,boar:6,hare:6,fox:2,bear:2,goral:5,raccoon:3,magpie:6,crow:7,kestrel:2,vulture:4,egret:6,crane:7,goose:15,duck:14,swallow:9,tit:18};
/* 다리 부위: 1·2 앞, 3·4 뒤 · 5 목 · 6 꼬리 · 7·8 날개 · 9 새 다리.  aA = (걸음 위상, 걸음 세기 0~2, 고개 숙임, 날개 접음)  */
var MOVE='attribute vec2 aP;attribute vec4 aA;uniform vec2 pHF,pKF,pHB,pKB,pNK,pTL;uniform vec4 pW;uniform float bird,amp;\n'+
'vec2 rx(vec2 p,vec2 c,float a){p-=c;float s=sin(a),k=cos(a);return c+vec2(p.x*k+p.y*s,p.y*k-p.x*s);}\n'+
'vec3 wild(vec3 p){float q=floor(aP.x+.5),w=aP.y/255.,ph=aA.x,g=aA.y;'+
'if(bird<.5){if(q>.5&&q<4.5){float back=step(2.5,q),side=mod(q,2.),run=clamp(g-1.,0.,1.);float of=mix(side*3.1416+back*1.6,side*.7+back*2.7,run);vec2 h=mix(pHF,pHB,back),k=mix(pKF,pKB,back);float A=min(g,1.)*mix(.38,.80,run),t=ph+of;'+
'float kn=smoothstep(k.x+.12*h.x,k.x-.08*h.x,p.y);float b=max(0.,cos(t))*min(g,1.)*mix(.65,1.35,run);p.yz=rx(p.yz,k,b*kn);p.yz=rx(p.yz,h,-sin(t)*A*w);}'+
'else if(q>4.5&&q<5.5)p.yz=rx(p.yz,pNK,(aA.z*amp+sin(ph)*.06*min(g,1.))*w);else if(q>5.5)p.yz=rx(p.yz,pTL,sin(ph*.5)*.12*w-clamp(g-1.,0.,1.)*.7*w);}'+
'else{float f=aA.w;if(q>6.5&&q<8.5){float s=q<7.5?-1.:1.,d=max(abs(p.x)-pW.x,0.),c=p.z-pW.z;float a=sin(ph)*g*.62+.10,o=sin(ph-1.1)*g*.55;vec3 fl=vec3(s*(pW.x+d*cos(a)*(1.-.10*abs(o))),p.y+sin(a)*d+o*w*w*d*.55,p.z+max(-cos(ph),0.)*g*.10*d);'+
'vec3 fo=vec3(s*(pW.x*1.55+.03*d),pW.y-max(c,0.)*.42+d*.03,pW.z+c*.40+d*.60);p=mix(fl,fo,f);}'+
'else if(q>4.5&&q<5.5)p.yz=rx(p.yz,pNK,(mix(amp,aA.z*1.9,f))*w);else if(q>8.5)p.yz=rx(p.yz,pTL,1.5*step(.01,w)*(1.-f));}return p;}\n';
function patch(m,I){m.onBeforeCompile=function(s){var v=function(a,b){return {value:new T.Vector2(a||0,b||0)};};
  s.uniforms.pHF=I.bird?v():v(I.hf[0],I.hf[1]);s.uniforms.pKF=I.bird?v():v(I.kf[0],I.kf[1]);s.uniforms.pHB=I.bird?v():v(I.hb[0],I.hb[1]);s.uniforms.pKB=I.bird?v():v(I.kb[0],I.kb[1]);
  s.uniforms.pNK=v(I.nk[0],I.nk[1]);s.uniforms.pTL=I.bird?v(I.leg[0],I.leg[1]):v(I.tl[0],I.tl[1]);s.uniforms.pW={value:I.bird?new T.Vector4(I.rt,I.sh[0],I.sh[1],0):new T.Vector4()};s.uniforms.bird={value:I.bird?1:0};s.uniforms.amp={value:I.amp};
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec4 vO;\n'+MOVE).replace('#include <begin_vertex>','vO=vec4(position,aP.x);vec3 transformed=wild(position);');
  if(I.ko==='꽃사슴'){s.uniforms.yF={value:I.yf};s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 vO;uniform float yF;').replace('#include <color_fragment>','#include <color_fragment>\nvec2 u=vec2(vO.z*13.,atan(vO.x,vO.y-yF)*4.6);u.y+=mod(floor(u.x),2.)*.5;vec2 c=fract(u)-.5+.22*sin(floor(u)*vec2(7.1,3.3));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.70,.52),(1.-smoothstep(.15,.24,length(c)))*step(vO.w,4.5)*smoothstep(yF-.10,yF-.04,vO.y));');}};
  m.customProgramCacheKey=function(){return 'wild'+(I.ko==='꽃사슴');};return m;}
var AMP={gorani:1.75,sika:1.85,sikaf:1.85,boar:.42,hare:.75,fox:1.0,bear:.38,goral:1.8,raccoon:.7,egret:.95,crane:.95,goose:.55,duck:.6};
W.init=function(gfx,buf){
  G=gfx;var n=new DataView(buf).getUint32(0,true),H=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n))),b0=4+n;
  H.forEach(function(I){
    var o=b0+I.o,p4=function(x){return (x+3)&~3;},N=I.n,pi=new Int16Array(buf,o,N*3);o+=p4(N*6);var ni=new Int8Array(buf,o,N*3);o+=p4(N*3);var ci=new Uint8Array(buf,o,N*3);o+=p4(N*3);var ai=new Uint8Array(buf,o,N*2);o+=p4(N*2);var ix=new Uint16Array(buf,o,I.t*3);
    var P=new Float32Array(N*3),C=new Float32Array(N*3);for(var i=0;i<N*3;i++){P[i]=pi[i]/32767*I.s;C[i]=Math.pow(ci[i]/255,2.2);}
    var g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('normal',new T.BufferAttribute(ni,3,true));g.setAttribute('color',new T.BufferAttribute(C,3));g.setAttribute('aP',new T.BufferAttribute(ai,2));g.setIndex(new T.BufferAttribute(ix,1));
    var cap=CAP[I.id]||4,A=new T.InstancedBufferAttribute(new Float32Array(cap*4),4);A.setUsage(T.DynamicDrawUsage);g.setAttribute('aA',A);I.amp=AMP[I.id]||0;
    var m=new T.InstancedMesh(g,patch(new T.MeshLambertMaterial({vertexColors:true}),I),cap);m.customDepthMaterial=patch(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}),I);
    m.castShadow=true;m.receiveShadow=!I.bird;m.frustumCulled=false;m.count=0;m.instanceMatrix.setUsage(T.DynamicDrawUsage);G.field.add(m);I.mesh=m;I.A=A;I.cap=cap;SPC[I.id]=I;});
};
/* ---------- 사는 곳 ---------- */
var q=new T.Vector3();
function slope(x,z){var e=2.5;return Math.hypot(G.ground(x+e,z)-G.ground(x-e,z),G.ground(x,z+e)-G.ground(x,z-e))/(2*e);}
function field0(x,z){return Math.hypot(Math.max(Math.abs(x-24)-62,0),Math.max(Math.abs(z+28)-74,0));}
function free(x,z,r){var y=G.ground(x,z);if(y<G.WATER+.35||Math.abs(x)>1200||Math.abs(z)>1200)return false;q.set(x,y+.5,z);return !G.treeHit(q,r||.4)&&!G.boxHit(q,r||.4);}
var HAB={
  edge:function(x,z){return field0(x,z)>8&&slope(x,z)<.55&&G.canopy(q.set(x,0,z))>.10;},
  wood:function(x,z){return field0(x,z)>14&&slope(x,z)<.62&&G.canopy(q.set(x,0,z))>.35;},
  open:function(x,z){return field0(x,z)>4&&slope(x,z)<.40&&G.canopy(q.set(x,0,z))<.45;},
  cliff:function(x,z){var s=slope(x,z);return s>.45&&s<1.25&&G.ground(x,z)>35;},
  bank:function(x,z){var d=G.waterDist(x,z);return d>1.5&&d<30&&slope(x,z)<.5;},
  shore:function(x,z){var y=G.ground(x,z);return y>G.WATER-.28&&y<G.WATER+.35;},
  water:function(x,z){return G.ground(x,z)<G.WATER-.7;},
  yard:function(x,z){return field0(x,z)<20&&slope(x,z)<.4||G.nearPlace(x,z,45);}
};
var GDEF=[ // [종, 사는 곳, 무리 수, 퍼짐, 계절(없으면 늘)]
  [['gorani'],'edge',2,14],[['gorani'],'bank',2,14],[['gorani'],'edge',1,6],[['sika','sikaf','sikaf','sikaf','sikaf','sikaf'],'edge',6,16],[['sika','sikaf','sikaf'],'wood',3,12],
  [['boar'],'wood',4,8],[['boar'],'wood',2,6],[['hare'],'open',2,10],[['hare'],'open',2,9],[['hare'],'edge',2,8],[['fox'],'edge',1,5],[['fox'],'open',1,5],[['bear'],'wood',1,5,'spring summer autumn'],[['bear'],'cliff',1,5,'spring summer autumn'],
  [['goral'],'cliff',3,12],[['goral'],'cliff',2,9],[['raccoon'],'bank',2,6],[['raccoon'],'wood',1,4]];
var BDEF=[ // [종, 방식, 수, 앉는 곳, 높이, 계절]
  ['magpie','sit',3,'yard',14],['magpie','sit',2,'open',14],['crow','wander',5,'open',34],['kestrel','soar',1,0,30],['kestrel','soar',1,0,48],['vulture','soar',3,0,85,'autumn winter'],
  ['egret','sit',3,'shore',22,'spring summer autumn'],['egret','sit',2,'shore',22,'spring summer'],['crane','sit',4,'shore',36,'winter'],['crane','vee',3,0,75,'autumn winter'],['goose','vee',13,0,95,'autumn winter'],
  ['duck','sit',7,'water',26],['duck','sit',5,'water',26],['swallow','dart',7,0,7,'spring summer'],['tit','flit',9,'edge',12],['tit','flit',7,'wood',12]];
function alive(s){return !s||s.indexOf(season)>=0;}
W.env=function(s,w){var ch=s!==season;season=s;weather=w;if(ch)GR=[];};
/* ---------- 무리 만들기와 옮기기 ---------- */
function find(hab,px,pz,r0,r1,view){var t,a,r,x,z,f=HAB[hab]||function(){return true;};
  for(t=0;t<70;t++){a=rnd()*P2;r=rr(r0,r1);x=px+Math.sin(a)*r;z=pz+Math.cos(a)*r;if(Math.abs(x)>1190||Math.abs(z)>1190)continue;
    if(view&&r<260&&(x-px)*view.x+(z-pz)*view.z>r*.35)continue;
    if(hab==='water'||hab==='shore'){if(t>4){var zz=cl(pz+rr(-r1,r1),-1190,1190),e=G.riverW(zz);z=zz;x=G.riverx(zz)+(hab==='water'?rr(-.7,.7)*e:(rnd()<.5?-1:1)*rr(e*.72,e*1.02));}if(!f(x,z))continue;return [x,z];}
    if(free(x,z,.5)&&f(x,z))return [x,z];}
  return null;}
function make(){GR=[];GDEF.forEach(function(d){if(alive(d[4]))GR.push({k:0,d:d,m:[],c:null,wait:0});});BDEF.forEach(function(d){if(alive(d[5]))GR.push({k:1,d:d,m:[],c:null,wait:0});});}
function placeB(g,px,pz,first,view){var d=g.d,c=find(d[1],px,pz,first?55:150,first?300:380,view);if(!c)return false;g.c=c;g.m=[];
  for(var i=0;i<d[2];i++){var x,z,t=0;do{x=c[0]+rr(-1,1)*d[3];z=c[1]+rr(-1,1)*d[3];}while(!free(x,z,.5)&&++t<12);if(t>=12)continue;
    var I=SPC[d[0][i%d[0].length]];g.m.push({I:I,x:x,z:z,yaw:rnd()*P2,ph:rnd()*P2,g:0,hd:rnd()<.6?1:0,st:'graze',t:rr(1,9),v:0,tx:x,tz:z,s:rr(.88,1.08)*(I.id==='boar'&&i>1?.55:1),y:G.ground(x,z),p:0,r:0,al:rr(.8,1.2)});}
  return g.m.length>0;}
function placeA(g,px,pz,first,view){var d=g.d,md=d[1],I=SPC[d[0]],i;g.m=[];g.mode=md;g.vx=0;g.vz=0;g.turn=0;g.air=md!=='sit';g.flyT=0;
  if(md==='sit'){var c=find(d[3],px,pz,first?40:130,first?420:480,view);if(!c)return false;g.c=c;g.L={x:c[0],y:G.ground(c[0],c[1]),z:c[1],yaw:rnd()*P2};}
  else{var a=rnd()*P2,r=md==='vee'?rr(330,480):rr(first?30:120,first?160:230),x=cl(px+Math.sin(a)*r,-1200,1200),z=cl(pz+Math.cos(a)*r,-1200,1200);g.c=[x,z];g.L={x:x,z:z,y:G.ground(x,z)+d[4]*rr(.9,1.2),yaw:md==='vee'?a+rr(-.5,.5):rnd()*P2};g.R=rr(26,55);g.w=rnd()<.5?1:-1;}
  for(i=0;i<d[2];i++){var o=[rr(-1,1),rr(-.5,.5),rr(-1,1)],k;if(md==='vee'){k=(i+1)>>1;o=[(i%2?1:-1)*k*I.span*1.15,-k*.12,k*I.span*1.05];}else{k=I.span*(md==='flit'?5:md==='dart'?22:md==='soar'?14:5)+.6;o=[o[0]*k,o[1]*k*.7,o[2]*k];}
    var b={I:I,o:o,x:g.L.x,y:g.L.y,z:g.L.z,yaw:g.L.yaw,ph:rnd()*P2,fold:md==='sit'?1:0,hd:0,g:0,ro:0,pi:0,t:rr(0,5),s:rr(.94,1.06),al:rr(.8,1.25),sx:0,sz:0,sit:md==='sit',gl:0};
    if(md==='sit'){seat(g,b);b.x=b.sx;b.z=b.sz;b.y=b.sy;b.yaw=rnd()*P2;}else{b.x+=o[0];b.y+=o[1];b.z+=o[2];}g.m.push(b);}
  return true;}
function seat(g,b){var h=g.d[3],f=HAB[h],t,x,z,s=h==='water'?14:h==='shore'?12:9;for(t=0;t<30;t++){x=g.c[0]+rr(-1,1)*s;z=g.c[1]+rr(-1,1)*s;if((h==='water'||h==='shore'?f(x,z):free(x,z,.2))&&g.m.every(function(o){return o===b||Math.hypot(o.sx-x,o.sz-z)>b.I.span*.9;}))break;}if(t>=30){x=g.c[0]+rr(-1,1);z=g.c[1]+rr(-1,1);}
  b.sx=x;b.sz=z;b.sy=h==='water'?G.WATER-b.I.stand+.075:Math.max(G.ground(x,z),h==='shore'?-9:G.WATER);}
/* ---------- 네발짐승 ---------- */
function beast(a,g,dt,p){
  var I=a.I,dx=a.x-p.x,dz=a.z-p.z,dy=a.y-p.y,d=Math.sqrt(dx*dx+dy*dy+dz*dz),shy=I.shy*a.al,sp,go;
  a.t-=dt;
  if(d<shy&&a.st!=='flee'){for(var i=0;i<g.m.length;i++){var o=g.m[i];if(o.st!=='flee'){o.st=o===a?'flee':'alert';o.t=o===a?rr(3,6):rr(.1,.8);}}a.yw=Math.atan2(-dx,-dz)+rr(-.5,.5);}
  if(a.st==='alert'){a.hd+=(0-a.hd)*Math.min(1,dt*6);if(a.t<=0){a.st='flee';a.t=rr(3,6);a.yw=Math.atan2(-dx,-dz)+rr(-.6,.6);}}
  else if(a.st==='flee'){if(a.t<=0){if(d>shy*1.8){a.st='look';a.t=rr(2,5);g.c=[a.x,a.z];}else{a.t=1.5;a.yw=Math.atan2(-dx,-dz)+rr(-.4,.4);}}}
  else if(a.t<=0){var u=rnd();if(u<.42){a.st='walk';a.t=rr(3,8);var s=g.d[3];a.tx=g.c[0]+rr(-1,1)*s;a.tz=g.c[1]+rr(-1,1)*s;}else if(u<.82){a.st='graze';a.t=rr(4,11);}else{a.st='look';a.t=rr(2,5);}}
  if(d<shy*1.7&&a.st==='graze'){a.st='look';a.t=2;}
  if(a.st==='walk'){a.yw=Math.atan2(-(a.tx-a.x),-(a.tz-a.z));if(Math.hypot(a.tx-a.x,a.tz-a.z)<1)a.st='graze';}
  sp=a.st==='flee'?I.run*.8:a.st==='walk'?I.walk:0;go=sp>0;
  if(go){ // 앞이 막혔으면 비켜 간다
    var L=a.st==='flee'?3.2:1.4,k,best=null,A=[0,.5,-.5,1,-1,1.6,-1.6,2.4,-2.4];for(k=0;k<9;k++){var w=a.yaw+wrap(a.yw-a.yaw)*.5+A[k],fx=a.x-Math.sin(w)*L,fz=a.z-Math.cos(w)*L;if(free(fx,fz,.3)&&Math.abs(G.ground(fx,fz)-a.y)<L*1.3){best=w;break;}}
    if(best===null){sp=0;if(a.st==='walk')a.st='look';else a.yw+=2;}else a.yaw+=cl(wrap((k?best:a.yw)-a.yaw),-1,1)*Math.min(1,dt*(a.st==='flee'?5:2.4));}
  a.v+=(sp-a.v)*Math.min(1,dt*(sp>a.v?3:4));if(a.v>.02){a.x-=Math.sin(a.yaw)*a.v*dt;a.z-=Math.cos(a.yaw)*a.v*dt;}
  var tg=a.v<.05?0:a.v<I.walk*1.6?Math.min(1,a.v/I.walk):2,hop=I.hop;a.g+=(tg-a.g)*Math.min(1,dt*7);
  a.ph+=dt*(a.v>I.walk*1.6?a.v/(I.h*(hop?4.2:2.1))*P2*.42:a.v/(I.h*1.15)*P2*.5);if(a.ph>1e3)a.ph-=P2*150;
  a.hd+=((a.st==='graze'?1:0)*(.92+.08*Math.sin(a.t*5))-a.hd)*Math.min(1,dt*2.2);
  var y=G.ground(a.x,a.z),e=I.len*.45,sn=Math.sin(a.yaw),cs=Math.cos(a.yaw),pt=Math.atan2(G.ground(a.x-sn*e,a.z-cs*e)-G.ground(a.x+sn*e,a.z+cs*e),2*e),run=cl(a.g-1,0,1);
  a.y+=(y-a.y)*Math.min(1,dt*14);a.p+=(pt-a.p)*Math.min(1,dt*6);
  a.dy=run*Math.max(0,Math.sin(a.ph+.6))*I.h*(hop?.95:.22)+(hop&&a.g<1.01?Math.max(0,Math.sin(a.ph))*a.g*.05:0);a.dp=run*Math.sin(a.ph-.4)*(hop?.30:.12);
}
/* ---------- 새 ---------- */
function flock(g,dt,p){
  var d=g.d,L=g.L,I=SPC[d[0]],md=g.mode,i,b,near=1e9,rain=weather==='rain'||weather==='storm'||weather==='blizzard';
  for(i=0;i<g.m.length;i++){b=g.m[i];var q2=Math.hypot(b.x-p.x,b.y-p.y,b.z-p.z);b.d=q2;if(q2<near)near=q2;}
  if(md==='sit'){
    if(!g.air&&near<(I.id==='magpie'?16:I.id==='duck'?20:30)){g.air=true;g.flyT=rr(11,20);L.x=g.c[0];L.z=g.c[1];L.y=g.m[0].y+2;L.yaw=Math.atan2(-(L.x-p.x),-(L.z-p.z))+rr(-.7,.7);g.land=false;W.flush=I.id;}
    if(g.air){g.flyT-=dt;if(g.flyT<0&&!g.land){var c=find(d[3],L.x,L.z,30,260);if(c&&Math.hypot(c[0]-p.x,c[1]-p.z)>60){g.c=c;g.land=true;g.m.forEach(function(b){seat(g,b);});}else g.flyT=3;}}
  }
  if(g.air&&!(md==='sit'&&g.land)){
    var sp=I.spd,ty=0,tr=0;
    if(md==='soar'){sp*=.75;tr=g.w*sp/g.R;var dx=p.x-L.x,dz=p.z-L.z;if(Math.hypot(dx,dz)>170){tr=cl(wrap(Math.atan2(-dx,-dz)-L.yaw),-.35,.35);}ty=G.ground(L.x,L.z)+d[4]+8*Math.sin(g.m[0].t*.13);}
    else if(md==='vee'){tr=.02*Math.sin(g.m[0].t*.2);ty=G.ground(L.x,L.z)+d[4];ty=Math.max(ty,L.y-6);}
    else{g.turn-=dt;if(g.turn<=0){g.turn=md==='dart'?rr(.5,1.6):md==='flit'?rr(2,5):rr(3,8);var hx=p.x-L.x,hz=p.z-L.z,D=Math.hypot(hx,hz);g.ty=D>(md==='dart'?110:170)?Math.atan2(-hx,-hz)+rr(-.5,.5):L.yaw+rr(-1.5,1.5);if(md!=='sit'&&D<14)g.ty=Math.atan2(hx,hz);}
      tr=cl(wrap((g.ty===undefined?L.yaw:g.ty)-L.yaw)*(md==='dart'?3:1.4),-(md==='dart'?2.6:1.1),md==='dart'?2.6:1.1);ty=Math.max(G.ground(L.x,L.z),G.WATER)+d[4]*(1+.35*Math.sin(g.m[0].t*.7));}
    L.yaw+=tr*dt;g.tr=tr;L.x-=Math.sin(L.yaw)*sp*dt;L.z-=Math.cos(L.yaw)*sp*dt;var up=Math.max(G.ground(L.x-Math.sin(L.yaw)*sp*2.5,L.z-Math.cos(L.yaw)*sp*2.5)+d[4]*.7,ty);L.y+=cl((up-L.y)*.8,-4,7)*dt;
  }
  var sn=Math.sin(L.yaw),cs=Math.cos(L.yaw);
  for(i=0;i<g.m.length;i++){b=g.m[i];b.t+=dt;var tx,ty2,tz,fly=g.air,sit=false;
    if(fly&&!g.land){var w=md==='vee'?.25:1,o=b.o;tx=o[0]+Math.sin(b.t*.9+i)*w*I.span*1.5;tz=o[2]+Math.cos(b.t*.7+i*2)*w*I.span*1.5;ty2=o[1]+Math.sin(b.t*1.1+i*3)*w*I.span*.8;var X=tx*cs+tz*sn,Z=-tx*sn+tz*cs;tx=L.x+X;tz=L.z+Z;ty2+=L.y;ty2=Math.max(ty2,Math.max(G.ground(tx,tz),G.WATER)+1.5);}
    else{tx=b.sx;ty2=b.sy+I.stand;tz=b.sz;sit=true;}
    var ex=tx-b.x,ey=ty2-b.y,ez=tz-b.z,D2=Math.hypot(ex,ey,ez);
    if(sit&&(D2<.25||b.sit)){ // 앉아 있을 때
      if(!b.sit){b.sit=true;b.t=rr(0,3);}
      b.fold+=(1-b.fold)*Math.min(1,dt*5);b.g+=(0-b.g)*Math.min(1,dt*6);b.ro*=.9;b.pi*=.9;b.vx=b.vy=b.vz=0;
      if(d[3]==='water'){b.sx+=-Math.sin(b.yaw)*.22*dt;b.sz+=-Math.cos(b.yaw)*.22*dt;if(!HAB.water(b.sx-Math.sin(b.yaw)*2,b.sz-Math.cos(b.yaw)*2)||Math.hypot(b.sx-g.c[0],b.sz-g.c[1])>22)b.yaw+=dt*1.2;else b.yaw+=Math.sin(b.t*.3+i)*.15*dt;b.y=b.sy+I.stand+Math.sin(b.t*1.7+i)*.012;b.hd=.0;}
      else{var hp=I.id==='magpie'?Math.max(0,Math.sin(b.t*1.3+i)-.86)*7:0;if(hp>0){var nx=b.sx-Math.sin(b.yaw)*dt*1.2,nz=b.sz-Math.cos(b.yaw)*dt*1.2;if(free(nx,nz,.2)){b.sx=nx;b.sz=nz;b.sy=G.ground(nx,nz);}}b.y=b.sy+I.stand+Math.abs(Math.sin(b.t*9))*.10*hp;if(Math.sin(b.t*.37+i*2)>.985)b.yaw+=dt*4;b.hd+=((Math.sin(b.t*.5+i*1.7)>.45?1:0)-b.hd)*Math.min(1,dt*3);}
      b.x=b.sx;b.z=b.sz;
    }else{b.sit=false;b.hd*=.9;
      var ms=I.spd*(sit?.8:1.35),k=sit?1.1:1.6,vx=ex*k,vy=ey*k,vz=ez*k,l=Math.hypot(vx,vy,vz);if(l>ms){vx*=ms/l;vy*=ms/l;vz*=ms/l;}
      if(!sit){vx-=Math.sin(L.yaw)*I.spd*(md==='soar'?.75:1);vz-=Math.cos(L.yaw)*I.spd*(md==='soar'?.75:1);}
      if(b.d<9&&b.d>.01){var pu=(9-b.d)*2.2/b.d;vx+=(b.x-p.x)*pu;vy+=(b.y-p.y)*pu*.6;vz+=(b.z-p.z)*pu;}
      if(b.vx===undefined){b.vx=vx;b.vy=vy;b.vz=vz;}var f=Math.min(1,dt*2.6);b.vx+=(vx-b.vx)*f;b.vy+=(vy-b.vy)*f;b.vz+=(vz-b.vz)*f;b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;
      var h=Math.hypot(b.vx,b.vz),yw=h>.3?Math.atan2(-b.vx,-b.vz):b.yaw,dy=wrap(yw-b.yaw);b.yaw+=dy*Math.min(1,dt*5);var ro=md==='soar'?g.w*.32:cl(dy*1.4+(g.tr||0)*.35,-.8,.8);b.ro+=(ro-b.ro)*Math.min(1,dt*3);b.pi+=(cl(b.vy/Math.max(h,4),-.7,.7)-b.pi)*Math.min(1,dt*4);
      b.fold+=(0-b.fold)*Math.min(1,dt*6);b.gl-=dt;if(b.gl<-1)b.gl=md==='soar'?rr(5,14):I.flap<4?rr(.5,2.4):rr(.2,.9);var fl=md==='soar'?(b.gl>0?.04:.6):(b.gl>0&&b.vy<.6&&I.id!=='duck'&&I.id!=='goose'?.10:1);if(I.id==='kestrel'&&b.gl>9)fl=.7;if(b.vy>1.2)fl=1;b.g+=(fl-b.g)*Math.min(1,dt*5);b.ph+=dt*I.flap*P2*.62;if(b.ph>1e3)b.ph-=P2*150;
    }
  }
  if(g.air&&g.land&&g.m.every(function(b){return b.sit;})){g.air=false;g.land=false;}
  g.hide=rain&&(md==='soar'||md==='dart'||md==='flit'||md==='vee');
}
/* ---------- 매 장면 ---------- */
var M=new T.Matrix4(),Q=new T.Quaternion(),E=new T.Euler(0,0,0,'YXZ'),V=new T.Vector3(),SC=new T.Vector3(),vw=new T.Vector3(),chk=0;
W.show=function(v){on=v;if(!v){for(var k in SPC)SPC[k].mesh.count=0;GR=[];}};
W.seen=function(){};W.near=null;
W.update=function(dt,p,cam){
  if(!on||!G)return;var first=!GR.length;if(first)make();cam.getWorldDirection(vw);var hl=Math.hypot(vw.x,vw.z)||1;vw.x/=hl;vw.z/=hl;
  chk-=dt;var k,i,g,look=false;if(chk<=0){chk=.4;look=true;}
  for(k in SPC)SPC[k].n_=0;W.near=null;var bd=1e9;
  for(i=0;i<GR.length;i++){g=GR[i];var far=g.k&&g.d[1]==='vee'?760:g.k?620:540;
    if(!g.m.length||(look&&Math.hypot((g.m[0].x)-p.x,(g.m[0].z)-p.z)>far)){g.wait-=.4;if(g.m.length||first||g.wait<=0){if(!(g.k?placeA:placeB)(g,p.x,p.z,first,first?null:vw)){g.m=[];g.wait=2;continue;}}else continue;}
    if(g.k)flock(g,dt,p);else for(k=0;k<g.m.length;k++)beast(g.m[k],g,dt,p);
    if(g.hide)continue;
    for(k=0;k<g.m.length;k++){var a=g.m[k],I=a.I,c=I.n_,dx=a.x-cam.position.x,dy=a.y-cam.position.y,dz=a.z-cam.position.z,d=Math.hypot(dx,dy,dz);if(c>=I.cap||d>(I.bird?700:460))continue;
      if(g.k){E.set(a.pi,a.yaw,a.ro);V.set(a.x,a.y,a.z);}else{E.set(a.p+a.dp,a.yaw,0);V.set(a.x,a.y+a.dy-.01,a.z);}
      Q.setFromEuler(E);SC.setScalar(a.s);M.compose(V,Q,SC);I.mesh.setMatrixAt(c,M);I.A.setXYZW(c,a.ph,a.g,a.hd,a.fold||0);I.n_=c+1;
      if(d<bd){bd=d;W.near={I:I,a:a,d:d,g:g};}
      if(look&&d<(I.bird?(I.span>1?95:42):I.h<.35?26:52)){V.set(dx/d,dy/d,dz/d);cam.getWorldDirection(SC);if(V.dot(SC)>.80)W.seen(I.id==='sikaf'?'sika':I.id,I.ko);}}}
  for(k in SPC){var S=SPC[k];S.mesh.count=S.n_;if(S.n_){S.mesh.instanceMatrix.needsUpdate=true;S.A.needsUpdate=true;}}
};
W.list=function(){return Object.keys(SPC).filter(function(k){return k!=='sikaf';}).map(function(k){return [k,SPC[k].ko,!!SPC[k].bird];});};
W.groups=function(){return GR;};W.sp=SPC;
})();
