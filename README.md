# Emmas LernApp

Vokabeltrainer im Kärtchenstil (Französisch, À plus! 1 und 2) als Web-App für iPhone und iPad.

- Läuft auf GitHub Pages, ohne Build-Schritt: `index.html`, `sw.js` (offline), `manifest.webmanifest`, Icons.
- Vokabeln und Lernstand liegen in Supabase. Die Tabellen sind nicht direkt erreichbar, nur über RPC-Funktionen mit Familiencode.
- Im Frontend steht nur der öffentliche Publishable Key.
- Lernstand: lokal im Browser plus Abgleich mit Supabase. Haben mehrere Geräte offline geübt, wird pro Karte zusammengeführt (die zuletzt geübte gewinnt).

Neues Gerät: Link mit `?k=<Familiencode>` in Safari öffnen, dann „Zum Home-Bildschirm“.

## Vor jedem Livegang: Prüfskript

```
node tests/fortschritt.mjs
```

Prüft in allen Fächern, dass nur wirklich Bearbeitetes als erledigt zählt (öffnen und schließen hakt nichts ab, Deutsch/Englisch erst ab 60 % richtig, Französisch-Vokabeln erst wenn jedes Wort sitzt, Startseite „Heute zu tun“ ehrlich). Supabase wird dabei komplett abgefangen, Emmas Stand bleibt unberührt. Nur bei „0 Fehler“ live stellen.
