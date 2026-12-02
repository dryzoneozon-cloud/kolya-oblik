"""Конвертує таблицю «колюня 2026.xlsx» у data/seed-2026.json.
Виправляє зсув: блоки «липень…грудень» насправді червень…листопад 2026.
Запуск: python3 scripts/xlsx_to_json.py "../колюня 2026.xlsx"
"""
import sys, zipfile, re, json, datetime, collections
import xml.etree.ElementTree as ET

M = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
YEAR = 2026
HEAD = {'січень': 1, 'лютий': 2, 'березень': 3, 'квітень': 4, 'травень': 5,
        'липень': 6, 'серпень': 7, 'вересень': 8, 'жовтень': 9, 'листопад': 10, 'грудень': 11}

z = zipfile.ZipFile(sys.argv[1])
ss = [''.join(t.text or '' for t in si.iter(M + 't'))
      for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall(M + 'si')]
cells = {}
for c in ET.fromstring(z.read('xl/worksheets/sheet1.xml')).iter(M + 'c'):
    v = c.find(M + 'v')
    if v is None: continue
    cells[c.get('r')] = ss[int(v.text)] if c.get('t') == 's' else float(v.text)

def num(ref):
    x = cells.get(ref)
    if x is None: return 0
    if isinstance(x, str):
        d = re.sub(r'[^\d.]', '', x)
        return round(float(d)) if d else 0
    return round(x)

base = datetime.date(1899, 12, 30)
last = max(int(re.sub(r'\D', '', k)) for k in cells)
month, out = None, []
for r in range(1, last + 1):
    a = cells.get(f'A{r}')
    if isinstance(a, str):
        month = HEAD[a.strip()]; continue
    if not isinstance(a, float) or month is None: continue
    day = (base + datetime.timedelta(days=int(a))).day
    row = dict(salary=num(f'B{r}'), tips=num(f'D{r}'), cash=num(f'J{r}'),
               debt=num(f'K{r}'), expenses=num(f'F{r}'))
    if not any(row.values()): continue
    out.append(dict(date=datetime.date(YEAR, month, day).isoformat(), **row))

json.dump(out, open('data/seed-2026.json', 'w'), ensure_ascii=False, indent=0)
tot = collections.defaultdict(lambda: collections.Counter())
for d in out:
    for k in ('salary', 'tips', 'cash', 'debt', 'expenses'): tot[d['date'][:7]][k] += d[k]
for m in sorted(tot): print(m, dict(tot[m]))
print('rows', len(out), 'total', {k: sum(d[k] for d in out) for k in ('salary', 'tips', 'cash', 'debt', 'expenses')})
