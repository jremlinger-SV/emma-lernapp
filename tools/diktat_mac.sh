#!/bin/bash
# Erzeugt die Hördiktat-Stimmen mit den Apple-Stimmen des Macs (macOS "say").
# Aufruf im Ordner, in dem das Ergebnis landen soll:  bash diktat_mac.sh diktat_texte.tsv
# Ergebnis: diktat-stimmen.zip (WAV je Stimme) + stimmen-bericht.txt
set -u
TSV="${1:-diktat_texte.tsv}"
OUT="diktat-roh"; rm -rf "$OUT"; mkdir -p "$OUT"
LISTE=$(say -v '?')
echo "Deutsche Stimmen auf diesem Mac:" > stimmen-bericht.txt
echo "$LISTE" | grep -E "de_DE|de_AT|de_CH" >> stimmen-bericht.txt
waehle() { # beste Variante: Premium > Erweitert/Enhanced > normal. Namen z. B. "Anna (Premium)" oder "Anna (Deutsch (Deutschland))"
  local n="$1" namen v
  namen=$(echo "$LISTE" | grep -E "de_DE" | sed -E 's/ +de_DE.*//' | grep -E "^$n( |$)")
  for muster in "Premium" "Erweitert|Enhanced" "."; do
    v=$(echo "$namen" | grep -E "$muster" | head -1)
    [ -n "$v" ] && { echo "$v"; return; }
  done
}
for N in Anna Petra Helena Markus Yannick; do
  V=$(waehle "$N")
  if [ -z "$V" ]; then echo "FEHLT: $N" >> stimmen-bericht.txt; continue; fi
  echo "GENUTZT: $N -> $V" >> stimmen-bericht.txt
  case "$V" in *Premium*|*Erweitert*|*Enhanced*) ;; *) echo "  ACHTUNG: $N nur in einfacher Qualität" >> stimmen-bericht.txt;; esac
  ID=$(echo "$N" | tr 'A-Z' 'a-z'); mkdir -p "$OUT/$ID"
  while IFS=$'\t' read -r KEY ART TEXT; do
    [ -z "$KEY" ] && continue
    if [ "$ART" = "ganz" ]; then R=165; else R=140; fi
    say -v "$V" -r $R --file-format=WAVE --data-format=LEI16@22050 -o "$OUT/$ID/$KEY.wav" "$TEXT" || echo "FEHLER $ID $KEY" >> stimmen-bericht.txt
  done < "$TSV"
  echo "$N: $(ls "$OUT/$ID" | wc -l) Dateien" >> stimmen-bericht.txt
done
rm -f diktat-stimmen.zip; (cd "$OUT" && zip -qr ../diktat-stimmen.zip .)
cat stimmen-bericht.txt
