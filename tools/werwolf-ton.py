#!/usr/bin/env python3
"""Sprachaufnahmen für Werwolf aufbereiten.

Aufruf: python3 tools/werwolf-ton.py [--angleichen] DATEI [DATEI ...]

Der Dateiname (ohne Endung) ist die Kennung der Ansage, z. B. seherin_auf.m4a oder
seherin_auf_2.mp3 für eine zweite Fassung. Für jede Datei:
  - Stille am Anfang und Ende abschneiden, kurzen Vor- und Nachlauf ergänzen
  - Lautstärke bleibt wie aufgenommen (geflüsterte Stellen sollen leise bleiben).
    Nur mit --angleichen wird alles auf -16 LUFS gebracht.
  - als Mono-MP3 nach werwolf/ton/<kennung>.mp3 schreiben
Danach wird werwolf/ton/liste.json neu geschrieben (alle mp3 im Ordner, mit Versionsstempel).
Braucht ffmpeg.
"""
import hashlib
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TON = os.path.join(ROOT, 'werwolf', 'ton')
ZIEL_LUFS = -16


def texte_kennungen():
    """Kennungen aus TEXTE in werwolf.html, damit Tippfehler im Dateinamen auffallen."""
    html = open(os.path.join(ROOT, 'werwolf.html'), encoding='utf-8').read()
    block = html[html.index('const TEXTE = {'):]
    block = block[:block.index('};')]
    return set(re.findall(r"^\s*([a-z_]+):", block, re.M))


def kennung(pfad):
    name = os.path.splitext(os.path.basename(pfad))[0]
    name = re.sub(r'\.(mp3|m4a|wav|aac|ogg)$', '', name, flags=re.I)  # doppelte Endung
    name = re.sub(r'^[0-9a-f]{8}-', '', name)  # Präfix vom Hochladen
    return name.strip().lower()


def ffmpeg(args):
    return subprocess.run(['ffmpeg', '-hide_banner', '-nostdin', '-y'] + args, capture_output=True, text=True)


def pegel(pfad):
    r = ffmpeg(['-i', pfad, '-af', 'volumedetect', '-f', 'null', '-'])
    m = re.search(r'mean_volume: (-?[\d.]+) dB', r.stderr)
    return float(m.group(1)) if m else 0.0


def aufbereiten(quelle, ziel, angleichen):
    schnitt = ('silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.04,areverse,'
               'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.12,areverse')
    if not angleichen:
        r = ffmpeg(['-i', quelle, '-af', schnitt + ',adelay=60,apad=pad_dur=0.15', '-ar', '44100', '-ac', '1',
                    '-c:a', 'libmp3lame', '-b:a', '128k', ziel])
        if r.returncode:
            raise RuntimeError(r.stderr[-500:])
        return None
    mess = ffmpeg(['-i', quelle, '-af', schnitt + f',loudnorm=I={ZIEL_LUFS}:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'])
    m = json.loads(mess.stderr[mess.stderr.rindex('{'):mess.stderr.rindex('}') + 1])
    norm = (f'loudnorm=I={ZIEL_LUFS}:TP=-1.5:LRA=11:measured_I={m["input_i"]}:measured_TP={m["input_tp"]}:'
            f'measured_LRA={m["input_lra"]}:measured_thresh={m["input_thresh"]}:offset={m["target_offset"]}:linear=true')
    r = ffmpeg(['-i', quelle, '-af', schnitt + ',' + norm + ',adelay=60,apad=pad_dur=0.15', '-ar', '44100', '-ac', '1',
                '-c:a', 'libmp3lame', '-b:a', '128k', ziel])
    if r.returncode:
        raise RuntimeError(r.stderr[-500:])
    return float(m['input_i'])


def main():
    args = sys.argv[1:]
    angleichen = '--angleichen' in args
    args = [a for a in args if a != '--angleichen']
    if not args:
        print(__doc__)
        sys.exit(1)
    bekannt = texte_kennungen()
    for q in args:
        k = kennung(q)
        basis = re.sub(r'_\d+$', '', k)
        if basis not in bekannt:
            print(f'  ÜBERSPRUNGEN {os.path.basename(q)}: "{k}" ist keine bekannte Ansage')
            continue
        ziel = os.path.join(TON, k + '.mp3')
        vorher = aufbereiten(q, ziel, angleichen)
        dauer = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', ziel],
                               capture_output=True, text=True).stdout.strip()
        laut = f'{vorher:6.1f} LUFS -> {ZIEL_LUFS} LUFS' if vorher is not None else f'Pegel {pegel(ziel):6.1f} dB (unverändert)'
        print(f'  {k:22s} {laut}, {float(dauer):.2f} s')
    dateien = sorted(f[:-4] for f in os.listdir(TON) if f.endswith('.mp3'))
    h = hashlib.sha1()
    for f in dateien:
        h.update(open(os.path.join(TON, f + '.mp3'), 'rb').read())
    with open(os.path.join(TON, 'liste.json'), 'w', encoding='utf-8') as fp:
        json.dump({'v': h.hexdigest()[:8], 'dateien': dateien}, fp, ensure_ascii=False, indent=1)
        fp.write('\n')
    fehlt = sorted(bekannt - {re.sub(r'_\d+$', '', d) for d in dateien})
    print(f'{len(dateien)} Aufnahmen in werwolf/ton/. Es fehlen noch {len(fehlt)}: {", ".join(fehlt)}')


if __name__ == '__main__':
    main()
