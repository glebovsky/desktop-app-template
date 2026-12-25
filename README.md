# Desktop App Template

A reusable, visually customizable, easily updatable desktop & web application template built with **Tauri 2.12**, **React 19.3**, **Vite 8.4**, **TanStack Router**, **Tailwind CSS 4.3**, and a **swappable UI-kit boundary**.

## Features

- **Layered visual tokens (`src/theme/base-tokens.css` + `src/theme/tokens.css` + `src/theme/custom.css`)**: Upstream-synced semantic OKLCH color tokens, typography, radii, layout dimensions, motion curves, and built-in palettes (`default`, `forest`, `dusk`, `catppuccin-mocha`, `catppuccin-macchiato`, `catppuccin-frappe`) live in `base-tokens.css`, with app-owned overrides and custom palettes in `tokens.css` and per-app CSS in `custom.css`, previewable live in the built-in **Design System Showcase** (`/design-system` Foundations & `/design-system/components` 3-column bento gallery).
- **Swappable UI-kit boundary (`src/ui/` + `src/theme/adapters/`)**: Default shadcn (`base-nova` on `@base-ui/react`) primitives and shell components live strictly inside `src/ui/`. `src/app/` and `src/platform/` have zero UI-library imports, enforced by an AST architecture boundary test.
- **Declarative app config (`src/app.config.ts`)**: Compose `defineAppConfig()` (inheriting upstream defaults from `src/app/config/template-defaults.ts`) to configure app identity, custom palettes (`extraPalettes`), sidebar overrides, and modules (`defineModule()`) in one app-owned file.
- **Typed platform services (`AppServices`)**: Browser and Tauri desktop adapters for `files` (opaque session IDs, SHA-256 conflict detection, atomic save/backup), `clipboard` (write + timed clear), `activity` (blur/focus/visibility/idle + desktop focus/minimize/screen-lock/suspend), `connectivity` (`navigator.onLine` and `online`/`offline` events wired to TanStack Query and the shell offline badge), `hotkeys`, `theme` (with View Transitions), `preferences` (Zod-validated & versioned), `commands`, `platform` (including `openExternal` for `https:` and `mailto:` links and `getBuildManifest`), `log` (render crashes, uncaught errors, and unhandled rejections recorded to the console and the desktop log file), and `closeGuard` (unsaved-changes protection for tab close, window close, and quit).
- **2026 desktop polish**: Command Palette (`Cmd/Ctrl+K`), Keyboard Shortcut Sheet (`Cmd/Ctrl+/`), native macOS menu bar with `Settings...` (`Cmd/Ctrl+,`), macOS overlay titlebar safe areas that collapse in fullscreen, anti-flash startup (`visible: false` revealed on first React paint), single-instance focus, window-state persistence, and structured logging.
- **Painless downstream template updates**: `.template-meta.json`, `.templatesyncignore`, `pnpm run template:init`, `pnpm run template:sync`, and an opt-in `.github/workflows/template-sync.yml` workflow.

## Getting Started

### Prerequisites

- Node.js 24+ and `pnpm` (`10.15.0`, pinned in `package.json`)
- Rust 1.90+ (`rustc` and `cargo`) for desktop builds
- On macOS, **Xcode** (selected via `xcode-select`) for Tauri desktop builds

### Setup & Verification

```bash
pnpm install
pnpm run doctor
```

### Common Commands

| Command | Description |
| --- | --- |
| `pnpm run dev` | Start Vite web dev server (`http://localhost:1420`) |
| `pnpm run build` | Typecheck and build the production web bundle (`dist/`) |
| `pnpm run preview` | Preview the built web app locally |
| `pnpm run tauri:dev` | Run the Tauri desktop app in development mode |
| `pnpm run tauri:build` | Build a production Tauri desktop bundle |
| `pnpm run check` | Run Biome lint, TypeScript typecheck, and Vitest unit tests |
| `pnpm run knip` | Detect dead code and unused dependencies |
| `pnpm run test:e2e` | Run Playwright smoke E2E tests against `vite preview` on Chromium, WebKit, and Firefox (install them once with `pnpm exec playwright install chromium webkit firefox`) |
| `pnpm run test:e2e:chromium` | Run the same smoke E2E tests on Chromium only, for a fast local loop |
| `pnpm run template:init -- --name "My App" --slug my-app --identifier com.acme.myapp` | Initialize a new app from this template |
| `pnpm run template:sync` | Sync upstream template updates while preserving `.templatesyncignore` paths |

## Desktop Security & Least-Privilege Policy

The desktop shell follows a strict least-privilege capability policy in `src-tauri/capabilities/default.json` scoped strictly to the `main` window:

- Allowed capabilities: `desktop-file-service`, `desktop-updater`, `desktop-log`, `desktop-open-external`, `desktop-close-guard`, `clipboard-manager:allow-write-text`, `clipboard-manager:allow-clear`, `core:event:allow-listen`, `core:event:allow-unlisten`, `core:window:allow-start-dragging`, `core:window:allow-is-minimized`, `core:window:allow-is-fullscreen`, `core:window:allow-show`, and `core:window:allow-set-focus`.
- The template does not grant broad system permissions (`fs`, `shell`, `global-shortcut`, `clipboard-manager:allow-read*`, `core:event:allow-emit`, or `core:window:default`).
- External links leave the app only through `platform.openExternal` and the Rust command `desktop_open_external`, which opens `https:` and `mailto:` URLs in the system handler. The main webview refuses to navigate to any other origin, and the webview has no `opener:*` permission. See [External links](docs/template-guide.md#9-external-links).
- Production CSP strictly enforces `script-src 'self'` without `'unsafe-eval'` or WebAssembly eval directives. `connect-src` is explicit, so a request to an origin that is not listed fails. The web build enforces the same policy through a `<meta http-equiv="Content-Security-Policy">` tag generated from `app.security.csp`. To allow an API origin, see [Calling an API](docs/template-guide.md#calling-an-api-csp-connect-src) in section 6 of `docs/template-guide.md`.
- `app.security.freezePrototype` is enabled in `src-tauri/tauri.conf.json`. Tauri runs `Object.freeze(Object.prototype)` before frontend code loads in every webview, blocking runtime writes to `Object.prototype`. See [Freezing `Object.prototype`](docs/template-guide.md#freezing-objectprototype) for migrating existing apps.

## Documentation

- [docs/template-guide.md](docs/template-guide.md) — creating an app, customizing `tokens.css`, swapping UI kits, and syncing upstream updates.
- [docs/ui-components.md](docs/ui-components.md) — UI primitive & shell reuse catalog, semantic variants, layout slots, and common pitfalls (also bundled as `.agents/skills/ui-components/SKILL.md`).
- [Page Blueprint](docs/template-guide.md#page-blueprint) — copy-paste feature page blueprint, `Page` width tiers (`@ui/shell/page-layout`), and full-bleed split-pane pages (`@ui/shell/inner-sidebar-layout`).
- [Web-First & Server Deployment](docs/template-guide.md#12-web-first--server-deployment) — standalone or `--prefix` web setup, keeping `src-tauri/` intact for CSP parity, API origins and dev proxy, Caddy/Nginx SPA hosting, subpath config, demo cleanup, and web-only CI.
- [CHANGELOG.md](CHANGELOG.md) — release history.
- [CLAUDE.md](CLAUDE.md) — repository conventions and agent guidelines.
