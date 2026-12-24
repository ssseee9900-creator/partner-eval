#!/usr/bin/env python3
"""'27 평가표 엑셀(.xlsx)로 초기데이터의 평가표 양식을 바꿔요.
사용: python3 tools/form_from_xlsx.py 평가표.xlsx 새버전이름   (예: 27v3)
- 체크리스트의 문항·배점·수준 기준을 읽고, 엑셀 양식에 남은 업체 평가 내용과 작성자 이름은 지워요.
- 결과는 private/ 안에만 저장해요."""
import sys, re, io, json, base64, zipfile, pathlib, html
import openpyxl
R = pathlib.Path(__file__).resolve().parent.parent; INIT = R / 'private/초기데이터.json'
src, ver = sys.argv[1:3]; raw = open(src, 'rb').read(); o = json.loads(INIT.read_text(encoding='utf8')); F = o['form']
wb = openpyxl.load_workbook(io.BytesIO(raw), rich_text=True); ck = wb['체크리스트']; old = openpyxl.load_workbook(io.BytesIO(base64.b64decode(F['tpl27'].split(',')[-1])))
S = lambda v: '' if v is None else str(v).replace('\r', '')
num = lambda v: float(re.sub(r'[^\d.]', '', S(v)))

# ── 1. 문항·배점 ──
groups, g, s = [], None, None
for r in range(3, ck.max_row + 1):
    B, D, E = S(ck[f'B{r}'].value), S(ck[f'D{r}'].value), S(ck[f'E{r}'].value)
    if B.startswith('합'): break
    if B:
        l = B.split('\n'); m = re.match(r'(\d+)\.(.+?)\[(\d+)점\]', l[0]); g = {'no': int(m[1]), 'name': m[2].strip(), 'max': float(m[3]), 'law': [x.strip() for x in l[1:] if x.strip()], 'subs': []}; groups.append(g)
    if D == '항목수준':
        g['lvRow'] = r; g['th'] = [float(x) for x in re.findall(r'>=([\d.]+)', S(ck[f'K{r}'].value))]; assert len(g['th']) == 4; continue
    if D:
        l = D.split('\n'); head = l[0] + (l[1] if '점]' not in l[0] else ''); m = re.match(r'(\d+-\d+)\.(.+?)\[(\d+)점\]', head); assert m, D
        s = {'code': m[1], 'name': m[2].strip(), 'max': float(m[3]), 'row': r, 'n': 0, 'bullets': [re.sub(r'^\s*[-□·]\s*', '', x).strip() for x in l[1 if '점]' in l[0] else 2:] if x.strip()], 'crit': [], 'H': [], 'floor': 0, 'K': []}; g['subs'].append(s)
        assert re.match(r'=IF\(COUNTIF\(F\d+:F\d+,"확인"\)=0,0,', S(ck[f'I{r}'].value)), ('점수 수식이 달라요', r)
    if S(ck[f'K{r}'].value): s['K'].append(S(ck[f'K{r}'].value).strip())
    if E: s['crit'].append({'e': E, 'doc': S(ck[f'J{r}'].value)}); s['H'].append(num(ck[f'H{r}'].value)); s['n'] += 1
    elif S(ck[f'J{r}'].value): s['crit'][-1]['doc'] += '\n' + S(ck[f'J{r}'].value)
for g in groups:
    assert abs(sum(x['max'] for x in g['subs']) - g['max']) < 1e-9, g['name']
    for x in g['subs']: assert x['H'][0] == x['max'] and x['H'] == sorted(x['H'], reverse=True) and x['K'] == ['탁월', '우수', '양호', '보통', '미흡'], x['code']
assert sum(g['max'] for g in groups) == 100
OC = {x['code']: x['row'] for g in F['chk27']['groups'] for x in g['subs']}; assert OC == {x['code']: x['row'] for g in groups for x in g['subs']}, '세부항목 위치가 달라요'

# ── 2. 엑셀 양식: 업체 내용·이름 지우기 ──
zi = zipfile.ZipFile(io.BytesIO(raw)); Z = {n: zi.read(n) for n in zi.namelist()}; T = lambda n: Z[n].decode('utf8')
rel = dict((re.search(r'\bId="([^"]+)"', x)[1], re.search(r'\bTarget="([^"]+)"', x)[1]) for x in re.findall(r'<Relationship [^>]+>', T('xl/_rels/workbook.xml.rels')))
path = {html.unescape(re.search(r'name="([^"]+)"', x)[1]): 'xl/' + rel[re.search(r'r:id="([^"]+)"', x)[1]] for x in re.findall(r'<sheet [^>]+>', T('xl/workbook.xml'))}
X = {n: T(p) for n, p in path.items()}
def put(sh, ref, val=None, f=None):
    def one(m):
        st = re.search(r'\ss="\d+"', m[1]); a = f'<c r="{ref}"{st[0] if st else ""}'
        return a + (f' t="str"><f>{html.escape(f, quote=False)}</f><v></v></c>' if f else f' t="inlineStr"><is><t xml:space="preserve">{html.escape(val, quote=False)}</t></is></c>' if val else '/>')
    X[sh], n = re.subn(rf'<c r="{ref}"(?=[\s>/])([^>]*?)(?:/>|>.*?</c>)', one, X[sh], count=1, flags=re.S); assert n == 1, (sh, ref)
gn, cf = '갑지(작성O)', '심사 확인서'
for row in wb[gn].iter_rows():
    for c in row:
        if c.value is not None and old[gn][c.coordinate].value is None: put(gn, c.coordinate); print('지움', gn, c.coordinate)
for r in range(6, 21):
    if wb[gn][f'P{r}'].value is None and old[gn][f'P{r}'].value: put(gn, f'P{r}', old[gn][f'P{r}'].value); print('공종 목록 채움', f'P{r}')
put(gn, 'G32', f=old[gn]['G32'].value[1:])
for sh in wb.sheetnames:
    for row in wb[sh].iter_rows():
        for c in row:
            if isinstance(c.value, str) and c.value.startswith('=') and '#REF!' in c.value and '#REF!' not in S(old[sh][c.coordinate].value): put(sh, c.coordinate, f=old[sh][c.coordinate].value[1:]); print('깨진 수식 고침', sh, c.coordinate)
for g in groups:
    for x in g['subs']:
        for i in range(x['n']): put('체크리스트', f"F{x['row'] + i}", '미확인')
        put('체크리스트', f"M{x['row']}")
X['체크리스트'] = X['체크리스트'].replace('"확인,미흡"', '"확인,미흡,미확인"')
for sh in X: # 계산해 둔 값에도 업체명이 남아 있어서 지워요
    X[sh] = re.sub(r'(<c [^>]*>)(<f\b[^>]*?(?:/>|>.*?</f>))<v>[^<]*</v>', r'\1\2', X[sh], flags=re.S); Z[path[sh]] = X[sh].encode()
used = {int(i) for x in X.values() for i in re.findall(r'<c [^>]*t="s"[^>]*><v>(\d+)</v>', x)}; k = -1
def si(m):
    global k; k += 1
    return m[0] if k in used else '<si><t></t></si>'
Z['xl/sharedStrings.xml'] = re.sub(r'<si>.*?</si>|<si/>', si, T('xl/sharedStrings.xml'), flags=re.S).encode()
Z['docProps/core.xml'] = re.sub(r'(<(dc:creator|cp:lastModifiedBy)>)[^<]*', r'\1', T('docProps/core.xml')).encode()
if 'xl/calcChain.xml' in Z: del Z['xl/calcChain.xml']; Z['[Content_Types].xml'] = re.sub(r'<Override [^>]*calcChain[^>]*/>', '', T('[Content_Types].xml')).encode(); Z['xl/_rels/workbook.xml.rels'] = re.sub(r'<Relationship [^>]*calcChain[^>]*/>', '', T('xl/_rels/workbook.xml.rels')).encode()
buf = io.BytesIO()
with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as zo:
    for n, b in Z.items(): zo.writestr(n, b)
tpl = buf.getvalue(); new = openpyxl.load_workbook(io.BytesIO(tpl), rich_text=True)

# ── 3. 인쇄 양식 ──
P = F['pdftpl27']; E = lambda v: html.escape(S(v), quote=False); names = {'cover': '표지', 'gap': gn, 'sum': '평가요약(작성X)', 'conf': cf}
for p in P['pages']:
    if p['key'] not in names: continue
    a, b = new[names[p['key']]], old[names[p['key']]]
    for row in a.iter_rows():
        for c in row:
            v, w = S(c.value), S(b[c.coordinate].value)
            if v == w or v.startswith('=') or w.startswith('='): continue
            p['html'], n = re.subn(rf'(<div c="{c.coordinate}" class="[^"]*")(?: pt="[^"]*")?([^>]*>).*?(</div>)', lambda m: m[1] + m[2] + E(v) + m[3], p['html'], count=1, flags=re.S)
            if n: print('인쇄 문구 바꿈', p['name'], c.coordinate, v[:30].replace('\n', ' '))
for p in P['pages']:
    for d in p['draws']:
        if len(d.get('cats', [])) == len(groups): d['cats'] = [f"{g['no']}.{g['name']}" for g in groups]
n27 = new['체크리스트']; from openpyxl.utils import get_column_letter as L
wd = {}
for d in n27.column_dimensions.values():
    for i in range(d.min, min(d.max, 14) + 1): wd[i] = 0 if d.hidden else int(d.width * 8 + .5)
xs = [0]; [xs.append(xs[-1] + wd.get(i, 72)) for i in range(1, 15)]
ht = lambda r: round((n27.row_dimensions[r].height or n27.sheet_format.defaultRowHeight) * 4 / 3)
mg = {}; inner = set()
for m in n27.merged_cells.ranges:
    mg[(m.min_row, m.min_col)] = (m.max_row, m.max_col); inner |= {(r, c) for r in range(m.min_row, m.max_row + 1) for c in range(m.min_col, m.max_col + 1)} - {(m.min_row, m.min_col)}
def color(c, d=None): return '#' + c.rgb[2:] if c is not None and c.type == 'rgb' and c.rgb != '00000000' else d
def cell(r, c, top, H):
    x = n27.cell(r, c); r2, c2 = mg.get((r, c), (r, c)); w = xs[c2] - xs[c - 1]; h = sum(H[q] for q in range(r, r2 + 1)); v = x.value; f, al = x.font, x.alignment; box = f'left:{xs[c-1]}px;top:{top}px;width:{w}px;height:{h}px'
    if not w: return ''
    ha = al.horizontal or 'left'; st = f"font-family:'{f.name}','맑은 고딕','Malgun Gothic',sans-serif;font-size:{f.sz:g}pt;{'font-weight:bold;' if f.b else ''}color:{color(f.color, '#000000')};text-align:{ha};justify-content:{dict(center='center', top='flex-start').get(al.vertical, 'flex-end')};white-space:{'pre-wrap' if al.wrap_text else 'pre'};word-break:keep-all;"
    if x.fill.fill_type == 'solid' and color(x.fill.fgColor): st += f'background:{color(x.fill.fgColor)};'
    calc = isinstance(v, str) and str(v).startswith('='); t = '' if calc else E(v); pt = ''
    if type(v).__name__ == 'CellRichText':
        pt = f' pt="{html.escape(S(v))}"'; t = '<span>' + ''.join(E(q) if isinstance(q, str) else f'<span style="font-size:{q.font.sz or f.sz:g}pt;font-weight:{"bold" if q.font.b else "normal"}">{E(q.text)}</span>' for q in v) + '</span>'
    out = f'<div c="{x.coordinate}"' + (f" nf='{x.number_format}'" if x.number_format != 'General' else '') + f' class="xc"{pt} style="{html.escape(st + box)}">{t}</div>'
    if x.border.left.style or x.border.top.style:
        l0, t0 = xs[c-1] - .5, top - .5; out += ''.join(f'<i class="xl" style="left:{a}px;top:{b}px;{z}"></i>' for a, b, z in ((l0, t0, f'width:{w}px;border-top:1px solid #000'), (l0, t0 + h, f'width:{w}px;border-top:1px solid #000'), (l0, t0, f'height:{h}px;border-left:1px solid #000'), (l0 + w, t0, f'height:{h}px;border-left:1px solid #000')))
    return out
br = [b.id for b in n27.row_breaks.brk if 2 < b.id < 130]; parts = list(zip([3] + [b + 1 for b in br], br + [130])); base = next(p for p in P['pages'] if p['key'] == 'chk'); pages = []
for i, (a, b) in enumerate(parts):
    rows = ([1] if i == 0 else []) + [2] + list(range(a, b + 1)); H = {r: ht(r) for r in rows}; y = 0; h = ''
    for r in rows:
        for c in range(1, 14):
            if (r, c) not in inner: h += cell(r, c, y, H)
        y += H[r]
    pages.append({**base, 'html': h, 'W': xs[13] + 1, 'H': y + 1, 'draws': []})
at = next(i for i, p in enumerate(P['pages']) if p['key'] == 'chk'); P['pages'] = [p for p in P['pages'] if p['key'] != 'chk']; P['pages'][at:at] = pages

# ── 4. 저장 ──
nc = sum(x['n'] for g in groups for x in g['subs']); d = lambda m: next(x for g in groups for x in g['subs'] if x['max'] == m and x['n'] == 5)['H']
neg = [f"{x['code']} {S(c['e'])[0]}" for g in groups for x in g['subs'] for c in x['crit'] if re.search(r'^.형식적|^.*불일치하거나', c['e'])]
note = f"점수 계산 : 세부항목은 '확인' 개수로 점수가 정해져요. 문항이 5개일 때 확인 5·4·3·2·1개 순서로 3점 항목은 {'·'.join(f'{v:g}' for v in d(3))}점, 4점 항목은 {'·'.join(f'{v:g}' for v in d(4))}점, 5점 항목은 {'·'.join(f'{v:g}' for v in d(5))}점이고, 하나도 없으면 0점이에요. 항목 수준은 배점 대비 80% 이상 탁월 · 60% 우수 · 40% 양호 · 20% 보통 · 그 미만 미흡, 등급은 90점 이상 1등급 ~ 40점 미만 7등급이에요." + (f" 부적합 상황을 적은 문항({', '.join(neg)})은 그런 문제가 없으면 '확인', 있으면 '미흡'이에요." if neg else '') + " 아직 고르지 않은 진단기준(미확인)이 있으면 등급 대신 '평가 미완료'로 표시돼요."
for g in groups: assert [round(t / g['max'], 3) for t in g['th']] == [.8, .6, .4, .2]
F['chk27'] = {**F['chk27'], 'ver': ver, 'groups': groups}; F['chk27']['cfg']['note'] = note; F['tpl27'] = base64.b64encode(tpl).decode()
(R / 'private/초기데이터_이전판.json').write_bytes(INIT.read_bytes()); INIT.write_text(json.dumps(o, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
print('세부항목', sum(len(g['subs']) for g in groups), '진단기준', nc, '\n' + note)
