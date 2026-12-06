# Regeln für dieses Repo

- Vor jedem Push auf `main` (= live auf GitHub Pages): `node tests/fortschritt.mjs` muss mit „0 Fehler“ enden. Ergebnis Jens zeigen, erst dann nach Freigabe pushen.
- Fortschritt/Abhaken: Etwas gilt nur als erledigt, wenn es wirklich bearbeitet wurde (nie beim Öffnen oder Antippen). Neue Fortschrittsanzeigen bekommen einen Test in `tests/fortschritt.mjs`.
- Vor jedem GLN muss Emma alles gesehen haben: Ungesehenes bleibt im Plan und wird sichtbar angezeigt.
- Versionsnummer unten auf der Startseite (Jens 6.12.): wird aus dem sw-Zähler in `sw.js` berechnet (v59 = 1.0, jeder Livegang +1 = +0.1). Bei jedem Livegang also nur `lernapp-vNN` in `sw.js` hochzählen, die Nummer stimmt dann automatisch.
