# Regeln für dieses Repo

- Vor jedem Push auf `main` (= live auf GitHub Pages): `node tests/fortschritt.mjs` muss mit „0 Fehler“ enden. Ergebnis Jens zeigen, erst dann nach Freigabe pushen.
- Fortschritt/Abhaken: Etwas gilt nur als erledigt, wenn es wirklich bearbeitet wurde (nie beim Öffnen oder Antippen). Neue Fortschrittsanzeigen bekommen einen Test in `tests/fortschritt.mjs`.
- Vor jedem GLN muss Emma alles gesehen haben: Ungesehenes bleibt im Plan und wird sichtbar angezeigt.
- Versionsnummer unten auf der Startseite (Jens 6.12./7.12.): steht als `VERSION` in `sw.js` und wird bei jedem Livegang von Hand gesetzt: kleine Korrekturen 1.51, 1.52 …, größere Schritte 1.6, 1.7 … Zusätzlich bei jedem Livegang `lernapp-vNN` in `sw.js` um 1 hochzählen (Cache).
