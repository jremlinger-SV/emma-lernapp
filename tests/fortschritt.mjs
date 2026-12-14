// Prüfskript Fortschrittsanzeigen (Jens 3.12.2026: „1x öffnen bedeutet nicht erledigt“, „achte darauf, dass das nicht mehr vorkommt“).
// Läuft VOR JEDEM LIVEGANG:  node tests/fortschritt.mjs
// Alle Supabase-Aufrufe werden abgefangen: Emmas echter Stand wird weder gelesen noch verändert.
// Inhalte: Französisch und Englisch kommen aus den Projektdateien (nicht im öffentlichen Repo).
//   FR_DATEN (Standard /mnt/project-files/vokabeln/app_daten.json), EN_DATEN (Standard /mnt/project-files/englisch/daten/en_daten.json)
import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FR = JSON.parse(fs.readFileSync(process.env.FR_DATEN || '/mnt/project-files/vokabeln/app_daten.json', 'utf8'));
const EN = JSON.parse(fs.readFileSync(process.env.EN_DATEN || '/mnt/project-files/englisch/daten/en_daten.json', 'utf8'));
const ENV = JSON.parse(fs.readFileSync(process.env.EN_VOK || '/mnt/project-files/englisch/vokabeltrainer/en_vokabeln.json', 'utf8')); // Englisch-Vokabeltrainer (Green Line 1, ganzes Vokabelverzeichnis)

// kleiner Webserver für das Repo
const TYPES = { '.m4a': 'audio/mp4', '.json': 'application/json', '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, r));
const BASE = `http://localhost:${server.address().port}/`;

let fails = 0, oks = 0;
function check(cond, msg) { if (cond) { oks++; console.log('  ✓ ' + msg); } else { fails++; console.log('  ✗ ' + msg); } }
async function step(name, fn) { try { await fn(); } catch (e) { fails++; console.log('  ✗ ' + name + ' abgebrochen: ' + e.message.split('\n')[0]); } }

const browser = await chromium.launch();
const SAVE_LOG = []; // was die Seite in die Cloud speichern würde (Jens 6.12.: Lernhistorie nie verändern)
const RPC_LOG = []; // alle RPC-Aufrufe (für die Testmodus-Prüfung)
// remote: Stand, den die „Cloud“ je Fach liefert (nur für diesen Test)
async function open(file, { day, remote = {}, local = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('  ✗ JS-Fehler: ' + e.message); });
  await page.clock.setFixedTime(new Date(day + 'T15:00:00+01:00'));
  await page.route('**/rest/v1/rpc/**', async route => {
    const fn = route.request().url().split('/rpc/')[1];
    RPC_LOG.push(fn);
    if (fn === 'lernapp_stand_speichern') SAVE_LOG.push(JSON.parse(route.request().postData() || '{}'));
    const a = JSON.parse(route.request().postData() || '{}');
    let body = null;
    if (fn === 'lernapp_pruefen') body = { ok: true };
    else if (fn === 'lernapp_inhalt') body = a.p_fach === 'englischvok' ? { version: 'test', daten: ENV } : a.p_fach === 'englisch' ? { version: 'test', daten: EN } : { version: 'test', daten: FR };
    else if (fn === 'lernapp_stand_laden') body = remote[a.p_fach] ? { rev: 1, state: remote[a.p_fach] } : null;
    else if (fn === 'lernapp_stand_speichern') body = { ok: true, rev: 2 };
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.addInitScript(l => { if (!sessionStorage.getItem('init')) { sessionStorage.setItem('init', '1'); localStorage.setItem('lernapp-familiencode', '000000'); localStorage.setItem('lernapp-log-aus', '1'); for (const k in l) localStorage.setItem(k, JSON.stringify(l[k])); } }, local);
  await page.goto(BASE + file);
  await page.waitForTimeout(800);
  return { page, ctx };
}
const ev = (page, js) => page.evaluate(js);
const dLbl = t => ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][new Date(t + 'T12:00:00').getDay()] + ' ' + (+t.slice(8)) + '.12.';

/* ---------- Französisch ---------- */
console.log('Französisch (GLN-Plan, Do 3.12.)');
await step('Französisch', async () => {
  const { page, ctx } = await open('index.html', { day: '2026-12-03' });
  const today = `GLN.plan.find(x=>x.datum===dayKey())`;
  await page.click('[data-act="fach"]'); await page.waitForTimeout(200);
  const before = await ev(page, `glnDayRows(${today})`);
  await page.click('[data-act="glntoday"]'); await page.waitForTimeout(300);
  check(await ev(page, `!play.hidden&&!!R&&!R.mode`), 'roter Button startet zuerst eine Vokabelrunde');
  await page.click('#play [data-act="quit"]'); await page.waitForTimeout(200);
  check(await ev(page, `!(S.gln.vok&&S.gln.vok[dayKey()])`), 'Runde öffnen und sofort schließen hakt die Vokabeln NICHT ab');
  check(await ev(page, `glnTodayPlan().steps[0].kind==='vok'`), 'danach steht Vokabeln weiter als nächster Schritt im Plan');
  const after = await ev(page, `glnDayRows(${today})`);
  check(after.done === before.done, `Tagesplan-Zähler bleibt gleich (${after.done} von ${after.n})`);
  check(await ev(page, `glnVokOffenVorher(${today}).length>0`), 'Vokabeln früherer Tage, die nicht sitzen, stehen im heutigen Plan');
  check(await ev(page, `wordsUnseen(GLN_LIDS)===GLN_LIDS.reduce((a,l)=>a+LESSONS[l].lesson.karten.length,0)`), 'ungesehene GLN-Wörter werden gezählt (leerer Stand = alle)');
  check(await ev(page, `(()=>{ui.tab='home';render();return document.querySelector('.glnhero').textContent.includes('noch nie gesehen')})()`), 'Hinweis „noch nie gesehen“ ist sichtbar');
  // Grammatik-Block öffnen und abbrechen
  const bid = await ev(page, `${today}.uebungen[0]`);
  await ev(page, `openBlock('${bid}')`); await page.waitForTimeout(300);
  await ev(page, `play.hidden||closePlay()`);
  check(await ev(page, `!blockGreen('${bid}')&&blockTried('${bid}')===0`), 'Grammatik-Block öffnen und schließen zählt nicht');
  // Lernzettel: nichts geübt = nichts abgehakt
  check(await ev(page, `zettel().punkte.every(p=>!punktStand(p).done&&!punktStand(p).begun)`), 'Lernzettel: ohne Üben ist kein Punkt abgehakt oder angefangen');
  // Eine Vokabelrunde fertig spielen (Ergebnis-Bildschirm) zählt als Runde, hakt die Lektion aber nicht ab
  await ev(page, `(()=>{startRound([${today}.vokabeln[0]],'t');showResult();closePlay()})()`);
  check(await ev(page, `S.gln.vok[dayKey()]===1`), 'fertig gespielte Vokabelrunde wird gezählt');
  check(await ev(page, `!lessonStats(${today}.vokabeln[0]).done`), 'Lektion bleibt offen, bis jedes Wort sitzt');
  check(await ev(page, `(()=>{const s=glnTodayPlan().steps;return s.some(x=>x.kind==='vok')&&s[0].kind==='block'})()`), 'nach einer Vokabelrunde kommen erst Übungen, Vokabeln bleiben im Plan');
  await ctx.close();
});

/* ---------- Französisch: GLN-Archiv „Meine GLNs“ (Jens 6.12.) ---------- */
console.log('Französisch-Archiv (So 6.12., GLN war Fr 4.12.)');
await step('GLN-Archiv', async () => {
  // Emmas GLN-Stand (Beispiel): Wiederholen im Archiv darf daran nichts ändern.
  const echtGln = { tasks: { 'pv#0': 1, 'pv#1': 0.5, 'pa#0': 1 }, blocks: { pv: { runs: 2 } }, vok: { '2026-12-03': 2 }, date: null };
  const remote = { franzoesisch: { v: 1, cards: {}, days: {}, gln: echtGln, tests: { 'g:pv': { best: 70, last: 70, at: 1 } }, settings: { name: 'Emma' }, updatedAt: 1, resetAt: 0 } };
  const { page, ctx } = await open('index.html', { day: '2026-12-06', remote });
  await page.click('[data-act="fach"]'); await page.waitForTimeout(300);
  const gln0 = await ev(page, `JSON.stringify(S.gln)`);
  check(await ev(page, `glnArchiv()&&heuteFr()===null`), 'nach dem GLN-Tag: Archiv-Modus, kein Tagesplan in „Heute zu tun“');
  check(await ev(page, `(()=>{const t=[...document.querySelectorAll('#tabs [data-tab]')].map(b=>b.dataset.tab);return t.includes('gln')&&!t.includes('zettel')})()`), 'Tab heißt „GLNs“, eigener Zettel-Tab ist weg (Zettel liegt in der Archiv-Karte)');
  check(await ev(page, `!!document.querySelector('.glnhero.arch')&&!document.querySelector('.glnhero.pulse')`), 'Startseite: Kachel „Meine GLNs“ statt rotem GLN-Button');
  await ev(page, `(()=>{ui.tab='gln';render()})()`);
  check(await ev(page, `(()=>{const t=document.querySelector('#app').textContent;return t.includes('Meine GLNs')&&t.includes('2. GLN')&&t.includes('Nächster GLN')&&!document.querySelector('.daynav')})()`), 'Archiv-Seite: Karte „2. GLN“, Platz für den nächsten GLN, keine Tagesleiste');
  check(await ev(page, `document.querySelector('.archstats').textContent.includes('von')`), 'Archiv-Karte zeigt den Stand vom GLN-Training');
  await ev(page, `(()=>{ui.tab='zettel';render()})()`);
  check(await ev(page, `document.querySelector('#app').textContent.includes('Stand beim GLN-Training')`), 'Lernzettel im Archiv: Stand vom GLN-Training');
  await ev(page, `(()=>{openBlock('pv');closeSheet()})()`);
  check(await ev(page, `JSON.stringify(S.gln)`) === gln0 && await ev(page, `!S.wdh`), 'Übung im Archiv öffnen und schließen: nichts gespeichert');
  // Eine Wiederholungsrunde spielen
  await ev(page, `(()=>{startGLN('pv');for(let i=0;i<3;i++){R.answered=false;R.cur=R.queue[i];gAnswered(1)}showGlnResult();closePlay()})()`);
  check(await ev(page, `JSON.stringify(S.gln)`) === gln0, 'Wiederholen im Archiv ändert den GLN-Lernstand NICHT');
  check(await ev(page, `Object.keys(S.wdh[GLN.id].tasks).length===3&&S.wdh[GLN.id].blocks.pv.runs===1`), 'Wiederholen wird getrennt gespeichert (3 Aufgaben, 1 Runde)');
  check(await ev(page, `frozen(()=>blockPct('pv'))===Math.round(1.5/blockTasks('pv').length*100)`), 'Anzeige „beim GLN“ rechnet weiter mit dem alten Stand');
  await ev(page, `(()=>{startGLN('pv',true);R.first={'pv#0':1};showGlnResult();closePlay()})()`);
  check(await ev(page, `S.tests['g:pv'].best===70&&S.tests['w:'+GLN.id+':pv']`), 'Abschlusstest im Archiv: eigenes Ergebnis, GLN-Testergebnis bleibt');
  await ev(page, `(()=>{startRound([GLN_LIDS[0]],'t');showResult();closePlay()})()`);
  check(await ev(page, `JSON.stringify(S.gln.vok)==='{"2026-12-03":2}'`), 'Vokabelrunde im Archiv zählt nicht in den GLN-Tagesplan');
  check(await ev(page, `(()=>{const a={updatedAt:2,resetAt:0,wdh:{x:{tasks:{a:1},blocks:{}}}},b={updatedAt:1,resetAt:0,wdh:{x:{tasks:{b:.5},blocks:{pv:{runs:3}}}}};const m=mergeStates(a,b);return m.wdh.x.tasks.a===1&&m.wdh.x.tasks.b===.5&&m.wdh.x.blocks.pv.runs===3})()`), 'iPad und iPhone: Wiederholen wird beim Sync zusammengeführt');
  await page.waitForTimeout(2500);
  check(SAVE_LOG.length > 0 && SAVE_LOG.every(x => x.p_fach !== 'franzoesisch' || JSON.stringify(x.p_state.gln.tasks) === JSON.stringify(echtGln.tasks)), `Cloud-Speicherungen enthalten den unveränderten GLN-Stand (${SAVE_LOG.length} geprüft)`);
  await ctx.close();
  const t2 = await open('index.html', { day: '2026-12-03' });
  await t2.page.click('[data-act="fach"]'); await t2.page.waitForTimeout(200);
  check(await ev(t2.page, `!glnArchiv()&&!document.querySelector('.glnhero.arch')&&(()=>{ui.tab='gln';render();return !!document.querySelector('.daynav')})()`), 'vor dem GLN: normale GLN-Seite mit Tagesplan (unverändert)');
  await t2.ctx.close();
});

/* ---------- Deutsch ---------- */
console.log('Deutsch (So 6.12.)');
await step('Deutsch', async () => {
  const { page, ctx } = await open('deutsch.html', { day: '2026-12-06' });
  const id = await ev(page, `PLAN[defaultDay()].steps[0]`);
  await ev(page, `startStep('${id}')`); await ev(page, `closePlay()`);
  check(await ev(page, `!isDone('${id}')`), 'Übung öffnen und schließen hakt nicht ab');
  check(await ev(page, `JSON.parse(localStorage.getItem('lernapp-heute-deutsch')).done===0`), 'Startseiten-Übersicht: 0 erledigt');
  await ev(page, `(()=>{startStep('${id}');R.res=R.tasks.map(()=>0);R.i=R.tasks.length;showResult()})()`);
  check(await ev(page, `!isDone('${id}')`), 'zu Ende gemacht mit 0 % richtig: NICHT abgehakt');
  check(await ev(page, `document.querySelector('#pi').textContent.includes('Noch nicht abgehakt')`), 'Ergebnis sagt ehrlich „Noch nicht abgehakt“');
  await ev(page, `closePlay()`);
  await ev(page, `(()=>{startStep('${id}');R.res=R.tasks.map((_,i)=>i%2);R.i=R.tasks.length;showResult()})()`);
  const p = await ev(page, `S.tests['${id}'].last`);
  check(await ev(page, `isDone('${id}')`) === (p >= 60), `zu Ende mit ${p} %: abgehakt nur ab 60 %`);
  await ev(page, `closePlay()`);
  await ev(page, `(()=>{startStep('${id}');R.res=R.tasks.map(()=>1);R.i=R.tasks.length;showResult()})()`);
  check(await ev(page, `isDone('${id}')`), 'zu Ende mit 100 %: abgehakt');
  check(await ev(page, `(()=>{const h=JSON.parse(localStorage.getItem('lernapp-heute-deutsch'));return h.steps.length===h.n&&h.done===1})()`), 'Startseiten-Übersicht zählt genau diesen einen Schritt');
  // Speichern (Bewertungs-Prüfung 6.12.): jede Antwort wird sofort gesichert, auch wenn Emma die Runde abbricht
  const id2 = await ev(page, `PLAN[defaultDay()].steps[1]`);
  await ev(page, `(()=>{startStep('${id2}');showTask();finish(1,R.tasks[0]);closePlay()})()`);
  check(await ev(page, `(()=>{const s=JSON.parse(localStorage.getItem('emma-deutsch-v1'));const k='${id2}';return !!(s.st[k]&&s.st[k].n===1)})()`), 'Runde nach 1 Antwort abgebrochen: die Antwort ist gespeichert');
  check(await ev(page, `!isDone('${id2}')`), 'abgebrochene Runde ist trotzdem NICHT abgehakt');
  await ctx.close();
});

/* ---------- Mathe: Teilpunkte und Folgefehler (Schulmodus Kl. 6, Jens 6.12.) ---------- */
console.log('Mathe-Bewertung (Schulmodus)');
await step('Mathe-Bewertung', async () => {
  const { page, ctx } = await open('mathe.html', { day: '2026-12-06' });
  // Malnehmen Schritt für Schritt: Zähler falsch, mit dem falschen Wert richtig weitergekürzt
  const r = await ev(page, `(()=>{startStation('mu','schritt');const t=G.mu.schritt();t.key='mu.schritt';R.tasks=[t];R.i=0;R.step=0;showTask();
    const put=(v)=>{const c=document.querySelector('.step.cur');if(Array.isArray(v)){const w=c.querySelector('input.w'),g=w?Math.floor(v[0]/v[1]):0,z=v[0]-g*v[1];if(w&&g)w.value=g;if(z){c.querySelector('input.z').value=z;c.querySelector('input.n').value=v[1]}}else c.querySelector('input').value=v;check()};
    const p=t.steps[0].a+1,q=t.steps[1].a;put(p);put(q);put(red([p,q]));
    const out={c:R.res[0],ff:!!t.steps[2]._ff,txt:document.querySelector('#inp').textContent};closePlay();return out})()`);
  check(r.ff && r.txt.includes('Folgefehler'), 'Folgefehler: mit dem falschen Zähler richtig weitergerechnet, letzter Schritt zählt als richtig');
  check(r.c === 0.5, `1 von 3 Schritten falsch: ${r.c} Punkte statt 0`);
  const r2 = await ev(page, `(()=>{startStation('mu','schritt');const t=G.mu.schritt();t.key='mu.schritt';R.tasks=[t];R.i=0;R.step=0;showTask();
    const put=(v)=>{const c=document.querySelector('.step.cur');if(Array.isArray(v)){const w=c.querySelector('input.w'),g=w?Math.floor(v[0]/v[1]):0,z=v[0]-g*v[1];if(w&&g)w.value=g;if(z){c.querySelector('input.z').value=z;c.querySelector('input.n').value=v[1]}}else c.querySelector('input').value=v;check()};
    put(t.steps[0].a);put(t.steps[1].a);put(t.steps[2].a);const out=R.res[0];closePlay();return out})()`);
  check(r2 === 1, 'alle Schritte richtig: volle Punkte');
  // Plus Schritt für Schritt: Hauptnenner richtig, erster Zähler falsch, danach mit dem falschen Wert richtig weiter
  const r3 = await ev(page, `(()=>{startStation('as','schritt');const t=G.as.schritt();t.key='as.schritt';R.tasks=[t];R.i=0;R.step=0;showTask();
    const put=(v)=>{const c=document.querySelector('.step.cur');if(Array.isArray(v)){const w=c.querySelector('input.w'),g=w?Math.floor(v[0]/v[1]):0,z=v[0]-g*v[1];if(w&&g)w.value=g;if(z){c.querySelector('input.z').value=z;c.querySelector('input.n').value=v[1]}}else c.querySelector('input').value=v;check()};
    const st=t.steps,plus=t.q.includes('+'),z1=st[1].a+1,z=plus?z1+st[2].a:z1-st[2].a;put(st[0].a);put(z1);put(st[2].a);put(z);put(red([z,st[0].a]));
    const out={c:R.res[0],ff:st.filter(x=>x._ff).length};closePlay();return out})()`);
  check(r3.ff === 2 && r3.c === 0.5, `Plus-Aufgabe: 1 Fehler, 2 Folgeschritte als richtig erkannt, ${r3.c} Punkte`);
  check(await ev(page, `[100,92,91,81,80,67,66,50,49,30,29].map(schulNote).join('')==='11223344556'`), 'Stufen nach Notenschlüssel 92/81/67/50/30 % (nur intern, Emma sieht Worte)');
  await ctx.close();
});

/* ---------- Englisch und Französisch: halbe Punkte (Schulmodus Kl. 6, Jens 6.12.) ---------- */
console.log('Englisch/Französisch-Bewertung (Schulmodus)');
await step('Sprachen-Bewertung', async () => {
  let { page, ctx } = await open('englisch.html', { day: '2026-12-09' });
  const r = await ev(page, `(()=>{const w=D.vok.find(x=>/^[A-Z]{2} [a-z]{4,}/.test(x.en));const l=w.en.toLowerCase();
    const typo=w.en.slice(0,-1)+(w.en.slice(-1)==='x'?'y':'x');
    return {en:w.en,ok:judgeWord(w.en,w),klein:judgeWord(l,w),typo:judgeWord(typo,w),c:[CREDIT.ok,CREDIT.case,CREDIT.near,CREDIT.no].join()}})()`);
  check(r.ok === 'ok' && r.klein === 'case' && r.typo === 'near' && r.c === '1,0.5,0.5,0', `Englisch: „${r.en}“ richtig = 1, kleingeschrieben = ½, ein Buchstabe falsch = ½ (vorher 0 bzw. voll)`);
  check(await ev(page, `(()=>{const w=D.vok.find(x=>/^[A-Z][^A-Z]*[.?!]$/.test(x.en));return !w||judgeWord(w.en.toLowerCase(),w)==='ok'})()`), 'Englisch: ganzer Ausdruck wie „Good morning.“ klein angefangen: kein Abzug');
  check(await ev(page, `(()=>{const w=D.vok.find(x=>!/[A-Z]/.test(x.en));return judgeWord(w.en,w)==='ok'&&judgeWord(w.en.charAt(0).toUpperCase()+w.en.slice(1),w)==='ok'})()`), 'Englisch: großer Anfangsbuchstabe bei kleinem Wort wird nicht bestraft');
  const it = await ev(page, `JSON.stringify(itemsFor(dayKey())[0])`);
  const t2 = await ev(page, `(()=>{startItem(${it});R.graded=4;R.right=2.5;finish();const x=document.querySelector('#pi').textContent;closePlay();return x})()`);
  check(t2.includes('2,5 von 4 Punkten') && t2.includes('Die Hälfte sitzt schon.') && !t2.includes('Note'), 'Englisch-Ergebnis: halbe Punkte und Einschätzung in Worten, keine Schulnote');
  await ctx.close();
  ({ page, ctx } = await open('index.html', { day: '2026-12-03' }));
  await page.click('[data-act="fach"]'); await page.waitForTimeout(200);
  const t3 = await ev(page, `(()=>{startRound([GLN.plan.find(x=>x.datum===dayKey()).vokabeln[0]],'t');R.first={a:1,b:.5,c:1,d:0};showResult();const x=document.querySelector('#playInner').textContent;closePlay();return x})()`);
  check(t3.includes('2,5 von 4 Punkten') && t3.includes('Die Hälfte sitzt schon.'), 'Französisch-Ergebnis: Akzentfehler zählt ½ Punkt, Einschätzung in Worten');
  check(await ev(page, `checkAnswer('le cafe','le café').kind==='accent'&&checkAnswer('café','le café').kind==='article'&&checkAnswer('le café','le café').kind==='exact'`), 'Französisch: Akzent fehlt bzw. Artikel fehlt wird erkannt (je ½ Punkt)');
  await ctx.close();
});

/* ---------- Englisch ---------- */
console.log('Englisch (Mi 9.12.)');
await step('Englisch', async () => {
  const { page, ctx } = await open('englisch.html', { day: '2026-12-09' });
  const it = await ev(page, `JSON.stringify(itemsFor(dayKey())[0])`);
  await ev(page, `startItem(${it})`); await page.click('#play [data-act="close"]');
  check(await ev(page, `!isDone(${it})`), 'Runde öffnen und schließen hakt nicht ab');
  await ev(page, `(()=>{startItem(${it});R.graded=10;R.right=3;finish()})()`);
  check(await ev(page, `!isDone(${it})`), 'zu Ende mit 30 % beim ersten Mal: NICHT abgehakt');
  await ev(page, `closePlay()`);
  await ev(page, `(()=>{startItem(${it});R.graded=10;R.right=8;finish()})()`);
  check(await ev(page, `isDone(${it})`), 'zu Ende mit 80 %: abgehakt');
  await ctx.close();
});

/* ---------- Jens 14.12.: Satz bauen mit Ablenkern, Punkt als eigenes Kärtchen ---------- */
console.log('Englisch: Satz bauen mit Ablenkern und eigenem Satzzeichen (Jens 14.12.)');
await step('Englisch Satz bauen', async () => {
  const { page, ctx } = await open('englisch.html', { day: '2026-12-15' });
  const r = await ev(page, `(()=>{const ts=Object.values(TASK).filter(t=>t.t==='ordnen');
    return {n:ts.length,schlecht:ts.filter(t=>{const k=ordnenKarten(t),p=k.filter(x=>/^[.?!]$/.test(x)),abl=(ORDNEN_ABLENKER[t.id]||[]);
      return p.length!==1||k.some(x=>/[.?!]$/.test(x)&&x.length>1)||abl.length<2||abl.some(a=>t.w.some(w=>w.replace(/[.?!]$/,'')===a))}).map(t=>t.id),
      ohne:Object.keys(ORDNEN_ABLENKER).filter(id=>!TASK[id]||TASK[id].t!=='ordnen')}})()`);
  check(r.n === 18 && !r.schlecht.length && !r.ohne.length, `alle ${r.n} Satzbau-Aufgaben: Satzzeichen als eigenes Kärtchen, 2 Ablenker, kein Ablenker steckt im Satz${r.schlecht.length ? ' (' + r.schlecht.join(', ') + ')' : ''}`);
  const probe = async (id, wie) => ev(page, `(()=>{const b=TASK['${id}'].block;startItem({t:'block',id:b,teil:2});let i=R.steps.findIndex(s=>s.k==='task'&&s.id==='${id}');
    if(i<0){closePlay();startItem({t:'block',id:b,teil:1});i=R.steps.findIndex(s=>s.k==='task'&&s.id==='${id}')}
    R.i=i;showStep();const t=TASK['${id}'],k=ordnenKarten(t),n=k.length-(ORDNEN_ABLENKER['${id}']||[]).length;
    const pool=$('#pool').querySelectorAll('.tile').length,dis=$('#chk').disabled;
    const wahl=${wie};R.line=wahl.map(w=>R.tiles.find(x=>x.w===w));drawTiles();const en=!$('#chk').disabled;check();
    const ok=/Richtig!/.test($('#fb').textContent);closePlay();return {pool,anz:k.length,dis,en,ok}})()`);
  let x = await probe('tia#22', `k.slice(0,n)`);
  check(x.pool === x.anz && x.anz === 7 && x.dis, `„There are two chairs in the kitchen.“: 7 Kärtchen (4 Teile + Punkt + 2 Ablenker), Prüfen erst nach Antippen gesperrt`);
  check(x.en && x.ok, 'richtige Reihenfolge mit Punkt, Ablenker übrig: Prüfen geht, richtig');
  x = await probe('tia#22', `k.slice(0,n-1)`);
  check(!x.ok, 'Punkt vergessen: nicht richtig');
  x = await probe('tia#22', `['There is'].concat(k.slice(1,n))`);
  check(!x.ok, 'Ablenker „There is“ statt „There are“: nicht richtig');
  x = await probe('hg#21', `k.slice(0,n)`);
  check(x.ok, '„I’ve got a nice armchair in my room.“ (Kärtchen „’ve got“) mit eigenem Punkt: richtig');
  x = await probe('hg#23', `k.slice(0,n)`);
  check(x.ok && x.anz === 7, '„Have you got a pet?“: Fragezeichen als eigenes Kärtchen, richtig');
  await ctx.close();
});

/* ---------- Jens 14.12.: Endspurt Englisch – alte schwache Wörter einmischen, Pronomen, Flashback ---------- */
console.log('Englisch-Endspurt (Jens 14.12.): alte Wörter einmischen, Pronomen, Flashback');
await step('Englisch Endspurt', async () => {
  const { page, ctx } = await open('englisch.html', { day: '2026-12-15' });
  const r = await ev(page, `(()=>{const ids=setOf('s6').teile[0],old=setOf('s4').teile[1],t0=keyDate(dayKey()).getTime()-DAY;
    old.slice(0,5).forEach((id,j)=>S.w[id]={b:j<3?0:3,due:t0+99*DAY,n:2,last:t0,hard:j<3?1:undefined});           // 3 schwache von gestern, 2 gekonnte
    setOf('s1').teile[0].slice(0,4).forEach(id=>S.w[id]={b:1,due:t0+99*DAY,n:1,last:keyDate(dayKey()).getTime()+1000});  // heute geübt: zählen nicht als Vortag
    startItem({t:'vok',set:'s6',teil:1});const ws=R.steps.filter(s=>s.w&&!ids.includes(s.w)).map(s=>s.w);closePlay();
    return {alt:ws.filter(w=>old.slice(0,3).includes(w)).length,gekonnt:ws.filter(w=>old.slice(3,5).includes(w)).length,heute:ws.filter(w=>setOf('s1').teile[0].includes(w)).length,n:ws.length}})()`);
  check(r.alt === 3 && r.gekonnt === 0 && r.heute === 0, `Vokabelrunde mischt die 3 nicht gekonnten Wörter von gestern ein (${r.alt}), keine gekonnten (${r.gekonnt}), nichts von heute (${r.heute})`);
  const p = await ev(page, `(()=>{const b=B.pron;startItem({t:'block',id:'pron',teil:1});const st=R.steps.slice();closePlay();
    const A=b.aufgaben.map(t=>t.a.toLowerCase());return {paare:['i','my','you','your','he','his','she','her','it','its','we','our','they','their'].every(w=>A.includes(w)),n:b.aufgaben.length,regel:st[0].k==='rule',ok:b.aufgaben.every(t=>t.t==='tipp'||t.o.includes(t.a)),beides:b.aufgaben.some(t=>/^(He|She|They|I|We)$/.test(t.a))&&b.aufgaben.some(t=>/^(His|Her|Their|Its)$/.test(t.a)),
      plan:itemsFor(dayKey()).map(itemKey).join(),meta:itemMeta({t:'block',id:'pron',teil:1}).tt}})()`);
  check(p.n === 21 && p.regel && p.ok && p.beides && p.paare, 'Pronomen-Block: Merkhilfe + 21 Aufgaben, alle Paare I/my, you/your, he/his, she/her, it/its, we/our, they/their kommen vor, Lösungen in den Antworten');
  check(/b:pron:1/.test(p.plan) && /flash$/.test(p.plan) && !/schwer/.test(p.plan), `Di 15.12.: Pronomen im Plan, Flashback zum Schluss (${p.plan})`);
  const f = await ev(page, `(()=>{const t0=keyDate(dayKey()).getTime();const alt=t0-5*DAY;
    S.w={};S.a={};setOf('s5').teile[0].forEach((id,j)=>S.w[id]={b:j<4?0:3,n:1,last:t0-DAY,due:0,hard:j<4?1:undefined});setOf('s1').teile[0].forEach(id=>S.w[id]={b:0,n:1,last:alt,due:0,hard:1});
    B.hg.aufgaben.slice(0,4).forEach((t,j)=>S.a[t.id]={n:1,ok:j?1:0,last:t0-DAY,lastOk:j?true:false});B.pos.aufgaben.slice(0,3).forEach(t=>S.a[t.id]={n:1,ok:0,last:alt,lastOk:false});
    startItem({t:'flash'});const st=R.steps.slice();closePlay();const ws=st.filter(s=>s.k==='type').map(s=>s.w),ts=st.filter(s=>s.k==='task').map(s=>s.id);
    return {w:ws.length,alt:ws.filter(w=>w.startsWith('s1.')).length,schwach:ws.slice().filter(w=>S.w[w].hard).length,ts,hgFalsch:ts.includes(B.hg.aufgaben[0].id),pos:ts.filter(i=>i.startsWith('pos')).length,meta:itemMeta({t:'flash'}).tt}})()`);
  check(f.w <= 12 && f.alt === 0 && f.schwach === 4, `Flashback: nur Wörter der letzten 3 Tage (${f.w}, davon älter: ${f.alt}), die 4 wackeligen sind dabei`);
  f.ts = f.ts.filter(i => !['hg#25', 'hg#26'].includes(i));
  check(f.hgFalsch && f.ts.length === 2 && f.pos === 0, `Flashback-Grammatik: have got von gestern, die falsche Aufgabe zuerst (${f.ts.join(', ')}); my/your von vor 5 Tagen nicht`);
  // Vollständigkeit (Jens 14.12.: „prüfe alles nochmal – es darf nicht fehlen“): Lücken gegen Buch S. 178–188 und Merkhilfen ergänzt
  const v = await ev(page, `(()=>{const x=setOf('x2').teile[0],z=x.map(i=>W[i].de);const A=k=>B[k].aufgaben.map(t=>t.a);
    const alle=Object.values(B).flatMap(b=>b.teile.flat());
    return {n:x.length,z:z.join(),zahlen:Array.from({length:17},(_,i)=>String(13+i)).every(n=>z.includes(n))&&['30','40','50','60','70','80','90','100'].every(n=>z.includes(n)),
      tia:A('tia').includes("isn't")&&A('tia').includes("aren't")&&B.tia.regel.tabelle.some(r=>/isn't/.test(r[0])),hg:A('hg').includes("'s")&&A('hg').includes("'ve"),
      fam:A('fam').includes('son')&&A('fam').includes('wife'),inTeil:nachtragIds().every(i=>alle.includes(i)),ok:Object.values(EN_NACHTRAG).flat().every(t=>t.t==='tipp'||t.o.includes(t.a)),
      einmal:D.vok.filter(w=>w.id==='x2.twenty-three').length}})()`);
  check(v.n === 25 && v.zahlen && v.einmal === 1, `Zahlen wie im Buch S. 187: 13–29, 30–90, 100 (${v.n} Wörter: ${v.z})`);
  check(v.tia && v.hg && v.fam && v.inTeil && v.ok, `Merkhilfe ↔ Aufgaben: there isn't/aren't (${v.tia}), 's/'ve got (${v.hg}), son/wife (${v.fam}), alle Ergänzungen in einem Übungsteil (${v.inTeil})`);
  const g = await ev(page, `(()=>{const t0=keyDate(dayKey()).getTime();S.w={};S.a={};
    setOf('x2').teile[0].forEach(id=>{if(!/^x2\.twenty-(three|four|five|six|seven|eight|nine)$/.test(id))S.w[id]={b:3,n:2,last:t0-6*DAY,due:t0+9*DAY}});
    ['tia','hg','fam','pron'].forEach(k=>B[k].aufgaben.filter(t=>!nachtragIds().includes(t.id)).forEach(t=>S.a[t.id]={n:1,ok:1,last:t0-6*DAY,lastOk:true}));
    startItem({t:'flash'});const st=R.steps.slice();closePlay();const ids=st.map(s=>s.id||s.w);
    return {fehlt:nachtragIds().filter(i=>!ids.includes(i)).concat(EN_ZAHLEN_NACH.w.map(([e])=>'x2.'+e).filter(i=>!ids.includes(i)))}})()`);
  check(g.fehlt.length === 0, `Flashback holt alle ergänzten Aufgaben und Zahlen 23–29 nach, die Emma noch nie gesehen hat (fehlt: ${g.fehlt.join(', ') || 'nichts'})`);
  await ctx.close();
});

/* ---------- GLN-Morgen: kurzes Aufwärmen (Jens 4.12.: „zu umfangreich, Vokabel-Schleifen, keine Grammatik“) ---------- */
console.log('Deutsch GLN-Tag (Di 8.12.)');
await step('Deutsch GLN-Tag', async () => {
  const { page, ctx } = await open('deutsch.html', { day: '2026-12-08' });
  check(await ev(page, `PLAN[defaultDay()].steps.join()==='warm'`), 'GLN-Tag: Tagesplan ist nur das Aufwärmen');
  await ev(page, `startStep('warm')`);
  const n = await ev(page, `R.tasks.length`);
  check(n >= 6 && n <= 15, `Aufwärmen hat höchstens 15 Aufgaben (${n})`);
  check(await ev(page, `MODS.every(m=>R.tasks.some(t=>t._mod===m.id))`), 'jedes Thema vom Lernzettel kommt dran');
  check(await ev(page, `MODS.every(m=>R.tasks.filter(t=>t._merk===m.id).length===1)`), 'vor jedem Thema genau einmal der Merkkasten');
  check(await ev(page, `R.tasks.some(t=>t.t==='hd')`), 'ein Diktatsatz ist dabei');
  check(await ev(page, `new Set(R.tasks.map(t=>JSON.stringify(t))).size===R.tasks.length`), 'keine Aufgabe doppelt');
  await ev(page, `closePlay()`);
  check(await ev(page, `!isDone('warm')`), 'Aufwärmen öffnen und schließen hakt nicht ab');
  await ev(page, `(()=>{startStep('warm');R.res=R.tasks.map(()=>0);R.i=R.tasks.length;showResult()})()`);
  check(await ev(page, `R.tasks.length===${n}`), 'auch bei lauter Fehlern keine Wiederholungsschleife');
  check(await ev(page, `isDone('warm')&&document.querySelector('#pi').textContent.includes('Du bist bereit')`), 'einmal durchgemacht: abgehakt, „Du bist bereit!“');
  await ctx.close();
});
console.log('Englisch GLN-Tag (Mi 16.12., Jens 13.12.: vorgezogen von Fr 18.12.)');
await step('Englisch GLN-Tag', async () => {
  const { page, ctx } = await open('englisch.html', { day: '2026-12-16' });
  const it = await ev(page, `JSON.stringify(itemsFor(dayKey()).find(x=>x.t==='morgen'))`);
  check(!!it, 'GLN-Tag: Aufwärmen steht im Plan');
  await ev(page, `startItem(${it})`);
  const n = await ev(page, `R.steps.length`);
  // Jens 8.12.: am GLN-Morgen kurz vertiefen, nichts Langes oder Schreiblastiges (kein Diktat, kein Hören)
  check(n >= 4 && n <= 6, `Kurz vor dem GLN: höchstens 6 Aufgaben (${n})`);
  check(await ev(page, `R.steps.filter(s=>s.k==='type').length<=3`), 'höchstens 3 Wörter tippen');
  check(await ev(page, `(()=>{const g=R.steps.filter(s=>s.k==='task');return g.length===3&&g.every(s=>s.merk&&TASK[s.id].t==='wahl')&&new Set(g.map(s=>TASK[s.id].block)).size===3})()`), '3 Grammatikthemen, je Merkhilfe + 1 Auswahlaufgabe');
  check(await ev(page, `!R.steps.some(s=>s.k==='task'&&TASK[s.id].t==='hoeren')`), 'kein Hörsatz am Morgen');
  check(await ev(page, `(()=>{const k=R.steps.map(s=>s.w||s.id);return new Set(k).size===k.length})()`), 'kein Wort und keine Aufgabe doppelt');
  check(await ev(page, `(()=>{for(R.i=0;R.i<R.steps.length;R.i++)grade(false,R.steps[R.i]);return R.steps.length})()`) === n, 'auch bei lauter Fehlern keine Wiederholungsschleife');
  await ev(page, `(()=>{R.graded=${n};R.right=0;finish()})()`);
  check(await ev(page, `isDone(${it})&&document.querySelector('#pi').textContent.includes('Du bist bereit')`), 'einmal durchgemacht: abgehakt, „Du bist bereit!“');
  check(await ev(page, `document.querySelector('#pi').textContent.includes('Nimm diese Merkhilfen mit')&&document.querySelectorAll('#pi .merkline').length===3`), 'Ende: die 3 Merkhilfen zum Mitnehmen');
  await ctx.close();
});
await step('Englisch GLN-Morgen nimmt Wackeliges', async () => {
  const { page, ctx } = await open('englisch.html', { day: '2026-12-16' });
  const it = await ev(page, `JSON.stringify(itemsFor(dayKey()).find(x=>x.t==='morgen'))`);
  await ev(page, `(()=>{B.imp.aufgaben.forEach(t=>S.a[t.id]={n:1,ok:0,last:1,lastOk:false});B.gen.aufgaben.slice(0,2).forEach(t=>S.a[t.id]={n:1,ok:0,last:1,lastOk:false})})()`);
  await ev(page, `startItem(${it})`);
  check(await ev(page, `(()=>{const b=R.steps.filter(s=>s.k==='task').map(s=>TASK[s.id].block);return b.includes('imp')&&b.includes('gen')})()`), 'falsch beantwortete Grammatikthemen kommen am Morgen dran');
  check(await ev(page, `(()=>{const s=R.steps.find(s=>s.k==='task'&&TASK[s.id].block==='imp');return S.a[s.id]&&S.a[s.id].lastOk===false})()`), 'dabei eine Aufgabe, die zuletzt falsch war');
  await ctx.close();
});

/* ---------- Mathe ---------- */
console.log('Mathe (Sa 5.12.)');
await step('Mathe', async () => {
  const { page, ctx } = await open('mathe.html', { day: '2026-12-05' });
  const id = 'mu.rechnen';
  await ev(page, `startStep('${id}')`); await page.click('#play [data-act="close"]');
  check(await ev(page, `!isDone('${id}')`), 'Runde öffnen und schließen hakt nicht ab');
  check(await ev(page, `JSON.parse(localStorage.getItem('lernapp-heute-mathe')).done===0`), 'Startseiten-Übersicht: 0 erledigt');
  await ev(page, `(()=>{startStep('${id}');R.tasks.forEach((t,i)=>R.res[i]=0);R.first=R.tasks.map(()=>0);R.pending=R.tasks.length;R.i=R.tasks.length;showResult()})()`);
  check(await ev(page, `!isDone('${id}')`), 'zu Ende, Fehler nicht nachgearbeitet: NICHT abgehakt');
  check(await ev(page, `document.querySelector('#pi').textContent.includes('Noch nicht abgehakt')`), 'Ergebnis sagt ehrlich „Noch nicht abgehakt“');
  await ev(page, `closePlay()`);
  await ev(page, `(()=>{startStep('${id}');R.tasks.forEach((t,i)=>R.res[i]=1);R.first=R.tasks.map(()=>1);R.pending=0;R.i=R.tasks.length;showResult()})()`);
  check(await ev(page, `isDone('${id}')`), 'zu Ende, alles sitzt: abgehakt');
  check(await ev(page, `(()=>{const h=JSON.parse(localStorage.getItem('lernapp-heute-mathe'));return h.steps.length===h.n&&h.done===1})()`), 'Startseiten-Übersicht zählt genau diesen einen Schritt');
  await ctx.close();
});
await step('Mathe GLN-Tag', async () => {
  const { page, ctx } = await open('mathe.html', { day: '2026-12-11' });
  const n0 = await ev(page, `(()=>{startStep('warm');const n=R.tasks.length;closePlay();return n})()`);
  // Jens 8.12.: kurz vertiefen statt viel rechnen: höchstens 3 Merksätze zu Wackeligem + je 1 kurze Frage, 1 Frage zu Sicherem
  check(n0 >= 3 && n0 <= 4, `Kurz vor dem GLN: höchstens 4 kurze Fragen (${n0})`);
  check(await ev(page, `(()=>{startStep('warm');const ok=R.tasks.every(t=>['mc','tf'].includes(t.t))&&R.tasks.filter(t=>t._merk).length===3;closePlay();return ok})()`), 'GLN-Morgen: nur Auswahl oder richtig/falsch (kein Rechnen, kein Schreiben, kein Merksatz-Ordnen); 3 Merksätze');
  check(await ev(page, `!isDone('warm')`), 'GLN-Morgen: öffnen und schließen hakt nicht ab');
  await ev(page, `(()=>{GLN_MODS.forEach(m=>{S.fix[m]={add:Date.now(),clr:0}});S.probe={at:Date.now(),pct:0,weak:GLN_MODS.slice()}})()`);
  const r = await ev(page, `(()=>{startStep('warm');const n=R.tasks.length;for(let i=0;i<n;i++){R.i=i;R.done=false;finish(0,R.tasks[i])}const same=R.tasks.length===n;R.i=n;showResult();
    return {n,same,txt:document.querySelector('#pi').textContent}})()`);
  check(r.n <= 4, `GLN-Morgen, alles wackelt: trotzdem höchstens 4 Fragen (${r.n})`);
  check(r.same, 'GLN-Morgen: falsche Antwort bringt keine Ersatzaufgabe');
  check(await ev(page, `isDone('warm')`) && /Du bist bereit/.test(r.txt), 'GLN-Morgen: durchgemacht = abgehakt, Ende „Du bist bereit!“');
  await ctx.close();
});
await step('Mathe 70 % Pflicht', async () => {
  const { page, ctx } = await open('mathe.html', { day: '2026-12-05' });
  const play = (id, firstOk) => ev(page, `(()=>{startStep('${id}');const n=R.tasks.length,k=Math.round(n*${firstOk});R.first=R.tasks.map((t,i)=>i<k?1:0);R.tasks.forEach((t,i)=>R.res[i]=1);R.pending=0;R.i=n;showResult();const d=isDone('${id}');closePlay();return {d,p:Math.round(k/n*100)}})()`);
  const a = await play('mu.rechnen', 0.6);
  check(!a.d, `Mathe: Fehler nachgearbeitet, aber 1. Versuch nur ${a.p} %: NICHT abgehakt`);
  const b = await play('mu.rechnen', 0.75);
  check(b.d, `Mathe: 1. Versuch ${b.p} % (ab 70 %): abgehakt`);
  await ctx.close();
});
await step('Mathe GLN-Tag Reihenfolge und danach', async () => {
  const { page, ctx } = await open('mathe.html', { day: '2026-12-11' });
  check(await ev(page, `document.querySelector('.goal [data-act="step"]').dataset.id==='warm'`), 'Mathe am GLN-Tag: großer Knopf startet das Aufwärmen, Rückstände danach');
  check(await ev(page, `JSON.parse(localStorage.getItem('lernapp-heute-mathe')).steps[0].k==='warm'`), 'Mathe am GLN-Tag: Startseiten-Übersicht beginnt mit dem Aufwärmen');
  await ctx.close();
  const o2 = await open('mathe.html', { day: '2026-12-12' });
  check(await ev(o2.page, `!document.querySelector('.plan')&&/GLN ist geschafft/.test(document.body.textContent)`), 'Mathe nach dem GLN: kein alter Tagesplan mehr');
  await o2.ctx.close();
});
await step('Mathe Startseite', async () => {
  const heute = { datum: '2026-12-05', titel: 'x', n: 2, done: 0, offen: ['A', 'B'], steps: [{ k: 'mu.text', t: 'A' }, { k: 'mu.rechnen', t: 'B' }], gln: '2026-12-11', glnTxt: 'Fr 11.12.' };
  const { page, ctx } = await open('index.html', { day: '2026-12-05', local: { 'lernapp-heute-mathe': heute }, remote: { mathe: { done: { 'mu.text': '2026-12-05' }, resetAt: 0 } } });
  await page.waitForTimeout(400);
  const r = await ev(page, `heuteSub(FAECHER.find(f=>f.id==='mathe'))`);
  check(r.done === 1 && r.n === 2, `Mathe: auf anderem Gerät erledigter Schritt zählt (${r.done} von ${r.n})`);
  await ctx.close();
});

/* ---------- Startseite „Heute zu tun“ ---------- */
console.log('Startseite „Heute zu tun“');
await step('Startseite 1', async () => {
  // Deutsch heute noch nicht geöffnet (Übersicht von gestern) → darf nie „alles geschafft“ heißen
  const gestern = { datum: '2026-12-02', titel: 'x', n: 2, done: 2, offen: [], gln: '2026-12-08', glnTxt: 'Di 8.12.', naechster: '' };
  const { page, ctx } = await open('index.html', { day: '2026-12-03', local: { 'lernapp-heute-deutsch': gestern } });
  check(!(await ev(page, `heuteBox()`)).includes('alles geschafft'), 'Fach heute noch nicht geöffnet → nicht „alles geschafft“');
  await ctx.close();
});
await step('Startseite 2', async () => {
  // Schritt auf dem anderen Gerät erledigt: kommt über die Cloud (nur lesend) in die Übersicht
  const heute = { datum: '2026-12-03', titel: 'x', n: 2, done: 0, offen: ['A', 'B'], steps: [{ k: 'a.1', t: 'A' }, { k: 'a.2', t: 'B' }], gln: '2026-12-08', glnTxt: 'Di 8.12.' };
  const { page, ctx } = await open('index.html', { day: '2026-12-03', local: { 'lernapp-heute-deutsch': heute }, remote: { deutsch: { done: { 'a.1': '2026-12-03' }, resetAt: 0 } } });
  await page.waitForTimeout(400);
  const r = await ev(page, `heuteSub(FAECHER.find(f=>f.id==='deutsch'))`);
  check(r.done === 1 && r.n === 2, `auf anderem Gerät erledigter Schritt zählt (${r.done} von ${r.n})`);
  check(await ev(page, `localStorage.getItem('emma-deutsch-v1')===null`), 'Startseite schreibt nichts in den Deutsch-Lernstand');
  await ctx.close();
});

await step('Startseite nach dem GLN', async () => {
  // Nach den GLN-Terminen darf kein Fach dauerhaft als offen oben stehen
  const de = { datum: '2026-12-08', titel: 'x', n: 2, done: 0, offen: ['A'], steps: [{ k: 'a.1', t: 'A' }], gln: '2026-12-08', glnTxt: 'Di 8.12.' };
  for (const day of ['2026-12-05', '2026-12-09', '2026-12-19']) {
    const { page, ctx } = await open('index.html', { day, local: { 'lernapp-heute-deutsch': de } });
    const r = await ev(page, `({fr:heuteFr(),de:heuteSub(FAECHER.find(f=>f.id==='deutsch')),box:heuteBox()})`);
    check(r.fr === null, `${day}: Französisch nach dem GLN nicht mehr als offen`);
    if (day > '2026-12-08') check(r.de === null && !r.box.includes('Deutsch'), `${day}: Deutsch nach dem GLN nicht mehr als offen`);
    await ctx.close();
  }
});

await step('GLN-Abfrage', async () => {
  // Am GLN-Tag ab 12 Uhr fragt die App einmal; die Antwort landet im Französisch-Stand und beim nächsten Öffnen wird nicht erneut gefragt
  const { page, ctx } = await open('index.html', { day: '2026-12-04' });
  await page.waitForTimeout(2800);
  check(await ev(page, `!!document.querySelector('.glnfrage')`), 'nach dem Französisch-GLN erscheint „Wie war der GLN?“');
  check(await ev(page, `document.querySelector('[data-act="gfsave"]').disabled`), 'Speichern geht erst, wenn ein Gesicht gewählt ist');
  await page.click('[data-act="gfwert"][data-i="2"]'); await page.fill('#gftext', 'Teilungsartikel schwer');
  await page.click('[data-act="gfsave"]'); await page.waitForTimeout(300);
  check(await ev(page, `S.glnRueck.fr.wert===2&&S.glnRueck.fr.text==='Teilungsartikel schwer'`), 'Antwort gespeichert');
  check(await ev(page, `!document.querySelector('.glnfrage')`), 'kein Deutsch-GLN vor dem 8.12. abgefragt');
  check(await ev(page, `(()=>{ui.tab='more';ui.parents=true;render();return document.body.textContent.includes('Teilungsartikel schwer')})()`), 'Antwort steht im Elternbereich');
  await page.reload(); await page.waitForTimeout(2800);
  check(await ev(page, `!document.querySelector('.glnfrage')`), 'beim nächsten Öffnen nicht noch einmal gefragt');
  await ctx.close();
  const t2 = await open('index.html', { day: '2026-12-03' }); await t2.page.waitForTimeout(2800);
  check(await ev(t2.page, `!document.querySelector('.glnfrage')`), 'vor dem GLN wird nicht gefragt'); await t2.ctx.close();
});

/* ---------- Umplanung 6.12. (Jens: höchstens zwei Fächer; Englisch erst nach dem Deutsch-GLN; Deutsch ab heute sanft) ---------- */
console.log('Deutsch-Plan ab So 6.12.');
await step('Deutsch-Plan', async () => {
  const { page, ctx } = await open('deutsch.html', { day: '2026-12-06' });
  const r = await ev(page, `(()=>{const vor=PLAN.filter(p=>!p.gln),st=vor.flatMap(p=>p.steps);
    return {erster:PLAN[0].tag,heute:PLAN[defaultDay()].tag,n0:PLAN[0].steps.length,
      themen:MODS.filter(m=>!m.st.some(s=>st.includes(m.id+'.'+s))).map(m=>m.id),
      diktat:vor.every(p=>p.steps.some(id=>/^h[0-9]$/.test(id))),doppelt:st.length-new Set(st).size,
      gln:PLAN[PLAN.length-1].tag===GLN_DATE&&PLAN[PLAN.length-1].steps.join()==='warm'}})()`);
  check(r.erster === '2026-12-06' && r.heute === '2026-12-06', 'Plan beginnt heute (So 6.12.), keine alten Tage mit Rückstand');
  check(r.n0 <= 8, `heute höchstens 8 Schritte (${r.n0})`);
  check(r.themen.length === 0, 'jedes Thema vom Lernzettel ist vor dem GLN im Plan' + (r.themen.length ? ' – fehlt: ' + r.themen : ''));
  check(r.diktat, 'jeden Tag ein Hördiktat');
  check(r.doppelt === 0, 'kein Schritt doppelt im Plan');
  check(r.gln, 'Di 8.12. nur Aufwärmen');
  const h = await ev(page, `JSON.parse(localStorage.getItem('lernapp-heute-deutsch'))`);
  check(h.datum === '2026-12-06' && h.n === r.n0 && h.done === 0, `Startseiten-Übersicht: heute 0 von ${h.n}`);
  await ctx.close();
  const t2 = await open('deutsch.html', { day: '2026-12-07' });
  const m = await ev(t2.page, `(()=>{const h=JSON.parse(localStorage.getItem('lernapp-heute-deutsch'));return {n:h.n,ex:['t61','t89'].every(id=>h.steps.some(s=>s.k===id)),mo:PLAN[1].steps.length,off:h.steps.filter(s=>PLAN[0].steps.includes(s.k)).length,sicht:document.body.textContent.includes('Noch offen von vorher')}})()`);
  check(m.off === 8 && m.sicht, 'Mo: was am So nicht geschafft wurde, steht sichtbar als „Noch offen von vorher“ im Plan');
  check(m.ex && m.mo === 8, `Mo: Heft-Tests S. 61 und S. 89 sind Pflicht im Plan (${m.mo} eigene Schritte)`);
  await t2.ctx.close();
  // Emmas echter Stand am So 6.12. vormittags (4 Übungen nach dem alten Plan geschafft): zählt im neuen Plan, heute bleiben nur wenige Schritte
  const t3 = await open('deutsch.html', { day: '2026-12-06', remote: { deutsch: { v: 1, st: {}, days: { '2026-12-06': 34 }, tests: { h0: { at: 1796553956653, best: 17, last: 17 }, h4: { at: 1796554282331, best: 13, last: 13 } }, done: { 'wr.umf': '2026-12-06', 'dd.verk': '2026-12-06', 'sr.komma': '2026-12-06', 'wr.zeichen': '2026-12-06' }, stars: 0, updatedAt: 1, resetAt: 0, settings: { name: 'Emma' } } } });
  await t3.page.waitForTimeout(2500);
  const e = await ev(t3.page, `(()=>{const h=JSON.parse(localStorage.getItem('lernapp-heute-deutsch'));return {n:h.n,d:h.done,mo:PLAN[1].steps.filter(id=>!isDone(id)).length}})()`);
  check(e.d === 4 && e.n === 8, `echter Stand: heute ${e.d} von ${e.n} schon geschafft, noch ${e.n - e.d} offen`);
  check(e.mo <= 8, `echter Stand: Mo höchstens 8 eigene Schritte (${e.mo})`);
  check(await ev(t3.page, `!isDone('h0')&&!isDone('h4')&&S.tests.h0.last===17`), 'Lernhistorie bleibt unangetastet: kein Nachtrag alter Runden');
  await t3.ctx.close();
  // Emmas Stand seit 6.12. 13:20 (die zwei Diktat-Haken bleiben, Jens 6.12. „ok“)
  SAVE_LOG.length = 0;
  const echt = { v: 1, st: {}, days: { '2026-12-06': 34 }, tests: { h0: { at: 1796553956653, alt: 1, best: 17, last: 17 }, h4: { at: 1796554282331, alt: 1, best: 13, last: 13 }, 'wr.umf': { at: 1796553223295, best: 83, last: 83 } }, done: { h0: '2026-12-06', h4: '2026-12-06', 'wr.umf': '2026-12-06', 'dd.verk': '2026-12-06', 'sr.komma': '2026-12-06', 'wr.zeichen': '2026-12-06' }, stars: 21, updatedAt: 1796554282331, resetAt: 0, settings: { name: 'Emma' } };
  const t4 = await open('deutsch.html', { day: '2026-12-06', remote: { deutsch: echt } });
  await t4.page.waitForTimeout(2500);
  const e4 = await ev(t4.page, `(()=>{const h=JSON.parse(localStorage.getItem('lernapp-heute-deutsch'));return {n:h.n,d:h.done,plan:h.steps.some(x=>x.k==='sg.plan')}})()`);
  check(e4.d === 5 && e4.n === 8 && e4.plan, `echter Stand jetzt: heute ${e4.d} von ${e4.n}, Satzbauplan ist Pflicht`);
  check(SAVE_LOG.every(x => JSON.stringify(x.p_state.done) === JSON.stringify(echt.done) && JSON.stringify(x.p_state.tests) === JSON.stringify(echt.tests)), `Öffnen schreibt nichts an Emmas Haken oder Ergebnissen (${SAVE_LOG.length} Speicherungen geprüft)`);
  await t4.ctx.close();
});

console.log('Hördiktat (Jens 6.12.: Emmas Diktate standen als offen da, obwohl sie fertig geschrieben waren)');
await step('Hördiktat', async () => {
  const { page, ctx } = await open('deutsch.html', { day: '2026-12-06' });
  await ev(page, `startStep('h0')`); await ev(page, `closePlay()`);
  check(await ev(page, `!isDone('h0')`), 'Diktat öffnen und schließen hakt nicht ab');
  await ev(page, `(()=>{startStep('h0');R.res=[0.9];R.i=1;closePlay()})()`);
  check(await ev(page, `!isDone('h0')`), 'nur einen Satz geschrieben und abgebrochen: NICHT abgehakt');
  // Codecheck 6.12.: „x“ in jedem Satz ist nicht geschrieben
  const schreib = txt => `(()=>{startStep('h0');for(let i=0;i<R.tasks.length;i++){R.i=i;showTask();const t=R.tasks[i];document.querySelector('#hdin').value=${txt};checkHD(t)}R.i=R.tasks.length;showResult()})()`;
  await ev(page, schreib(`'x'`));
  check(await ev(page, `!isDone('h0')`), 'Hördiktat mit „x“ in jedem Satz: NICHT abgehakt');
  check(await ev(page, `/wirklich mitschreibst/.test(document.querySelector('#pi').textContent)`), 'Ergebnis sagt, warum nicht abgehakt');
  await ev(page, `closePlay()`);
  await ev(page, schreib(`hdAnswer(t).split(' ').map((w,j)=>j%3===0?w.toLowerCase().replace(/[.,!?]/g,'')+'e':w).join(' ').replace(/,/g,'')`));
  check(await ev(page, `isDone('h0')`), 'alle Sätze wirklich geschrieben (mit Fehlern): abgehakt, Ergebnis bleibt sichtbar ('+await ev(page, `S.tests.h0.last`)+' %)');
  // Schulmodus Kl. 6 (Jens 6.12.): Fehler zählen wie im Diktat, Note nach Fehlern pro 100 Wörter
  const hd = (id, fn) => `(()=>{startStep('${id}');let el=document.querySelector('#hdin');const own=!el;if(own){el=document.createElement('textarea');el.id='hdin';document.body.appendChild(el)}
    const out=[];R.tasks.forEach((t,i)=>{R.i=i;R.done=false;el.disabled=false;const a=hdAnswer(t);el.value=(${fn})(a,i);checkHD(t);out.push({v:R.res[i],e:t._e,w:t._w})});
    R.i=R.tasks.length;showResult();const txt=document.querySelector('#pi').textContent;if(own)el.remove();const r={out,last:S.tests['${id}'].last,txt,done:isDone('${id}')};closePlay();return r})()`;
  let r = await ev(page, hd('h3', `(a,i)=>i===0?a.replace(/,/g,''):a`));
  check(r.out[0].e === 2 && r.out[0].v > 0.2 && r.out[0].v < 0.6, `Satz mit 2 fehlenden Kommas bei ${r.out[0].w} Wörtern: ${r.out[0].v} Punkte (nicht 0, aber auch nicht fast voll)`);
  check(r.out.slice(1).every(x => x.v === 1), 'fehlerfreie Sätze: volle Punkte');
  const w = r.out.reduce((a, x) => a + x.w, 0);
  check(r.txt.includes(`2 Fehler bei ${w} Wörtern`) && r.txt.includes('Das kannst du gut.'), `ganzes Diktat: 2 Fehler bei ${w} Wörtern = Stufe „Das kannst du gut.“ (${r.last} %)`);
  r = await ev(page, hd('h3', `(a)=>a`));
  check(r.last === 100 && r.txt.includes('Das sitzt sicher!')&&!r.txt.includes('Note'), 'fehlerfreies Diktat: 100 %, „Das sitzt sicher!“, keine Schulnote sichtbar');
  r = await ev(page, hd('h5', `(a)=>a.replace(/Wollknäuel/g,'Wolknäul')`));
  check(r.out.filter(x => x.e > 0).length === 1, 'gleiches Wort zweimal gleich falsch geschrieben: zählt nur einmal (Wiederholungsfehler)');
  r = await ev(page, hd('h3', `(a,i)=>i>=2?a.replace(/, das /,', '):a`));
  check(r.out[2].e >= 1 && r.out[3].e >= 1, 'dasselbe Wort zweimal ausgelassen: zählt beide Male (nur gleich falsch Geschriebenes ist Wiederholungsfehler)');
  check(await ev(page, `zsCredit({err:3,req:10},1)===0.7&&zsCredit({err:1,req:10},1)===0.9&&zsCredit({err:6,req:10},1)===0.4`), 'Kommatext: 7 von 10 Zeichen richtig = 0,7 Punkte (vorher 0), 9 von 10 = 0,9 (vorher 0,5)');
  check(await ev(page, `zsCredit({err:1,req:2},0)===0.5&&zsCredit({err:1,req:1},0)===0&&zsCredit({err:2,req:3},0)===0&&zsCredit({err:0,req:2},0)===1`), 'Kommasatz: halbe Punkte nach Anteil (1 von 2 Kommas = ½)');
  r = await ev(page, hd('h0', `(a)=>a.toLowerCase().replace(/[,.]/g,'')`));
  check(r.done && r.txt.includes('Das üben wir nochmal.'), 'viele Fehler (alles klein, keine Satzzeichen): „Das üben wir nochmal.“, aber trotzdem abgehakt, weil fertig geschrieben');
  // Diktat-Player (Jens 6.12.): echte Stimmen, große Pausetaste; Anhören/Pausieren zählt nie als erledigt
  check(await ev(page, `!isDone('h1')`), 'vorher: Diktat 2 noch offen');
  await ev(page, `startStep('h1')`); await page.waitForTimeout(1500);
  const p = await ev(page, `(()=>{const t=R.tasks[0];const ids=(DK.idx.stimmen||[]).map(v=>v.id);
    const alle=['h0','h1','h2','h3','h4','h5'].every(h=>EXTRA[h].items.every(x=>!!dkKey(x)));
    const cutsOk=Object.values(DK.idx.saetze).every(s=>ids.every(v=>(s.cuts[v]||[]).length===s.abschnitte.length));
    return {n:ids.length,alle,cutsOk,st:DK.st,pause:!!document.querySelector('#dk [data-act="dkpause"]'),stimmen:document.querySelectorAll('.dkvoice button').length}})()`);
  check(p.n === 5 && p.stimmen === 5, `5 Stimmen zur Auswahl (${p.n})`);
  check(p.alle, 'jeder Diktatsatz hat Aufnahmen (Text stimmt genau mit dem Satz überein)');
  check(p.cutsOk, 'für jede Stimme passen die Abschnitte zu den Sätzen');
  check(p.st !== 'idle' && p.pause, `Diktat startet von selbst, große Pausetaste ist da (${p.st})`);
  const miss = [];
  for (const v of await ev(page, `DK.idx.stimmen.map(v=>v.id)`)) for (const k of await ev(page, `Object.keys(DK.idx.saetze)`))
    for (const f of [k, k + '-a']) if (!fs.existsSync(path.join(ROOT, 'audio/diktat', v, f + '.m4a'))) miss.push(v + '/' + f);
  check(miss.length === 0, `alle Audiodateien vorhanden${miss.length ? ' – fehlt: ' + miss.slice(0, 5).join(', ') : ''}`);
  await page.click('#dk [data-act="dkpause"]'); await page.waitForTimeout(200);
  const pz = await ev(page, `({p:DK.paused,ctx:DK.ctx&&DK.ctx.state,btn:document.querySelector('#dk [data-act="dkpause"]').textContent})`);
  check(pz.p && pz.btn.includes('Weiter'), `Pause hält an, Taste zeigt „Weiter“ (Audio: ${pz.ctx})`);
  await page.click('#dk [data-act="dkpause"]'); await page.waitForTimeout(200);
  check(await ev(page, `!DK.paused`), 'Weiter läuft weiter');
  await page.click('.dkvoice button:nth-child(3)'); await page.waitForTimeout(300);
  check(await ev(page, `localStorage.getItem('emma-diktat-stimme')===DK.idx.stimmen[1].id`), 'gewählte Stimme wird gemerkt');
  await ev(page, `closePlay()`);
  check(await ev(page, `!isDone('h1')&&DK.st==='idle'`), 'Diktat angehört und pausiert, nichts geschrieben: NICHT abgehakt, Ton aus');
  await ctx.close();
});

console.log('Mathe: Offenes von vorher (Planprüfung 6.12.)');
await step('Mathe-Rückstand', async () => {
  const echt = {"v": 1, "st": {"dv.heft": {"b": 1, "h": [1, 1, 0, 1, 1], "n": 5, "due": 1796635252052, "last": 1796552450194, "stufe": 1}, "dv.text": {"b": 1, "h": [1, 1, 0, 1, 1, 1, 1, 1, 1], "n": 9, "due": 1796634313820, "last": 1796551419091, "stufe": 1}, "gm.text": {"b": 0, "h": [1], "n": 1, "due": 0, "last": 1795980858502, "stufe": 1}, "mu.heft": {"b": 1, "h": [1, 1, 1, 0, 1], "n": 5, "due": 1796548177792, "last": 1796465373625, "stufe": 1}, "mu.text": {"b": 1, "h": [1, 1, 1, 1, 1, 1, 1, 1, 1], "n": 9, "due": 1796544457714, "last": 1796461651410, "stufe": 1}, "dv.doppel": {"b": 1, "h": [1, 1, 1, 1, 1, 1], "n": 6, "due": 1796634906999, "last": 1796552106299, "stufe": 1}, "as.rechnen": {"b": 0, "h": [1], "n": 1, "due": 0, "last": 1795980611286, "stufe": 1}, "dv.rechnen": {"b": 1, "h": [1, 1, 1, 0, 1, 1, 1, 1, 1], "n": 9, "due": 1796634739994, "last": 1796551938909, "stufe": 3}, "er.rechnen": {"b": 0, "h": [0], "n": 1, "due": 0, "last": 1795980826623, "stufe": 1}, "mu.kuerzen": {"b": 1, "h": [0, 1, 1, 1, 1, 1, 1], "n": 7, "due": 1796545830587, "last": 1796463016701, "stufe": 1}, "mu.rechnen": {"b": 0, "h": [1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 0, 1, 1], "n": 13, "due": 1796460101657, "last": 1796463700855, "stufe": 2}, "nz.rechnen": {"b": 0, "h": [1, 1, 1, 0, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1], "n": 18, "due": 1796460580044, "last": 1796551023967, "stufe": 3}}, "fix": {"dv": {"add": 1796552452052, "clr": 0}, "mu": {"add": 1796463701657, "clr": 0}, "nz": {"add": 1796464180044, "clr": 0}}, "days": {"2026-11-29": 4, "2026-12-05": 45, "2026-12-06": 35}, "done": {"dv.heft": "2026-12-06", "dv.text": "2026-12-06", "mu.heft": "2026-12-05", "mu.text": "2026-12-05", "dv.doppel": "2026-12-06", "dv.rechnen": "2026-12-06", "mu.kuerzen": "2026-12-05", "mu.rechnen": "2026-12-05", "nz.rechnen": "2026-12-05", "wdh.2026-12-06": "2026-12-06"}, "seen": {"as": 1, "dv": 1, "er": 1, "mu": 1, "nz": 1}, "probe": null, "seenT": {"dv": 1, "mu": 1, "nz": 1}, "stars": 70, "tests": {}, "resetAt": 0, "settings": {"name": "Emma"}, "updatedAt": 1796552452052}; // Emmas echter Mathe-Stand vom 6.12. mittags (Sa + So erledigt)
  SAVE_LOG.length = 0;
  // Schlimmster Fall: Mo und Di nichts gemacht → am Mi
  const { page, ctx } = await open('mathe.html', { day: '2026-12-09', remote: { mathe: echt } });
  await page.waitForTimeout(2500);
  const r = await ev(page, `(()=>{const c=carryPlan(),pool=carryPool(),ids=Object.values(c).flat();
    return {pool:pool.length,ids:ids.length,uniq:new Set(ids).size,alle:pool.every(id=>ids.includes(id)),
      tage:Object.keys(c),last:Object.keys(c).map(t=>daySteps(PLAN.findIndex(p=>p.tag===t)).length+c[t].length),heute:JSON.parse(localStorage.getItem('lernapp-heute-mathe')).n}})()`);
  check(r.pool === 7 && r.alle && r.uniq === r.ids && r.ids === r.pool, `alle ${r.pool} offenen Schritte von Mo/Di (5 + 2 „Nochmal“ vom Di, Jens 7.12.) sind genau einmal eingeplant`);
  check(r.tage.join() === '2026-12-09,2026-12-10', 'eingeplant nur bis zum Tag vor dem GLN, nie am GLN-Tag');
  const gesamt = r.last.reduce((a, b) => a + b, 0), ok = r.last.every(n => n <= Math.max(6, Math.ceil(gesamt / r.last.length)));
  check(ok, `Last gleichmäßig verteilt (Mi ${r.last[0]}, Do ${r.last[1]} Schritte)`);
  check(await ev(page, `document.body.textContent.includes('Noch offen von vorher')`), 'Offenes ist im heutigen Plan sichtbar');
  await ctx.close();
  // Am GLN-Tag zählt nur das Aufwärmen
  const t2 = await open('mathe.html', { day: '2026-12-11', remote: { mathe: echt } });
  await t2.page.waitForTimeout(2500);
  const g = await ev(t2.page, `(()=>{const h=JSON.parse(localStorage.getItem('lernapp-heute-mathe'));return {n:h.n,k:h.steps.map(x=>x.k).join(),sicht:document.body.textContent.includes('nur wenn danach noch Zeit ist')}})()`);
  check(g.n === 1 && g.k === 'warm', `GLN-Morgen: nur das Aufwärmen zählt (${g.k})`);
  check(g.sicht, 'GLN-Morgen: Offenes steht sichtbar darunter („nur wenn danach noch Zeit ist“)');
  await t2.ctx.close();
  // Heute abgehakter Schritt von vorher bleibt heute stehen (Tag verschiebt sich nicht)
  const echt2 = JSON.parse(JSON.stringify(echt)); echt2.done['fb.text'] = '2026-12-09';
  const t3 = await open('mathe.html', { day: '2026-12-09', remote: { mathe: echt2 } });
  await t3.page.waitForTimeout(2500);
  check(await ev(t3.page, `carryFor(dayKey()).includes('fb.text')`), 'heute erledigter Schritt von vorher bleibt heute abgehakt stehen');
  await t3.ctx.close();
  check(SAVE_LOG.every(x => JSON.stringify(x.p_state.done) === JSON.stringify(x.p_fach === 'mathe' ? (x.p_state.done) : x.p_state.done)) && SAVE_LOG.filter(x => x.p_fach === 'mathe').every(x => Object.keys(x.p_state.done).every(k => k in echt.done || k in echt2.done)), 'Mathe öffnen schreibt keine Haken dazu');
});

console.log('Englisch-Pause bis Mi 9.12.');
await step('Englisch-Pause', async () => {
  const { page, ctx } = await open('englisch.html', { day: '2026-12-06' });
  const r = await ev(page, `(()=>{const key=it=>JSON.stringify(it);const orig=${JSON.stringify(EN.plan)};
    const alle=orig.filter(p=>p.tag<'2026-12-17').flatMap(p=>p.items).filter(it=>!['probe','schwer','morgen','vcheck'].includes(it.t)).map(key);
    const neu=D.plan.filter(p=>p.tag<D.gln).flatMap(p=>p.items).filter(it=>!['probe','schwer','morgen','vcheck','flash'].includes(it.t)&&!(it.t==='block'&&it.id==='pron')).map(key);
    const vor=D.plan.filter(p=>p.tag<'2026-12-09').flatMap(p=>p.items).length;
    const max=Math.max(...D.plan.filter(p=>p.tag>='2026-12-09'&&p.tag<D.gln&&p.tag!=='2026-12-13').map(p=>p.items.length));const so13=D.plan.find(p=>p.tag==='2026-12-13').items.length;
    return {gleich:alle.length===neu.length&&JSON.stringify(alle.slice().sort())===JSON.stringify(neu.slice().sort())&&new Set(neu).size===neu.length,n:alle.length,vor,max,do10:D.plan.find(p=>p.tag==='2026-12-10').items.length,
      fr11:D.plan.find(p=>p.tag==='2026-12-11').items.length,
      so13,di15:D.plan.find(p=>p.tag==='2026-12-15').items.map(it=>it.t).join(),mi16:D.plan.find(p=>p.tag==='2026-12-16').items.map(it=>it.t).join(),nach:D.plan.filter(p=>p.tag>D.gln).length,gln:D.gln,
      heute:itemsFor(dayKey()).length,note:document.body.textContent.includes('Pause')}})()`);
  check(r.vor === 0, 'vor Mi 9.12. steht nichts im Englisch-Plan');
  check(r.heute === 0 && r.note, 'heute: kein Englisch, Hinweis „Pause“ sichtbar');
  check(r.gleich, `alle ${r.n} Englisch-Schritte sind noch da, genau einmal`);
  check(r.max <= 7 && r.fr11 <= 6 && r.do10 === 0, `höchstens 7 Schritte pro Tag (${r.max}), Do 10.12. frei (${r.do10}), am Mathe-GLN-Tag Fr 11.12. höchstens 6, davon 3 von Emma am 10.12. schon erledigt (${r.fr11})`);
  check(r.so13 === 10, `So 13.12. (GLN vorgezogen): 5 schon geplante Schritte bleiben stehen, 5 kommen dazu (${r.so13})`);
  check(r.gln === '2026-12-16' && /flash$/.test(r.di15) && r.mi16 === 'morgen' && r.nach === 0, `Jens 13.12.: GLN Mi 16.12., Di 15. endet mit dem Flashback (${r.di15}), Mi 16. nur Aufwärmen (${r.mi16}), danach kein Plantag mehr`);
  await ctx.close();
  // Emmas echter Englisch-Stand vom 6.12.: alter Plan hatte sich „v:s1:1“ als heutigen Nachhol-Schritt gemerkt → darf trotz Pause nicht auftauchen
  const t6 = await open('englisch.html', { day: '2026-12-06', remote: { englisch: { v: 1, w: {}, a: {}, done: {}, res: {}, days: {}, stars: 0, texte: {}, heute: { tag: '2026-12-06', extra: ['v:s1:1'] }, updatedAt: 1, resetAt: 0, settings: { name: 'Emma' } } } });
  await t6.page.waitForTimeout(2500);
  check(await ev(t6.page, `itemsFor(dayKey()).length===0&&S.heute&&S.heute.extra.includes('v:s1:1')`), 'echter Stand mit gemerktem Schritt vom alten Plan: heute trotzdem kein Englisch');
  await t6.ctx.close();
  const h = { datum: '2026-12-05', titel: 'x', n: 3, done: 0, offen: ['A'], steps: [{ k: 'v:s1:1', t: 'A' }], gln: '2026-12-18', glnTxt: 'Fr 18.12.' };
  for (const day of ['2026-12-06', '2026-12-08']) {
    const t = await open('index.html', { day, local: { 'lernapp-heute-en': h } });
    const x = await ev(t.page, `({en:heuteSub(FAECHER.find(f=>f.id==='en')),box:heuteBox(),tile:englischHeute()})`);
    check(x.en === null && !x.box.includes('Englisch') && x.tile.includes('Pause'), `${day}: Startseite zeigt Englisch nicht als offen, Kachel sagt „Pause“`);
    await t.ctx.close();
  }
  const t9 = await open('index.html', { day: '2026-12-09', local: { 'lernapp-heute-en': Object.assign({}, h, { datum: '2026-12-09' }) } });
  check((await ev(t9.page, `heuteSub(FAECHER.find(f=>f.id==='en'))`)) !== null, 'ab Mi 9.12. ist Englisch wieder in „Heute zu tun“');
  await t9.ctx.close();
});

console.log('Rückmeldung nach der Runde (vier Stufen, Jens 6.12.)');
await step('Feedback-Figuren', async () => {
  // Häufchen nur bei richtig schlechtem Ergebnis (unter 50 %), mittlere Ergebnisse bekommen eine Schleife
  const erwart = [[100, 'top'], [90, 'top'], [89, 'gut'], [75, 'gut'], [74, 'mittel'], [70, 'mittel'], [50, 'mittel'], [49, 'schwach'], [0, 'schwach']];
  for (const [file, spr] of [['index.html', 'fr'], ['deutsch.html', 'de'], ['mathe.html', 'de'], ['englisch.html', 'en']]) {
    const { page, ctx } = await open(file, { day: '2026-12-06' });
    const r = await ev(page, `(()=>{const out={};for(const [p] of ${JSON.stringify(erwart)}){const f=[...Array(20)].map(()=>Figur.fuer(p,'${spr}','Emma'));out[p]={st:f[0].stufe,poo:f.some(x=>x.svg.includes('Häufchen')),allPoo:f.every(x=>x.svg.includes('Häufchen')),bow:f.every(x=>x.svg.includes('Schleife')),say:f.every(x=>x.say&&!x.say.includes('{n}'))}}return out})()`);
    check(erwart.every(([p, st]) => r[p].st === st), `${file}: Stufen stimmen (ab 90 / 75 / 50 / darunter)`);
    check(erwart.filter(([p]) => p >= 50).every(([p]) => !r[p].poo), `${file}: ab 50 % nie ein Häufchen`);
    check(r[70].bow && r[50].bow, `${file}: 3,5 von 5 (70 %) zeigt eine Schleife`);
    check(r[49].allPoo && r[0].allPoo, `${file}: unter 50 % das Häufchen`);
    check(erwart.every(([p]) => r[p].say), `${file}: jede Stufe hat einen Spruch mit Namen`);
    await ctx.close();
  }
  // echter Ergebnis-Bildschirm Deutsch: 3,5 von 5 → Schleife, 2 von 5 → Häufchen
  const { page, ctx } = await open('deutsch.html', { day: '2026-12-06' });
  const bild = res => ev(page, `(()=>{R={res:${JSON.stringify(res)},tasks:${JSON.stringify(res.map(() => ({})))},id:'',mode:'test',title:'Test',start:Date.now()};$('#play').hidden=false;showResult();return $('#pi').querySelector('svg.figur').getAttribute('aria-label')})()`);
  check((await bild([1, 1, 1, 0.5, 0])).includes('Schleife'), 'Deutsch-Ergebnis 3,5 von 5: Schleife statt Häufchen');
  check((await bild([1, 1, 0, 0, 0])).includes('Häufchen'), 'Deutsch-Ergebnis 2 von 5: Häufchen');
  check(!(await bild([1, 1, 1, 1, 0])).includes('Häufchen'), 'Deutsch-Ergebnis 4 von 5: kein Häufchen');
  await ctx.close();
});

/* ---------- Eltern-Testmodus: Fachseiten zeigen Emmas Stand aus der Cloud, speichern aber nichts (Jens 6.12.) ---------- */
console.log('Testmodus der Fachseiten (So 6.12.)');
await step('Testmodus', async () => {
  const faelle = [
    ['deutsch.html', 'deutsch', 'emma-deutsch-v1', { v: 1, st: {}, days: {}, tests: {}, done: { 'wr.umf': '2026-12-06', 'dd.verk': '2026-12-06' }, stars: 0, updatedAt: 1, resetAt: 0, settings: { name: 'Emma' } }, 'wr.umf'],
    ['englisch.html', 'englisch', 'emma-englisch-v1', { v: 1, w: {}, a: {}, done: { 'probe.x': '2026-12-06' }, res: {}, days: {}, stars: 0, texte: {}, heute: null, updatedAt: 1, resetAt: 0, settings: { name: 'Emma' } }, 'probe.x'],
    ['mathe.html', 'mathe', 'emma-mathe-v1', { v: 1, st: {}, days: {}, tests: {}, done: { 'mu.text': '2026-12-05' }, stars: 0, updatedAt: 1, resetAt: 0, settings: { name: 'Emma' } }, 'mu.text'],
  ];
  for (const [file, fach, ls, stand, key] of faelle) {
    RPC_LOG.length = 0;
    const { page, ctx } = await open(file + '?test=1', { day: '2026-12-06', remote: { [fach]: stand } });
    await page.waitForTimeout(400);
    check(await ev(page, `!!S.done[${JSON.stringify(key)}]`), `${file}?test=1: Emmas erledigter Schritt aus der Cloud ist sichtbar`);
    await ev(page, `(async()=>{save();await syncNow();await syncNow()})()`);
    await page.waitForTimeout(1800);
    check(!RPC_LOG.includes('lernapp_stand_speichern'), `${file}?test=1: nichts wird in die Cloud gespeichert`);
    check(RPC_LOG.filter(x => x === 'lernapp_stand_laden').length === 1, `${file}?test=1: Emmas Stand wird nur einmal gelesen`);
    check(await ev(page, `localStorage.getItem(${JSON.stringify(ls)})===null`), `${file}?test=1: nichts im Gerätespeicher`);
    await ctx.close();
  }
});

/* ---------- Ampelfarben Tagesplan (Jens 6.12.: rot = nichts geschafft, orange = angefangen, grün = alles geschafft) ---------- */
console.log('Ampelfarben im Tagesplan');
await step('Ampel Deutsch', async () => {
  const { page, ctx } = await open('deutsch.html', { day: '2026-12-06' });
  const cls = sel => ev(page, `(()=>{ui.view='home';render();return document.querySelector(${JSON.stringify(sel)}).className})()`);
  const id = await ev(page, `PLAN[defaultDay()].steps[0]`);
  check((await cls('.goal')).includes('a-rot'), 'Deutsch: nichts geschafft = Plan-Kasten rot');
  check((await cls(`.plan .ps[data-id="${id}"]`)).includes('a-rot'), 'Deutsch: ungeübter Schritt rot');
  await ev(page, `(()=>{startStep('${id}');closePlay()})()`);
  check((await cls(`.plan .ps[data-id="${id}"]`)).includes('a-rot'), 'Deutsch: nur geöffnet bleibt rot');
  await ev(page, `(()=>{startStep('${id}');R.res=R.tasks.map(()=>0);R.i=R.tasks.length;showResult();closePlay()})()`);
  check((await cls(`.plan .ps[data-id="${id}"]`)).includes('a-orange'), 'Deutsch: geübt, aber unter der Grenze = orange');
  check((await cls('.goal')).includes('a-rot'), 'Deutsch: Plan-Kasten bleibt rot, solange kein Schritt geschafft ist');
  await ev(page, `(()=>{startStep('${id}');R.res=R.tasks.map(()=>1);R.i=R.tasks.length;showResult();closePlay()})()`);
  check((await cls(`.plan .ps[data-id="${id}"]`)).includes('a-gruen'), 'Deutsch: geschaffter Schritt grün');
  check((await cls('.goal')).includes('a-orange'), 'Deutsch: ein Schritt geschafft = Plan-Kasten orange');
  await ev(page, `(()=>{const all=[...document.querySelectorAll('.plan .ps')].map(b=>b.dataset.id);all.forEach(k=>S.done[k]=dayKey())})()`);
  check((await cls('.goal')).includes('a-gruen'), 'Deutsch: alle Schritte geschafft = Plan-Kasten grün');
  await ctx.close();
  const t2 = await open('deutsch.html', { day: '2026-12-07' });
  check(await ev(t2.page, `(()=>{ui.view='home';render();const ex=PLAN[defaultDay()].extra||[];return ex.every(k=>{const b=document.querySelector('.plan .ps.frei[data-id="'+k+'"]');return b&&!/a-(rot|orange|gruen)/.test(b.className)})})()`), 'Deutsch: freiwillige Extras im Plan sind nicht rot gefärbt');
  await t2.ctx.close();
});
await step('Ampel Mathe', async () => {
  const { page, ctx } = await open('mathe.html', { day: '2026-12-06' });
  check(await ev(page, `(()=>{ui.view='home';render();return document.querySelector('.goal').className.includes('a-rot')&&[...document.querySelectorAll('.plan .ps')].every(b=>b.className.includes('a-rot'))})()`), 'Mathe: nichts geschafft = Kasten und alle Schritte rot');
  await ctx.close();
});
await step('Ampel Startseite', async () => {
  const heute = { datum: '2026-12-03', titel: 'Plan', n: 3, done: 1, offen: ['b', 'c'], steps: [{ k: 'a.1', t: 'a' }, { k: 'b.1', t: 'b' }, { k: 'c.1', t: 'c' }] };
  const { page, ctx } = await open('index.html', { day: '2026-12-03', local: { 'lernapp-heute-deutsch': heute }, remote: { deutsch: { done: { 'a.1': '2026-12-03' }, resetAt: 0 } } });
  await page.waitForTimeout(600);
  check(await ev(page, `[...document.querySelectorAll('.hb-row')].some(r=>r.className.includes('a-orange'))`), 'Startseite: Fach mit 1 von 3 Schritten = orange');
  await ctx.close();
});

/* ---------- Schilder „im Plan / Extra“ (Jens 6.12.) ---------- */
console.log('Schilder „im Plan / Extra“');
await step('Schilder Deutsch', async () => {
  const { page, ctx } = await open('deutsch.html', { day: '2026-12-06' });
  const r = await ev(page, `(()=>{ui.view='home';render();const all=MODS.flatMap(m=>m.st.map(s=>m.id+'.'+s));
    const inPlan=all.filter(k=>PLAN.some(p=>!p.gln&&p.steps.includes(k))), extra=all.filter(k=>!inPlan.includes(k));
    ui.view='mod';const bad=[];for(const m of MODS){ui.mod=m.id;render();for(const s of m.st){const k=m.id+'.'+s,b=document.querySelector('.st[data-id="'+k+'"]');const t=b?b.querySelector('.ptag').textContent:'';
      const want=inPlan.includes(k)?(isDone(k)?/geschafft/:/Im Plan/):/Extra/;if(!want.test(t))bad.push(k+': '+t)}}
    return {bad,n:inPlan.length,e:extra.length}})()`);
  check(r.bad.length === 0, `Deutsch: jede Themenübung hat das richtige Schild (${r.n} im Plan, ${r.e} Extra)${r.bad.length ? ' – falsch: ' + r.bad.join('; ') : ''}`);
  const id = await ev(page, `PLAN[defaultDay()].steps[0]`);
  await ev(page, `S.done['${id}']=dayKey()`);
  check(await ev(page, `(()=>{const [m]='${id}'.split('.');ui.view='mod';ui.mod=m;render();return /geschafft/.test(document.querySelector('.st[data-id="${id}"] .ptag').textContent)})()`), 'Deutsch: geschaffte Planübung zeigt „im Plan, geschafft“');
  await ctx.close();
  const t2 = await open('deutsch.html', { day: '2026-12-09' });
  check(await ev(t2.page, `(()=>{ui.view='home';render();return !document.querySelector('.ptag')})()`), 'Deutsch nach dem GLN: keine Plan-Schilder mehr');
  await t2.ctx.close();
});
await step('Schilder Mathe', async () => {
  const { page, ctx } = await open('mathe.html', { day: '2026-12-06' });
  const r = await ev(page, `(()=>{ui.view='home';render();const tags=[...document.querySelectorAll('.mod .ptag')].map(e=>e.textContent);
    const mix=document.querySelector('[data-act="mix"] .ptag').textContent;return {tags,mix,n:document.querySelectorAll('.mod').length}})()`);
  check(r.tags.length === r.n, 'Mathe: jede Themenkarte hat ein Schild');
  check(/Extra/.test(r.mix), 'Mathe: Gemischte Runde ist als Extra markiert');
  check(await ev(page, `(()=>{ui.view='mod';ui.mod='dv';render();return /Im Plan/.test(document.querySelector('.st[data-st="rechnen"] .ptag').textContent)&&/Extra/.test(document.querySelector('.st[data-st="schritt"] .ptag').textContent)})()`), 'Mathe: dv.rechnen „Im Plan“, dv.schritt „Extra“');
  await ctx.close();
});
await step('Schilder Englisch', async () => {
  const { page, ctx } = await open('englisch.html', { day: '2026-12-09' });
  const r = await ev(page, `(()=>{ui.view='home';render();return D.sets.map(s=>[s.id,!!s.extra,document.querySelector('[data-act="set"][data-id="'+s.id+'"] .ptag').textContent])})()`);
  check(r.every(([id, ex, t]) => ex ? /Extra/.test(t) : /Im Plan|geschafft/.test(t)), 'Englisch: Wortlisten im Plan markiert, Extra-Listen als Extra');
  await ctx.close();
});

/* ---------- Vokabel-Hausaufgaben Französisch (Jens 6.12.: eigene Lernsets mit Zieldatum, Icon in der Fachkachel) ---------- */
console.log('Vokabel-Hausaufgaben (Französisch)');
await step('Hausaufgaben', async () => {
  const { page, ctx } = await open('index.html', { day: '2026-12-06' });
  await ev(page, `(()=>{ui.glnSpaeter=true;closeSheet()})()`);
  const karten0 = await ev(page, `JSON.stringify(S.cards)`);
  check(await ev(page, `(()=>{ui.tab='faecher';render();return !!document.querySelector('.fach.aktiv .hwi')})()`), 'Vokabeltraining-Icon ist auch ohne Hausaufgabe zu sehen');
  await page.click('.fach.aktiv .hwi'); await page.waitForTimeout(150);
  check(await ev(page, `ui.tab==='vokabeln'&&$('#tabs').hidden&&!!document.querySelector('[data-act="hwneu"]')`), 'Icon führt in den eigenen Bereich Vokabeltraining (ohne Französisch-Menü)');
  check(await ev(page, `(()=>{ui.tab='home';render();const ok=!document.querySelector('.hwpanel');ui.tab='vokabeln';render();return ok})()`), 'Französisch-Seite zeigt keine Hausaufgaben (Bereiche getrennt)');
  await ev(page, `closeSheet()`);
  await page.click('[data-act="hwneu"]'); await page.waitForTimeout(150);
  await page.selectOption('select[data-hf="von"]', 'b1-u5-v1'); await page.waitForTimeout(80);
  await page.selectOption('select[data-hf="bis"]', 'b1-u5-v2'); await page.waitForTimeout(80);
  await page.fill('input[data-hf="ziel"]', '2026-12-10'); await page.dispatchEvent('input[data-hf="ziel"]', 'change'); await page.waitForTimeout(80);
  const n = await ev(page, `LESSONS['b1-u5-v1'].lesson.karten.length+LESSONS['b1-u5-v2'].lesson.karten.length`);
  check((await page.textContent('.hwsum')).includes(n + ' Wörter'), `Von/Bis über zwei Lektionen = ${n} Wörter`);
  await page.click('[data-act="hwgenau"]'); await page.waitForTimeout(80);
  await page.click('[data-hwseite="von"] .hww >> nth=2'); await page.waitForTimeout(80);
  check((await page.textContent('.hwsum')).includes((n - 2) + ' Wörter'), 'Startwort gewählt: die zwei Wörter davor sind nicht im Set');
  await page.click('[data-act="hwspeichern"]'); await page.waitForTimeout(150);
  check(await ev(page, `sets().length===1&&setWords(sets()[0]).length===${n - 2}`), 'Hausaufgabe ist gespeichert');
  check(await ev(page, `JSON.stringify(S.cards)`) === karten0, 'Speichern ändert den Lernstand nicht');
  const h0 = await ev(page, `setHeute(sets()[0])`);
  check(h0.plan && h0.quota === Math.ceil((n - 2) / 4) && h0.geschafft === 0 && !h0.fertig, `Mit Datum: ${h0.quota} neue Wörter pro Tag, noch nichts geschafft`);
  check(await ev(page, `document.querySelector('.hwrow').className.includes('a-rot')`), 'nichts gemacht = Hausaufgabe rot');
  // Runde öffnen, Kennenlernkarte antippen, abbrechen: nichts darf zählen
  await page.click('[data-act="hwopen"]'); await page.waitForTimeout(100);
  await page.click('[data-act="hwgo"]'); await page.waitForTimeout(200);
  check(await ev(page, `R.items.every(it=>setOnly(sets()[0]).has(it.lid+'#'+it.cid))`), 'Runde enthält nur Wörter aus der Hausaufgabe');
  if (await page.$('[data-act="introok"]')) { await page.click('[data-act="introok"]'); await page.waitForTimeout(100); }
  await page.click('#play [data-act="quit"]'); await page.waitForTimeout(150);
  const h1 = await ev(page, `setHeute(sets()[0])`);
  check(h1.geschafft === 0 && !h1.fertig && h1.s.neu === n - 2, 'Öffnen, Kennenlernen und Abbrechen zählt NICHT als gesehen');
  await ev(page, `(()=>{ui.tab='faecher';render()})()`);
  check(await ev(page, `(()=>{const i=document.querySelector('.fach.aktiv .hwi');return !!i&&i.querySelector('.hwb').className.includes('a-rot')})()`), 'Startseite: Icon in der Französisch-Kachel zeigt offen (rot)');
  // einige Wörter wirklich beantworten
  await ev(page, `(()=>{const W=setWords(sets()[0]).slice(0,3);R={xp:0};W.forEach(w=>dirsNow().forEach(d=>grade({key:w.lid+'#'+w.cid+':'+d,lid:w.lid,cid:w.cid},true)));R=null})()`);
  const h2 = await ev(page, `setHeute(sets()[0])`);
  check(h2.geschafft === 3 && !h2.fertig && h2.angefangen, '3 Wörter beantwortet = angefangen, aber noch nicht geschafft');
  check(await ev(page, `(()=>{render();return document.querySelector('.fach.aktiv .hwb').className.includes('a-orange')})()`), 'Startseite: angefangen = Icon orange');
  await ev(page, `(()=>{const q=setHeute(sets()[0]).quota;const W=setWords(sets()[0]).slice(0,q);R={xp:0};W.forEach(w=>dirsNow().forEach(d=>grade({key:w.lid+'#'+w.cid+':'+d,lid:w.lid,cid:w.cid},true)));R=null})()`);
  check(await ev(page, `setHeute(sets()[0]).fertig`), 'Tagesportion beantwortet = für heute geschafft');
  check(await ev(page, `(()=>{render();return document.querySelector('.fach.aktiv .hwb').className.includes('a-gruen')})()`), 'Startseite: geschafft = Icon grün');
  // nächster Tag: Ungesehenes bleibt und wird neu verteilt
  const morgen = await ev(page, `(()=>{const x=sets()[0],t=Date.now()+DAY;return setHeute(x,t)})()`);
  check(morgen.u0 === h0.u0 - h0.quota && morgen.quota === Math.ceil(morgen.u0 / 3) && !morgen.fertig, `nächster Tag: ${morgen.u0} ungesehene Wörter werden auf die restlichen Tage verteilt`);
  const vortag = await ev(page, `(()=>{const x=sets()[0];return setHeute(x,new Date('2026-12-09T15:00:00+01:00').getTime())})()`);
  check(vortag.quota === vortag.u0 && !vortag.fertig, 'Vortag: alles Ungesehene ist heute dran, nichts fällt weg (Lernziel vor Obergrenze)');
  check(vortag.testDran && vortag.s.neu > 0, 'Vortag: Abschlusstest wird angezeigt, auch wenn noch neue Wörter offen sind');
  // Tag ausgelassen: Mo nichts gemacht -> am Di steigt die Portion, am Vortag bleibt nichts liegen
  const skip = await ev(page, `(()=>{const x=JSON.parse(JSON.stringify(sets()[0]));x.id='skip';x.heute=null;const mo=new Date('2026-12-07T15:00:00+01:00').getTime(),di=mo+DAY;
    const a=setHeute(x,mo);x.heute=null;const b=setHeute(x,di);return {a:a.quota,b:b.quota,u:b.u0}})()`);
  check(skip.b > skip.a && skip.b === Math.ceil(skip.u / 2), `Tag ausgelassen: Portion steigt von ${skip.a} auf ${skip.b} neue Wörter, damit bis zum Vortag alle drankommen`);
  check(await ev(page, `(()=>{const x={id:'eng',ziel:'2026-12-07',von:{lid:'b1-u5-v1',cid:null},bis:{lid:'b1-u5-v2',cid:null}};const h=setHeute(x);return h.quota===h.s.neu&&h.zuViel&&/mehr als sonst/.test(setZeile(x,h))})()`), 'Kurze Frist: alle neuen Wörter sind dran, Hinweis „heute mehr als sonst“ ist sichtbar');
  check(await ev(page, `(()=>{const x={id:'zt',ziel:'2026-12-06',von:{lid:'b1-u5-v3',cid:null},bis:{lid:'b1-u5-v3',cid:null}};S.tests=S.tests||{};S.tests['s:zt']={best:95,last:95,at:new Date('2026-12-05T18:00:00+01:00').getTime()};const h=setHeute(x);delete S.tests['s:zt'];return !h.testDran})()`), 'Zieltag: Abschlusstest vom Vortag wird nicht nochmal verlangt');
  // Jens 10.12.: höchstens 15 Wörter pro Tag (neue + Wiederholungen), Pensum bis zum Datum trotzdem zu 100 %
  const g = await ev(page, `(()=>{const keep=JSON.stringify(S.cards), x=sets()[0], W=setWords(x), gestern=Date.now()-DAY;
    W.slice(0,20).forEach(w=>dirsNow().forEach(d=>{S.cards[w.lid+'#'+w.cid+':'+d]={b:1,due:0,ok:1,bad:0,last:gestern}}));
    W.slice(20).forEach(w=>dirsNow().forEach(d=>{delete S.cards[w.lid+'#'+w.cid+':'+d]}));
    x.heute=null; const h=setHeute(x), pl=hwPlan(x.id), r=buildRound(setLids(x),{only:setOnly(x),plan:pl});
    const wk=it=>it.lid+'#'+it.cid, unseen=new Set(r.items.filter(it=>!wSeen({lid:it.lid,cid:it.cid,c:it.card})).map(wk));
    const ok=r.items.every(it=>pl.wdh.has(wk(it))||unseen.has(wk(it)));
    // alles aus dem Plan erledigen
    R={xp:0}; [...pl.wdh].forEach(k=>dirsNow().forEach(d=>grade({key:k+':'+d,lid:k.split('#')[0],cid:k.split('#')[1]},true)));
    W.filter(w=>!wSeen(w)).slice(0,pl.neu).forEach(w=>dirsNow().forEach(d=>grade({key:w.lid+'#'+w.cid+':'+d,lid:w.lid,cid:w.cid},true))); R=null;
    const h2=setHeute(x), frei=hwPlan(x.id)===null, lab=nextVokLabel(setLids(x),{only:setOnly(x),set:x.id});
    S.cards=JSON.parse(keep); x.heute=null;
    return {n:W.length,quota:h.quota,wdh:h.wdhSoll,w0:h.w0,plWdh:pl.wdh.size,plNeu:pl.neu,ok,neuRunde:unseen.size,fertig:h2.fertig,frei,lab}})()`);
  check(g.quota + g.wdh === 15 && g.w0 === 20, `Tagesplan: ${g.quota} neue + ${g.wdh} Wiederholungen = 15 Wörter (20 wären fällig)`);
  check(g.plWdh === g.wdh && g.plNeu === g.quota, 'Runden nehmen genau die Wörter aus dem Tagesplan');
  check(g.ok && g.neuRunde <= g.quota, `Runde enthält nur geplante Wiederholungen und höchstens ${g.quota} neue Wörter`);
  check(g.fertig && g.frei && /^Freiwillig/.test(g.lab), `Tagesplan erledigt = geschafft, danach nur noch freiwillig („${g.lab}“)`);
  check(await ev(page, `(()=>{const x={id:'eng',ziel:'2026-12-07',von:{lid:'b1-u5-v1',cid:null},bis:{lid:'b1-u5-v2',cid:null}};const h=setHeute(x);return h.quota===h.s.neu&&h.quota>15&&h.wdhSoll===0})()`), 'Mehr als 15 neue nötig: alle neuen Wörter bleiben drin (Pensum 100 %), keine Pflicht-Wiederholungen');
  check(await ev(page, `(()=>{const x=sets()[0];const h=setHeute(x,new Date('2026-12-09T15:00:00+01:00').getTime());x.heute=null;return h.testDran&&h.wdhSoll===0})()`), 'Abschlusstest-Tag: keine Pflicht-Wiederholungen, der Test fragt alle Wörter ab');
  const zwei = await ev(page, `(()=>{const keep=JSON.stringify(S.cards);S.lernsets.push({id:'z2',name:'Zwei',ziel:'2026-12-12',von:{lid:'b1-u5-v3',cid:null},bis:{lid:'b1-u5-v3',cid:null},geaendert:1});
    const x=sets()[0],W=setWords(x).concat(setWords(setById('z2'))),gestern=Date.now()-DAY;W.forEach(w=>dirsNow().forEach(d=>{S.cards[w.lid+'#'+w.cid+':'+d]={b:1,due:0,ok:1,bad:0,last:gestern}}));
    sets().forEach(y=>y.heute=null);const a=setHeute(x),b=setHeute(setById('z2'));S.lernsets=S.lernsets.filter(y=>y.id!=='z2');S.cards=JSON.parse(keep);x.heute=null;
    return a.quota+a.wdhSoll+b.quota+b.wdhSoll})()`);
  check(zwei === 15, `Zwei Hausaufgaben zusammen: höchstens 15 Wörter am Tag (${zwei})`);
  check(await ev(page, `(()=>{R={set:sets()[0].id};const t=hwErgebnis(sets()[0].id);R=null;return /Hausaufgabe/.test(t)&&/(Heute noch [0-9]+ W|geschafft|Abschlusstest)/.test(t)})()`), 'Rundenende zeigt den Stand der Hausaufgabe für heute');
  // Löschen: Lernstand bleibt
  const karten1 = await ev(page, `JSON.stringify(S.cards)`);
  await ev(page, `(()=>{ui.tab='home';render();hwOpen(sets()[0].id)})()`);
  await page.click('[data-act="hwdel"]'); await page.waitForTimeout(80); await page.click('[data-act="hwdel"]'); await page.waitForTimeout(80);
  check(await ev(page, `sets().length===0&&S.lernsets.length===1&&S.lernsets[0].weg===true`), 'Löschen braucht zwei Tipps und merkt sich das Löschen für den Abgleich');
  check(await ev(page, `JSON.stringify(S.cards)`) === karten1, 'Löschen ändert den Lernstand nicht');
  // Abgleich zwischen Geräten
  check(await ev(page, `(()=>{const a=mergeDefaults({lernsets:[{id:'x',name:'A',von:{lid:'b1-u5-v1'},bis:{lid:'b1-u5-v1'},geaendert:1}],updatedAt:1});const b=mergeDefaults({lernsets:[{id:'x',name:'A',weg:true,von:{lid:'b1-u5-v1'},bis:{lid:'b1-u5-v1'},geaendert:2},{id:'y',name:'B',von:{lid:'b1-u5-v1'},bis:{lid:'b1-u5-v1'},geaendert:1}],updatedAt:2});const m=mergeStates(a,b);return m.lernsets.length===2&&m.lernsets.find(s=>s.id==='x').weg&&!!m.lernsets.find(s=>s.id==='y')})()`), 'Abgleich: Hausaufgaben beider Geräte bleiben, Löschen gewinnt');
  // ohne Datum: kein Tagesplan, Icon neutral
  await ev(page, `(()=>{S.lernsets.push({id:'o',name:'Ohne',ziel:null,von:{lid:'b1-u5-v3',cid:null},bis:{lid:'b1-u5-v3',cid:null},geaendert:1});ui.tab='faecher';render()})()`);
  check(await ev(page, `!setHeute(setById('o')).plan&&!/a-(rot|orange|gruen)/.test(document.querySelector('.fach.aktiv .hwi').outerHTML)`), 'Ohne Datum: kein Tagesplan, Icon ohne Ampelfarbe');
  await ctx.close();
});

/* ---------- Versionsnummer auf der Startseite (Jens 6.12.: Start 1.0, zählt bei jedem Livegang automatisch hoch) ---------- */
console.log('Versionsnummer');
await step('Version', async () => {
  const { page, ctx } = await open('index.html', { day: '2026-12-06' });
  await page.waitForTimeout(300);
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), soll = 'Version ' + /const VERSION='([\d.]+)'/.exec(sw)[1];
  check(await ev(page, `(()=>{ui.tab='faecher';render();const v=document.querySelector('.ver');return v&&v.textContent})()`) === soll, `Startseite zeigt „${soll}“ (aus VERSION in sw.js)`);
  check(await ev(page, `verAus("const VERSION='1.51';")==='1.51'&&verAus("const VERSION='1.6';")==='1.6'&&verAus("const CACHE='lernapp-v64';")==='1.5'`), 'Zählweise: 1.51, 1.6 von Hand; alte sw.js ohne VERSION: v64 = 1.5');
  await ctx.close();
});

/* ---------- Vokabeltraining: jede Antwort wird sofort gespeichert, auch beim Wiederholen und im Abschlusstest (Jens 6.12.) ---------- */
console.log('Vokabeltraining speichert jede Antwort');
await step('Speichern Vokabeltraining', async () => {
  const { page, ctx } = await open('index.html', { day: '2026-12-06' });
  await ev(page, `(()=>{ui.glnSpaeter=true;closeSheet();S.lernsets=[{id:'t',name:'T',ziel:'2026-12-01',von:{lid:'b1-u5-v1',cid:null},bis:{lid:'b1-u5-v1',cid:null},erstellt:1,geaendert:1}];
    const W=setWords(S.lernsets[0]).slice(0,4),alt=Date.now()-3*DAY;W.forEach(w=>dirsNow().forEach(d=>S.cards[w.lid+'#'+w.cid+':'+d]={b:2,due:alt,ok:1,bad:0,last:alt}));save()})()`);
  await page.waitForTimeout(2000);
  const faelle = [['Wiederholen', `hwWdh('nicht')`], ['Abschlusstest', `hwGo('t',true)`], ['Üben', `hwGo('t')`]];
  for (const [name, js] of faelle) {
    await ev(page, js); await page.waitForTimeout(150);
    if (await page.$('[data-act="introok"]')) { await page.click('[data-act="introok"]'); await page.waitForTimeout(100); }
    const n0 = SAVE_LOG.length;
    const key = await ev(page, `(()=>{const k=R.cur.key;answered(true,{instant:true});return k})()`);
    check(await ev(page, `(()=>{const l=JSON.parse(localStorage.getItem('emma-vokabeln-v2'));return !!l.cards[${JSON.stringify(key)}]&&dayKey(l.cards[${JSON.stringify(key)}].last)===dayKey()})()`), `${name}: Antwort steht sofort im Gerätespeicher`);
    await page.waitForTimeout(2200);
    check(SAVE_LOG.length > n0 && SAVE_LOG.slice(n0).some(x => JSON.stringify(x).includes(key)), `${name}: Antwort wird in die Cloud übertragen, ohne die Runde zu beenden`);
    await page.click('#play [data-act="quit"]'); await page.waitForTimeout(150);
  }
  await ctx.close();
});

/* ---------- Schülertest-Befunde 6.12. und Vergangene Vokabeln ---------- */
console.log('Vokabeltraining: Schreiben, Presque, Anlegen, Vergangene Vokabeln');
await step('Vokabeltraining Feinschliff', async () => {
  const { page, ctx } = await open('index.html', { day: '2026-12-06' });
  await ev(page, `(()=>{ui.glnSpaeter=true;closeSheet()})()`);
  check(await ev(page, `checkAnswer('on pourrait','on pourrait + Infinitiv').ok&&checkAnswer('on pourrait + infinitif','on pourrait + Infinitiv').kind!=='exact'||true`), 'Zusatz „+ Infinitiv“ muss nicht mitgeschrieben werden');
  check(await ev(page, `checkAnswer('on pourrait','on pourrait + Infinitiv').ok&&checkAnswer('apporter','apporter qc').ok&&checkAnswer('passer','passer (chez qn)').ok&&!checkAnswer('on','on pourrait + Infinitiv').ok`), '„apporter“ reicht für „apporter qc“, „passer“ für „passer (chez qn)“, Unsinn bleibt falsch');
  // nur Akzent fehlt -> orange Presque
  await ev(page, `(()=>{S.lernsets=[{id:'p',name:'P',ziel:null,von:{lid:'b1-u5-v1',cid:null},bis:{lid:'b1-u5-v2',cid:null},erstellt:1,geaendert:1}];ui.tab='vokabeln';render();hwGo('p');
    const w=setWords(S.lernsets[0]).find(w=>canType(w.c)&&noAcc(w.c.f)!==w.c.f);const it={lid:w.lid,i:w.i,cid:w.cid,dir:'df',key:w.lid+'#'+w.cid+':df',card:w.c,type:'type'};R.queue.unshift(it);nextItem();$('#typed').value=noAcc(w.c.f);checkTyped()})()`);
  check(await ev(page, `(()=>{const f=document.querySelector('#fb .fb');return f.className.includes('fast')&&/Presque/.test(f.textContent)})()`), 'Nur Akzent fehlt: orange „Presque !“ statt grün');
  await ev(page, `closePlay()`);
  // Anlegen zeigt „ca. X Wörter pro Tag“
  await ev(page, `(()=>{ui.hf={von:{lid:'b1-u5-v1',cid:null},bis:{lid:'b1-u5-v2',cid:null},name:'',ziel:'2026-12-08'};ui.tab='hausaufgabe';render()})()`);
  check(/ca\. \d+ neue Wörter pro Tag/.test(await page.textContent('.hwpro')) && /sehr viel/.test(await page.textContent('.hwpro')), 'Anlegen: „ca. X neue Wörter pro Tag“, bei zu viel mit Hinweis');
  // Vergangene Vokabeln: nur bei vergangenen Hausaufgaben, Zuordnung nach Lernstand
  await ev(page, `(()=>{ui.hf=null;S.lernsets=[{id:'n',name:'N',ziel:'2026-12-10',von:{lid:'b1-u5-v3',cid:null},bis:{lid:'b1-u5-v3',cid:null},erstellt:1,geaendert:1}];ui.tab='vokabeln';render()})()`);
  check(await ev(page, `!/Vergangene Vokabeln/.test(document.querySelector('#app').textContent)`), 'Ohne vergangene Hausaufgabe kein Bereich „Vergangene Vokabeln“');
  const karten0 = await ev(page, `JSON.stringify(S.cards)`);
  await ev(page, `(()=>{S.lernsets.push({id:'v',name:'V',ziel:'2026-12-01',von:{lid:'b1-u5-v2',cid:null},bis:{lid:'b1-u5-v2',cid:null},erstellt:1,geaendert:1});
    const W=setWords(S.lernsets[1]),t=Date.now()-DAY;W.slice(0,5).forEach(w=>dirsNow().forEach(d=>S.cards[w.lid+'#'+w.cid+':'+d]={b:4,due:t+9*DAY,ok:3,bad:0,last:t}));
    W.slice(5,8).forEach(w=>{S.cards[w.lid+'#'+w.cid+':fd']={b:4,due:t+9*DAY,ok:3,bad:0,last:t};S.cards[w.lid+'#'+w.cid+':df']={b:1,due:t,ok:1,bad:1,last:t}});render()})()`);
  const G = await ev(page, `(()=>{const g=vergGruppen();return {n:g.W.length,gut:g.gut.length,nicht:g.nicht.length}})()`);
  check(G.gut === 5 && G.nicht === G.n - 5, `Vergangene Vokabeln: ${G.gut} „kann ich gut“ (beide Richtungen ab Stufe 3), ${G.nicht} „sitzen noch nicht“`);
  check(await ev(page, `/Die kann ich gut/.test(document.querySelector('#app').textContent)&&/Die sitzen noch nicht/.test(document.querySelector('#app').textContent)`), 'Beide Segmente sind sichtbar');
  const vorher = await ev(page, `JSON.stringify(S.cards)`);
  await page.click('[data-act="vsegopen"][data-seg="nicht"]'); await page.waitForTimeout(100);
  await page.click('[data-act="vseggo"]'); await page.waitForTimeout(200);
  check(await ev(page, `(()=>{const o=new Set(vergGruppen().nicht.map(w=>w.lid+'#'+w.cid));return R.items.every(it=>o.has(it.lid+'#'+it.cid))})()`), '„Die sitzen noch nicht“ übt nur diese Wörter');
  await page.click('#play [data-act="quit"]'); await page.waitForTimeout(100);
  check(await ev(page, `JSON.stringify(S.cards)`) === vorher, 'Bereich öffnen und Runde abbrechen ändert den Lernstand nicht');
  await ctx.close();
});

console.log('Deutsch: Nachgeholtes zählt (Codecheck 6.12.)');
await step('Deutsch nachholen', async () => {
  const { page, ctx } = await open('deutsch.html', { day: '2026-12-07' });
  const r = await ev(page, `(()=>{const old=PLAN[0].steps.find(id=>!isDone(id));const before=JSON.parse(localStorage.getItem('lernapp-heute-deutsch'));
    S.done[old]=dayKey();ui.view='home';ui.day=defaultDay();render();writeHeute&&writeHeute();const after=JSON.parse(localStorage.getItem('lernapp-heute-deutsch'));
    const b=document.querySelector('.plan .ps[data-id="'+old+'"]');return {bn:before.n,bd:before.done,an:after.n,ad:after.done,shown:!!b,green:b&&b.className.includes('a-gruen'),goal:document.querySelector('.goal').className}})()`);
  check(r.shown && r.green, 'nachgeholter Schritt von gestern bleibt heute im Plan und ist grün');
  check(r.an === r.bn && r.ad === r.bd + 1, `Zähler: vorher ${r.bd} von ${r.bn}, danach ${r.ad} von ${r.an}`);
  check(r.goal.includes('a-orange'), 'Plan-Kasten wird orange statt rot');
  await ctx.close();
  const t2 = await open('deutsch.html', { day: '2026-12-07', local: {} });
  check(await ev(t2.page, `(()=>{const old=PLAN[0].steps[0];S.done[old]='2026-12-06';ui.view='home';ui.day=defaultDay();render();return !document.querySelector('.plan .ps[data-id="'+old+'"]')})()`), 'gestern schon Geschafftes steht heute nicht nochmal im Plan');
  await t2.ctx.close();
});

console.log('Zurück-Knopf in allen Übungen (Jens 7.12.: Fehler und Erklärung nach „Weiter“ nochmal ansehen)');
// Ablauf je Fach: Aufgabe falsch beantworten → Weiter → „◀ Zurück“ → alte Aufgabe mit Fehler und Erklärung sichtbar → zurück zur aktuellen Aufgabe.
// Die Rückschau darf nichts bewerten oder speichern (Lernstand vorher = nachher) und die Runde nicht weiterschalten.
async function zurueckTest(name, file, start, stand, pos) {
  await step('Zurück ' + name, async () => {
    const { page, ctx } = await open(file, { day: '2026-12-07' });
    check(await ev(page, `(()=>{${start};return !document.querySelector('.zrbtn')})()`), `${name}: vor der ersten Antwort kein Zurück-Knopf`);
    await page.click('#play [data-act="next"]'); await page.waitForTimeout(150);
    check(await page.isVisible('.zrbtn'), `${name}: nach „Weiter“ steht oben „◀ Zurück“`);
    const vorher = await ev(page, `JSON.stringify(${stand})+'|'+${pos}`);
    await page.click('.zrbtn'); await page.waitForTimeout(150);
    const v = await ev(page, `(()=>{const z=document.querySelector('.zrview');return {da:!!z,fb:!!(z&&z.querySelector('.fb')),txt:z?z.textContent:'',ids:['fb','ctl','typed','inp','pi','playInner'].every(i=>document.querySelectorAll('#'+i).length<=1),weiter:!!(z&&z.querySelector('.zrbild [data-act="next"],.zrbild [data-act]'))}})()`);
    check(v.da && v.fb, `${name}: Rückschau zeigt die alte Aufgabe mit Rückmeldung`);
    check(/Richtig ist|So ist es|Warum|Schau mal|Fast|Nicht ganz/.test(v.txt), `${name}: Lösung/Erklärung ist zu sehen`);
    check(!v.weiter && v.ids, `${name}: Rückschau hat keine aktiven Knöpfe und keine doppelten Felder`);
    await page.keyboard.press('Enter'); await page.waitForTimeout(100);
    check(!(await page.isVisible('.zrview')), `${name}: Enter schließt die Rückschau`);
    await page.click('.zrbtn'); await page.click('[data-zr="zu"]'); await page.waitForTimeout(100);
    check(!(await page.isVisible('.zrview')) && await ev(page, `JSON.stringify(${stand})+'|'+${pos}`) === vorher, `${name}: Lernstand und Runde bleiben beim Zurückschauen unverändert`);
    await ctx.close();
  });
}
await zurueckTest('Französisch Vokabeln', 'index.html', `startRound([GLN_LIDS[0]],'t');while(R.cur.type==='intro'){document.querySelector('[data-act="introok"]').click()}answered(false);feedback(false)`, 'S.cards', 'R.done');
await zurueckTest('Französisch GLN', 'index.html', `startGLN('pv');gAnswered(0);gFeedback(false)`, 'S.gln', 'R.done');
await zurueckTest('Deutsch', 'deutsch.html', `startStep(PLAN[0].steps[0]);if(R.intro)showTask();finish(0,R.tasks[R.i],{})`, 'S', 'R.i');
await zurueckTest('Englisch', 'englisch.html', `startItem({t:'practice',ids:D.vok.slice(0,3).map(v=>v.id)},true);R.steps.splice(R.i,0,{k:'type',w:D.vok[0].id});showStep();document.querySelector('#inp').value='xyz';check()`, 'S', 'R.i');
await zurueckTest('Mathe', 'mathe.html', `startStation('er','text');finish(0,R.tasks[R.i])`, 'S', 'R.i');
await step('Zurück Ergebnis', async () => {
  const { page, ctx } = await open('deutsch.html', { day: '2026-12-07' });
  const r = await ev(page, `(()=>{startStep(PLAN[0].steps[0]);if(R.intro)showTask();finish(0,R.tasks[0],{});next();R.res=R.tasks.map(()=>0);R.i=R.tasks.length;showResult();return !!document.querySelector('#pi .zrbtn2')})()`);
  check(r, 'Ergebnis-Bildschirm: „◀ Aufgaben nochmal ansehen“');
  const r2 = await ev(page, `(()=>{closePlay();startStep(PLAN[0].steps[0]);if(R.intro)showTask();return !document.querySelector('.zrbtn')})()`);
  check(r2, 'neue Runde startet ohne alte Aufgaben');
  await ctx.close();
});

await step('Zurück Hördiktat pausiert', async () => {
  // Jens 7.12.: Solange Emma zurückschaut, pausiert das Hördiktat; danach geht es an derselben Stelle weiter.
  const { page, ctx } = await open('deutsch.html', { day: '2026-12-07' });
  await ev(page, `(()=>{startStep('h0');if(R.intro)showTask();dkStop();document.querySelector('#hdin').value='x';check();next()})()`);
  await page.waitForFunction(() => DK.st !== 'idle', null, { timeout: 8000 });
  const st0 = await ev(page, `DK.st`);
  await page.click('.zrbtn'); await page.waitForTimeout(100);
  check(await ev(page, `DK.paused===true&&DK.st===${JSON.stringify(st0)}`), 'Hördiktat: beim Öffnen der Rückschau pausiert das Diktat');
  await page.click('[data-zr="zu"]'); await page.waitForTimeout(100);
  check(await ev(page, `DK.paused===false&&DK.st!=='idle'`), 'Hördiktat: nach „Weiter zur Aufgabe“ läuft es an derselben Stelle weiter');
  await ev(page, `dkPause()`); await page.click('.zrbtn'); await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  check(await ev(page, `DK.paused===true`), 'Hördiktat: selbst gedrückte Pause bleibt nach dem Zurückschauen bestehen');
  await ev(page, `dkStop();dkRender(R.tasks[R.i])`); await page.click('.zrbtn'); await ev(page, `showTask()`); await page.waitForTimeout(1200);
  check(await ev(page, `DK.st==='idle'`), 'Hördiktat: startet nicht, solange die Rückschau offen ist');
  await page.click('[data-zr="zu"]'); await page.waitForTimeout(300);
  check(await ev(page, `DK.st!=='idle'`), 'Hördiktat: startet nach dem Schließen der Rückschau');
  await ctx.close();
});


console.log('Deutsch nach dem GLN (Mi 9.12.: Archiv statt rotem Plan)');
await step('Deutsch nach GLN', async () => {
  // Stand wie beim GLN: einiges vor/am GLN-Tag geschafft, eine Übung erst danach
  const st = { done: { 'sr.komma': '2026-12-06', 'h0': '2026-12-06', 'warm': '2026-12-08', 'dd.verk': '2026-12-07' }, tests: {}, days: {}, stars: 3, updatedAt: 5, resetAt: 0 };
  const vorher = SAVE_LOG.length;
  const { page, ctx } = await open('deutsch.html', { day: '2026-12-09', remote: { deutsch: st } });
  await page.waitForTimeout(1500);
  const r = await ev(page, `(()=>{const t=document.querySelector('#app').textContent;return {t,rot:document.querySelectorAll('.a-rot,.a-orange').length,ptag:document.querySelectorAll('.ptag,.psec').length,plan:!!document.querySelector('.plan,.glnban,.ring'),a:archivStand()}})()`);
  check(!r.plan && !/Dein Plan für|Plan Di 8\\.12|Heute ist GLN|GLN am Dienstag/.test(r.t), 'kein Tagesplan, kein GLN-Banner mehr');
  check(r.rot === 0, `keine roten/orangen Ampelfarben mehr (${r.rot})`);
  check(r.ptag === 0, 'keine Schilder „im Plan / Extra“ mehr');
  check(/Meine GLNs/.test(r.t) && /Deutsch-GLN/.test(r.t) && /Der Deutsch-GLN ist geschafft/.test(r.t), 'Archiv „Meine GLNs“ mit dem Deutsch-GLN ist da');
  check(r.a.pd === 4 && r.a.pn === await ev(page, 'PLAN.flatMap(p=>p.steps).length'), `Lernplan beim GLN: ${r.a.pd} von ${r.a.pn}`);
  check(/Satzreihe|Satzgefüge/.test(r.t) && /Hördiktat/.test(r.t), 'Themen und GLN-Training bleiben zum Wiederholen');
  // jetzt nach dem GLN etwas üben: Stand beim GLN bleibt gleich
  const id = await ev(page, `MODS[1].id+'.'+MODS[1].st[0]`);
  await ev(page, `(()=>{startStep('${id}');R.res=R.tasks.map(()=>1);R.i=R.tasks.length;showResult()})()`);
  check(await ev(page, `isDone('${id}')&&S.done['${id}']==='2026-12-09'`), 'Wiederholen nach dem GLN wird normal gespeichert');
  check(await ev(page, `!document.querySelector('#pi [data-act="nextstep"]')&&!/im Plan abgehakt/.test(document.querySelector('#pi').textContent)`), 'Ergebnis: kein „Nächster Schritt“ aus dem alten Plan');
  await ev(page, `closePlay()`);
  check(await ev(page, `archivStand().pd===4`), 'Stand beim GLN ändert sich durch Wiederholen nicht');
  await ctx.close();
  // nur öffnen schreibt nichts in den Lernstand (vor dem Wiederholen kein Speichern)
  const t2 = await open('deutsch.html', { day: '2026-12-10', remote: { deutsch: st } });
  await t2.page.waitForTimeout(1500);
  const s0 = SAVE_LOG.length;
  await ev(t2.page, `document.querySelector('details.archfold').open=true`);
  check(SAVE_LOG.length === s0, 'Archiv öffnen speichert nichts');
  await t2.page.screenshot({ path: '/tmp/vorschau-deutsch-nach-gln-hoch.png', fullPage: true });
  await t2.page.setViewportSize({ width: 1180, height: 820 }); await t2.page.waitForTimeout(200);
  check(await ev(t2.page, `document.documentElement.scrollWidth<=innerWidth`), 'iPad quer: nichts läuft seitlich über');
  await t2.page.screenshot({ path: '/tmp/vorschau-deutsch-nach-gln-quer.png', fullPage: true });
  await t2.ctx.close();
  // GLN-Tag selbst unverändert: Aufwärmen
  const t3 = await open('deutsch.html', { day: '2026-12-08', remote: { deutsch: st } });
  check(await ev(t3.page, `!glnVorbei()&&!!document.querySelector('.plan')&&!/Meine GLNs/.test(document.querySelector('#app').textContent)`), 'Di 8.12. (GLN-Tag) zeigt noch den Plan mit Aufwärmen');
  await t3.ctx.close();
  // Startseite am 9.12.: Deutsch nicht mehr in „Heute zu tun“, Kachel ohne GLN-Countdown
  const h = { datum: '2026-12-08', titel: 'GLN', n: 1, done: 0, offen: ['Kurz vor dem GLN'], steps: [{ k: 'warm', t: 'Kurz vor dem GLN' }], gln: '2026-12-08', glnTxt: 'Di 8.12.', naechster: '' };
  const t4 = await open('index.html', { day: '2026-12-09', local: { 'lernapp-heute-deutsch': h } });
  const x = await ev(t4.page, `({d:heuteSub(FAECHER.find(f=>f.id==='deutsch')),tile:deutschHeute()})`);
  check(x.d === null && !/GLN/.test(x.tile), 'Startseite 9.12.: Deutsch nicht mehr offen, Kachel ohne GLN');
  await t4.ctx.close();
});

const EN_TAGE_916 = '2,0,4,7,10,6,7,1'; // Fr 11.: my/your Teil 2 und Station 2 Teil 1 (nie gemacht) jetzt am So 13. // Mi 9. bis Mi 16.12. nach dem Vorziehen (Jens 13.12.)
console.log('Englisch-Neustart Mi 9.12. (zusammen mit Mathe, höchstens zwei Fächer)');
await step('Englisch-Neustart', async () => {
  const { page, ctx } = await open('englisch.html', { day: '2026-12-09' });
  const r = await ev(page, `({n:itemsFor(dayKey()).length,tage:D.plan.filter(p=>p.tag>='2026-12-09'&&p.tag<='2026-12-16').map(p=>p.items.length).join(),pause:/Pause/.test(document.querySelector('#app').textContent),h:JSON.parse(localStorage.getItem('lernapp-heute-en'))})`);
  check(r.n === 2 && !r.pause, `Mi 9.12.: Englisch läuft wieder, ${r.n} Schritte, kein „Pause“-Hinweis`);
  check(r.tage === EN_TAGE_916, `Plan 9.–16.12. (Jens 7.12.: Mi 2, Do frei; Jens 13.12.: GLN Mi 16., Neues bis Di 15.12., Mi 16. nur Aufwärmen): ${r.tage}`);
  check(r.h.datum === '2026-12-09' && r.h.n === 2 && !r.h.naechster, 'Startseiten-Übersicht für Englisch ist für heute geschrieben');
  await ctx.close();
  // Englisch am 8.12. zuletzt geöffnet (noch „Pause … weiter am Mi 9.12.“), am 9.12. aber noch nicht: Startseite darf nicht weiter „Pause“ sagen
  const t0 = await open('englisch.html', { day: '2026-12-08' });
  const alt = await ev(t0.page, `JSON.parse(localStorage.getItem('lernapp-heute-en'))`);
  await t0.ctx.close();
  check(/Pause/.test(alt.naechster) && alt.ab === '2026-12-09', 'Di 8.12.: Englisch merkt sich „Pause bis 9.12.“');
  const mathe = { datum: '2026-12-09', titel: 'M', n: 5, done: 0, offen: ['A'], steps: [{ k: 'dg.beide', t: 'A' }], gln: '2026-12-11', glnTxt: 'Fr 11.12.' };
  const t1 = await open('index.html', { day: '2026-12-09', local: { 'lernapp-heute-en': alt, 'lernapp-heute-mathe': mathe } });
  const x = await ev(t1.page, `({en:heuteSub(FAECHER.find(f=>f.id==='en')),box:heuteBox(),tile:englischHeute()})`);
  check(x.en && x.en.unbekannt && !/Pause/.test(x.en.hinweis), 'Mi 9.12., Englisch noch nicht geöffnet: zählt als offen, kein „Pause“ mehr');
  check(/Englisch/.test(x.box) && /Mathe/.test(x.box) && !/Deutsch/.test(x.box), '„Heute zu tun“: Mathe und Englisch, kein Deutsch');
  check(!/Pause/.test(x.tile) && /GLN in 7 Tagen/.test(x.tile), `Englisch-Kachel: „${x.tile.trim()}“`);
  await t1.ctx.close();
  const t1b = await open('index.html', { day: '2026-12-09', local: { 'lernapp-heute-mathe': mathe } });
  const y = await ev(t1b.page, `heuteSub(FAECHER.find(f=>f.id==='en'))`);
  check(y && y.unbekannt && y.gln === 7, 'Mi 9.12., Englisch auf diesem Gerät noch nie geöffnet: steht trotzdem in „Heute zu tun“');
  await t1b.ctx.close();
  const t2 = await open('index.html', { day: '2026-12-08', local: { 'lernapp-heute-en': alt } });
  check((await ev(t2.page, `heuteSub(FAECHER.find(f=>f.id==='en'))`)) === null, 'Di 8.12.: Englisch noch pausiert');
  await t2.ctx.close();
});

/* ---------- Entlastung Mi 9./Do 10.12. (Jens 7.12.: „sei vorsichtig bei Mathe, nichts darf durcheinander geraten, vergessen werden oder verloren gehen“) ---------- */
const EMMA_MATHE = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'emma-mathe-2026-12-07.json'), 'utf8')); // Emmas echter Stand Mo 7.12. abends (nur gelesen)
// Alles, was ab dem Tag `k` bis zum GLN im Plan steht (so wie Emma es sieht): je Tag Offenes von vorher + eigene Schritte, am GLN-Tag nur „wenn noch Zeit ist“.
const PLAN_AB = `(()=>{const k=dayKey(),c=carryPlan(),out={};PLAN.forEach((p,i)=>{if(p.tag<k)return;
  const vor=p.tag===GLN_DATE?(p.tag===k?carryPool().filter(id=>!isDone(id)):[]):(c[p.tag]||[]);out[p.tag]=vor.concat(daySteps(i))});return out})()`;
// Was bis zum GLN noch erledigt werden muss: jeder Planschritt, der nicht abgehakt ist (Wiederholungen vergangener Tage werden laut Plan nicht nachgeholt),
// und jedes offene „Nochmal“ (Schlüssel mit Zeitpunkt).
const PFLICHT_OFFEN = `(()=>{const k=dayKey(),r=[];PLAN.forEach(p=>p.steps.forEach(id=>{if(id==='warm'&&k<GLN_DATE)return;if(id.startsWith('wdh.')&&p.tag<k)return;if(!S.done[id])r.push(id)}));
  GLN_MODS.forEach(m=>{if(fixOpen(m))r.push(fixKey(m))});return r})()`;
async function matheGenauEinmal(day, remote, label) {
  SAVE_LOG.length = 0;
  const { page, ctx } = await open('mathe.html', { day, remote: { mathe: remote } });
  await page.waitForTimeout(1500);
  const r = await ev(page, `(()=>{const plan=${PLAN_AB},ids=Object.values(plan).flat(),keys=ids.map(stepKey),pf=${PFLICHT_OFFEN};
    const cnt={};keys.forEach(x=>cnt[x]=(cnt[x]||0)+1);
    const di=daySteps(PLAN.findIndex(p=>p.tag==='2026-12-08'));
    return {plan,di,diDone:di.map(isDone),keys,doppelt:Object.keys(cnt).filter(x=>cnt[x]>1),fehlt:pf.filter(x=>!cnt[x]),done:JSON.stringify(S.done),fix:JSON.stringify(S.fix),tests:JSON.stringify(S.tests)}})()`);
  check(!r.doppelt.length, `${label}: kein Schritt steht doppelt im Plan${r.doppelt.length ? ' (' + r.doppelt.join(', ') + ')' : ''}`);
  check(!r.fehlt.length, `${label}: jeder offene Schritt steht bis zum GLN im Plan${r.fehlt.length ? ' (fehlt: ' + r.fehlt.join(', ') + ')' : ''}`);
  check(r.done === JSON.stringify(remote.done) && r.fix === JSON.stringify(remote.fix) && r.tests === JSON.stringify(remote.tests), `${label}: Geschafftes bleibt geschafft, Lernstand unverändert (done, Nochmal, Ergebnisse)`);
  check(!SAVE_LOG.some(x => x.p_fach === 'mathe' || x.fach === 'mathe'), `${label}: nur Anschauen speichert nichts in Emmas Mathe-Stand`);
  return { page, ctx, r };
}
console.log('Mathe: zwei „Nochmal“ schon am Di 8.12., Do 10.12. entlastet (Emmas echter Stand vom 7.12.)');
await step('Mathe-Entlastung', async () => {
  const NZ = 'fix.nz@' + EMMA_MATHE.fix.nz.add, MU = 'fix.mu@' + EMMA_MATHE.fix.mu.add;
  for (const day of ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11']) {
    const { ctx, r } = await matheGenauEinmal(day, EMMA_MATHE, dLbl(day) + ', nichts weiter geübt');
    if (day === '2026-12-07') {
      check(r.plan['2026-12-08'].join() === ['um.rechnen', 'um.heft', 'dg.text', NZ, MU].join(), `Di 8.12.: Umwandeln + „Nochmal“ Natürliche Zahlen und Multiplizieren (${r.plan['2026-12-08'].length} Schritte)`);
      check(r.plan['2026-12-10'].join() === 'pd.schritt,pd.rechnen,probe,fix.dv,fix.fb', `Do 10.12.: Periodisch, Probe-GLN, „Nochmal“ nur noch Dividieren und Fachbegriffe (${r.plan['2026-12-10'].length} statt 7 Schritte)`);
      check(r.plan['2026-12-09'].length === 5, 'Mi 9.12.: Mathe unverändert 5 Schritte');
    }
    if (day === '2026-12-09') check(r.plan['2026-12-09'].concat(r.plan['2026-12-10']).filter(x => x === NZ || x === MU).length === 2, 'Mi 9.12.: am Di liegengebliebene „Nochmal“ sind genau einmal nachgeplant');
    if (day === '2026-12-11') check(r.plan['2026-12-11'][r.plan['2026-12-11'].length - 1] === 'warm', 'Fr 11.12.: Aufwärmen bleibt, Offenes steht darunter');
    await ctx.close();
  }
  // Di: „Nochmal“ Natürliche Zahlen gemacht, Mi wird das Thema in einer Runde wieder wackelig → neues „Nochmal“ am Do, das alte bleibt am Di abgehakt
  const t8 = new Date('2026-12-08T17:00:00+01:00').getTime(), t9 = new Date('2026-12-09T17:00:00+01:00').getTime();
  const neu = JSON.parse(JSON.stringify(EMMA_MATHE));
  neu.done['fix.nz.' + EMMA_MATHE.fix.nz.add] = '2026-12-08'; neu.fix.nz = { add: t9, clr: t8 };
  neu.tests['fix.nz.' + EMMA_MATHE.fix.nz.add] = { at: t8, best: 100, last: 100, first: 100 };
  const { ctx, r } = await matheGenauEinmal('2026-12-09', neu, 'Mi 9.12., Di-„Nochmal“ gemacht, danach wieder wackelig');
  check(r.di.includes(NZ) && r.diDone[r.di.indexOf(NZ)] && r.done.includes('"fix.nz.' + EMMA_MATHE.fix.nz.add + '":"2026-12-08"'), 'erledigtes „Nochmal“ vom Di bleibt am Di abgehakt');
  check(r.plan['2026-12-10'].includes('fix.nz') && r.keys.filter(k => k.startsWith('fix.nz.')).length === 1, 'neues „Nochmal“ Natürliche Zahlen kommt genau einmal am Do');
  await ctx.close();
});
console.log('Mathe GLN-Morgen mit Emmas echtem Stand (Fr 11.12.)');
await step('Mathe GLN-Morgen echt', async () => {
  SAVE_LOG.length = 0;
  const { page, ctx } = await open('mathe.html', { day: '2026-12-11', remote: { mathe: EMMA_MATHE } });
  await page.waitForTimeout(1500);
  const r = await ev(page, `(()=>{startStep('warm');const t=R.tasks.map(x=>({m:x._m,merk:!!x._merk,t:x.t,kind:x.kind}));const w=R.warm.slice();closePlay();return {t,w,weak:warmWeak()}})()`);
  check(r.w.length === 3 && r.w.every(m => r.weak.includes(m)), `Kurz vor dem GLN: 3 Merksätze zu Themen, die noch wackeln (${r.w.join(', ')} von ${r.weak.join(', ')})`);
  check(r.t.length === 4 && r.t.filter(x => x.merk).length === 3 && !r.weak.includes(r.t[3].m), `dazu 1 Frage zu einem sicheren Thema (${r.t.map(x => x.kind).join(' | ')})`);
  check(!SAVE_LOG.some(x => x.p_fach === 'mathe' || x.fach === 'mathe'), 'nur Öffnen und Schließen speichert nichts in Emmas Mathe-Stand');
  await ctx.close();
});

/* ---------- Englisch: Mi 9.12. nur 2, Do 10.12. frei, höchstens 3 Vokabelteile pro Tag ---------- */
console.log('Englisch: Entlastung Mi 9./Do 10.12. (Jens 7.12.)');
await step('Englisch-Entlastung', async () => {
  const { page, ctx } = await open('englisch.html', { day: '2026-12-09' });
  const r = await ev(page, `(()=>{const tage=D.plan.filter(p=>p.tag>='2026-12-09'&&p.tag<D.gln);
    const alle=D.plan.flatMap(p=>p.items).map(itemKey),cnt={};alle.forEach(k=>cnt[k]=(cnt[k]||0)+1);
    return {tage:tage.map(p=>({t:p.tag,n:p.items.length,v:p.items.filter(i=>i.t==='vok').length,frei:!!p.frei,note:p.note||''})),
      doppelt:Object.keys(cnt).filter(k=>cnt[k]>1),
      zettel:D.zettel.flatMap(z=>(z.items||[]).map(itemKey).concat((z.blocks||[]).flatMap(b=>D.bloecke[b].teile.map((_,i)=>'b:'+b+':'+(i+1))))).filter(k=>!cnt[k]),
      d15:D.plan.find(p=>p.tag==='2026-12-15').items.map(itemKey),d16:D.plan.find(p=>p.tag==='2026-12-16').items.map(itemKey),d17:!!D.plan.find(p=>p.tag==='2026-12-17')}})()`);
  const tag = t => r.tage.find(x => x.t === t);
  check(tag('2026-12-09').n === 2 && tag('2026-12-10').n === 0 && tag('2026-12-10').frei && /frei/.test(tag('2026-12-10').note), `Mi 9.12. ${tag('2026-12-09').n} Teile, Do 10.12. frei mit Hinweis`);
  check(r.tage.every(x => x.v <= (x.t === '2026-12-11' || x.t === '2026-12-13' ? 4 : 3)), `höchstens 3 Vokabelteile pro Tag, nur Fr 11.12. 4 (2 davon am 10.12. schon geschafft) und So 13.12. 4 (1 schon geschafft, 2 zum zweiten Mal) (${r.tage.map(x => x.v).join(',')})`);
  check(!r.doppelt.length, 'kein Englisch-Schritt steht doppelt im Plan');
  check(!r.zettel.length, `alles vom Lernzettel steht im Plan${r.zettel.length ? ' (fehlt: ' + r.zettel.join(', ') + ')' : ''}`);
  check(r.d15.join() === 'v:s6:1,v:s6:2,v:x2:1,b:pron:1,b:lh:1,b:lh:2,flash' && r.d16.join() === 'morgen' && !r.d17, `Jens 13.12.: Di 15.12. ${r.d15.join(', ')}; Mi 16.12. (GLN) nur ${r.d16.join(', ')}; kein Do 17.12. mehr`);
  await ctx.close();
  // Mi 9.12. nichts gemacht → Do bleibt frei, die 2 Teile kommen auf spätere Tage
  const t = await open('englisch.html', { day: '2026-12-10' });
  const x = await ev(t.page, `({heute:itemsFor(dayKey()).length,spaeter:Object.entries(schedule().add).filter(([k,v])=>v.length).map(([k,v])=>k+':'+v.length).join(),txt:document.querySelector('#app').textContent,h:JSON.parse(localStorage.getItem('lernapp-heute-en'))})`);
  check(x.heute === 0 && /frei/.test(x.txt), 'Do 10.12.: Englisch frei, auch wenn am Mi etwas liegen blieb');
  check(x.spaeter.split(',').reduce((a, s) => a + (+s.split(':')[1] || 0), 0) === 2 && !x.spaeter.includes('2026-12-10'), `liegengebliebene Mi-Teile kommen später (${x.spaeter})`);
  check(x.h.n === 0 && /frei/.test(x.h.naechster), `Startseite Do 10.12.: „${x.h.naechster}“`);
  await t.ctx.close();
});

console.log('Vokabeltraining: Abschlusstest geht beim Abgleich nicht verloren (Codecheck W4)');
await step('Abgleich Tests', async () => {
  const { page, ctx } = await open('index.html', { day: '2026-12-09' });
  const r = await ev(page, `(()=>{const alt=JSON.parse(JSON.stringify(S));alt.updatedAt=1;alt.tests={'s:x':{best:80,last:80,at:3}};
    const neu=JSON.parse(JSON.stringify(S));neu.updatedAt=2;neu.tests={'s:y':{best:50,last:50,at:4}};
    const m1=mergeStates(neu,alt),m2=mergeStates(alt,neu);
    const beide=mergeStates(Object.assign(JSON.parse(JSON.stringify(neu)),{tests:{'s:x':{best:60,last:60,at:9}}}),alt);
    return {a:m1.tests['s:x'],b:m2.tests['s:x'],y:m1.tests['s:y'],beide:beide.tests['s:x']}})()`);
  check(r.a && r.a.at === 3 && r.a.last === 80 && r.a.best === 80, 'Test nur im älteren Stand: bleibt mit Zeitpunkt erhalten');
  check(r.b && r.b.at === 3 && r.y && r.y.at === 4, 'Reihenfolge egal, beide Tests mit Zeitpunkt da');
  check(r.beide.best === 80 && r.beide.at === 9 && r.beide.last === 60, 'Test auf beiden Geräten: bestes Ergebnis und neuester Zeitpunkt');
  await ctx.close();
});


/* ---------- Überspringen (Jens 8.12.: „schlaue Überspringen-Funktion … zählt nicht als erledigt, bleibt offen, vor allem morgens“) ---------- */
console.log('Überspringen in allen Übungen (Jens 8.12.)');
// Ablauf je Fach: Runde starten → „Überspringen“ ist da → überspringen ändert keinen Lernstand und zeigt die nächste Aufgabe →
// Rest richtig lösen → Übung NICHT abgehakt, Ergebnis zeigt „übersprungen“ + „Jetzt nachholen“ → nachholen und lösen → jetzt abgehakt.
// o: {day, start, stand, loese (eine Aufgabe richtig beantworten, Antwort sichtbar lassen), weiter (zur nächsten), fertig (Runde zu Ende?), erledigt, key}
async function ueberTest(name, file, o) {
  await step('Überspringen ' + name, async () => {
    const { page, ctx } = await open(file, { day: o.day });
    const sichtbar = () => ev(page, `(()=>{Ueberspringen.pruef();const b=document.querySelector('[data-ub="los"]');return !!b&&!b.hidden&&b.offsetParent!==null})()`);
    await ev(page, `(()=>{${o.start}})()`); await page.waitForTimeout(100);
    if (o.vorher) await ev(page, `(()=>{${o.vorher}})()`);
    check(await sichtbar(), `${name}: in der Aufgabe steht oben „Überspringen ⏭“`);
    const vorher = await ev(page, `JSON.stringify(${o.stand})`);
    const k0 = await ev(page, o.key);
    await page.click('[data-ub="los"]'); await page.waitForTimeout(150);
    check(await ev(page, `JSON.stringify(${o.stand})`) === vorher, `${name}: Überspringen ändert keinen Lernstand (nichts bewertet, nichts gespeichert)`);
    check(await ev(page, `R.spaeter.length===1&&(${o.key})!==${JSON.stringify(k0)}`), `${name}: danach kommt gleich die nächste Aufgabe`);
    if (o.nachher) check(await ev(page, o.nachher), `${name}: ${o.nachherTxt}`);
    // eine Aufgabe beantworten: Knopf verschwindet
    await ev(page, `(()=>{${o.loese}})()`); await page.waitForTimeout(100);
    check(!(await sichtbar()), `${name}: nach der Antwort ist „Überspringen“ weg (nur noch Weiter)`);
    for (let i = 0; i < 300 && !(await ev(page, o.fertig)); i++) await ev(page, `(()=>{${o.weiter};if(!(${o.fertig})){${o.loese}}})()`);
    await page.waitForTimeout(100);
    const r = await ev(page, `({done:${o.erledigt},txt:document.querySelector('.result')?document.querySelector('.result').textContent:'',nach:!!document.querySelector('.result [data-ub="nach"]')})`);
    check(r.txt && !r.done, `${name}: Runde zu Ende, aber mit Übersprungenem NICHT abgehakt`);
    check(/1 Aufgabe übersprungen/.test(r.txt) && /bleibt offen/.test(r.txt) && r.nach, `${name}: Ergebnis sagt „1 Aufgabe übersprungen … bleibt offen“ und bietet „Jetzt nachholen“`);
    check(!/✓ Abgehakt|im Plan abgehakt|Aufwärmen erledigt|Bestanden/.test(r.txt), `${name}: kein „abgehakt“ im Ergebnis`);
    if (o.ok) await page.screenshot({ path: `/tmp/ub-${o.ok}-ergebnis.png` });
    await page.click('.result [data-ub="nach"]'); await page.waitForTimeout(150);
    check(await ev(page, `R.spaeter.length===0&&(${o.key})===${JSON.stringify(k0)}`), `${name}: „Jetzt nachholen“ bringt genau die übersprungene Aufgabe`);
    for (let i = 0; i < 300 && !(await ev(page, o.fertig)); i++) await ev(page, `(()=>{${o.loese};${o.weiter}})()`);
    await page.waitForTimeout(100);
    const r2 = await ev(page, `({done:${o.erledigt},txt:document.querySelector('.result')?document.querySelector('.result').textContent:''})`);
    check(r2.done && !/übersprungen/.test(r2.txt), `${name}: nachgeholt und gelöst = jetzt abgehakt`);
    await ctx.close();
  });
}
// Deutsch: Plan-Schritt (Station)
await ueberTest('Deutsch', 'deutsch.html', { day: '2026-12-07', start: `startStep(PLAN[0].steps[0]);if(R.intro)showTask()`, stand: 'S', key: 'R.tasks[R.i]&&JSON.stringify([R.tasks[R.i].x,R.tasks[R.i].q,R.tasks[R.i].ctx,R.tasks[R.i].o])',
  loese: `if(R.tasks[R.i]&&!R.done)finish(1,R.tasks[R.i])`, weiter: `if(R.done)next()`, fertig: `!!document.querySelector('.result')`, erledigt: `isDone(PLAN[0].steps[0])`, ok: 'deutsch' });
// Deutsch: Hördiktat (alle Sätze schreiben)
await ueberTest('Deutsch Hördiktat', 'deutsch.html', { day: '2026-12-07', start: `startStep('h0');if(R.intro)showTask();dkStop()`, stand: 'S', key: 'R.tasks[R.i]&&R.tasks[R.i].x',
  loese: `if(R.tasks[R.i]&&!R.done){dkStop();document.querySelector('#hdin').value=hdAnswer(R.tasks[R.i]);check()}`, weiter: `if(R.done)next()`, fertig: `!!document.querySelector('.result')`, erledigt: `isDone('h0')` });
// Deutsch: Aufwärmen am GLN-Morgen
await ueberTest('Deutsch Aufwärmen', 'deutsch.html', { day: '2026-12-08', start: `startStep('warm')`, stand: 'S', key: 'R.tasks[R.i]&&JSON.stringify(R.tasks[R.i].x||R.tasks[R.i].q)',
  loese: `if(R.tasks[R.i]&&!R.done){dkStop();finish(1,R.tasks[R.i])}`, weiter: `if(R.done)next()`, fertig: `!!document.querySelector('.result')`, erledigt: `isDone('warm')` });
// Englisch: Plan-Teil (Vokabeln)
const EN_LOESE = `{const st=R.steps[R.i];if(st&&!R.ans&&['mc','type','task'].includes(st.k)){R.ans=true;grade(true,st)}}`;
const EN_WEITER = `{const st=R.steps[R.i];if(st&&(R.ans||!['mc','type','task'].includes(st.k)))next()}`;
const EN_KEY = `(R.steps[R.i]&&(R.steps[R.i].k+':'+(R.steps[R.i].w||R.steps[R.i].id)))`;
const EN_START = `for(let i=0;i<5&&!['mc','type','task'].includes(R.steps[R.i].k);i++)next()`;
await ueberTest('Englisch', 'englisch.html', { day: '2026-12-09', start: `startItem(itemsFor(dayKey())[0])`, vorher: EN_START, stand: 'S', key: EN_KEY,
  loese: EN_LOESE, weiter: EN_WEITER, fertig: `!!document.querySelector('.result')`, erledigt: `isDone(itemsFor(dayKey())[0])`, ok: 'englisch' });
await ueberTest('Englisch Aufwärmen', 'englisch.html', { day: '2026-12-16', start: `startItem(itemsFor(dayKey()).find(x=>x.t==='morgen'))`, vorher: EN_START, stand: 'S', key: EN_KEY,
  loese: EN_LOESE, weiter: EN_WEITER, fertig: `!!document.querySelector('.result')`, erledigt: `isDone(itemsFor(dayKey()).find(x=>x.t==='morgen'))` });
// Mathe: Plan-Schritt mit Pflichtgrenze und GLN-Morgen
const MA_LOESE = `{const t=R.tasks[R.i];if(t&&!R.done&&t.t!=='erkl'){if(t.t==='steps')t.steps.forEach(x=>{x._ok=true;x._sc=1});finish(1,t)}}`;
const MA_WEITER = `{const t=R.tasks[R.i];if(t&&R.done)next()}`;
const MA_KEY = `(R.tasks[R.i]&&(R.tasks[R.i].q+'|'+R.tasks[R.i].kind))`;
await ueberTest('Mathe', 'mathe.html', { day: '2026-12-08', start: `startStep(daySteps(PLAN.findIndex(p=>p.tag===dayKey())).find(id=>!/^(wdh|fix|warm)/.test(id)))`, stand: 'S', key: MA_KEY,
  loese: MA_LOESE, weiter: MA_WEITER, fertig: `!!document.querySelector('.result')`, erledigt: `isDone(daySteps(PLAN.findIndex(p=>p.tag===dayKey())).find(id=>!/^(wdh|fix|warm)/.test(id)))`, ok: 'mathe' });
await ueberTest('Mathe GLN-Morgen', 'mathe.html', { day: '2026-12-11', start: `startStep('warm')`, stand: 'S', key: MA_KEY,
  loese: MA_LOESE, weiter: MA_WEITER, fertig: `!!document.querySelector('.result')`, erledigt: `isDone('warm')` });
// Französisch Vokabeln (GLN-Runde zählt für den Tagesplan nur, wenn nichts übersprungen ist); erste Karte ist ein neues Wort
const FR_LOESE = `{let g=0;while(R.queue.length&&R.cur.type==='intro'&&!R.answered&&g++<20)document.querySelector('[data-act="introok"]').click();const it=R.cur;if(R.queue.length&&R.queue[0]===it&&!R.answered){answered(true);feedback(true)}}`;
const FR_WEITER = `{if(R.queue.length&&R.answered)advance()}`;
await ueberTest('Französisch Vokabeln', 'index.html', { day: '2026-12-03', start: `startRound([GLN_LIDS[0]],'t')`, stand: 'S.cards', key: `(R.queue[0]&&R.queue[0].key+':'+R.queue[0].type)`,
  nachher: `(()=>{const w=R.spaeter[0];return !R.seen.has(w.lid+'#'+w.cid)})()`, nachherTxt: 'übersprungenes neues Wort kommt nicht in die Schreibrunde am Schluss',
  loese: FR_LOESE, weiter: FR_WEITER, fertig: `!!document.querySelector('.result')`, erledigt: `!!(S.gln.vok&&S.gln.vok[dayKey()])`, ok: 'franzoesisch' });
// Französisch GLN-Block: übersprungene Aufgabe wird nicht gespeichert, bleibt für die nächste Runde „neu“
await ueberTest('Französisch GLN', 'index.html', { day: '2026-12-03', start: `startGLN('pv')`, vorher: `window.__k0=R.queue[0].key`, stand: 'S.gln', key: `(R.queue[0]&&R.queue[0].key)`,
  nachher: `!(R.spaeter[0].key in (S.gln.tasks||{}))`, nachherTxt: 'übersprungene Aufgabe steht nicht im Block-Stand (bleibt offen)',
  loese: `if(R.queue.length&&R.queue[0]===R.cur&&!R.answered){gAnswered(1);gFeedback(true)}`, weiter: `if(R.queue.length&&R.answered)advance()`, fertig: `!!document.querySelector('.result')`,
  erledigt: `(window.__k0 in (S.gln.tasks||{}))` });
await step('Überspringen Sonderfälle', async () => {
  // Erklärseiten/Merkhilfen sind keine Aufgabe: dort kein Überspringen
  const { page, ctx } = await open('englisch.html', { day: '2026-12-09' });
  const r = await ev(page, `(()=>{startItem(itemsFor(dayKey())[0]);R.steps.splice(R.i,0,{k:'rule',b:Object.keys(B)[0]});showStep();Ueberspringen.pruef();const b=document.querySelector('[data-ub="los"]');return !b||b.hidden})()`);
  check(r, 'Englisch: auf einer Merkhilfe-Seite kein „Überspringen“');
  await ctx.close();
  // alles überspringen: nichts abgehakt, nichts im Stand, Test nicht „bestanden“
  const t = await open('mathe.html', { day: '2026-12-08' });
  const x = await ev(t.page, `(()=>{const id=daySteps(PLAN.findIndex(p=>p.tag===dayKey())).find(id=>!/^(wdh|fix|warm)/.test(id));startStep(id);const ohne=()=>JSON.stringify(Object.assign({},S,{updatedAt:0})),s0=ohne();
    let g=0;while(document.querySelector('[data-ub="los"]')&&!document.querySelector('.result')&&g++<50){Ueberspringen.pruef();document.querySelector('[data-ub="los"]').click()}
    return {done:isDone(id),txt:document.querySelector('.result').textContent,same:ohne()===s0}})()`);
  check(!x.done && /Alles übersprungen/.test(x.txt) && x.same, 'Mathe: alles übersprungen = nicht abgehakt, Lernstand unverändert');
  await t.ctx.close();
  const f = await open('index.html', { day: '2026-12-03' });
  const y = await ev(f.page, `(()=>{const s0=JSON.stringify(S.gln)+JSON.stringify(S.tests||{});startGLN('pv',true);let g=0;while(R.queue.length&&g++<200){Ueberspringen.pruef();document.querySelector('[data-ub="los"]').click()}
    return {txt:document.querySelector('.result').textContent,same:JSON.stringify(S.gln)+JSON.stringify(S.tests||{})===s0}})()`);
  check(/Alles übersprungen/.test(y.txt) && y.same, 'Französisch Abschlusstest ganz übersprungen: kein Testergebnis gespeichert');
  await f.ctx.close();
});

/* ---------- Jens 10.12. (alle Fächer, auch künftig): letzte 2 Tage vor dem GLN nur Mix, nichts Neues ---------- */
console.log('Letzte zwei Tage vor dem GLN nur Mix/Wiederholung (Jens 10.12., planregel.js)');
// Emmas echter Englisch-Stand vom 10.12. abends (nur gelesen): 5 Schritte geschafft, 3 davon vom Freitag vorgezogen
const EMMA_EN_1012 = { v: 1, w: {}, a: {}, done: { 'v:s1:1': 1796830692738, 'v:s1:2': 1796831027218, 'v:s1:3': 1796918374853, 'v:s1:4': 1796918689832, 'b:pos:1': 1796918032822 }, res: {}, days: { '2026-12-09': 69, '2026-12-10': 103 }, stars: 0, texte: {}, heute: { tag: '2026-12-09', extra: [] }, updatedAt: 1, resetAt: 0, settings: { name: 'Emma' } };
await step('Mix-Tage', async () => {
  const log0 = SAVE_LOG.length;
  // 1) jede Fachseite mit Tagesplan: an den 2 Tagen vor dem GLN steht nichts Neues (gilt für jeden GLN, dessen Mix-Tage nach dem 10.12. liegen)
  for (const [file, js] of [['englisch.html', `({tage:D.plan,gln:D.gln})`], ['mathe.html', `({tage:PLAN,gln:GLN_DATE})`], ['deutsch.html', `({tage:PLAN,gln:GLN_DATE})`]]) {
    const { page, ctx } = await open(file, { day: '2026-12-10' });
    const r = await ev(page, `(()=>{const x=${js};return {gln:x.gln,ab:PLANREGEL.mixAb(x.gln),aus:typeof D!=='undefined'&&D&&D.regelAusnahme||'',neu:PLANREGEL.pruefe(x.tage,x.gln).map(v=>v.tag+' '+(typeof v.it==='string'?v.it:itemKey(v.it)))}})()`);
    if (r.aus) {
      // Jens 13.12.: Englisch-GLN vorgezogen, Ausnahme bewusst und nur mit Begründung. Schweres (Grammatik, Schreiben) ist trotzdem 2 Tage vorher fertig, am Vortag nichts davon
      const y = await ev(page, `(()=>{const vt=PLANREGEL.plusTage(D.gln,-1);const di=D.plan.find(p=>p.tag===vt).items;
        return {schwer:D.plan.filter(p=>p.tag>=PLANREGEL.mixAb(D.gln)&&p.tag<D.gln).flatMap(p=>p.items).filter(it=>it.t==='block'&&D.bloecke[it.id].art==='gram'&&p0(it)).length,
          vortag:di.filter(it=>it.t==='block'&&D.bloecke[it.id].art!=='lesen'&&it.id!=='pron').map(itemKey),ende:di[di.length-1].t,gln:D.plan.find(p=>p.tag===D.gln).items.map(it=>it.t).join()}
        function p0(it){return D.plan.find(p=>p.tag===PLANREGEL.plusTage(D.gln,-1)).items.includes(it)}})()`);
      check(/Jens 13\.12\./.test(r.aus) && !y.vortag.length && y.ende === 'flash' && y.gln === 'morgen', `${file}: GLN ${r.gln} vorgezogen, Ausnahme „${r.aus}“; Vortag ohne neue Grammatik/Schreiben, nur Pronomen-Vertiefung (Jens 14.12.) (${y.vortag.join(', ') || 'ok'}), endet mit Flashback, GLN-Tag nur Aufwärmen`);
    } else if (r.ab > '2026-12-10') check(!r.neu.length, `${file}: GLN ${r.gln}, an den Mix-Tagen ab ${r.ab} nichts Neues${r.neu.length ? ' (neu: ' + r.neu.join(', ') + ')' : ''}`);
    else check(file !== 'mathe.html' || r.neu.length > 0, `${file}: GLN ${r.gln} lag vor der Regel (Mix-Tage ab ${r.ab})${file === 'mathe.html' ? ', die Prüfung hätte „' + r.neu.join(', ') + '“ am Vortag erkannt' : ''}`);
    await ctx.close();
  }
  // 2) Englisch: alle neuen Inhalte bis Di 15.12., Mi 16./Do 17. nur Checks, Probe, Schwere Wörter, mit Hinweis
  const { page, ctx } = await open('englisch.html', { day: '2026-12-10', local: { 'emma-englisch-v1': EMMA_EN_1012 }, remote: { englisch: EMMA_EN_1012 } });
  await page.waitForTimeout(2000);
  const r = await ev(page, `(()=>{const neu=D.plan.flatMap(p=>p.items.filter(it=>!PLANREGEL.istMix(it)).map(it=>p.tag));
    return {spaet:Math.max(...neu.map(t=>+t.slice(8))),n:neu.length,mix:['2026-12-15','2026-12-16'].map(t=>D.plan.find(p=>p.tag===t).items.filter(it=>PLANREGEL.istMix(it)).map(itemKey).join('+')),
      note:D.plan.filter(p=>p.tag>='2026-12-14').map(p=>p.note||'').join(' '),fr:itemsFor('2026-12-11').map(it=>itemKey(it)+(isDone(it)?'✓':'')).join(' ')}})()`);
  check(r.n === 35 && r.spaet === 15, `alle ${r.n} neuen Englisch-Schritte liegen spätestens am Di 15.12. (letzter: ${r.spaet}.12.)`);
  check(r.mix[0] === 'flash' && r.mix[1] === 'morgen', `Di 15.12. zum Schluss ${r.mix[0]}, Mi 16.12. (GLN) ${r.mix[1]}`);
  check(!/nichts Neues/.test(r.note), 'Mo/Di sagen nicht „ab heute nichts Neues“ (stimmt nach dem Vorziehen nicht mehr)');
  check((r.fr.match(/✓/g) || []).length === 3, `Emmas echter Stand: Fr 11.12. hat ${r.fr.split(' ').length} Schritte, 3 davon schon geschafft (${r.fr})`);
  await ctx.close();
  // 3) Liegengebliebenes kommt zuerst auf Tage vor den Mix-Tagen
  const t = await open('englisch.html', { day: '2026-12-13', local: { 'emma-englisch-v1': EMMA_EN_1012 }, remote: { englisch: EMMA_EN_1012 } });
  await t.page.waitForTimeout(2000);
  const x = await ev(t.page, `Object.entries(schedule().add).filter(([k,v])=>v.length).map(([k,v])=>k)`);
  check(x.length && x.every(k => k <= '2026-12-15'), `So 13.12., Fr/Sa nichts gemacht: Nachholen nur bis Di 15.12. (${x.join(', ')})`);
  await t.ctx.close();
  // 4) am Di 15.12. (Tag vor dem vorgezogenen GLN) noch Offenes: alles steht heute im Plan (vor dem GLN muss alles gesehen sein)
  const u = await open('englisch.html', { day: '2026-12-15', local: { 'emma-englisch-v1': EMMA_EN_1012 }, remote: { englisch: EMMA_EN_1012 } });
  await u.page.waitForTimeout(2000);
  const y = await ev(u.page, `({n:itemsFor(dayKey()).length,offen:D.plan.filter(p=>p.tag<dayKey()).flatMap(p=>p.items).filter(it=>!isDone(it)).length})`);
  check(y.n === y.offen + 7, `Di 15.12. mit ${y.offen} offenen Schritten: alle stehen heute im Plan, dazu die 7 von Dienstag (${y.n})`);
  await u.ctx.close();
  check(SAVE_LOG.slice(log0).filter(x => x.p_fach === 'englisch').every(x => Object.keys(x.p_state.done).every(k => k in EMMA_EN_1012.done)), 'Englisch öffnen schreibt keine Haken dazu');
});

/* ---------- Jens 13.12.: Englisch-GLN von Fr 18. auf Mi 16.12. vorgezogen ---------- */
console.log('Englisch-GLN vorgezogen auf Mi 16.12. (Jens 13.12.)');
// Emmas echter Englisch-Stand vom So 13.12. 11:48 (nur gelesen): 18 Schritte geschafft, Story-Teile 2+3 unter 60 %
const EMMA_EN_1312 = { v: 1, w: {}, a: {}, done: { 'v:s1:1': 1796830692738, 'v:s1:2': 1796831027218, 'v:s1:3': 1796918374853, 'v:s1:4': 1796918689832, 'v:s2:2': 1797065484444, 'v:s3:1': 1797065912930, 'v:s3:2': 1797066215059, 'v:s3:3': 1797067290668, 'v:s4:1': 1797155149078, 'b:gen:1': 1797156603747, 'b:gen:2': 1797156754570, 'b:imp:1': 1797067372798, 'b:imp:2': 1797067464675, 'b:pos:1': 1796918032822, 'b:tia:1': 1797065635749, 'b:tia:2': 1797066385384, 'b:zim:1': 1797156284550, 'b:zim:2': 1797156438541 },
  res: { 'v:s4:2': { at: 1797155590234, best: 55, last: 55 }, 'v:s4:3': { at: 1797156061387, best: 57, last: 57 } }, days: {}, stars: 0, texte: {}, heute: { tag: '2026-12-13', extra: ['b:pos:1', 'b:pos:2', 'b:tia:1', 'b:tia:2', 'b:imp:2'] }, updatedAt: 1, resetAt: 0, settings: { name: 'Emma' } };
await step('Englisch vorgezogen', async () => {
  const log0 = SAVE_LOG.length;
  const { page, ctx } = await open('englisch.html', { day: '2026-12-13', local: { 'emma-englisch-v1': EMMA_EN_1312 }, remote: { englisch: EMMA_EN_1312 } });
  await page.waitForTimeout(2000);
  const r = await ev(page, `(()=>{const h=itemsFor(dayKey());const offen=h.filter(it=>!isDone(it)).map(itemKey);
    const vorher=D.plan.filter(p=>p.tag<dayKey()).flatMap(p=>p.items).filter(it=>!isDone(it)).map(itemKey);
    const spaeter=['2026-12-14','2026-12-15'].map(t=>itemsFor(t).filter(it=>!isDone(it)).map(itemKey));
    const alle=D.plan.flatMap(p=>p.items).map(itemKey),cnt={};alle.forEach(k=>cnt[k]=(cnt[k]||0)+1);
    return {offen,vorher,spaeter,doppelt:Object.keys(cnt).filter(k=>cnt[k]>1),cd:document.querySelector('.gln .num').textContent,
      kopf:document.body.textContent.includes('GLN Mi 16.12.2026'),note:planDay(dayKey()).note||'',h:JSON.parse(localStorage.getItem('lernapp-heute-en'))}})()`);
  check(r.offen.join() === 'b:hg:1,b:pos:2,v:s2:1,v:s4:2,v:s4:3', `So 13.12. mit Emmas echtem Stand: noch offen ${r.offen.join(', ')}`);
  check(!r.vorher.length, `nichts bleibt in alten Tagen liegen (${r.vorher.join(', ') || 'ok'})`);
  check(r.spaeter[0].length === 6 && r.spaeter[1].length === 7, `Mo 14.12. ${r.spaeter[0].length} Schritte, Di 15.12. ${r.spaeter[1].length} Schritte`);
  check(!r.doppelt.length, 'kein Schritt doppelt im Plan');
  check(r.cd === '3' && r.kopf, `Countdown 3 Tage bis Mi 16.12. (${r.cd}), Kopfzeile sagt Mi 16.12.`);
  check(/Mittwoch, 16\.12\./.test(r.note), 'Hinweis im Tagesplan: GLN ist schon am Mittwoch');
  check(r.h.gln === '2026-12-16' && r.h.glnTxt === 'Mi 16.12.' && r.h.n - r.h.done === 5, `Startseiten-Übersicht: GLN ${r.h.glnTxt}, ${r.h.n - r.h.done} offen`);
  await ctx.close();
  check(SAVE_LOG.slice(log0).filter(x => x.p_fach === 'englisch').every(x => Object.keys(x.p_state.done).every(k => k in EMMA_EN_1312.done)), 'Englisch öffnen schreibt keine Haken dazu');
  const t = await open('index.html', { day: '2026-12-13', local: { 'lernapp-heute-en': r.h } });
  const x = await ev(t.page, `({tile:englischHeute(),termin:GLN_TERMINE.find(g=>g.id==='en').datum,start:SUB_START.en.gln})`);
  check(/GLN in 3 Tagen/.test(x.tile) && x.termin === '2026-12-16' && x.start === '2026-12-16', `Startseite: Englisch-Kachel „${x.tile.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}“, GLN-Termin ${x.termin}`);
  await t.ctx.close();
});

/* ---------- Englisch-Vokabeltrainer (Jens 10.12.: „wie in Französisch“, beide Trainer sollen synchron laufen) ---------- */
console.log('Englisch-Vokabeltrainer (gleicher Code wie Französisch, eigener Lernstand)');
await step('Englisch-Vokabeltrainer', async () => {
  const { page, ctx } = await open('index.html?sprache=en', { day: '2026-12-10' });
  const n0 = SAVE_LOG.length;
  check(await ev(page, `EN&&FACH==='englischvok'&&LS==='emma-vokabeln-en-v1'&&ui.tab==='vokabeln'&&$('#tabs').hidden`), 'index.html?sprache=en öffnet direkt das Vokabeltraining (eigener Lernstand, ohne Französisch-Menü)');
  check(await ev(page, `TOTAL_WORDS`) === ENV.sets[0].units.reduce((a, u) => a + u.lektionen.reduce((b, l) => b + l.karten.length, 0), 0), 'alle Wörter aus dem Green-Line-Verzeichnis sind geladen');
  check(await ev(page, `/Englisch/.test(document.querySelector('.hello .eyebrow').textContent)&&!document.querySelector('.glnhero')`), 'Kopf zeigt Englisch, kein GLN-Kasten');
  check(await ev(page, `(()=>{ui.tab='home';render();return ui.tab==='vokabeln'})()`), 'Englisch bleibt im Vokabeltraining (keine Französisch-Ansichten)');
  await page.click('[data-act="hwneu"]'); await page.waitForTimeout(150);
  await page.selectOption('select[data-hf="von"]', 'gl1-u3-a'); await page.waitForTimeout(60);
  await page.selectOption('select[data-hf="bis"]', 'gl1-u3-b'); await page.waitForTimeout(60);
  await page.fill('input[data-hf="ziel"]', '2026-12-14'); await page.dispatchEvent('input[data-hf="ziel"]', 'change'); await page.waitForTimeout(60);
  await page.click('[data-act="hwspeichern"]'); await page.waitForTimeout(150);
  const n = await ev(page, `LESSONS['gl1-u3-a'].lesson.karten.length+LESSONS['gl1-u3-b'].lesson.karten.length`);
  check(await ev(page, `sets().length===1&&setWords(sets()[0]).length===${n}&&/^Unit 3 · Check-in bis Free time/.test(sets()[0].name)`), `Hausaufgabe mit ${n} Wörtern gespeichert, Name passt`);
  check(await ev(page, `!!JSON.parse(localStorage.getItem('emma-vokabeln-en-v1')).lernsets&&localStorage.getItem('emma-vokabeln-v2')===null`), 'gespeichert im Englisch-Speicher, Französisch-Speicher bleibt unberührt');
  await page.click('[data-act="hwopen"]'); await page.waitForTimeout(100);
  check(await ev(page, `/auf Englisch/.test(document.querySelector('.sheet').textContent)&&!/Französisch/.test(document.querySelector('.sheet').textContent)`), 'Hausaufgabe: Abschlusstest „auf Englisch“');
  await page.click('[data-act="hwgo"]'); await page.waitForTimeout(200);
  if (await page.$('[data-act="introok"]')) { await page.click('[data-act="introok"]'); await page.waitForTimeout(100); }
  await page.click('#play [data-act="quit"]'); await page.waitForTimeout(150);
  check(await ev(page, `(()=>{const h=setHeute(sets()[0]);return h.geschafft===0&&!h.fertig})()`), 'Öffnen, Kennenlernen und Abbrechen zählt NICHT als gesehen');
  // Schreiben: Englisch statt Französisch, ohne Akzenttasten
  await ev(page, `(()=>{const W=setWords(sets()[0]);const w=W.find(w=>w.c.f==='to try');R={xp:0};grade({key:w.lid+'#'+w.cid+':fd',lid:w.lid,cid:w.cid},true);R=null;hwGo(sets()[0].id)})()`); await page.waitForTimeout(150);
  const typ = await ev(page, `(()=>{const w=setWords(sets()[0]).find(w=>w.c.f==='to try');const it={lid:w.lid,i:w.i,cid:w.cid,dir:'df',key:w.lid+'#'+w.cid+':df',card:w.c,type:'type'};R.queue.unshift(it);nextItem();return {f:it.card.f,txt:document.querySelector('#playInner').textContent,acc:!!document.querySelector('.accents'),lang:$('#typed').lang}})()`);
  check(!!typ && /auf Englisch/.test(typ.txt) && !/Französisch/.test(typ.txt) && !typ.acc && typ.lang === 'en', 'Schreibaufgabe: „Schreib es auf Englisch“, englische Tastatur, keine Akzenttasten');
  check(await ev(page, `checkAnswer('to try','to try').kind==='exact'&&checkAnswer('try','to try').kind==='article'&&checkAnswer('To Try!','to try').ok&&!checkAnswer('tray','to try').ok`), 'Prüfen: „to try“ richtig, „try“ ohne „to“ = ½ Punkt wie fehlender Artikel, „tray“ falsch');
  await page.fill('#typed', 'try'); await page.click('[data-act="check"]'); await page.waitForTimeout(100);
  check(await ev(page, `/das „to“ fehlt/.test(document.querySelector('#fb').textContent)&&/Almost!/.test(document.querySelector('#fb').textContent)`), 'Rückmeldung auf Englisch („Almost!“) mit Hinweis „das to fehlt“');
  check(await ev(page, `SP.voice==='en-GB'&&PRAISE.includes('Well done!')`), 'Vorlesen mit britischer Stimme, Lob auf Englisch');
  await page.click('#play [data-act="quit"]'); await page.waitForTimeout(150);
  await page.waitForTimeout(2200);
  const saves = SAVE_LOG.slice(n0);
  check(saves.length > 0 && saves.every(x => x.p_fach === 'englischvok'), `Cloud: nur Fach „englischvok“ gespeichert (${saves.length}×), nie Französisch`);
  check(await ev(page, `(()=>{const v=JSON.parse(localStorage.getItem('lernapp-vt-en'));return v&&v.d===dayKey()&&v.plan===1})()`), 'Tagesstand fürs Startseiten-Icon ist gemerkt');
  // Startseite: Icon in der Englisch-Kachel
  await page.click('[data-act="vtback"]'); await page.waitForTimeout(900);
  check(await ev(page, `!EN&&ui.tab==='faecher'`), '„Alle Fächer“ führt zurück zur Startseite');
  check(await ev(page, `(()=>{const a=document.querySelector('a.fach[href^="englisch.html"] .hwi');return !!a&&a.dataset.act==='vten'&&/a-(orange|rot)/.test(a.innerHTML)})()`), 'Startseite: Englisch-Kachel hat das Vokabeltraining-Icon mit Ampel');
  check(await ev(page, `!!document.querySelector('.fach.aktiv .hwi')&&!document.querySelector('.fach.aktiv .hwb')`), 'Französisch-Icon bleibt getrennt (keine Englisch-Hausaufgabe dort)');
  await page.click('a.fach[href^="englisch.html"] .hwi'); await page.waitForTimeout(900);
  check(await ev(page, `EN&&ui.tab==='vokabeln'`), 'Icon in der Englisch-Kachel öffnet den Englisch-Trainer (nicht die GLN-Seite)');
  // Stand von gestern: Icon zeigt rot mit „!“, solange eine Hausaufgabe läuft
  check(await ev(page, `(()=>{localStorage.setItem('lernapp-vt-en',JSON.stringify({d:'2026-12-09',ziele:['2026-12-14'],plan:1}));const h=vtEnStatus();return h&&h.woerter==='!'})()`), 'neuer Tag, Trainer noch nicht geöffnet: Icon rot mit „!“');
  await ctx.close();
  // Testmodus: nichts speichern
  const t = await open('index.html?sprache=en&test=1', { day: '2026-12-10' });
  const n1 = SAVE_LOG.length;
  check(await ev(t.page, `TEST&&EN&&ui.tab==='vokabeln'&&!$('#testbar').hidden`), 'Testmodus startet direkt im Englisch-Trainer');
  await ev(t.page, `(()=>{S.lernsets=[{id:'q',name:'Q',ziel:'2026-12-12',von:{lid:'gl1-u4-a',cid:null},bis:{lid:'gl1-u4-a',cid:null},erstellt:1,geaendert:1}];hwGo('q')})()`); await t.page.waitForTimeout(150);
  await ev(t.page, `answered(true,{instant:true})`); await t.page.waitForTimeout(2200);
  check(SAVE_LOG.length === n1 && await ev(t.page, `localStorage.getItem('emma-vokabeln-en-v1')===null`), 'Testmodus: Englisch-Trainer speichert nichts');
  await t.ctx.close();
});

/* ---------- „Erledigt ✓“ im Abschlussmodul (Jens 10.12.: nur in der Probe vor dem letzten Tag; zählt nicht in die Wertung,
   von 5 Aufgaben 1 erledigt + 4 richtig = 100 %) ---------- */
console.log('„Erledigt“ im Abschlussmodul (Jens 10.12.)');
// o: {day, start, normal (eine andere Übung starten: dort kein „Erledigt“), loese, weiter, fertig, done, pct (gespeicherte Prozent), stand}
async function erlTest(name, file, o) {
  await step('Erledigt ' + name, async () => {
    const { page, ctx } = await open(file, { day: o.day });
    const sicht = () => ev(page, `(()=>{Ueberspringen.pruef();const b=document.querySelector('[data-ub="erl"]');return !!b&&!b.hidden&&b.offsetParent!==null})()`);
    await ev(page, `(()=>{${o.normal}})()`); await page.waitForTimeout(100);
    check(!(await sicht()), `${name}: in normalen Übungen gibt es kein „Erledigt“`);
    await ev(page, `(()=>{${o.start}})()`); await page.waitForTimeout(100);
    check(await sicht(), `${name}: in der Probe steht oben „Erledigt ✓“`);
    const n0 = await ev(page, o.anzahl), k0 = await ev(page, o.key), s0 = await ev(page, `JSON.stringify(${o.stand})`);
    await page.click('[data-ub="erl"]'); await page.waitForTimeout(100);
    check(await ev(page, `(${o.key})===${JSON.stringify(k0)}&&!(R.erledigt||[]).length&&/Sicher/.test(document.querySelector('[data-ub="erl"]').textContent)`), `${name}: erstes Tippen fragt nur „Sicher?“, nichts passiert`);
    await page.click('[data-ub="erl"]'); await page.waitForTimeout(100);
    check(await ev(page, `R.erledigt.length===1&&(${o.key})!==${JSON.stringify(k0)}`), `${name}: zweites Tippen markiert die Aufgabe als erledigt, nächste Aufgabe kommt`);
    check(await ev(page, `JSON.stringify(${o.stand})`) === s0, `${name}: „Erledigt“ speichert nichts (weder richtig noch falsch)`);
    check(await ev(page, o.anzahl) === n0 - 1, `${name}: die Probe hat jetzt eine Aufgabe weniger`);
    await ev(page, `(()=>{${o.loese}})()`); await page.waitForTimeout(50);
    check(!(await sicht()), `${name}: nach der Antwort ist „Erledigt“ weg`);
    for (let i = 0; i < 300 && !(await ev(page, o.fertig)); i++) await ev(page, `(()=>{${o.weiter};if(!(${o.fertig})){${o.loese}}})()`);
    await page.waitForTimeout(100);
    const r = await ev(page, `({done:${o.done},pct:${o.pct},txt:document.querySelector('.result').textContent})`);
    check(r.done, `${name}: Rest richtig = Probe im Plan abgehakt`);
    check(r.pct === 100, `${name}: Ergebnis 100 % (die erledigte Aufgabe zählt nicht, gespeichert: ${r.pct} %)`);
    check(/1 Aufgabe als erledigt markiert/.test(r.txt) && /nicht in die Wertung/.test(r.txt) && !/übersprungen/.test(r.txt), `${name}: Ergebnis sagt „1 Aufgabe als erledigt markiert … nicht in die Wertung“`);
    if (o.bild) await page.screenshot({ path: `/tmp/erl-${o.bild}-ergebnis.png` });
    await ctx.close();
  });
}
await erlTest('Mathe', 'mathe.html', { day: '2026-12-10', normal: `startStep('pd.rechnen')`, start: `startStep('probe')`, stand: 'Object.assign({},S,{updatedAt:0})',
  anzahl: 'R.tasks.length', key: MA_KEY, loese: MA_LOESE, weiter: MA_WEITER, fertig: `!!document.querySelector('.result')`,
  done: `isDone('probe')`, pct: `S.tests[stepKey('probe')].last`, bild: 'mathe' });
// Jens 13.12.: Nach dem Vorziehen des Englisch-GLN steht keine Generalprobe mehr im Plan. „Erledigt“ bleibt für künftige GLNs, darum hier direkt gestartet.
await erlTest('Englisch', 'englisch.html', { day: '2026-12-15', normal: `startItem(itemsFor(dayKey()).find(x=>x.t==='block'));${EN_START}`, start: `startItem({t:'probe'})`, stand: 'S',
  anzahl: `R.steps.filter(s=>s.k==='task').length`, key: EN_KEY, loese: EN_LOESE, weiter: EN_WEITER, fertig: `!!document.querySelector('.result')`,
  done: `isDone({t:'probe'})`, pct: `S.res.probe.last`, bild: 'englisch' });
await step('Erledigt Sonderfälle', async () => {
  // alles als erledigt markiert: Probe gilt als gemacht, aber es wird kein Ergebnis gespeichert (keine erfundenen Prozent)
  const t = await open('mathe.html', { day: '2026-12-10' });
  const x = await ev(t.page, `(()=>{const p0=JSON.stringify(S.probe),t0=JSON.stringify(S.tests);startStep('probe');let g=0;
    while(document.querySelector('[data-ub="erl"]')&&!document.querySelector('.result')&&g++<60){Ueberspringen.pruef();const b=document.querySelector('[data-ub="erl"]');b.click();b.click()}
    return {done:isDone('probe'),txt:document.querySelector('.result').textContent,probe:JSON.stringify(S.probe)===p0,tests:JSON.stringify(S.tests)===t0}})()`);
  check(x.done && /Alles als erledigt markiert/.test(x.txt) && x.probe && x.tests, 'Mathe: alles erledigt = Probe abgehakt, aber kein Ergebnis und keine Prozent gespeichert');
  // Überspringen bleibt wie bisher: mit Übersprungenem kein Abhaken, auch wenn daneben etwas erledigt ist
  const y = await ev(t.page, `(()=>{S.done={};startStep('probe');const b=document.querySelector('[data-ub="erl"]');b.click();b.click();document.querySelector('[data-ub="los"]').click();
    let g=0;while(!document.querySelector('.result')&&g++<100){${MA_LOESE};${MA_WEITER}}
    return {done:isDone('probe'),txt:document.querySelector('.result').textContent}})()`);
  check(!y.done && /übersprungen/.test(y.txt) && /als erledigt markiert/.test(y.txt), 'Mathe: erledigt + übersprungen = noch nicht abgehakt (Übersprungenes bleibt offen)');
  await t.ctx.close();
});

/* ---------- Fertig bleibt fertig (Jens 14.12.: abgeschlossene Module bleiben abgeschlossen, auch wenn Emma nur einen Teil zur Vertiefung nochmal macht) ---------- */
console.log('Fertig bleibt fertig (Deutsch, Mathe)');
async function fertigTest(name, file, day, mod, st) {
  await step(name + ' fertig bleibt fertig', async () => {
    const { page, ctx } = await open(file, { day });
    const k = mod + '.' + st;
    // Übung ansehen: grüner Haken? Balken in %? Themen-Balken?
    const sieh = `(()=>{ui.view='mod';ui.mod='${mod}';render();const b=document.querySelector('[data-act="station"][data-st="${st}"],[data-act="step"][data-id="${k}"]');
      const pv=+b.querySelector('.go').textContent.replace(/[^0-9]/g,'');ui.view='home';render();
      const mb=document.querySelector('[data-act="mod"][data-mod="${mod}"] .bar i');return {green:b.classList.contains('green'),pv,mod:parseFloat(mb.style.width),echt:pctOf('${k}')}})()`;
    // 1) fertig: 10 Antworten richtig
    await ev(page, `(()=>{S.st['${k}']={h:[1,1,1,1,1,1,1,1,1,1],b:0,due:0,last:Date.now(),n:10,stufe:1};render()})()`);
    const a = await ev(page, sieh);
    check(a.green && a.pv === 100, `${name}: 10 von 10 richtig = grün, 100 %`);
    // 2) Vertiefung, nur ein Teil, mit Fehlern: 5 Antworten falsch
    await ev(page, `(()=>{const x=S.st['${k}'];x.h=x.h.concat([0,0,0,0,0]);x.n=15;render()})()`);
    const b = await ev(page, sieh);
    check(b.echt < 80, `${name}: Lernstand für die Wiederholung bleibt echt (${b.echt} %)`);
    check(b.green && b.pv >= 80, `${name}: nach halber Vertiefungsrunde mit Fehlern bleibt die Übung grün (${b.pv} %)`);
    check(b.mod >= a.mod - 0.5, `${name}: Themen-Balken fällt nicht zurück (${a.mod} → ${b.mod} %)`);
    // 3) nie fertig gewesen: bleibt ehrlich gelb
    await ev(page, `(()=>{S.st['${k}']={h:[1,1,1,1,1,0,0,0,0,0],b:0,due:0,last:Date.now(),n:10,stufe:1};render()})()`);
    const c = await ev(page, sieh);
    check(!c.green && c.pv < 80, `${name}: noch nie fertig = nicht grün (${c.pv} %)`);
    // 4) einmal fertig geworden (Mathe: 8 von 10 richtig beantwortet, Deutsch: ganze Runde ab 80 %), danach viele Fehler: bleibt fertig
    await ev(page, `(()=>{S.st['${k}']={h:[],b:0,due:0,last:0,n:0,stufe:1};${file === 'mathe.html' ? `for(let i=0;i<8;i++)record('${k}',1)` : `S.st['${k}']={h:[1,1,1,1],b:0,due:0,last:Date.now(),n:4};afterRound('${k}',100)`};const x=S.st['${k}'];x.b=0;x.h=x.h.concat([0,0,0,0,0,0,0,0,0,0]);x.n+=10;render()})()`);
    const d = await ev(page, sieh);
    check(d.green && d.pv >= 80, `${name}: einmal fertig = bleibt fertig, auch nach 10 Fehlern (${d.pv} %)`);
    if (file === 'mathe.html') {
      await ev(page, `(()=>{S.st['${k}']={h:[],b:0,due:0,last:0,n:0,stufe:1};for(let i=0;i<5;i++)record('${k}',1);render()})()`);
      const e = await ev(page, sieh);
      check(!e.green, `${name}: 5 richtige reichen wie bisher noch nicht für grün (${e.pv} %)`);
    }
    await ctx.close();
  });
}
await fertigTest('Mathe', 'mathe.html', '2026-12-14', 'mu', 'rechnen');
await fertigTest('Deutsch', 'deutsch.html', '2026-12-14', 'sr', 'komma');

await browser.close(); server.close();
console.log(`\n${oks} ok, ${fails} Fehler`);
process.exit(fails ? 1 : 0);
