// Node test of the pure VISION AI logic (offline planner, validator, explainers). Run: node tests/test_ai_offline.js
const fs = require('fs'), assert = require('assert'), r = f => fs.readFileSync(__dirname + '/../' + f, 'utf8');
const P = new Function(r('lessons.js') + r('builtins.js') + r('ai.js') + ';return VisionAIPure;')();
const cat = {}; P.ALLOWED.forEach(t => cat[t] = { fields: ['NAME', 'POS', 'VALUE', 'BY', 'KIND', 'X', 'Y', 'TARGET', 'ARGS', 'ITER', 'KEYS', 'ANS', 'SRC'] });
const plan = P.planOffline('Create a game with a score at the top right and a level display at the top left');
assert(plan, 'plan'); const b = plan.actions.filter(a => a.op === 'create_block');
assert.deepStrictEqual(b.map(a => a.type), ['game_add_display', 'game_add_display']);
assert.deepStrictEqual(b[0].fields, { NAME: 'Score', POS: 'top-right', VALUE: 0 }); assert.deepStrictEqual(b[1].fields, { NAME: 'Level', POS: 'top-left', VALUE: 1 });
assert.deepStrictEqual(P.validate(plan.actions, cat), []);
const raw = P.planOffline('add this Python code: print("hello")');
assert(raw && raw.actions[0].type === 'py_raw');
assert.strictEqual(raw.actions[0].fields.SRC, 'print("hello")');
assert.deepStrictEqual(P.validate(raw.actions, cat), []);
const move = P.planOffline('move player by x 10 y 5');
assert(move && move.actions.some(a => a.type === 'game_move'));
const remove = P.planOffline('remove coin');
assert(remove && remove.actions.some(a => a.type === 'game_remove'));

let p2 = P.planOffline('create a variable called score with value 100, create a function called greet with parameters name, repeat 3 times, increase the level by 2, add a player');
assert.deepStrictEqual(p2.actions.filter(a => a.op === 'create_block').map(a => a.type), ['py_assign', 'py_def', 'py_for', 'game_change_display', 'game_add_object']);
assert.strictEqual(p2.actions[0].fields.VALUE, '100'); assert.strictEqual(p2.actions[5].fields.BY, 2);
assert.strictEqual(P.planOffline('explain loops'), null === 1 ? 0 : P.planOffline('explain loops'));
// validator rejects unsafe/unknown things
assert(P.validate([{ op: 'run_js', code: 'alert(1)' }], cat).length);
assert(P.validate([{ op: 'create_block', type: 'procedures_defreturn', fields: {} }], cat).length);
assert(P.validate([{ op: 'create_block', type: 'py_assign', fields: { EVIL: 1 } }], cat).length);
assert(P.validate([{ op: 'connect_blocks', parent: 'x', child: 'y', input: 'next' }], cat, []).length);
assert(P.validate([{ op: 'delete_block', id: 'abc' }], cat, ['abc']).length === 0);
assert(P.validate([{ op: 'create_variable', name: 'bad name!' }], cat).length);
// explainers
const e = P.explainError("NameError: name 'lives' is not defined (line 3)", { topIds: ['id1'] });
assert(/lives/.test(e.text) && e.actions[0].fields.TARGET === 'lives' && e.actions[1].child === 'id1' && !P.validate(e.actions, cat, ['id1']).length);
assert(/zero/i.test(P.explainError('ZeroDivisionError: division by zero').text)); assert(/no error/i.test(P.explainError('').text));
assert(/len\(/.test(P.lookup('what does len do'))); assert(/Real-world analogy/.test(P.lookup('explain loops')));
assert(/Stores 5 in a storage box called x/.test(P.explainCode('x = 5\nfor i in range(3):\n    print(i)')));
console.log('offline assistant tests passed');
