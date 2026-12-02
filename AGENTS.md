# AGENTS.md

Floating desktop countdown timer built with Electron (vanilla JS, no bundler). A transparent, frameless, always-on-top window with a collapsible task drawer for per-task time tracking.

## Setup commands

- Install deps: `npm install`
- Start dev:    `npm run dev`   # electron . --dev, opens DevTools
- Run app:      `npm start`
- Build:        `npm run build` # electron-builder -> dist/
- Build mac:    `npm run build:mac` / `npm run build:mac-dmg`

There is **no test, lint, or typecheck command** — the project has no test runner, no linter config, and no TypeScript. Verify changes manually with `npm run dev`.

## Project layout

- `main.js` — Electron main process: window creation and all IPC handlers
- `src/renderer/index.html` + `timer.js` — floating timer window and task drawer
- `src/renderer/settings.html` + `settings.js` — settings panel window
- `src/renderer/style.css` — shared styles and timer layout
- `src/renderer/settings.css` — settings window styles
- `src/renderer/materials/` — surface textures, lighting, and lettering
- `src/assets/` — app icons (`.icns` / `.ico` / `.png`) and `logo.svg`
- `build/entitlements.mac.plist` — macOS hardened-runtime entitlements
- `convert-svg.py` — regenerates the icon set from `logo.svg`
- `dist/` — electron-builder output (committed to the repo)
- `DESIGN.md` — feature/UI spec. `CLAUDE.md` — drawer layout architecture plus approaches that already failed

## Code style

- Vanilla ES6+ with CommonJS `require()` — no bundler, no framework, no renderer build step
- 4-space indent, semicolons, single quotes, `const` / `let`
- One class per concern: `Task`, `TaskManager` (drawer + persistence), `CountdownTimer` (timer + settings), `SettingsManager`
- CSS: custom properties in `:root`, kebab-case class names, no preprocessor
- Code comments and identifiers in English; user-facing UI strings in Chinese
- Renderer runs with `nodeIntegration: true, contextIsolation: false`, so `require('electron')` works in renderer scripts

## Architecture notes

**The drawer layout is absolute-positioned, not flex.** The task bar slides out from under the timer, and the timer area must keep its exact size when it opens.

- `#app-container` is `position: relative`; `#timer-section` is `position: absolute` filling it; `.task-bar` is `position: absolute` with its own height and a slide-and-fade transition
- The base height travels through the CSS variable `--base-height`, kept in sync with `settings.windowHeight` by `TaskManager.updateWindowSize()` and `TaskManager.saveResizedWindowSize()`. `#timer-section { height: var(--base-height) }` and `.task-bar { top: var(--base-height) }`
- **Never use `height: 100%` / `top: 100%` here.** Those resolve against the already-expanded window, which stretches the timer and pushes the task list off-screen (clipped by `overflow: hidden`). `CLAUDE.md` records this trap
- Window height is driven by `TaskManager.updateWindowSize()` → IPC `set-window-size` → `mainWindow.setSize()`. Expanded window height = `baseHeight + customHeight`. Direct window resizing saves the base dimensions after subtracting the drawer height
- Do not reintroduce flexbox for the timer/task-bar split — flex squeezes the timer when the drawer opens. `CLAUDE.md` records the approaches that already failed
- Any code that changes drawer height must keep `updateWindowSize()` and `updateTaskBarHeight()` in sync
- Numeric inputs in the settings panel go through `bindNumberInput()` (`settings.js`) — it deliberately does not write back to the field while typing, and clamps only on blur/Enter

**Persistence** — renderer `localStorage`: `taskData` (tasks + drawer state, schema version `2.0`) and `timerSettings` (window size, opacity, default time). Both are read directly from `localStorage`, not through a settings module.

**IPC** — `ipcMain.on` / `ipcMain.handle` in `main.js`; renderer uses `ipcRenderer.send` (fire-and-forget) and `ipcRenderer.invoke` (promise). New channels need both sides.

## Testing instructions

- No automated tests exist. Verify manually: drawer expand/collapse, drag, window resize, settings persistence across restarts
- `TaskManager` has a `validateTaskData()` / `recoverFromCorruption()` path — corrupt `localStorage.taskData` in DevTools and confirm the app still boots
- Introduce a runner before adding tests; keep test files out of `dist/`

## PR & commit conventions

- Branch from `main` (the repo has no remote configured)
- Commit messages follow the existing imperative style, e.g. `Implement task list functionality`, `Fix task bar display and interaction issues`
- Confirm `npm run dev` behaves correctly before committing

## Security

- No `.gitignore` exists and both `node_modules/` and `dist/` are tracked in git — do not commit further build output; add a `.gitignore` if asked
- Never commit secrets or machine-local paths
- The renderer has `nodeIntegration: true` / `contextIsolation: false` — treat renderer content as trusted-local, and do not inject remote or user-supplied HTML into these windows
- Switching to `contextIsolation: true` requires preload scripts and a refactor of every `require('electron')` call in the renderer
