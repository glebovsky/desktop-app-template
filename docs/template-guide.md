# Desktop App Template Guide

This guide covers creating a new app from `glebovsky/desktop-app-template`, customizing its visual identity, swapping out the UI kit, and staying up to date with upstream template improvements.

## 1. Creating a New App

1. Create a new repository from the `glebovsky/desktop-app-template` template (or clone it and push to your own origin).
2. Install dependencies and run the bootstrap script:

```bash
pnpm install
pnpm run template:init -- \
  --name "Acme Studio" \
  --slug acme-studio \
  --identifier com.acme.studio
```

Use `--dry-run` first to preview which files will be modified. `template:init` updates:

- `package.json` (`name`)
- `index.html` (`<title>`)
- `public/site.webmanifest` (`name`, `short_name`)
- `src/app.config.ts` (`name`, `storagePrefix`)
- `src-tauri/tauri.conf.json` (`productName`, `identifier`, main window `title`)
- `src-tauri/Cargo.toml` (`package.name`, `lib.name`, `description`) and `src-tauri/src/main.rs`
- `.template-meta.json` (`templateCommit`)

3. Verify your environment and quality gates:

```bash
pnpm run doctor
pnpm run check
pnpm run knip
pnpm run build
```

## 2. Adding a Feature Module

1. Create a feature directory under `src/features/<feature>/pages/`.
2. Add a thin TanStack Router route file under `src/routes/<feature>.tsx` that renders your feature page component.
3. Register the module in `src/app.config.ts` using `defineModule()`:

```ts
const notesModule = defineModule({
  id: 'notes',
  label: 'Notes',
  path: '/notes',
  icon: 'file-text',
  navGroup: 'primary',
  commands: [
    {
      id: 'nav.notes',
      label: 'Go to Notes',
      group: 'Navigation',
      perform: ({ navigate }) => navigate('/notes'),
    },
  ],
})
```

The sidebar, breadcrumbs, command palette, and shortcut sheet automatically pick up registered modules from `appConfig`.

### Page Blueprint

Compose feature pages with the shared layout components in `@ui/shell/page-layout` (or `@ui/shell/settings-layout` for Settings). Do not add outer vertical scroll containers (`overflow-y-auto`, `h-screen`) or duplicate outer page padding, because `AppShell` owns `<main>` scrolling and padding.

```tsx
import { Button } from '@ui/primitives/button'
import { Card, CardContent } from '@ui/primitives/card'
import {
  Page,
  PageHeader,
  PageSection,
  PageToolbar,
} from '@ui/shell/page-layout'

export function NotesPage() {
  return (
    <Page width="default">
      <PageToolbar>{/* Optional sticky controls */}</PageToolbar>

      <PageHeader
        eyebrow="Workspace"
        title="Notes"
        description="Local notes backed by typed platform services."
        actions={<Button>New Note</Button>}
      />

      <PageSection
        title="Recent"
        description="Notes edited in the current session."
      >
        <Card>
          <CardContent>...</CardContent>
        </Card>
      </PageSection>
    </Page>
  )
}
```

Choose a `Page` `width` tier to fit the view:

| Tier | Max width | Typical use |
| --- | --- | --- |
| `narrow` | `max-w-2xl` | Settings, focused forms, reading views |
| `default` | `max-w-5xl` | Standard feature pages and overviews |
| `wide` | `max-w-7xl` | Dashboards, tables, and multi-column galleries |
| `full` | `w-full` | Edge-to-edge canvases and split workspaces |

### Configuring Sidebar Style & Slots

You can configure the shell sidebar declaratively in `src/app.config.ts` under `sidebar` without editing `src/ui/shell/`:

```ts
export const appConfig: AppConfig = {
  // ...
  sidebar: {
    variant: 'inset', // 'inset' | 'sidebar' | 'floating'
    collapsible: 'icon', // 'icon' (icon rail) | 'offcanvas'
    headerSwitcher: {
      label: 'Workspaces',
      defaultActiveId: 'personal',
      items: [
        {
          id: 'personal',
          name: 'Personal',
          subtitle: 'Local',
          icon: 'layers',
          path: '/',
        },
        {
          id: 'studio',
          name: 'Studio',
          subtitle: 'Shared',
          icon: 'sparkles',
          commandId: 'nav.settings',
        },
      ],
      onSelect: (item, { navigate }) => {
        // Optional app-level callback when the active workspace changes
      },
    },
    footer: {
      showUser: true, // set false to hide NavUser
      actions: [
        {
          id: 'shortcuts',
          label: 'Shortcuts',
          icon: 'command',
          commandId: 'shell.show-shortcuts',
        },
      ],
    },
  },
}
```

- **`variant`**: Choose `'inset'` (rounded content frame on the sidebar canvas), `'sidebar'` (classic flush sidebar with right border), or `'floating'` (elevated floating sidebar card). All three lock the shell to `100svh` with `<main>` as the only vertical scroll container.
- **`collapsible`**: Choose `'icon'` (collapses to a `3rem` icon rail with hover tooltips and flyout menus for sub-navigation groups, matching shadcn `sidebar-07`) or `'offcanvas'` (slides completely offscreen). Both modes keep macOS overlay traffic lights clear of the sidebar header and main header controls, and drop safe-area padding in fullscreen.
- **Precedence and user overrides**: `src/app.config.ts` defines the app's default sidebar style and collapse mode for fresh or reset profiles. Users can override them per device from **Settings -> UI** or the Design System preview bar (`/design-system`, `/design-system/components`), and revert at any time with **Reset to default**. Changing the default values in `src/app.config.ts` automatically invalidates stale overrides stored against the previous default.
- **`headerSwitcher`** (opt-in): Omit it to show the default app brand link. Provide `items` (using `AppIconId` strings) to render a persistent workspace or app switcher dropdown in the sidebar header. Each item supports optional `path` (route navigation) and `commandId` (command execution), and the switcher supports an optional `onSelect(item, { navigate })` callback.
- **`footer`** (opt-in): Set `showUser: false` to hide the account menu, or pass `actions` (with `path` or `commandId`) to add compact footer buttons or links.

## 3. Customizing Visual Identity (`src/theme/tokens.css`)

All visual tokens live in `src/theme/tokens.css`:

- **Colors**: Semantic OKLCH custom properties (`--surface`, `--surface-elevated`, `--fg`, `--accent`, `--border`, `--sidebar-bg`, `--chart-1`..`--chart-5`) for light mode, `.dark`, and named palettes (`[data-palette="forest"]`, `[data-palette="dusk"]`).
- **Typography**: `--font-sans`, `--font-mono`, `--font-heading`.
- **Shape & layout**: `--radius`, `--sidebar-width`, `--sidebar-width-icon`, `--header-height`, `--macos-safe-top`, `--macos-safe-leading`.
- **Motion**: `--duration-fast`, `--duration-normal`, `--easing-standard`, `--sidebar-transition-duration`.
- **Scrollbars**: `--scrollbar-size`, `--scrollbar-track` (`transparent` by default, with no border), `--scrollbar-thumb`, `--scrollbar-thumb-hover`, and `--scrollbar-thumb-active`. Default thumb colors mix `--fg` in OKLCH so scrollbars follow light/dark mode and palette changes automatically, or you can override `--scrollbar-thumb*` directly.

To add a brand-new palette:

1. Add `[data-palette="ocean"]` and `.dark[data-palette="ocean"], .dark [data-palette="ocean"]` blocks in `src/theme/tokens.css`.
2. Add `{ id: 'ocean', label: 'Ocean' }` to `palettes` in `src/app.config.ts`.
3. Optionally set `defaultPalette: 'ocean'` in `src/app.config.ts`.

Both `src/theme/tokens.css` and `src/app.config.ts` are listed in `.templatesyncignore`, so upstream template syncs will not overwrite your branding.

### Replacing App Icons & Favicons

Placeholder icons are wired up out of the box for both desktop (`src-tauri/icons/`) and web (`public/favicon.svg`, `public/favicon.ico`, `public/apple-touch-icon.png`, `public/icon-192.png`, `public/icon-512.png`, `public/site.webmanifest`), and both directories are protected in `.templatesyncignore`.

To replace all desktop and web icons from one square `1024x1024` PNG (and optional SVG):

```bash
# 1. Regenerate all Tauri desktop icons (macOS .icns, Windows .ico, PNG sizes)
pnpm exec tauri icon /path/to/app-icon-1024.png
rm -rf src-tauri/icons/ios src-tauri/icons/android

# 2. Refresh web favicon fallback & touch/manifest icons (macOS built-in sips)
cp src-tauri/icons/icon.ico public/favicon.ico
sips -z 180 180 /path/to/app-icon-1024.png --out public/apple-touch-icon.png
sips -z 192 192 /path/to/app-icon-1024.png --out public/icon-192.png
sips -z 512 512 /path/to/app-icon-1024.png --out public/icon-512.png
```

Then replace `public/favicon.svg` with your vector mark and update `theme_color` / `background_color` in `public/site.webmanifest` and `index.html`. Coding agents can also run the bundled `update-app-icons` skill (`.agents/skills/update-app-icons/SKILL.md`).

### Live Design System Showcase

The template ships with an interactive three-page Design System module registered in `src/app.config.ts`:

- **Foundations (`/design-system`)** — live semantic OKLCH token swatches, typography scale, border radii, and surface elevation cards with an inline mode/palette switcher.
- **Components Gallery (`/design-system/components`)** — a responsive 3-column bento gallery of composed application cards (activity bar chart, configuration form, progress metrics, empty state with `AlertDialog` & `Sheet`, key-value summary, recent activity list with `DropdownMenu` & `Tooltip`, interactive preferences, and mini sidebar/skeleton states) driven 100% by `src/theme/tokens.css` and `src/ui/primitives/*`.
- **Typography (`/design-system/typography`)** — long-form prose specimens covering headings, body copy, inline formatting, nested and ordered lists, blockquotes, callouts, fenced code blocks, and compact tables with tabular numerals.

Once you finish customizing your theme or verifying a swapped UI kit in a downstream app, you can cleanly remove the showcase without affecting anything else:

1. Delete `src/features/design-system/` and `src/routes/design-system/`.
2. Remove `designSystemModule` from `src/app.config.ts`.
3. Update `src/features/home/pages/home-page.tsx` and `e2e/smoke.spec.ts` to match your own app's routes, then run `pnpm run check && pnpm run knip`.

## 4. Swapping the UI Kit

The template enforces a strict architectural boundary verified by `src/test/architecture-boundary.test.ts`:

- `src/app/**` and `src/platform/**` are **100% UI-library-agnostic**. They never import `@base-ui/*`, `shadcn`, `lucide-react`, `sonner`, `cmdk`, or `src/ui/**`.
- All UI-kit code is isolated inside `src/ui/` and `src/theme/adapters/shadcn.css`.

To replace shadcn/ui with another component kit (e.g., Mantine, Radix Themes, or custom primitives):

1. Create `src/theme/adapters/<kit>.css` mapping semantic tokens from `src/theme/tokens.css` to your kit's CSS variables, and update the import in `src/styles.css`.
2. Replace `src/ui/primitives/*` and update `src/ui/shell/*` (`AppShell`, `AppSidebar`, `CommandPalette`, `ShortcutSheet`, `PageLayout`, `SettingsLayout`, `ErrorBoundary`, `NotFoundPage`) to render your chosen components while continuing to call the same `@app/*` hooks (`useAppServices`, `useTheme`, `usePreference`, `useCommands`, `useHotkey`).
3. Run `pnpm run check` — the architecture boundary test and all service/platform tests continue to pass untouched.

## 5. Syncing Upstream Template Updates

Downstream apps can pull template updates cleanly without losing app-specific code:

### Local Sync

```bash
pnpm run template:sync -- --dry-run
pnpm run template:sync
pnpm install && pnpm run check
```

`scripts/sync-template.mjs`:

1. Ensures the working tree is clean and configures the `template` remote if missing.
2. Fetches `template/main` and creates a `chore/template-sync-<sha>` branch.
3. Merges upstream changes (using `--allow-unrelated-histories` automatically on the first merge).
4. Restores every path listed in `.templatesyncignore` (`src/app.config.ts`, `src/theme/tokens.css`, `src/features/`, `src/routes/`, `src-tauri/tauri.conf.json`, `src-tauri/icons/`, `README.md`, `CHANGELOG.md`, `.template-meta.json`) from your `HEAD`.
5. Updates `.template-meta.json` with the new upstream commit SHA and template version.

### GitHub Actions Sync

Downstream repos inherit `.github/workflows/template-sync.yml`, an opt-in `workflow_dispatch` workflow (automatically skipped in `glebovsky/desktop-app-template` itself) that runs `pnpm run template:sync` and opens a reviewable pull request.
