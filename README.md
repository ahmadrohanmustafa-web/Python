# PYTHON VISION
Learn Python by watching it run: variables as memory boxes, animated conditions, loops, function calls and a call stack.
Real Python runs in your browser via Pyodide (no backend). Progress is saved in localStorage.

## Run on Windows
1. Install Python from python.org (only used to serve the files).
2. Open the PYTHON-VISION folder, click the address bar, type `cmd`, press Enter.
3. Run: `python -m http.server 8000`
4. Open http://localhost:8000 in Chrome or Edge.
Internet is needed on first load (Pyodide is fetched from jsDelivr). Opening index.html by double-click will not work well; use the server.

## How the visualizer works
Your code is executed by real Python with `sys.settrace`, recording each line/call/return with a snapshot of variables.
The viewer replays that recording. Everything Python supports is executed; limits:
- Replay stops after 2000 steps (output is still complete).
- `input()` is not supported (assign values instead).
- Only code in your editor is traced (not library internals). Variable values are shown as their `repr` (cut at 80 chars).
- Classes and functions are shown in the call stack, not as memory boxes.

## Files
index.html, style.css, script.js (app/UI), lessons.js (20 lessons + samples), python-engine.js (Pyodide + tracer), visualizer.js (replay UI).

## Studio (visual programming) — added
Open **Studio**. Drag blocks (Blockly 10.4.3 from cdn.jsdelivr.net; Pyodide 0.26.4) and the real Python appears on the right. **Run** executes it in Pyodide.
- Blocks: Blockly's built-in variables, numbers, text, decisions, loops, lists, functions + custom Game, AI chatbot and Advanced Python (try/except, import, raw Python line, raw Python value for dicts/sets/tuples/comprehensions/classes/async etc.).
- Game preview: Game blocks call a small `visionlib` module (registered inside Pyodide); the preview draws the scene Python produced after Run. Exported .py files that use game/bot blocks need that module (in python-engine.js) to run outside the app.
- Projects: autosave to localStorage, new/rename/duplicate/delete, undo/redo, export/import `.pvproj.json`, export `.py`.
- Beginner/Advanced mode switches the block toolbox.
- Chatbot = offline word-matching knowledge bot. Real generative AI needs a backend holding the API key; not included.
- Not built yet: dedicated blocks for classes, decorators, generators, async, pattern matching (use the raw Python blocks), game events (on click/collision/timer), live-animated games, App Builder, file upload for knowledge, ZIP export, resizable panels, a separate properties panel (edit fields directly on blocks).
- Tests: `python tests/test_visionlib.py` (Python side only). Dependencies: Blockly 10.4.3, Pyodide 0.26.4, no others.

## Two-way Python <-> blocks (added)
- Studio right panel is an editable **Python** editor. Blocks rewrite it; press **Apply Python to blocks** to parse it with Python's real `ast` (in Pyodide) and rebuild the blocks. Supported statements become special blocks (storage box, if, for, while, function, class, return, call); every other statement is kept as exact source in a "Python code kept as written" block, and the app reports how many were kept that way and re-checks that the regenerated code has the same syntax tree.
- **Run** executes whatever is in the Python editor. `input()` now opens a browser prompt (older note about input() above is outdated). Imported packages are loaded through Pyodide when available.
- **Function library**: search box listing 70 Python built-ins (parameters, return, description, example); "Add block" inserts a real `Call function` block.
- Tests: `python tests/test_python_support.py` (writes `FEATURE_REPORT.md`) and `python tests/test_visionlib.py`. Read the report for what is and is not covered; the browser UI is untested.

## VISION AI (assistant)
Open Studio, then **✨ Vision AI**. Two modes, always labelled in the panel and on every reply:
- **Offline assistant (rule-based, not real AI)**: works with `python -m http.server` or no server. Builds blocks from simple English patterns (displays, objects, variables, functions, loops, print, chatbot teaching), explains built-ins and lessons from bundled data, explains code line by line, explains common errors and can fix a few (undefined name, missing display).
- **Real AI**: run `python server.py` instead (Windows: double-click `run.bat`). Copy `.env.example` to `.env`, set `VISION_AI_PROVIDER` (`anthropic` or `openai` = any OpenAI-compatible API, including local servers), `VISION_AI_KEY`, optionally `VISION_AI_MODEL` and `VISION_AI_BASE_URL`, and restart. The key stays on the server (the browser only calls `/api/chat`; `.env` and `server.py` are not served). To configure the connection you edit `.env`; there is no settings screen because keys must not be typed into a web page.
- **Safety**: the model can only request actions through one tool (`edit_workspace`): create_block, update_block, connect_blocks, delete_block, create_variable, create_function, run_program (plus generate_python / inspect_* which only read). Every action is checked against an allow-list of block types and their real field/input names, applied to a hidden copy of the workspace, shown to you with the resulting Python, and applied only when you press **Apply changes**. **Undo AI change** and **Restore original** bring back earlier blocks. No AI-written JavaScript is ever run.
- Project awareness: each message sends the current blocks (with ids), Python, variables and the last run error to the model.
- Tests: `node tests/test_ai_offline.js`, `python tests/test_backend.py` (mock provider only).
