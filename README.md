# DigiPen

Screen annotation utility for Windows — draw on top of anything on your desktop.

## Using DigiPen

| Action | How |
|---|---|
| Start drawing | Bring the pen near the screen, hold **Alt** (mouse), or press **Ctrl+Shift+D** |
| Stop drawing | Use the mouse/touchpad (after the pen), release **Alt**, or press **Esc** |
| Erase | Eraser tool (Partial or Stroke), or hold the pen's upper button |
| Undo / Redo | Toolbar **Undo**, menu **Redo** (last 6 steps, across monitors) |
| Delete a selection | **Delete** / **Backspace**, or the toolbar's trash button |
| Close DigiPen | Toolbar **✕** — it keeps running in the tray ("Show hidden icons") |

**Tools:** pen (pressure sensitive), highlighter, eraser, shapes (rectangle, square, circle,
triangle, line, arrow — hold Shift for perfect shapes), laser pointer, text, select (move, resize,
recolor, delete).

**Menu:** highlighter, text, select, filled/outline shapes, redo, screenshot to clipboard,
hide/show ink, clear all, width or text size.

**Tray:** show/hide toolbar, hide ink, clear all, pressure sensitivity, smoothing, start with
Windows, send usage & crash reports, quit. Settings are saved; drawings are not.

- Requirements: [REQUIREMENTS.md](./REQUIREMENTS.md)
- Implementation plan and system design: [PLAN.md](./PLAN.md)

## Development

Prerequisites are listed in [PLAN.md §11](./PLAN.md#11-what-to-install-on-your-windows-laptop).

```powershell
pnpm install
pnpm dev          # run DigiPen in development mode
pnpm test         # unit tests
pnpm lint         # lint
pnpm build        # build the Windows installer
```

## Repository layout

| Path | What |
|---|---|
| `packages/ink-engine` | Drawing engine (pure TypeScript, no Tauri code) |
| `apps/desktop` | The Tauri app: React UI + Rust core |
