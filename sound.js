/* 소리(sound): 실제 녹음(CC0)으로 만든 바람·나뭇잎·개울·새소리 + 모터음 + 효과음.
   자연음은 드론의 높이·속도·위치에 따라 달라진다. */
(function(){
'use strict';
var A={},c=null,B={},N={},M=null,ready=false,birdT=3,muteAll=false;window.SND=A;
A.vol={fx:.8,nature:.7,motor:.6,on:true};
function cl(v,a,b){return v<a?a:v>b?b:v;}
function gain(v,to){var g=c.createGain();g.gain.value=v;g.connect(to);return g;}
A.init=function(){
  try{
    if(!c){var C=window.AudioContext||window.webkitAudioContext;if(!C)return;c=new C();
      N.comp=c.createDynamicsCompressor();N.comp.threshold.value=-14;N.comp.connect(c.destination);
      N.master=gain(1,N.comp);N.fx=gain(0,N.master);N.nat=gain(0,N.master);N.mot=gain(0,N.master);
      motor();decode();}
    if(c.state==='suspended')c.resume();
  }catch(e){c=null;}
};
var RAW=null;A.take=function(o){RAW=o;if(c)decode();};
function decode(){
  if(!RAW||ready)return;var ks=Object.keys(RAW),left=ks.length;ready=true;
  ks.forEach(function(k){var s=atob(RAW[k].split(',')[1]),a=new Uint8Array(s.length);for(var i=0;i<s.length;i++)a[i]=s.charCodeAt(i);
    c.decodeAudioData(a.buffer,function(b){B[k]=b;if(!--left)start();},function(){if(!--left)start();});});RAW=null;
}
function loop(k,to,rate){if(!B[k])return null;var s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain(),p=c.createStereoPanner?c.createStereoPanner():null;
  s.buffer=B[k];s.loop=true;s.loopStart=.25;s.loopEnd=B[k].duration-.25;s.playbackRate.value=rate||1;f.type='lowpass';f.frequency.value=16000;g.gain.value=0;s.connect(f);f.connect(g);if(p){g.connect(p);p.connect(to);}else g.connect(to);
  s.start(0,.25+Math.random()*(B[k].duration-1));return {s:s,g:g.gain,f:f.frequency,p:p?p.pan:null};}
function start(){N.wind=loop('wind',N.nat,1);N.leaves=loop('leaves',N.nat,1);N.stream=loop('stream',N.nat,1);N.rush=loop('wind',N.mot,1.9);N.rain=loop('rain',N.nat,1);}
/* 모터: 프로펠러 4개가 조금씩 다른 높이로 돌며 맥놀이를 만든다 */
function motor(){
  var lp=c.createBiquadFilter(),g=gain(0,N.mot);lp.type='lowpass';lp.frequency.value=900;lp.Q.value=.6;lp.connect(g);M={o:[],lp:lp,g:g.gain};
  var re=new Float32Array([0,.0,.0,.0,.0,.0,.0,.0,.0]),im=new Float32Array([0,1,.62,.30,.34,.12,.14,.05,.06]),w=c.createPeriodicWave(re,im);
  [1,1.013,.991,1.021].forEach(function(d,i){var o=c.createOscillator(),q=gain(.25,lp);o.setPeriodicWave(w);o.start();M.o.push({o:o,d:d});});
}
function hit(k,v,rate,pan,to,cut){if(!c||!B[k]||!A.vol.on)return;var s=c.createBufferSource(),g=c.createGain(),f=c.createBiquadFilter(),p=c.createStereoPanner?c.createStereoPanner():null;s.buffer=B[k];s.playbackRate.value=rate||1;g.gain.value=v;f.type='lowpass';f.frequency.value=cut||16000;
  s.connect(f);f.connect(g);if(p){p.pan.value=pan||0;g.connect(p);p.connect(to);}else g.connect(to);s.start();}
A.crash=function(){hit('crash',.9,.95+Math.random()*.12,0,N.fx);};A.splash=function(){hit('splash',1.1,1,0,N.fx);};
A.beep=function(f,d){if(!c||!A.vol.on)return;try{var t=c.currentTime;[1,2.01].forEach(function(k,i){var o=c.createOscillator(),g=c.createGain();o.frequency.value=f*k;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(i?.05:.2,t+.006);g.gain.exponentialRampToValueAtTime(.0008,t+d+.12);o.connect(g);g.connect(N.fx);o.start(t);o.stop(t+d+.15);});}catch(e){}};
A.thunder=function(far){hit('thunder',1.5-.9*far,.62+Math.random()*.22,Math.random()-.5,N.nat,2600-2100*far+200);};
A.click=function(){A.beep(620,.03);};
/* s: {fly 비행중, menu, paused, tunnel, thr, pitch, speed, alt, wind, streamD, streamPan, tree(0~1)} */
A.tick=function(dt,s){
  if(!c)return;var t=c.currentTime,v=A.vol,on=v.on?1:0;
  N.fx.gain.setTargetAtTime(on*v.fx,t,.05);N.nat.gain.setTargetAtTime(on*v.nature*(s.tunnel?0:1)*(s.paused?.35:1)*1.25,t,.35);N.mot.gain.setTargetAtTime(on*v.motor*(s.paused?0:1),t,.08);
  var f=(62+s.thr*150)*s.pitch;M.o.forEach(function(q,i){q.o.frequency.setTargetAtTime(f*q.d*(1+.012*Math.sin(t*(2.1+i*.7))),t,.07);});
  M.lp.frequency.setTargetAtTime(500+s.thr*2300+s.pitch*250,t,.08);M.g.setTargetAtTime(s.fly?.10+s.thr*.20:0,t,s.fly?.08:.18);
  if(!N.wind)return;
  var gust=.75+.25*Math.sin(t*.37)+.18*Math.sin(t*.91+1);
  N.wind.g.setTargetAtTime((.10+.10*cl(s.alt/40,0,1.6)+.085*s.wind)*gust,t,.4);N.wind.f.setTargetAtTime(700+s.wind*420+s.alt*12,t,.5);N.wind.s.playbackRate.setTargetAtTime(.9+.05*s.wind,t,.6);
  N.leaves.g.setTargetAtTime((.02+.11*s.tree)*(.5+.32*s.wind)*gust,t,.4);
  var sg=cl(1-s.streamD/75,0,1);N.stream.g.setTargetAtTime(sg*sg*.62,t,.25);N.stream.f.setTargetAtTime(1200+sg*11000,t,.3);if(N.stream.p)N.stream.p.setTargetAtTime(s.streamPan*.75*cl(s.streamD/14,0,1),t,.2);
  if(N.rush){N.rush.g.setTargetAtTime(s.fly?cl(s.speed/26,0,1.3)*.42:0,t,.12);N.rush.f.setTargetAtTime(500+s.speed*190,t,.12);}
  if(N.rain){var rn=s.rain||0;N.rain.g.setTargetAtTime(rn*.62,t,.6);N.rain.f.setTargetAtTime(3500+rn*5500,t,.6);}
  // 새: 숲에 가까울수록 자주, 멀리 있는 새는 작고 먹먹하게
  if(on&&!s.tunnel&&!s.paused){birdT-=dt*(s.quiet||1)*(s.rain>.1?.15:1)*(1-.7*(s.snow||0))*(.65+.9*s.tree)*(s.wind>3?.5:1);if(birdT<=0){birdT=1.6+Math.random()*6.5;var k='b'+(Math.random()*6|0),far=Math.random(),n=k==='b0'?1+(Math.random()*4|0):1,pan=Math.random()*1.7-.85,r=.9+Math.random()*.22;
    for(var i=0;i<n;i++)setTimeout(hit,i*(190+far*140),k,(.34-.24*far)*cl(1.15-s.alt/70,.25,1),r,pan,N.nat,9000-6200*far);}}
};
A.ctx=function(){return c;};A.state=function(){return {ready:ready,bufs:Object.keys(B).length,wind:N.wind&&N.wind.g.value,stream:N.stream&&N.stream.g.value,rain:N.rain&&N.rain.g.value};};
document.addEventListener('visibilitychange',function(){if(!c)return;if(document.hidden)c.suspend();else c.resume();});
})();
