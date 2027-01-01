"""Fails when features.json or app-model.md names a file, function, element id or data attribute
that is no longer in src/ or tests/.   python check-map.py [path-to-repo]"""
import json, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else next(
    (p for p in HERE.parents if (p / 'src' / 'js').is_dir()), None)
if not ROOT:
    sys.exit('no repository found: give its path')
read = lambda p: p.read_text(encoding='utf-8')
js = {p.name: read(p) for p in sorted((ROOT / 'src' / 'js').glob('*.js'))}
tests = {p.name: read(p) for p in sorted((ROOT / 'tests').glob('*.*')) if p.suffix in ('.py', '.js', '.json')}
page = read(ROOT / 'src' / 'page.html')
code = '\n'.join(js.values()) + page
everything = code + '\n' + '\n'.join(tests.values()) + read(ROOT / 'src' / 'style.css')
words = set(re.findall(r'[A-Za-z_$][\w$]*', everything))
bad, done = [], set()


def check(ok, what, where):
    done.add(what)
    if not ok:
        bad.append(f'{where}: {what}')


def defined(name):
    n = re.escape(name)
    return any(re.search(rf'^(?:async )?(?:function\*?|const|let|class) {n}\b|^(?:const|let) [^\n]*?[ ,]{n} =', s, re.M)
               for s in js.values())


def has_id(i):
    n = re.escape(i)
    return bool(re.search(rf'''\bid\s*=\s*\\?["']{n}["'\\]|\.id\s*=\s*["']{n}["']|\bid:\s*["']{n}["']''', code))


def has_data(attr, value):
    a, v = re.escape(attr), re.escape(value)
    if re.search(rf'''{a}=\\?["']?{v}(?![\w-])''', code):
        return True
    # an act of a card or of More: ['b', 'name', ...] is drawn as data-b="name"
    if re.search(rf'''\[\s*'{re.escape(attr[5:])}',\s*'{v}'(?![\w-])''', code):
        return True
    # written from a template: the attribute is there, and so is the value as a word of its own
    return attr + '=' in code and bool(re.search(rf'''["'`]{v}["'`]|\b{v}\s*\(\s*\)\s*\{{|[{{,]\s*{v}\s*:''', code))


features = json.loads(read(HERE / 'features.json'))
seen = set()
for f in features:
    where = f"feature {f['n']}"
    check(f['n'] not in seen, f"number {f['n']} used once", where)
    seen.add(f['n'])
    for key in ('file', 'test'):
        if f[key]:
            check((ROOT / f[key]).is_file(), f[key], where)
    check(defined(f['function']), f"function {f['function']}", where)
    if f['file']:
        s = js.get(Path(f['file']).name, '')
        check(re.search(rf"\b{re.escape(f['function'])}\b", s) is not None, f"{f['function']} in {f['file']}", where)
    for x in f['ids']:
        if x.startswith('#'):
            check(has_id(x[1:]), x, where)
        else:
            check(has_data(*x.split('=', 1)), x, where)

# app-model.md: every name in backticks. Names joined by / or . or > are each looked for
model = read(HERE / 'app-model.md')
model = re.sub(r'```.*?```', '', model, flags=re.S)
for span in re.findall(r'`([^`\n]+)`', model):
    for path in re.findall(r'[\w.\-/]+\.(?:py|js|html|json|md|css|svg)\b', span):
        name = path.split('/')[-1]
        if name in ('index.html', 'CLAUDE.md'):
            span = span.replace(path, ' ')
            continue
        check(name in js or name in tests or (ROOT / path).is_file() or (ROOT / 'src' / path).is_file(), path, 'app-model.md')
        span = span.replace(path, ' ')
    for i in re.findall(r'(?<![\w-])#([A-Za-z][\w-]*)', span):
        check(has_id(i), '#' + i, 'app-model.md')
        span = span.replace('#' + i, ' ')
    for a in re.findall(r'\bdata-[a-z0-9-]+', span):
        check(a + '=' in code, a, 'app-model.md')
        span = span.replace(a, ' ')
    if re.match(r'(5s-|layout-planner-)', span):
        check(span.split('<')[0] in everything, span, 'app-model.md')
        continue
    span = re.sub(r"'[^']*'", ' ', span)   # quoted values
    for w in re.findall(r'[A-Za-z_$][\w$]*', span):
        if len(w) > 2:
            check(w in words, w, 'app-model.md')
# short file names such as 25c or 28m-path-tool
for m in set(re.findall(r'\b\d\d[a-g]?-[a-z][a-z-]*[a-z]\b', model)):
    check(any(n.startswith(m) for n in js), m, 'app-model.md')

for b in bad:
    print('MISSING', b)
print(f'{len(features)} features, {len(done)} different names checked, {len(bad)} missing')
sys.exit(1 if bad else 0)
