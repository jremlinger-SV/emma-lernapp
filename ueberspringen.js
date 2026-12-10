/* Überspringen in allen Übungen (Jens 8.12.2026: „baue an allen Übungen auch eine schlaue Überspringen-Funktion ein.
   Wenn übersprungen wird, zählt das natürlich nicht als erledigt, sondern bleibt offen. Ist vor allem für morgens, wenn es schnell gehen muss.“)
   So funktioniert es, für alle Fächer gleich:
   - Oben in der Runde steht „Überspringen ⏭“, solange die aktuelle Aufgabe noch nicht beantwortet ist.
   - Eine übersprungene Aufgabe wird NICHT bewertet und NICHT gespeichert: kein richtig, kein falsch, kein Lernstand.
     Die Seite legt sie auf einen Stapel „später“ (R.spaeter) und zeigt die nächste Aufgabe.
   - Am Ende der Runde: „⏭ 2 Aufgaben übersprungen. Die Übung bleibt offen.“ und der Knopf „Jetzt nachholen“,
     der genau die übersprungenen Aufgaben in derselben Runde nachholt.
   - Solange etwas übersprungen ist, wird die Übung nicht abgehakt (kein Plan-Häkchen, kein „bestanden“).
   Benutzung auf einer Seite:
     Ueberspringen.init({kann:()=>bool, los:()=>void, nach:()=>void})
       kann: darf die aktuelle Aufgabe jetzt übersprungen werden (unbeantwortet, keine Erklärseite)?
       los:  aktuelle Aufgabe auf den Stapel legen und weitergehen
       nach: übersprungene Aufgaben jetzt nachholen (vom Ergebnis-Bildschirm aus)
     Ueberspringen.knopf()        HTML für den Knopf oben (wird automatisch ein-/ausgeblendet)
     Ueberspringen.ergebnis(n)    HTML für den Ergebnis-Bildschirm (leer, wenn nichts übersprungen ist)
   „Erledigt ✓“ (Jens 10.12.2026: „nur im Abschlussmodul vor dem letzten Tag eine ERLEDIGT Option … Themen übersprungen, weil das Thema
   schon sitzt. Geht nicht in die Wertung ein … von 5 Aufgaben eine als erledigt markiert und die anderen 4 richtig = 100 %“):
   - Nur in der Probe/Generalprobe am Tag vor dem GLN (die Seite sagt es über erledigtKann).
   - Zweimal tippen (erst „Sicher? ✓“), damit nichts aus Versehen herausfällt.
   - Die Aufgabe fällt ganz aus der Wertung: nicht richtig, nicht falsch, nicht gespeichert. Die Probe zählt trotzdem als gemacht.
     Ueberspringen.init({…, erledigtKann:()=>bool, erledigt:()=>void})
     Ueberspringen.erledigtErgebnis(n)  HTML für den Ergebnis-Bildschirm (leer bei 0) */
const Ueberspringen = (() => {
  let h = {};
  function log(d) { try { if (window.LernLog) LernLog.ev('skip', d); else if (typeof window.logEv === 'function') window.logEv('skip', d) } catch (e) { } }
  const ok = () => { try { return !!(h.kann && h.kann()) } catch (e) { return false } };
  const okE = () => { try { return ok() && !!(h.erledigtKann && h.erledigtKann()) } catch (e) { return false } };
  function knopf() { return `<button class="ubtn uberl" data-ub="erl" aria-label="Sitzt schon: als erledigt markieren, zählt nicht in die Wertung"${okE() ? '' : ' hidden'}>Erledigt ✓</button><button class="ubtn" data-ub="los" aria-label="Diese Aufgabe überspringen"${ok() ? '' : ' hidden'}>Überspringen ⏭</button>` }
  function erledigtErgebnis(n) {
    if (!n) return '';
    return `<div class="uberlbox"><b>✓ ${n} ${n === 1 ? 'Aufgabe' : 'Aufgaben'} als erledigt markiert</b> (sitzt schon). ${n === 1 ? 'Sie zählt' : 'Sie zählen'} nicht in die Wertung, weder richtig noch falsch.</div>`
  }
  let sicher = null, sicherT = 0;
  function erlReset() { if (sicher) { sicher.textContent = 'Erledigt ✓'; sicher.classList.remove('sicher') } sicher = null; clearTimeout(sicherT) }
  function ergebnis(n) {
    if (!n) return '';
    return `<div class="ubbox"><div><b>⏭ ${n} ${n === 1 ? 'Aufgabe' : 'Aufgaben'} übersprungen.</b> ${n === 1 ? 'Sie zählt' : 'Sie zählen'} nicht als erledigt, die Übung bleibt offen.</div>
      <button class="btn wide ubnach" data-ub="nach">Jetzt nachholen (${n})</button></div>`
  }
  // Knopf nur zeigen, solange die Aufgabe offen ist (nach Prüfen/Antwort verschwindet er)
  let plan = 0;
  function pruef() { plan = 0; const a = ok(), e = okE(); document.querySelectorAll('[data-ub="los"]').forEach(b => { b.hidden = !a }); document.querySelectorAll('[data-ub="erl"]').forEach(b => { b.hidden = !e; if (b !== sicher) { b.textContent = 'Erledigt ✓'; b.classList.remove('sicher') } }) }
  function bald() { if (!plan) plan = requestAnimationFrame(pruef) }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-ub]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    if (b.dataset.ub === 'erl') {
      if (!okE()) { erlReset(); pruef(); return }
      if (sicher !== b) { erlReset(); sicher = b; b.textContent = 'Sicher? ✓'; b.classList.add('sicher'); sicherT = setTimeout(erlReset, 4000); return }
      erlReset(); try { if (window.LernLog) LernLog.ev('erledigt', {}); else if (typeof window.logEv === 'function') window.logEv('erledigt', {}) } catch (er) { }
      try { h.erledigt() } catch (er) { } bald(); return
    }
    if (b.dataset.ub !== 'erl') erlReset();
    if (b.dataset.ub === 'los') { if (!ok()) { pruef(); return } log({}); try { h.los() } catch (er) { } bald() }
    else if (b.dataset.ub === 'nach') { log({ nach: 1 }); try { h.nach() } catch (er) { } bald() }
  }, true);
  // jede Antwort ändert die Seite → Knopf neu prüfen; außerdem nach jedem Klick/jeder Taste
  document.addEventListener('click', bald); document.addEventListener('keydown', bald);
  function init(o) {
    h = o || {};
    try { new MutationObserver(bald).observe(document.body, { childList: true, subtree: true }) } catch (e) { }
    const st = document.createElement('style');
    st.textContent = `
.ubtn{min-height:44px;padding:0 14px;border-radius:999px;background:var(--surface,#fff);color:var(--muted,#666);font:inherit;font-weight:800;font-size:15px;border:2px dashed var(--line,#ccc);white-space:nowrap;cursor:pointer;flex:none}
.ubtn[hidden]{display:none}
.ubbox{width:100%;max-width:560px;display:flex;flex-direction:column;gap:10px;text-align:left;padding:14px 16px;border-radius:18px;border:2px dashed var(--a-orange,#b84a00);background:var(--a-orange-soft,#ffe6cc);font-weight:600}
.ubbox b{font-weight:800}
.uberl{border-style:solid;border-color:var(--a-gruen,#1f7a3a);color:var(--a-gruen,#1f7a3a)}
.uberl.sicher{background:var(--a-gruen,#1f7a3a);color:var(--a-ink,#fff)}
.uberlbox{width:100%;max-width:560px;text-align:left;padding:12px 16px;border-radius:18px;border:2px solid var(--a-gruen,#1f7a3a);background:var(--a-gruen-soft,#dff3e4);font-weight:600}
.uberlbox b{font-weight:800}`;
    document.head.appendChild(st);
  }
  return { init, knopf, ergebnis, erledigtErgebnis, pruef };
})();
