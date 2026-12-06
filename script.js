// App shell: routing, progress, editors, dashboard, lessons, playground, visualizer wiring.
const $ = s => document.querySelector(s);
const store = {
  get() { try { return JSON.parse(localStorage.getItem('pv_progress')) || { done: {}, recent: [] }; } catch (e) { return { done: {}, recent: [] }; } },
  set(v) { try { localStorage.setItem('pv_progress', JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
};
function markDone(id) { const p = store.get(); p.done[id] = true; p.recent = [id, ...p.recent.filter(x => x !== id)].slice(0, 5); store.set(p); }
function touch(id) { const p = store.get(); p.recent = [id, ...p.recent.filter(x => x !== id)].slice(0, 5); store.set(p); }

function highlight(src) {
  const e = src.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return e.replace(/(#.*$)|("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\b(def|class|if|elif|else|for|while|return|import|from|as|in|not|and|or|is|try|except|finally|raise|with|pass|break|continue|None|True|False|lambda)\b|\b(print|range|len|int|str|float|type|sum|open)\b(?=\()|\b(\d+\.?\d*)\b/gm,
    (m, c, s, k, f, n) => c ? `<span class="c">${m}</span>` : s ? `<span class="s">${m}</span>` : k ? `<span class="k">${m}</span>` : f ? `<span class="f">${m}</span>` : `<span class="n">${m}</span>`);
}
function makeEditor(host, val, h) {
  host.innerHTML = '<div class="ed"><pre aria-hidden="true"><code></code></pre><textarea spellcheck="false" aria-label="Python code"></textarea></div>';
  const ta = host.querySelector('textarea'), pre = host.querySelector('pre'), code = host.querySelector('code');
  if (h) host.querySelector('.ed').style.height = h;
  const hl = () => { code.innerHTML = highlight(ta.value) + '\n'; };
  ta.value = val; hl();
  ta.addEventListener('input', hl);
  ta.addEventListener('scroll', () => { pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft; });
  ta.addEventListener('keydown', e => {
    if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('    ', ta.selectionStart, ta.selectionEnd, 'end'); hl(); }
    if (e.key === 'Enter') { // keep indentation, add one level after a colon
      e.preventDefault(); const b = ta.value.slice(0, ta.selectionStart), line = b.slice(b.lastIndexOf('\n') + 1);
      ta.setRangeText('\n' + (line.match(/^\s*/)[0]) + (/:\s*$/.test(line) ? '    ' : ''), ta.selectionStart, ta.selectionEnd, 'end'); hl();
    }
  });
  return { get: () => ta.value, set: v => { ta.value = v; hl(); } };
}
function showResult(el, res) {
  el.textContent = res.out || '';
  if (res.error) { const s = document.createElement('span'); s.className = 'e'; s.textContent = (res.out ? '\n' : '') + '⛔ ' + res.error + (res.eline ? ' (line ' + res.eline + ')' : ''); el.appendChild(s); }
  else if (!res.out) el.textContent = '(no output)';
}
async function runInto(code, el) {
  el.textContent = 'Running…';
  try { const r = await PyEngine.run(code, false); showResult(el, r); return r; }
  catch (e) { el.innerHTML = ''; const s = document.createElement('span'); s.className = 'e'; s.textContent = '⛔ ' + e.message; el.appendChild(s); return null; }
}

/* ---------- Dashboard ---------- */
function lessonCard(l) {
  const d = store.get().done[l.id];
  return `<div class="card click ${d ? 'done' : ''}" onclick="location.hash='#lesson/${l.id}'">${d ? '<span class="tick">✔</span>' : ''}<div class="tag">${l.lv}</div><b>${l.id}. ${l.t}</b></div>`;
}
function renderDashboard() {
  const p = store.get(), n = Object.keys(p.done).length, pct = Math.round(n / LESSONS.length * 100);
  const next = LESSONS.find(l => !p.done[l.id]), rec = p.recent.map(id => LESSONS.find(l => l.id === id)).filter(Boolean);
  $('#dashboard').innerHTML = `<div class="hero"><h1>Welcome to Python Vision</h1><p class="sub">Write Python and watch exactly what happens in memory, line by line.</p>
  <button class="pri" onclick="location.hash='#visualizer'">Open the visualizer</button> <button onclick="location.hash='#playground'">Open the playground</button></div>
  <div class="grid"><div class="card"><h4>Your progress</h4><b>${n} of ${LESSONS.length} lessons complete (${pct}%)</b><div class="progress" style="margin-top:10px"><i style="width:${pct}%"></i></div></div>
  <div class="card"><h4>${next ? (n ? 'Continue learning' : 'Start here') : 'All done'}</h4>${next ? lessonCard(next) : '<b>You finished every lesson 🎉</b>'}</div></div>
  <h2>Recently learned</h2><div class="grid">${rec.map(lessonCard).join('') || '<p class="hint">Open a lesson and it will appear here.</p>'}</div>
  <h2>Python lessons</h2><div class="grid">${LESSONS.slice(0, 6).map(lessonCard).join('')}</div><p><a href="#lessons" style="color:var(--blue)">See all ${LESSONS.length} lessons</a></p>`;
}
function renderLessons() {
  const n = Object.keys(store.get().done).length;
  $('#lessons').innerHTML = `<h1>Lessons</h1><p class="sub">${n} of ${LESSONS.length} complete. Go in order, or jump to any topic.</p><div class="grid">${LESSONS.map(lessonCard).join('')}</div>`;
}

/* ---------- Lesson page ---------- */
let lessonViz = null;
function renderLesson(id) {
  const l = LESSONS.find(x => x.id === +id); if (!l) { location.hash = '#lessons'; return; }
  touch(l.id); const done = store.get().done[l.id];
  $('#lesson').innerHTML = `<a href="#lessons" class="hint">← All lessons</a><h1>${l.id}. ${l.t}</h1><div class="tag">${l.lv}</div>
  <div class="lsec"><h2>Explanation</h2><div class="card">${l.ex}</div></div>
  <div class="lsec"><h2>Real-world analogy</h2><div class="card">${l.an}</div></div>
  <h2>Python example</h2><div id="l-ed"></div><div class="bar"><button id="l-run" class="pri">▶ Run example</button><button id="l-viz">👁 Show visual explanation</button><button id="l-rst">Reset</button></div>
  <pre id="l-out" class="console" style="min-height:40px"></pre>
  <h2>Visual explanation</h2><p class="hint">Edit the example above, then press “Show visual explanation” to step through it.</p><div id="l-vz"></div>
  <h2>Practice</h2><div class="card"><b>${l.p.q}</b><p class="hint">Your output must match exactly.</p></div><div id="p-ed" style="margin-top:10px"></div>
  <div class="bar"><button id="p-run" class="pri">Check my answer</button><button id="p-done">${done ? '✔ Completed' : 'Mark as complete'}</button></div><pre id="p-out" class="console" style="min-height:40px"></pre>`;
  const ed = makeEditor($('#l-ed'), l.code, '200px'), pe = makeEditor($('#p-ed'), l.p.start, '170px');
  lessonViz = createViz($('#l-vz'));
  $('#l-run').onclick = () => runInto(ed.get(), $('#l-out'));
  $('#l-rst').onclick = () => ed.set(l.code);
  $('#l-viz').onclick = () => { lessonViz.load(ed.get()); $('#l-vz').scrollIntoView({ behavior: 'smooth' }); };
  $('#p-done').onclick = () => { markDone(l.id); $('#p-done').textContent = '✔ Completed'; };
  $('#p-run').onclick = async () => {
    const r = await runInto(pe.get(), $('#p-out')); if (!r) return;
    const ok = !r.error && r.out.trim() === l.p.expect.trim(), m = document.createElement('div');
    m.className = ok ? 'ok' : 'bad'; m.textContent = ok ? '✔ Correct! Lesson marked complete.' : '✘ Not yet. Expected output: ' + l.p.expect.replace(/\n/g, ' / ');
    $('#p-out').appendChild(m); if (ok) { markDone(l.id); $('#p-done').textContent = '✔ Completed'; }
  };
}

/* ---------- Playground & Visualizer ---------- */
let playEd, visEd, mainViz;
function fillSamples(sel, ed) {
  sel.innerHTML = Object.keys(SAMPLES).map(k => `<option>${k}</option>`).join('');
  sel.onchange = () => ed.set(SAMPLES[sel.value]);
}
function setupTools() {
  playEd = makeEditor($('#ed-play'), SAMPLES['Variables']); fillSamples($('#samples'), playEd);
  $('#run').onclick = () => runInto(playEd.get(), $('#out'));
  $('#reset').onclick = () => playEd.set(SAMPLES[$('#samples').value]);
  $('#clear').onclick = () => { $('#out').textContent = ''; };
  visEd = makeEditor($('#ed-vis'), SAMPLES['Condition'], '210px'); fillSamples($('#vsamples'), visEd); $('#vsamples').value = 'Condition';
  mainViz = createViz($('#viz-main'));
  $('#vgo').onclick = () => { $('#ed-vis').style.display = 'none'; mainViz.load(visEd.get()); };
  $('#vedit').onclick = () => { mainViz.stop(); $('#ed-vis').style.display = ''; };
}

/* ---------- Router ---------- */
function route() {
  const [v, arg] = (location.hash.slice(1) || 'dashboard').split('/');
  const view = ['dashboard', 'studio', 'lessons', 'lesson', 'playground', 'visualizer'].includes(v) ? v : 'dashboard';
  document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.id === view));
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.dataset.v === (view === 'lesson' ? 'lessons' : view)));
  if (lessonViz) lessonViz.stop();
  if (view === 'studio') Studio.show();
  if (view === 'dashboard') renderDashboard(); else if (view === 'lessons') renderLessons(); else if (view === 'lesson') renderLesson(arg);
  if (view === 'studio' || view === 'playground' || view === 'visualizer' || view === 'lesson') PyEngine.init().catch(() => { });
  $('main').scrollTop = 0;
}
document.querySelectorAll('nav a').forEach(a => a.onclick = () => { location.hash = '#' + a.dataset.v; });
window.addEventListener('hashchange', route);
setupTools(); route();
