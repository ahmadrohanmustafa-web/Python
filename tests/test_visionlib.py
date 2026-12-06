# Runs the real Python side (tracer + visionlib) with code equal to what the Studio generates. Run: python tests/test_visionlib.py
import re, json, sys, pathlib
src = re.search(r'String\.raw`(.*?)`;', (pathlib.Path(__file__).parent.parent / 'python-engine.js').read_text(), re.S).group(1)
exec(src)
def run(code):
    sys.modules['visionlib'].reset(); return json.loads(_run(code, False))
HEAD = 'from visionlib import game, bot\n'
r = run(HEAD + 'game.add_display("Level", "top-left", 1)\ngame.change("Level", 1)\ngame.add_object("player","Hero",20,60)\ngame.move("Hero",50,0)\n')
assert r['error'] is None and sys.modules['visionlib'].game.dump()['displays']['Level']['v'] == 2 and sys.modules['visionlib'].game.dump()['objects']['Hero']['x'] == 70
r = run(HEAD + 'game.change("Nope", 1)\n'); assert 'No display named' in r['error']
r = run(HEAD + 'bot.teach("price cost","10 dollars")\nprint(bot.ask("What is the price?"))\nprint(bot.ask("zzz"))'); assert r['out'].splitlines()[0] == '10 dollars' and "don't know" in r['out']
r = run('total = 0\nfor i in range(1, 6):\n    total += i\nprint(total)\ntry:\n    1/0\nexcept ZeroDivisionError:\n    print("caught")\nimport math\nprint(math.sqrt(16))'); assert r['out'] == '15\ncaught\n4.0\n', r
r = run('class A:\n    def f(self):\n        return {"a": [1, 2]}\nprint(A().f()["a"][1])'); assert r['out'] == '2\n'
assert run('def (')['error'].startswith('SyntaxError')
print('all visionlib/python tests passed')
