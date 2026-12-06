// VISION AI. Part 1 (pure, unit-tested in Node): offline assistant, action validation. Part 2 (browser): chat drawer + safe workspace editing.
const VisionAIPure = (() => {
  const OPS = ['create_block', 'update_block', 'connect_blocks', 'delete_block', 'create_variable', 'create_function', 'generate_python', 'inspect_workspace', 'run_program', 'inspect_errors'];
  const ALLOWED = ['game_add_display', 'game_change_display', 'game_add_object', 'game_move', 'game_remove', 'ai_teach', 'py_assign', 'py_if', 'py_while', 'py_for', 'py_def', 'py_class', 'py_return', 'py_call', 'py_callv', 'py_raw', 'py_try', 'py_import', 'py_expr', 'text', 'math_number', 'math_arithmetic', 'logic_compare', 'logic_boolean', 'text_print', 'variables_set', 'variables_get', 'controls_if', 'controls_repeat_ext', 'controls_whileUntil', 'controls_for'];
  const IDENT = /^[A-Za-z_]\w*$/, cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  function validate(actions, catalog, knownIds = []) {
    const errs = [], refs = new Set(); if (!Array.isArray(actions)) return ['The AI did not send a list of actions.']; if (actions.length > 60) errs.push('Too many actions (maximum 60).');
    const known = r => typeof r === 'string' && (refs.has(r) || knownIds.includes(r));
    actions.forEach((a, i) => {
      const w = 'Action ' + (i + 1) + ': '; if (!a || !OPS.includes(a.op)) { errs.push(w + 'unknown operation "' + (a && a.op) + '".'); return; }
      if (a.op === 'create_block') {
        if (!ALLOWED.includes(a.type) || !catalog[a.type]) errs.push(w + 'block type "' + a.type + '" is not allowed.');
        else Object.keys(a.fields || {}).forEach(f => { if (!catalog[a.type].fields.includes(f)) errs.push(w + a.type + ' has no field "' + f + '".'); });
      }
      if (a.op === 'create_block' || a.op === 'create_function') { if (a.op === 'create_function' && !IDENT.test(a.name || '')) errs.push(w + 'bad function name.'); if (a.ref) { if (refs.has(a.ref) || knownIds.includes(a.ref)) errs.push(w + 'duplicate ref "' + a.ref + '".'); refs.add(a.ref); } }
      if ((a.op === 'update_block' || a.op === 'delete_block') && !known(a.id)) errs.push(w + 'unknown block "' + a.id + '".');
      if (a.op === 'connect_blocks') { if (!known(a.parent)) errs.push(w + 'unknown parent "' + a.parent + '".'); if (!known(a.child)) errs.push(w + 'unknown child "' + a.child + '".'); if (!a.input) errs.push(w + 'missing input name.'); }
      if (a.op === 'create_variable' && !IDENT.test(a.name || '')) errs.push(w + 'bad variable name.');
    });
    return errs;
  }
  const describe = a => ({ create_block: () => 'Create block ' + a.type + ' ' + JSON.stringify(a.fields || {}), update_block: () => 'Change block ' + a.id + ' ' + JSON.stringify(a.fields || {}), connect_blocks: () => 'Connect ' + a.child + ' to ' + a.parent + ' (' + a.input + ')',
    delete_block: () => 'Delete block ' + a.id, create_variable: () => 'Create variable ' + a.name, create_function: () => 'Create function ' + a.name + '(' + (a.params || '') + ')', generate_python: () => 'Generate Python', inspect_workspace: () => 'Look at the workspace', run_program: () => 'Run the program', inspect_errors: () => 'Look at errors' }[a.op] || (() => a.op))();
  const chain = list => { const out = []; list.forEach((b, i) => { out.push({ op: 'create_block', ref: 'n' + i, type: b.type, fields: b.fields }); if (i) out.push({ op: 'connect_blocks', parent: 'n' + (i - 1), child: 'n' + i, input: 'next' }); }); return out; };
  const DEFAULT_XY = { player: [20, 60], enemy: [80, 60], coin: [50, 30], obstacle: [50, 80] };
  function planOffline(text) {
    // Keep supplied Python intact in a generic block; this preserves the full Python grammar.
    const snippet = text.match(/(?:add|insert|put|use)\s+(?:this\s+)?(?:python\s+)?code\s*:\s*([\s\S]+)/i);
    if (snippet && snippet[1].trim()) {
      const src = snippet[1].trim();
      return { actions: chain([{ type: 'py_raw', fields: { SRC: src } }]),
        summary: 'Adds your exact Python code as a generic block. Review it before running.' };
    }
    const blocks = [], notes = [], corners = ['top-left', 'top-right', 'bottom-left', 'bottom-right'], used = [];
    text.split(/,|;|\.|\band\b|\bthen\b/i).map(s => s.trim()).filter(Boolean).forEach(orig => {
      const cl = orig.toLowerCase(); let m;
      const word = /\b(variable|storage box|function|print|teach)\b/.test(cl) ? null : cl.match(/\b(score|level|health|lives|coins|timer|points)\b/), pos = cl.match(/(top|bottom)[\s-]*(left|right)/), num = cl.match(/-?\d+/);
      if (word && /\b(increase|raise|decrease|reduce|gain|lose|level up)\b/.test(cl)) { const by = (num ? +num[0] : 1) * (/decrease|reduce|lose/.test(cl) ? -1 : 1); blocks.push({ type: 'game_change_display', fields: { NAME: cap(word[1]), BY: by } }); notes.push('changes ' + cap(word[1]) + ' by ' + by); }
      else if (word && (pos || /display|show|counter|create|add|make|with|have/.test(cl))) {
        const p = pos ? pos[1] + '-' + pos[2] : corners.find(c => !used.includes(c)) || 'top-left'; used.push(p); const st = cl.match(/(?:start(?:ing)?(?: at| from| with)?|from|value of)\s*(-?\d+)/);
        const v = st ? +st[1] : (word[1] === 'level' ? 1 : word[1] === 'health' ? 100 : 0); blocks.push({ type: 'game_add_display', fields: { NAME: cap(word[1]), POS: p, VALUE: v } }); notes.push('shows ' + cap(word[1]) + ' ' + v + ' at ' + p.replace('-', ' '));
      } else if ((m = cl.match(/\b(player|enemy|coin|obstacle)s?\b/)) && /create|add|make|spawn|place|with|have/.test(cl)) { const xy = DEFAULT_XY[m[1]]; blocks.push({ type: 'game_add_object', fields: { KIND: m[1], NAME: cap(m[1]), X: xy[0], Y: xy[1] } }); notes.push('adds a ' + m[1]); }
      else if ((m = orig.match(/(?:variable|storage box)\s+(?:called|named)?\s*([A-Za-z_]\w*)\s*(?:=|to|with value|equal to|as)\s*(.+)/i))) { let v = m[2].trim().replace(/^["']|["']$/g, ''); if (!/^-?\d+(\.\d+)?$|^(True|False)$/.test(v)) v = JSON.stringify(v); blocks.push({ type: 'py_assign', fields: { TARGET: m[1], VALUE: v } }); notes.push('stores ' + v + ' in ' + m[1]); }
      else if ((m = orig.match(/function\s+(?:called|named)?\s*([A-Za-z_]\w*)(?:.*?(?:parameters?|inputs?|arguments?)\s+([\w ]+))?/i))) { blocks.push({ type: 'py_def', fields: { NAME: m[1], ARGS: (m[2] || '').trim().split(/\s+/).filter(Boolean).join(', ') } }); notes.push('creates the function ' + m[1]); }
      else if ((m = cl.match(/(?:repeat|loop)\s+(\d+)\s+times/))) { blocks.push({ type: 'py_for', fields: { TARGET: 'i', ITER: 'range(' + m[1] + ')' } }); notes.push('repeats ' + m[1] + ' times'); }
      else if ((m = orig.match(/(?:print|say|show the message)\s+["']?(.+?)["']?$/i))) { blocks.push({ type: 'py_call', fields: { NAME: 'print', ARGS: JSON.stringify(m[1]) } }); notes.push('prints ' + m[1]); }
      else if ((m = cl.match(/(?:move|shift)\s+(player|enemy|coin|obstacle|hero)\s+(?:by\s+)?(?:x\s*)?(-?\d+)(?:\s*(?:,|and|)\s*y\s*(-?\d+))?/))) {
        const name = m[1] === 'hero' ? 'Hero' : cap(m[1]);
        blocks.push({ type: 'game_move', fields: { NAME: name, DX: Number(m[2]), DY: Number(m[3] || 0) } }); notes.push('moves ' + name);
      }
      else if ((m = cl.match(/(?:remove|delete)\s+(?:the\s+)?(player|enemy|coin|obstacle|hero)\b/))) {
        const name = m[1] === 'hero' ? 'Hero' : cap(m[1]);
        blocks.push({ type: 'game_remove', fields: { NAME: name } }); notes.push('removes ' + name);
      }
      else if ((m = orig.match(/teach.*?(?:about|when asked|when)\s+(.+?)\s+(?:answer|say|reply)\s+(.+)/i))) { blocks.push({ type: 'ai_teach', fields: { KEYS: m[1], ANS: m[2] } }); notes.push('teaches the chatbot'); }
    });
    return blocks.length ? { actions: chain(blocks), summary: 'This ' + (blocks.length > 1 ? 'adds ' + blocks.length + ' blocks that run in order. It ' : 'adds a block that ') + notes.join('; ') + '.' } : null;
  }
  const ERR = [[/NameError.*'(\w+)'/, m => `Python does not know the name "${m[1]}" yet. A name must be created (stored in a "storage box") before you use it. Check the spelling too.`],
    [/No display named '?([^'.]+)'?/, m => `You changed a display called "${m[1]}", but it was never added. Add it first with "Add a display".`], [/No object named '?([^'.]+)'?/, m => `The game has no object called "${m[1]}". Create it first.`],
    [/SyntaxError/, () => 'Python could not read your code. Look for a missing bracket, quote or colon (:) near the line shown.'], [/IndentationError/, () => 'The spaces at the start of a line are wrong. Lines inside an if, loop or function must be pushed in by the same amount.'],
    [/ZeroDivisionError/, () => 'You divided by zero, which is impossible. Check the number you divide by.'], [/IndexError/, () => 'You asked for a list position that does not exist. Lists start at 0 and the last position is length minus 1.'],
    [/KeyError/, () => 'You asked a dictionary for a key it does not have. Check the spelling of the key.'], [/TypeError/, () => 'You mixed things that do not fit together, such as adding text to a number. Convert with str() or int().'],
    [/ValueError/, () => 'The value has the right type but a wrong content, for example int("abc").'], [/AttributeError/, () => 'The thing you used does not have that feature (attribute or method). Check the spelling.'],
    [/ImportError|ModuleNotFoundError/, () => 'Python cannot find that module. Check the name; some modules do not work in the browser.']];
  function explainError(err, ctx) {
    if (!err) return { text: 'There is no error right now. Run your program first; if it fails I will explain why.' };
    const hit = ERR.find(([re]) => re.test(err)), text = 'The error says: ' + err + '\n\n' + (hit ? hit[1](err.match(hit[0])) : 'I do not have a built-in explanation for this error. The last part of the message names the problem; the line number shows where.');
    const top = ctx && ctx.topIds && ctx.topIds[0]; let m;
    if ((m = err.match(/NameError.*'(\w+)'/)) && top) return { text: text + '\n\nI can create the storage box "' + m[1] + '" at the start of your program (set to 0). Check the preview, then apply.', summary: 'Creates ' + m[1] + ' = 0 before everything else.', actions: [{ op: 'create_block', ref: 'fix', type: 'py_assign', fields: { TARGET: m[1], VALUE: '0' } }, { op: 'connect_blocks', parent: 'fix', child: top, input: 'next' }] };
    if ((m = err.match(/No display named '?([^'.]+)'?/)) && top) return { text: text + '\n\nI can add the display at the start of your program.', summary: 'Adds the display "' + m[1] + '" at the start.', actions: [{ op: 'create_block', ref: 'fix', type: 'game_add_display', fields: { NAME: m[1], POS: 'top-left', VALUE: 0 } }, { op: 'connect_blocks', parent: 'fix', child: top, input: 'next' }] };
    return { text: text + '\n\nThe offline assistant can only fix some errors automatically. Real AI can propose a fix for other cases.' };
  }
  const LINE = [[/^#/, 'A comment. Python ignores it.'], [/^(\w+)\s*=\s*(.+)/, m => `Stores ${m[2]} in a storage box called ${m[1]}.`], [/^(\w+)\s*([+\-*/]=)\s*(.+)/, m => `Changes ${m[1]} using ${m[2]} ${m[3]}.`],
    [/^if\s+(.+):/, m => `Checks: ${m[1]}? If True, the indented lines run.`], [/^elif\s+(.+):/, m => `Otherwise checks: ${m[1]}?`], [/^else:/, () => 'If nothing above was True, these lines run.'],
    [/^for\s+(\w+)\s+in\s+(.+):/, m => `Repeats the indented lines once for each item of ${m[2]}; ${m[1]} is the current item.`], [/^while\s+(.+):/, m => `Repeats the indented lines while ${m[1]} is True.`],
    [/^def\s+(\w+)\((.*)\)/, m => `Creates a function called ${m[1]}${m[2] ? ' that takes ' + m[2] : ''}. It runs only when called.`], [/^class\s+(\w+)/, m => `Creates a blueprint (class) called ${m[1]} for making objects.`],
    [/^return\b\s*(.*)/, m => `Gives ${m[1] || 'nothing'} back to whoever called the function and stops it.`], [/^print\((.*)\)/, m => `Shows ${m[1]} on the screen.`], [/^(?:import|from)\s+(\S+)/, m => `Brings in tools from ${m[1]}.`],
    [/^try:/, () => 'Tries the indented lines; if an error happens, except runs instead.'], [/^except/, () => 'Runs only if an error happened in the try part.'], [/^game\.add_display\((.*)\)/, m => `Adds a display on the game screen: ${m[1]}.`], [/^game\.change\((.*)\)/, m => `Changes a display number: ${m[1]}.`]];
  function explainCode(code) {
    const rows = code.split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => l.trim()); if (!rows.length) return 'There is no code yet.';
    return rows.map(([n, l]) => { const t = l.trim(), h = LINE.find(([re]) => re.test(t)); return n + '. ' + t + '\n    → ' + (h ? (typeof h[1] === 'function' ? h[1](t.match(h[0])) : h[1]) : 'Runs this Python statement.'); }).join('\n');
  }
  function lookup(q) {
    const w = q.toLowerCase().match(/[a-z_]+/g) || [], stop = ['explain', 'what', 'does', 'how', 'the', 'is', 'a', 'an', 'me', 'tell', 'about', 'work', 'works', 'in', 'python', 'do', 'to', 'use', 'of', 'teach', 'mean', 'means', 'meaning'];
    const keys = w.filter(x => !stop.includes(x)), b = typeof BUILTINS !== 'undefined' && BUILTINS.find(e => keys.includes(e[0]));
    if (b) return `${b[0]}(${b[1]}) gives back: ${b[2]}.\n${b[3]}\nExample: ${b[4]}`;
    const les = typeof LESSONS !== 'undefined' && LESSONS.find(l => keys.some(k => k.length > 2 && (l.t.toLowerCase().includes(k) || l.t.toLowerCase().includes(k.replace(/s$/, '')) || (k === 'loop' && l.t === 'Loops'))));
    return les ? `${les.t}\n${les.ex}\nReal-world analogy: ${les.an}\nExample:\n${les.code}` : null;
  }
  return { OPS, ALLOWED, validate, describe, planOffline, explainError, explainCode, lookup, chain };
})();

const VisionAI = typeof document === 'undefined' ? null : (() => {
  const P = VisionAIPure, A = () => Studio.api;
  let el, real = null, pending = null, undo = [], origin = null, catalog = null;
  const KEY = 'pv_ai_convs'; let convs = [], cur = null;
  const loadC = () => { try { convs = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { convs = []; } if (!convs.length) newConv(); cur = convs[convs.length - 1]; };
  const saveC = () => { try { localStorage.setItem(KEY, JSON.stringify(convs.slice(-20))); } catch (e) { } };
  function newConv() { convs.push({ id: Date.now(), title: 'Chat ' + (convs.length + 1), msgs: [] }); cur = convs[convs.length - 1]; saveC(); }
  const $ = s => el.querySelector(s);
  function bubble(role, text, tag) { const d = document.createElement('div'); d.className = 'm ' + role; d.innerHTML = (tag ? `<small>${esc(tag)}</small>` : '') + esc(text).replace(/\n/g, '<br>'); $('#ai-log').appendChild(d); $('#ai-log').scrollTop = 1e9; }
  function render() { $('#ai-log').innerHTML = ''; cur.msgs.forEach(m => bubble(m.role, m.text, m.tag)); if (!cur.msgs.length) bubble('a', 'Hi! Ask me to build something ("create a game with a score at the top right and a level display at the top left"), explain code, or fix an error.', 'Vision AI'); $('#ai-conv').innerHTML = convs.map(c => `<option value="${c.id}" ${c === cur ? 'selected' : ''}>${esc(c.title)}</option>`).join(''); }
  function say(role, text, tag) { cur.msgs.push({ role, text, tag }); saveC(); bubble(role, text, tag); }
  async function status() {
    try { const r = await fetch('/api/status'); real = r.ok ? await r.json() : null; } catch (e) { real = null; }
    const on = real && real.configured; $('#ai-mode').className = 'pill ' + (on ? 'ok' : ''); $('#ai-mode').textContent = on ? 'Online AI · ' + real.provider + ' / ' + real.model + ' · offline fallback ready' : 'Hybrid mode · offline assistant ready';
    return on;
  }
  function getCatalog() {
    if (catalog) return catalog; const h = new Blockly.Workspace(); catalog = {};
    P.ALLOWED.forEach(t => { const b = h.newBlock(t); catalog[t] = { fields: [], inputs: [], statement: !!b.previousConnection, value: !!b.outputConnection }; b.inputList.forEach(i => { if (i.name) catalog[t].inputs.push(i.name + (i.type === 3 ? ':statement' : ':value')); i.fieldRow.forEach(f => { if (f.name) catalog[t].fields.push(f.name); }); }); b.dispose(); }); h.dispose(); return catalog;
  }
  function context() {
    const ws = A().ws(); return { python: A().code(), lastError: A().lastError(), blocks: JSON.stringify(Blockly.serialization.workspaces.save(ws)).slice(0, 9000), variables: ws.getAllVariables().map(v => v.name), topIds: ws.getTopBlocks(true).map(b => b.id), catalog: getCatalog() };
  }
  // Apply actions to a headless copy of the workspace. Nothing touches the real workspace until the user approves.
  function dryRun(actions) {
    const ws = A().ws(), cat = getCatalog(), known = ws.getAllBlocks(false).map(b => b.id), errs = P.validate(actions, cat, known); if (errs.length) return { errors: errs };
    const h = new Blockly.Workspace(), refs = {}; let run = false;
    try {
      Blockly.serialization.workspaces.load(Blockly.serialization.workspaces.save(ws), h);
      let y = Math.max(0, ...h.getTopBlocks().map(b => b.getRelativeToSurfaceXY().y)) + 200;
      const get = r => refs[r] || h.getBlockById(r) || (() => { throw new Error('Unknown block ' + r); })();
      const setFields = (b, f) => Object.entries(f || {}).forEach(([k, v]) => { const fld = b.getField(k); if (!fld) throw new Error(b.type + ' has no field ' + k); if (fld instanceof Blockly.FieldVariable) v = (h.getVariable(String(v)) || h.createVariable(String(v))).getId(); b.setFieldValue(String(v), k); });
      for (const a of actions) {
        if (a.op === 'create_block' || a.op === 'create_function') {
          const b = h.newBlock(a.op === 'create_function' ? 'py_def' : a.type); if (a.op === 'create_function') setFields(b, { NAME: a.name, ARGS: a.params || '', RET: a.returns || '' }); else setFields(b, a.fields);
          b.moveBy(30, y); if (b.previousConnection || b.nextConnection) y += 160; if (a.ref) refs[a.ref] = b;
        } else if (a.op === 'update_block') setFields(get(a.id), a.fields);
        else if (a.op === 'delete_block') get(a.id).dispose(true);
        else if (a.op === 'create_variable') h.createVariable(a.name);
        else if (a.op === 'connect_blocks') {
          const p = get(a.parent), c = get(a.child);
          if (a.input === 'next') { if (!c.previousConnection) throw new Error('Block ' + c.type + ' cannot follow another block.'); const xy = c.getRelativeToSurfaceXY(); if (!c.getParent() && p.previousConnection && !p.getParent()) p.moveBy(xy.x, xy.y - 40); if (!p.nextConnection) throw new Error(p.type + ' cannot have a next block.'); p.nextConnection.connect(c.previousConnection); }
          else { const inp = p.getInput(a.input); if (!inp || !inp.connection) throw new Error(p.type + ' has no input ' + a.input); const cc = c.outputConnection || c.previousConnection; if (!cc || !inp.connection.checkType(cc)) throw new Error('Block ' + c.type + ' does not fit into ' + p.type + '.' + a.input); inp.connection.connect(cc); }
          if (!p.rendered && !c.getParent() && !p.getParent() && false) { /* positions are tidied on load */ }
        } else if (a.op === 'run_program') run = true;
      }
      const state = Blockly.serialization.workspaces.save(h), code = Blockly.Python.workspaceToCode(h); h.dispose(); return { state, code, run };
    } catch (e) { h.dispose(); return { errors: ['Could not apply: ' + e.message] }; }
  }
  function propose(summary, actions) {
    const r = dryRun(actions); if (r.errors) { say('err', 'I cannot apply this plan safely:\n' + r.errors.join('\n'), 'Blocked by validation'); return; }
    pending = r; const box = $('#ai-prop'); box.hidden = false;
    box.innerHTML = `<b>Proposed changes (nothing is changed yet)</b><p>${esc(summary || '')}</p><ul>${actions.map(a => '<li>' + esc(P.describe(a)) + '</li>').join('')}</ul><b>Python after the change</b><pre class="code">${esc(r.code || '(empty)')}</pre><div class="bar"><button class="pri" id="ai-ok">Apply changes</button><button id="ai-no">Cancel</button></div>`;
    $('#ai-ok').onclick = apply; $('#ai-no').onclick = () => { pending = null; box.hidden = true; say('a', 'Okay, I cancelled that. Your project was not changed.', 'Vision AI'); };
  }
  function apply() {
    const ws = A().ws(), before = Blockly.serialization.workspaces.save(ws); if (!origin) origin = before; undo.push(before);
    Blockly.serialization.workspaces.load(pending.state, ws); const run = pending.run; pending = null; $('#ai-prop').hidden = true; $('#ai-undo').disabled = $('#ai-orig').disabled = false;
    say('a', 'Done. The blocks are in your workspace. You can undo this change with the Undo AI change button.', 'Vision AI'); if (run) A().run();
  }
  function offline(text) {
    const ctx = context(), t = text.trim();
    if (/\b(fix|error|wrong|broken|not working|doesn'?t work|bug)\b/i.test(t)) return explainError(ctx);
    if (!/^(explain|what|how|why|tell|teach me)\b/i.test(t)) { const p = P.planOffline(t); if (p) return { text: 'Here is what I plan to do. ' + p.summary + ' Check the preview below.', ...p }; }
    if (/(my code|this code|line by line|explain code|explain my program|my project|my program)/i.test(t)) return { text: P.explainCode(ctx.python) };
    const l = P.lookup(t); if (l) return { text: l };
    return { text: 'The offline assistant understands simple requests like:\n• create a game with a score at the top right and a level display at the top left\n• create a variable called score with value 100\n• create a function called greet\n• add a player and an enemy\n• repeat 5 times\n• explain loops / explain len / explain my code line by line\n• fix my error\nFor anything more open-ended, connect a real AI model (see README).' };
  }
  const explainError = ctx => P.explainError(ctx.lastError, ctx);
  async function send(text) {
    text = (text || '').trim(); if (!text) return; $('#ai-in').value = ''; say('user', text); const btn = $('#ai-send'); btn.disabled = true; const th = document.createElement('div'); th.className = 'm a'; th.textContent = 'Thinking…'; $('#ai-log').appendChild(th);
    try {
      const on = await status(); let res;
      if (on) {
        const r = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: cur.msgs.filter(m => m.role !== 'err').map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text })), context: context() }) });
        const d = await r.json(); if (!r.ok || d.error) throw new Error(d.error || 'AI request failed.'); res = { text: d.text, summary: d.edit && d.edit.summary, actions: d.edit && d.edit.actions, tag: 'Online AI · ' + d.model };
      } else res = { ...offline(text), tag: 'Offline assistant · rule-based' };
      th.remove(); say('a', res.text || res.summary || '(no text)', res.tag); if (res.actions && res.actions.length) propose(res.summary, res.actions);
    } catch (e) {
      // Hybrid mode: a failed/misconfigured/unreachable model must not leave the user stranded.
      th.remove();
      try {
        const fallback = offline(text);
        say('a', (fallback.text || 'I could not reach the online model, so I switched to the offline assistant.') +
          '\\n\\nOnline AI unavailable: ' + e.message + '\\nI used the offline assistant instead.', 'Offline fallback · rule-based');
        if (fallback.actions && fallback.actions.length) propose(fallback.summary, fallback.actions);
      } catch (fallbackError) {
        say('err', 'Online AI failed: ' + e.message + '\\nOffline fallback also failed: ' + fallbackError.message, 'AI error');
      }
    }
    finally { btn.disabled = false; }
  }
  function build() {
    el = document.createElement('div'); el.id = 'ai'; el.hidden = true;
    el.innerHTML = `<div class="aihead"><b>✨ Vision AI</b><button id="ai-x" aria-label="Close">✕</button></div><div id="ai-mode" class="pill">…</div>
    <div class="bar"><select id="ai-conv"></select><button id="ai-new">New conversation</button><button id="ai-clr">Clear</button></div>
    <div id="ai-log" class="chat"></div><div id="ai-prop" class="card" hidden></div>
    <div class="bar"><button id="ai-undo" disabled>Undo AI change</button><button id="ai-orig" disabled>Restore original</button><button id="ai-fix">Fix my error</button><button id="ai-exp">Explain my code</button></div>
    <div class="bar"><input type="text" id="ai-in" placeholder="Tell me what to build or ask a question"><button id="ai-send" class="pri">Send</button></div>`;
    document.body.appendChild(el); loadC(); render();
    $('#ai-x').onclick = () => { el.hidden = true; }; $('#ai-send').onclick = () => send($('#ai-in').value); $('#ai-in').onkeydown = e => { if (e.key === 'Enter') send(e.target.value); };
    $('#ai-new').onclick = () => { newConv(); render(); }; $('#ai-clr').onclick = () => { cur.msgs = []; saveC(); render(); };
    $('#ai-conv').onchange = e => { cur = convs.find(c => String(c.id) === e.target.value); render(); };
    $('#ai-fix').onclick = () => send('Fix my error'); $('#ai-exp').onclick = () => send('Explain my code line by line');
    $('#ai-undo').onclick = () => { const s = undo.pop(); if (s) { Blockly.serialization.workspaces.load(s, A().ws()); say('a', 'Undone. Your previous blocks are back.', 'Vision AI'); } $('#ai-undo').disabled = !undo.length; };
    $('#ai-orig').onclick = () => { if (origin) { Blockly.serialization.workspaces.load(origin, A().ws()); undo = []; origin = null; $('#ai-undo').disabled = $('#ai-orig').disabled = true; say('a', 'Restored your workspace from before the first AI change.', 'Vision AI'); } };
  }
  return { toggle() { if (!el) build(); el.hidden = !el.hidden; if (!el.hidden) status(); } };
})();
