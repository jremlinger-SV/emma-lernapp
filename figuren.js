// Feedback-Figuren nach jeder Runde, für alle Fächer gleich (Jens 6.12.2026: „Kackhaufen wirklich nur bei richtig schlechtem Ergebnis!
// Bsp. 3,5 von 5 richtigen darf der Kackhaufen auch eine Sonne o.ä. haben“).
// Vier Stufen nach Prozent richtig:
//   top     ab 90 %  lachende Smileys / Stern
//   gut     75–89 %  Sonne, zwinkernder Smiley, Regenbogen
//   mittel  50–74 %  lachende Schleife (Jens 6.12.: bei mittleren Ergebnissen Schleife statt Häufchen)
//   schwach unter 50 %  Häufchen mit Wimpern (wie bisher, tröstend)
const Figur = (() => {
  const STUFEN = [{ id: 'top', min: 90 }, { id: 'gut', min: 75 }, { id: 'mittel', min: 50 }, { id: 'schwach', min: 0 }];
  const stufe = pct => (STUFEN.find(s => (+pct || 0) >= s.min) || STUFEN[3]).id;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const svg = (label, inner) => `<svg class="figur" viewBox="0 0 120 120" role="img" aria-label="${label}">${inner}</svg>`;

  // Sonne mit Strahlen (cx, cy, Radius)
  const sonne = (cx, cy, r) => {
    let s = '<g stroke="#F5A300" stroke-width="' + Math.max(2, r / 5).toFixed(1) + '" stroke-linecap="round">';
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, c = Math.cos(a), d = Math.sin(a);
      s += `<path d="M${(cx + c * r * 1.3).toFixed(1)} ${(cy + d * r * 1.3).toFixed(1)} L${(cx + c * r * 1.75).toFixed(1)} ${(cy + d * r * 1.75).toFixed(1)}"/>`;
    }
    return s + `</g><circle cx="${cx}" cy="${cy}" r="${r}" fill="#FFC93C" stroke="#E9A800" stroke-width="2"/>`;
  };
  const backen = (y, dx = 26) => `<ellipse cx="${60 - dx}" cy="${y}" rx="7" ry="4.5" fill="#FF8FA3" opacity=".75"/><ellipse cx="${60 + dx}" cy="${y}" rx="7" ry="4.5" fill="#FF8FA3" opacity=".75"/>`;
  const POO = '<g fill="#B07A4F" stroke="#7A4E2D" stroke-width="3" stroke-linejoin="round"><ellipse cx="60" cy="96" rx="44" ry="16"/><ellipse cx="60" cy="75" rx="34" ry="14"/><ellipse cx="60" cy="57" rx="24" ry="11"/><path d="M50 49 Q54 27 72 33 Q63 39 68 48 Z"/></g><g fill="#fff" opacity=".35"><ellipse cx="38" cy="90" rx="8" ry="3"/><ellipse cx="44" cy="70" rx="6" ry="2.5"/></g>';
  const WIMPERN = '<g stroke="#1b2550" stroke-width="2.4" stroke-linecap="round"><path d="M41 67 l-5 -5"/><path d="M45 65 l-2 -6"/><path d="M79 67 l5 -5"/><path d="M75 65 l2 -6"/></g>';
  const AUGEN = '<ellipse cx="46" cy="74" rx="6.5" ry="7.5" fill="#fff"/><ellipse cx="47" cy="75" rx="4.2" ry="5" fill="#1b2550"/><circle cx="48.5" cy="73" r="1.6" fill="#fff"/><ellipse cx="74" cy="74" rx="6.5" ry="7.5" fill="#fff"/><ellipse cx="73" cy="75" rx="4.2" ry="5" fill="#1b2550"/><circle cx="74.5" cy="73" r="1.6" fill="#fff"/>';
  const BACKEN_POO = '<ellipse cx="34" cy="91" rx="6" ry="3.5" fill="#FF8FA3" opacity=".85"/><ellipse cx="86" cy="91" rx="6" ry="3.5" fill="#FF8FA3" opacity=".85"/>';

  // Schleife mit Gesicht im Knoten (mittlere Ergebnisse, Jens 6.12.: Schleife statt Häufchen)
  const schleife = (f, k) => `<g fill="${f}" stroke="${k}" stroke-width="3" stroke-linejoin="round"><path d="M52 62 L36 110 L47 103 L54 113 L62 66 Z"/><path d="M68 62 L84 110 L73 103 L66 113 L58 66 Z"/><path d="M60 52 C42 18 4 22 10 52 C4 82 42 86 60 52 Z"/><path d="M60 52 C78 18 116 22 110 52 C116 82 78 86 60 52 Z"/></g><g fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".45"><path d="M22 38 Q30 30 40 34"/><path d="M98 38 Q90 30 80 34"/></g><circle cx="60" cy="52" r="19" fill="${f}" stroke="${k}" stroke-width="3"/><circle cx="60" cy="52" r="19" fill="#fff" opacity=".18"/><g stroke="#1b2550" stroke-width="2" stroke-linecap="round"><path d="M50 44 l-3 -4"/><path d="M53 43 l-1 -4"/><path d="M70 44 l3 -4"/><path d="M67 43 l1 -4"/></g><ellipse cx="53" cy="49" rx="3.4" ry="4.4" fill="#1b2550"/><ellipse cx="67" cy="49" rx="3.4" ry="4.4" fill="#1b2550"/><circle cx="54.2" cy="47.6" r="1.2" fill="#fff"/><circle cx="68.2" cy="47.6" r="1.2" fill="#fff"/><ellipse cx="47" cy="57" rx="3.5" ry="2.2" fill="#FFD0DC" opacity=".9"/><ellipse cx="73" cy="57" rx="3.5" ry="2.2" fill="#FFD0DC" opacity=".9"/><path d="M53 57 Q60 65 67 57" fill="none" stroke="#1b2550" stroke-width="2.8" stroke-linecap="round"/>`;

  const FIG = {
    top: [
      svg('Lachender Smiley', '<circle cx="60" cy="60" r="50" fill="#FFC93C" stroke="#E9A800" stroke-width="3"/><ellipse cx="43" cy="50" rx="6.5" ry="8.5" fill="#1b2550"/><circle cx="45.5" cy="46.5" r="2.3" fill="#fff"/><ellipse cx="77" cy="50" rx="6.5" ry="8.5" fill="#1b2550"/><circle cx="79.5" cy="46.5" r="2.3" fill="#fff"/>' + backen(68, 28) + '<path d="M38 70 Q60 98 82 70 Q60 80 38 70 Z" fill="#1b2550"/><path d="M50 83 Q60 92 70 83 Q60 86 50 83 Z" fill="#FF6F7D"/>'),
      svg('Lachender Stern', '<polygon points="60.0,10.0 75.9,42.2 111.4,47.3 85.7,72.3 91.7,107.7 60.0,91.0 28.3,107.7 34.3,72.3 8.6,47.3 44.1,42.2" fill="#FFC93C" stroke="#E9A800" stroke-width="3" stroke-linejoin="round"/><ellipse cx="50" cy="58" rx="4.5" ry="6" fill="#1b2550"/><circle cx="51.7" cy="55.5" r="1.6" fill="#fff"/><ellipse cx="70" cy="58" rx="4.5" ry="6" fill="#1b2550"/><circle cx="71.7" cy="55.5" r="1.6" fill="#fff"/><ellipse cx="42" cy="69" rx="5" ry="3.2" fill="#FF8FA3" opacity=".8"/><ellipse cx="78" cy="69" rx="5" ry="3.2" fill="#FF8FA3" opacity=".8"/><path d="M51 68 Q60 80 69 68" fill="none" stroke="#1b2550" stroke-width="3.2" stroke-linecap="round"/><g fill="#FFC93C"><path d="M14 20 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z"/><path d="M104 14 l1.5 4 4 1.5 -4 1.5 -1.5 4 -1.5 -4 -4 -1.5 4 -1.5z"/></g>'),
      svg('Cooler Smiley mit Sonnenbrille', '<circle cx="60" cy="60" r="50" fill="#FFC93C" stroke="#E9A800" stroke-width="3"/><path d="M22 46 H98" stroke="#1b2550" stroke-width="4" stroke-linecap="round"/><path d="M26 46 h28 v6 a12 12 0 0 1 -12 12 h-4 a12 12 0 0 1 -12 -12 z" fill="#1b2550"/><path d="M66 46 h28 v6 a12 12 0 0 1 -12 12 h-4 a12 12 0 0 1 -12 -12 z" fill="#1b2550"/><path d="M31 50 l8 0" stroke="#7c9aff" stroke-width="3" stroke-linecap="round"/><path d="M71 50 l8 0" stroke="#7c9aff" stroke-width="3" stroke-linecap="round"/><path d="M40 78 Q62 96 82 74" fill="none" stroke="#1b2550" stroke-width="4" stroke-linecap="round"/><ellipse cx="30" cy="74" rx="7" ry="4.5" fill="#FF8FA3" opacity=".7"/><ellipse cx="90" cy="72" rx="7" ry="4.5" fill="#FF8FA3" opacity=".7"/>')
    ],
    gut: [
      svg('Lachende Sonne', sonne(60, 60, 30) + '<ellipse cx="50" cy="54" rx="4" ry="5.5" fill="#1b2550"/><ellipse cx="70" cy="54" rx="4" ry="5.5" fill="#1b2550"/><circle cx="51.5" cy="52" r="1.4" fill="#fff"/><circle cx="71.5" cy="52" r="1.4" fill="#fff"/>' + backen(66, 18) + '<path d="M48 67 Q60 80 72 67" fill="none" stroke="#1b2550" stroke-width="3.5" stroke-linecap="round"/>'),
      svg('Zwinkernder Smiley', '<circle cx="60" cy="60" r="48" fill="#FFC93C" stroke="#E9A800" stroke-width="3"/><ellipse cx="43" cy="50" rx="6" ry="8" fill="#1b2550"/><circle cx="45.5" cy="47" r="2" fill="#fff"/><path d="M70 51 Q77 45 84 51" fill="none" stroke="#1b2550" stroke-width="4" stroke-linecap="round"/>' + backen(68, 28) + '<path d="M40 72 Q60 90 80 72" fill="none" stroke="#1b2550" stroke-width="4.5" stroke-linecap="round"/>'),
      svg('Lachender Regenbogen', '<g fill="none" stroke-linecap="round" stroke-width="9"><path d="M14 92 A46 46 0 0 1 106 92" stroke="#FF6F7D"/><path d="M24 92 A36 36 0 0 1 96 92" stroke="#FFC93C"/><path d="M34 92 A26 26 0 0 1 86 92" stroke="#5CC98B"/><path d="M44 92 A16 16 0 0 1 76 92" stroke="#7C9AFF"/></g><g fill="#fff" stroke="#c9d3e6" stroke-width="2"><ellipse cx="18" cy="96" rx="15" ry="10"/><ellipse cx="102" cy="96" rx="15" ry="10"/></g><circle cx="13" cy="94" r="2" fill="#1b2550"/><circle cx="23" cy="94" r="2" fill="#1b2550"/><path d="M14 100 Q18 103 22 100" fill="none" stroke="#1b2550" stroke-width="2" stroke-linecap="round"/><circle cx="97" cy="94" r="2" fill="#1b2550"/><circle cx="107" cy="94" r="2" fill="#1b2550"/><path d="M98 100 Q102 103 106 100" fill="none" stroke="#1b2550" stroke-width="2" stroke-linecap="round"/>')
    ],
    mittel: [
      svg('Lachende rosa Schleife', schleife('#FF6F9F', '#C93D6E') + '<g fill="#FFC93C"><path d="M16 14 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z"/><path d="M102 10 l1.5 4 4 1.5 -4 1.5 -1.5 4 -1.5 -4 -4 -1.5 4 -1.5z"/></g>'),
      svg('Lachende türkise Schleife mit Sonne', sonne(102, 16, 9) + schleife('#4CC9B0', '#24917C')),
      svg('Lachende lila Schleife mit Herz', schleife('#A98BFF', '#6E4FD1') + '<path d="M100 24 c-4 -6 -12 -2 -8 5 l8 8 8 -8 c4 -7 -4 -11 -8 -5z" fill="#FF6F9F"/>')
    ],
    schwach: [
      svg('Freundliches Häufchen mit Wimpern', POO + WIMPERN + AUGEN + BACKEN_POO + '<path d="M52 92 Q60 98 68 92" fill="none" stroke="#1b2550" stroke-width="3" stroke-linecap="round"/>'),
      svg('Verlegenes Häufchen mit Schleife', POO + '<g fill="#FF6F9F" stroke="#C93D6E" stroke-width="2" stroke-linejoin="round"><path d="M66 33 L54 25 L55 39 Z"/><path d="M66 33 L78 25 L77 39 Z"/><circle cx="66" cy="33" r="3.5"/></g><path d="M96 54 Q100 62 96 66 Q92 62 96 54 Z" fill="#7cc6ff" stroke="#3d8fd1" stroke-width="1.5"/>' + WIMPERN + '<path d="M40 75 Q46 69 52 75" fill="none" stroke="#1b2550" stroke-width="3" stroke-linecap="round"/><path d="M68 75 Q74 69 80 75" fill="none" stroke="#1b2550" stroke-width="3" stroke-linecap="round"/>' + BACKEN_POO + '<path d="M54 93 Q57 90 60 93 Q63 96 66 93" fill="none" stroke="#1b2550" stroke-width="2.6" stroke-linecap="round"/>'),
      svg('Zwinkerndes Häufchen mit Herz', POO + WIMPERN + '<path d="M40 75 Q46 80 52 75" fill="none" stroke="#1b2550" stroke-width="3" stroke-linecap="round"/><ellipse cx="74" cy="74" rx="6.5" ry="7.5" fill="#fff"/><ellipse cx="73" cy="75" rx="4.2" ry="5" fill="#1b2550"/><circle cx="74.5" cy="73" r="1.6" fill="#fff"/>' + BACKEN_POO + '<path d="M52 91 Q60 98 68 91" fill="none" stroke="#1b2550" stroke-width="3" stroke-linecap="round"/><path d="M100 30 c-4 -6 -12 -2 -8 5 l8 8 8 -8 c4 -7 -4 -11 -8 -5z" fill="#FF6F9F"/>')
    ]
  };

  // Sprüche je Fach und Stufe; {n} = Emmas Name
  const SPRUCH = {
    fr: { top: ['Super, {n} !', 'Bravo !', 'Trop cool !'], gut: ['Très bien, {n} !', 'Bien joué !'], mittel: ['Pas mal, {n} !', 'Ça avance !'], schwach: ['Pas grave !', 'Oups !', 'Courage !'] },
    en: { top: ['Great, {n}!', 'Awesome!', 'Fantastic!'], gut: ['Well done, {n}!', 'Good job!'], mittel: ['Not bad, {n}!', 'Getting there!'], schwach: ['Never mind!', 'Keep going!', 'Good try!'] },
    de: { top: ['Spitze, {n}! Das sitzt.', 'Wow, {n}! Fast alles richtig.'], gut: ['Gut gemacht, {n}!', 'Stark, {n}! Nur noch wenig fehlt.'], mittel: ['Schon ordentlich, {n}!', 'Mehr als die Hälfte, {n}! Weiter so.'], schwach: ['Nicht schlimm, {n}! Beim nächsten Mal klappt es besser.', 'Kopf hoch, {n}! Schau dir die Erklärung nochmal an.'] }
  };

  // Alles für eine Runde: { stufe, svg, say }
  function fuer(pct, sprache, name) {
    const st = stufe(pct);
    const say = pick(SPRUCH[sprache || 'de'][st]).replace('{n}', name || '');
    return { stufe: st, svg: pick(FIG[st]), say, good: st === 'top' || st === 'gut' };
  }
  return { STUFEN, stufe, fuer, svg: st => pick(FIG[st]), FIG, SPRUCH };
})();
if (typeof window !== 'undefined') window.Figur = Figur;
