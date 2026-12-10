// Offline-Speicher für Emmas LernApp. Die App selbst kommt aus dem Netz, wenn möglich, sonst aus dem Speicher.
// Versionsnummer unten auf der Startseite (Jens 7.12.): von Hand setzen. Kleine Korrekturen 1.51, 1.52 …, größere Schritte 1.6, 1.7 …
const VERSION='1.71';
const CACHE='lernapp-v72';
const SHELL=['./','index.html','mathe.html','deutsch.html','englisch.html','nutzung.js','figuren.js','zurueck.js','ueberspringen.js','planregel.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','icon-maskable-512.png','favicon-48.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k!=='lernapp-seiten').map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const req=e.request; if(req.method!=='GET') return;
  const url=new URL(req.url);
  if(url.hostname.endsWith('supabase.co')) return; // Daten nie zwischenspeichern
  if(req.mode==='navigate'||url.origin===location.origin){
    // Seiten unter ihrem eigenen Namen speichern (index.html, mathe.html, deutsch.html), ohne ?k=… usw.
    const key=req.mode==='navigate'?(/\/$/.test(url.pathname)?'index.html':url.pathname):req;
    // Seitenaufrufe am HTTP-Cache vorbei prüfen (Jens 6.12.), damit neue Versionen sofort ankommen und nicht 10 Minuten im GitHub-Cache hängen
    e.respondWith(fetch(req,req.mode==='navigate'?{cache:'no-cache'}:undefined).then(r=>{if(r.ok){const c=r.clone();caches.open(CACHE).then(x=>x.put(key,c))}return r})
      .catch(()=>caches.match(key,{ignoreSearch:true}).then(r=>r||caches.match('index.html'))));
    return;
  }
  if(url.hostname.endsWith('fonts.googleapis.com')||url.hostname.endsWith('fonts.gstatic.com')){
    e.respondWith(caches.match(req).then(hit=>{const net=fetch(req).then(r=>{if(r.ok||r.type==='opaque'){const c=r.clone();caches.open(CACHE).then(x=>x.put(req,c))}return r}).catch(()=>hit);return hit||net}));
  }
});
