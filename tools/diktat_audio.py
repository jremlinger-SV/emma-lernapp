"""Audiodateien fürs Hördiktat bauen.
Schritt 1 (synth): Sprecher erzeugt WAVs in <roh>/<stimme>/<satz>-ganz.wav und <satz>-a<k>.wav
Schritt 2 (bauen): je Satz ganz.m4a + abschnitte.m4a (Abschnitte mit Pausen hintereinander) und index.json mit Schnittzeiten.
  python3 tools/diktat_audio.py texte  > texte.json   (was gesprochen werden muss)
  python3 tools/diktat_audio.py bauen <roh> <stimmen.json>
"""
import json, sys, os, subprocess, wave, numpy as np
HIER = os.path.dirname(os.path.abspath(__file__)); ZIEL = os.path.join(HIER, '..', 'audio', 'diktat')
ZAHLEN = {'250': 'zweihundertfünfzig'}
LUECKE = 0.35  # Sekunden Stille zwischen Abschnitten in abschnitte.m4a

def sprechtext(s):
    s = s.replace('„', '').replace('“', '').strip()
    for z, w in ZAHLEN.items(): s = s.replace(z, w)
    return s

def texte():
    A = json.load(open(os.path.join(ZIEL, 'abschnitte.json')))
    out = {}
    for k, v in A.items():
        if k.startswith('_'): continue
        teile = [c.strip() for c in v.split('|')]
        out[k] = {'ganz': sprechtext(' '.join(teile)), 'abschnitte': [sprechtext(c) for c in teile], 'anzeige': teile}
    return out

def lies(p):
    if not os.path.exists(p) and os.path.exists(p[:-4] + '.m4a'): p = p[:-4] + '.m4a'
    if p.endswith('.m4a'):
        raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', p, '-f', 's16le', '-ac', '1', '-ar', '22050', '-'], capture_output=True, check=True).stdout
        return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768, 22050
    with wave.open(p) as w:
        sr = w.getframerate(); n = w.getnframes(); ch = w.getnchannels(); bw = w.getsampwidth()
        a = np.frombuffer(w.readframes(n), dtype={2: np.int16, 4: np.int32}[bw]).astype(np.float32)
        a /= {2: 32768, 4: 2147483648}[bw]
        if ch > 1: a = a.reshape(-1, ch).mean(1)
    return a, sr

def trimmen(a, sr):
    thr = max(0.01, np.abs(a).max() * 0.02); idx = np.where(np.abs(a) > thr)[0]
    if not len(idx): return a
    pad = int(0.06 * sr); return a[max(0, idx[0] - pad): idx[-1] + pad]

def schreibe_m4a(a, sr, ziel):
    a = a / (np.abs(a).max() + 1e-9) * 0.89
    pcm = (a * 32767).astype(np.int16).tobytes()
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(sr), '-ac', '1', '-i', '-',
                    '-c:a', 'aac', '-b:a', '56k', '-movflags', '+faststart', ziel], input=pcm, check=True)

def bauen(roh, stimmen_json):
    T = texte(); stimmen = json.load(open(stimmen_json))
    idx = {'stimmen': stimmen, 'saetze': {}}
    for st in stimmen:
        os.makedirs(os.path.join(ZIEL, st['id']), exist_ok=True)
        for k, t in T.items():
            g, sr = lies(os.path.join(roh, st['id'], f'{k}-ganz.wav')); g = trimmen(g, sr)
            schreibe_m4a(np.concatenate([np.zeros(int(.05 * sr)), g]), sr, os.path.join(ZIEL, st['id'], f'{k}.m4a'))
            teile, cuts, pos = [np.zeros(int(.05 * sr))], [], .05
            for i in range(len(t['abschnitte'])):
                a, sr2 = lies(os.path.join(roh, st['id'], f'{k}-a{i}.wav')); a = trimmen(a, sr2)
                d = len(a) / sr2; cuts.append([round(pos, 3), round(d, 3)])
                teile += [a, np.zeros(int(LUECKE * sr2))]; pos += d + LUECKE
            schreibe_m4a(np.concatenate(teile), sr, os.path.join(ZIEL, st['id'], f'{k}-a.m4a'))
            e = idx['saetze'].setdefault(k, {'text': ' '.join(t['anzeige']), 'abschnitte': t['anzeige'], 'cuts': {}})
            e['cuts'][st['id']] = cuts
        print('fertig:', st['id'])
    json.dump(idx, open(os.path.join(ZIEL, 'index.json'), 'w'), ensure_ascii=False, separators=(',', ':'))

if __name__ == '__main__':
    if sys.argv[1] == 'texte': print(json.dumps(texte(), ensure_ascii=False, indent=1))
    elif sys.argv[1] == 'bauen': bauen(sys.argv[2], sys.argv[3])
