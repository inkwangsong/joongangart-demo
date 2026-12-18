#!/usr/bin/env python3
"""기획서(docs.html) 관리자 화면 그림을 새로 찍은 것으로 바꾸고, 번호 표시(mk)를 다시 맞춥니다.

순서: node reshoot-spec.cjs  →  python3 update_spec_fig.py D-00:D-00-2 D-07:D-07 D-01:D-01 D-17:D-17
  - 인자 '화면ID:그림이름' — 그림이름은 shots/spec/<그림이름>.jpg, out/reshoot/<그림이름>.jpg
  - 번호 표시 위치는 out/reshoot/boxes.json(reshoot-spec.cjs가 요소 위치를 재서 씀)에서 가져옵니다.
  - 그림에 표시가 생긴 번호의 회색(off)은 풉니다. 요소 설명 · QA 같은 글은 건드리지 않습니다.
주의: 새 요소를 추가할 때는 그 화면의 기존 번호와 겹치지 않는 번호를 쓰세요(D-00은 1~17 사용 중).
"""
import json, re, shutil, sys, os
Q = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(Q, '..', '..'))
P = os.path.join(ROOT, 'docs.html'); B = json.load(open(os.path.join(Q, 'out', 'reshoot', 'boxes.json')))
s = open(P, encoding='utf-8').read()
def span(sid):
    a = s.index(f'<div class="scr" id="{sid}">'); b = s.find('<div class="scr" id=', a + 10)
    return a, (b if b > 0 else s.index('<section id="s5">', a))
pct = lambda v, t: f"{round(v / t * 100, 2):g}%"
for arg in sys.argv[1:]:
    sid, shot = arg.split(':')
    d = B[shot]; W, H = d['W'], d['H']
    mk = ''.join(f'<i class="mk" data-no="{n}" style="left:{pct(b["x"], W)};top:{pct(b["y"], H)};width:{pct(b["w"], W)};height:{pct(b["h"], H)}"><b>{n}</b></i>'
                 for n, b in sorted(d['boxes'].items(), key=lambda x: int(x[0])) if b)
    a, b = span(sid); sec = s[a:b]
    m = re.search(r'<figure class="sx-fig"[^>]*><img src="shots/spec/' + re.escape(shot) + r'\.jpg"( alt="[^"]*")?[^>]*>.*?</figure>', sec)
    assert m, f'{sid}: shots/spec/{shot}.jpg 그림을 찾지 못했습니다'
    alt = m.group(1) or ''
    sec = sec[:m.start()] + f'<figure class="sx-fig" style="aspect-ratio:{W}/{H}"><img src="shots/spec/{shot}.jpg"{alt} loading="lazy">{mk}</figure>' + sec[m.end():]
    for n, bx in d['boxes'].items():
        if bx: sec = sec.replace(f'<li class="sx-row" data-no="{n}"><span class="sx-n off">', f'<li class="sx-row" data-no="{n}"><span class="sx-n">')
    s = s[:a] + sec + s[b:]
    shutil.copy(os.path.join(Q, 'out', 'reshoot', shot + '.jpg'), os.path.join(ROOT, 'shots', 'spec', shot + '.jpg'))
    print(sid, shot, 'ok')
open(P, 'w', encoding='utf-8').write(s)
