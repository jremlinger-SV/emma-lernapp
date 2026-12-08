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
     Ueberspringen.ergebnis(n)    HTML für den Ergebnis-Bildschirm (leer, wenn nichts übersprungen ist) */
const Ueberspringen = (() => {
  let h = {};
  function log(d) { try { if (window.LernLog) LernLog.ev('skip', d); else if (typeof window.logEv === 'function') window.logEv('skip', d) } catch (e) { } }
  const ok = () => { try { return !!(h.kann && h.kann()) } catch (e) { return false } };
  function knopf() { return `<button class="ubtn" data-ub="los" aria-label="Diese Aufgabe überspringen"${ok() ? '' : ' hidden'}>Überspringen ⏭</button>` }
  function ergebnis(n) {
    if (!n) return '';
    return `<div class="ubbox"><div><b>⏭ ${n} ${n === 1 ? 'Aufgabe' : 'Aufgaben'} übersprungen.</b> ${n === 1 ? 'Sie zählt' : 'Sie zählen'} nicht als erledigt, die Übung bleibt offen.</div>
      <button class="btn wide ubnach" data-ub="nach">Jetzt nachholen (${n})</button></div>`
  }
  // Knopf nur zeigen, solange die Aufgabe offen ist (nach Prüfen/Antwort verschwindet er)
  let plan = 0;
  function pruef() { plan = 0; const a = ok(); document.querySelectorAll('[data-ub="los"]').forEach(b => { b.hidden = !a }) }
  function bald() { if (!plan) plan = requestAnimationFrame(pruef) }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-ub]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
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
.ubbox b{font-weight:800}`;
    document.head.appendChild(st);
  }
  return { init, knopf, ergebnis, pruef };
})();
