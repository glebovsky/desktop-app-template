# Changelog

All notable changes to `desktop-app-template` are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-11-28

### Added

- **Visual token & UI-kit portability architecture**: Semantic OKLCH tokens in `src/theme/tokens.css`, thin swappable adapter in `src/theme/adapters/shadcn.css`, and strict UI boundary under `src/ui/` verified by an AST test (`src/test/architecture-boundary.test.ts`).
- **Declarative app & module configuration**: `src/app.config.ts` and `defineModule()` supporting navigation groups, commands, shortcuts, and settings metadata.
- **Generic `AppServices` layer**: Browser and desktop implementations for `files`, `clipboard` (with timed clear), `activity` (blur/visibility/idle/minimize/screen-lock/suspend), `hotkeys`, `theme` (light/dark/system + named palettes + View Transitions), `preferences` (Zod-validated, versioned), `commands`, and `platform`.
- **Desktop shell & UX**: `AppShell`, `AppSidebar`, `CommandPalette` (`Cmd/Ctrl+K`), `ShortcutSheet` (`Cmd/Ctrl+/`), `SettingsLayout`, `ErrorBoundary`, and `NotFoundPage`.
- **Tauri 2.12 Rust backend**: `safe_file_store`, `desktop_file_service`, `macos_lifecycle` (`app://system-lifecycle`), native macOS `menu` (`app://open-settings`), `tauri-plugin-window-state` (anti-flash startup), `tauri-plugin-single-instance`, `tauri-plugin-log`, and pinned least-privilege capabilities.
- **Template lifecycle & tooling**: `.template-meta.json`, `.templatesyncignore`, `scripts/init-app.mjs`, `scripts/sync-template.mjs`, `.github/workflows/template-sync.yml`, `knip`, Playwright smoke E2E, CI (`web` + `desktop-rust`), and grouped Dependabot updates.
