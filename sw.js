/* 오프라인 실행용 서비스 워커.
   첫 화면(index.html)은 온라인이면 새 파일, 오프라인이면 저장본. ?v= 가 붙은 큰 파일은 저장본을 먼저 써서 다시 받지 않는다.
   그림·소리·코드를 고치면 V 와 index.html · style.css · game.js 의 ?v= 를 같은 값으로 올릴 것. */
var V='?v=20261225b',C='dsim-20261225b',FILES=['./','index.html','manifest.json','icon-192.png','icon-512.png']
  .concat(['style.css','three.min.js','GLTFLoader.js','gfx.js','wild.js','sound.js','game.js','assets/font.woff2','assets/pack-world.js','assets/pack-sky.js','assets/pack-trees.js','assets/pack-wide.js','assets/pack-sound.js'].map(function(f){return f+V;}));
self.addEventListener('install',function(e){e.waitUntil(caches.open(C).then(function(c){return c.addAll(FILES);}).then(function(){return self.skipWaiting();}));});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k.indexOf('dsim-')===0&&k!==C;}).map(function(k){return caches.delete(k);}));}).then(function(){return self.clients.claim();}));});
self.addEventListener('fetch',function(e){
  var u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  function net(){return fetch(e.request).then(function(r){if(r.ok){var cp=r.clone();caches.open(C).then(function(c){c.put(e.request,cp);});}return r;});}
  if(u.search.indexOf('?v=')===0){e.respondWith(caches.match(e.request).then(function(m){return m||net();}));return;}
  e.respondWith(net().catch(function(){return caches.match(e.request,{ignoreSearch:true}).then(function(m){return m||caches.match('index.html');});}));
});
