# UI Components & Reuse Guide

Before writing custom markup or Tailwind wrappers in `src/features/**` or `src/routes/**`, check whether an existing primitive (`@ui/primitives/*`), shell component (`@ui/shell/*`), helper (`@ui/lib/*`), or hook (`@ui/hooks/*`) already covers the pattern.

This file is upstream-synced on `pnpm run template:sync`. Coding agents can also load the bundled [`ui-components`](../.agents/skills/ui-components/SKILL.md) skill before building or reviewing feature UI.

## Quick Lookup ("Need X? Use `@ui/...`")

| UI Need | Import | Key Exports / Variants |
| --- | --- | --- |
| Status / warning / info / error banner | `@ui/primitives/alert` | `Alert` (`variant="default" \| "warning" \| "info" \| "success" \| "danger" \| "destructive"`), `AlertTitle`, `AlertDescription`, `AlertAction` |
| Content container / metric / summary card | `@ui/primitives/card` | `Card` (`size="default" \| "sm"`), `CardHeader`, `CardTitle`, `CardDescription`, `CardAction`, `CardContent`, `CardFooter` |
| Tabbed panels or file switchers | `@ui/primitives/tabs` | `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` |
| Search box / input with icon, prefix, or clear button | `@ui/primitives/input-group` | `InputGroup`, `InputGroupInput`, `InputGroupTextarea`, `InputGroupAddon` (`align="inline-start" \| "inline-end" \| "block-start" \| "block-end"`), `InputGroupButton` (`size="xs" \| "sm" \| "icon-xs" \| "icon-sm"`), `InputGroupText` |
| Sortable / searchable / paginated table & row actions | `@ui/primitives/data-table` | `DataTable` (`isFiltered`, `emptyState`, `filteredEmptyState`), `DataTableColumnHeader`, `DataTableRowActions`, `createDataTableColumnHelper` |
| Searchable select / combobox (> 8 options) | `@ui/primitives/combobox` | `SearchableSelect`, `Combobox`, `ComboboxInput`, `ComboboxContent`, `ComboboxList`, `ComboboxItem`, `ComboboxEmpty`, `ComboboxChips*` |
| Calendar date input & strict ISO date helpers | `@ui/primitives/date-picker`, `@ui/primitives/calendar`, `@ui/lib/date` | `DatePicker`, `Calendar`, `parseIsoDateLocal`, `parseIsoDateUtc`, `toIsoDateString`, `formatDate`, `formatIsoDate` |
| Form fields, hint tooltips & selectable radio/checkbox cards | `@ui/primitives/field` | `FieldSet`, `FieldLegend`, `FieldGroup`, `Field` (`orientation`), `FieldLabel`, `FieldTitle`, `FieldHint`, `FieldContent`, `FieldDescription`, `FieldError` |
| Uploaded / queued file rows or preview cards | `@ui/primitives/attachment` | `Attachment` (`orientation`, `size`, `state="idle" \| "uploading" \| "processing" \| "error" \| "done"`), `AttachmentMedia`, `AttachmentContent`, `AttachmentTitle`, `AttachmentDescription`, `AttachmentActions`, `AttachmentAction` |
| Structured list / record rows with media & actions | `@ui/primitives/item` | `ItemGroup`, `Item` (`variant="default" \| "outline" \| "muted"`, `size`, `render`), `ItemMedia`, `ItemContent`, `ItemTitle`, `ItemDescription`, `ItemActions`, `ItemSeparator` |
| Empty state or preview fallback | `@ui/primitives/empty` | `Empty` (`variant="default" \| "outline"`), `EmptyHeader`, `EmptyMedia` (`variant="default" \| "icon"`), `EmptyTitle`, `EmptyDescription`, `EmptyContent` |
| Binary pressed filter or segmented selector | `@ui/primitives/toggle`, `@ui/primitives/toggle-group` | `Toggle`, `ToggleGroup`, `ToggleGroupItem` |
| Action buttons & grouped button bars | `@ui/primitives/button`, `@ui/primitives/button-group` | `Button` (`variant`, `size`), `ButtonGroup`, `ButtonGroupText`, `ButtonGroupSeparator` |
| Status pills & linked chips | `@ui/primitives/badge` | `Badge` (`variant="default" \| "secondary" \| "destructive" \| "success" \| "warning" \| "info" \| "ghost" \| "link"`, `render`) |
| Standalone inline code / keys / IDs (outside `.prose`) | `@ui/primitives/code` | `Code` |
| Dropdown menus & toggleable menu options | `@ui/primitives/dropdown-menu` | `DropdownMenu`, `DropdownMenuItem`, `DropdownMenuCheckboxItem`, `DropdownMenuRadioGroup`, `DropdownMenuRadioItem` |
| Paged list controls | `@ui/primitives/pagination` | `Pagination`, `PaginationContent`, `PaginationItem`, `PaginationPrevious`, `PaginationNext`, `PaginationLink`, `PaginationEllipsis` |
| Modal, confirmation dialog, side sheet, or swipeable drawer | `@ui/primitives/dialog`, `@ui/primitives/alert-dialog`, `@ui/primitives/sheet`, `@ui/primitives/drawer` | `Dialog*`, `AlertDialog*`, `Sheet*`, `Drawer*` |
| User / member avatars | `@ui/primitives/avatar` | `Avatar`, `AvatarImage`, `AvatarFallback` |
| Page frame, header, section, toolbar | `@ui/shell/page-layout` | `Page`, `PageHeader`, `PageSection`, `PageToolbar` |
| Full-bleed split pane with inner sidebar | `@ui/shell/inner-sidebar-layout` | `InnerSidebarLayout`, `InnerSidebar`, `InnerSidebarNav*`, `InnerSidebarContent`, `InnerSidebarPane*` |
| Settings pages & grouped settings rows | `@ui/shell/settings-layout` | `SettingsPage`, `SettingsPageSection`, `SettingsItemGroup`, `SettingsItem` |
| Router links & external links | `@ui/shell/navigation-link`, `@ui/shell/external-link` | `NavigationLink`, `ExternalLink` |
| Viewport & touch capability hooks | `@ui/hooks/use-mobile`, `@ui/hooks/use-is-touch-device` | `useIsMobile`, `useIsTouchDevice` |

---

## Component Rules & Common Pitfalls

### Alert (`@ui/primitives/alert`)

- **Always use semantic `variant` props** (`warning`, `info`, `success`, `danger`, `destructive`) instead of the default variant with manual color overrides like `className="border-warning/40 bg-warning/10 text-foreground"`.
  - In light mode, `variant="warning"` uses `bg-warning-badge/20` (bright amber surface) rather than muddy `bg-warning/10`, drops the border, tints direct `<svg>` children via `*:[svg]:text-current`, and tints `AlertDescription` automatically.
- **Do not add manual color classes to icons or descriptions** inside semantic alerts (`<Icon aria-hidden="true" />` inherits `currentColor`; `AlertDescription` styles links automatically).
- **Use `role="status"`** for non-urgent background progress banners (e.g., polling/syncing) so screen readers announce them politely.
- **Place dismiss buttons and banner CTAs in `AlertAction`.** `AlertAction` sits in its own trailing CSS-grid column (`grid-cols-[1fr_auto]` or `grid-cols-[auto_1fr_auto]` when an icon is present), so both compact icon dismiss buttons and full CTA buttons sit cleanly without overlapping `AlertTitle` or `AlertDescription`.

```tsx
<Alert variant="warning">
  <ClipboardCheckIcon aria-hidden="true" />
  <AlertTitle>Ready for review</AlertTitle>
  <AlertDescription>
    Compare extracted fields against the original file before approving.
  </AlertDescription>
</Alert>
```

### Card (`@ui/primitives/card`)

- **Let `Card` own vertical spacing.** `Card` sets `flex flex-col gap-(--card-spacing) py-(--card-spacing)` (`--spacing(4)` by default, `--spacing(3)` with `size="sm"`). Do not stack extra `pt-4` or `py-3` onto `CardContent`—it doubles the gap below `CardHeader`.
- **Use `CardAction` instead of manual flex wrappers in `CardHeader`.** `CardHeader` uses CSS grid (`has-data-[slot=card-action]:grid-cols-[1fr_auto]`) and places `CardAction` automatically in column 2 spanning `CardTitle` and `CardDescription`.
- **Header dividers are built in.** Adding `className="border-b"` to `CardHeader` automatically activates `[.border-b]:pb-(--card-spacing)`.
- **Full-width `DataTable variant="card"`:** pass `className="px-0"` on `CardContent` (no extra vertical padding needed).

```tsx
<Card size="sm">
  <CardHeader className="border-b">
    <CardTitle>Source scan</CardTitle>
    <CardDescription>Page 1 of 2</CardDescription>
    <CardAction>
      <Button type="button" variant="outline" size="sm">
        Open
      </Button>
    </CardAction>
  </CardHeader>
  <CardContent>...</CardContent>
</Card>
```

### Tabs (`@ui/primitives/tabs`)

- **Never hand-roll `role="tablist"` / `role="tab"` click buttons.** Raw buttons miss roving `tabIndex`, arrow-key navigation, `Home`/`End`, and `aria-controls` linkage.
- Use controlled `Tabs` + `TabsList` + `TabsTrigger` + `TabsContent`. If panels are heavy (e.g., PDF/image previews), render heavy media only inside the active `TabsContent` while keeping the `TabsContent` panel wired to its trigger.

### InputGroup (`@ui/primitives/input-group`)

- **Use `InputGroup` for inputs with leading/trailing icons, labels, or clear buttons** instead of `<div className="relative">` + absolute-positioned icons + manual `pl-8 pr-8` padding.
- `InputGroup` unifies focus-ring and invalid-border styling around the whole control and forwards addon clicks to the input.

```tsx
<InputGroup>
  <InputGroupAddon align="inline-start">
    <SearchIcon aria-hidden="true" />
  </InputGroupAddon>
  <InputGroupInput
    value={query}
    onChange={(e) => setQuery(e.target.value)}
    placeholder="Search records..."
    aria-label="Search records"
  />
  {query ? (
    <InputGroupAddon align="inline-end">
      <InputGroupButton
        size="icon-xs"
        aria-label="Clear search"
        onClick={() => setQuery('')}
      >
        <XIcon aria-hidden="true" />
      </InputGroupButton>
    </InputGroupAddon>
  ) : null}
</InputGroup>
```

### DataTable (`@ui/primitives/data-table`)

- Use `DataTable` with `createDataTableColumnHelper`, `DataTableColumnHeader`, and `DataTableRowActions` (renders a single `size="sm" variant="secondary"` button for 1 action and a `variant="ghost"` 3-dots `DropdownMenu` for 2+ actions while stopping row-click propagation).
- **External / server filters (`isFiltered`):** `DataTable` only auto-detects filters managed through its own `searchColumn` or `columnFilters`. Whenever you pre-filter `data` externally (for example, a category `<Select>` or server-side filter that can yield `data={[]}`), pass `isFiltered={hasExternalFilter}` so `DataTable` renders `filteredEmptyState` (instead of `"There is no data to display yet."`).

### Combobox & SearchableSelect (`@ui/primitives/combobox`)

- Use `SearchableSelect` (`@ui/primitives/combobox`) instead of a plain `Select` whenever a dropdown can exceed ~8 options or needs keyword/description search.
- Both `SearchableSelect` and `ComboboxInput` expose `triggerLabel` (default `'Toggle options'`) and `clearLabel` (default `'Clear selection'`) to name their chevron trigger and clear icon buttons; pass localized labels in non-English apps.
- For multi-select chip inputs or custom grouped popups, compose `Combobox`, `ComboboxInput`, `ComboboxContent`, `ComboboxList`, `ComboboxItem`, `ComboboxEmpty`, and `ComboboxChips*` directly.

### DatePicker, Calendar & `@ui/lib/date`

- Use `DatePicker` (`@ui/primitives/date-picker`) for calendar date inputs instead of native `<input type="date">`.
- **Never validate `YYYY-MM-DD` dates with a regex + `new Date(y, m - 1, d)`:** JavaScript silently rolls impossible dates like `2026-02-31` forward to March. Always use strict helpers from `@ui/lib/date`:
  - `parseIsoDateLocal(value)` — strict local midnight `Date | undefined` (validation, age calculations, `DatePicker` / `Calendar` selection).
  - `parseIsoDateUtc(value)` — strict UTC midnight `Date | undefined` (timezone-safe date-only formatting).
  - `toIsoDateString(date)` — local calendar `YYYY-MM-DD` without UTC drift.
  - `formatIsoDate(value, options?, locale?)` — timezone-safe formatting for both `YYYY-MM-DD` dates and ISO timestamps.

### Field, FieldHint & Selectable Option Cards (`@ui/primitives/field`)

- Compose multi-field forms with `FieldSet`, `FieldLegend`, `FieldGroup`, `Field`, `FieldLabel`, `FieldHint`, `FieldContent`, `FieldDescription`, and `FieldError`.
- Use `FieldHint` (`<FieldHint label="..." content="..." />`) for compact, keyboard-focusable `?` tooltip hints next to labels or disabled controls instead of multi-line helper paragraphs or unreachable `title` attributes on disabled buttons.
- **Selectable radio/checkbox cards are built into `FieldLabel`:** wrap `<Field orientation="horizontal">` (with `RadioGroupItem` or `Checkbox` + `FieldContent`) inside `<FieldLabel>`. `FieldLabel` automatically applies border, hover, focus-visible ring, and checked highlight styles via `has-[>[data-slot=field]]` and `has-data-checked:`.

```tsx
<FieldSet>
  <FieldLegend variant="label">Upload mode</FieldLegend>
  <RadioGroup value={mode} onValueChange={setMode}>
    <FieldLabel htmlFor="mode-combine">
      <Field orientation="horizontal">
        <RadioGroupItem id="mode-combine" value="combine" />
        <FieldContent>
          <FieldTitle>Combine into one document</FieldTitle>
          <FieldDescription>Keep all pages together as one record.</FieldDescription>
        </FieldContent>
      </Field>
    </FieldLabel>
  </RadioGroup>
</FieldSet>
```

### Attachment (`@ui/primitives/attachment`)

- Use `Attachment` (`orientation="horizontal" | "vertical"`, `size="default" | "sm" | "xs"`, `state="idle" | "uploading" | "processing" | "error" | "done"`) with `AttachmentMedia`, `AttachmentContent`, `AttachmentTitle`, `AttachmentDescription`, and `AttachmentActions`/`AttachmentAction` for queued uploads and attached file rows instead of custom thumbnail + filename + remove divs.

### Item (`@ui/primitives/item`)

- Use `ItemGroup` and `Item` (`variant="default" | "outline" | "muted"`, `size="default" | "sm" | "xs"`) with `ItemMedia`, `ItemContent`, `ItemTitle`, `ItemDescription`, and `ItemActions` for structured list rows, search results, and navigation cards.
- Pass `render={<NavigationLink to="..." />}` or `render={<button type="button" />}` to `Item` to keep hover/focus styles unified while using semantic elements.

### Empty (`@ui/primitives/empty`)

- Use `Empty` (`variant="outline"` for dashed containers) with `EmptyHeader`, `EmptyMedia variant="icon"`, `EmptyTitle`, `EmptyDescription`, and `EmptyContent` for all empty lists, filtered-empty states, and non-previewable file fallbacks.

### Toggle & ToggleGroup (`@ui/primitives/toggle`, `@ui/primitives/toggle-group`)

- Use `Toggle` for standalone binary filter buttons and controlled `ToggleGroup` / `ToggleGroupItem` for segmented option groups or theme swatches instead of raw buttons managing `aria-pressed` and manual active borders.

### Button, Badge, Code, DropdownMenu & Pagination

- **`Button` (`@ui/primitives/button`):**
  - Use built-in semantic variants (`default`, `outline`, `secondary`, `ghost`, `destructive`, `success`, `info`, `warning`, `link`) and square icon sizes (`icon`, `icon-xs`, `icon-sm`, `icon-lg`) instead of manual `size-*` or color overrides.
  - **Disabled button tooltip trap:** `Button` applies `disabled:pointer-events-none`, so native `title="..."` hints never appear on disabled buttons and are unreachable by keyboard. Show the reason in visible helper text (`FieldDescription`) or an adjacent focusable tooltip trigger.
- **`Badge` (`@ui/primitives/badge`):**
  - Use semantic variants (`default`, `secondary`, `destructive`, `success`, `warning`, `info`, `ghost`, `link`). Do not restyle `variant="secondary"` with custom `bg-*`/`text-*` classes.
  - For clickable/linked chips, pass `render={<NavigationLink to="..." />}` (e.g., `<Badge variant="link" render={<NavigationLink to="..." />}>`).
- **`Code` (`@ui/primitives/code`):** Use `<Code>` for standalone inline monospace identifiers, model IDs, keys, or paths outside `.prose`.
- **`DropdownMenu` (`@ui/primitives/dropdown-menu`):** Use `DropdownMenuCheckboxItem` / `DropdownMenuRadioItem` for boolean or single-choice menu toggles instead of plain `DropdownMenuItem` printing `"On"` / `"Off"`.
- **`Pagination` (`@ui/primitives/pagination`):** Use `Pagination`, `PaginationContent`, `PaginationPrevious`, and `PaginationNext` (with `render={<button type="button" />}` for client/offset pagination) instead of standalone Previous/Next buttons so navigation semantics (`<nav aria-label="pagination">`) stay consistent.

### Shell Layout & Links (`@ui/shell/*`)

- Use `Page`, `PageHeader` (`backLink` for detail-page back links, `eyebrow` for uppercase section labels, `title`, `description`, `actions`), `PageSection`, and `PageToolbar` instead of repeating custom back-link/heading/action flex rows.
- Use `NavigationLink` for internal routes and `ExternalLink` for untrusted/external `https:` or `mailto:` URLs (which route through `platform.openExternal` on desktop). Keep plain `<a>` only when browser-native behavior is explicitly required (for example, same-origin authenticated file downloads or full-page OAuth redirects).
- Use `useIsMobile()` (`@ui/hooks/use-mobile`) for narrow-viewport layouts and `useIsTouchDevice()` (`@ui/hooks/use-is-touch-device`) for coarse-pointer input capabilities. Never access `window.matchMedia` directly from `src/features/**`.
