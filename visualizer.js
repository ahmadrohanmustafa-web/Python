// Step-by-step execution viewer. Replays the real trace produced by python-engine.js.
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function createViz(root) {
  root.innerHTML = `<div class="err" data-r="err"></div>
  <div class="vctl"><button data-a="restart" title="Restart">⏮ Restart</button><button data-a="back">◀ Back</button>
  <button data-a="play" class="pri">▶ Play</button><button data-a="fwd">Step ▶</button>
  <label>Speed <input type="range" data-a="speed" min="1" max="10" value="5"></label>
  <input type="range" data-a="seek" min="0" max="0" value="0" aria-label="Step"><span data-r="count" class="hint"></span></div>
  <div class="vgrid"><div><div class="panel"><h4>Code (yellow edge = next line, purple = previous)</h4><div data-r="code" class="codeview"></div></div>
  <div class="panel"><h4>Console output so far</h4><pre data-r="out" class="console sm"></pre></div></div>
  <div><div class="panel expl" data-r="expl">Press Visualize to start.</div><div class="panel" data-r="flowp"><h4>Flow</h4><div data-r="flow"></div></div>
  <div class="panel"><h4>Memory: variables</h4><div data-r="mem" class="mem"></div></div>
  <div class="panel"><h4>Call stack</h4><div data-r="stack" class="stack"></div></div></div></div>`;
  const $ = k => root.querySelector(`[data-r=${k}]`), A = k => root.querySelector(`[data-a=${k}]`);
  let S = { steps: [], i: 0, lines: [], res: null, visits: [], timer: null };

  const stop = () => { clearInterval(S.timer); S.timer = null; A('play').textContent = '▶ Play'; };
  const play = () => {
    if (S.timer) return stop();
    if (S.i >= S.steps.length - 1) go(0);
    A('play').textContent = '⏸ Pause';
    S.timer = setInterval(() => { if (S.i >= S.steps.length - 1) stop(); else go(S.i + 1); }, 1150 - A('speed').value * 100);
  };
  A('play').onclick = play; A('fwd').onclick = () => { stop(); go(S.i + 1); }; A('back').onclick = () => { stop(); go(S.i - 1); };
  A('restart').onclick = () => { stop(); go(0); }; A('seek').oninput = e => { stop(); go(+e.target.value); };
  A('speed').onchange = () => { if (S.timer) { stop(); play(); } };

  function explain(s, p, n) {
    const t = (S.lines[s.l - 1] || '').trim(), c = '<code>' + esc(t) + '</code>';
    if (s.e === 'call') return `📞 A function is being <b>called</b>: <code>${esc(s.st[s.st.length - 1])}</code>. Python creates a new frame on the call stack and stores the arguments as local variables.`;
    if (s.e === 'return') return `↩ <b>Returning</b> from <code>${esc(s.st[s.st.length - 1])}</code>` + (s.r && s.r !== 'None' ? ` with value <code>${esc(s.r)}</code>.` : '. Nothing (None) is returned.') + ' The frame is removed from the stack.';
    let m;
    if (/^(if|elif|while)\b/.test(t)) { const r = branch(s, n); return `❓ Python checks the condition ${c}.` + (r === null ? '' : r ? ' It is <b class="ok">True</b>, so the indented block runs.' : ' It is <b class="bad">False</b>, so the block is skipped.'); }
    if ((m = t.match(/^for\s+(.+?)\s+in\b/))) { const v = S.visits[S.i]; return `🔁 <b>for loop</b>, check number ${v.k} of ${v.of}. Python takes the next item from the sequence and stores it in <code>${esc(m[1])}</code>` + (v.k === v.of ? ' — but there are no items left, so the loop ends.' : '.'); }
    if (/^def\b/.test(t)) return `🧩 Defining a function: ${c}. Python only remembers it now; the code inside runs when the function is called.`;
    if (/^class\b/.test(t)) return `🏷 Defining a class: ${c}. It becomes a blueprint for making objects.`;
    if (/^return\b/.test(t)) return `↩ ${c} — the function hands a value back to whoever called it.`;
    if (/^print\b/.test(t)) return `🖨 ${c} — sends text to the console.`;
    if (/^(try|except|finally|with|import|from)\b/.test(t)) return `⚙ Running ${c}.`;
    if ((m = t.match(/^([A-Za-z_]\w*(?:\.\w+|\[.+?\])?)\s*([-+*/%]|\/\/|\*\*)?=[^=]/))) {
      const base = m[1].split(/[.\[]/)[0], known = p && p.st.join() === s.st.join() && base in p.v;
      return `📦 ${c} — ${m[2] ? 'updates' : (known ? 'updates' : 'creates or updates')} <code>${esc(m[1])}</code>. Python evaluates the right-hand side first, then stores the result. Step forward to see the new value.`;
    }
    return `▶ Running ${c}.`;
  }
  // Did a condition line take its True branch? Look at the next executed line.
  function branch(s, n) { return n && n.e === 'line' && n.st.join() === s.st.join() ? n.l > s.l : (n ? n.l > s.l : null); }

  function flow(s, n) {
    const t = (S.lines[s.l - 1] || '').trim(), fp = root.querySelector('[data-r=flowp]');
    let h = '';
    if (/^(if|elif|while)\b/.test(t)) {
      const r = branch(s, n), cond = t.replace(/^(if|elif|while)\s+/, '').replace(/:$/, '');
      h = `<div class="dia"><div class="d-cond">${esc(cond)} ?</div><div class="br"><div class="${r === true ? 'taken' : ''}">True → run block</div><div class="${r === false ? 'taken' : ''}">False → skip / else</div></div></div>`;
    } else if (/^for\b/.test(t)) {
      const v = S.visits[S.i], m = t.match(/^for\s+(.+?)\s+in\b/), nx = n && n.v[m[1].trim()];
      h = `<div>Check ${v.k} of ${v.of}` + (nx ? ` · <code>${esc(m[1])}</code> becomes <b>${esc(nx[1])}</b>` : '') + `</div><div class="progress"><i style="width:${Math.round(v.k / v.of * 100)}%"></i></div>`;
    } else if (s.e === 'call' || s.e === 'return' || /^def\b/.test(t) || s.st.length > 1) {
      const a = s.e === 'call' ? 1 : s.e === 'return' ? 3 : /^def\b/.test(t) ? 0 : 2, names = ['Define', 'Call + parameters', 'Run body', 'Return value'];
      h = `<div class="chain">${names.map((x, i) => `<span class="${i === a ? 'act' : ''}">${x}</span>`).join('')}</div>` +
        (s.e === 'call' ? `<p class="hint">Parameters: ${Object.entries(s.v).map(([k, v]) => `<code>${esc(k)} = ${esc(v[1])}</code>`).join(', ') || 'none'}</p>` : '') +
        (s.e === 'return' ? `<p class="hint">Returned: <code>${esc(s.r)}</code></p>` : '');
    }
    fp.style.display = h ? '' : 'none'; $('flow').innerHTML = h;
  }

  function render() {
    const s = S.steps[S.i], p = S.steps[S.i - 1], n = S.steps[S.i + 1], last = S.i === S.steps.length - 1;
    [...$('code').children].forEach((d, i) => {
      const l = i + 1; d.className = (l === s.l ? 'cur ' : '') + (p && l === p.l && l !== s.l ? 'prev ' : '') + (n && l === n.l && l !== s.l ? 'nxt ' : '') + (last && S.res.eline === l ? 'errl' : '');
    });
    const cur = $('code').querySelector('.cur'); if (cur) cur.scrollIntoView({ block: 'nearest' });
    const same = p && p.st.join() === s.st.join();
    $('mem').innerHTML = Object.entries(s.v).map(([k, [ty, v]]) => {
      const c = (!same && s.e === 'call') || (same && !(k in p.v)) ? 'new' : (same && p.v[k][1] !== v ? 'chg' : '');
      return `<div class="box ${c}"><div class="nm">${esc(k)}</div><div class="val">${esc(v)}</div><div class="ty">${esc(ty)}</div></div>`;
    }).join('') || '<span class="hint">No variables yet.</span>';
    $('stack').innerHTML = s.st.map((f, i) => `<div class="frame ${i === s.st.length - 1 ? 'top' : ''}">${esc(f === '<module>' ? 'main program' : f + '()')}</div>`).join('');
    let ex = explain(s, p, n);
    if (last && S.res.error) ex += `<br><b class="bad">⛔ Then the program stops with an error: ${esc(S.res.error)}</b>`;
    else if (last) ex += '<br><b class="ok">✔ Program finished.</b>';
    $('expl').innerHTML = ex; flow(s, n);
    $('out').textContent = last ? S.res.out : S.res.out.slice(0, s.o);
    $('count').textContent = `Step ${S.i + 1} / ${S.steps.length}`; A('seek').value = S.i;
  }
  function go(i) { if (!S.steps.length) return; S.i = Math.max(0, Math.min(S.steps.length - 1, i)); render(); }

  return {
    stop,
    async load(src) {
      stop(); const e = $('err'); e.style.display = 'none';
      $('expl').textContent = 'Running and tracing your code…';
      let res;
      try { res = await PyEngine.run(src, true); } catch (x) { e.textContent = x.message; e.style.display = 'block'; return; }
      S.res = res; S.steps = res.steps; S.lines = src.split('\n'); S.i = 0;
      const cnt = {}, tot = {};
      S.steps.forEach(s => { if (s.e === 'line') { const k = s.st.length + ':' + s.l; tot[k] = (tot[k] || 0) + 1; } });
      S.visits = S.steps.map(s => { const k = s.st.length + ':' + s.l; if (s.e !== 'line') return {}; cnt[k] = (cnt[k] || 0) + 1; return { k: cnt[k], of: tot[k] }; });
      $('code').innerHTML = S.lines.map((l, i) => `<div><span class="ln">${i + 1}</span>${esc(l) || ' '}</div>`).join('');
      A('seek').max = Math.max(0, S.steps.length - 1);
      let msg = '';
      if (res.error && !S.steps.length) msg = res.error;
      else if (res.truncated) msg = 'This program has more than 2000 steps, so the replay stops there. Use smaller loops to visualize all of it.';
      if (msg) { e.textContent = msg; e.style.display = 'block'; }
      if (!S.steps.length) { $('expl').textContent = 'Nothing to replay. Fix the error above and try again.'; $('mem').innerHTML = $('stack').innerHTML = ''; $('out').textContent = res.out; root.querySelector('[data-r=flowp]').style.display = 'none'; return; }
      render();
    }
  };
}
