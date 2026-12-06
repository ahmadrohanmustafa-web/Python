# PYTHON VISION
Learn Python by watching it run: variables as memory boxes, animated conditions, loops, function calls and a call stack.
Real Python runs in your browser via Pyodide. The optional local Python server powers the hybrid AI assistant; your code still runs in the browser. Projects and progress are saved in localStorage.

## Run on Windows
1. Install Python 3.10 or newer from python.org.
2. Open the PYTHON-VISION folder, click the address bar, type `cmd`, and press Enter.
3. For the full app (including the AI endpoint), run `python server.py` or double-click `run.bat`.
4. Open http://localhost:8000 in Chrome or Edge.

For the learning app without the AI server, `python -m http.server 8000` also works, but Vision AI will use only its offline fallback.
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
- Chatbot blocks create a simple offline word-matching knowledge bot. Vision AI is a separate hybrid assistant: rule-based offline help plus optional hosted/local generative AI through `server.py`.
- Not built yet: dedicated blocks for decorators, generators, async and pattern matching (use raw Python blocks); game events (on click/collision/timer); live-animated games; App Builder; file upload for knowledge; ZIP export; resizable panels; and a separate properties panel.
- Tests: `python tests/test_visionlib.py` (Python side only). Dependencies: Blockly 10.4.3, Pyodide 0.26.4, no others.

## Two-way Python <-> blocks (added)
- Studio right panel is an editable **Python** editor. Blocks rewrite it; press **Apply Python to blocks** to parse it with Python's real `ast` (in Pyodide) and rebuild the blocks. Supported statements become special blocks (storage box, if, for, while, function, class, return, call); every other statement is kept as exact source in a "Python code kept as written" block, and the app reports how many were kept that way and re-checks that the regenerated code has the same syntax tree.
- **Run** executes whatever is in the Python editor. `input()` now opens a browser prompt (older note about input() above is outdated). Imported packages are loaded through Pyodide when available.
- **Function library**: search box listing 70 Python built-ins (parameters, return, description, example); "Add block" inserts a real `Call function` block.
- Tests: `python tests/test_python_support.py` (writes `FEATURE_REPORT.md`) and `python tests/test_visionlib.py`. Read the report for what is and is not covered; the browser UI is untested.

## VISION AI (hybrid assistant)

Open Studio, then **✨ Vision AI**. The assistant has two layers and switches automatically:
- **Online AI**: connect a hosted model (OpenAI or Anthropic) or a local OpenAI-compatible model server such as Ollama.
- **Offline fallback**: if online AI is not configured, unavailable, or returns an error, the built-in rule-based helper still explains supported topics, common errors, and simple workspace-building requests. It is clearly labelled as rule-based, not generative AI.

### Setup on Windows
1. Install Python 3.10 or newer.
2. Copy `.env.example` to a new file named `.env`.
3. Open `.env` in Notepad and set the provider/model/key values.
4. Double-click `run.bat` (or run `python server.py` in CMD).
5. Open `http://localhost:8000` and launch Studio → Vision AI.

### Provider examples
- OpenAI: `VISION_AI_PROVIDER=openai`, `VISION_AI_MODEL=gpt-4o-mini`, `VISION_AI_KEY=your_api_key`.
- Anthropic: `VISION_AI_PROVIDER=anthropic`, `VISION_AI_MODEL=claude-sonnet-4-5`, `VISION_AI_KEY=your_api_key`.
- Ollama: install and start Ollama locally, pull a tool-capable model, then use `VISION_AI_PROVIDER=ollama`, `VISION_AI_MODEL=qwen2.5-coder:7b`, `VISION_AI_BASE_URL=http://127.0.0.1:11434/v1`. Ollama model tool/function-calling support varies; if it cannot use tools, chat can still answer text questions. For reliable workspace edits, use a model with tool calling.

Keep `.env` private. Never paste an API key into chat, source code, or a public repository. API keys may incur provider charges. Local models avoid hosted API billing but need suitable RAM/CPU/GPU and may be slower.

### Workspace safety and project awareness
- Every message includes the current Python, Blockly workspace, variable names, top-level block IDs, block catalog and last run error.
- Workspace changes are proposals: block types, fields, and connections are validated in a hidden workspace and previewed before you approve.
- Undo AI change and Restore original are available.
- No model-generated JavaScript is executed.
- The browser automatically falls back to the offline helper if the online request fails.

### Tests
Run `python -m py_compile server.py`, `python tests/test_backend.py`, `python tests/test_visionlib.py`, `python tests/test_python_support.py`, and `node tests/test_ai_offline.js`. Backend tests use a local mock provider; they do not contact a real AI service. Browser UI and real-provider compatibility should also be tested manually with the model you configure.
