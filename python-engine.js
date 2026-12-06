// Runs real Python through Pyodide. _run executes the code once (captured stdout) and, when trace=True,
// records every line/call/return event using sys.settrace so the visualizer can replay it.
const PY_SRC = String.raw`
import sys, io, json, traceback, builtins
import ast, textwrap
def _input(p=''):
    import js
    r = js.prompt(str(p) or 'Python is asking for input')
    if r is None: raise EOFError('input cancelled')
    print(str(p) + str(r)); return str(r)
builtins.input = _input
MAXSTEPS = 2000
def _run(src, trace):
    out = io.StringIO(); steps = []; res = {'error': None, 'eline': None, 'truncated': False}
    def snap(f):
        d = {}
        for k, v in f.f_locals.items():
            if k.startswith('__') or isinstance(v, (type(sys), type(_run), type)): continue
            d[k] = [type(v).__name__, repr(v)[:80]]
        return d
    def tr(frame, ev, arg):
        if frame.f_code.co_filename != '<user>': return None
        if ev in ('line', 'call', 'return'):
            if len(steps) >= MAXSTEPS:
                res['truncated'] = True
                sys.settrace(None)
                return None
            st = []; f = frame
            while f is not None and f.f_code.co_filename == '<user>':
                st.append(f.f_code.co_name); f = f.f_back
            st.reverse()
            steps.append({'l': frame.f_lineno, 'e': ev, 'st': st, 'v': snap(frame), 'o': len(out.getvalue()),
                          'r': repr(arg)[:80] if ev == 'return' else None})
        return tr
    old = sys.stdout; sys.stdout = out
    try:
        code = compile(src, '<user>', 'exec')
        if trace: sys.settrace(tr)
        exec(code, {'__name__': '__main__'})
    except SyntaxError as e:
        res['error'] = 'SyntaxError: %s (line %s)' % (e.msg, e.lineno); res['eline'] = e.lineno
    except BaseException as e:
        sys.settrace(None)
        ln = [t.lineno for t in traceback.extract_tb(e.__traceback__) if t.filename == '<user>']
        res['error'] = '%s: %s' % (type(e).__name__, e); res['eline'] = ln[-1] if ln else None
    finally:
        sys.settrace(None); sys.stdout = old
    res['out'] = out.getvalue(); res['steps'] = steps
    return json.dumps(res)
import types, re
class _Game:
    def __init__(s): s.reset()
    def reset(s): s.displays = {}; s.objects = {}
    def add_display(s, name, pos, value=0): s.displays[name] = {'pos': pos, 'v': value}
    def _d(s, name):
        if name not in s.displays: raise ValueError('No display named %r. Add it first with "Add a display".' % name)
        return s.displays[name]
    def change(s, name, by): s._d(name)['v'] += by
    def set_value(s, name, v): s._d(name)['v'] = v
    def add_object(s, kind, name, x, y): s.objects[name] = {'kind': kind, 'x': x, 'y': y}
    def _o(s, name):
        if name not in s.objects: raise ValueError('No object named %r. Create it first.' % name)
        return s.objects[name]
    def move(s, name, dx, dy): o = s._o(name); o['x'] += dx; o['y'] += dy
    def remove(s, name): s._o(name); del s.objects[name]
    def dump(s): return {'displays': s.displays, 'objects': s.objects}
class _Bot:
    """Offline knowledge chatbot: picks the taught answer whose keywords overlap the question most. Not generative AI."""
    def __init__(s): s.reset()
    def reset(s): s.facts = []
    def teach(s, keys, answer): s.facts.append((set(re.findall(r'\w+', keys.lower())), answer))
    def ask(s, q):
        w = set(re.findall(r'\w+', q.lower()))
        best = max(s.facts, key=lambda f: len(f[0] & w), default=None)
        return best[1] if best and best[0] & w else "I don't know that yet. Teach me with a Teach block."

def _conv(src):
    """Parse with Python's real ast. Supported statements become structured nodes; everything else is kept as exact source ('raw')."""
    try: tree = ast.parse(src)
    except SyntaxError as e: return json.dumps({'error': 'SyntaxError: %s (line %s)' % (e.msg, e.lineno)})
    U = ast.unparse
    def seg(n):
        s = textwrap.dedent(ast.get_source_segment(src, n, padded=True) or '')
        try:
            if s and ast.dump(ast.parse(s)) == ast.dump(ast.Module([n], [])): return s
        except SyntaxError: pass
        return U(n)
    def blk(l): return [st(n) for n in l]
    def st(n):
        if isinstance(n, ast.Assign) and len(n.targets) == 1: return {'t': 'assign', 'target': U(n.targets[0]), 'value': U(n.value)}
        if isinstance(n, ast.Return): return {'t': 'return', 'value': U(n.value) if n.value else ''}
        if isinstance(n, ast.If): return {'t': 'if', 'cond': U(n.test), 'body': blk(n.body), 'orelse': blk(n.orelse)}
        if isinstance(n, ast.While) and not n.orelse: return {'t': 'while', 'cond': U(n.test), 'body': blk(n.body)}
        if isinstance(n, ast.For) and not n.orelse: return {'t': 'for', 'target': U(n.target), 'iter': U(n.iter), 'body': blk(n.body)}
        if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef)):
            return {'t': 'def', 'name': n.name, 'args': U(n.args), 'returns': U(n.returns) if n.returns else '', 'decos': '\n'.join(U(d) for d in n.decorator_list),
                    'async': isinstance(n, ast.AsyncFunctionDef), 'body': blk(n.body)}
        if isinstance(n, ast.ClassDef) and not any(isinstance(d, ast.Name) and False for d in n.decorator_list):
            return {'t': 'class', 'name': n.name, 'bases': ', '.join([U(b) for b in n.bases] + [U(k) for k in n.keywords]), 'decos': '\n'.join(U(d) for d in n.decorator_list), 'body': blk(n.body)}
        return {'t': 'raw', 'src': seg(n)}
    return json.dumps({'error': None, 'body': blk(tree.body)})
def _sameast(a, b):
    try: return ast.dump(ast.parse(a)) == ast.dump(ast.parse(b))
    except SyntaxError: return False
_m = types.ModuleType('visionlib'); _m.game = _Game(); _m.bot = _Bot()
_m.reset = lambda: (_m.game.reset(), _m.bot.reset()); sys.modules['visionlib'] = _m
`;
const PyEngine = {
  py: null, ready: null,
  setStatus(t, c) { const e = document.getElementById('engine'); e.textContent = t; e.className = 'pill ' + (c || ''); },
  init() {
    if (this.ready) return this.ready;
    this.setStatus('Python: loading…');
    this.ready = (async () => {
      if (typeof loadPyodide !== 'function') throw new Error('Pyodide could not be loaded from the CDN. Check your internet connection and reload.');
      this.py = await loadPyodide(); this.py.runPython(PY_SRC);
      this.setStatus('Python: ready', 'ok');
    })().catch(e => { this.ready = null; this.setStatus('Python: failed to load', 'bad'); throw e; });
    return this.ready;
  },
  async run(code, trace) {
    await this.init();
    try { await this.py.loadPackagesFromImports(code); } catch (e) { /* package not available: Python will report ImportError */ }
    this.py.globals.set('SRC_CODE', code);
    return JSON.parse(this.py.runPython('_run(SRC_CODE, ' + (trace ? 'True' : 'False') + ')'));
  },
  async toTree(src) { await this.init(); this.py.globals.set('SRC_CODE', src); return JSON.parse(this.py.runPython('_conv(SRC_CODE)')); },
  async sameAst(a, b) { await this.init(); this.py.globals.set('A_', a); this.py.globals.set('B_', b); return this.py.runPython('_sameast(A_, B_)'); }
};
