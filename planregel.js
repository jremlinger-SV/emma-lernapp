// Gemeinsame Planregel für alle Fächer (Jens 10.12., gilt auch für alle künftigen GLNs):
// Alle neuen Inhalte sind spätestens am dritten Tag vor dem GLN gelernt. Die letzten zwei Tage vor dem GLN
// gibt es nur noch Mix und Wiederholung, NICHTS Neues (Erfahrung: ein schweres neues Thema am Vortag = Zeitnot).
// Jede Fachseite mit Tagesplan lädt diese Datei. tests/fortschritt.mjs prüft damit jeden Plan, dessen Mix-Tage nach dem 10.12. liegen.
(function(g){
  const MIX_TAGE=2;
  // Schritt-Arten, die nur wiederholen oder mischen (nichts Neues): Wiederholung, Nochmal, Mix, Aufwärmen, Probe, Vokabel-Check, Schwere Wörter
  const MIX_ARTEN=['wdh','fix','mix','warm','morgen','probe','vcheck','schwer','nochmal','flash'];
  const pad=n=>String(n).padStart(2,'0');
  function plusTage(k,n){const [y,m,d]=k.split('-').map(Number);const t=new Date(y,m-1,d+n);return t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate())}
  const mixAb=gln=>plusTage(gln,-MIX_TAGE);            // erster Mix-Tag (2 Tage vor dem GLN)
  const letzterNeuTag=gln=>plusTage(gln,-MIX_TAGE-1);   // letzter Tag mit Neuem (3. Tag vor dem GLN)
  const istMixTag=(tag,gln)=>!!gln&&tag>=mixAb(gln)&&tag<gln;
  // Ein Planpunkt ist Mix, wenn seine Art (Englisch: it.t, sonst die Schritt-Id vor dem Punkt) in MIX_ARTEN steht
  const art=it=>typeof it==='string'?it.split('.')[0]:it&&it.t;
  const istMix=it=>MIX_ARTEN.includes(art(it));
  // Verstöße in einem Plan: [{tag, it}] für jeden neuen Punkt an einem Mix-Tag. tage = [{tag, items|steps}]
  function pruefe(tage,gln){return (tage||[]).filter(p=>istMixTag(p.tag,gln)).flatMap(p=>(p.items||p.steps||[]).filter(it=>!istMix(it)).map(it=>({tag:p.tag,it})))}
  // Wohin Liegengebliebenes nachgeholt wird: zuerst auf Tage vor den Mix-Tagen; erst wenn keiner mehr übrig ist, auf die Mix-Tage
  // (Vor dem GLN muss Emma trotzdem alles gesehen haben.)
  function nachholTage(tage,gln){const vor=tage.filter(t=>t<mixAb(gln));return vor.length?vor:tage}
  const NOTIZ='Ab heute kommt nichts Neues mehr: Bis zum GLN nur noch Mix und Wiederholung.';
  g.PLANREGEL={MIX_TAGE,MIX_ARTEN,plusTage,mixAb,letzterNeuTag,istMixTag,istMix,pruefe,nachholTage,NOTIZ};
})(typeof window!=='undefined'?window:globalThis);
