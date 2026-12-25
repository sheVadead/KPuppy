#!/usr/bin/env python3
"""Build public/my-cinema.js: what "My cinema" must not suggest to the owner.

  python3 scripts/build-my-cinema.py FILM_MAP_DIR public/my-cinema.js

FILM_MAP_DIR is film-map of the films-agent project (its filmmap.py is imported,
so run this only on your own copy). The output lists titles the owner has rated:
it is private and gitignored. The scores themselves are not written.
"""
import json
import os
import re
import sys


def main(film_map, dst):
    sys.dont_write_bytecode = True
    sys.path.insert(0, os.path.abspath(film_map))
    import filmmap as F

    films, _ = F.load_films()
    with open(F.p('imdb_ids.json'), encoding='utf-8') as f:
        ids = json.load(f)
    with open(F.p('rules.json'), encoding='utf-8') as f:
        rules = json.load(f)
    number = lambda tt: int(re.sub(r'\D', '', tt or '') or 0)

    skip = []
    for f in films:
        titles = [t for t in dict.fromkeys((f['title'], f['original_title'])) if t]
        skip.append([number(ids.get(F.key(f)) or f.get('imdb_id')), f['year'], 's' if 'ериал' in f['type'] else 'f', *titles])
    for r in rules:
        for tt, label in r['ids'].items():
            m = re.match(r'(.*?)\s*\(([^()]*)\)$', label)
            title, note = m.groups() if m else (label, '')
            year = re.search(r'\d{4}', note)
            skip.append([number(tt), int(year[0]) if year else 0, 's' if 'сериал' in note else 'f', title])

    data = dict(beforeYear=max((r.get('before_year', 0) for r in rules), default=0), skip=skip)
    with open(dst, 'w', encoding='utf-8') as f:
        f.write('window.__KPUPPY_MY_CINEMA__=' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(len(films), 'rated or excluded titles,', len(skip) - len(films), 'from rules,',
          sum(not s[0] for s in skip), 'without IMDb id,', os.path.getsize(dst) // 1024, 'KB')


if __name__ == '__main__':
    main(*sys.argv[1:])
