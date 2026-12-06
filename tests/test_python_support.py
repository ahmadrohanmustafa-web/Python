"""Tests the Python/AST layer on real CPython (NOT inside Pyodide, NOT the Blockly UI).
For each syntax category: parse -> convert to block tree -> regenerate (same rules as the Studio generators) -> compare syntax trees
-> execute original and regenerated code and compare output. Writes FEATURE_REPORT.md. Run: python tests/test_python_support.py"""
import re, json, sys, ast, io, os, tempfile, pathlib, contextlib
root = pathlib.Path(__file__).parent.parent
exec(re.search(r'String\.raw`(.*?)`;', (root / 'python-engine.js').read_text(), re.S).group(1))
def gen(l, d=0):
    p, out = '    ' * d, []
    def blockbody(b): return gen(b, d + 1) if b else [p + '    pass']
    for n in l:
        t = n['t']
        if t == 'assign': out.append(f"{p}{n['target']} = {n['value'] or 'None'}")
        elif t == 'return': out.append((p + 'return ' + n['value']).rstrip())
        elif t == 'raw': out += [p + x for x in n['src'].split('\n')]
        elif t == 'if':
            out += [f"{p}if {n['cond']}:"] + blockbody(n['body'])
            if n['orelse']: out += [p + 'else:'] + gen(n['orelse'], d + 1)
        elif t == 'while': out += [f"{p}while {n['cond']}:"] + blockbody(n['body'])
        elif t == 'for': out += [f"{p}for {n['target']} in {n['iter']}:"] + blockbody(n['body'])
        elif t == 'def':
            out += [p + '@' + x for x in n['decos'].split('\n') if x]
            out += [f"{p}{'async ' if n['async'] else ''}def {n['name']}({n['args']}){' -> ' + n['returns'] if n['returns'] else ''}:"] + blockbody(n['body'])
        elif t == 'class':
            out += [p + '@' + x for x in n['decos'].split('\n') if x]
            out += [f"{p}class {n['name']}{'(' + n['bases'] + ')' if n['bases'] else ''}:"] + blockbody(n['body'])
    return out
def tally(l, c):
    for n in l:
        c[n['t'] == 'raw'] += 1
        for k in ('body', 'orelse'): tally(n.get(k, []), c)
    return c
def execute(code):
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf): exec(compile(code, '<t>', 'exec'), {'__name__': '__main__'})
    return buf.getvalue()
C = {
'Variables, multiple assignment': 'a = 1\nb, c = 2, 3\nx = y = 5\nd = [1, 2]\nd[0] = 9\nprint(a, b, c, x, y, d)',
'Numbers, strings, operators': 'print(2**10, 7//2, 7%3, "ab"*2, f"{3:03d}", 5 / 2)',
'Booleans and comparisons': 'x = 3\nprint(1 < x <= 5 and not x == 4 or x is None, x in [3], x != 2)',
'if / elif / else': 'x = 5\nif x > 3:\n    print("big")\nelif x > 1:\n    print("mid")\nelse:\n    print("small")',
'for/while, nested, break, continue, loop-else': 'for i in range(3):\n    for j in range(2):\n        if j == 1:\n            continue\n        print(i, j)\nn = 0\nwhile True:\n    n += 1\n    if n > 2:\n        break\nelse:\n    pass\nfor k in []:\n    pass\nelse:\n    print("else")',
'Functions: defaults, *args, **kwargs, keyword-only': 'def f(a, b=2, *args, c=3, **kw):\n    return a + b + c + len(args) + len(kw)\nprint(f(1, 2, 3, 4, c=5, z=1))',
'Lambda': 'sq = lambda x: x * x\nprint(sq(4))',
'Lists, tuples, dicts, sets': 'l = [3, 1, 2]\nl.sort()\nt = (1, 2)\nd = {"a": 1}\nd["b"] = 2\ns = {1, 2}\ns.add(3)\nprint(l, t, d, s, l[1:], l[::-1])',
'Comprehensions and generator expressions': 'print([x*x for x in range(4)], {x: x+1 for x in range(2)}, {x % 2 for x in range(5)}, list(x for x in range(2)))',
'Generators (yield)': 'def g(n):\n    for i in range(n):\n        yield i\nprint(list(g(3)))',
'Classes, inheritance, property, static/class methods': 'class A:\n    x = 1\n    def __init__(self, v):\n        self._v = v\n    @property\n    def v(self):\n        return self._v\n    @staticmethod\n    def s():\n        return 1\n    @classmethod\n    def c(cls):\n        return cls(2)\nclass B(A):\n    def __init__(self):\n        super().__init__(5)\nprint(B().v, A.s(), A.c().v)',
'Decorators': 'def deco(f):\n    def w(*a, **k):\n        return f(*a, **k) + 1\n    return w\n@deco\ndef h():\n    return 1\nprint(h())',
'Exceptions, custom exceptions, finally': 'class E(Exception):\n    pass\ntry:\n    raise E("x")\nexcept E as e:\n    print(e)\nfinally:\n    print("done")',
'Imports and modules': 'import math\nfrom os import path as p\nprint(math.floor(2.5), p.basename("a/b"))',
'Context managers': 'import io\nwith io.StringIO() as f:\n    f.write("hi")\n    print(f.getvalue())',
'Iterators': 'class It:\n    def __iter__(self):\n        return self\n    def __next__(self):\n        raise StopIteration\nprint(list(It()))',
'Async / await': 'import asyncio\nasync def m():\n    await asyncio.sleep(0)\n    return 3\nprint(asyncio.run(m()))',
'Type annotations': 'def f(x: int = 1) -> int:\n    return x\ny: int = 3\nprint(f(y))',
'Pattern matching (match/case)': 'v = (1, 2)\nmatch v:\n    case (1, y):\n        print(y)\n    case _:\n        print("no")',
'File handling': 'import tempfile, os\nd = tempfile.mkdtemp()\nw = os.path.join(d, "t.txt")\nwith open(w, "w") as f:\n    f.write("hi")\nwith open(w) as f:\n    print(f.read())',
'Comments inside preserved blocks': 'x = 1  # keep\nif x:\n    try:\n        pass  # inner\n    except Exception:\n        pass',
'Walrus, star-args, global, assert, del': 'if (n := 3) > 2:\n    print(n)\nprint(*[1, 2], sep="-")\ngv = 1\ndef k():\n    global gv\n    gv += 1\nk()\nassert gv == 2\ndel gv',
'Multi-line strings, nested': 'def f():\n    try:\n        s = """a\nb"""\n    except Exception:\n        pass\n    return s\nprint(f())',
'Raw multi-line string inside nested block': 'def f():\n    """doc\nline2"""\n    try:\n        pass\n    except Exception:\n        pass\nprint(f.__doc__)',
}
rows, fails = [], 0
for name, src in C.items():
    tree = json.loads(_conv(src)); assert tree['error'] is None, name
    back = '\n'.join(gen(tree['body'])) + '\n'
    same = _sameast(src, back); c = tally(tree['body'], [0, 0])
    try: run = execute(src) == execute(back)
    except Exception as e: run = False
    ok = same and run; fails += not ok
    rows.append((name, 'yes' if same else 'NO', 'yes' if run else 'NO', c[0], c[1]))
    print(('PASS ' if ok else 'FAIL ') + name)
e = json.loads(_conv('def (')); assert e['error'].startswith('SyntaxError'), e
r = json.loads(_run('print(1)\n1/0', True)); assert 'ZeroDivisionError' in r['error'] and r['eline'] == 2
r = json.loads(_run('x = 1\nfor i in range(2):\n    x += i', True)); assert r['error'] is None and len(r['steps']) > 3
assert not _sameast('x = 1', 'x = 2') and not _sameast('x = 1', 'x =')
print('PASS error reporting, tracer, ast comparison')
rep = ['# Feature support report', '', 'Generated by `tests/test_python_support.py` on CPython ' + sys.version.split()[0] + '. These tests do NOT run in Pyodide or the Blockly UI (see bottom).', '',
 '| Syntax category | Tree identical after block round-trip | Same output (CPython) | Special blocks | Kept as generic Python |', '|---|---|---|---|---|']
rep += [f'| {a} | {b} | {c_} | {d} | {e_} |' for a, b, c_, d, e_ in rows]
rep += ['', '## Status', '', '**Implemented and tested (Python side):** parsing with the real `ast` module; conversion of assignments, if/else, for, while, def (args, annotations, decorators, async), class (bases, decorators), return into structured block data; exact-source preservation for every other statement (try, with, match, raise, assert, del, global, imports, loop-else, annotated/augmented/multiple assignment, async for/with ...); regeneration with correct indentation; equality of syntax trees; execution; error reporting.', '',
 '**Partially supported:** expressions are edited as text fields inside blocks, not as nested visual blocks (lambda, comprehensions, f-strings, etc. are all valid but typed). try/except, with, match, imports are generic "Python code kept as written" blocks when imported (a dedicated Try block exists for building). Comments survive only inside generic blocks. Multi-line strings inside a nested generic block may change when indented; the app re-checks every conversion and warns.', '',
 '**Not tested here (needs a browser):** Blockly drag/drop and connections, the block code generators in studio.js, project save/load and export/import, Pyodide execution (async via asyncio.run and tracing under Pyodide), CDN loading, the game/chat preview.', '',
 '**Unavailable in the browser:** sockets/servers, subprocess, threading/multiprocessing, tkinter and other GUI toolkits, packages with native code not built for Pyodide, real files outside the in-memory file system. input() uses a browser prompt. Pure-Python and many scientific packages (numpy, pandas) load through Pyodide when imported (needs internet).', '',
 '**Not built:** App Builder (never existed in this project), generative-AI connection, ZIP export.']
(root / 'FEATURE_REPORT.md').write_text('\n'.join(rep) + '\n')
sys.exit(1 if fails else 0)
