# Desktop App Template

Reusable, visually customizable, easily updatable Tauri 2.12 + React 19.3 + Vite 8.4 + Tailwind CSS 4.3 desktop & web application template.

## Start here

- **`README.md`** — overview, scripts, and least-privilege desktop capability policy.
- **`docs/template-guide.md`** — initializing new apps, customizing `tokens.css`, swapping UI kits, and syncing upstream updates.
- **`docs/ui-components.md`** — catalog, usage rules, and common pitfalls for `@ui/primitives/*`, `@ui/shell/*`, `@ui/lib/*`, and `@ui/hooks/*` (also available as the bundled [`ui-components`](.agents/skills/ui-components/SKILL.md) skill).
- **[Web-First & Server Deployment](docs/template-guide.md#12-web-first--server-deployment)** — standalone or `--prefix` web setup, keeping `src-tauri/` intact for CSP parity, API origins and dev proxy, Caddy/Nginx SPA hosting, subpath config, demo cleanup, and web-only CI.
- **[GitHub work board](https://github.com/users/glebovsky/projects/7)** — dedicated `Desktop App Template` project board (`Project #7`) tracking issues and bugs for this repository.

## Instruction source of truth

`CLAUDE.md` is the canonical repository instruction file. `AGENTS.md` is a relative symlink to `CLAUDE.md`. Update `CLAUDE.md`; never replace `AGENTS.md` with a separate file.

## GitHub identity

Agents act on GitHub as the bot [glebotsky](https://github.com/glebotsky), never as `glebovsky`, so Gleb can review and approve agent PRs with his own account.

- Before the first GitHub write in a session, verify `gh api user --jq .login` prints `glebotsky`.
- Send every GitHub write (commit, push, PR, issue, comment, review reply, project board update, merge) through `gh` or `git`, never GitHub MCP tools.

## Architecture boundaries (enforced by AST tests)

`src/test/architecture-boundary.test.ts` scans TypeScript source files on every `pnpm run check`:

1. **`src/app/**` and `src/platform/**` must remain 100% UI-library-agnostic.** Never import `@base-ui/*`, `shadcn`, `lucide-react`, `sonner`, `cmdk`, or `src/ui/**` / `@ui/*` from these layers. Name icons there by string ID (`AppIconId`) and map the IDs to components inside `src/ui/shell/`. `src/app.config.ts` is outside `src/app/**`, so its `icon` fields may also take an imported component (a lucide icon or an app-owned SVG).
2. **`src/features/**` and `src/routes/**` must remain platform-agnostic.** Never import `@tauri-apps/*`, Node builtins, or access raw `window`, `document`, or `navigator` globals. Use `AppServices` hooks instead.
3. **`src/routes/**` must remain thin adapters.** Never import `src/platform/**` directly from routes; delegate to feature pages and `@ui/shell/*`.

## Visual tokens & UI components

- Keep upstream built-in semantic design tokens (OKLCH colors, fonts, radii, layout dimensions, motion timings, scrollbars, and built-in palettes) in `src/theme/base-tokens.css` (upstream-synced).
- Put per-app token overrides and custom palettes in `src/theme/tokens.css` (loaded right after `base-tokens.css`, protected by `.templatesyncignore`).
- Keep UI-kit variable mappings and desktop chrome rules in `src/theme/adapters/shadcn.css`, and put per-app custom CSS rules in `src/theme/custom.css` (loaded after the adapter, protected by `.templatesyncignore`).
- Compose `src/app.config.ts` with `defineAppConfig()` from `@app/config/template-defaults` so downstream apps inherit built-in palettes and default shell settings automatically on `pnpm run template:sync`.
- Place shadcn primitives in `src/ui/primitives/` and shell components in `src/ui/shell/`.
- **Reuse `@ui/*` primitives, shell components, helpers, and hooks before writing custom markup.** Read `docs/ui-components.md` (or load `.agents/skills/ui-components/SKILL.md`) before building or reviewing feature UI:
  - Use built-in semantic `variant` props on `Alert`, `Badge`, and `Button` (never override the default variant with manual `border-warning/40 bg-warning/10` or custom color classes).
  - Let `Card` own vertical spacing (`--card-spacing`) and use `CardAction` inside `CardHeader` instead of manual flex wrappers or extra `pt-*`/`py-*` on `CardContent`.
  - Reuse `Tabs`, `InputGroup`, `SearchableSelect`/`Combobox`, `Attachment`, `Item`, `Empty`, `Toggle`/`ToggleGroup`, `Field`/`FieldHint`/`FieldLabel` option cards, `Code`, `Pagination`, `DataTableRowActions`, `PageHeader` (`backLink`), and `DropdownMenuCheckboxItem` instead of hand-rolled markup.
  - On `DataTable`, pass `isFiltered` when filtering `data` externally (or use controlled `columnFilters`) so `filteredEmptyState` activates instead of the generic empty state.
  - Use `DatePicker` (`@ui/primitives/date-picker`) and strict ISO helpers (`parseIsoDateLocal`, `parseIsoDateUtc`, `toIsoDateString`, `formatIsoDate`) from `@ui/lib/date` instead of native `<input type="date">` or `new Date(y, m - 1, d)`.
- Use `cn()` from `@ui/lib/utils` when merging optional `className` props.
- Use `useId()` for component-owned ARIA IDs.

## App pages

- Compose app pages with `Page`, `PageHeader`, `PageSection`, and `PageToolbar` from `@ui/shell/page-layout` (or `SettingsPage*` from `@ui/shell/settings-layout` for Settings) instead of ad-hoc outer wrappers. For full-bleed split-pane views with an inner sidebar (and optional pinned top bar or bottom dock), use `InnerSidebarLayout`, `InnerSidebar`, `InnerSidebarNav`, `InnerSidebarNavGroup`, `InnerSidebarNavItem`, `InnerSidebarContent`, and `InnerSidebarPane*` from `@ui/shell/inner-sidebar-layout`.
- Choose one `Page` width tier: `narrow` (`max-w-2xl`, settings and forms), `default` (`max-w-5xl`, standard views), `wide` (`max-w-7xl`, dashboards and galleries), or `full` (`w-full`, edge-to-edge canvases).
- Never add outer vertical scroll containers (`overflow-y-auto`, `h-screen`) or duplicate outer page padding. `AppShell` owns `<main>` scrolling and outer padding (`p-6 md:p-8`).
- Keep `src/routes/**` thin route adapters, keep `src/features/**` platform-agnostic via `AppServices` hooks, use semantic tokens from `src/theme/base-tokens.css` (overridden in `src/theme/tokens.css`), and register navigation, commands, and shortcuts via `defineModule()` inside `defineAppConfig()` in `src/app.config.ts`.

## Import aliases

- `@app/*` -> `src/app/*`
- `@ui/*` -> `src/ui/*`
- `@/*` -> `src/*`

Let Biome's `organizeImports` govern import ordering.

## Routing

- File-based routing via TanStack Router (`src/routes/`). Never manually edit `src/routeTree.gen.ts`.
- `__root.tsx` wraps `<AppShell>` in `<ErrorBoundary>`.
- `src/router.tsx` wires `defaultNotFoundComponent: NotFoundPage`.

## Commands & quality gates

- Use `pnpm` (`10.15.0`, pinned in `package.json`).
- `pnpm run check` — Biome lint + `tsc -b --pretty false` + Vitest unit/boundary/config tests.
- `pnpm run knip` — dead code and unused dependency check.
- `pnpm run build` — production web build (`dist/`).
- `pnpm run test:e2e` — Playwright smoke E2E tests against `vite preview` on Chromium, WebKit, and Firefox (`pnpm exec playwright install chromium webkit firefox` once).
- `pnpm run test:e2e:chromium` — the same smoke tests on Chromium only, for a fast local loop.
- `pnpm run doctor` — local web & desktop toolchain prerequisite check.
- `cargo test --manifest-path src-tauri/Cargo.toml` — Rust unit tests.
- `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` — Rust lints.
- `pnpm run template:init` / `pnpm run template:sync` — downstream app bootstrap and upstream template sync scripts.

## Desktop least-privilege policy

- Keep `src-tauri/capabilities/default.json` pinned to the minimal allowlist verified by `src/platform/desktop/tauri-config.test.ts`.
- Never add broad `fs`, `shell`, `global-shortcut`, `clipboard-manager:allow-read*`, `core:event:allow-emit`, or `core:window:default` permissions without explicit approval.
- Keep production CSP strict (`script-src 'self'`).
- Allow an API origin only by adding it to `connect-src` in both `csp` and `devCsp` in `src-tauri/tauri.conf.json`.
- Never add `'unsafe-inline'` to `script-src` or `style-src`, and never add a wildcard to `connect-src`.
- The web build fails without `app.security.csp`: it writes that policy into `dist/index.html` as a meta tag.
