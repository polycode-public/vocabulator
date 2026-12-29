# Adapts Wiktionary data (via kaikki.org) into one compact definitions file. Usage: python3 build/defs.py <folder of per-word .jsonl files>
# Output is CC BY-SA 4.0 and stays apart from the CC BY-NC-SA level files.
import json, os, sys, urllib.parse
src, out = sys.argv[1], {}
KEEP = {'noun': 'noun', 'verb': 'verb', 'adj': 'adjective', 'adv': 'adverb', 'pron': 'pronoun', 'det': 'determiner', 'prep': 'preposition', 'conj': 'conjunction', 'intj': 'interjection', 'num': 'number', 'article': 'article', 'particle': 'particle', 'contraction': 'contraction', 'phrase': 'phrase'}
for w in sorted(os.listdir(src)):
    entries = []
    for line in open(f'{src}/{w}', encoding='utf8'):
        d = json.loads(line)
        if d.get('lang_code') != 'nl' or d['pos'] not in KEEP: continue
        g, form, tags = [], None, set()
        for s in d['senses']:
            t = set(s.get('tags', []))
            if t & {'obsolete', 'archaic', 'dated', 'historical', 'rare', 'dialectal', 'vulgar', 'slang', 'derogatory', 'offensive', 'no-gloss'}: continue
            if s.get('form_of'): form = form or s['form_of'][0]['word']
            x = (s.get('glosses') or [''])[-1].strip()
            if x and x not in g and len(x) < 160: g.append(x)
            tags |= t
        if not g: continue
        e = {'pos': KEEP[d['pos']], 'gloss': g[:3]}
        if d['pos'] == 'noun': e['article'] = 'het' if 'neuter' in tags and not tags & {'masculine', 'feminine', 'common'} else 'de' if tags & {'masculine', 'feminine', 'common'} and 'neuter' not in tags else None
        ipa = next((s['ipa'] for s in d.get('sounds', []) if s.get('ipa')), None)
        if ipa: e['ipa'] = ipa
        pl = next((f['form'] for f in d.get('forms', []) if f.get('tags') == ['plural']), None)
        if pl and d['pos'] == 'noun': e['plural'] = pl
        if form and form != w: e['formOf'] = form
        entries.append({k: v for k, v in e.items() if v})
    entries.sort(key=lambda e: 'formOf' in e)
    if entries: out[w] = entries[:3]
json.dump({'source': 'Wiktionary, via kaikki.org, extracted 2026-10-30', 'license': 'https://creativecommons.org/licenses/by-sa/4.0/', 'changes': 'Shortened: up to three meanings per word, old and rare senses left out', 'words': out}, open('build/defs/nl.json', 'w'), ensure_ascii=False, indent=0)
print(len(out), 'words', os.path.getsize('build/defs/nl.json'), 'bytes'); print({k: out[k] for k in ['bon', 'kwijt', 'tasje', 'eieren', 'duur']})
print('without definition:', [w for w in os.listdir(src) if w not in out])
