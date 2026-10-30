# DigiPen

Screen annotation utility for Windows — draw on top of anything on your desktop.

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
