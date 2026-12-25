/* 게임(game): 규칙 · 물리 · 조종 · 화면. 그림은 gfx.js, 소리는 sound.js */
(function(){
'use strict';
var $=function(id){return document.getElementById(id);};
if(!window.THREE){$('ldT').textContent='3D 라이브러리를 불러오지 못했습니다. 새로고침해 주세요.';return;}

var TOUCH=(navigator.maxTouchPoints>0&&matchMedia('(pointer:coarse)').matches),TEST=/[?&]test/.test(location.search);
var G=9.81, DEG=Math.PI/180;
function clamp(v,a,b){return v<a?a:v>b?b:v;}
function lerp(a,b,t){return a+(b-a)*t;}

/* ---------- 저장(save) ---------- */
var CFG0={sens:1,expo:.65,tilt:35,rate:520,camTilt:25,rc:2,quality:'auto',fov:75,sound:true,vFx:80,vNat:70,vMot:55};
var SAVE={race:{},tunnel:{},done:{},cfg:{}};
try{var sv=JSON.parse(localStorage.getItem('dsim_v2'));if(sv&&sv.race&&sv.tunnel){SAVE=sv;if(!SAVE.done)SAVE.done={};if(!SAVE.cfg)SAVE.cfg={};}}catch(e){}
var cfg=SAVE.cfg;for(var ck in CFG0)if(typeof cfg[ck]!==typeof CFG0[ck])cfg[ck]=CFG0[ck];
if(typeof SAVE.name!=='string')SAVE.name='';
if(typeof SAVE.stage!=='number')SAVE.stage=0;
if(typeof SAVE.drone!=='number')SAVE.drone=4;
if(!SAVE.env)SAVE.env={sea:'summer',wea:'clear',at:'home'};if(!SAVE.seen)SAVE.seen={};
function saveAll(){try{localStorage.setItem('dsim_v2',JSON.stringify(SAVE));}catch(e){}}
var ghosts={};
function loadGhost(c){if(ghosts[c])return ghosts[c];try{var g=JSON.parse(localStorage.getItem('dsim_ghost_'+c));if(g&&g.length)ghosts[c]=g;}catch(e){}return ghosts[c]||null;}
function saveGhost(c,arr){var r=[];for(var i=0;i<arr.length;i++)r.push(Math.round(arr[i]*100)/100);ghosts[c]=r;
  try{localStorage.setItem('dsim_ghost_'+c,JSON.stringify(r));}catch(e){}}

/* ---------- 장면(scene) ---------- */
var GX;try{GX=GFX.init($('cv'));}catch(e){$('ldT').textContent='이 기기에서는 3D 화면(WebGL)을 켤 수 없습니다. 브라우저를 최신판으로 올려 주세요.';return;}
var scene=GX.scene,cam=GX.cam,world=GX.field,tunnelGroup=GX.tunnel;
function resize(){GX.resize();if(window.innerWidth>window.innerHeight){cam.fov=cfg.fov;cam.updateProjectionMatrix();}}
window.addEventListener('resize',resize);

/* ---------- 드론 모델 ---------- */
/* 기체 10종: 특정 제품이 아니라 종류별 일반형. 수치는 게임용 근사값
   span 표시 크기(m), tilt 기울기 배율, k 공기저항(클수록 느리고 바람에 약함), resp 자세 반응, yaw 회전(°/s),
   climb 상승(m/s), twrA/twrR 추력비(자세/수동), rate 수동 회전 배율, rad 충돌 반경(m), pitch 모터음 높이 */
var DRONES=[
  {name:'교육용 코딩 드론',desc:'초소형. 느리고 가벼워 바람에 약함',tilt:.6,k:.9,resp:6,yaw:120,climb:1.5,twrA:1.8,twrR:2.2,rate:.7,rad:.12,pitch:1.9,m:{span:.36,n:4,col:0x2a7fff,guard:1}},
  {name:'타이니 우프',desc:'실내용 초소형 FPV. 민첩하지만 최고 속도는 낮음',tilt:1,k:.8,resp:12,yaw:200,climb:2.5,twrA:2.4,twrR:3.2,rate:1.1,rad:.12,pitch:2.2,m:{span:.32,n:4,col:0xe0457a,guard:1}},
  {name:'드론 축구볼',desc:'구형 보호망 기체. 부딪혀도 되는 구조라 덩치가 큼',tilt:.9,k:.6,resp:9,yaw:180,climb:2.5,twrA:2.4,twrR:3,rate:1,rad:.25,pitch:1.5,m:{span:.44,n:4,col:0x3ddc84,cage:1}},
  {name:'초경량 촬영 드론',desc:'250 g 미만급 접이식. 안정적이지만 바람에 밀림',tilt:.8,k:.5,resp:7,yaw:120,climb:3,twrA:2.2,twrR:2.6,rate:.7,rad:.2,pitch:1.4,m:{span:.5,n:4,col:0xc8d0d8,gimbal:1}},
  {name:'중형 촬영 드론',desc:'표준 접이식 촬영 기체. 균형 잡힌 기본형',tilt:1,k:.35,resp:8,yaw:150,climb:3.2,twrA:2.5,twrR:4,rate:1,rad:.28,pitch:1,m:{span:.75,n:4,col:0x222a33,gimbal:1}},
  {name:'시네우프',desc:'프로펠러 가드형 3인치 FPV. 좁은 곳 촬영용',tilt:1.05,k:.5,resp:10,yaw:200,climb:3.5,twrA:2.6,twrR:3.5,rate:1,rad:.2,pitch:1.3,m:{span:.5,n:4,col:0xffb020,guard:1}},
  {name:'레이싱 5인치',desc:'고속 FPV. 추력과 회전이 매우 빠르고 민감',tilt:1.5,k:.22,resp:14,yaw:260,climb:6,twrA:4,twrR:7,rate:1.3,rad:.22,pitch:1.15,m:{span:.6,n:4,col:0xff4d3a}},
  {name:'자격 실기용 대형',desc:'교육원 실기 비행에 쓰는 대형 기체. 무겁고 반응이 느림',tilt:.6,k:.3,resp:4,yaw:70,climb:2,twrA:1.9,twrR:2.2,rate:.5,rad:.6,pitch:.6,m:{span:1.6,n:4,col:0xf2f6fa,legs:.22}},
  {name:'농업 방제 드론',desc:'약제 탱크를 실은 6엽 대형. 가장 무겁고 둔함',tilt:.5,k:.28,resp:3.2,yaw:60,climb:1.8,twrA:1.8,twrR:2,rate:.45,rad:.8,pitch:.5,m:{span:2.2,n:6,col:0xd8dde2,legs:.22,tank:1}},
  {name:'산업 점검 드론',desc:'시설 점검용 대형. 바람에 강하고 묵직함',tilt:.8,k:.3,resp:5,yaw:90,climb:3,twrA:2.2,twrR:2.6,rate:.6,rad:.45,pitch:.75,m:{span:1.3,n:4,col:0x39424c,legs:.2,gimbal:1}}
];
var D=DRONES[SAVE.drone]||DRONES[4];
var drone=new THREE.Group(),props=[];scene.add(drone);
function buildDrone(){while(drone.children.length)drone.remove(drone.children[0]);var g=GX.drone(DRONES.indexOf(D));drone.add(g);props=g.userData.props;}
function topKmh(d){var t=G*Math.tan(Math.min(cfg.tilt*d.tilt,75)*DEG);return Math.round((-d.k+Math.sqrt(d.k*d.k+.048*t))/.024*3.6);}
var shadow=(function(){var c=document.createElement('canvas');c.width=c.height=64;var g=c.getContext('2d'),q=g.createRadialGradient(32,32,2,32,32,31);q.addColorStop(0,'rgba(0,0,0,1)');q.addColorStop(.6,'rgba(0,0,0,.55)');q.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=q;g.fillRect(0,0,64,64);
  return new THREE.Mesh(new THREE.PlaneGeometry(.9,.9),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,opacity:.35,depthWrite:false}));})();
shadow.rotation.x=-Math.PI/2;shadow.renderOrder=2;scene.add(shadow);
var ghost=new THREE.Group(),ghostMat=new THREE.MeshBasicMaterial({color:0x40e0ff,transparent:true,opacity:.34,depthWrite:false});
ghost.visible=false;scene.add(ghost);
function buildGhost(){while(ghost.children.length)ghost.remove(ghost.children[0]);var g=GX.drone(DRONES.indexOf(D));g.traverse(function(m){if(m.isMesh){m.material=ghostMat;m.castShadow=m.receiveShadow=false;}});ghost.add(g);}

/* ---------- 훈련 과정 ---------- */
function wp(x,y,z,r,hold,yaw){return {p:new THREE.Vector3(x,y,z),r:r,hold:hold,yaw:yaw};}
function sqr(hold,yaw){return [wp(-7,4,-8,1.5,hold,yaw),wp(7,4,-8,1.5,hold,yaw),wp(7,4,-22,1.5,hold,yaw),wp(-7,4,-22,1.5,hold,yaw),wp(-7,4,-8,1.5,hold,yaw)];}
function circ(){var a=[];for(var i=0;i<=8;i++){var t=i/8*Math.PI*2;a.push(wp(Math.sin(t)*10,4,-18+Math.cos(t)*10,2.5,0));}return a;}
var XC={ // 단계 전용 코스
  slalom:[[0,3,-18],[8,3,-32],[-8,3,-46],[8,3,-60],[-8,3,-74],[0,3,-90]],
  hill:[[0,3,-22],[14,9,-40],[34,3,-48],[52,10,-34],[54,4,-10],[36,9,8],[14,3,10]],
  narrow:[[0,2.5,-16],[6,3,-30],[-4,2.5,-44],[5,3.5,-58],[-5,2.5,-72],[0,3,-86]],
  low:[[0,1.9,-18],[12,1.9,-32],[30,1.9,-36],[44,1.9,-22],[40,1.9,-4],[22,1.9,6]],
  move:[[0,4,-20],[14,4,-36],[34,4,-40],[48,4,-24],[42,4,-4],[22,4,8]]
};
var FREE={name:'자유 비행',desc:'제한 없이 비행'},TUT={tut:true,name:'조작 연습',desc:'안내를 따라 하세요'},ST=null;
var STAGES=[
  {name:'이륙',desc:'고도 3 m 구 안에서 5초 정지',wps:[wp(0,3,0,1.5,5)]},
  {name:'착륙',desc:'구 안에서 3초 정지 후 출발 패드에 착륙',wps:[wp(0,3,0,1.5,3)],landHome:true},
  {name:'호버링',desc:'구 안에서 15초 정지',wps:[wp(0,4,-8,1.5,15)]},
  {name:'고도 변경',desc:'3 m → 10 m → 3 m, 각 2초 정지',wps:[wp(0,3,-8,1.5,2),wp(0,10,-8,1.5,2),wp(0,3,-8,1.5,2)]},
  {name:'전후 이동',desc:'각 지점에서 2초 정지',wps:[wp(0,4,-8,1.5,2),wp(0,4,-25,1.5,2),wp(0,4,-8,1.5,2)]},
  {name:'좌우 이동',desc:'각 지점에서 2초 정지',wps:[wp(0,4,-8,1.5,2),wp(12,4,-8,1.5,2),wp(0,4,-8,1.5,2),wp(-12,4,-8,1.5,2),wp(0,4,-8,1.5,2)]},
  {name:'제자리 회전',desc:'구 안에서 좌 360° → 우 360°',spin:true,wps:[wp(0,4,-8,1.8,0)]},
  {name:'사각형 비행',desc:'모서리마다 1.5초 정지',wps:sqr(1.5)},
  {name:'원주 비행',desc:'원을 따라 표시 지점을 순서대로 통과',wps:circ()},
  {name:'기본 종합',desc:'자세 모드: 이륙 → 사각형 → 출발 패드 착륙',force:'angle',wps:[wp(0,3,0,1.5,3)].concat(sqr(1.5)),landHome:true},
  {name:'레이싱 입문',desc:'쉬움 코스 1바퀴',course:{src:'easy',r:3,laps:1}},
  {name:'연속 주행',desc:'쉬움 코스 2바퀴 · 제한 80초',course:{src:'easy',r:3,laps:2},limit:80},
  {name:'고저 변화',desc:'보통 코스 1바퀴',course:{src:'normal',r:2.5,laps:1}},
  {name:'속도 유지',desc:'보통 코스 2바퀴 · 제한 100초',course:{src:'normal',r:2.5,laps:2},limit:100},
  {name:'슬라럼',desc:'좌우로 엇갈린 게이트 통과',course:{src:'slalom',r:2.4,laps:1}},
  {name:'언덕 코스',desc:'큰 고도 변화 코스 1바퀴',course:{src:'hill',r:2.4,laps:1}},
  {name:'정밀 통과',desc:'어려움 코스 1바퀴 · 테두리 충돌 있음',course:{src:'hard',r:2,hit:true,laps:1}},
  {name:'1인칭 주행',desc:'1인칭 시점 고정 · 보통 코스 2바퀴',fpv:true,course:{src:'normal',r:2.5,laps:2}},
  {name:'시간 압박',desc:'어려움 코스 2바퀴 · 충돌 있음 · 제한 150초',course:{src:'hard',r:2,hit:true,laps:2},limit:150},
  {name:'레이싱 종합',desc:'어려움 코스 3바퀴 · 충돌 있음 · 바람 · 제한 240초',wind:1,course:{src:'hard',r:1.9,hit:true,laps:3},limit:240},
  {name:'8자 비행',desc:'표시 지점을 순서대로 통과',wps:[wp(0,4,-20,2.5,0),wp(8,4,-28,2.5,0),wp(16,4,-20,2.5,0),wp(8,4,-12,2.5,0),wp(0,4,-20,2.5,0),wp(-8,4,-28,2.5,0),wp(-16,4,-20,2.5,0),wp(-8,4,-12,2.5,0),wp(0,4,-20,2.5,0)]},
  {name:'기수 반대 호버링',desc:'기수를 출발점 쪽으로 돌려 10초 정지',wps:[wp(0,4,-10,1.5,10,Math.PI)]},
  {name:'기수 반대 사각형',desc:'기수를 출발점 쪽으로 둔 채 사각형 비행',wps:sqr(1.5,Math.PI)},
  {name:'좁은 게이트',desc:'좁은 게이트 연속 통과 · 충돌 있음',course:{src:'narrow',r:1.4,hit:true,laps:1}},
  {name:'움직이는 게이트',desc:'위아래로 움직이는 게이트 통과',course:{src:'move',r:2.3,move:true,laps:1}},
  {name:'강풍 호버링',desc:'자세 모드 · 강풍 속에서 20초 정지',force:'angle',wind:1.8,wps:[wp(0,4,-8,1.5,20)]},
  {name:'저고도 코스',desc:'고도 4.5 m 이하 유지 · 충돌 있음',maxAlt:4.5,course:{src:'low',r:1.5,hit:true,laps:1}},
  {name:'지점 순회',desc:'6개 지점 각 1초 정지 · 제한 90초',limit:90,wps:[wp(10,3,-10,1.5,1),wp(-12,6,-18,1.5,1),wp(6,9,-30,1.5,1),wp(20,4,-22,1.5,1),wp(-6,3,-34,1.5,1),wp(0,4,-8,1.5,1)]},
  {name:'이동 착륙대',desc:'움직이는 패드 중심 1.5 m 안에 2회 착륙',land:{count:2,moving:true}},
  {name:'고급 종합',desc:'바람 속 지점 순회 후 움직이는 패드에 착륙 · 제한 150초',wind:1,limit:150,landMoving:true,wps:[wp(10,4,-12,1.5,1),wp(-10,7,-24,1.5,1),wp(8,4,-30,1.5,1),wp(0,5,-18,1.5,1)]}
];
STAGES.forEach(function(st,i){st.n=i+1;});
function cur(){return ST||FREE;}
/* ---------- 자유 비행: 계절 · 날씨 · 출발 장소 · 발견한 동물 ---------- */
var fence=null,FL=1150,HOME=new THREE.Vector3(),SEAS=[['spring','봄'],['summer','여름'],['autumn','가을'],['winter','겨울']],WNAME={clear:'맑음',cloudy:'흐림',fog:'안개',rain:'비',storm:'천둥비',snow:'눈',blizzard:'눈보라',auto:'계속 바뀜'},
  WSAY={clear:'날이 갰습니다',cloudy:'구름이 몰려옵니다',fog:'안개가 끼기 시작합니다',rain:'비가 내리기 시작합니다',storm:'천둥이 칩니다. 바람이 세집니다',snow:'눈이 내리기 시작합니다',blizzard:'눈보라가 칩니다. 바람이 세집니다'},
  ATS=[['home','연습장'],['lake','호숫가'],['pavilion','산 위 정자'],['tower','감시탑'],['camp','야영장']],wNow='clear',wT=0;
function isFree(){return S.game==='practice'&&!ST&&S.phase!=='menu';}
function wList(sea){return sea==='winter'?['clear','cloudy','fog','snow','blizzard','auto']:['clear','cloudy','fog','rain','storm','auto'];}
function fixEnv(){var e=SAVE.env;if(!SEAS.some(function(a){return a[0]===e.sea;}))e.sea='summer';var L=wList(e.sea);if(L.indexOf(e.wea)<0)e.wea={rain:'snow',storm:'blizzard',snow:'rain',blizzard:'storm'}[e.wea]||'clear';if(!ATS.some(function(a){return a[0]===e.at;}))e.at='home';}
function setEnv(now){fixEnv();var e=SAVE.env;if(e.wea!=='auto')wNow=e.wea;else if(now||wList(e.sea).indexOf(wNow)<0){wNow='clear';wT=50;}GX.env(e.sea,wNow,now);WILD.env(e.sea,wNow);}
function calmEnv(){wNow='clear';GX.env('summer','clear',true);}
function envStep(dt){if(SAVE.env.wea!=='auto')return;wT-=dt;if(wT>0)return;wT=60+Math.random()*60;var L=wList(SAVE.env.sea).filter(function(w){return w!=='auto'&&w!==wNow;});if(Math.random()<.35&&wNow!=='clear')L=['clear'];wNow=L[Math.random()*L.length|0];GX.env(SAVE.env.sea,wNow);WILD.env(SAVE.env.sea,wNow);toast(WSAY[wNow],2.2);refreshBar();}
function startSpot(){ // 고른 장소 근처에서 나무와 시설물이 없는 평평한 자리
  var P=GX.places,a=SAVE.env.at,c=a==='lake'?[GX.riverx(P.lake[1]+P.lake[2])+9,P.lake[1]+P.lake[2]+10]:P[a],v=new THREE.Vector3(),r,k;
  if(a==='home'||!c){HOME.set(0,.12,0);return 0;}
  for(r=a==='camp'?0:a==='lake'?0:4.5;r<60;r+=1.5)for(k=0;k<16;k++){var q=k/16*6.283,x=c[0]+Math.sin(q)*r,z=c[1]+Math.cos(q)*r,y=GX.ground(x,z);if(y<GX.WATER+.5||Math.abs(GX.ground(x+1,z)-y)+Math.abs(GX.ground(x,z+1)-y)>.5)continue;v.set(x,y+1,z);if(GX.treeHit(v,1.6)||GX.boxHit(v,1.4))continue;v.y+=7;if(GX.treeHit(v,1))continue;HOME.set(x,y+.12,z);return Math.atan2(-(c[0]-x)||0,-(c[1]-z)||-1);}
  HOME.set(0,.12,0);return 0;}
/* 작은 지도 */
var mapIm=null,mapC=null;
function drawMap(){if(!mapC){mapC=$('map');if(!mapC)return;mapIm=new Image();mapIm.src=GX.map;}
  var n=mapC.width,g=mapC.getContext('2d'),R=n/2,sp=640,k=n/sp,px=S.pos.x,pz=S.pos.z;if(!mapIm.complete)return;
  g.clearRect(0,0,n,n);g.save();g.beginPath();g.arc(R,R,R-2,0,7);g.clip();g.fillStyle='#5b6f58';g.fillRect(0,0,n,n);g.translate(R,R);g.rotate(S.yaw);g.imageSmoothingEnabled=true;g.drawImage(mapIm,(-1280-px)*k,(-1280-pz)*k,2560*k,2560*k);if(SAVE.env.sea==='winter'){g.fillStyle='rgba(240,246,250,.42)';g.fillRect(-n,-n,2*n,2*n);}
  g.strokeStyle='#ff1f14';g.lineWidth=5;g.strokeRect((-FL-px)*k,(-FL-pz)*k,2*FL*k,2*FL*k);
  function dot(x,z,c,r){var dx=(x-px)*k,dz=(z-pz)*k,d=Math.hypot(dx,dz),m=R-9;if(d>m){dx*=m/d;dz*=m/d;}g.fillStyle=c;g.strokeStyle='#17303b';g.lineWidth=2;g.beginPath();g.arc(dx,dz,r,0,7);g.fill();g.stroke();}
  var P=GX.places;dot(P.pavilion[0],P.pavilion[1],'#fff',5);dot(P.tower[0],P.tower[1],'#fff',5);dot(P.camp[0],P.camp[1],'#fff',5);dot(P.lake[0],P.lake[1],'#8fd3ff',5);dot(HOME.x,HOME.z,'#ff7a2e',7);g.restore();
  g.fillStyle='#fff';g.strokeStyle='#17303b';g.lineWidth=2.5;g.beginPath();g.moveTo(R,R-13);g.lineTo(R+9,R+10);g.lineTo(R,R+5);g.lineTo(R-9,R+10);g.closePath();g.fill();g.stroke();}
function seenHtml(){var L=WILD.list(),n=L.filter(function(a){return SAVE.seen[a[0]];}).length;return '<b>만난 동물 '+n+' / '+L.length+'</b>'+L.map(function(a){return '<span class="'+(SAVE.seen[a[0]]?'on':'')+'">'+(SAVE.seen[a[0]]?a[1]:'?')+'</span>';}).join('');}
var L={i:0,wp:0,holdT:0,spinAcc:0,spinStage:0,lastYaw:0,t:0,done:false,landOk:0,landing:false,tacc:0,tair:false,tp:new THREE.Vector3(),padT:0};
var mark,mark2,landPad,padFix,padMove,homePad;
function buildMarks(){mark=GX.marker(1);mark2=GX.marker(.45);mark2.scale.setScalar(.7);landPad=new THREE.Group();world.add(landPad);
  padFix=GX.pad(1.5,false);padMove=GX.pad(1.9,true);landPad.add(padFix);landPad.add(padMove);homePad=GX.pad(1.5,false);}

/* ---------- 레이싱 코스 ---------- */
var COURSES={
  easy:{name:'쉬움',r:2.9,hit:false,pts:[[0,3,-25],[25,3,-45],[55,3,-35],[60,3,-5],[35,3,15],[8,3,10]]},
  normal:{name:'보통',r:2.3,hit:false,pts:[[0,3,-22],[16,4,-42],[38,5,-46],[54,3.5,-26],[50,6,0],[30,3.5,16],[8,4.5,12],[-10,3,-4]]},
  hard:{name:'어려움',r:1.9,hit:true,pts:[[0,3,-20],[12,6,-36],[30,2.6,-40],[42,7,-28],[36,3,-10],[50,5,6],[34,8,20],[16,3,14],[6,6.5,0],[-10,3,-8]]}
};
var LAPS=3,gateGroup=new THREE.Group();world.add(gateGroup);
var R={course:'normal',label:'',nlaps:3,move:false,gates:[],r:2.3,hit:false,idx:0,t:0,lapStart:0,laps:[],rec:[],recAcc:0,ghost:null};
function buildCourse(c,label){
  while(gateGroup.children.length)gateGroup.remove(gateGroup.children[0]);
  var pts=c.pts||XC[c.src]||COURSES[c.src].pts,n=pts.length;
  R.r=c.r;R.hit=!!c.hit;R.move=!!c.move;R.nlaps=c.laps||1;R.label=label;R.gates=[];
  for(var i=0;i<n;i++){
    var p=new THREE.Vector3().fromArray(pts[i]);
    var prev=new THREE.Vector3().fromArray(pts[(i+n-1)%n]),next=new THREE.Vector3().fromArray(pts[(i+1)%n]);
    var nn=next.sub(prev);nn.y=0;nn.normalize();
    var m=GX.gate(c.r,p.y,!c.move);
    m.position.copy(p);m.lookAt(p.clone().add(nn));gateGroup.add(m);
    if(m.userData.pole){m.userData.pole.position.set(p.x,GX.ground(p.x,p.z),p.z);gateGroup.add(m.userData.pole);}
    R.gates.push({pos:p,by:p.y,n:nn,mesh:m});
  }
}
function colorGates(){var n=R.gates.length,cur=R.idx%n;
  for(var i=0;i<n;i++)R.gates[i].mesh.userData.set(i===cur);}

/* ---------- 터널 ---------- */
var TW=5,TH=10,SEG=20,NSEG=9;
var T={segs:[],maxK:0,auto:true,dist:0};
for(var ti=0;ti<NSEG;ti++)T.segs.push({k:0,i:ti,obs:[],meshes:[]});
function addOb(seg,x0,x1,y0,y1,zc){
  if(x1-x0<.05||y1-y0<.05)return;
  var m=GX.obst(seg.k);m.scale.set(x1-x0,y1-y0,.6);
  m.position.set((x0+x1)/2,(y0+y1)/2,zc);tunnelGroup.add(m);seg.meshes.push(m);
  seg.obs.push({x0:x0,x1:x1,y0:y0,y1:y1,z0:zc-.3,z1:zc+.3});
}
function buildSeg(seg,k){
  seg.k=k;GX.segAt(seg.i,-SEG*k-SEG/2);
  for(var i=0;i<seg.meshes.length;i++)tunnelGroup.remove(seg.meshes[i]);
  seg.meshes=[];seg.obs=[];
  if(k<3)return;
  var d=clamp((k-3)/55,0,1),zc=-SEG*k-SEG/2,rn=Math.random,type=Math.floor(rn()*(k>8?4:3));
  if(type===0){var w=lerp(.8,1.6,d),x0=(rn()*2-1)*3.4;addOb(seg,x0-w,x0+w,0,TH,zc);}
  else if(type===1){var h=lerp(.8,1.6,d),y0=1.6+rn()*(TH-3.2);addOb(seg,-TW,TW,y0-h,y0+h,zc);}
  else if(type===2){var c=lerp(-.6,1.3,d),s=Math.floor(rn()*4);
    if(s===0)addOb(seg,-TW,c,0,TH,zc);else if(s===1)addOb(seg,-c,TW,0,TH,zc);
    else if(s===2)addOb(seg,-TW,TW,0,TH/2+c,zc);else addOb(seg,-TW,TW,TH/2-c,TH,zc);}
  else{var hs=lerp(2.6,1.5,d),hx=(rn()*2-1)*(TW-hs-.4),hy=TH/2+(rn()*2-1)*(TH/2-hs-.4);
    addOb(seg,-TW,hx-hs,0,TH,zc);addOb(seg,hx+hs,TW,0,TH,zc);
    addOb(seg,hx-hs,hx+hs,0,hy-hs,zc);addOb(seg,hx-hs,hx+hs,hy+hs,TH,zc);}
}
function resetTunnel(){for(var i=0;i<NSEG;i++)buildSeg(T.segs[i],i-1);T.maxK=NSEG-2;T.dist=0;}
function updateTunnel(){
  var k0=Math.floor(-S.pos.z/SEG)-1;
  for(var i=0;i<NSEG;i++)if(T.segs[i].k<k0){T.maxK++;buildSeg(T.segs[i],T.maxK);}
}
function tunnelHit(p){
  var r=D.rad;
  if(Math.abs(p.x)>TW-r||p.y<r||p.y>TH-r||p.z>15)return true;
  for(var i=0;i<NSEG;i++){var ob=T.segs[i].obs;for(var j=0;j<ob.length;j++){var o=ob[j];
    var dx=p.x-clamp(p.x,o.x0,o.x1),dy=p.y-clamp(p.y,o.y0,o.y1),dz=p.z-clamp(p.z,o.z0,o.z1);
    if(dx*dx+dy*dy+dz*dz<r*r)return true;}}
  return false;
}

/* ---------- 상태 ---------- */
var MODES=['alt','angle','acro'],MODE_NAME={alt:'GPS',angle:'자세',acro:'수동'};
var S={game:'practice',phase:'menu',count:0,mode:'alt',task:'free',fpv:false,wind:false,rc:cfg.rc===1?1:2,
  pos:new THREE.Vector3(),vel:new THREE.Vector3(),q:new THREE.Quaternion(),yaw:0,
  grounded:true,airborne:false,crashed:0,thr01:0,hoverT:0,hoverDone:false,landCount:0};
var windV=new THREE.Vector3(),windPh=Math.random()*10;
function isAuto(){return S.game==='tunnel'&&T.auto;}
function thrCentered(){return S.mode==='alt'||isAuto();}

/* ---------- 입력 ---------- */
function Stick(zone){
  var self=this;this.x=0;this.y=0;this.id=null;
  this.base=zone.querySelector('.base');this.knob=zone.querySelector('.knob');
  function upd(e){var r=self.base.getBoundingClientRect(),Rr=r.width/2-14;
    self.x=clamp((e.clientX-(r.left+r.width/2))/Rr,-1,1);
    self.y=clamp(-(e.clientY-(r.top+r.height/2))/Rr,-1,1);}
  zone.addEventListener('pointerdown',function(e){if(self.id!==null)return;self.id=e.pointerId;
    try{zone.setPointerCapture(e.pointerId);}catch(_){}upd(e);e.preventDefault();});
  zone.addEventListener('pointermove',function(e){if(e.pointerId===self.id){upd(e);e.preventDefault();}});
  function end(e){if(e.pointerId!==self.id)return;self.id=null;self.x=0;if(!(thrStick()===self&&!thrCentered()))self.y=0;}
  zone.addEventListener('pointerup',end);zone.addEventListener('pointercancel',end);
}
Stick.prototype.draw=function(){var Rr=this.base.offsetWidth/2-14;
  this.knob.style.transform='translate('+(this.x*Rr)+'px,'+(-this.y*Rr)+'px)';};
var stL=new Stick($('zL')),stR=new Stick($('zR'));
function thrStick(){return S.rc===2?stL:stR;}

var keys={},kbUsed=false,kbThr=-1,gpUsed=false;
/* 한글 입력 상태에서도 글자 단축키가 먹도록 눌린 자리(code)를 우선한다 */
function keyName(e){var c=e.code||'';return /^Key[A-Z]$/.test(c)?c.charAt(3).toLowerCase():(e.key||'').toLowerCase();}
window.addEventListener('keydown',function(e){
  if(e.target&&e.target.tagName==='INPUT')return;
  var k=keyName(e);keys[k]=true;
  if(k==='escape'||k==='p'){if($('set').classList.contains('on'))closeSet();else if($('board').classList.contains('on'))veil('board',false);else if(S.phase==='play'||S.phase==='count')setPause(!paused);e.preventDefault();return;}
  if(k==='enter'&&S.phase==='result'&&!(e.target&&e.target.tagName==='BUTTON')){$('bAgain').click();return;}
  if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].indexOf(k)>=0){if(!kbUsed){kbUsed=true;document.body.classList.add('kb');}if(S.phase!=='menu')e.preventDefault();}
  if(S.phase!=='play'||paused)return;
  if(k==='r')restart();else if(k==='c')toggleCam();else if(k==='m'&&!isAuto()&&!(ST&&(ST.force||ST.tut)))nextMode();
});
window.addEventListener('keyup',function(e){keys[keyName(e)]=false;});
window.addEventListener('blur',function(){keys={};if((S.phase==='play'||S.phase==='count')&&!paused&&!TEST)setPause(true);});

var IN={thr:0,yaw:0,pitch:0,roll:0};
function readInput(dt){
  var L={x:stL.x,y:stL.y},Rr={x:stR.x,y:stR.y};
  var gp=null;try{var gs=navigator.getGamepads?navigator.getGamepads():[];for(var i=0;i<gs.length;i++)if(gs[i]&&gs[i].axes.length>=4){gp=gs[i];break;}}catch(e){}
  if(gp){var a=gp.axes;if(!gpUsed&&(Math.abs(a[0])+Math.abs(a[1])+Math.abs(a[2])+Math.abs(a[3])>.3))gpUsed=true;
    if(gpUsed){var dz=function(v){return Math.abs(v)<.05?0:v;};L={x:dz(a[0]),y:-dz(a[1])};Rr={x:dz(a[2]),y:-dz(a[3])};}}
  if(S.rc===2){IN.thr=L.y;IN.yaw=L.x;IN.pitch=Rr.y;IN.roll=Rr.x;}
  else{IN.pitch=L.y;IN.yaw=L.x;IN.thr=Rr.y;IN.roll=Rr.x;}
  IN.yaw=clamp(IN.yaw*cfg.sens,-1,1);IN.pitch=clamp(IN.pitch*cfg.sens,-1,1);IN.roll=clamp(IN.roll*cfg.sens,-1,1);
  if(kbUsed&&!(gp&&gpUsed)){
    var kw=(keys.w?1:0)-(keys.s?1:0);
    if(thrCentered())IN.thr=kw;else{kbThr=clamp(kbThr+kw*1.1*dt,-1,1);IN.thr=kbThr;}
    var ky=(keys.d?1:0)-(keys.a?1:0),kp=(keys.arrowup?1:0)-(keys.arrowdown?1:0),kr=(keys.arrowright?1:0)-(keys.arrowleft?1:0);
    if(ky)IN.yaw=ky;if(kp)IN.pitch=kp;if(kr)IN.roll=kr;
  }
}
function setThrStick(v){var s=thrStick();if(s.id===null)s.y=v;kbThr=v;}
function hoverThr(){return S.mode==='alt'?0:2/(S.mode==='angle'?D.twrA:D.twrR)-1;}

/* ---------- UI ---------- */
var toastT=0;
function toast(msg,sec,big){var t=$('toast');t.textContent=msg;t.className=big?'big':'';t.style.display='block';toastT=sec||1.4;}
function show(id,on){$(id).style.display=on?'':'none';}
function veil(id,on){$(id).classList.toggle('on',on);}
function lab(id,t,al){$(id).querySelector('span').textContent=t;$(id).setAttribute('aria-label',al||t);}
function refreshBar(){
  lab('bCam',S.fpv?'1인칭':'추적','시점 '+(S.fpv?'1인칭':'추적'));lab('bMode',MODE_NAME[S.mode],'비행 모드 '+MODE_NAME[S.mode]);lab('bWind',GX.envWind()>0?'강풍':S.wind?'바람 켬':'바람 끔');
  show('bWind',S.game==='practice'&&!ST);show('bMode',!isAuto()&&!(ST&&(ST.force||ST.tut)));show('bCam',!(ST&&ST.fpv));
  var a='스로틀 / 회전',b='앞뒤 / 좌우';if(S.rc===1){a='앞뒤 / 회전';b='스로틀 / 좌우';}
  if(isAuto())a=b='상하 / 좌우';
  $('labL').textContent=a;$('labR').textContent=b;
}
function fmt(t){return t.toFixed(2)+'초';}
function setDrone(i){SAVE.drone=(i+DRONES.length)%DRONES.length;saveAll();D=DRONES[SAVE.drone];buildDrone();refreshMenu();}
var tab='train',grp=-1,GRP=[['기본 드론',1],['FPV 레이싱',11],['고급 정밀',21]];
function setTab(t){tab=t;all('.tabs button',function(b){var on=b.getAttribute('data-tab')===t;b.classList.toggle('on',on);b.setAttribute('aria-selected',on);});all('#panel section',function(p){p.classList.toggle('on',p.getAttribute('data-pane')===t);});if(S.phase==='menu'){if(t==='free')setEnv(true);else calmEnv();}}
function all(q,f){Array.prototype.forEach.call(document.querySelectorAll(q),f);}
function courseSvg(id){ // 코스를 위에서 본 모양
  var P=COURSES[id].pts,x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;P.forEach(function(p){x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);z0=Math.min(z0,p[2]);z1=Math.max(z1,p[2]);});
  var k=Math.min(66/(x1-x0),44/(z1-z0)),q=P.map(function(p){return [38+(p[0]-(x0+x1)/2)*k,27+(p[2]-(z0+z1)/2)*k];});
  return '<svg viewBox="0 0 76 54" aria-hidden="true"><path d="M'+q.map(function(a){return a[0].toFixed(1)+' '+a[1].toFixed(1);}).join('L')+'Z"/>'+q.map(function(a,i){return '<circle cx="'+a[0].toFixed(1)+'" cy="'+a[1].toFixed(1)+'" r="'+(i?2.4:3.6)+'" fill="'+(i?'#17303b':'#f25c05')+'" stroke="none"/>';}).join('')+'</svg>';}
function refreshMenu(){
  $('dName').textContent=D.name;$('dDesc').textContent=D.desc;$('dNum').textContent=(DRONES.indexOf(D)+1)+' / '+DRONES.length;
  var km=topKmh(D),pc=function(v,a,b){return Math.round(clamp((v-a)/(b-a),.04,1)*100);};
  $('dStat').innerHTML=[['최고 속도','약 '+km+' km/h',pc(km,0,170)],['민첩함','',pc(D.resp*D.rate,0,18)],['바람에 버티는 힘','',pc(1/D.k,.8,4.6)]].map(function(a){return '<div><dt>'+a[0]+(a[1]?'':'')+'</dt><dd><i style="width:'+a[2]+'%"></i></dd></div>';}).join('');
  $('dNum').textContent+=' · 최고 약 '+km+' km/h';
  var nx=Math.min(SAVE.stage+1,STAGES.length),fin=SAVE.stage>=STAGES.length;
  $('bNext').innerHTML=(fin?'모든 단계 통과! 30단계 다시 하기':(SAVE.stage?'이어서 ':'')+nx+'단계 시작')+'<small>'+STAGES[nx-1].name+' — '+STAGES[nx-1].desc+'</small>';
  $('bNext').onclick=function(){startStage(nx);};
  if(grp<0)grp=Math.floor((nx-1)/10);
  $('grp').innerHTML=GRP.map(function(g,i){return '<button data-g="'+i+'" class="'+(i===grp?'on':'')+'">'+g[0]+'<small>'+clamp(SAVE.stage-g[1]+1,0,10)+' / 10</small></button>';}).join('');
  all('#grp button',function(b){b.onclick=function(){grp=+b.getAttribute('data-g');refreshMenu();};});
  var h='';for(var n=GRP[grp][1];n<GRP[grp][1]+10;n++){var ok=n<=SAVE.stage,cu=n===SAVE.stage+1;h+='<button data-st="'+n+'" class="'+(ok?'ok':cu?'cur':'')+'"'+(n>SAVE.stage+1?' disabled title="앞 단계를 통과하면 열립니다"':'')+'><i>'+(ok?'✓':n)+'</i>'+STAGES[n-1].name+'</button>';}
  $('stages').innerHTML=h;all('#stages button',function(b){b.onclick=function(){startStage(+b.getAttribute('data-st'));};});
  $('courses').innerHTML=[['easy','게이트 6개, 넓은 간격'],['normal','게이트 8개, 높낮이 변화'],['hard','게이트 10개, 테두리에 닿으면 충돌']].map(function(c){return '<button data-c="'+c[0]+'">'+courseSvg(c[0])+'<span><b>'+COURSES[c[0]].name+'</b><small>'+c[1]+'</small></span><em>'+(SAVE.race[c[0]]?'최고<br>'+fmt(SAVE.race[c[0]]):'기록 없음')+'</em></button>';}).join('');
  all('#courses button',function(b){b.onclick=function(){ST=null;startGame('race',b.getAttribute('data-c'));};});
  [['mAuto','auto'],['mManual','manual']].forEach(function(p){$(p[0]).innerHTML=SAVE.tunnel[p[1]]?'최고<br>'+Math.round(SAVE.tunnel[p[1]])+' m':'기록 없음';});
  fixEnv();var e=SAVE.env;[['fSea',SEAS,'sea'],['fWea',wList(e.sea).map(function(w){return [w,WNAME[w]];}),'wea'],['fAt',ATS,'at']].forEach(function(q){$(q[0]).innerHTML=q[1].map(function(a){return '<button data-v="'+a[0]+'" class="'+(e[q[2]]===a[0]?'on':'')+'" aria-pressed="'+(e[q[2]]===a[0])+'">'+a[1]+'</button>';}).join('');
    all('#'+q[0]+' button',function(b){b.onclick=function(){e[q[2]]=b.getAttribute('data-v');saveAll();refreshMenu();};});});$('fSeen').innerHTML=seenHtml();
  all('#fWind button',function(b){b.classList.toggle('on',(b.getAttribute('data-w')==='1')===S.wind);});
  setTab(tab);
}
function nextMode(){
  S.mode=MODES[(MODES.indexOf(S.mode)+1)%MODES.length];
  setThrStick(S.grounded&&S.mode!=='alt'?-1:hoverThr());
  refreshBar();toast(MODE_NAME[S.mode]+' 모드',1);
}
function toggleCam(){S.fpv=!S.fpv;refreshBar();}
function placePad(){var x,z,n=0;do{var a=Math.random()*Math.PI*2,r=18+Math.random()*22;x=Math.cos(a)*r;z=Math.sin(a)*r-10;}while(n++<40&&x<-8&&z>3);landPad.position.set(x,GX.ground(x,z),z);}
function movePad(){landPad.position.set(Math.sin(L.padT*.25)*8,0,-14);}
function resetLesson(){
  L.wp=0;L.holdT=0;L.spinAcc=0;L.spinStage=0;L.lastYaw=S.yaw;L.t=0;L.done=false;L.landOk=0;L.landing=false;L.tacc=0;L.tair=false;L.tp.copy(S.pos);L.padT=0;
  var les=cur(),pr=S.game==='practice';
  mark.visible=pr&&!!les.wps;mark2.visible=false;landPad.visible=pr&&!!les.land;padFix.visible=!(les.land&&les.land.moving)&&!les.landMoving;padMove.visible=!padFix.visible;
  if(les.land){if(les.land.moving)movePad();else placePad();}
  if(les.wps){mark.position.copy(les.wps[0].p);mark.scale.setScalar(les.wps[0].r);mark.userData.fit();}
  if(pr&&les.tut)say(TSTEPS[0].t());
  refreshBar();
}
/* 단계에서 모드·시점을 고정하기 전 값을 기억했다가 돌려놓는다 */
var pref=null;
function keepPref(){if(!pref)pref={mode:S.mode,fpv:S.fpv};}
function backPref(){if(pref){S.mode=pref.mode;S.fpv=pref.fpv;pref=null;}}
function startStage(n){
  backPref();ST=STAGES[n-1];if(ST.force||ST.fpv)keepPref();if(ST.force)S.mode=ST.force;if(ST.fpv)S.fpv=true;
  startGame(ST.course?'race':'practice');
  say(n+'단계. '+ST.name+'. '+ST.desc);
}

var camPos=new THREE.Vector3(0,2.2,5);
function placeDrone(x,y,z,yaw,ground){
  S.pos.set(x,y,z);S.vel.set(0,0,0);S.yaw=yaw;S.q.setFromEuler(new THREE.Euler(0,yaw,0,'YXZ'));
  S.grounded=ground;S.airborne=false;S.crashed=0;
  stL.x=stL.y=stR.x=stR.y=0;setThrStick(ground&&S.mode!=='alt'?-1:hoverThr());
  camPos.set(x+Math.sin(yaw)*5,y+2.1,z+Math.cos(yaw)*5);
}
function startGame(game,opt){
  S.game=game;var tun=game==='tunnel';
  GX.setTunnel(tun);shadow.visible=!tun;document.body.classList.remove('menu');setPause(false);buildGhost();goFull();
  gateGroup.visible=(game==='race');
  if(game==='race'){if(ST)buildCourse(ST.course,ST.n+'단계 · '+ST.name);else{buildCourse({src:opt,r:COURSES[opt].r,hit:COURSES[opt].hit,laps:LAPS},COURSES[opt].name);R.course=opt;}}
  if(tun)T.auto=(opt==='auto');
  var fr=game==='practice'&&!ST;document.body.classList.toggle('free',fr);if(fr)setEnv(true);else calmEnv();WILD.show(fr);if(fr&&!fence)fence=GX.fence(FL);if(fence)fence.show(fr);S.phase='play';
  if(game!=='practice')resetLesson();SND.init();
  show('ov',false);restart();refreshBar();if(game==='tunnel')ST=null;
}
function restart(){
  veil('res',false);ghost.visible=false;
  if(S.game==='practice'){if(!ST){var yw=startSpot();placeDrone(HOME.x,HOME.y,HOME.z,yw,true);}else placeDrone(0,.12,0,0,true);resetLesson();S.phase='play';return;}
  if(S.game==='race'){placeDrone(0,.12,0,0,true);R.idx=0;R.t=0;R.lapStart=0;R.laps=[];R.rec=[];R.recAcc=0;R.ghost=ST?null:loadGhost(R.course);colorGates();}
  else{resetTunnel();placeDrone(0,TH/2,0,0,false);}
  S.phase='count';S.count=3;
}
function showMenu(){S.phase='menu';ST=null;backPref();setPause(false);veil('res',false);GX.setTunnel(false);shadow.visible=true;ghost.visible=false;gateGroup.visible=false;$('toast').style.display='none';toastT=0;
  WILD.show(false);if(fence)fence.show(false);document.body.classList.remove('free');placeDrone(0,.12,0,0,true);mark.visible=mark2.visible=landPad.visible=false;grp=-1;document.body.classList.add('menu');refreshMenu();show('ov',true);}
function setPause(on){paused=on;veil('pause',on);if(on){$('pzInfo').textContent=(ST&&ST.n?ST.n+'단계 · '+ST.name:ST?ST.name:S.game==='race'?'레이싱 '+R.label:S.game==='tunnel'?'터널 '+(T.auto?'자동 전진':'완전 수동'):'자유 비행')+' · '+D.name;$('bGo').focus();}last=performance.now();}
function goFull(){var e=document.documentElement;if(!TOUCH||document.fullscreenElement||!e.requestFullscreen)return;try{e.requestFullscreen().then(function(){},function(){});}catch(_){}}
/* 폰에서는 가로·세로 모두 전체화면. 브라우저는 손가락 터치 없이는 전체화면을 허용하지 않아서, 전체화면이 아니면 덮개를 띄워 한 번 누르게 한다 */
var fsBlocked=false,STANDALONE=matchMedia('(display-mode:fullscreen),(display-mode:standalone)').matches||navigator.standalone===true;
function fsGate(){var need=TOUCH&&!TEST&&!fsBlocked&&!STANDALONE&&!!document.documentElement.requestFullscreen&&!document.fullscreenElement;
  var a=document.activeElement;if(a&&a.tagName==='INPUT')return;
  if(need&&(S.phase==='play'||S.phase==='count')&&!paused)setPause(true);
  $('fsgate').style.display=need?'flex':'none';}
$('fsgate').onclick=function(){var e=document.documentElement;function fail(){fsBlocked=true;fsGate();}
  try{e.requestFullscreen({navigationUI:'hide'}).then(fsGate,fail);}catch(_){fail();}};
['fullscreenchange','resize','orientationchange'].forEach(function(n){addEventListener(n,function(){setTimeout(fsGate,150);});});
setTimeout(fsGate,0);
var resNext=0;
function showResult(html,mode,score,nb){S.phase='result';resNext=0;$('bAgain').textContent='다시';$('resText').innerHTML=html;veil('res',true);$('bAgain').focus();$('toast').style.display='none';toastT=0;
  var net=$('resNet');net.innerHTML='';if(!mode)return;
  var top=document.createElement('div');top.className='netmsg';
  function load(){renderTop(top,mode,5);}
  function send(){top.textContent='기록 등록 중…';fbSubmit(mode,score).catch(function(){return fbSubmit(mode,score,true);}).then(load,function(){top.textContent='기록 등록 실패 (인터넷 연결 또는 실행 위치 확인)';});}
  if(nb&&!SAVE.name){
    var row=document.createElement('div');row.className='nmrow';
    row.innerHTML='<input type="text" maxlength="12" placeholder="닉네임 (12자 이내)"><button>순위 등록</button>';
    net.appendChild(row);net.appendChild(top);load();
    row.lastChild.onclick=function(){var v=row.firstChild.value.trim().slice(0,12);if(!v)return;SAVE.name=v;saveAll();net.removeChild(row);send();};
  }else{net.appendChild(top);if(nb)send();else load();}
}

$('bMenu').onclick=function(){setPause(true);};$('bGo').onclick=function(){setPause(false);};$('bPR').onclick=function(){setPause(false);restart();};$('bPM').onclick=showMenu;$('bPS').onclick=openSet;$('bBack').onclick=showMenu;
$('dPrev').onclick=function(){setDrone(SAVE.drone-1);};$('dNextB').onclick=function(){setDrone(SAVE.drone+1);};
all('.tabs button',function(b){b.onclick=function(){setTab(b.getAttribute('data-tab'));};});all('#fWind button',function(b){b.onclick=function(){S.wind=b.getAttribute('data-w')==='1';refreshMenu();};});
$('bFull').onclick=function(){if(document.fullscreenElement)document.exitFullscreen();else if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(function(){});};
if(!document.documentElement.requestFullscreen)show('bFull',false);
document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('button')){SND.init();SND.click();}});
$('bAgain').onclick=function(){if(resNext){var n=resNext;resNext=0;startStage(n);}else restart();};
$('bTut').onclick=function(){backPref();keepPref();ST=TUT;S.mode='alt';S.fpv=false;startGame('practice');};
$('bMode').onclick=nextMode;$('bCam').onclick=toggleCam;
$('bWind').onclick=function(){S.wind=!S.wind;refreshBar();};
$('bReset').onclick=restart;
Array.prototype.forEach.call(document.querySelectorAll('[data-go]'),function(b){
  b.onclick=function(){ST=null;startGame(b.getAttribute('data-go'),b.getAttribute('data-opt'));};});

/* ---------- 온라인 순위(Firestore) ---------- */
var FB={key:'AIzaSyBh_0rH2wX-cMjG0InSgW3NTGx5LCeh6_I',proj:'drone-sim-a0fd9'};
var FBD='projects/'+FB.proj+'/databases/(default)/documents';
function fbPost(path,body){
  return fetch('https://firestore.googleapis.com/v1/'+FBD+path+'?key='+FB.key,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    .then(function(r){return r.json().then(function(j){if(!r.ok)throw j;return j;});});
}
function fbSubmit(mode,score,noDrone){
  var id='',ch='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for(var i=0;i<20;i++)id+=ch.charAt(Math.floor(Math.random()*ch.length));
  var fl={name:{stringValue:SAVE.name},mode:{stringValue:mode},score:{doubleValue:Math.round(score*100)/100}};
  if(!noDrone)fl.drone={stringValue:D.name};
  return fbPost(':commit',{writes:[{update:{name:FBD+'/scores/'+id,fields:fl},
    updateTransforms:[{fieldPath:'at',setToServerValue:'REQUEST_TIME'}],currentDocument:{exists:false}}]});
}
function fbTop(mode){
  var asc=mode.indexOf('race')===0;
  function q(ord){var sq={from:[{collectionId:'scores'}],where:{fieldFilter:{field:{fieldPath:'mode'},op:'EQUAL',value:{stringValue:mode}}},limit:ord?100:500};
    if(ord)sq.orderBy=[{field:{fieldPath:'score'},direction:asc?'ASCENDING':'DESCENDING'}];return {structuredQuery:sq};}
  return fbPost(':runQuery',q(true)).catch(function(){return fbPost(':runQuery',q(false));}).then(function(rows){
    var list=[],seen={};
    rows.forEach(function(r){if(!r.document)return;var f=r.document.fields||{};if(!f.name||!f.score)return;
      var v=parseFloat(f.score.doubleValue!==undefined?f.score.doubleValue:f.score.integerValue);if(isFinite(v))list.push({name:String(f.name.stringValue),score:v,drone:f.drone?String(f.drone.stringValue||''):''});});
    list.sort(function(a,b){return asc?a.score-b.score:b.score-a.score;});
    return list.filter(function(e){if(seen[e.name])return false;seen[e.name]=1;return true;});
  });
}
function esc(t){return t.replace(/[&<>"']/g,function(c){return '&#'+c.charCodeAt(0)+';';});}
function renderTop(el,mode,n){
  el.textContent='순위 불러오는 중…';
  fbTop(mode).then(function(list){
    if(!list.length){el.textContent='등록된 기록이 아직 없습니다';return;}
    var h='<ol class="top">';list.slice(0,n).forEach(function(e){
      h+='<li'+(e.name===SAVE.name?' class="me"':'')+'><span>'+esc(e.name)+(e.drone?' <small>'+esc(e.drone)+'</small>':'')+'</span><span>'+(mode.indexOf('race')===0?fmt(e.score):Math.round(e.score)+' m')+'</span></li>';});
    el.innerHTML=h+'</ol>';
  },function(){el.textContent='순위표를 불러오지 못했습니다 (인터넷 연결 또는 실행 위치 확인)';});
}
var BD=[['race_easy','쉬움'],['race_normal','보통'],['race_hard','어려움'],['tunnel_auto','터널 자동'],['tunnel_manual','터널 수동']];
function openBoard(mode){
  var h='';BD.forEach(function(b){h+='<button data-m="'+b[0]+'"'+(b[0]===mode?' class="on"':'')+'>'+b[1]+'</button>';});
  $('bdTabs').innerHTML=h;
  Array.prototype.forEach.call($('bdTabs').children,function(b){b.onclick=function(){openBoard(b.getAttribute('data-m'));};});
  veil('board',true);renderTop($('bdList'),mode,20);
}
$('bBoard').onclick=function(){openBoard('race_easy');};
$('bBdClose').onclick=function(){veil('board',false);};

/* ---------- 설정 ---------- */
var SETS={
  ctl:[['rc','조종기 방식','한국에서는 Mode 2(왼쪽이 스로틀)를 많이 씁니다',[[2,'Mode 2'],[1,'Mode 1']]],['sens','스틱 감도','',.5,1.5,.05],['expo','가운데 둔감하게(익스포)','클수록 살짝 밀 때 부드럽습니다',0,.9,.05],['tilt','최대 기울기','GPS · 자세 모드에서 기우는 한계',15,55,1,'°'],['rate','수동 모드 회전 속도','',200,900,20,'°/초']],
  view:[['quality','화질','자동은 기기 속도에 맞춰 조절합니다',[['auto','자동'],['high','높음'],['mid','보통'],['low','낮음']]],['fov','시야각','가로 화면에 적용',60,110,1,'°'],['camTilt','1인칭 카메라 각도','수동 모드에서 카메라를 위로 든 각도',0,45,1,'°']],
  snd:[['sound','전체 소리','',[[true,'켬'],[false,'끔']]],['vNat','자연 소리','바람 · 나뭇잎 · 개울 · 새',0,100,5],['vMot','모터 소리','',0,100,5],['vFx','효과음','통과 · 충돌 · 안내음',0,100,5]],
  etc:[]};
var setTabId='ctl';
function applyCfg(k){
  if(!k||k==='rc'){S.rc=cfg.rc;refreshBar();}
  if(!k||k==='quality')setQuality();
  if(!k||k==='fov')resize();
  SND.vol.on=cfg.sound;SND.vol.fx=cfg.vFx/100;SND.vol.nature=cfg.vNat/100;SND.vol.motor=cfg.vMot/100;if(cfg.sound&&S.phase!=='boot')SND.init();
}
function buildSettings(){
  all('#setTabs button',function(b){var on=b.getAttribute('data-s')===setTabId;b.classList.toggle('on',on);b.onclick=function(){setTabId=b.getAttribute('data-s');buildSettings();};});
  show('bDef',setTabId!=='etc');
  var h='';SETS[setTabId].forEach(function(p){var k=p[0],seg=Array.isArray(p[3]);
    h+='<div class="srow"><label'+(seg?'':' for="in_'+k+'"')+'>'+p[1]+'</label><output id="sv_'+k+'">'+(seg?'':cfg[k]+(p[6]||''))+'</output>'+(p[2]?'<small>'+p[2]+'</small>':'')+
      (seg?'<div class="seg" data-k="'+k+'">'+p[3].map(function(o,i){return '<button data-i="'+i+'" class="'+(cfg[k]===o[0]?'on':'')+'">'+o[1]+'</button>';}).join('')+'</div>':'<input type="range" id="in_'+k+'" data-k="'+k+'" min="'+p[3]+'" max="'+p[4]+'" step="'+p[5]+'" value="'+cfg[k]+'">')+'</div>';});
  if(setTabId==='etc')h='<div class="srow"><label for="nmIn">순위표 닉네임</label><output></output><input type="text" id="nmIn" maxlength="12" placeholder="12자 이내" style="grid-column:1/-1"></div>'+
    '<div class="srow"><label>인터넷 없이 쓰기</label><output></output><small>한 번 접속하면 저절로 저장되어 인터넷 없이도 열립니다(순위표 제외). 단추가 꺼져 있으면 브라우저 메뉴의 "홈 화면에 추가"를 쓰세요.</small><button id="bInst" class="sub" style="grid-column:1/-1"'+(instEv?'':' disabled')+'>앱으로 설치</button></div>'+
    '<div class="keys"><b>W S A D</b><span>스로틀 · 회전</span><b>방향키</b><span>앞뒤 · 좌우</span><b>C</b><span>시점 바꾸기</span><b>M</b><span>비행 모드 바꾸기</span><b>R</b><span>처음부터 다시</span><b>Esc</b><span>일시정지</span><b>GPS</b><span>스틱을 놓으면 멈춰 섭니다</span><b>자세</b><span>수평만 잡아 줍니다</span><b>수동</b><span>아무것도 도와주지 않습니다</span></div><small>USB 조종기와 게임패드는 연결하면 저절로 인식합니다. 그림 · 소리 출처는 CREDITS.md 에 있습니다.</small>';
  $('setRows').innerHTML=h;
  all('#setRows input[type=range]',function(el){el.oninput=function(){var k=el.getAttribute('data-k'),p=SETS[setTabId].filter(function(q){return q[0]===k;})[0];cfg[k]=parseFloat(el.value);$('sv_'+k).textContent=el.value+(p[6]||'');applyCfg(k);};el.onchange=saveAll;});
  all('#setRows .seg button',function(b){b.onclick=function(){var k=b.parentNode.getAttribute('data-k'),p=SETS[setTabId].filter(function(q){return q[0]===k;})[0];cfg[k]=p[3][+b.getAttribute('data-i')][0];applyCfg(k);saveAll();buildSettings();};});
  if($('nmIn')){$('nmIn').value=SAVE.name;$('nmIn').onchange=function(){SAVE.name=this.value.trim().slice(0,12);saveAll();};$('bInst').onclick=function(){if(instEv){try{instEv.prompt();}catch(e){}instEv=null;this.disabled=true;}};}
}
function openSet(){buildSettings();veil('set',true);}
function closeSet(){saveAll();veil('set',false);refreshMenu();}
$('bSet').onclick=openSet;$('bSetClose').onclick=closeSet;
$('bDef').onclick=function(){SETS[setTabId].forEach(function(p){cfg[p[0]]=CFG0[p[0]];});applyCfg();saveAll();buildSettings();};
/* 화질: 자동이면 느릴 때 해상도 → 단계 순서로 낮춘다 */
var autoQ='',fpsT=0,fpsN=0,slow=0;
function setQuality(){var q=cfg.quality;if(q==='auto'){if(!autoQ)autoQ=TOUCH?'mid':'high';q=autoQ;}GX.scale(1);GX.quality(q);fpsT=fpsN=slow=0;}
function watchFps(ms){if(cfg.quality!=='auto'||TEST||ms>250)return;fpsT+=ms;if(++fpsN<90)return;var a=fpsT/fpsN;fpsT=fpsN=0;
  if(a>27){if(++slow<2)return;slow=0;if(GX.scale()>.72)GX.scale(GX.scale()-.15);else if(autoQ!=='low'){autoQ=autoQ==='high'?'mid':'low';setQuality();}}else slow=0;}

function say(){} // 음성 출력은 쓰지 않음(화면 안내만)

/* ---------- 소리 ---------- */
function beep(f,d){SND.beep(f,d);}
function noise(){SND.crash();}
var sndS={};
function audioTick(dt){
  var p=S.phase==='menu'?cam.position:S.pos,x0=GX.riverx(p.z),dx=x0-p.x,h=Math.max(0,p.y-(isFree()?Math.max(GX.ground(p.x,p.z),GX.WATER):0)),rgt=Math.cos(S.yaw);
  sndS.fly=S.phase==='play'&&S.crashed<=0&&!(S.grounded&&S.thr01<.02);sndS.paused=paused;sndS.tunnel=S.game==='tunnel'&&S.phase!=='menu';sndS.thr=S.thr01;sndS.pitch=D.pitch;sndS.speed=S.vel.length();sndS.alt=h;
  sndS.wind=windV.length();sndS.streamD=Math.hypot(GX.waterDist(p.x,p.z),h);var ev=GX.envNow();sndS.rain=ev.rain;sndS.snow=ev.snow;sndS.quiet=SAVE.env.sea==='winter'&&isFree()?.35:1;sndS.streamPan=clamp((dx>0?1:-1)*rgt,-1,1);sndS.tree=GX.canopy(p);SND.tick(dt,sndS);
}

/* ---------- 물리 ---------- */
var up=new THREE.Vector3(),tq=new THREE.Quaternion(),dq=new THREE.Quaternion(),eu=new THREE.Euler(),
    acc=new THREE.Vector3(),rel=new THREE.Vector3(),prevPos=new THREE.Vector3(),tmp=new THREE.Vector3();
function expo(v){return v*((1-cfg.expo)+cfg.expo*v*v);}
function wrap(a){while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a;}
function crash(msg,wet){if(wet)SND.splash();else noise();if(navigator.vibrate&&TOUCH)try{navigator.vibrate(60);}catch(_){}S.crashed=1;S.vel.set(0,0,0);toast(msg||'충돌!',1);}
function afterCrash(){
  if(S.game==='race'){
    var n=R.gates.length;
    if(R.idx===0){placeDrone(0,.12,0,0,true);return;}
    var g=R.gates[(R.idx-1)%n],nx=R.gates[R.idx%n].pos;
    placeDrone(g.pos.x,.12,g.pos.z,Math.atan2(-(nx.x-g.pos.x),-(nx.z-g.pos.z)),true);
  }else restart();
}
function tunnelOver(){
  var key=T.auto?'auto':'manual',d=T.dist,nb=!SAVE.tunnel[key]||d>SAVE.tunnel[key];
  if(nb){SAVE.tunnel[key]=d;saveAll();}
  noise();showResult('터널 비행 거리<b>'+Math.round(d)+' m</b>'+(nb?'<span class="nb">최고 기록</span>':'최고 '+Math.round(SAVE.tunnel[key])+' m'),'tunnel_'+key,d,nb);
}

function stepAuto(dt){
  var v=Math.min(8+T.dist*.02,28);
  var hx=clamp(IN.roll+IN.yaw,-1,1),hy=clamp(IN.thr+IN.pitch,-1,1),f=1-Math.exp(-7*dt);
  S.vel.x+=(hx*10-S.vel.x)*f;S.vel.y+=(hy*9-S.vel.y)*f;S.vel.z=-v;
  S.pos.addScaledVector(S.vel,dt);S.yaw=0;S.thr01=.5;
  eu.set(S.vel.y*.02,0,-S.vel.x*.045,'YXZ');S.q.setFromEuler(eu);
}
function stepPhys(dt){
  if(S.mode==='acro'){
    var r=cfg.rate*D.rate*DEG,yr=r*.6;
    if(!S.grounded){eu.set(-expo(IN.pitch)*r*dt,-expo(IN.yaw)*yr*dt,-expo(IN.roll)*r*dt,'XYZ');dq.setFromEuler(eu);S.q.multiply(dq).normalize();}
    eu.setFromQuaternion(S.q,'YXZ');S.yaw=eu.y;
  }else{
    var mt=Math.min(cfg.tilt*D.tilt,75)*(S.mode==='alt'?.7:1)*DEG,pc=expo(IN.pitch),rc=expo(IN.roll);
    S.yaw-=expo(IN.yaw)*D.yaw*DEG*dt;
    if(S.mode==='alt'&&!S.grounded){ // GPS 모드: 스틱을 놓으면 속도를 줄여 제자리에 선다
      var sy=Math.sin(S.yaw),cy=Math.cos(S.yaw),vf=-S.vel.x*sy-S.vel.z*cy,vr=S.vel.x*cy-S.vel.z*sy;
      if(Math.abs(IN.pitch)<.08)pc=clamp(-vf*.3,-1,1);
      if(Math.abs(IN.roll)<.08)rc=clamp(-vr*.3,-1,1);
    }
    eu.set(S.grounded?0:-pc*mt,S.yaw,S.grounded?0:-rc*mt,'YXZ');
    tq.setFromEuler(eu);S.q.slerp(tq,1-Math.exp(-D.resp*dt));
  }
  up.set(0,1,0).applyQuaternion(S.q);
  var aT;
  if(S.mode==='alt'){
    var aM=Math.max(1.6,D.twrA*.9)*G;
    aT=clamp((G+(IN.thr*D.climb-S.vel.y)*4)/Math.max(up.y,.5),0,aM);
    if(S.grounded&&IN.thr<=0.05)aT=0;
    S.thr01=aT/aM;
  }else{S.thr01=(IN.thr+1)/2;aT=S.thr01*(S.mode==='angle'?D.twrA:D.twrR)*G;}
  var wm=S.game==='tunnel'?0:(ST?(ST.wind||0):Math.max(S.wind?1:0,GX.envWind()));
  if(wm){windPh+=dt;
    windV.set(2.2+1.6*Math.sin(windPh*.31)+.9*Math.sin(windPh*1.7),0,1.2*Math.sin(windPh*.23+1)+.8*Math.sin(windPh*1.3)).multiplyScalar(wm);
  }else windV.set(0,0,0);
  rel.copy(S.vel).sub(windV);
  acc.copy(up).multiplyScalar(aT);acc.y-=G;
  acc.addScaledVector(rel,-(D.k+0.012*rel.length()));
  if(S.grounded){if(acc.y>0.2)S.grounded=false;else{S.vel.set(0,0,0);return;}}
  S.vel.addScaledVector(acc,dt);S.pos.addScaledVector(S.vel,dt);
  if(S.pos.y>GX.ground(S.pos.x,S.pos.z)+1)S.airborne=true;
  if(S.game==='tunnel')return;
  var gh=GX.ground(S.pos.x,S.pos.z);
  if(gh<GX.WATER&&S.pos.y<GX.WATER+.1){S.pos.y=GX.WATER+.1;crash('물에 빠졌습니다',true);return;}
  if(GX.treeHit(S.pos,D.rad)){crash('나무에 부딪혔습니다');return;}
  if(GX.boxHit(S.pos,D.rad)){crash('시설물에 부딪혔습니다');return;}
  if(S.pos.y<=gh+.12){
    var hs=Math.hypot(S.vel.x,S.vel.z);
    if(S.vel.y<-5||up.y<.55||hs>7){S.pos.y=gh+.12;crash('충돌!');return;}
    S.pos.y=gh+.12;if(S.vel.y<0)S.vel.y=0;
    var f=Math.exp(-6*dt);S.vel.x*=f;S.vel.z*=f;
    if(aT*up.y<=G&&hs<.6){
      S.grounded=true;S.vel.set(0,0,0);eu.set(0,S.yaw,0,'YXZ');S.q.setFromEuler(eu);
      if(S.airborne){S.airborne=false;onLanded();}
    }
  }
  if(!ST&&S.game==='practice'){ // 자유 비행: 구역 끝에서는 추락하지 않고 멈춘다(지오펜스)
    var e=0;['x','z'].forEach(function(a){if(Math.abs(S.pos[a])>FL){S.pos[a]=clamp(S.pos[a],-FL,FL);S.vel[a]*=.2;e=1;}});if(S.pos.y>520){S.pos.y=520;if(S.vel.y>0)S.vel.y=0;e=2;}
    if(e&&toastT<=0)toast(e===2?'더 높이 올라갈 수 없습니다':'비행 구역 끝입니다. 방향을 돌리세요',1.4);return;}
  if(Math.abs(S.pos.x)>230||Math.abs(S.pos.z)>230||S.pos.y>150)crash('비행 구역 이탈');
}
function step(dt){
  if(S.crashed>0){S.crashed-=dt;if(S.crashed<=0)afterCrash();return;}
  prevPos.copy(S.pos);
  if(isAuto())stepAuto(dt);else stepPhys(dt);
  if(S.crashed>0)return;
  if(ST&&ST.maxAlt&&S.pos.y>ST.maxAlt){stageFail('고도 제한 초과');return;}
  if(S.game==='tunnel'){
    T.dist=Math.max(T.dist,-S.pos.z);updateTunnel();
    if(tunnelHit(S.pos))tunnelOver();
  }else if(S.game==='race')raceStep();
  else practiceStep(dt);
}

/* ---------- 모드별 진행 ---------- */
function stageClear(extra){
  var n=ST.n;if(n>SAVE.stage){SAVE.stage=n;saveAll();}
  say(n+'단계 통과');showResult(n+'단계 · '+ST.name+'<b>통과</b>'+extra);
  if(n<STAGES.length){resNext=n+1;$('bAgain').textContent=(n+1)+'단계로';}
}
function stageFail(msg){noise();say('실패. '+msg);showResult(ST.n+'단계 · '+ST.name+'<b class="t bad">'+msg+'</b>다시 해 보세요');}
function lessonDone(){
  L.done=true;beep(1320,.25);mark.visible=mark2.visible=false;
  if(ST&&ST.n)stageClear(L.t.toFixed(1)+'초');
  else if(ST&&ST.tut){say('조작 연습을 마쳤습니다');{showResult('<b class="t">조작 연습 완료</b>이제 1단계로 가 보세요');resNext=Math.min(SAVE.stage+1,30);$('bAgain').textContent=resNext+'단계로';}}
}
function onLanded(){
  var les=cur();if(S.game!=='practice'||L.done)return;
  if(!(les.land||L.landing)){if(les===FREE){var hd=Math.hypot(S.pos.x,S.pos.z);if(hd<6)toast('착륙장 중심에서 '+hd.toFixed(2)+' m',1.6);}return;}
  var d=Math.hypot(S.pos.x-landPad.position.x,S.pos.z-landPad.position.z);
  if(d>1.5){toast('오차 '+d.toFixed(1)+' m · 1.5 m 안에 착륙하세요',1.8);return;}
  if(L.landing){lessonDone();return;}
  L.landOk++;beep(880,.1);
  if(L.landOk>=les.land.count){lessonDone();return;}
  toast('착륙 성공 · 오차 '+d.toFixed(2)+' m',1.8);if(!les.land.moving)placePad();
}
/* 조작 연습(음성 안내) 단계 */
function sName(k){return (S.rc===2?{thr:'왼쪽',pit:'오른쪽'}:{thr:'오른쪽',pit:'왼쪽'})[k];}
function tFwd(){var dx=S.pos.x-L.tp.x,dz=S.pos.z-L.tp.z;return -dx*Math.sin(S.yaw)-dz*Math.cos(S.yaw);}
function tSide(){var dx=S.pos.x-L.tp.x,dz=S.pos.z-L.tp.z;return dx*Math.cos(S.yaw)-dz*Math.sin(S.yaw);}
var TSTEPS=[
  {t:function(){return sName('thr')+' 스틱을 위로 올려 이륙하세요';},ok:function(){return S.pos.y>2.5;}},
  {t:function(){return '스틱에서 손을 떼면 제자리에 멈춥니다. 3초간 손을 떼세요';},ok:function(dt){
    var idle=!S.grounded&&Math.abs(IN.thr)+Math.abs(IN.yaw)+Math.abs(IN.pitch)+Math.abs(IN.roll)<.1;L.tacc=idle?L.tacc+dt:0;return L.tacc>=3;}},
  {t:function(){return sName('pit')+' 스틱을 위로 밀어 앞으로 가세요';},ok:function(){return tFwd()>5;}},
  {t:function(){return sName('pit')+' 스틱을 아래로 당겨 뒤로 가세요';},ok:function(){return tFwd()<-5;}},
  {t:function(){return '오른쪽 스틱을 좌우로 밀어 옆으로 가세요';},ok:function(){return Math.abs(tSide())>5;}},
  {t:function(){return '왼쪽 스틱을 좌우로 밀어 제자리에서 도세요';},ok:function(){L.tacc+=Math.abs(wrap(S.yaw-L.lastYaw));return L.tacc>=Math.PI/2;}},
  {t:function(){return sName('thr')+' 스틱을 아래로 내려 착륙하세요';},ok:function(){return S.grounded&&L.tair;}}
];
function tutStep(dt){
  if(S.pos.y>1)L.tair=true;
  var ok=TSTEPS[L.wp].ok(dt);L.lastYaw=S.yaw;
  if(!ok)return;
  beep(880,.1);L.tacc=0;L.tp.copy(S.pos);
  if(L.wp+1>=TSTEPS.length)lessonDone();else{L.wp++;say(TSTEPS[L.wp].t());}
}
function wpsDone(les){
  if(les.landHome||les.landMoving){L.landing=true;mark.visible=mark2.visible=false;landPad.visible=true;
    if(les.landHome)landPad.position.set(0,0,0);else movePad();say('패드에 착륙하세요');toast('패드에 착륙하세요',1.5);}
  else lessonDone();
}
function practiceStep(dt){
  var les=cur();if(L.done)return;
  if(!S.grounded)L.t+=dt;
  if(les.tut){tutStep(dt);return;}
  if(les.limit&&L.t>les.limit){stageFail('시간 초과');return;}
  if((les.land&&les.land.moving)||(L.landing&&les.landMoving)){L.padT+=dt;movePad();}
  if(!les.wps||L.landing)return;
  var w=les.wps[L.wp],nx=les.wps[L.wp+1];
  mark.position.copy(w.p);mark.scale.setScalar(w.r);mark.userData.fit();mark2.visible=!!nx;if(nx){mark2.position.copy(nx.p);mark2.userData.fit();}
  var inside=S.pos.distanceTo(w.p)<w.r;
  if(inside&&w.yaw!==undefined)inside=Math.abs(wrap(S.yaw-w.yaw))<30*DEG;
  mark.material.color.setHex(inside?0x3dff9a:0xffa520);
  if(les.spin){
    var d=wrap(S.yaw-L.lastYaw);L.lastYaw=S.yaw;
    if(!inside){L.spinAcc=0;return;}
    L.spinAcc+=d;
    if(L.spinStage===0){if(L.spinAcc<0)L.spinAcc=0;
      if(L.spinAcc>=2*Math.PI){L.spinStage=1;L.spinAcc=0;beep(880,.12);toast('좌회전 완료 → 우회전',1.2);}}
    else{if(L.spinAcc>0)L.spinAcc=0;if(L.spinAcc<=-2*Math.PI)lessonDone();}
    return;
  }
  if(!inside){L.holdT=0;return;}
  L.holdT+=dt;
  if(L.holdT>=(w.hold||0)){L.holdT=0;beep(880,.1);if(L.wp+1>=les.wps.length)wpsDone(les);else L.wp++;}
}
function pbar(v){return '<span class="bar"><i style="width:'+Math.round(clamp(v,0,1)*100)+'%"></i></span>';}
function lessonStatus(les){
  if(les.tut)return TSTEPS[L.wp].t()+pbar(L.wp/TSTEPS.length);
  var lim=les.limit?' · 남은 시간 <b>'+Math.max(0,Math.ceil(les.limit-L.t))+'초</b>':'';
  if(L.landing)return (les.landMoving?'움직이는 ':'')+'착륙장에 내리세요'+lim;
  if(les.land)return les.desc+' <b>'+L.landOk+' / '+les.land.count+'</b>';
  if(!les.wps)return '';
  if(les.spin){var dg=Math.min(360,Math.round(Math.abs(L.spinAcc)/DEG));return (L.spinStage?'오른쪽으로 ':'왼쪽으로 ')+'한 바퀴 <b>'+dg+'°</b>'+pbar(dg/360);}
  var w=les.wps[L.wp];
  return les.desc+(les.wps.length>1?' · <b>'+(L.wp+1)+' / '+les.wps.length+'</b>':'')+lim+(w.hold?pbar(L.holdT/w.hold):'');
}
function raceStep(){
  var n=R.gates.length,g=R.gates[R.idx%n];
  if(R.move)for(var gi=0;gi<n;gi++){var mg=R.gates[gi];mg.pos.y=mg.by+Math.sin(R.t*1.2+gi*1.3)*1.6;mg.mesh.position.y=mg.pos.y;}
  var a=tmp.copy(prevPos).sub(g.pos).dot(g.n),b=tmp.copy(S.pos).sub(g.pos).dot(g.n);
  if((a<0)===(b<0))return;
  tmp.copy(prevPos).lerp(S.pos,a/(a-b));var d=tmp.distanceTo(g.pos);
  if(R.hit){if(d>R.r-D.rad-.05&&d<R.r+D.rad+.2){crash('게이트 충돌!');return;}if(d>=R.r)return;}
  else if(d>=R.r)return;
  R.idx++;beep(880,.08);
  if(R.idx%n===0){
    var lt=R.t-R.lapStart;R.laps.push(lt);R.lapStart=R.t;
    if(R.idx>=n*R.nlaps){raceFinish();return;}
    toast('랩 '+R.laps.length+' · '+fmt(lt),1.4);
  }
  colorGates();
}
function raceFinish(){
  if(ST){stageClear(fmt(R.t));return;}
  var c=R.course,nb=!SAVE.race[c]||R.t<SAVE.race[c],h='완주 · '+COURSES[c].name+'<b>'+fmt(R.t)+'</b>';
  for(var i=0;i<R.laps.length;i++)h+=(i?'  /  ':'')+(i+1)+'바퀴 '+fmt(R.laps[i]);
  if(nb){SAVE.race[c]=R.t;saveAll();saveGhost(c,R.rec);h+='<br><span class="nb">최고 기록</span>';}else h+='<br>최고 '+fmt(SAVE.race[c]);
  showResult(h,'race_'+c,R.t,nb);
}
function target(){
  if(S.game==='race')return R.gates[R.idx%R.gates.length].pos;
  if(S.game==='practice'){var les=cur();if(les.land||L.landing)return landPad.position;if(les.wps&&!L.done)return mark.position;if(les===FREE&&Math.hypot(S.pos.x-HOME.x,S.pos.z-HOME.z)>45)return HOME;}
  return null;
}

/* ---------- 화면 갱신 ---------- */
var X2=new THREE.Vector3(),look=new THREE.Vector3(),camTilt=new THREE.Quaternion(),X1=new THREE.Vector3(1,0,0);
var orb=0,spin=0,hudT=0,lastSt='';
function setT(id,v){var e=$(id);if(e._v!==v){e._v=v;e.textContent=v;}}
function render(dt,rdt){
  var tun=S.game==='tunnel'&&S.phase!=='menu',menu=S.phase==='menu',gh=GX.ground(S.pos.x,S.pos.z);
  drone.position.copy(S.pos);drone.quaternion.copy(S.q);drone.visible=!S.fpv||menu;
  var on=menu?1:S.crashed>0||(S.phase!=='play'&&S.phase!=='count')?0:S.grounded?(S.thr01>.02?.8:.32):1;spin+=(on-spin)*Math.min(1,rdt*3);
  for(var i=0;i<props.length;i++){props[i].rotation.y+=spin*(menu?9:41)*rdt*(i%2?1:-1);var dc=props[i].userData.disc;dc.visible=!menu&&spin>.25;dc.material.opacity=clamp((spin-.25)*1.6,0,1);}
  shadow.visible=!tun;if(!tun){var gy=Math.max(gh,GX.WATER);shadow.position.set(S.pos.x,gy+(Math.hypot(S.pos.x,S.pos.z)<1.6?.045:.03),S.pos.z);var al=S.pos.y-gy;
    var ss=clamp(1+al*.08,1,3)*D.m.span/.7;shadow.scale.set(ss,ss,1);shadow.material.opacity=menu?.22:clamp(.55-al*.02,.14,.55);}
  if(menu){ // 처음 화면: 고른 기체를 천천히 돌아 본다
    orb+=rdt*.16;var wd=innerWidth>innerHeight,ds=D.m.span*(wd?1.18:1.5)+.2,oa=.62+Math.sin(orb)*.5,ey=.10+D.m.span*.42;
    cam.position.set(Math.sin(oa)*-ds,ey+.1,-Math.cos(oa)*ds);
    look.set(0,.02+D.m.span*(wd?.02:.05),0);cam.up.set(0,1,0);cam.lookAt(look);
    X2.set(1,0,0).applyQuaternion(cam.quaternion);if(wd)cam.position.addScaledVector(X2,-ds*.40);cam.position.y-=0;if(!wd)cam.rotateX(-.52);else cam.rotateX(-.10);
  }else if(S.fpv){
    cam.position.copy(S.pos).addScaledVector(up.set(0,1,0).applyQuaternion(S.q),.08);
    var ct=(S.mode==='acro'&&!isAuto()?cfg.camTilt:8);camTilt.setFromAxisAngle(X1,ct*DEG);
    cam.quaternion.copy(S.q).multiply(camTilt);
  }else{
    var fx=-Math.sin(S.yaw),fz=-Math.cos(S.yaw),back=(tun?4:5)*clamp(D.m.span/.75,.6,1.9);
    tmp.set(S.pos.x-fx*back,S.pos.y+(tun?1.1:2.1)*back/(tun?4:5),S.pos.z-fz*back);
    camPos.lerp(tmp,1-Math.exp(-(tun?9:5)*dt));
    if(tun){camPos.x=clamp(camPos.x,-TW+.6,TW-.6);camPos.y=clamp(camPos.y,.4,TH-.6);}else camPos.y=Math.max(camPos.y,Math.max(GX.ground(camPos.x,camPos.z),GX.WATER)+.4);
    cam.position.copy(camPos);look.copy(S.pos);look.y+=.4;cam.up.set(0,1,0);cam.lookAt(look);
  }
  if(S.game==='race'&&S.phase==='play'&&R.ghost){
    var gi=R.t/.05,i0=Math.floor(gi),gg=R.ghost;
    if((i0+1)*4+3<gg.length){var f=gi-i0,o=i0*4;ghost.visible=true;
      ghost.position.set(lerp(gg[o],gg[o+4],f),lerp(gg[o+1],gg[o+5],f),lerp(gg[o+2],gg[o+6],f));ghost.rotation.y=gg[o+3];
    }else ghost.visible=false;
  }
  if(isFree()){envStep(dt);WILD.update(dt,S.pos,cam);if(fence)fence.update(S.pos,performance.now());}
  GX.render(rdt,menu?look:S.pos,windV);
  audioTick(rdt);
  if(menu)return;
  var hz=$('hz');
  if(S.fpv){hz.style.display='block';eu.setFromQuaternion(S.q,'YXZ');
    hz.firstChild.style.transform='rotate('+eu.z+'rad) translateY('+((eu.x/DEG+ct)*window.innerHeight/cam.fov)+'px)';
  }else hz.style.display='none';
  stL.draw();stR.draw();
  var tg=target(),ar=$('arrow');
  if(tg&&S.phase!=='result'){ar.style.display='flex';
    var dx=tg.x-S.pos.x,dz=tg.z-S.pos.z;
    var lf=dx*(-Math.sin(S.yaw))+dz*(-Math.cos(S.yaw)),lx=dx*Math.cos(S.yaw)+dz*(-Math.sin(S.yaw));
    ar.firstChild.style.transform='rotate('+Math.atan2(lx,lf)+'rad)';setT('arD',(tg===HOME?'출발점 ':'')+Math.round(Math.hypot(dx,tg.y-S.pos.y,dz))+' m');
  }else ar.style.display='none';
  if(toastT>0){toastT-=rdt;if(toastT<=0)$('toast').style.display='none';}
  hudT-=rdt;if(hudT>0)return;hudT=.066;
  var fr=isFree();setT('hAlt',Math.max(0,S.pos.y-(tun?0:.12)-(fr?Math.max(gh,GX.WATER):0)).toFixed(1));setT('hAltL',fr?'땅에서 m':'고도 m');if(fr)drawMap();setT('hSpd',String(Math.round(S.vel.length()*3.6)));setT('hThr',String(Math.round(S.thr01*100)));$('hThrB').style.width=Math.round(S.thr01*100)+'%';
  if(kbUsed)KB.forEach(function(k){k[0].classList.toggle('on',!!keys[k[1]]);});
  var st='';
  if(S.game==='race'){var n=R.gates.length;
    st='<span class="h">'+R.t.toFixed(1)+'초'+(ST&&ST.limit?' <b>/ '+ST.limit+'초</b>':'')+'</span>'+R.label+(R.nlaps>1?' · '+Math.min(Math.floor(R.idx/n)+1,R.nlaps)+' / '+R.nlaps+'바퀴':'')+' · 게이트 <b>'+(R.idx%n+1)+' / '+n+'</b>'+(!ST&&SAVE.race[R.course]?' · 최고 '+fmt(SAVE.race[R.course]):'');}
  else if(tun){var key=T.auto?'auto':'manual';
    st='<span class="h">'+Math.round(T.dist)+' m</span>'+(T.auto?'자동 전진':'완전 수동')+(SAVE.tunnel[key]?' · 최고 '+Math.round(SAVE.tunnel[key])+' m':'');}
  else{var les=cur();st='<span class="h">'+(les.n?les.n+'단계 ':'')+les.name+'</span>'+lessonStatus(les);if(les===FREE&&FL-Math.max(Math.abs(S.pos.x),Math.abs(S.pos.z))<60)st+='<b style="color:#ff5a4d">비행 제한 구역 경계</b><br>';if(les===FREE)st+=SEAS.filter(function(a){return a[0]===SAVE.env.sea;})[0][1]+' · '+WNAME[wNow]+(windV.lengthSq()>0?' · ':'');}
  if(!tun&&windV.lengthSq()>0)st+=(les===FREE?'':'<br>')+'바람 '+windV.length().toFixed(1)+' m/s';
  if(st!==lastSt){lastSt=st;$('status').innerHTML=st;}
}

/* ---------- 루프 ---------- */
var last=performance.now(),lastCount=0,paused=false;
function loop(now){
  requestAnimationFrame(loop);
  var ms=now-last,dt=Math.min(ms/1000,.05),rdt=dt;last=now;watchFps(ms);
  if(paused)dt=0;
  if(S.phase==='count'&&!paused){
    S.count-=dt;
    var c1=Math.ceil(S.count);if(c1!==lastCount){lastCount=c1;beep(c1>0?440:880,c1>0?.1:.3);}
    if(S.count<=0){S.phase='play';toast('출발!',.7);}
    else toast(String(c1),.3,true);
  }
  if(S.phase==='play'&&!paused){
    readInput(dt);
    if(S.game==='race'&&ST&&ST.limit&&R.t>ST.limit)stageFail('시간 초과');
    if(S.phase==='play'&&S.game==='race'){R.t+=dt;R.recAcc+=dt;
      while(R.recAcc>=.05){R.recAcc-=.05;R.rec.push(S.pos.x,S.pos.y,S.pos.z,S.yaw);}}
    var n=2,h=dt/n;for(var i=0;i<n&&S.phase==='play';i++)step(h);
  }
  render(dt,paused?0:rdt);
}
/* ---------- 불러오기와 시작 ---------- */
var KB=[];[['zL',['w','s','a','d']],['zR',['arrowup','arrowdown','arrowleft','arrowright']]].forEach(function(z){['u','d','l','r'].forEach(function(c,i){KB.push([$(z[0]).querySelector('kbd.'+c),z[1][i]]);});});
if(!TOUCH)document.body.classList.add('kb');
var VER='?v=20261225b';
function script(u){u+=VER;return new Promise(function(ok,no){var e=document.createElement('script');e.src=u;e.onload=ok;e.onerror=function(){no(new Error(u));};document.body.appendChild(e);});}
function prog(p,t){$('ldB').style.width=p+'%';if(t)$('ldT').textContent=t;}
var fontOk=document.fonts&&document.fonts.load?document.fonts.load('800 20px DS').catch(function(){}):Promise.resolve();
script('assets/pack-world.js').then(function(){prog(35);return script('assets/pack-sky.js');}).then(function(){prog(48,'나무를 심는 중');return script('assets/pack-trees.js');}).then(function(){prog(68,'산과 호수를 만드는 중');return script('assets/pack-wide.js');}).then(function(){prog(84,'기체를 꺼내는 중');return fontOk;}).then(function(){return GX.build();}).then(function(){
  WILD.init(GX,GX.wildBuf);WILD.seen=function(k,ko){if(SAVE.seen[k])return;SAVE.seen[k]=1;saveAll();if(toastT<=0||true)toast('처음 만난 동물: '+ko,2);beep(1040,.08);};GX.onBolt=function(far){setTimeout(function(){if(isFree()&&!paused)SND.thunder(far);},300+far*3200);};
  prog(96);buildDrone();buildMarks();applyCfg();resize();placeDrone(0,.12,0,0,true);resetLesson();refreshBar();showMenu();prog(100);
  requestAnimationFrame(function(t){last=t;loop(t);$('load').classList.add('off');window.DS_READY=true;});
  script('assets/pack-sound.js').then(function(){SND.take(window.PKS);}).catch(function(){});
}).catch(function(e){$('ldT').textContent='불러오지 못한 파일이 있습니다. 새로고침해 주세요. ('+e.message+')';if(window.console)console.error(e);});
if(TEST)window.DS={S:S,L:L,R:R,T:T,IN:IN,D:function(){return D;},STAGES:STAGES,startStage:startStage,startGame:startGame,step:step,render:render,setDrone:setDrone,SAVE:SAVE,cfg:cfg,applyCfg:applyCfg,showMenu:showMenu,placeDrone:placeDrone,target:target,keys:keys,setPause:setPause,readInput:readInput,refreshMenu:refreshMenu,camPos:camPos,HOME:HOME,setEnv:setEnv,ph:function(p){S.phase=p;},stop:function(){loop=function(){};},setST:function(v){ST=v;},setStick:function(a,b,c,d){stL.x=a;stL.y=b;stR.x=c;stR.y=d;}};
/* ---------- 오프라인(PWA) ---------- */
var instEv=null;
window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();instEv=e;if($('bInst'))$('bInst').disabled=false;});
try{if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(function(){});}catch(e){}
})();