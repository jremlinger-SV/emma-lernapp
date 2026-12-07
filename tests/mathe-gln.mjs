// Prüfskript Mathe-GLN (Fr 11.12.2026). Läuft VOR JEDEM LIVEGANG:  node tests/mathe-gln.mjs
// 1) Rechnet jede Aufgabenart hundertfach nach (Lösung, Lösungsweg, Auswahl, Periode, Dezimalbruch).
// 2) Spielt Runden durch: Öffnen hakt nichts ab, Falsches kommt wieder, abgehakt erst wenn alles sitzt.
// Supabase wird nicht angesprochen (kein Familiencode, alle RPC-Aufrufe blockiert).
import { createRequire } from 'module';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, r));
const BASE = `http://localhost:${server.address().port}/`;
let fails = 0, oks = 0;
function check(cond, msg) { if (cond) { oks++; console.log('  ✓ ' + msg); } else { fails++; console.log('  ✗ ' + msg); } }

const browser = await chromium.launch();
async function open(day, file = 'mathe.html') {
  const ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('  ✗ JS-Fehler: ' + e.message); });
  await page.clock.setFixedTime(new Date(day + 'T15:00:00+01:00'));
  await page.route('**/rest/v1/rpc/**', r => r.abort());
  await page.route('https://fonts.googleapis.com/**', r => r.abort());
  await page.goto(BASE + file);
  return { ctx, page };
}

// ---------- 1) Aufgaben nachrechnen ----------
console.log('Aufgaben nachrechnen');
{
  const { ctx, page } = await open('2026-12-05');
  const res = await page.evaluate(() => {
    const M = window.__M, errs = [], cnt = {};
    // HTML-Rechenausdruck -> Zahl (Brüche, gemischte Zahlen, Doppelbrüche, · : + −)
    function expr(node) {
      let out = '';
      const kids = [...node.childNodes];
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i];
        if (k.nodeType === 3) { out += k.textContent; continue; }
        if (k.classList && k.classList.contains('mx')) {
          const nx = kids[i + 1];
          if (nx && nx.classList && nx.classList.contains('fr')) { const [z, n] = nx.children; out += '(' + k.textContent + '+((' + expr(z) + ')/(' + expr(n) + ')))'; i++; } else out += k.textContent;
          continue;
        }
        if (k.classList && k.classList.contains('fr')) { const [z, n] = k.children; out += '((' + expr(z) + ')/(' + expr(n) + '))'; continue; }
        out += expr(k);
      }
      return out;
    }
    function val(html) {
      const d = document.createElement('div'); d.innerHTML = html;
      let e = expr(d).replace(/=/g, '').replace(/·/g, '*').replace(/:/g, '/').replace(/−/g, '-').replace(/²/g, '**2').replace(/\s+/g, '');
      if (!/^[0-9+\-*/().]+$/.test(e)) throw new Error('kein Ausdruck: ' + e);
      return Function('return ' + e)();
    }
    const fv = a => a[0] / a[1];
    const near = (x, y) => Math.abs(x - y) < 1e-9;
    const bad = s => /undefined|NaN|\[object/.test(s);
    function test(m, s, t) {
      const id = m + '.' + s + ' ' + (t.kind || t.t);
      cnt[id] = (cnt[id] || 0) + 1;
      const all = JSON.stringify([t.q, t.why, t.opts, t.parts, t.steps && t.steps.map(x => [x.lbl, x.why])]);
      if (bad(all)) errs.push(id + ': undefined/NaN im Text ' + all.slice(0, 200));
      if (t.t === 'mc') { if (!(t.a >= 0 && t.a < t.opts.length)) errs.push(id + ': Lösung fehlt'); if (new Set(t.opts).size !== t.opts.length) errs.push(id + ': doppelte Auswahl ' + t.opts.join(' | ')); }
      if (t.t === 'frac' && t.qcalc && /=\s*$/.test(t.q) && !/Doppel|Quadrat/.test('')) {
        try { const v = val(t.q); if (!near(v, fv(t.a))) errs.push(id + ': Lösung falsch ' + t.q + ' -> ' + t.a); } catch (e) { /* Text-Aufgabe */ }
      }
      if (t.t === 'frac') { const g = (a, b) => b ? g(b, a % b) : a; if (t.form === 'red' && g(t.a[0], t.a[1]) !== 1) errs.push(id + ': Lösung nicht gekürzt'); }
      if (t.t === 'per') { const p = M.perInfo(t.a); if (!p.per) errs.push(id + ': nicht periodisch ' + t.a);
        const x = { g: String(p.int), v: p.pre, p: p.per }; const L = p.pre.length, q = p.per.length;
        x.val = [(p.int * 10 ** L + (+p.pre || 0)) * (10 ** q - 1) + (+p.per), 10 ** L * (10 ** q - 1)];
        if (!M.judgePer(x, t.a).ok) errs.push(id + ': eigene Lösung wird nicht angenommen ' + t.a);
        if (!near(x.val[0] / x.val[1], fv(t.a))) errs.push(id + ': Periode falsch ' + t.a); }
      if (t.t === 'weg') {
        const sv = val(t.start); t.parts.slice(0, t.n).forEach(l => { if (!near(val(l), sv)) errs.push(id + ': Zeile falsch ' + t.start + ' ' + l); });
        if (near(val(t.parts[t.n]), sv)) errs.push(id + ': falsche Zeile ist gar nicht falsch ' + t.start + ' ' + t.parts[t.n]);
      }
      if (t.t === 'steps') t.steps.forEach(st => {
        if (st.t === 'dec' && !M.decInfo(st.a)) errs.push(id + ': Dezimalbruch bricht nicht ab');
        if (st.t === 'int' && !(Number.isInteger(st.a) && st.a >= 0)) errs.push(id + ': Schritt ohne Ganzzahl ' + st.lbl);
        if (st.t === 'int' && /^Zehnerbruch|=\s*<span class="fr"><span>\?/.test(st.lbl) === false) {}
      });
      if (m === 'um' && t.t === 'steps') { // Tabelle: Werte stimmen zusammen
        const d = M.decInfo(t.steps.find(x => x.a && Array.isArray(x.a)).a);
        t.steps.forEach(st => { if (st.t === 'int' && st.a !== d.zn) errs.push(id + ': Zähler Zehnerbruch falsch'); });
      }
      if (m === 'pd' && s === 'schritt') { // schriftliche Division nachrechnen
        const [n, d] = t.steps[t.steps.length - 1].a; let r = n % d; for (let i = 0; i + 1 < t.steps.length - 1; i += 2) { const cur = r * 10; if (t.steps[i].a !== Math.floor(cur / d) || t.steps[i + 1].a !== cur % d) errs.push(id + ': Division falsch ' + n + '/' + d); r = cur % d; }
      }
    }
    for (const m of ['mu', 'dv', 'dg', 'fb', 'nz', 'um', 'pd', 'er', 'kz', 'as', 'gm']) {
      for (const s of M.MOD[m].st) {
        if (s === 'text') { M.TEXT[m].forEach(t => test(m, s, t)); continue; }
        for (let k = 0; k < 250; k++) {
          const st = s === 'rechnen' ? [1, 2, 3][k % 3] : 0;
          const t = s === 'rechnen' ? M.G[m].rechnen(st) : M.G[m][s]();
          test(m, s + (st ? st : ''), t);
        }
      }
    }
    for (let k = 0; k < 200; k++) test('dg', 'wegFehler', M.G.dg.wegFehler());
    // Richtig-oder-falsch mit Periodenstrich: Behauptung stimmt genau dann, wenn a true ist
    for (let k = 0; k < 400; k++) { const t = M.G.pd.rechnen(1); if (t.t !== 'tf') continue; const d = document.createElement('div'); d.innerHTML = t.q;
      const fr = d.querySelector('.fr'); const f = [+fr.children[0].textContent, +fr.children[1].textContent]; fr.remove();
      const sp = d.querySelector('.per'); const per = sp ? sp.textContent : ''; if (sp) sp.remove(); const [ip, pre] = d.textContent.replace('=', '').trim().split(',');
      const L = pre.length, q = per.length; const v = q ? ((+ip * 10 ** L + (+pre || 0)) * (10 ** q - 1) + (+per)) / (10 ** L * (10 ** q - 1)) : +(ip + '.' + pre);
      if (near(v, f[0] / f[1]) !== t.a) errs.push('Periodenstrich r/f falsch bewertet: ' + d.textContent + ' ' + per + ' a=' + t.a); }
    // Heftaufgaben (Originalaufgaben aus dem Buch): Lösung nachrechnen
    for (const m of Object.keys(M.HEFT)) M.HEFT[m].forEach(h => {
      cnt['heft ' + m + ' ' + h.ref] = 1;
      const html = h.e.replace(/(\d),(\d)/g, '$1.$2');
      try { if (!near(val(html), fv(h.a))) errs.push('Heft ' + h.ref + ': Lösung falsch ' + h.e + ' -> ' + h.a); } catch (e) { errs.push('Heft ' + h.ref + ': ' + e.message); }
      if ((h.form || 'red') === 'red' && (h.t || 'frac') === 'frac') { const g = (a, b) => b ? g(b, a % b) : a; if (g(h.a[0], h.a[1]) !== 1) errs.push('Heft ' + h.ref + ': nicht gekürzt'); }
      if (bad(JSON.stringify(h.why()))) errs.push('Heft ' + h.ref + ': undefined im Lösungsweg');
    });
    // Fehler-finden: genau die markierte Zeile ist falsch
    for (let k = 0; k < 200; k++) { const t = M.wegTask(['dg', 'mu', 'dv'][k % 3], true); const d = document.createElement('div'); d.innerHTML = t.q;
      const rows = [...d.querySelectorAll('.weg > div')].map(x => { x.querySelector('.zn').remove(); return x.innerHTML; }); const sv = val(d.querySelector('.weg').firstChild.textContent ? d.querySelector('.weg').innerHTML.split('<div>')[0] : '');
      rows.forEach((r, i) => { const okLine = near(val(r), sv); if ((i === t.a) === okLine) errs.push('Fehler finden: Zeile ' + (i + 1) + ' falsch markiert ' + r); }); }
    return { errs: errs.slice(0, 30), n: errs.length, cnt: Object.keys(cnt).length };
  });
  check(res.n === 0, `alle Aufgabenarten nachgerechnet (${res.cnt} Arten, je bis 250 Stück)` + (res.n ? ':\n    ' + res.errs.join('\n    ') : ''));
  await ctx.close();
}

// ---------- 2) Abhaken nur nach echter Bearbeitung ----------
console.log('Abhaken und Wiederholen');
async function answer(page, right) {
  return page.evaluate(right => {
    const M = window.__M, R = M.R, t = R.tasks[R.i];
    const $ = s => document.querySelector(s);
    const set = (el, v) => { el.value = v; };
    if (t.t === 'erkl') { $('[data-act="next"]').click(); return 'erkl'; }
    const fillFrac = (root, a, form) => {
      if (form === 'exakt' || form === 'unecht') { set(root.querySelector('input.z'), a[0]); set(root.querySelector('input.n'), a[1]); return; }
      const w = Math.floor(a[0] / a[1]), r = a[0] % a[1];
      if (root.querySelector('input.w') && w) set(root.querySelector('input.w'), w);
      if (r || !w) { set(root.querySelector('input.z'), w && root.querySelector('input.w') ? r : a[0]); set(root.querySelector('input.n'), a[1]); }
    };
    const fill = (root, x) => {
      if (x.t === 'int') set(root.querySelector('input'), right ? x.a : x.a + 1);
      else if (x.t === 'frac') fillFrac(root, right ? x.a : [x.a[0] + 1, x.a[1]], x.form);
      else if (x.t === 'dec') { const d = M.decInfo(x.a); set(root.querySelector('input.dec'), right ? d.int + (d.k ? ',' + d.frac : '') : '9,99'); }
      else if (x.t === 'per') { const p = M.perInfo(x.a); set(root.querySelector('input.pg'), p.int); set(root.querySelector('input.pv'), p.pre); set(root.querySelector('input.pp'), right ? p.per : p.per + '1'); }
      else if (x.t === 'word') set(root.querySelector('input'), right ? x.a[0] : 'xyzxyz');
    };
    if (t.t === 'tf') { document.querySelector(`.opt[data-i="${(t.a === right) ? 0 : 1}"]`).click(); }
    else if (t.t === 'mc') { const i = right ? t.a : (t.a + 1) % t.opts.length; document.querySelector(`.opt[data-i="${i}"]`).click(); }
    else if (t.t === 'order') { t._sel = right ? t.parts.map((_, i) => i) : t.parts.map((_, i) => i).reverse(); $('[data-act="check"]').click(); }
    else if (t.t === 'weg') { t._sel = right ? t.parts.slice(0, t.n).map((_, i) => i) : [t.n].concat(t.parts.slice(0, t.n - 1).map((_, i) => i)); $('[data-act="check"]').click(); }
    else if (t.t === 'color') { t._on = Array.from({ length: right ? t.need : (t.need % t.d) + 1 }, (_, i) => i); $('[data-act="check"]').click(); }
    else if (t.t === 'steps') { let g = 0; while (!R.done && g++ < 30) { const st = t.steps[R.step]; fill($('.step.cur'), st); $('[data-act="check"]').click(); if (!R.done && document.querySelector('.fb.near')) $('[data-act="check"]').click(); } }
    else { fill($('#inp'), t); $('[data-act="check"]').click(); if (!R.done) $('[data-act="check"]').click(); }
    if (R.done) { const se = $('[data-act="selferr"]'), so = $('[data-act="selfok"]');
      if (se && window.__selfErr > 0) { window.__selfErr--; se.click(); }
      else if (so) { so.click(); return t.t; }
      $('[data-act="next"]').click(); }
    return t.t;
  }, right);
}
async function playStep(page, id, wrongAt = []) {
  await page.evaluate(id => document.querySelector(`[data-act="step"][data-id="${id}"]`).click(), id);
  let k = 0, guard = 0;
  while (guard++ < 80) {
    const st = await page.evaluate(() => window.__M.R ? (document.querySelector('.result') ? 'end' : 'run') : 'none');
    if (st !== 'run') break;
    const isErkl = await page.evaluate(() => { const R = window.__M.R; return R.tasks[R.i].t === 'erkl'; });
    await answer(page, isErkl || !wrongAt.includes(k));
    if (!isErkl) k++;
  }
  return page.evaluate(() => ({ n: window.__M.R.tasks.length, erkl: window.__M.R.tasks.filter(t => t.t === 'erkl').length, txt: document.querySelector('.result').innerText }));
}
{
  const { ctx, page } = await open('2026-12-05');
  const S = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__M.S)));
  // Öffnen und Abbrechen
  await page.evaluate(() => document.querySelector('[data-act="step"][data-id="mu.text"]').click());
  await page.evaluate(() => document.querySelector('[data-act="close"]').click());
  check(!(await S()).done['mu.text'], 'Schritt öffnen und gleich schließen hakt nichts ab');
  const h0 = await page.evaluate(() => JSON.parse(localStorage.getItem('lernapp-heute-mathe')));
  check(h0 && h0.datum === '2026-12-05' && h0.n === 5 && h0.done === 0, 'Startseiten-Übersicht: Sa 5 Schritte, 0 erledigt');
  // alles richtig
  const r1 = await playStep(page, 'mu.text');
  check((await S()).done['mu.text'] === '2026-12-05' && /abgehakt/.test(r1.txt), 'alles richtig: abgehakt');
  // Fehler: kommen wieder, Erklärung nach dem 2. Fehler, erst danach abgehakt
  await page.evaluate(() => document.querySelector('[data-act="close"]').click());
  const r2 = await playStep(page, 'mu.rechnen', [0, 1]);
  check(r2.n >= 8 + 2 && r2.erkl === 1, `2 Fehler: 2 Wiederholungen + „Nochmal erklärt“ in der Runde (${r2.n} Aufgaben, ${r2.erkl} Erklärung)`);
  check((await S()).done['mu.rechnen'] === '2026-12-05', 'nach dem Nacharbeiten der Fehler abgehakt');
  // Fehler auch bei der Wiederholung: bleibt offen, solange es nicht sitzt
  await page.evaluate(() => document.querySelector('[data-act="close"]').click());
  const r3 = await playStep(page, 'nz.rechnen', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  const s3 = await S();
  check(!s3.done['nz.rechnen'] && /Noch nicht abgehakt/.test(r3.txt), 'alles falsch: nicht abgehakt, Hinweis „Noch nicht abgehakt“');
  check(s3.fix.nz && s3.fix.nz.add > (s3.fix.nz.clr || 0), 'schwaches Thema wird für Do als „Nochmal“ vorgemerkt');
  const h1 = await page.evaluate(() => JSON.parse(localStorage.getItem('lernapp-heute-mathe')));
  check(h1.done === 2 && h1.offen.length === 3, 'Startseiten-Übersicht: 2 von 5 erledigt, 3 offen');
  // Heftaufgaben: Ergebnis eintippen, erst nach richtiger Eingabe abgehakt
  await page.evaluate(() => document.querySelector('[data-act="close"]').click());
  const r4 = await playStep(page, 'mu.heft', [0]);
  check((await S()).done['mu.heft'] === '2026-12-05' && r4.n === 5, `Heftaufgaben: Fehler kommt wieder, dann abgehakt (${r4.n} Aufgaben)`);
  // Selbstkontrolle: Ergebnis richtig, aber Fehler im Weg markiert -> zählt wie ein Fehler
  await page.evaluate(() => { document.querySelector('[data-act="close"]').click(); window.__selfErr = 1; document.body.insertAdjacentHTML('beforeend', '<button data-act="step" data-id="um.heft" hidden></button>'); });
  const r5 = await playStep(page, 'um.heft');
  const s5 = await S();
  check(r5.n === 5 && s5.done['um.heft'] && s5.tests['um.heft'].first < 100, `Selbstkontrolle „Fehler im Weg“: Aufgabe kommt nochmal, erst dann abgehakt (${r5.n} Aufgaben, 1. Versuch ${s5.tests['um.heft'].first} %)`);
  await ctx.close();
}
{ // Nachholen: Offenes von Sa erscheint am Mo, Probe am Do markiert Schwaches
  const { ctx, page } = await open('2026-12-07');
  const h = await page.evaluate(() => JSON.parse(localStorage.getItem('lernapp-heute-mathe')));
  // Planprüfung 6.12.: Offenes wird auf Mo bis Do verteilt (höchstens 6 pro Tag), nichts geht verloren
  const c = await page.evaluate(() => ({ pool: carryPool().length, all: Object.values(carryPlan()).flat().length, mo: carryFor(dayKey()).length }));
  check(c.pool === 9 && c.all === 9, `Mo: alle 9 offenen Schritte von Sa+So (ohne Wiederholung) sind auf Mo bis Do eingeplant`);
  check(h.n === 6 && h.done === 0 && c.mo === 3, `Mo: 3 eigene + 3 von vorher = ${h.n} Schritte, der Rest kommt an den nächsten Tagen`);
  check(await page.evaluate(() => document.querySelectorAll('.ps.open').length) === 3, 'Mo: 3 Schritte „Noch offen von vorher“ sichtbar');
  await ctx.close();
}
{ // Kurz wiederholen am So: Aufgaben aus den Themen vom Sa
  const { ctx, page } = await open('2026-12-06');
  await page.evaluate(() => document.querySelector('[data-act="step"][data-id="wdh.2026-12-06"]').click());
  const ms = await page.evaluate(() => window.__M.R.tasks.map(t => t._m));
  check(ms.length === 4 && ms.every(m => m === 'mu' || m === 'nz'), `So: Wiederholung mit 4 Aufgaben vom Sa (${ms.join(', ')})`);
  await page.evaluate(() => document.querySelector('[data-act="close"]').click());
  check(!(await page.evaluate(() => window.__M.isDone('wdh.2026-12-06'))), 'Wiederholung öffnen und schließen hakt nichts ab');
  await playStep(page, 'wdh.2026-12-06');
  check(await page.evaluate(() => window.__M.isDone('wdh.2026-12-06')), 'Wiederholung fertig gemacht: abgehakt');
  // Prüfung 4.12.: auch die „Leichtere Aufgabe“ nach dem 2. Fehler kommt bei Fehler nochmal, Runde bleibt nicht hängen
  await page.evaluate(() => document.querySelector('[data-act="close"]').click());
  const r6 = await playStep(page, 'dv.rechnen', [0, 1, 2]);
  check(await page.evaluate(() => window.__M.isDone('dv.rechnen')) && r6.erkl === 1, `2 Fehler + leichtere Aufgabe falsch, dann alles richtig: abgehakt (${r6.n} Aufgaben)`);
  // Foto der Heftrechnung: wird auf dem Gerät gespeichert, hakt aber nichts ab
  await page.evaluate(() => document.querySelector('[data-act="close"]').click());
  const img = await page.screenshot();
  await page.evaluate(() => document.querySelector('[data-act="step"][data-id="dv.heft"]').click());
  await page.setInputFiles('input[data-foto]', { name: 'rechnung.png', mimeType: 'image/png', buffer: img });
  await page.waitForFunction(() => /gespeichert|ging nicht/.test(document.querySelector('#fotook').textContent), null, { timeout: 5000 });
  check(/gespeichert/.test(await page.evaluate(() => document.querySelector('#fotook').textContent)), 'Heftaufgabe: Foto wird gespeichert');
  await page.evaluate(() => document.querySelector('[data-act="close"]').click());
  check(!(await page.evaluate(() => window.__M.isDone('dv.heft'))), 'Foto allein hakt nichts ab');
  await page.waitForSelector('details.fotos', { timeout: 3000 }).catch(() => {});
  check(/\(1\)/.test(await page.evaluate(() => (document.querySelector('details.fotos summary') || {}).textContent || '')), 'Eltern sehen das Foto unten auf der Mathe-Seite (1 Foto)');
  await ctx.close();
}
{
  const { ctx, page } = await open('2026-12-10');
  const r = await playStep(page, 'probe', [0, 5]);
  const s = await page.evaluate(() => JSON.parse(JSON.stringify(window.__M.S)));
  check(s.done.probe === '2026-12-10', 'Probe-GLN nach dem Schreiben abgehakt');
  check(Object.keys(s.fix).length === 2, `Probe: 2 Fehler → 2 Themen als „Nochmal“ (${Object.keys(s.fix).join(', ')})`);
  await page.evaluate(() => document.querySelector('[data-act="close"]').click());
  const fx = await page.evaluate(() => [...document.querySelectorAll('.ps')].map(b => b.dataset.id).filter(x => x.startsWith('fix.')));
  check(fx.length === 2, 'Do: „Nochmal“-Schritte stehen im Tagesplan');
  const rf = await playStep(page, fx[0]);
  const s2 = await page.evaluate(() => JSON.parse(JSON.stringify(window.__M.S)));
  check(rf.erkl === 1 && Object.keys(s2.done).some(k => k.startsWith(fx[0] + '.')), '„Nochmal“: erst Erklärung, dann Aufgaben, danach abgehakt');
  await ctx.close();
}
{ // Jens 7.12.: zwei „Nochmal“ schon am Di 8.12. (Emmas echter Stand vom 7.12.), echt durchgespielt
  const echt = fs.readFileSync(path.join(ROOT, 'tests', 'emma-mathe-2026-12-07.json'), 'utf8');
  const { ctx, page } = await open('2026-12-08');
  await page.evaluate(j => { S = JSON.parse(j); ui.day = null; render(); }, echt);
  const ids = await page.evaluate(() => [...document.querySelectorAll('.ps')].map(b => b.dataset.id));
  const nz = ids.find(x => x.startsWith('fix.nz@')), mu = ids.find(x => x.startsWith('fix.mu@'));
  check(ids.length === 5 && nz && mu, `Di 8.12.: 5 Schritte, darunter „Nochmal“ Natürliche Zahlen und Multiplizieren (${ids.join(', ')})`);
  await page.evaluate(id => document.querySelector(`[data-act="step"][data-id="${id}"]`).click(), nz);
  await page.evaluate(() => document.querySelector('[data-act="close"]').click());
  check(!(await page.evaluate(id => window.__M.isDone(id), nz)), '„Nochmal“ öffnen und schließen hakt nichts ab');
  const r = await playStep(page, nz);
  const s = await page.evaluate(() => JSON.parse(JSON.stringify(window.__M.S)));
  const key = 'fix.nz.' + JSON.parse(echt).fix.nz.add;
  check(r.erkl === 1 && s.done[key] === '2026-12-08' && s.fix.nz.clr > s.fix.nz.add, `„Nochmal“ am Di: erst Erklärung, dann Aufgaben, abgehakt unter ${key}`);
  check(Object.keys(JSON.parse(echt).done).every(k => s.done[k] === JSON.parse(echt).done[k]), 'alles bisher Geschaffte bleibt abgehakt');
  await page.evaluate(() => { document.querySelector('[data-act="close"]').click(); ui.day = window.__M.PLAN.findIndex(p => p.tag === '2026-12-10'); render(); });
  const doIds = await page.evaluate(() => [...document.querySelectorAll('.ps')].map(b => b.dataset.id));
  check(!doIds.some(x => x.startsWith('fix.nz') || x.startsWith('fix.mu')) && doIds.includes('fix.dv') && doIds.includes('fix.fb'), `Do 10.12.: kein zweites „Nochmal“ für Natürliche Zahlen/Multiplizieren (${doIds.join(', ')})`);
  await ctx.close();
}
{ // Testmodus schreibt nichts
  const { ctx, page } = await open('2026-12-05', 'mathe.html?test=1');
  await playStep(page, 'mu.text');
  const ls = await page.evaluate(() => [localStorage.getItem('emma-mathe-v1'), localStorage.getItem('lernapp-heute-mathe')]);
  check(!ls[0] && !ls[1], 'Testmodus speichert nichts');
  await ctx.close();
}
await browser.close(); server.close();
console.log(`\n${oks} ok, ${fails} Fehler`);
process.exit(fails ? 1 : 0);
