/* Plan de match : fonctionnement hors connexion (v3).
   - L'application s'ouvre tout de suite depuis la copie gardée sur l'appareil, même avec un réseau lent ou coupé.
   - En arrière-plan, la version la plus récente est téléchargée ; si elle diffère, l'application propose de recharger.
   - Une adresse avec ?v=… (ou ?fresh) demande la version en ligne d'abord, avec 4 secondes de patience. */
const C='pdm-shell-v3',IDX='./index.html';
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.add(new Request(IDX,{cache:'reload'}))).catch(()=>{}));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
function timeout(ms){return new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),ms));}
async function notify(){const cl=await self.clients.matchAll({type:'window'});cl.forEach(c=>{try{c.postMessage({type:'pdm-update'});}catch(e){}});}
async function refresh(){
  try{
    const res=await fetch(IDX,{cache:'no-store'});
    if(!res||!res.ok)return;
    const c=await caches.open(C),old=await c.match(IDX);
    const a=await res.clone().text(),b=old?await old.text():'';
    if(a!==b){await c.put(IDX,res);if(b)notify();}
  }catch(e){}
}
self.addEventListener('message',e=>{if(e.data&&e.data.type==='pdm-check')e.waitUntil(refresh());});
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET')return;
  const u=new URL(r.url);
  if(u.origin!==location.origin)return;
  if(r.mode==='navigate'){
    const fresh=u.searchParams.has('v')||u.searchParams.has('fresh');
    if(fresh&&self.navigator.onLine!==false){
      e.respondWith(Promise.race([fetch(r),timeout(4000)]).then(res=>{
        if(res&&res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(IDX,cp));}
        return res;
      }).catch(()=>caches.match(IDX).then(m=>m||Response.error())));
      return;
    }
    e.respondWith(caches.match(IDX).then(m=>{
      if(m){if(self.navigator.onLine!==false)e.waitUntil(refresh());return m;}
      return fetch(r).then(res=>{if(res&&res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(IDX,cp));}return res;});
    }));
    return;
  }
  e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{if(res&&res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp));}return res;})));
});
