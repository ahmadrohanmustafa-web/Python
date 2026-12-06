#!/usr/bin/env python3
"""PYTHON VISION server: serves the app and proxies VISION AI chat to a model provider. API keys stay here (env / .env), never in the browser.
No third-party packages. Run: python server.py"""
import json, os, pathlib, sys, urllib.request, urllib.error
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
ROOT = pathlib.Path(__file__).parent
def load_env():
    f = ROOT / '.env'
    if f.exists():
        for line in f.read_text(encoding='utf-8').splitlines():
            line = line.strip()
            if line and not line.startswith('#') and '=' in line:
                k, v = line.split('=', 1); os.environ.setdefault(k.strip(), v.strip().strip('"\''))
def cfg():
    p = os.environ.get('VISION_AI_PROVIDER', 'anthropic').lower()
    return {'provider': p, 'key': os.environ.get('VISION_AI_KEY', ''),
            'model': os.environ.get('VISION_AI_MODEL') or ('claude-sonnet-5-5' if p == 'anthropic' else 'gpt-4o-mini'),
            'base': (os.environ.get('VISION_AI_BASE_URL') or ('https://api.anthropic.com' if p == 'anthropic' else 'https://api.openai.com/v1')).rstrip('/')}
def configured(c): return bool(c['key']) or (c['provider'] != 'anthropic' and bool(os.environ.get('VISION_AI_BASE_URL')))  # local OpenAI-compatible servers need no key
SYSTEM = ("You are VISION AI, a patient Python teacher and programming partner inside PYTHON VISION, a visual (Blockly) Python builder. The user is a beginner: use very simple English and short real-world analogies. "
          "To change the user's workspace you MUST call the edit_workspace tool; never paste code as a substitute. Only edit when asked (or when asked to fix an error). Make only the changes requested; never delete or rewrite unrelated blocks. "
          "Use only block types and field names listed in catalog. Prefer the py_* blocks (py_assign, py_if, py_for, py_while, py_def, py_class, py_return, py_call) and game_* / ai_teach blocks; their expression fields hold Python expressions as text. "
          "Give each new block a unique 'ref'; connect with connect_blocks (input 'next' for the next step, or an input name from the catalog). Refer to existing blocks by the ids in the project context. Changes are previewed and only applied after the user approves. "
          "For explanations or questions, just answer in text without calling the tool.")
ACTION = {'type': 'object', 'required': ['op'], 'properties': {
    'op': {'type': 'string', 'enum': ['create_block', 'update_block', 'connect_blocks', 'delete_block', 'create_variable', 'create_function', 'generate_python', 'inspect_workspace', 'run_program', 'inspect_errors']},
    'ref': {'type': 'string'}, 'id': {'type': 'string'}, 'type': {'type': 'string'}, 'fields': {'type': 'object'}, 'parent': {'type': 'string'}, 'child': {'type': 'string'},
    'input': {'type': 'string'}, 'name': {'type': 'string'}, 'params': {'type': 'string'}, 'returns': {'type': 'string'}}}
TOOL_PARAMS = {'type': 'object', 'required': ['summary', 'actions'], 'properties': {'summary': {'type': 'string', 'description': 'Beginner-friendly explanation of what the changes do'}, 'actions': {'type': 'array', 'items': ACTION}}}
TOOL_DESC = 'Propose edits to the visual workspace. The app validates every action and applies them only after the user approves.'
def post(url, headers, body):
    req = urllib.request.Request(url, json.dumps(body).encode(), {'Content-Type': 'application/json', **headers}, method='POST')
    try:
        with urllib.request.urlopen(req, timeout=90) as r: return json.loads(r.read())
    except urllib.error.HTTPError as e: raise RuntimeError('The AI provider returned error %s: %s' % (e.code, e.read()[:300].decode('utf-8', 'replace')))
    except (urllib.error.URLError, TimeoutError) as e: raise RuntimeError('Could not reach the AI provider: %s' % getattr(e, 'reason', e))
def ask(messages, context):
    c = cfg()
    if not configured(c): raise PermissionError('No AI provider is configured. Copy .env.example to .env, add your key, and restart server.py.')
    msgs = [{'role': m['role'], 'content': str(m['content'])[:6000]} for m in messages if m.get('role') in ('user', 'assistant')][-16:]
    while msgs and msgs[0]['role'] != 'user': msgs.pop(0)
    if not msgs: raise ValueError('Empty conversation.')
    system = SYSTEM + '\n\nPROJECT CONTEXT (JSON):\n' + context[:14000]
    if c['provider'] == 'anthropic':
        d = post(c['base'] + '/v1/messages', {'x-api-key': c['key'], 'anthropic-version': '2023-06-01'},
                 {'model': c['model'], 'max_tokens': 3000, 'system': system, 'messages': msgs, 'tools': [{'name': 'edit_workspace', 'description': TOOL_DESC, 'input_schema': TOOL_PARAMS}]})
        text = ''.join(b.get('text', '') for b in d.get('content', []) if b.get('type') == 'text')
        edit = next((b['input'] for b in d.get('content', []) if b.get('type') == 'tool_use'), None)
    else:
        h = {'Authorization': 'Bearer ' + c['key']} if c['key'] else {}
        d = post(c['base'] + '/chat/completions', h, {'model': c['model'], 'messages': [{'role': 'system', 'content': system}] + msgs,
                 'tools': [{'type': 'function', 'function': {'name': 'edit_workspace', 'description': TOOL_DESC, 'parameters': TOOL_PARAMS}}]})
        m = d['choices'][0]['message']; text = m.get('content') or ''
        tc = (m.get('tool_calls') or [None])[0]; edit = json.loads(tc['function']['arguments']) if tc else None
    return {'text': text, 'edit': edit, 'provider': c['provider'], 'model': c['model']}
class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=str(ROOT), **k)
    def j(self, code, obj):
        b = json.dumps(obj).encode(); self.send_response(code); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def blocked(self):
        parts = [p for p in self.path.split('?')[0].split('/') if p]
        return any(p.startswith('.') or p in ('server.py', 'tests') or p.endswith('.bat') for p in parts)
    def do_GET(self):
        if self.path.split('?')[0] == '/api/status':
            c = cfg(); return self.j(200, {'configured': configured(c), 'provider': c['provider'], 'model': c['model']})
        if self.blocked(): return self.j(404, {'error': 'Not found'})
        super().do_GET()
    def do_POST(self):
        if self.path != '/api/chat': return self.j(404, {'error': 'Not found'})
        try:
            n = int(self.headers.get('Content-Length', 0))
            if n > 300000: return self.j(413, {'error': 'Request too large.'})
            body = json.loads(self.rfile.read(n) or b'{}')
            self.j(200, ask(body.get('messages', []), json.dumps(body.get('context', {}))))
        except PermissionError as e: self.j(400, {'error': str(e)})
        except (ValueError, KeyError, json.JSONDecodeError) as e: self.j(400, {'error': 'Bad request: %s' % e})
        except RuntimeError as e: self.j(502, {'error': str(e)})
    def log_message(self, *a): pass
def make_server(port=8000): return ThreadingHTTPServer(('127.0.0.1', port), Handler)
if __name__ == '__main__':
    load_env(); port = int(os.environ.get('PORT', 8000)); c = cfg()
    print('PYTHON VISION on http://localhost:%d' % port); print('Real AI:', ('%s / %s' % (c['provider'], c['model'])) if configured(c) else 'not configured (offline assistant only)')
    make_server(port).serve_forever()
