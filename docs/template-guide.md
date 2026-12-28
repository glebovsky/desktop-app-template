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
- `.template-meta.json` (`templateCommit`, plus `templatePrefix` when initialized inside a monorepo subdirectory)

3. Verify your environment and quality gates:

```bash
pnpm run doctor
pnpm run check
pnpm run knip
pnpm run build
```

To embed the template inside a subdirectory of an existing monorepo (such as `apps/app`), see [Embedding in an Existing Monorepo (`--prefix`)](#embedding-in-an-existing-monorepo---prefix).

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

Before writing custom markup in `src/features/**` or `src/routes/**`, check [`docs/ui-components.md`](ui-components.md) (or the bundled [`ui-components`](../.agents/skills/ui-components/SKILL.md) agent skill) for the full `@ui/*` primitive catalog, semantic variants, layout slots, and common pitfalls (`Alert`, `Card`, `Tabs`, `InputGroup`, `DataTable`, `DatePicker`/`@ui/lib/date`, `Field`, `Attachment`, `Item`, `Empty`, `ToggleGroup`, `Code`, `Pagination`).

### Using Your Own Icons

Every `icon` field in `src/app.config.ts` (top-level `icon`, modules, `sidebar.headerSwitcher.items`, `sidebar.quickAction`, `sidebar.footer.actions`, and `user.menuItems`) takes a built-in icon ID (`AppIconId` in `src/app/modules/define-module.ts`) or a React component.

To customize the default sidebar brand mark (when `sidebar.headerSwitcher` is not used), set `icon` (and optionally `iconVariant`) on `defineAppConfig()`:

```ts
import { HeartPulseIcon } from 'lucide-react'

// Swap only the icon inside the default 32x32 primary badge (`iconVariant: 'badge'`, default)
export const appConfig: AppConfig = defineAppConfig({
  name: 'Acme Health',
  tagline: 'Workspace',
  storagePrefix: 'acme-health',
  icon: HeartPulseIcon,
  modules: [...],
})

// Or replace the entire 32x32 brand box with a full-color SVG, <img>, or custom badge component
export const appConfig: AppConfig = defineAppConfig({
  name: 'Acme Health',
  tagline: 'Workspace',
  storagePrefix: 'acme-health',
  icon: BrandMark,
  iconVariant: 'bare',
  modules: [...],
})
```

- **`iconVariant: 'badge'`** (default): keeps the `size-8` rounded primary badge (`bg-sidebar-primary`) and renders `icon` at `size-4` inside it, falling back to `'layers'` when `icon` is omitted.
- **`iconVariant: 'bare'`**: removes the primary badge wrapper when `icon` is set and renders your component at full `size-8` (`32×32`) so your app owns the entire brand mark.

To use any [lucide](https://lucide.dev/icons) icon, import it in `src/app.config.ts`:

```ts
import { RocketIcon } from 'lucide-react'

const launchesModule = defineModule({
  id: 'launches',
  label: 'Launches',
  path: '/launches',
  icon: RocketIcon,
  navGroup: 'primary',
})
```

To use your own SVG, put a component in an app-owned path such as `src/features/launches/launch-icon.tsx`, then pass it the same way (`icon: LaunchIcon`):

```tsx
import type { SVGProps } from 'react'

export function LaunchIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden="true"
      {...props}
    >
      <path d="M12 3l7 18-7-4-7 4z" />
    </svg>
  )
}
```

Spread `props` onto the `<svg>`, because the shell passes `className` and `aria-hidden`, and draw with `currentColor` so the icon follows the theme.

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

### Split-Pane Pages (`InnerSidebarLayout`)

For full-bleed split views (Help Centers, documentation readers, split editors, and inspector workspaces), compose with `@ui/shell/inner-sidebar-layout`. `AppShell` and `src/theme/adapters/shadcn.css` coordinate with `[data-slot="inner-sidebar-layout"]` natively — no `calc(100svh - ...)` math or `src/theme/custom.css` overrides are required across `inset`, `sidebar`, and `floating` sidebar variants, optional top headers, floating chrome, or macOS overlay titlebars.

- **`InnerSidebarLayout`** (`mobileBehavior?: 'drawer' | 'collapsible' | 'stacked'`, default `'drawer'`): Full-height desktop (`lg+`) flex split (`lg:flex-row lg:overflow-hidden`) that stacks vertically under `<main>`'s default scroll container on `< lg`. Sets the default mobile behavior for child `InnerSidebar` panes.
- **`InnerSidebar`** (`side?: 'left' | 'right'`, default `'left'`; `mobileBehavior?`; `mobileTitle?`; `mobileTriggerLabel?`; `mobileOpen?`; `onMobileOpenChange?`): Independently scrollable `<aside>` on desktop (`lg+`) with a flush 1px `border-border` divider (`lg:border-r` / `lg:border-l`). Supports left-only, right-only, or simultaneous left + right sidebars. On `< lg` viewports, collapses by default (`mobileBehavior="drawer"`) into a compact bar whose trigger button shows the active `InnerSidebarNavItem` label (or `mobileTriggerLabel` / `mobileTitle` / `aria-label`) and opens the sidebar inside a `Drawer` on `side` (`'left'` or `'right'`); selecting any `InnerSidebarNavItem` closes the drawer automatically. Use `mobileBehavior="collapsible"` for an inline expandable panel instead of a `Drawer`, or `mobileBehavior="stacked"` to keep the sidebar expanded inline on `< lg`.
- **`InnerSidebarNav`, `InnerSidebarNavGroup`, & `InnerSidebarNavItem`**: Navigation wrapper (`<nav>` -> group `<div>` -> `<ul>` -> `<li>`) reusing `SidebarGroupLabel` and `sidebarMenuButtonVariants` from `@ui/primitives/sidebar` so inner sidebar headings, links, and buttons match `AppSidebar` without requiring `SidebarProvider` or coupling to outer sidebar collapse state. Render a single `<InnerSidebarNavGroup>` without `label` for a flat list, or multiple `<InnerSidebarNavGroup label="...">` sections for grouped navigation. Use `render={<NavigationLink to="..." />}` for router links or omit `render` for `<button type="button">` items; `isActive` sets `data-active`, default `aria-current="page"`, and supplies the default compact trigger label on `< lg`. Inside mobile `'drawer'` or `'collapsible'` mode, clicking an enabled `InnerSidebarNavItem` automatically closes the drawer/panel.
- **`InnerSidebarContent`** (`width?: 'narrow' | 'default' | 'wide' | 'full'`, `innerClassName`, `scrollResetKey`): Independently scrollable main pane with a `useLayoutEffect` scroll-to-top reset before paint whenever `scrollResetKey` changes, leaving sibling `InnerSidebar` scroll intact.
- **`InnerSidebarPane`, `InnerSidebarPaneHeader`, `InnerSidebarTopBar`, `InnerSidebarScrollArea`, & `InnerSidebarPaneDock`**: Alternative to `InnerSidebarContent` when the main pane needs a non-scrolling top bar, multiple side-by-side scroll regions, or a bottom dock. In the stacked `< lg` layout, the header and docks stick to the top and bottom (clearing floating shell chrome automatically), and `InnerSidebarPane` updates `--inner-sidebar-pane-inset-top` / `--inner-sidebar-pane-inset-bottom` and optional `onInsetsChange` so content scroll margins stay clear of them.

To keep the inner sidebar persistent and preserve its scroll position across child routes, mount `InnerSidebarLayout` in a parent TanStack Router layout route and pass `scrollResetKey={pathname}` to `InnerSidebarContent`:

```tsx
import { Outlet, useRouterState } from '@tanstack/react-router'
import {
  InnerSidebar,
  InnerSidebarContent,
  InnerSidebarLayout,
  InnerSidebarNav,
  InnerSidebarNavGroup,
  InnerSidebarNavItem,
} from '@ui/shell/inner-sidebar-layout'
import { NavigationLink } from '@ui/shell/navigation-link'
import { BookOpenIcon, FileTextIcon } from 'lucide-react'

const guidePages = [
  { to: '/docs/intro', label: 'Introduction', version: 'v3' },
  { to: '/docs/install', label: 'Installation' },
]

const referencePages = [{ to: '/docs/api', label: 'API reference' }]

export function DocsLayout() {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })

  return (
    <InnerSidebarLayout>
      <InnerSidebar aria-label="Documentation">
        {/* Grouped nav; omit `label` on a single InnerSidebarNavGroup for a flat list */}
        <InnerSidebarNav aria-label="Documentation sections">
          <InnerSidebarNavGroup label="Guides">
            {guidePages.map((item) => (
              <InnerSidebarNavItem
                key={item.to}
                isActive={pathname === item.to}
                render={<NavigationLink to={item.to} />}
              >
                <FileTextIcon aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {item.version ? (
                  <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                    {item.version}
                  </span>
                ) : null}
              </InnerSidebarNavItem>
            ))}
          </InnerSidebarNavGroup>
          <InnerSidebarNavGroup label="Reference">
            {referencePages.map((item) => (
              <InnerSidebarNavItem
                key={item.to}
                isActive={pathname === item.to}
                render={<NavigationLink to={item.to} />}
              >
                <BookOpenIcon aria-hidden="true" />
                <span>{item.label}</span>
              </InnerSidebarNavItem>
            ))}
          </InnerSidebarNavGroup>
        </InnerSidebarNav>
      </InnerSidebar>
      <InnerSidebarContent width="narrow" scrollResetKey={pathname}>
        <Outlet />
      </InnerSidebarContent>
    </InnerSidebarLayout>
  )
}
```

For an ungrouped list, wrap the items in a single `<InnerSidebarNavGroup>` without `label`:

```tsx
<InnerSidebarNav aria-label="Sections">
  <InnerSidebarNavGroup>
    <InnerSidebarNavItem isActive onClick={onSelectOverview}>
      <span>Overview</span>
    </InnerSidebarNavItem>
    <InnerSidebarNavItem onClick={onSelectSettings}>
      <span>Settings</span>
    </InnerSidebarNavItem>
  </InnerSidebarNavGroup>
</InnerSidebarNav>
```

### Viewport and input-capability hooks

`src/features/**` and `src/routes/**` cannot read `window.matchMedia` directly (enforced by `src/test/architecture-boundary.test.ts`). Import the shared hooks under `@ui/hooks/*` instead:

| Hook | Import | Media query | When to use |
| --- | --- | --- | --- |
| `useIsMobile()` | `@ui/hooks/use-mobile` | `(max-width: 767px)` | Narrow viewport layout breakpoints. |
| `useIsTouchDevice()` | `@ui/hooks/use-is-touch-device` | `(pointer: coarse) and (hover: none)` (`TOUCH_PRIMARY_MEDIA_QUERY`) | Input-capability UI such as mobile camera capture (`<input capture="environment">`) vs desktop drag-and-drop, without treating a narrow desktop window as a phone. |

`useIsTouchDevice()` reads the initial value synchronously on mount, updates on media query `change` events, and falls back to `false` when `window.matchMedia` is unavailable.

### Configuring Sidebar Style & Slots

You can configure the shell sidebar declaratively in `src/app.config.ts` under `sidebar` without editing `src/ui/shell/`. `defineAppConfig()` merges your `sidebar` fields onto `defaultSidebarConfig` from `src/app/config/template-defaults.ts`, so partial overrides keep inheriting future upstream defaults:

```ts
export const appConfig: AppConfig = defineAppConfig({
  // ...
  sidebar: {
    variant: 'inset', // 'inset' | 'sidebar' | 'floating'
    collapsible: 'icon', // 'icon' (icon rail) | 'offcanvas'
    groups: [
      { id: 'workspace', label: 'Workspace' },
      { id: 'admin', label: 'Administration' },
    ],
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
    quickAction: {
      label: 'New Note',
      icon: 'sparkles', // or a Lucide icon such as PlusIcon
      path: '/notes/new', // optional route navigation
      // commandId: 'notes.new', // optional registered command
      // onSelect: ({ navigate }) => navigate('/notes/new'), // optional callback
      shortcut: { key: 'n', modifiers: ['primary'] }, // optional tooltip hint
      ariaLabel: 'Create new note', // optional accessible label (defaults to label)
    },
    footer: {
      showUser: true, // set false to hide NavUser
      showSettings: true, // set false to keep Settings in secondary nav instead of the footer icon button
      showSidebarToggle: true, // set false to keep SidebarTrigger in the top header on desktop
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
})
```

- **`variant`**: Choose `'inset'` (rounded content frame on the sidebar canvas), `'sidebar'` (classic flush sidebar with right border), or `'floating'` (elevated floating sidebar card). All three lock the shell to `100svh` with `<main>` as the only vertical scroll container.
- **`collapsible`**: Choose `'icon'` (collapses to a `3rem` icon rail with hover tooltips and flyout menus for sub-navigation groups, matching shadcn `sidebar-07`) or `'offcanvas'` (slides completely offscreen). Both modes keep macOS overlay traffic lights clear of the sidebar header and main header controls, and drop safe-area padding in fullscreen.
- **Precedence and user overrides**: `src/app.config.ts` defines the app's default sidebar style and collapse mode for fresh or reset profiles. Users can override them per device from **Settings -> UI** or the Design System preview bar (`/design-system`, `/design-system/components`), and revert at any time with **Reset to default**. Changing the default values in `src/app.config.ts` automatically invalidates stale overrides stored against the previous default.
- **`groups`** (opt-in): Declare one or more `{ id, label? }` sections for `primary` modules, and assign modules to a section with `group: '<id>'` in `defineModule()`. Groups render in declared order; any group with zero visible modules is omitted (useful when role-based filtering removes admin modules), and omitting `label` (or leaving it blank) renders the group without a heading. Primary modules without `group` (or with an unknown group ID) fall into the first declared group. When `sidebar.groups` is omitted or empty, all `primary` modules render in a single group labeled with `config.tagline`. Secondary modules (`navGroup: 'secondary'`) continue rendering at the bottom with `mt-auto`.
- **`headerSwitcher`** (opt-in): Omit it to show the default app brand link (customizable via top-level `icon` and `iconVariant` in `defineAppConfig()`). Provide `items` (each with an optional `icon`, see [Using Your Own Icons](#using-your-own-icons)) to render a persistent workspace or app switcher dropdown in the sidebar header. Each item supports optional `path` (route navigation) and `commandId` (command execution), and the switcher supports an optional `onSelect(item, { navigate })` callback.
- **`quickAction`** (opt-in): Adds a compact quick-action button next to the sidebar Search button (`[ Search ⌘K ] [ + ]`) when expanded and stacked cleanly below Search in `collapsible="icon"` mode, with desktop tooltips (including an optional `shortcut` hint) and touch-friendly sizing in the mobile drawer. Clicking closes the mobile drawer, navigates if `path` is set, runs `commands.execute(commandId)` if `commandId` is set, and invokes `onSelect?.({ navigate })` if provided. If the sidebar Search button is moved or hidden (`header.commandPalettePlacement: 'header' | 'hidden'`), `quickAction` renders cleanly on its own in the same slot. For custom React controls (such as a popover, dropdown menu, or dialog trigger), pass `sidebarSearchAction?: ReactNode` to `<AppShell>` in `src/routes/__root.tsx` — when provided, it renders in the quick-action slot and takes precedence over `sidebar.quickAction`.
- **`footer`** (opt-in): By default, the sidebar footer renders a compact row with the profile menu trigger (`NavUser`, small avatar + name only), a Settings icon button (automatically promoted out of `secondary` nav when a `settings` / `/settings` module is registered, leaving any other `secondary` modules above the footer), and a sidebar toggle icon button (stacked vertically as Settings -> Toggle -> Profile in icon-collapsed mode). The fallback `SidebarTrigger` hides on desktop while the sidebar is visible and appears automatically on mobile, when collapsed in `offcanvas` mode, or when `showSidebarToggle: false` — inside `<header>` when the top bar is shown, or as a floating top-left button when the top bar is omitted. Set `showUser: false`, `showSettings: false`, or `showSidebarToggle: false` to hide individual footer controls, or pass `actions` (with `path` or `commandId`) to add compact footer buttons or links above the row.

### Configuring Header Chrome & Search Placement

You can configure top header chrome and command-palette button placement declaratively in `src/app.config.ts` under `header`. `defineAppConfig()` merges your `header` fields onto `defaultHeaderConfig` (`{ showBreadcrumbs: false, commandPalettePlacement: 'sidebar' }`):

```ts
export const appConfig: AppConfig = defineAppConfig({
  // ...
  header: {
    showBreadcrumbs: true, // opt in to the top breadcrumb bar (default: false; document.title and route announcements always stay active)
    commandPalettePlacement: 'sidebar', // 'sidebar' (default) | 'header' | 'hidden'; Cmd/Ctrl+K stays active
  },
})
```

- **`showBreadcrumbs`** (default `false`): Opt in to showing the breadcrumb trail in the top header by setting `true`. Page titles (`document.title`) and screen-reader route announcements always update on every navigation regardless of this flag.
- **`commandPalettePlacement`** (default `'sidebar'`): Controls where the search/commands trigger button (default label `"Search"`) renders:
  - `'sidebar'` (default): renders a full-width search trigger in the sidebar right below the app branding header and before the main navigation groups (collapsing into a square icon button with a right-side tooltip in `collapsible="icon"` mode).
  - `'header'`: renders the search/commands button on the right side of the top header bar.
  - `'hidden'`: hides the trigger button completely while keeping `Cmd/Ctrl+K` and `<CommandPalette />` mounted and active.
  - Legacy `showCommandPaletteButton: false` remains supported and resolves to `'hidden'`.
- **Automatic empty top bar removal**: `<header>` renders only when `showBreadcrumbs` is `true` or `commandPalettePlacement === 'header'`. Out of the box (`showBreadcrumbs: false`, `commandPalettePlacement: 'sidebar'`), `<header>` is omitted completely; any needed fallback `SidebarTrigger` floats in the top-left corner (with clean top clearance above `<main>`), any offline status pill floats in the top-right corner, and macOS overlay titlebar safe areas remain intact.
- **User override in Settings**: Users can switch **Settings -> UI -> Command palette button** between `Sidebar`, `Top bar`, and `Hidden` per device (persisted under `shell.header`) and revert with **Reset to default**. Changing `header.commandPalettePlacement` in `src/app.config.ts` automatically invalidates stale overrides stored against the previous default.

## 3. Customizing Visual Identity & App Config

Styling uses five ordered CSS layers in `src/styles.css` so upstream template updates can ship new tokens, built-in palettes, and prose rules without overwriting your app's branding:

1. `src/theme/base-tokens.css` (upstream-synced): built-in semantic OKLCH colors (`--surface`, `--surface-elevated`, `--fg`, `--accent`, `--border`, `--sidebar-bg`, `--chart-1`..`--chart-5`), typography (`--font-sans`, `--font-mono`, `--font-heading`), shape and layout (`--radius`, `--sidebar-width`, `--sidebar-width-icon`, `--header-height`, `--macos-safe-top`), motion (`--duration-fast`, `--duration-normal`, `--easing-standard`, `--sidebar-transition-duration`), scrollbars (`--scrollbar-size`, `--scrollbar-track`, `--scrollbar-thumb*`), and built-in palettes (`default`, `forest`, `dusk`, `glass`, `catppuccin-mocha`, `catppuccin-macchiato`, `catppuccin-frappe`).
2. `src/theme/tokens.css` (app-owned, in `.templatesyncignore`): loaded right after `base-tokens.css`. Override built-in semantic tokens or declare custom palettes here.
3. `src/theme/adapters/shadcn.css` (upstream-synced): maps semantic tokens to UI-kit CSS variables and holds desktop chrome rules.
4. `src/theme/prose.css` (upstream-synced): global `.prose` typography rules in `@layer components` for arbitrary semantic HTML.
5. `src/theme/custom.css` (app-owned, in `.templatesyncignore`): loaded after `prose.css`. Put app-specific utility classes, component overrides, or keyframes here instead of editing `src/styles.css`, `src/theme/prose.css`, or `src/theme/adapters/shadcn.css`.

### Prose Typography (`.prose`, `.eyebrow`, and `<Code>`)

Add `className="prose"` to any container holding semantic HTML (documentation, release notes, legal copy, or rendered Markdown) to style `h1`-`h6`, `p`, `a`, `strong`, `em`, `del`, `mark`, `abbr`, `small`, `code`, `pre`, `kbd`, nested `ul`/`ol`, `dl`/`dt`/`dd`, `blockquote`, `figure`/`figcaption`, `hr`, `img`, and `table` without adding utility classes to every element.

```tsx
<article className="prose">
  <p className="eyebrow">Changelog</p>
  <h2>Release notes</h2>
  <p>
    Links stay underlined with a visible focus ring, and inline <code>code</code>{' '}
    follows the active palette.
  </p>
  <div className="not-prose">
    {/* Embedded UI components ignore prose element rules */}
  </div>
</article>
```

- **Measure.** `.prose` caps line length at `65ch`. Add `.prose-full` (or Tailwind `max-w-none`) when a container already sets its own reading width.
- **Direct lists.** Put `className="prose"` directly on a `<ul>` or `<ol>` (`<ul className="prose">`) to get list markers, indentation, and inline formatting without a wrapper `<div>`, while leaving plain Tailwind-reset lists untouched everywhere else.
- **Eyebrow labels.** Use `className="eyebrow"` on a `<p>` or `<span>` for uppercase muted metadata labels (used by `PageHeader` and inside `.prose`, where an adjacent heading automatically trims its top margin).
- **Standalone inline code.** Outside `.prose`, import `Code` from `@ui/primitives/code` (`<Code>src/theme/tokens.css</Code>`) instead of repeating Tailwind utility strings on `<code>`.
- **Escape hatch.** Wrap embedded UI components in `.not-prose` to stop prose element styles from affecting that subtree.
- **Overrides.** Rules sit in `@layer components` with `:where()` selectors and read only semantic tokens from `base-tokens.css` and `tokens.css`, so Tailwind utilities on individual elements and overrides in `src/theme/custom.css` take precedence without `!important`.

### Overriding Tokens & Adding Custom Palettes

To override built-in tokens (such as the default brand accent or border radius), define them in `src/theme/tokens.css`. Because `tokens.css` loads after `base-tokens.css`, your rules win by cascade while upstream updates to `base-tokens.css` keep flowing in.

To add a brand-new palette while still receiving future upstream palettes:

1. Add `[data-palette="ocean"]` and `.dark[data-palette="ocean"], .dark [data-palette="ocean"]` blocks in `src/theme/tokens.css`.
2. Register it via `extraPalettes` in `defineAppConfig()` inside `src/app.config.ts`:

```ts
export const appConfig: AppConfig = defineAppConfig({
  name: 'Acme Studio',
  tagline: 'Workspace',
  storagePrefix: 'acme-studio',
  extraPalettes: [{ id: 'ocean', label: 'Ocean' }],
  defaultPalette: 'ocean',
  sidebar: { variant: 'floating' },
  modules: [homeModule, settingsModule],
})
```

- `extraPalettes` appends new palettes to `builtInPalettes` from `src/app/config/template-defaults.ts` and overrides matching IDs in place (for example, renaming `forest` to `Pine`).
- Pass explicit `palettes` instead of `extraPalettes` if you want to restrict or completely replace the built-in palette list.
- When using the built-in `glass` palette, configure its ambient gradient fills via `defaultGlassBackdrop`, `extraGlassBackdrops`, or `glassBackdrops` in `defineAppConfig()`, and define both light (`[data-glass-backdrop="<id>"]`) and dark (`.dark[data-glass-backdrop="<id>"], .dark [data-glass-backdrop="<id>"]`) rules for `--glass-swatch` and `--glass-ambient-bg` in `src/theme/tokens.css`.
- `sidebar` deep-merges onto `defaultSidebarConfig` (`{ variant: 'inset', collapsible: 'icon' }`), so overriding `variant` still inherits `collapsible` and any future upstream shell defaults.

`src/theme/tokens.css`, `src/theme/custom.css`, and `src/app.config.ts` are all listed in `.templatesyncignore`, so upstream template syncs never overwrite your branding or app config.

### Localizing & Customizing Shell Labels

All user-visible strings and `aria-label`s in `src/ui/shell/**` (header controls, sidebar submenu toggles, command palette, keyboard shortcut sheet, error boundary, 404 page, user menu, and header switcher) come from `src/app/config/default-shell-labels.json` (exported as frozen `defaultShellLabels` from `src/app/config/shell-labels.ts`). Pass a partial `labels` object to `defineAppConfig()` in `src/app.config.ts` to override any subset without editing `src/ui/**`.

For small tweaks, pass overrides inline:

```ts
export const appConfig: AppConfig = defineAppConfig({
  name: 'Acme Studio',
  tagline: 'Workspace',
  storagePrefix: 'acme-studio',
  labels: {
    appShell: {
      commandsButton: 'Search',
    },
    commandPalette: {
      searchPlaceholder: 'Jump to a view or action...',
      commands: {
        themePalette: 'Theme: {label}',
      },
    },
  },
  modules: [homeModule, settingsModule],
})
```

For full localization (such as a Russian app), copy `src/app/config/default-shell-labels.json` into an app-owned path (for example `src/locales/ru.json`), translate the strings you want to override, and import it into `src/app.config.ts`:

```json
{
  "appShell": {
    "notFoundBreadcrumb": "Не найдено",
    "commandsButton": "Команды",
    "openCommandPaletteAriaLabel": "Открыть палитру команд"
  },
  "sidebar": {
    "toggleSubmenuAriaLabel": "Переключить подменю «{label}»"
  },
  "commandPalette": {
    "searchPlaceholder": "Введите команду или поиск...",
    "empty": "Ничего не найдено.",
    "commands": {
      "themePalette": "Палитра: {label}"
    }
  },
  "errorBoundary": {
    "title": "Что-то пошло не так",
    "retry": "Повторить"
  },
  "notFound": {
    "title": "Страница не найдена",
    "backHome": "На главную"
  }
}
```

```ts
import { defineAppConfig } from '@app/config/template-defaults'
import type { AppConfig } from '@app/modules/define-module'
import ruLabels from './locales/ru.json'

export const appConfig: AppConfig = defineAppConfig({
  name: 'Моё приложение',
  tagline: 'Разделы',
  storagePrefix: 'my-ru-app',
  labels: ruLabels,
  modules: [homeModule, settingsModule],
})
```

- `defineAppConfig()` deep-merges `labels` onto `defaultShellLabels` and ignores `undefined` entries. Any key you omit (including new keys added in future upstream releases) falls back to English automatically on `pnpm run template:sync`.
- Templates such as `sidebar.toggleSubmenuAriaLabel` (`'Toggle {label} submenu'`) and `commandPalette.commands.themePalette` (`'Palette: {label}'`) interpolate `{placeholder}` tokens with `formatLabel()`.
- `src/app.config.ts` is protected by `.templatesyncignore`, and app-added directories like `src/locales/` do not conflict with upstream files during `pnpm run template:sync`.
- `src/app/config/default-shell-labels.json` is the canonical upstream list of shell label keys and English defaults. Copy it as a starting template for a new locale, or keep only the keys you translate and let `defineAppConfig()` inherit the rest.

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
- **Components Gallery (`/design-system/components`)** — a responsive 3-column bento gallery of composed application cards (activity bar chart, configuration form, progress metrics, empty state with `AlertDialog`, `Dialog`, & `Drawer`, key-value summary, recent activity list with `DropdownMenu` & `Tooltip`, interactive preferences, and mini sidebar/skeleton states) driven 100% by semantic tokens (`src/theme/base-tokens.css` + `src/theme/tokens.css`) and `src/ui/primitives/*`.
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

1. Create `src/theme/adapters/<kit>.css` mapping semantic tokens from `src/theme/base-tokens.css` and `src/theme/tokens.css` to your kit's CSS variables, and update the import in `src/styles.css`.
2. Replace `src/ui/primitives/*` and update `src/ui/shell/*` (`AppShell`, `AppSidebar`, `CloseGuardDialog`, `CommandPalette`, `ShortcutSheet`, `UpdateNotifier`, `PageLayout`, `InnerSidebarLayout`, `SettingsLayout`, `ErrorBoundary`, `NotFoundPage`) to render your chosen components while continuing to call the same `@app/*` hooks (`useAppServices`, `useTheme`, `usePreference`, `useCommands`, `useHotkey`, `useUpdates`, `useOnlineStatus`, `useCloseGuard`).
3. Run `pnpm run check` — the architecture boundary test and all service/platform tests continue to pass untouched.

## 5. Syncing Upstream Template Updates

Downstream apps can pull template updates cleanly without losing app-specific code.

### File Ownership (Upstream-Synced vs App-Owned)

| Path | Ownership | Sync behavior (`pnpm run template:sync`) |
| --- | --- | --- |
| `src/theme/base-tokens.css` | Upstream-synced | Updated automatically (new tokens and built-in palettes flow in) |
| `src/theme/adapters/shadcn.css`, `src/theme/prose.css`, `src/styles.css` | Upstream-synced | Updated automatically (UI-kit adapter, `.prose` typography, import order, scrollbars) |
| `src/app/config/template-defaults.ts`, `src/app/config/shell-labels.ts`, `src/app/config/default-shell-labels.json` | Upstream-synced | Updated automatically (`builtInPalettes`, `defaultSidebarConfig`, `defaultHeaderConfig`, `defaultShellLabels`, `defineAppConfig()`) |
| `src/app/**`, `src/platform/**`, `src/ui/**` | Upstream-synced | Updated automatically (services, platform adapters, primitives, shell) |
| `docs/**`, `.agents/skills/**`, `.claude/skills/**`, `CLAUDE.md`, `AGENTS.md` | Upstream-synced | Updated automatically (template & UI component guides, bundled agent skills, and template instructions) |
| `src-tauri/src/**`, `src-tauri/capabilities/**` | Upstream-synced | Updated automatically (Rust shell and least-privilege capabilities) |
| `scripts/**`, `.github/workflows/**` | Upstream-synced | Updated automatically (init, sync, doctor, and CI workflow files) |
| `src/app.config.ts` | App-owned (`.templatesyncignore`) | Preserved from your `HEAD` (use `defineAppConfig()` to inherit defaults) |
| `src/theme/tokens.css` | App-owned (`.templatesyncignore`) | Preserved from your `HEAD` (token overrides and custom palettes) |
| `src/theme/custom.css` | App-owned (`.templatesyncignore`) | Preserved from your `HEAD` (per-app custom CSS rules) |
| `src/features/`, `src/routes/` | App-owned (`.templatesyncignore`) | Preserved from your `HEAD` (feature pages and route adapters) |
| `src-tauri/tauri.conf.json`, `src-tauri/icons/`, `public/`, `index.html` | App-owned (`.templatesyncignore`) | Preserved from your `HEAD` (app identity, icons, and web entry) |
| `README.md`, `CHANGELOG.md`, `.template-meta.json` | App-owned (`.templatesyncignore`) | Preserved from your `HEAD` (`.template-meta.json` commit/version updated by script) |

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
4. Restores every path listed in `.templatesyncignore` (`src/app.config.ts`, `src/theme/tokens.css`, `src/theme/custom.css`, `src/features/`, `src/routes/`, `src-tauri/tauri.conf.json`, `src-tauri/icons/`, `public/`, `index.html`, `README.md`, `CHANGELOG.md`, `.template-meta.json`) from your `HEAD`.
5. Updates `.template-meta.json` with the new upstream commit SHA and template version.

### Selectively Porting Changes Inside Protected Paths

If an upstream release improves an example inside a protected directory (such as `src/features/settings/` or `src/routes/`), `template:sync` intentionally leaves your version untouched. After fetching `template/main`, inspect the upstream diff for any protected path and port only what you want:

```bash
git diff HEAD..template/main -- src/features/settings/
git show template/main:src/features/settings/pages/settings-page.tsx
```

### Upgrading an Existing Pre-Layered App (One-Time Migration)

Downstream apps created before `defineAppConfig()` and `src/theme/base-tokens.css` keep their protected `src/app.config.ts` and `src/theme/tokens.css` on their first `pnpm run template:sync`. That first sync adds `src/theme/base-tokens.css`, `src/theme/custom.css`, and `src/app/config/template-defaults.ts`, updates `src/styles.css` and `.templatesyncignore`, and prints a `[hint]` line when `src/app.config.ts` does not call `defineAppConfig()`.

To opt into automatic upstream theme and shell config inheritance, complete this one-time migration after syncing:

1. **Wrap `src/app.config.ts` in `defineAppConfig()`**: import `defineAppConfig` from `@app/config/template-defaults`, wrap your exported `appConfig` object in `defineAppConfig({ ... })`, drop unchanged built-in `palettes` (`default`, `forest`, `dusk`) and `sidebar` defaults, and move any custom palettes into `extraPalettes`.
2. **Trim unchanged built-in blocks from `src/theme/tokens.css`**: delete any unmodified built-in token rules and `default`/`forest`/`dusk` palette blocks from `src/theme/tokens.css` so only your per-app overrides and custom palettes remain, leaving `src/theme/base-tokens.css` to deliver future upstream updates underneath.

### Embedding in an Existing Monorepo (`--prefix`)

You can embed `glebovsky/desktop-app-template` inside a subfolder of an existing monorepo (for example `apps/app` alongside `apps/site` or a backend service) without moving your repo root or disturbing sibling packages.

1. Add the `template` remote and import the template into a subfolder:

```bash
git remote add template https://github.com/glebovsky/desktop-app-template.git
git fetch template main
git subtree add --prefix=apps/app template main --squash
```

2. Initialize the app inside the subfolder. `scripts/init-app.mjs` auto-detects the relative subfolder path and stores `templatePrefix: "apps/app"` in `apps/app/.template-meta.json`:

```bash
node apps/app/scripts/init-app.mjs \
  --root apps/app \
  --name "My App" \
  --slug my-app \
  --identifier com.acme.myapp
```

3. Wire the app into your monorepo workspace:

- Add `apps/app` (or `apps/*`) to your root `pnpm-workspace.yaml` and run `pnpm install` from the monorepo root.
- If the monorepo owns CI workflows at the root `.github/`, add `.github/` to `apps/app/.templatesyncignore` so upstream workflow files do not land under `apps/app/.github/`.
- Commit your initialized subfolder and workspace changes.

4. Sync future upstream updates using either the auto-detected subfolder or an explicit `--prefix` flag:

```bash
# Auto-detected from apps/app/.template-meta.json or the subfolder path
pnpm --dir apps/app run template:sync -- --dry-run
pnpm --dir apps/app run template:sync

# Or run from the monorepo root with --prefix
node apps/app/scripts/sync-template.mjs --prefix apps/app --dry-run
node apps/app/scripts/sync-template.mjs --prefix apps/app
```

Prefixed sync scopes upstream additions, edits, and deletions strictly to `<prefix>/`. Sibling directories (`apps/site/`) and root monorepo files (`pnpm-workspace.yaml`, root `package.json`, root `.github/`) are never modified, and every path listed in `<prefix>/.templatesyncignore` is restored from `HEAD`.

### GitHub Actions Sync

Downstream repos inherit `.github/workflows/template-sync.yml`, an opt-in `workflow_dispatch` workflow (automatically skipped in `glebovsky/desktop-app-template` itself) that runs `pnpm run template:sync` and opens a reviewable pull request. For monorepos, copy `.github/workflows/template-sync.yml` to the monorepo root `.github/workflows/` and pass the `prefix` workflow input (such as `apps/app`) when triggering it.

## 6. Web Deploy Update Detection

Production web builds automatically detect newly deployed versions without requiring a service worker or extra chrome in the header/sidebar:

1. **Build manifest (`vite.config.ts`)**: `pnpm run build` generates a unique `__APP_BUILD_ID__` (overridable via `APP_BUILD_ID`, otherwise derived from `package.json` `version`, timestamp, and random bytes) and emits `dist/version.json`:

```json
{
  "buildId": "1.0.0-m4x9a1-9f3c2b1a",
  "version": "1.0.0",
  "builtAt": "2026-01-01T00:00:00.000Z"
}
```

2. **Background detection (`src/platform/browser/browser-update-service.ts`)**:
   - Stays dormant in development (`import.meta.env.DEV` or `__APP_BUILD_ID__ === 'dev'`).
   - In production builds, polls `${baseUrl}version.json` with `cache: 'no-store'` every 5 minutes and when the tab returns to `visible` (throttled to at most once every 30 seconds).
   - Listens for Vite's `vite:preloadError` event so stale lazy-loaded chunks immediately prompt a reload.
   - Ignores transient offline, network, or parse errors during background checks.
3. **Toast notification (`src/ui/shell/update-notifier.tsx`)**:
   - Mounted inside `AppShell`, displaying a persistent Sonner toast (`Refresh` + `Dismiss`) when a newer `buildId` is detected.
   - Dismissing suppresses repeat toasts for that `buildId` until an even newer build deploys or `vite:preloadError` fires.
   - Customize or localize all update toast strings via `labels.updates` in `defineAppConfig()` inside `src/app.config.ts`.

### Hosting Headers for `version.json`

Configure your web host or CDN so `version.json` is always revalidated while hashed files under `assets/` remain immutably cached:

```http
# /version.json
Cache-Control: no-cache

# /assets/*
Cache-Control: public, max-age=31536000, immutable
```

For reproducible CI builds (such as pinning the build ID to a Git commit SHA), set `APP_BUILD_ID` during `pnpm run build`:

```bash
APP_BUILD_ID="$(git rev-parse --short HEAD)" pnpm run build
```

### Calling an API (CSP connect-src)

Web and desktop production builds enforce the same Content Security Policy. `app.security.csp` in `src-tauri/tauri.conf.json` is the only place you write it. The template allows requests to the app's own origin and to Tauri IPC, so a `fetch` to any other origin fails on both targets until you allow it.

To call an API, add its origin to `connect-src` in both `csp` and `devCsp`:

```json
{
  "app": {
    "security": {
      "csp": "default-src 'self'; connect-src 'self' ipc: http://ipc.localhost https://api.example.com; img-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; font-src 'self'",
      "devCsp": "default-src 'self'; connect-src 'self' ipc: http://ipc.localhost https://api.example.com http://localhost:1420 ws://localhost:1420; img-src 'self'; script-src 'self' http://localhost:1420; style-src 'self'; style-src-attr 'unsafe-inline'; font-src 'self'",
      "freezePrototype": true
    }
  }
}
```

That is the whole change:

- **Desktop.** Tauri sends `csp` as a response header and adds its own nonces and hashes. Keep `ipc:` and `http://ipc.localhost` in `connect-src`. Without them Tauri IPC fails its first request and falls back to a slower channel.
- **Web.** `pnpm run build` reads `csp` and writes it into `dist/index.html` as a `<meta http-equiv="Content-Security-Policy">` tag (the `app-csp-meta` plugin in `vite.config.ts`). The plugin removes the Tauri-only sources (`ipc:`, `asset:`, `http://ipc.localhost`) and the directives a meta tag cannot carry (`frame-ancestors`, `report-uri`, `sandbox`). It writes nothing in `vite dev`, and nothing when the Tauri CLI runs the build. A web build fails if `csp` is missing or empty, so it cannot ship without a policy.
- **Checks.** `src/test/csp-parity.test.ts` fails `pnpm run check` and names the origin when you add it to `csp` but not `devCsp`. It also rejects wildcards, `http:` and `ws:` origins, and `localhost` in production `connect-src`. `e2e/csp.spec.ts` fails `pnpm run test:e2e` when a smoke route reports a CSP violation.

`style-src 'self'` blocks `<style>` elements that a library adds at runtime, and `script-src 'self'` blocks `eval`. If a new dependency trips either rule, load its CSS as a file (see `src/ui/primitives/sonner.tsx`) and leave the policy as it is.

#### Sending the Policy as a Response Header

A meta tag cannot carry `frame-ancestors`, so the web build alone does not stop another site from framing your app. In production, send the policy as a response header from your host or CDN and add `frame-ancestors`. Copy the `content` value of the meta tag in `dist/index.html` and append the directive:

```http
# /*
Content-Security-Policy: default-src 'self'; connect-src 'self' https://api.example.com; img-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; font-src 'self'; frame-ancestors 'none'
```

The browser enforces the header and the meta tag together, and a request must pass both. Update the header whenever you change `connect-src`.

**Migrating an existing app.** `src-tauri/tauri.conf.json` is in `.templatesyncignore`, so `pnpm run template:sync` does not change your policy. After syncing, add `connect-src 'self' ipc: http://ipc.localhost` to `csp`, and the same sources plus your dev server entries to `devCsp`.

### Freezing `Object.prototype`

`app.security.freezePrototype` is set to `true` in `src-tauri/tauri.conf.json`. Tauri runs `Object.freeze(Object.prototype)` as an initialization script on every webview before frontend code runs, in both `tauri:dev` and `tauri:build`. Any script or dependency that tries to add or overwrite a property on `Object.prototype` has the write blocked instead of mutating shared prototypes; strict-mode code (including ES modules) throws a `TypeError`, while non-strict classic scripts silently ignore the assignment.

`src/platform/desktop/tauri-config.test.ts` fails `pnpm run check` if `freezePrototype` is removed or set to `false`.

**Migrating an existing app.** `src-tauri/tauri.conf.json` is in `.templatesyncignore`, so `pnpm run template:sync` will not enable `freezePrototype` in an existing downstream app, and the synced test in `src/platform/desktop/tauri-config.test.ts` will fail until you update your config. Add `"freezePrototype": true` under `app.security` in `src-tauri/tauri.conf.json`:

```json
{
  "app": {
    "security": {
      "freezePrototype": true
    }
  }
}
```

Then build and exercise your app routes, dialogs, and third-party widgets on desktop, watching the console and desktop log for `Cannot assign to read only property` errors. If an app-specific dependency writes to `Object.prototype`, replace it before shipping; only turn `freezePrototype` off and adjust `tauri-config.test.ts` if you cannot drop that dependency.

## 7. Configuring Desktop Auto-Updates

Desktop auto-updates are built behind a Rust-owned `tauri-plugin-updater` facade (`src-tauri/src/desktop_updater.rs`) with three narrow custom commands (`desktop_updater_status`, `desktop_check_for_update`, `desktop_install_update`) scoped via `src-tauri/permissions/desktop-updater.toml`. No JavaScript updater or process plugins (`@tauri-apps/plugin-updater`, `@tauri-apps/plugin-process`, or `tauri-plugin-process`) are installed or exposed to the webview.

### Safe Dormant Default

Fresh template checkouts and downstream apps without updater keys boot cleanly without errors:

- `src-tauri/tauri.conf.json` intentionally omits `plugins.updater`.
- At startup, Rust checks `is_updater_configured()` for both a non-empty `pubkey` and at least one non-empty `endpoints` URL.
- When unconfigured, `tauri-plugin-updater` is not registered, no background update requests are sent, the macOS **Check for Updates...** menu item is disabled, the Command Palette omits **Check for updates**, and **Settings -> Environment -> Updates** shows a muted **Not configured** badge.
- Because `src-tauri/tauri.conf.json` is listed in `.templatesyncignore`, running `pnpm run template:sync` preserves your app's updater keys and endpoints (or leaves unconfigured apps safely dormant).

### Enabling Signed Releases

1. Generate a Tauri updater signing keypair (keep the private key out of git and store it in your CI secret manager):

```bash
pnpm exec tauri signer generate -w ~/.tauri/my-app.key
```

2. Enable updater artifact generation and configure `plugins.updater` in `src-tauri/tauri.conf.json` (for example pointing to a GitHub Releases `latest.json` manifest):

```json
{
  "bundle": {
    "createUpdaterArtifacts": true
  },
  "plugins": {
    "updater": {
      "pubkey": "CONTENT_OF_YOUR_PUBLIC_KEY",
      "endpoints": [
        "https://github.com/<owner>/<repo>/releases/latest/download/latest.json"
      ]
    }
  }
}
```

3. Provide `TAURI_SIGNING_PRIVATE_KEY` (and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` if set) in your release build environment when running `pnpm run tauri:build`, then publish the generated updater bundles, `.sig` signatures, and `latest.json` manifest to your release endpoint.

Once configured, the desktop app automatically checks for updates shortly after startup and every 4 hours, lets users trigger manual checks from **Settings -> Environment**, the Command Palette, or the macOS app menu (**Check for Updates...**), streams download progress in the update toast, verifies signatures via `tauri-plugin-updater`, and restarts from Rust after installation.

## 8. Logging and error reporting

`AppServices.log` records render crashes, uncaught `window` errors, and unhandled promise rejections on both targets. Each one becomes a single `error` entry with the message, an ISO timestamp, a `context` record, and the serialized error (`name`, `message`, `stack`).

| Source | Where it is captured | `context.source` |
| --- | --- | --- |
| Render error under `ErrorBoundary` | `src/ui/shell/error-boundary.tsx` | `error-boundary` |
| Render error caught by a route `errorComponent` | `defaultOnCatch` on `RouterProvider` in `src/main.tsx` | `route-error-boundary` |
| Uncaught `window` error | `src/platform/browser/native-browser-error-source.ts` | `window.error` |
| Unhandled promise rejection | `src/platform/browser/native-browser-error-source.ts` | `unhandledrejection` |

`src/main.tsx` calls `log.start()` before the first render, so a crash during that render is recorded too.

### Writing your own entries

Feature code reads the service from `useAppServices()` and stays platform-agnostic:

```tsx
import { useAppServices } from '@app/providers'

export function ExportButton() {
  const { log } = useAppServices()

  const handleExport = async () => {
    try {
      await exportReport()
      log.info('Report exported', { format: 'csv' })
    } catch (error) {
      log.captureException(error, { action: 'export-report' })
    }
  }

  return <button onClick={handleExport}>Export</button>
}
```

`debug`, `info`, `warn`, and `error` take a message and an optional context record. `captureException` accepts any thrown value, including strings and plain objects.

### Keep secrets and personal data out of entries

The log service writes what it is given. The message, the error stack, the React component stack, and every value in `context` go to the console and, on desktop, to stdout and the log file as plain text. Nothing is redacted, and the file stays on disk after the app quits.

- Do not put tokens, passwords, API keys, request headers, or personal data in a message or in `context`. `log.error('request failed', { authorization })` stores that header in the file.
- An error can carry such data without you passing it. Its message or stack may include a URL with query values or a local file path. Where that can happen, catch the error and log a cleaned message instead of the raw error.
- A listener attached with `log.subscribe` receives the same unredacted entries. Mask or remove sensitive fields in that listener before an entry leaves the machine.

### Where entries go

On the web, entries go to the browser console.

On desktop, entries go to the webview console and to the Rust command `desktop_log` (`src-tauri/src/desktop_log.rs`), which writes them through `tauri-plugin-log` with the `webview` target. The plugin prints to stdout and appends to `<productName>.log` in the OS log directory:

| OS | Log directory |
| --- | --- |
| macOS | `~/Library/Logs/<identifier>/` |
| Windows | `%LOCALAPPDATA%\<identifier>\logs\` |
| Linux | `$XDG_DATA_HOME/<identifier>/logs/` or `~/.local/share/<identifier>/logs/` |

`<productName>` and `<identifier>` come from `src-tauri/tauri.conf.json`. The template's defaults give `~/Library/Logs/com.example.desktopapp/Desktop App.log` on macOS. A line looks like this:

```text
[2026-01-01][10:00:00][webview][ERROR] boom error={"name":"Error","message":"boom","stack":"..."} context={"source":"window.error"}
```

The desktop file has these limits:

- `desktop_log` cuts each message to 8 KB, replaces line breaks with spaces, and removes control characters and Unicode bidirectional formatting characters. One entry is always one line and cannot be reordered to look like another entry.
- `desktop_log` accepts a burst of 50 `debug`, `info`, and `warn` entries, then 10 per second. `error` entries have their own allowance of 20, then 5 per second, so lower levels cannot crowd out an error. Entries below the backend's level cost nothing. The command drops the rest and writes one `N webview log entries dropped by the rate limit` line before the next entry it accepts, or when the app exits.
- Release builds log at `Info` and above, so `debug` entries reach the file only in development builds.
- `tauri-plugin-log` keeps one file. Once the file passes 40 KB the plugin deletes it and starts over. Change that with `max_file_size` and `rotation_strategy` on `tauri_plugin_log::Builder` in `src-tauri/src/lib.rs`.

The webview can only call `desktop_log`. `@tauri-apps/plugin-log` is not installed and `log:default` is not granted. The command is scoped by `src-tauri/permissions/desktop-log.toml`.

### Attaching a remote reporter

`log.subscribe` receives every entry and returns an unsubscribe function. Forward the entries you want from your app's entry point or a module-level effect. The template ships no vendor SDK.

```ts
import * as Sentry from '@sentry/browser'

import type { LogService } from '@app/services/log-service'

export function attachRemoteReporter(log: LogService): () => void {
  return log.subscribe((entry) => {
    if (entry.level !== 'error') return

    Sentry.captureMessage(entry.message, {
      level: 'error',
      extra: { ...entry.context, stack: entry.error?.stack },
    })
  })
}
```

A listener that throws does not stop the sinks or the other listeners. An entry a listener logs while it handles another entry is delivered after that one. A listener that logs in response to its own entries is cut off after three levels, or after 50 queued entries, and the service adds a `warn` entry with the number it dropped. If a listener logs again while it handles that warning, the service drops that entry too and reports it to the sinks in a second warning.

This listener is also where redaction belongs. Entries arrive unredacted, so mask or remove sensitive `context` fields here before sending them.

Tests and stories that build `AppServices` by hand can pass `createNoopLogService()` from `@app/services/log-service`.

## 9. External links

A link that leaves the app goes through `platform.openExternal(url)`. It opens a new browser tab on the web and the system default handler on desktop (the default browser for `https:`, the mail client for `mailto:`).

```tsx
import { useAppServices } from '@app/providers'

export function HelpButton() {
  const { platform } = useAppServices()

  return (
    <button
      type="button"
      onClick={() => void platform.openExternal('https://example.com/help')}
    >
      Help
    </button>
  )
}
```

`openExternal` never throws. Its result means this:

| Result | Meaning |
| --- | --- |
| `false` | The URL was rejected, or the platform reported a failure. On desktop that covers the Rust check, the rate limit, and a system opener that failed. |
| `true` | The request was handed to the platform. It does not prove that anything opened. |

A browser cannot report a blocked popup. The tab opens with `noopener,noreferrer`, so the new page cannot reach the app through `window.opener`. With `noopener`, `window.open` returns `null` whether the tab opened or the popup blocker stopped it, so the web adapter resolves `true` in both cases. Call `openExternal` from a user gesture such as a click handler, where browsers allow popups.

For a link in text, use `ExternalLink` from `@ui/shell/external-link`:

```tsx
import { ExternalLink } from '@ui/shell/external-link'

<ExternalLink href="https://example.com/docs" className="underline">
  Read the docs
</ExternalLink>
```

It renders `<a href target="_blank" rel="noopener noreferrer">`, so the URL can be copied and screen readers announce a link. On the web the browser opens the tab. On desktop the component cancels a click or a middle click and calls `openExternal`. Your own `onClick` and `onAuxClick` handlers still run first, and calling `preventDefault()` in one stops the open. The Home page has one (`src/features/home/pages/home-page.tsx`).

The webview's context menu ("Open Link", "Open Link in New Window") and a link dragged onto the window do not go through the component, and they do nothing on desktop. The [navigation lock](#navigation-lock) cancels the navigation, and the webview has no new-window handler, so it opens no second window.

### Which URLs open

Only `https:` and `mailto:` URLs of at most 2048 bytes open. `http:`, `file:`, `javascript:`, `tel:`, custom schemes, and anything `URL` cannot parse are refused. A longer URL is refused, not cut. The limit applies to the string you pass and to the normalized URL, which grows when the parser percent-encodes characters.

| Check | Where | On refusal |
| --- | --- | --- |
| `checkExternalUrl` | `src/app/services/external-url.ts`, used by both adapters and by `ExternalLink` | `openExternal` resolves `false` and logs a `warn` entry with the reason (`malformed`, `too-long`, or `protocol-not-allowed` with the protocol). `ExternalLink` renders an anchor without `href`, which is plain text. |
| `validate_external_url` | `src-tauri/src/desktop_open_external.rs` | The command returns `invalidUrl`, `urlTooLong`, or `schemeNotAllowed`, and `openExternal` resolves `false`. |

Rust repeats the check because a compromised webview can call the command directly. It checks the length before it parses, so it never parses an oversized string. Both sides open the URL as the parser normalized it, not the string they received.

To allow another scheme, add it to `EXTERNAL_URL_PROTOCOLS` in `external-url.ts` and to `ALLOWED_EXTERNAL_SCHEMES` in `desktop_open_external.rs`. To change the length limit, change `MAX_EXTERNAL_URL_BYTES` in both files. Think twice about `http:` and `file:`. An `http:` link can be rewritten on the network, and `file:` lets a webview bug open local files in whatever app handles them.

### Desktop rate limit

`desktop_open_external` opens at most 5 URLs in a burst, then 1 per second (`OPEN_EXTERNAL_BURST_CAPACITY` and `OPEN_EXTERNAL_REFILL_PER_SECOND`). A call past the limit returns `rateLimited`, opens nothing, and `openExternal` resolves `false`. Without the limit a compromised webview could call the command in a loop and fill the screen with browser tabs or mail drafts. A rejected URL does not use up the allowance. The web has no such limit, because the browser's popup blocker does that job.

### What reaches the log

The `warn` entries from `openExternal` never contain the URL, because a URL can carry a token. The Rust command returns fixed messages only. When the system opener fails, the webview gets `openFailed` with the text `The system could not open the URL`, and the Rust log gets one line with the error kind, for example `io error, NotFound`. The opener's own error text is dropped, because it includes the launcher's command line, which ends with the URL.

### Desktop permissions

The webview can call one command, `desktop_open_external`, scoped by `src-tauri/permissions/desktop-open-external.toml`. The command uses the Rust function `tauri_plugin_opener::open_url`. The opener plugin itself is not registered in `src-tauri/src/lib.rs`, `@tauri-apps/plugin-opener` is not installed, and no `opener:*` permission is granted, so the webview cannot open paths, reveal files, or pick the program that opens a URL. `src/platform/desktop/tauri-config.test.ts` fails `pnpm run check` if any of that changes.

### Navigation lock

On desktop the `main` webview stays on the app's own origin. `src-tauri/src/navigation_lock.rs` registers a Tauri plugin whose `on_navigation` hook cancels every navigation to another origin. A plain `<a href="https://...">`, `location.href = '...'`, a form post, and a redirect all do nothing instead of replacing the app with a web page that could then reach Tauri IPC.

The allowed origin is the one Tauri loads the app from:

| Build | Platform | Allowed origin |
| --- | --- | --- |
| `pnpm run tauri:dev` | all | `build.devUrl` (`http://localhost:1420`) |
| `pnpm run tauri:build` | macOS, Linux | `tauri://localhost` |
| `pnpm run tauri:build` | Windows | `http://tauri.localhost`, or `https://tauri.localhost` when the window sets `useHttpsScheme` |

Scheme, host, and port must all match. A URL without a host (`about:blank`, `data:`, `blob:`, `mailto:`) never matches.

Things to know when you build on it:

- The lock covers the `main` webview only, the one with IPC capabilities. A window you create with another label can load any URL.
- On macOS, WebKit reports iframe loads to the same hook, so the lock also blocks a cross-origin `<iframe>`. To embed one, allow its origin in `is_navigation_allowed` and in `frame-src` of the CSP.
- A blocked navigation writes a `debug` line with the scheme and host. Release builds log at `Info` and above, so the line appears only in development builds. Otherwise a page could fill the log file by navigating in a loop.
- In-app routing is not affected. TanStack Router uses the History API, which is not a navigation.

## 10. Fetching data

Server state uses `@tanstack/react-query` wired to `AppServices.connectivity` and `AppServices.activity`. Network calls stay behind a service method instead of calling `fetch` directly inside `src/features/**`.

### QueryClient defaults

`src/app/query/query-client.ts` creates the `QueryClient` that `AppProviders` mounts in `src/app/providers.tsx`:

| Option | Default | Why |
| --- | --- | --- |
| `staleTime` | `30_000` (30 seconds) | Matches `defaultPreloadStaleTime` on the router so route switches reuse recent data without refetching immediately. |
| `retry` | `1` | Recovers from a single transient failure without stalling error UI for several seconds. |
| `refetchOnWindowFocus` | `true` | Refreshes stale queries when the user returns to the window or tab. |

Change these defaults in `createAppQueryClient()` when your app needs a different caching or retry policy.

### Connectivity and focus wiring

`AppProviders` calls `connectQueryManagers()` in a layout effect before child queries subscribe, and cleans up the subscriptions on unmount:

- **`onlineManager` -> `AppServices.connectivity`.** `ConnectivityService` (`src/app/services/connectivity-service.ts`) wraps `navigator.onLine` and `window` `online` and `offline` events via `src/platform/browser/native-browser-connectivity-source.ts` on both web and desktop. Going offline marks `onlineManager` offline so queries pause instead of failing immediately, and `AppShell` renders an `Offline` status badge in the header (localized under `labels.appShell.offlineBadge` and `labels.appShell.offlineBadgeAriaLabel`). Coming back online clears the badge and resumes paused queries.
- **`focusManager` -> `AppServices.activity`.** Desktop webviews do not always deliver DOM `focus` and `blur` events reliably when switching native windows. `ActivityService` combines browser `focus`, `blur`, and `visibilitychange` events with Tauri `onFocusChanged`, window minimize, screen lock/unlock, and system suspend/wake signals so `refetchOnWindowFocus` tracks real window focus on both targets.

Components that need the current connection state call `useOnlineStatus()` from `@app/connectivity/use-online-status`. Tests and stories that construct `AppServices` by hand can pass `createNoopConnectivityService()` from `@app/services/connectivity-service`.

### Putting requests behind a service

Keep `src/features/**` and `src/routes/**` free of raw `fetch` calls and browser globals. Add a typed method on `PlatformService` or a dedicated domain service under `src/app/services/`, implement the HTTP call under `src/platform/`, and call the service method inside `useQuery`:

```tsx
import { useOnlineStatus } from '@app/connectivity/use-online-status'
import { useAppServices } from '@app/providers'
import { useQuery } from '@tanstack/react-query'

export function BuildInfo() {
  const { platform } = useAppServices()
  const isOnline = useOnlineStatus()
  const query = useQuery({
    queryKey: ['app', 'build-manifest'],
    queryFn: ({ signal }) => platform.getBuildManifest(signal),
  })

  if (query.isPending && (!isOnline || query.isPaused)) {
    return <p>Offline. Waiting for a connection.</p>
  }
  if (query.isPending) return <p>Loading...</p>
  if (query.isError) return <p>{query.error.message}</p>
  return <p>{query.data.version}</p>
}
```

Pass the `signal` from `queryFn` through to `fetch` so TanStack Query can cancel in-flight requests when a view unmounts or a key changes. See `src/features/home/components/build-manifest-card.tsx` for the full working example with loading, error, offline, and loaded states reading the app's own `version.json` (served in both `pnpm run dev` and production builds by `createBuildManifestPlugin()` in `vite.config.ts`).

To call an external API origin rather than same-origin assets, add that origin to `connect-src` in `src-tauri/tauri.conf.json`. See [Calling an API (CSP connect-src)](#calling-an-api-csp-connect-src) in section 6.

## 11. Unsaved changes

`AppServices.closeGuard` lets any feature mark dirty state once and have both web and desktop ask before discarding work.

### Guarding a view

Call `useCloseGuard(active)` from `@app/close-guard/use-close-guard` inside any component that holds unsaved changes:

```tsx
import { useCloseGuard } from '@app/close-guard/use-close-guard'
import { useState } from 'react'

export function NoteEditor() {
  const [dirty, setDirty] = useState(false)

  useCloseGuard(dirty)

  return (
    <textarea
      onChange={() => setDirty(true)}
      aria-label="Note body"
    />
  )
}
```

Multiple views can hold active guards at the same time. `CloseGuardService` reference-counts `register()` calls, so two dirty editors need two releases before the guard clears. Each returned release function is idempotent and decrements the count at most once.

Non-React code can use `closeGuard.register()`, `closeGuard.hasActiveGuards()`, and `closeGuard.subscribe(listener)` directly through `AppServices`. Tests and stories that construct `AppServices` by hand can pass `createNoopCloseGuardService()` from `@app/services/close-guard-service`.

To try the guard without writing code, open `/design-system/components` and toggle **Simulate unsaved changes** in the **Workspace Preferences** card.

### How web and desktop handle a guarded close

| Target | When a guard is active | When no guard is active |
| --- | --- | --- |
| Web (`native-browser-close-guard-adapter.ts`) | Attaches one `window` `beforeunload` listener that calls `event.preventDefault()` and sets `event.returnValue = ''`, so the browser shows its own confirmation prompt on tab close, reload, or cross-document navigation. `subscribeCloseRequested` never fires on web. | Removes the `beforeunload` listener immediately, leaving the page eligible for browser back/forward cache. |
| Desktop (`tauri-close-guard-adapter.ts` + `src-tauri/src/desktop_close_guard.rs`) | Calls `desktop_set_close_guard(true)`. Rust intercepts `WindowEvent::CloseRequested` on `main` (close button and `Cmd+W`), the custom `Quit` menu item (`Cmd+Q` and app menu on macOS), and `RunEvent::ExitRequested`, records whether to close the window or quit the app, focuses `main` if needed, and emits `app://close-requested`. | Calls `desktop_set_close_guard(false)` and clears any pending close action. Window close and quit run without interception. |

### Confirmation dialog and localization

`AppShell` mounts `CloseGuardDialog` (`src/ui/shell/close-guard-dialog.tsx`), built on `AlertDialog`. When `app://close-requested` fires on desktop, the dialog opens with two actions:

- **Keep editing** closes the dialog and calls `closeGuard.cancelClose()`, which re-syncs the current guard state through `desktop_set_close_guard` so Rust drops the pending close or quit action and leaves the window open.
- **Discard changes** calls `closeGuard.confirmClose()`, which invokes `desktop_confirm_close`. Rust clears the guard and completes the original pending action (closing `main` or calling `app.exit(0)`). Calling `desktop_confirm_close` with no pending action is a no-op.

Customize or localize the dialog copy through `labels.closeGuard` (`title`, `description`, `discard`, `keepEditing`) in `defineAppConfig()` inside `src/app.config.ts`.

### Desktop permissions and boundaries

- `src-tauri/permissions/desktop-close-guard.toml` grants only `allow-desktop-set-close-guard` and `allow-desktop-confirm-close`.
- The webview never receives `core:window:allow-close`, `core:window:allow-destroy`, or `core:window:default`. Only Rust closes the window or exits the process, and only after recording a blocked close or quit request.
- On macOS, `src-tauri/src/menu.rs` replaces `PredefinedMenuItem::quit` with a custom `Quit` item bound to `CmdOrCtrl+Q`, because `PredefinedMenuItem::quit` sends `NSApplication.terminate:` directly and bypasses `WindowEvent::CloseRequested` and `RunEvent::ExitRequested`.
- In-app TanStack Router route transitions are outside the scope of `closeGuard`. Use TanStack Router's `useBlocker` per page when a route change itself needs a confirmation prompt.

## 12. Web-First & Server Deployment

`pnpm run build` produces a static single-page app in `dist/` with browser service adapters, strict CSP parity, `dist/version.json` deploy detection, TanStack Query connectivity wiring, and `beforeunload` close guards. Running or deploying the web app requires no Tauri runtime on the server.

Follow this runbook to set up, trim, verify, and deploy a browser-first app without tripping on desktop assumptions.

### Bootstrapping a web app

**Standalone repository.** Create a repository from `glebovsky/desktop-app-template` (or clone it and push to your origin), install dependencies, and initialize the app identity:

```bash
pnpm install
pnpm run template:init -- \
  --name "Acme App" \
  --slug acme-app \
  --identifier com.acme.app
```

Add `--dry-run` first to preview the files `scripts/init-app.mjs` will edit.

**Subfolder inside an existing repository (`--prefix`).** Import the template into a subdirectory such as `apps/web` with `git subtree`, then run `init-app.mjs` with `--root`:

```bash
git remote add template https://github.com/glebovsky/desktop-app-template.git
git fetch template main
git subtree add --prefix=apps/web template main --squash

node apps/web/scripts/init-app.mjs \
  --root apps/web \
  --name "Acme App" \
  --slug acme-app \
  --identifier com.acme.app
```

Then wire the subfolder into your workspace:

- Add `apps/web` (or `apps/*`) to root `pnpm-workspace.yaml` and run `pnpm install` from the repo root.
- If the parent repository owns root CI workflows, add `.github/` to `apps/web/.templatesyncignore` so `template:sync` does not restore `apps/web/.github/`.
- Sync future upstream changes with `pnpm --dir apps/web run template:sync` or `node apps/web/scripts/sync-template.mjs --prefix apps/web`. See [Embedding in an Existing Monorepo (`--prefix`)](#embedding-in-an-existing-monorepo---prefix) in section 5.

### Keep `src-tauri/` intact

Do not delete `src-tauri/` on web-only projects:

- `pnpm run build` reads `app.security.csp` from `src-tauri/tauri.conf.json` via `createCspMetaPlugin()` in `vite.config.ts` and injects it into `dist/index.html` as a `<meta http-equiv="Content-Security-Policy">` tag. Removing `src-tauri/tauri.conf.json` breaks the web build.
- `pnpm run check` runs `src/platform/desktop/tauri-config.test.ts` and `src/test/csp-parity.test.ts`, which validate `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`, `src-tauri/permissions/*.toml`, `src-tauri/Cargo.toml`, `src-tauri/build.rs`, and `src-tauri/src/lib.rs`.
- Keeping `src-tauri/` preserves clean `pnpm run template:sync` merges and keeps desktop packaging available later without rework.
- Web servers and web-only CI runners never compile Rust. `pnpm run check`, `pnpm run knip`, and `pnpm run build` only require Node.js 24+ and `pnpm` (`10.15.0`, pinned in `package.json`). No Rust, Cargo, or Xcode is needed.

### API origins and local dev

**Same-origin API (`/api/*`).** Serving the SPA and `/api/*` from the same origin works out of the box. Production `app.security.csp` already allows `connect-src 'self'`, so same-origin requests need no CSP changes.

**Separate production API origin.** Add the `https://` (or `wss://`) origin to `connect-src` in both `app.security.csp` and `app.security.devCsp` inside `src-tauri/tauri.conf.json`, and mirror it in your web server's `Content-Security-Policy` response header. See [Calling an API (CSP connect-src)](#calling-an-api-csp-connect-src) in section 6.

**Local dev (`pnpm run dev` on port `1420`).** Proxy `/api` in `vite.config.ts` so client code calls relative `/api/*` paths in both development and production:

```ts
server: {
  port: 1420,
  strictPort: true,
  proxy: {
    '/api': {
      target: 'http://127.0.0.1:8000',
      changeOrigin: true,
    },
  },
},
```

`vite.config.ts` is upstream-synced (not in `.templatesyncignore`), so review merge diffs in `vite.config.ts` during `pnpm run template:sync`.

If you call a separate local backend port directly instead of proxying, `vite.config.ts` skips injecting the CSP meta tag in `pnpm run dev` (`apply: 'build'`). If you also test with `pnpm run tauri:dev`, add that local dev API origin (for example `http://localhost:8000`) only to `app.security.devCsp`. Keep the required Tauri IPC sources (`ipc:` and `http://ipc.localhost`) intact in production `app.security.csp`; `vite.config.ts` strips them from the web `<meta>` tag automatically. Never add `localhost`, `127.0.0.1`, `[::1]`, `http:`, `ws:`, or `*` as application or API origins in production `app.security.csp`, because `src/test/csp-parity.test.ts` rejects them outside the required Tauri IPC sources and fails `pnpm run check`.

Keep network calls behind typed services in `src/app/services/` and `src/platform/` rather than calling `fetch` directly inside `src/features/**`. See [Putting requests behind a service](#putting-requests-behind-a-service) in section 10.

### Static hosting, SPA fallback, and headers

`pnpm run build` emits three groups of files under `dist/`: `index.html`, `version.json`, and content-hashed bundles under `assets/`. Configure your web server or reverse proxy with four rules:

1. **SPA history fallback.** Serve `dist/index.html` for non-API, non-file paths so hard refreshes on client-side TanStack Router URLs (such as `/settings`) succeed. Return `404` for missing files under `/assets/` rather than serving `index.html`, so stale lazy chunks trigger `vite:preloadError` instead of failing with a MIME error.
2. **Cache headers.** Send `Cache-Control: no-cache` on both `/index.html` and `/version.json` so browsers revalidate after every deploy and pick up new `buildId`s. Send `Cache-Control: public, max-age=31536000, immutable` on `/assets/*`.
3. **Production `Content-Security-Policy` response header.** Browsers ignore `frame-ancestors` inside `<meta>` tags. Send a `Content-Security-Policy` response header matching the `content` attribute written into `dist/index.html` plus `; frame-ancestors 'none'`. Update this header whenever `app.security.csp` changes, because browsers enforce both policies together.
4. **Pinned build IDs in CI.** Pass `APP_BUILD_ID` during `pnpm run build` so `dist/version.json` and `__APP_BUILD_ID__` tie back to the deployed revision:

```bash
APP_BUILD_ID="$(git rev-parse --short HEAD)" pnpm run build
```

**Caddy example** (same-origin `/api/*` backend on `127.0.0.1:8000`):

```caddyfile
app.example.com {
    root * /srv/app/dist

    header Content-Security-Policy "default-src 'self'; connect-src 'self'; img-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; font-src 'self'; frame-ancestors 'none'"

    handle /api/* {
        reverse_proxy 127.0.0.1:8000
    }

    handle /assets/* {
        header Cache-Control "public, max-age=31536000, immutable"
        file_server
    }

    handle /version.json {
        header Cache-Control "no-cache"
        file_server
    }

    handle {
        header Cache-Control "no-cache"
        try_files {path} /index.html
        file_server
    }
}
```

**Nginx example** (same-origin `/api/*` backend on `127.0.0.1:8000`):

```nginx
server {
    listen 443 ssl;
    server_name app.example.com;
    root /srv/app/dist;

    location /api/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        try_files $uri =404;
    }

    location = /version.json {
        add_header Cache-Control "no-cache" always;
        try_files $uri =404;
    }

    location / {
        add_header Cache-Control "no-cache" always;
        add_header Content-Security-Policy "default-src 'self'; connect-src 'self'; img-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; font-src 'self'; frame-ancestors 'none'" always;
        try_files $uri $uri/ /index.html;
    }
}
```

If you add an external API origin to `app.security.csp`, add the same origin to `connect-src` in the Caddy or Nginx header above.

### Subpath hosting

If the app is served under a non-root prefix such as `/app/` instead of `/`:

1. Set `base: '/app/'` in `vite.config.ts` (or pass `--base=/app/` to `vite build`). `createBuildManifestPlugin()` in `vite.config.ts`, `src/platform/browser/browser-update-service.ts`, and `src/platform/browser/build-manifest.ts` all resolve `version.json` from Vite's `base` (`import.meta.env.BASE_URL`).
2. Add `basepath: import.meta.env.BASE_URL` to `createRouter({ ... })` in `src/router.tsx` so TanStack Router strips and prepends `/app/` on all routes and links.
3. Update root-relative icon and manifest paths in `index.html` and `public/site.webmanifest` (both protected by `.templatesyncignore`) to match `/app/` or relative `./` paths, and mount your server's static files and SPA fallback under `/app/`.
4. Both `vite.config.ts` and `src/router.tsx` are upstream-synced (not in `.templatesyncignore`). Check their merge diffs when running `pnpm run template:sync`, or add `src/router.tsx` to `.templatesyncignore` if you want sync to preserve your router configuration automatically.

### Removing template demo pages

`src/app.config.ts`, `src/routes/`, and `src/features/` are listed in `.templatesyncignore`, so trimming the starter pages survives `pnpm run template:sync`:

1. Delete `src/features/design-system/` and `src/routes/design-system/`.
2. Remove `designSystemModule` from `modules` in `src/app.config.ts`.
3. Replace the starter cards, `BuildManifestCard`, and external Tauri link in `src/features/home/pages/home-page.tsx` with your app's home view. Delete `src/features/home/components/build-manifest-card.tsx` if unused.
4. Run `pnpm run build` (or `pnpm run dev`) once so TanStack Router regenerates `src/routeTree.gen.ts`.

Update or replace the demo-coupled tests so `pnpm run check` and `pnpm run test:e2e` match your routes:

- **Feature unit tests (app-owned):**
  - `src/features/design-system/design-system.test.tsx` (removed with `src/features/design-system/`).
  - `src/features/home/home-page.test.tsx` (tests `BuildManifestCard` in `HomePage`; replace with tests for your home view).
- **Shell unit tests (`src/ui/shell/`, upstream-synced):**
  - `src/ui/shell/page-layout.test.tsx` renders `HomePage` and asserts `Welcome to ${appConfig.name}` and `max-w-5xl`.
  - `src/ui/shell/shell.test.tsx` and `src/ui/shell/router-defaults.test.tsx` read `appConfig` and assert the `design-system` sidebar group and `/design-system/components` route titles and breadcrumbs. Update those assertions for your modules and review them on `pnpm run template:sync`.
- **Playwright E2E tests (`e2e/`, not in `.templatesyncignore` by default):**
  - `e2e/smoke.spec.ts` (navigates `/design-system`, `/design-system/components`, `/design-system/typography`, sidebar flyout, and theme preview bar).
  - `e2e/csp.spec.ts` (lists `/design-system/*` in `smokeRoutes` and exercises Select and Toast through `theme-preview-bar` on `/design-system/components`).
  - `e2e/router.spec.ts` (asserts `Welcome to ...` on `/`, preloading of the `components` chunk, and navigation between `/design-system/components` and `/design-system`).
  - `e2e/connectivity.spec.ts` (asserts `build-manifest-*` test IDs on `/` and long-breadcrumb bounds on `/design-system/typography`).
  - `e2e/close-guard.spec.ts` (toggles `Simulate unsaved changes` on `/design-system/components`).
  - `e2e/external-link.spec.ts` (clicks `Tauri documentation` and checks `Welcome to ...` on `/`).
  - `e2e/logging.spec.ts` only requires a visible `<h1>` on `/`.

Run `pnpm run check && pnpm run knip` after trimming demo pages to catch leftover imports or unused exports.

### Web-only CI and verification

In this template, `.github/workflows/ci.yml` runs only the Linux `web` job on every push to `main` and pull request. The macOS `desktop-rust` job lives in `.github/workflows/desktop-rust.yml` and runs only when `src-tauri/**` or `.github/workflows/desktop-rust.yml` changes, or when triggered manually via `workflow_dispatch`.

A web-only server or CI job needs only Node.js 24+ and `pnpm` (`10.15.0`), with no Rust, Cargo, or Xcode installed:

```bash
pnpm install --frozen-lockfile
pnpm run check
pnpm run knip
APP_BUILD_ID="$(git rev-parse --short HEAD)" pnpm run build
```

To run Playwright smoke tests against `vite preview` (serving `dist/`):

```bash
# Fast local or PR loop (Chromium only)
pnpm exec playwright install --with-deps chromium
pnpm run test:e2e:chromium

# Full browser matrix (matches the `web` job in .github/workflows/ci.yml)
pnpm exec playwright install --with-deps chromium webkit firefox
pnpm run test:e2e
```

Do not run `pnpm run doctor` in a web-only CI job or on a web server. `scripts/doctor.mjs` checks both web tooling (`pnpm`, `vite`, `tsc`) and desktop prerequisites (`tauri`, `tauri info`, `rustc`, `cargo`, and `xcodebuild` on macOS), prints `[missing]` for any absent desktop tool, and exits with code `1`. Use `pnpm run check`, `pnpm run knip`, and `pnpm run build` as the web-only verification gates.
