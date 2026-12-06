// Visual Studio: Blockly workspace -> real Python (Blockly Python generator + custom generators) -> Pyodide -> game/chat preview.
const Studio = (() => {
  let ws = null, mode = 'beginner', code = '', pyEd = null, lastErr = '';
  const q = s => JSON.stringify(String(s)), P = () => Blockly.Python, KEY = 'pv_projects', CUR = 'pv_current';
  const POS = [['Top Left', 'top-left'], ['Top Right', 'top-right'], ['Bottom Left', 'bottom-left'], ['Bottom Right', 'bottom-right']];
  const st = { previousStatement: null, nextStatement: null };
  function defineBlocks() {
    Blockly.defineBlocksWithJsonArray([
      { type: 'game_add_display', message0: '📊 Add a display  name %1 position %2 starting value %3', args0: [{ type: 'field_input', name: 'NAME', text: 'Level' }, { type: 'field_dropdown', name: 'POS', options: POS }, { type: 'field_number', name: 'VALUE', value: 1 }], ...st, colour: 160, tooltip: 'Shows a name and number (like Level 1) on the game screen.' },
      { type: 'game_change_display', message0: '➕ Change display %1 by %2', args0: [{ type: 'field_input', name: 'NAME', text: 'Level' }, { type: 'field_number', name: 'BY', value: 1 }], ...st, colour: 160, tooltip: 'Adds a number to a display. Use a negative number to subtract. Example: Level +1.' },
      { type: 'game_add_object', message0: '🎮 Create %1 named %2 at x %3 y %4', args0: [{ type: 'field_dropdown', name: 'KIND', options: [['player', 'player'], ['enemy', 'enemy'], ['coin', 'coin'], ['obstacle', 'obstacle']] }, { type: 'field_input', name: 'NAME', text: 'Hero' }, { type: 'field_number', name: 'X', value: 20, min: 0, max: 100 }, { type: 'field_number', name: 'Y', value: 60, min: 0, max: 100 }], ...st, colour: 160, tooltip: 'Puts something on the game screen. x and y go from 0 to 100.' },
      { type: 'game_move', message0: '➡ Move %1 by x %2 y %3', args0: [{ type: 'field_input', name: 'NAME', text: 'Hero' }, { type: 'field_number', name: 'DX', value: 10 }, { type: 'field_number', name: 'DY', value: 0 }], ...st, colour: 160, tooltip: 'Moves an object. Positive x goes right, positive y goes down.' },
      { type: 'game_remove', message0: '🗑 Delete object %1', args0: [{ type: 'field_input', name: 'NAME', text: 'Coin' }], ...st, colour: 160, tooltip: 'Removes an object from the game screen.' },
      { type: 'ai_teach', message0: '🧠 Teach the chatbot: if the question has the words %1 answer %2', args0: [{ type: 'field_input', name: 'KEYS', text: 'opening hours' }, { type: 'field_input', name: 'ANS', text: 'We open at 9am.' }], ...st, colour: 290, tooltip: 'Offline knowledge chatbot. It matches words; it does not "think" like a generative AI.' },
      { type: 'py_try', message0: '🛡 Try this %1 if it fails with error %2 do this %3', args0: [{ type: 'input_statement', name: 'TRY' }, { type: 'field_input', name: 'ERR', text: 'Exception' }, { type: 'input_statement', name: 'EXC' }], ...st, colour: 20, tooltip: 'try / except: run the first part; if an error happens, run the second part.' },
      { type: 'py_import', message0: '📦 Bring in tools from module %1', args0: [{ type: 'field_input', name: 'MOD', text: 'math' }], ...st, colour: 20, tooltip: 'import a Python module.' },
      { type: 'py_raw', message0: '⌨ Python code kept as written %1', args0: [{ type: 'field_multilineinput', name: 'SRC', text: 'pass' }], ...st, colour: 20, tooltip: 'Generic block: holds any Python statement(s) exactly as written. Used for syntax without a special block.' },
      { type: 'py_assign', message0: '📦 Create storage box  name %1 value %2', args0: [{ type: 'field_input', name: 'TARGET', text: 'score' }, { type: 'field_input', name: 'VALUE', text: '100' }], ...st, colour: 330, tooltip: 'Gives a name to a value: score = 100. The value can be any Python expression.' },
      { type: 'py_if', message0: '❓ If %1 then %2 otherwise %3', args0: [{ type: 'field_input', name: 'COND', text: 'score > 50' }, { type: 'input_statement', name: 'BODY' }, { type: 'input_statement', name: 'ELSE' }], ...st, colour: 210, tooltip: 'Runs the first part when the question is True, otherwise the second part.' },
      { type: 'py_while', message0: '🔁 Repeat while %1 %2', args0: [{ type: 'field_input', name: 'COND', text: 'n > 0' }, { type: 'input_statement', name: 'BODY' }], ...st, colour: 120, tooltip: 'while loop.' },
      { type: 'py_for', message0: '🔁 For each %1 in %2 %3', args0: [{ type: 'field_input', name: 'TARGET', text: 'item' }, { type: 'field_input', name: 'ITER', text: 'range(5)' }, { type: 'input_statement', name: 'BODY' }], ...st, colour: 120, tooltip: 'for loop over anything you can loop over.' },
      { type: 'py_def', message0: '🧩 Create function  name %1 inputs %2 gives back (type) %3 decorators %4 async %5 %6', args0: [{ type: 'field_input', name: 'NAME', text: 'calculate_score' }, { type: 'field_input', name: 'ARGS', text: '' }, { type: 'field_input', name: 'RET', text: '' }, { type: 'field_multilineinput', name: 'DECOS', text: '' }, { type: 'field_checkbox', name: 'ASYNC', checked: false }, { type: 'input_statement', name: 'BODY' }], ...st, colour: 290, tooltip: 'def. Inputs may be anything Python allows: a, b=2, *args, **kwargs. Decorators: one per line, without @.' },
      { type: 'py_class', message0: '🏷 Create class  name %1 based on %2 decorators %3 %4', args0: [{ type: 'field_input', name: 'NAME', text: 'Player' }, { type: 'field_input', name: 'BASES', text: '' }, { type: 'field_multilineinput', name: 'DECOS', text: '' }, { type: 'input_statement', name: 'BODY' }], ...st, colour: 20, tooltip: 'class. "Based on" is the parent class (inheritance).' },
      { type: 'py_return', message0: '↩ Give back %1', args0: [{ type: 'field_input', name: 'VALUE', text: 'score' }], previousStatement: null, colour: 290, tooltip: 'return a value from a function (leave empty for nothing).' },
      { type: 'py_call', message0: '📞 Call function %1 with %2', args0: [{ type: 'field_input', name: 'NAME', text: 'print' }, { type: 'field_input', name: 'ARGS', text: '"Hello"' }], ...st, colour: 290, tooltip: 'Calls a Python function or built-in as a step. See the function library.' },
      { type: 'py_callv', message0: '📞 Call function %1 with %2', args0: [{ type: 'field_input', name: 'NAME', text: 'len' }, { type: 'field_input', name: 'ARGS', text: '[1, 2, 3]' }], output: null, colour: 290, tooltip: 'Calls a function and uses its result as a value.' },
      { type: 'py_expr', message0: '⌨ Python value (advanced) %1', args0: [{ type: 'field_input', name: 'SRC', text: '{"a": 1}' }], output: null, colour: 20, tooltip: 'Any Python expression, e.g. a dictionary {"a": 1}, a set {1, 2}, a tuple (1, 2), or [x*x for x in range(5)].' }]);
    const F = P().forBlock, g = (b, n) => b.getFieldValue(n);
    F.game_add_display = b => `game.add_display(${q(g(b, 'NAME'))}, ${q(g(b, 'POS'))}, ${Number(g(b, 'VALUE'))})\n`;
    F.game_change_display = b => `game.change(${q(g(b, 'NAME'))}, ${Number(g(b, 'BY'))})\n`;
    F.game_add_object = b => `game.add_object(${q(g(b, 'KIND'))}, ${q(g(b, 'NAME'))}, ${Number(g(b, 'X'))}, ${Number(g(b, 'Y'))})\n`;
    F.game_move = b => `game.move(${q(g(b, 'NAME'))}, ${Number(g(b, 'DX'))}, ${Number(g(b, 'DY'))})\n`;
    F.game_remove = b => `game.remove(${q(g(b, 'NAME'))})\n`;
    F.ai_teach = b => `bot.teach(${q(g(b, 'KEYS'))}, ${q(g(b, 'ANS'))})\n`;
    F.py_try = (b, gen) => `try:\n${gen.statementToCode(b, 'TRY') || gen.PASS}except ${g(b, 'ERR').trim() || 'Exception'}:\n${gen.statementToCode(b, 'EXC') || gen.PASS}`;
    F.py_import = b => `import ${g(b, 'MOD')}\n`;
    F.py_raw = b => g(b, 'SRC') + '\n';
    F.py_expr = b => [g(b, 'SRC') || 'None', P().ORDER_ATOMIC];
    const body = (b, n, gen) => gen.statementToCode(b, n) || gen.PASS, decos = (b, f = 'DECOS') => g(b, f).split('\n').filter(x => x.trim()).map(x => '@' + x.trim() + '\n').join('');
    F.py_raw = b => g(b, 'SRC').replace(/\n*$/, '\n');
    F.py_assign = b => `${g(b, 'TARGET')} = ${g(b, 'VALUE') || 'None'}\n`;
    F.py_if = (b, gen) => `if ${g(b, 'COND') || 'True'}:\n${body(b, 'BODY', gen)}` + (gen.statementToCode(b, 'ELSE') ? `else:\n${gen.statementToCode(b, 'ELSE')}` : '');
    F.py_while = (b, gen) => `while ${g(b, 'COND') || 'True'}:\n${body(b, 'BODY', gen)}`;
    F.py_for = (b, gen) => `for ${g(b, 'TARGET') || '_'} in ${g(b, 'ITER') || '[]'}:\n${body(b, 'BODY', gen)}`;
    F.py_def = (b, gen) => `${decos(b)}${g(b, 'ASYNC') === 'TRUE' ? 'async ' : ''}def ${g(b, 'NAME') || 'f'}(${g(b, 'ARGS')})${g(b, 'RET') ? ' -> ' + g(b, 'RET') : ''}:\n${body(b, 'BODY', gen)}`;
    F.py_class = (b, gen) => `${decos(b)}class ${g(b, 'NAME') || 'C'}${g(b, 'BASES') ? '(' + g(b, 'BASES') + ')' : ''}:\n${body(b, 'BODY', gen)}`;
    F.py_return = b => `return ${g(b, 'VALUE')}`.trim() + '\n';
    F.py_call = b => `${g(b, 'NAME')}(${g(b, 'ARGS')})\n`;
    F.py_callv = b => [`${g(b, 'NAME')}(${g(b, 'ARGS')})`, P().ORDER_FUNCTION_CALL];
  }
  const blk = t => `<block type="${t}"></block>`, cat = (n, c, body, x = '') => `<category name="${n}" colour="${c}" ${x}>${body}</category>`;
  function toolbox() {
    const adv = mode === 'advanced';
    return '<xml>' + cat('Game', 160, ['game_add_display', 'game_change_display', 'game_add_object', 'game_move', 'game_remove'].map(blk).join('')) +
      cat('AI chatbot', 290, blk('ai_teach')) + cat('Python core', 45, ['py_assign', 'py_if', 'py_for', 'py_while', 'py_def', 'py_return', 'py_class', 'py_call', 'py_callv', 'py_raw'].map(blk).join('')) + cat('Storage boxes', 330, '', 'custom="VARIABLE"') + cat('Numbers', 230, ['math_number', 'math_arithmetic', 'math_modulo', 'math_random_int'].map(blk).join('')) +
      cat('Text', 160, ['text', 'text_join', 'text_print'].map(blk).join('')) + cat('Decisions', 210, ['controls_if', 'logic_compare', 'logic_operation', 'logic_negate', 'logic_boolean'].map(blk).join('')) +
      cat('Repeat', 120, ['controls_repeat_ext', 'controls_whileUntil', 'controls_for', 'controls_forEach', 'controls_flow_statements'].map(blk).join('')) +
      cat('Lists', 260, ['lists_create_with', 'lists_length', 'lists_getIndex', 'lists_setIndex', 'lists_sort'].map(blk).join('')) + cat('Functions', 290, '', 'custom="PROCEDURE"') +
      (adv ? cat('Advanced Python', 20, ['py_try', 'py_import', 'py_expr'].map(blk).join('')) : '') + '</xml>';
  }
  const EX = {
    'Game: level display': '<xml><block type="game_add_display"><field name="NAME">Level</field><field name="POS">top-left</field><field name="VALUE">1</field><next><block type="game_add_display"><field name="NAME">Score</field><field name="POS">top-right</field><field name="VALUE">0</field><next><block type="game_add_object"><field name="KIND">player</field><field name="NAME">Hero</field><field name="X">20</field><field name="Y">60</field><next><block type="game_add_object"><field name="KIND">coin</field><field name="NAME">Coin</field><field name="X">70</field><field name="Y">60</field><next><block type="game_move"><field name="NAME">Hero</field><field name="DX">50</field><field name="DY">0</field><next><block type="game_remove"><field name="NAME">Coin</field><next><block type="game_change_display"><field name="NAME">Score</field><field name="BY">10</field><next><block type="game_change_display"><field name="NAME">Level</field><field name="BY">1</field></block></next></block></next></block></next></block></next></block></next></block></next></block></next></block></xml>',
    'AI: knowledge chatbot': '<xml><block type="ai_teach"><field name="KEYS">opening hours open</field><field name="ANS">We are open 9am to 5pm, Monday to Friday.</field><next><block type="ai_teach"><field name="KEYS">price cost</field><field name="ANS">The basic plan costs 10 dollars a month.</field></block></next></block></xml>',
    'Basics: loop and sum': '<xml><block type="variables_set"><field name="VAR">total</field><value name="VALUE"><block type="math_number"><field name="NUM">0</field></block></value><next><block type="controls_for"><field name="VAR">i</field><value name="FROM"><block type="math_number"><field name="NUM">1</field></block></value><value name="TO"><block type="math_number"><field name="NUM">5</field></block></value><value name="BY"><block type="math_number"><field name="NUM">1</field></block></value><statement name="DO"><block type="math_change"><field name="VAR">total</field><value name="DELTA"><block type="variables_get"><field name="VAR">i</field></block></value></block></statement><next><block type="text_print"><value name="TEXT"><block type="variables_get"><field name="VAR">total</field></block></value></block></next></block></next></block></xml>' };
  const $s = s => document.querySelector('#studio ' + s);
  const projects = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const putProjects = p => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { $s('#s-out').textContent = 'Could not save: browser storage unavailable.'; } };
  let cur = null;
  const newId = () => 'p' + Date.now().toString(36);
  function save() { if (!ws || !cur) return; const p = projects(); p[cur] = { ...(p[cur] || { name: 'My project' }), data: Blockly.serialization.workspaces.save(ws), mode, v: 1 }; putProjects(p); }
  function refreshList() { const p = projects(); $s('#s-proj').innerHTML = Object.entries(p).map(([id, v]) => `<option value="${id}" ${id === cur ? 'selected' : ''}>${esc(v.name)}</option>`).join(''); }
  function open(id) { const p = projects()[id]; if (!p) return; cur = id; try { localStorage.setItem(CUR, id); } catch (e) { } setMode(p.mode || 'beginner', true); ws.clear(); Blockly.serialization.workspaces.load(p.data || {}, ws); refreshList(); gen(); }
  function create(name, xml, data) {
    const id = newId(), p = projects(); p[id] = { name, mode, data: data || null }; putProjects(p); cur = id; ws.clear();
    if (xml) Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(xml), ws); if (data) Blockly.serialization.workspaces.load(data, ws);
    save(); refreshList(); gen();
  }
  function gen() {
    let c = P().workspaceToCode(ws).replace(/^\n+/, ''); if (/\b(game|bot)\./.test(c)) c = 'from visionlib import game, bot\n\n' + c;
    code = c || '# Drag blocks into the workspace.\n'; if (pyEd) pyEd.set(code);
  }
  function setMode(m, quiet) { mode = m; $s('#s-mode').value = m; ws.updateToolbox(toolbox()); if (!quiet) save(); }
  function renderStage(d) {
    const ic = { player: '🧑', enemy: '👾', coin: '🪙', obstacle: '🪨' };
    $s('#stage').innerHTML = Object.entries(d.displays).map(([n, v]) => `<div class="hud ${esc(v.pos)}">${esc(n)} ${esc(v.v)}</div>`).join('') +
      Object.entries(d.objects).map(([n, o]) => `<div class="obj" style="left:${Math.max(0, Math.min(100, o.x))}%;top:${Math.max(0, Math.min(100, o.y))}%">${ic[o.kind] || '⬜'}<small>${esc(n)}</small></div>`).join('') || '';
  }
  async function run() {
    const out = $s('#s-out'); out.textContent = 'Running…';
    try {
      await PyEngine.init(); PyEngine.py.runPython('import visionlib; visionlib.reset()');
      const r = await PyEngine.run(pyEd.get(), false); showResult(out, r); lastErr = r.error ? r.error + (r.eline ? ' (line ' + r.eline + ')' : '') : '';
      renderStage(JSON.parse(PyEngine.py.runPython('import json, visionlib; json.dumps(visionlib.game.dump())')));
    } catch (e) { lastErr = e.message; out.innerHTML = ''; const s = document.createElement('span'); s.className = 'e'; s.textContent = '⛔ ' + e.message; out.appendChild(s); }
  }
  function ask() {
    const i = $s('#s-q'), t = i.value.trim(), log = $s('#s-chat'); if (!t) return; i.value = '';
    let a; try { PyEngine.py.globals.set('QTEXT', t); a = PyEngine.py.runPython('import visionlib; visionlib.bot.ask(QTEXT)'); } catch (e) { a = 'Press Run first so the chatbot can load Python and your Teach blocks.'; }
    log.insertAdjacentHTML('beforeend', `<div class="u">You: ${esc(t)}</div><div class="a">Bot: ${esc(a)}</div>`); log.scrollTop = 1e9;
  }
  const download = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  function build() {
    const el = document.getElementById('studio');
    el.innerHTML = `<div class="bar"><select id="s-proj" aria-label="Project"></select><button id="s-new">New</button><button id="s-ren">Rename</button><button id="s-dup">Duplicate</button><button id="s-del">Delete</button>
    <button id="s-undo">↶ Undo</button><button id="s-redo">↷ Redo</button><select id="s-ex"><option value="">Load an example…</option>${Object.keys(EX).map(k => `<option>${k}</option>`).join('')}</select>
    <select id="s-mode"><option value="beginner">Beginner mode</option><option value="advanced">Advanced mode</option></select>
    <button id="s-py">Export .py</button><button id="s-exp">Export project</button><button id="s-imp">Import project</button><input type="file" id="s-file" accept=".json" hidden><button id="s-ai">✨ Vision AI</button><button id="s-run" class="pri">▶ Run</button></div>
    <div class="sgrid"><div id="blk"></div><div class="sright"><div><h4>Generated Python (updates as you build)</h4><div id="s-pyed"></div><div class="bar"><button id="s-apply">⇄ Apply Python to blocks</button></div><div class="hint" id="s-rep">Edit the Python, then apply it to turn it into blocks. Blocks always rewrite this text.</div></div>
    <div><h4 id="s-lh">Python function library</h4><input type="text" id="s-lq" placeholder="Search built-ins (name or description)"><div class="chat" id="s-lib" style="max-height:190px"></div></div>
    <div><h4>Output and errors</h4><pre class="console sm" id="s-out"></pre></div><div><h4>Game preview (press Run)</h4><div class="stage" id="stage"></div></div>
    <div><h4>Offline chatbot (press Run, then ask)</h4><div class="chat" id="s-chat"></div><div class="bar"><input type="text" id="s-q" placeholder="Ask a question"><button id="s-ask">Ask</button></div>
    <p class="hint">This chatbot only matches words you taught it. A generative AI model is a different system that writes new answers; it needs a server-side API connection (not included).</p></div></div></div>`;
  }
  // ---- Python -> AST -> blocks (two-way sync). Unsupported syntax is kept as exact source in generic blocks.
  const I = o => { const r = {}; Object.keys(o).forEach(k => { if (o[k]) r[k] = o[k]; }); return r; };
  function chain(list) { let head; for (let i = list.length - 1; i >= 0; i--) { const b = toBlock(list[i]); if (head) b.next = { block: head }; head = b; } return head ? { block: head } : undefined; }
  function toBlock(n) {
    switch (n.t) {
      case 'assign': return { type: 'py_assign', fields: { TARGET: n.target, VALUE: n.value } };
      case 'return': return { type: 'py_return', fields: { VALUE: n.value } };
      case 'if': return { type: 'py_if', fields: { COND: n.cond }, inputs: I({ BODY: chain(n.body), ELSE: chain(n.orelse) }) };
      case 'while': return { type: 'py_while', fields: { COND: n.cond }, inputs: I({ BODY: chain(n.body) }) };
      case 'for': return { type: 'py_for', fields: { TARGET: n.target, ITER: n.iter }, inputs: I({ BODY: chain(n.body) }) };
      case 'def': return { type: 'py_def', fields: { NAME: n.name, ARGS: n.args, RET: n.returns, DECOS: n.decos, ASYNC: n.async }, inputs: I({ BODY: chain(n.body) }) };
      case 'class': return { type: 'py_class', fields: { NAME: n.name, BASES: n.bases, DECOS: n.decos }, inputs: I({ BODY: chain(n.body) }) };
      default: return { type: 'py_raw', fields: { SRC: n.src } };
    }
  }
  const tally = (l, c = { s: 0, r: 0 }) => { l.forEach(n => { n.t === 'raw' ? c.r++ : c.s++; ['body', 'orelse'].forEach(k => n[k] && tally(n[k], c)); }); return c; };
  async function apply() {
    const rep = $s('#s-rep'), src = pyEd.get();
    let t; try { t = await PyEngine.toTree(src); } catch (e) { rep.textContent = '⛔ ' + e.message; return; }
    if (t.error) { rep.innerHTML = `<span class="bad">⛔ ${esc(t.error)}</span> Blocks were not changed.`; return; }
    const c = tally(t.body), first = chain(t.body); ws.clear();
    if (first) Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks: [first.block] } }, ws);
    const ok = await PyEngine.sameAst(src, pyEd.get());
    rep.innerHTML = `Converted: <b>${c.s}</b> statements as special blocks, <b>${c.r}</b> kept exactly as written in generic Python blocks (not converted). ` +
      (ok ? '<span class="ok">✔ Checked: the blocks regenerate the same Python syntax tree.</span>' : '<span class="bad">⚠ The regenerated code is not identical to what you typed. Check it before running.</span>') +
      (/#/.test(src) ? ' Comments outside generic blocks are not kept.' : '');
  }
  function renderLib() {
    const f = $s('#s-lq').value.toLowerCase(), list = BUILTINS.map((b, i) => [b, i]).filter(([b]) => (b[0] + ' ' + b[3]).toLowerCase().includes(f));
    $s('#s-lh').textContent = `Python function library (${list.length} of ${BUILTINS.length})`;
    $s('#s-lib').innerHTML = list.map(([b, i]) => `<div style="margin-bottom:8px"><b>${esc(b[0])}</b>(${esc(b[1])}) → ${esc(b[2])}<br>${esc(b[3])}<br><code>${esc(b[4])}</code> <button data-i="${i}">Add block</button></div>`).join('') || 'No match.';
  }
  function addCall(i) {
    const e = BUILTINS[i], m = e[4].match(/^([\w.]+)\((.*)\)$/);
    Blockly.serialization.blocks.append({ type: 'py_call', x: 30, y: 30, fields: { NAME: m ? m[1] : e[0], ARGS: m ? m[2] : '' } }, ws);
  }
  function init() {
    build(); pyEd = makeEditor($s('#s-pyed'), '', '190px');
    if (typeof Blockly === 'undefined') { $s('.sgrid').innerHTML = '<div class="err" style="display:block">Blockly could not load from the CDN. Check your internet connection and reload.</div>'; return; }
    defineBlocks();
    ws = Blockly.inject('blk', { toolbox: toolbox(), theme: Blockly.Themes.Classic, grid: { spacing: 24, length: 3, colour: '#2a2f47', snap: true }, zoom: { controls: true, wheel: true, startScale: .9 }, trashcan: true, move: { scrollbars: true } });
    ws.addChangeListener(e => { if (e.isUiEvent) return; gen(); save(); });
    $s('#s-ai').onclick = () => VisionAI.toggle(); $s('#s-apply').onclick = apply; $s('#s-lq').oninput = renderLib; renderLib(); $s('#s-lib').onclick = e => { if (e.target.dataset.i) addCall(+e.target.dataset.i); };
    $s('#s-run').onclick = run; $s('#s-ask').onclick = ask; $s('#s-q').onkeydown = e => { if (e.key === 'Enter') ask(); };
    $s('#s-undo').onclick = () => ws.undo(false); $s('#s-redo').onclick = () => ws.undo(true);
    $s('#s-mode').onchange = e => setMode(e.target.value);
    $s('#s-proj').onchange = e => open(e.target.value);
    $s('#s-new').onclick = () => { const n = prompt('Project name?', 'My project'); if (n) create(n); };
    $s('#s-ren').onclick = () => { const p = projects(), n = prompt('New name?', p[cur].name); if (n) { p[cur].name = n; putProjects(p); refreshList(); } };
    $s('#s-dup').onclick = () => { save(); const p = projects(), id = newId(); p[id] = JSON.parse(JSON.stringify(p[cur])); p[id].name += ' copy'; putProjects(p); open(id); };
    $s('#s-del').onclick = () => { if (!confirm('Delete this project?')) return; const p = projects(); delete p[cur]; putProjects(p); const ids = Object.keys(p); if (ids.length) open(ids[0]); else create('My project', EX['Game: level display']); };
    $s('#s-ex').onchange = e => { if (e.target.value) create(e.target.value, EX[e.target.value]); e.target.value = ''; };
    $s('#s-py').onclick = () => download('program.py', pyEd.get(), 'text/x-python');
    $s('#s-exp').onclick = () => { save(); const p = projects()[cur]; download(p.name.replace(/\W+/g, '_') + '.pvproj.json', JSON.stringify({ format: 'python-vision-project', version: 1, name: p.name, mode: p.mode, workspace: p.data, python: code }, null, 2), 'application/json'); };
    $s('#s-imp').onclick = () => $s('#s-file').click();
    $s('#s-file').onchange = async e => { try { const j = JSON.parse(await e.target.files[0].text()); if (j.format !== 'python-vision-project') throw new Error('Not a Python Vision project file.'); mode = j.mode || 'beginner'; create(j.name || 'Imported', null, j.workspace); setMode(mode, true); } catch (x) { alert('Import failed: ' + x.message); } e.target.value = ''; };
    const ids = Object.keys(projects()), last = (() => { try { return localStorage.getItem(CUR); } catch (e) { return null; } })();
    if (ids.length) open(ids.includes(last) ? last : ids[0]); else create('My first game', EX['Game: level display']);
  }
  return { api: { ws: () => ws, code: () => pyEd.get(), lastError: () => lastErr, run }, show() { if (!ws && !document.querySelector('#studio .sgrid')) init(); else if (!ws && typeof Blockly !== 'undefined') init(); if (ws) setTimeout(() => Blockly.svgResize(ws), 50); } };
})();
