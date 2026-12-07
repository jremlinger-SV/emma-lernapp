/* Zurück-Knopf in allen Übungen (Jens 7.12.2026: „Emma klickt oft zu schnell auf Weiter und kann dann nicht mehr zurück,
   um sich den Fehler und die Erklärung dazu anzuschauen“).
   So funktioniert es, für alle Fächer gleich:
   - Bevor eine beantwortete Aufgabe verlassen wird, hebt die Seite ein Bild davon auf (Zurueck.merk): Frage, Emmas Antwort,
     rot/grün, „Richtig ist“, Erklärung. Nur zum Anschauen: Es wird nichts neu bewertet, nichts gespeichert, kein Lernstand geändert.
   - Oben in der Runde steht „◀ Zurück“, sobald es eine erledigte Aufgabe gibt. Damit blättert Emma durch die erledigten
     Aufgaben dieser Runde und kommt mit „Weiter zur Aufgabe“ genau dorthin zurück, wo sie war.
   - Auf dem Ergebnis-Bildschirm: „◀ Aufgaben nochmal ansehen“.
   Benutzung auf einer Seite:
     Zurueck.init({innen:'wrap'})          Klasse des inneren Rahmens der Übungsansicht (index: 'inner', sonst 'wrap')
                                           optional beimOeffnen/beimSchliessen: wird beim Öffnen/Schließen der Rückschau aufgerufen
     Zurueck.merk(R, element)              vor dem Weitergehen, nur wenn die Aufgabe beantwortet ist
     Zurueck.knopf(R) / Zurueck.knopfErgebnis(R)   HTML für den Knopf (leer, wenn es nichts zum Ansehen gibt) */
const Zurueck = (() => {
  const MAX = 40;
  let runde = null, liste = [], pos = -1, view = null, innen = 'wrap', hooks = {};
  // Knöpfe, die in der Rückschau verschwinden (Weiter, Prüfen, Weiß ich nicht, Diktat-Player, Akzent-Tasten …)
  const WEG = ['[data-act="next"]', '[data-act="check"]', '[data-act="gcheck"]', '[data-act="giveup"]', '[data-act="gshow"]',
    '[data-act="gsolve"]', '[data-act="gself"]', '[data-act="self"]', '[data-act="flip"]', '[data-act="introok"]',
    '[data-act="showwhy"]', '[data-act="redo"]', '[data-act="again"]', '[data-act="close"]', '[data-act="selfok"]', '[data-act="selferr"]',
    '#ctl', '#act', '#chk', '.controls', '.selfbtns', '.dk', '.picker', '.accents', '.fotorow', '[data-foto]', '.top', '.ptop', '.zrbtn',
    '[data-act="say"]', '[data-act="sayt"]', '[data-act="listen"]', '.say', '.sayline', '.listen', '.hearbtn', '.linkbtn'].join(',');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function log(d) { try { if (window.LernLog) LernLog.ev('zurueck', d); else if (typeof window.logEv === 'function') window.logEv('zurueck', d) } catch (e) { } }

  function bild(el) {
    const c = el.cloneNode(true);
    // eingetippte Antworten mitnehmen (stehen nicht im HTML)
    const a = el.querySelectorAll('input,textarea'), b = c.querySelectorAll('input,textarea');
    a.forEach((x, i) => { const y = b[i]; if (!y) return; if (y.tagName === 'TEXTAREA') y.textContent = x.value; else if (x.type !== 'file') y.setAttribute('value', x.value); });
    c.querySelectorAll(WEG).forEach(x => x.remove());
    c.querySelectorAll('[hidden]').forEach(x => { if (x.id === 'whybox' || x.classList.contains('why')) x.hidden = false; });
    c.querySelectorAll('[data-act]').forEach(x => { x.removeAttribute('data-act'); x.setAttribute('tabindex', '-1'); });
    c.querySelectorAll('input,textarea').forEach(x => { x.readOnly = true; x.setAttribute('readonly', ''); x.setAttribute('tabindex', '-1'); });
    c.querySelectorAll('[id]').forEach(x => x.removeAttribute('id'));
    c.querySelectorAll('.pop').forEach(x => x.classList.remove('pop'));
    if (c.id) c.removeAttribute('id');
    return c.innerHTML;
  }
  function merk(R, el) {
    if (!R || !el) return;
    if (R !== runde) { runde = R; liste = []; }
    try { liste.push(bild(el)); if (liste.length > MAX) liste.shift(); } catch (e) { }
  }
  const da = R => !!R && R === runde && liste.length > 0;
  function knopf(R) { return da(R) ? `<button class="zrbtn" data-zr="auf" aria-label="Zurück zur letzten Aufgabe">◀ Zurück</button>` : ''; }
  function knopfErgebnis(R) { return da(R) ? `<button class="btn ghost zrbtn2" data-zr="auf">◀ Aufgaben nochmal ansehen</button>` : ''; }

  function zeig() {
    if (!view) {
      view = document.createElement('div'); view.className = 'play zrview'; view.setAttribute('role', 'dialog'); view.setAttribute('aria-label', 'Erledigte Aufgaben ansehen');
      document.body.appendChild(view);
    }
    const n = liste.length;
    view.innerHTML = `<div class="${innen} zrinnen">
      <div class="zrkopf"><button class="zrnav" data-zr="alt" ${pos <= 0 ? 'disabled' : ''} aria-label="Aufgabe davor">◀</button>
        <div class="zrtitel"><b>Erledigte Aufgabe ${pos + 1} von ${n}</b><span>Nur zum Anschauen</span></div>
        <button class="zrnav" data-zr="neu" ${pos >= n - 1 ? 'disabled' : ''} aria-label="Aufgabe danach">▶</button></div>
      <div class="zrbild">${liste[pos]}</div>
      <button class="btn wide zrweiter" data-zr="zu">Weiter zur Aufgabe ▶</button></div>`;
    view.scrollTop = 0; const ii = view.firstElementChild; if (ii) ii.scrollTop = 0;
  }
  function auf() {
    if (!liste.length) return;
    const neu = !view;
    pos = liste.length - 1; zeig(); log({ n: liste.length });
    if (neu && hooks.auf) try { hooks.auf() } catch (e) { }
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) { }
  }
  function zu() { if (view) { view.remove(); view = null; if (hooks.zu) try { hooks.zu() } catch (e) { } } }
  function offen() { return !!view; }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-zr]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const a = b.dataset.zr;
    if (a === 'auf') auf();
    else if (a === 'zu') zu();
    else if (a === 'alt' && pos > 0) { pos--; zeig(); }
    else if (a === 'neu' && pos < liste.length - 1) { pos++; zeig(); }
  }, true);
  // Tastatur (iPad mit Tastatur): solange die Rückschau offen ist, gehen Tasten nicht an die Aufgabe darunter
  window.addEventListener('keydown', e => {
    if (!view) return;
    if (e.key === 'Escape' || e.key === 'Enter') zu();
    else if (e.key === 'ArrowLeft' && pos > 0) { pos--; zeig(); }
    else if (e.key === 'ArrowRight' && pos < liste.length - 1) { pos++; zeig(); }
    e.stopImmediatePropagation(); e.preventDefault();
  }, true);

  function init(o) {
    innen = (o && o.innen) || 'wrap';
    hooks = { auf: o && o.beimOeffnen, zu: o && o.beimSchliessen }; // z. B. Hördiktat anhalten, solange Emma zurückschaut (Jens 7.12.)
    const st = document.createElement('style');
    st.textContent = `
.zrbtn{min-height:44px;padding:0 14px;border-radius:999px;background:var(--surface,#fff);color:inherit;font:inherit;font-weight:800;font-size:16px;border:2px solid var(--line,#ddd);box-shadow:var(--shadow,none);white-space:nowrap;cursor:pointer;flex:none}
.zrtop{display:flex;align-items:center;gap:8px;justify-content:flex-end}
.zrview{z-index:70!important;overflow-y:auto;-webkit-overflow-scrolling:touch}
.zrview .zrinnen{gap:14px}
.zrkopf{display:grid;grid-template-columns:52px 1fr 52px;gap:10px;align-items:center;position:sticky;top:0;z-index:2;background:var(--bg,#fff);padding:6px 0}
.zrnav{width:52px;height:52px;border-radius:50%;background:var(--surface,#fff);border:2px solid var(--line,#ddd);box-shadow:var(--shadow,none);font-size:22px;font-weight:800;color:inherit;cursor:pointer}
.zrnav:disabled{opacity:.3;cursor:default}
.zrtitel{text-align:center;display:flex;flex-direction:column;line-height:1.25}
.zrtitel b{font-size:18px}.zrtitel span{font-size:14px;color:var(--muted,#777);font-weight:700}
.zrbild{display:flex;flex-direction:column;gap:14px;border:3px dashed var(--line,#ccc);border-radius:22px;padding:12px}
.zrbild .stage{justify-content:flex-start}
.zrbild button,.zrbild input,.zrbild textarea,.zrbild [tabindex="-1"]{pointer-events:none}
.zrbild details summary{pointer-events:auto}
.zrweiter{margin-top:4px}`;
    document.head.appendChild(st);
  }
  return { init, merk, knopf, knopfErgebnis, auf, zu, offen, _liste: () => liste };
})();
