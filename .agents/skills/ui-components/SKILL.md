---
name: ui-components
description: Use when building, modifying, or reviewing React UI in src/features/ or src/routes/ of an app built on glebovsky/desktop-app-template — before writing JSX for alerts, cards, tabs, tables, forms, date pickers, search inputs, file attachments, list items, empty states, toggles, badges, buttons, pagination, or page headers.
---

# Using Template UI Components (`@ui/*`)

Always prefer existing primitives (`@ui/primitives/*`), shell layouts (`@ui/shell/*`), helpers (`@ui/lib/*`), and hooks (`@ui/hooks/*`) over hand-rolled markup or Tailwind color/layout overrides.

Read `docs/ui-components.md` (located at `<template-root>/docs/ui-components.md`, e.g. `apps/web/docs/ui-components.md` in a monorepo) for the full catalog and examples, and inspect the target primitive file in `src/ui/` when checking exact props or variants.

## Pre-Flight Checklist (Before Writing Feature JSX)

1. **Scan `src/ui/primitives/` and `src/ui/shell/`** (or the quick-lookup table in `docs/ui-components.md`) before creating any custom `<div>`, `<button>`, `<code>`, `<input>`, or `<label>` pattern.
2. **Use built-in variants and slots** instead of fighting a primitive with overriding `className` utilities.
3. **Never touch `src/ui/`** for feature-specific behavior unless intentionally contributing upstream to `desktop-app-template`; compose primitives inside `src/features/`.

## High-Frequency Traps to Avoid

| Pattern you are about to write | Use instead | Why |
| --- | --- | --- |
| `<Alert className="border-warning/40 bg-warning/10 ...">` | `<Alert variant="warning \| info \| success \| danger \| destructive">` + `AlertAction` (add `role="status"` for non-urgent polling) | Built-in variants handle light/dark surfaces (`bg-warning-badge/20`), borderless styling, icon `currentColor`, and `AlertDescription` contrast. `AlertAction` sits in a trailing CSS-grid column so dismiss icons and CTA buttons never overlap text. |
| `<CardHeader><div className="flex justify-between">...` or `<CardContent className="pt-4">` | `<Card size="sm">` + `<CardHeader className="border-b">` + `<CardAction>` + `<CardContent>` | `Card` owns vertical `gap` (`--card-spacing`) and `CardHeader` places `CardAction` in column 2 via CSS grid. Extra `pt-*`/`py-*` on `CardContent` doubles vertical spacing. Use `px-0` only for full-bleed `DataTable variant="card"`. |
| Manual `role="tablist"` / `role="tab"` `<button>`s | `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent` | Built-in roving `tabIndex`, arrow-key navigation, and `aria-controls`. |
| `<div className="relative"><SearchIcon className="absolute ..." /><Input className="pl-8 pr-8" />` | `InputGroup` + `InputGroupAddon` (`inline-start`/`inline-end`) + `InputGroupInput` + `InputGroupButton size="icon-xs"` | Unified focus ring, invalid border, and aligned controls without magic padding. |
| External filter passing `data={[]}` to `DataTable` | Pass `isFiltered={hasExternalFilter}` with `filteredEmptyState` (or use controlled `columnFilters`) | Without `isFiltered`, external empty arrays render the generic `emptyState` ("There is no data to display yet"). Use `DataTableRowActions` for the `Actions` column. |
| Plain `<Select>` for lists that can exceed ~8 items | `SearchableSelect` or `Combobox*` (`@ui/primitives/combobox`) | Built-in filtering across label, description, and keywords with keyboard navigation. |
| Regex + `new Date(y, m - 1, d)` or `<input type="date">` | `DatePicker` (`@ui/primitives/date-picker`) + `parseIsoDateLocal` / `parseIsoDateUtc` / `toIsoDateString` / `formatIsoDate` from `@ui/lib/date` | Prevents JS date rollover (`2026-02-31` -> Mar 3) and UTC timezone day drift. |
| Custom radio/checkbox option cards with manual checked classes | `FieldSet` + `FieldLegend` + `FieldLabel` wrapping `<Field orientation="horizontal">` + `RadioGroupItem`/`Checkbox` + `FieldContent` | `FieldLabel` has built-in border, hover, focus ring, and `has-data-checked:` highlight rules. |
| Custom upload queue rows (thumb + name + size + remove) | `Attachment`, `AttachmentMedia`, `AttachmentContent`, `AttachmentTitle`, `AttachmentDescription`, `AttachmentActions`, `AttachmentAction` | Built-in truncation, sizing, and `state="idle \| uploading \| processing \| error \| done"` styles. |
| Custom clickable list rows (icon + title + meta + chevron) | `ItemGroup` + `Item` (`render={<NavigationLink ... />}`) + `ItemMedia`, `ItemContent`, `ItemTitle`, `ItemDescription`, `ItemActions` | Consistent row geometry, hover, and focus rings. |
| Dashed custom empty box / preview fallback | `Empty variant="outline"` + `EmptyHeader`, `EmptyMedia variant="icon"`, `EmptyTitle`, `EmptyDescription`, `EmptyContent` | Consistent empty-state layout and typography. |
| Raw `aria-pressed` buttons or swatches | `Toggle` (binary) or `ToggleGroup` / `ToggleGroupItem` (segmented choice) | Proper pressed/selection state and keyboard behavior. |
| Disabled `<Button title="Why disabled">` | Visible `FieldDescription` or `<FieldHint label="..." content="..." />` (`@ui/primitives/field`) | `Button` sets `disabled:pointer-events-none`, suppressing native `title` tooltips. |
| Square `<Button className="size-8 p-0">` or hand-colored badges / `<code className="font-mono ...">` | `Button size="icon \| icon-xs \| icon-sm \| icon-lg"`, semantic `Badge` (`variant`, `render`), `Code` (`@ui/primitives/code`) | Reuses design tokens across all palettes and dark mode. |
| `DropdownMenuItem` showing `"On"` / `"Off"` or standalone Prev/Next buttons | `DropdownMenuCheckboxItem` / `DropdownMenuRadioItem`; `Pagination` + `PaginationPrevious`/`PaginationNext` | Exposes semantic checked state and pagination landmark. |
| Custom back-link + `<h1>` + actions wrapper | `Page`, `PageHeader` (`backLink`, `eyebrow`, `title`, `description`, `actions`), `PageSection`, `PageToolbar` | Keeps page chrome consistent with `AppShell` and styles detail-page back links automatically. |

## Quick Audit Command

When reviewing an existing feature folder for missed reuse, check for:
- `border-warning` / `bg-warning` / `border-info` / `bg-info` on `<Alert>` or `<Badge>`
- `pt-4` / `py-3` on `<CardContent>` or flex wrappers inside `<CardHeader>`
- `role="tablist"` / `role="tab"` outside `src/ui/`
- `type="date"` or `new Date(` date-only parsing outside `src/ui/lib/date.ts`
- `aria-pressed=` or `border-dashed` empty boxes outside `src/ui/`
- `title=` on a `disabled` `<Button>`
