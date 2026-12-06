"""Backend tests use a local mock provider; no external AI service is contacted."""
import json, os, sys, threading, urllib.request, urllib.error, pathlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent)); import server
seen = {}
EDIT = {'summary': 'Adds a score display', 'actions': [{'op': 'create_block', 'ref': 'a', 'type': 'game_add_display', 'fields': {'NAME': 'Score', 'POS': 'top-right', 'VALUE': 0}}]}
class Mock(BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        seen.update(path=self.path, headers={k.lower(): v for k, v in self.headers.items()}, body=body)
        if os.environ.get('MOCK_FAIL'):
            self.send_response(500); self.end_headers(); self.wfile.write(b'{"error":"boom"}'); return
        if self.path.endswith('/messages'):
            out = {'content': [{'type': 'text', 'text': 'Sure!'}, {'type': 'tool_use', 'name': 'edit_workspace', 'input': EDIT}]}
        else:
            out = {'choices': [{'message': {'content': 'Sure!', 'tool_calls': [{'function': {'name': 'edit_workspace', 'arguments': json.dumps(EDIT)}}]}}]}
        b = json.dumps(out).encode(); self.send_response(200); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def log_message(self, *a): pass
mock = ThreadingHTTPServer(('127.0.0.1', 0), Mock); threading.Thread(target=mock.serve_forever, daemon=True).start()
mp = mock.server_address[1]
app = server.make_server(0); threading.Thread(target=app.serve_forever, daemon=True).start(); ap = app.server_address[1]
def call(path, data=None):
    req = urllib.request.Request('http://127.0.0.1:%d%s' % (ap, path), json.dumps(data).encode() if data is not None else None, {'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req) as r: return r.status, r.read().decode()
    except urllib.error.HTTPError as e: return e.code, e.read().decode()
chat = {'messages': [{'role': 'user', 'content': 'add a score top right'}], 'context': {'python': ''}}
for k in ('VISION_AI_PROVIDER', 'VISION_AI_KEY', 'VISION_AI_BASE_URL', 'VISION_AI_MODEL', 'MOCK_FAIL'): os.environ.pop(k, None)
s, b = call('/api/status'); assert json.loads(b)['configured'] is False and json.loads(b)['hybrid'] is True
s, b = call('/api/chat', chat); assert s == 400 and 'not configured' in b
os.environ.update(VISION_AI_KEY='sk-test-secret', VISION_AI_PROVIDER='anthropic', VISION_AI_BASE_URL='http://127.0.0.1:%d' % mp)
s, b = call('/api/chat', chat); d = json.loads(b)
assert s == 200 and d['edit']['actions'][0]['type'] == 'game_add_display' and d['text'] == 'Sure!'
assert seen['headers'].get('x-api-key') == 'sk-test-secret' and seen['path'] == '/v1/messages'
assert 'sk-test-secret' not in b and 'sk-test-secret' not in call('/api/status')[1]
os.environ.update(VISION_AI_PROVIDER='openai', VISION_AI_BASE_URL='http://127.0.0.1:%d/v1' % mp)
s, b = call('/api/chat', chat); d = json.loads(b)
assert s == 200 and d['edit']['summary'] == 'Adds a score display' and seen['path'] == '/v1/chat/completions'
assert seen['headers']['authorization'] == 'Bearer sk-test-secret' and 'sk-test-secret' not in b
os.environ.update(VISION_AI_PROVIDER='ollama', VISION_AI_KEY='', VISION_AI_BASE_URL='http://127.0.0.1:%d/v1' % mp)
s, b = call('/api/status'); assert json.loads(b)['configured'] is True and json.loads(b)['provider'] == 'ollama'
s, b = call('/api/chat', chat); assert s == 200
os.environ.update(VISION_AI_PROVIDER='openai', VISION_AI_BASE_URL='http://127.0.0.1:%d/v1' % mp, MOCK_FAIL='1')
s, b = call('/api/chat', chat); assert s == 502 and 'HTTP 500' in b and 'sk-test-secret' not in b
s, b = call('/api/chat', {'messages': []}); assert s == 400
for p in ('/.env', '/server.py', '/tests/test_backend.py', '/run.bat'): assert call(p)[0] == 404, p
assert call('/index.html')[0] == 200
print('backend tests passed (mock provider; no real AI contacted)')
