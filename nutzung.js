/* Nutzungsprotokoll für alle Fächer (Deutsch, Englisch, Mathe, …).
   Gleiches Format wie das Protokoll in index.html (Französisch), gleiche Supabase-Funktion lernapp_log_schreiben.
   Aufgezeichnet werden nur Bereiche, Knöpfe, Aufgaben-Kennungen, richtig/falsch, Antwortzeiten und Abbrüche.
   Keine eingetippten Texte. Nie im Testmodus. Aus, wenn unter Französisch → Für Eltern „Nutzung aufzeichnen“ aus ist.
   Benutzung auf einer Fachseite:
     LernLog.init({fach:'deutsch', test:TEST, runde:()=>R?{m:R.mode,b:R.id,done:R.i,n:R.tasks.length}:null});
     LernLog.ev('runde',{m,b,ti,n}) · LernLog.ev('ans',{k,ty,ok,c,f,ms}) · LernLog.ev('round',{m,b,ti,n,p,ms}) · LernLog.ev('quit',{…}) */
(function(){
  const SB_URL='https://enangfkkstfsjvufzign.supabase.co',SB_KEY='sb_publishable_dz2OLkKBs1cF-lmpHoq1Fw_m9l-bc-G';
  const IDLE=15*60000, MAXQ=3000;
  const DEV=(()=>{const u=navigator.userAgent||'';if(/iPad/.test(u)||(/Macintosh/.test(u)&&navigator.maxTouchPoints>1))return 'ipad';if(/iPhone|iPod/.test(u))return 'iphone';if(/Android/.test(u))return 'android';return 'computer'})();
  const get=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
  let fach=null,test=false,runde=null,q=[],sess=null,last=0,busy=false;
  const key=()=>'lernapp-log-'+fach;
  function on(){return !!fach&&!test&&get('lernapp-log-aus')!=='1'}
  function store(){try{localStorage.setItem(key(),JSON.stringify(q))}catch(e){}}
  function ev(e,d){
    if(!on())return;
    const now=Date.now();
    if(!sess||now-last>IDLE){sess=now.toString(36)+Math.random().toString(36).slice(2,6);q.push({t:now,s:sess,dev:DEV,e:'start',w:window.innerWidth})}
    last=now;
    const x=Object.assign({t:now,s:sess,dev:DEV,e},d||{});
    Object.keys(x).forEach(k=>{if(x[k]==null||x[k]==='')delete x[k];else if(typeof x[k]==='string')x[k]=x[k].slice(0,80)});
    q.push(x);if(q.length>MAXQ)q.splice(0,q.length-MAXQ);store();
  }
  async function flush(){
    const code=get('lernapp-familiencode');
    if(busy||!code||!q.length||test)return;busy=true;
    try{while(q.length){const part=q.slice(0,300);
        const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),12000);
        try{const r=await fetch(SB_URL+'/rest/v1/rpc/lernapp_log_schreiben',{method:'POST',headers:{'apikey':SB_KEY,'Content-Type':'application/json'},
            body:JSON.stringify({p_code:code,p_fach:fach,p_events:part}),signal:ctl.signal,cache:'no-store',keepalive:true});
          if(!r.ok)throw new Error('HTTP '+r.status)}finally{clearTimeout(tm)}
        q.splice(0,part.length);store()}
    }catch(e){/* offline: später nochmal */}
    busy=false;
  }
  // kurze, stabile Kennung für eine Aufgabe aus ihrem Inhalt (kein eingetippter Text)
  function id(s){s=String(s==null?'':s);let h=5381;for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))|0;return (h>>>0).toString(36)}
  const ms=t=>t?Math.min(Date.now()-t,600000):null;
  function init(o){
    fach=o.fach;test=!!o.test;runde=o.runde||null;
    try{q=JSON.parse(get(key())||'[]')}catch(e){q=[]}
    if(test)return;
    // Knöpfe: jedes data-act zählt als Tipp (Eingabefelder nie)
    document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-act]');if(b)ev('tap',{a:b.dataset.act})},true);
    document.addEventListener('visibilitychange',()=>{
      if(document.visibilityState==='visible'){flush();return}
      if(sess&&Date.now()-last<IDLE){let r=null;try{r=runde&&runde()}catch(e){}ev('pause',r)}
      flush()});
    window.addEventListener('pagehide',()=>flush());
    window.addEventListener('online',()=>flush());
    setInterval(()=>{if(document.visibilityState==='visible')flush()},60000);
    ev('open',{v:location.pathname.split('/').pop()||'index.html'});
    setTimeout(flush,2000);
  }
  window.LernLog={init,ev,flush,id,ms,get on(){return on()}};
})();
