import { Button } from '@ui/primitives/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@ui/primitives/card'
import { Separator } from '@ui/primitives/separator'
import { NavigationLink } from '@ui/shell/navigation-link'
import { ArrowRightIcon } from 'lucide-react'

import { ThemePreviewBar } from '../components/theme-preview-bar'

interface TokenSwatch {
  readonly name: string
  readonly cssVar: string
  readonly role: string
}

interface SwatchGroup {
  readonly title: string
  readonly description: string
  readonly swatches: readonly TokenSwatch[]
}

const swatchGroups: readonly SwatchGroup[] = [
  {
    title: 'Surfaces & Foregrounds',
    description: 'Base canvas, elevated cards, popovers, and primary text ink.',
    swatches: [
      { name: 'Surface', cssVar: '--surface', role: 'App canvas background' },
      {
        name: 'Surface Elevated',
        cssVar: '--surface-elevated',
        role: 'Cards and raised containers',
      },
      {
        name: 'Surface Popover',
        cssVar: '--surface-popover',
        role: 'Menus, selects, and dialogs',
      },
      { name: 'Foreground', cssVar: '--fg', role: 'Primary body & headings' },
      {
        name: 'Foreground Muted',
        cssVar: '--fg-muted',
        role: 'Secondary labels & metadata',
      },
    ],
  },
  {
    title: 'Brand, Interactive & Status',
    description: 'Primary actions, hover highlights, and destructive states.',
    swatches: [
      { name: 'Accent', cssVar: '--accent', role: 'Primary CTA & brand fill' },
      {
        name: 'Accent Foreground',
        cssVar: '--accent-fg',
        role: 'Text on primary accent',
      },
      {
        name: 'Secondary',
        cssVar: '--secondary',
        role: 'Subtle button & pill fill',
      },
      {
        name: 'Secondary Foreground',
        cssVar: '--secondary-fg',
        role: 'Text on secondary surface',
      },
      { name: 'Muted', cssVar: '--muted', role: 'Quiet wells & kbd chips' },
      {
        name: 'Muted Foreground',
        cssVar: '--muted-fg',
        role: 'Subtle helper copy',
      },
      { name: 'Hover', cssVar: '--hover', role: 'Interactive row highlight' },
      { name: 'Danger', cssVar: '--danger', role: 'Destructive actions' },
      {
        name: 'Danger Foreground',
        cssVar: '--danger-fg',
        role: 'Text on destructive fill',
      },
    ],
  },
  {
    title: 'Borders & Sidebar Chrome',
    description: 'Dividers, focus rings, and desktop navigation chrome.',
    swatches: [
      { name: 'Border', cssVar: '--border', role: 'Card & layout hairlines' },
      { name: 'Input', cssVar: '--input', role: 'Form control borders' },
      { name: 'Ring', cssVar: '--ring', role: 'Keyboard focus outline' },
      {
        name: 'Sidebar Surface',
        cssVar: '--sidebar-bg',
        role: 'Inset sidebar background',
      },
      {
        name: 'Sidebar Foreground',
        cssVar: '--sidebar-fg',
        role: 'Sidebar label ink',
      },
      {
        name: 'Sidebar Accent',
        cssVar: '--sidebar-accent',
        role: 'Brand badge fill in sidebar',
      },
      {
        name: 'Sidebar Hover',
        cssVar: '--sidebar-hover',
        role: 'Active & hovered nav item',
      },
      {
        name: 'Sidebar Border',
        cssVar: '--sidebar-border',
        role: 'Sidebar divider hairline',
      },
    ],
  },
  {
    title: 'Data Visualization',
    description: 'Five harmonious OKLCH series tokens for charts and metrics.',
    swatches: [
      { name: 'Chart 1', cssVar: '--chart-1', role: 'Series 1' },
      { name: 'Chart 2', cssVar: '--chart-2', role: 'Series 2' },
      { name: 'Chart 3', cssVar: '--chart-3', role: 'Series 3' },
      { name: 'Chart 4', cssVar: '--chart-4', role: 'Series 4' },
      { name: 'Chart 5', cssVar: '--chart-5', role: 'Series 5' },
    ],
  },
]

const radiusScale = [
  { label: 'sm', token: 'calc(var(--radius) * 0.6)', className: 'rounded-sm' },
  { label: 'md', token: 'calc(var(--radius) * 0.8)', className: 'rounded-md' },
  { label: 'lg', token: 'var(--radius)', className: 'rounded-lg' },
  { label: 'xl', token: 'calc(var(--radius) * 1.4)', className: 'rounded-xl' },
  {
    label: '2xl',
    token: 'calc(var(--radius) * 1.8)',
    className: 'rounded-2xl',
  },
  { label: 'full', token: '9999px', className: 'rounded-full' },
] as const

export function FoundationsPage() {
  return (
    <div
      className="mx-auto grid w-full max-w-7xl gap-6"
      data-testid="design-system-foundations"
    >
      <ThemePreviewBar activeTab="foundations" />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
            Design System
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            Foundations & Visual Tokens
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Every swatch, font, radius, and surface below reads live from{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
              src/theme/tokens.css
            </code>
            . Switch modes or palettes above to verify contrast and harmony in
            real time.
          </p>
        </div>
        <Button
          nativeButton={false}
          render={<NavigationLink to="/design-system/components" />}
        >
          <span>Open Components Gallery</span>
          <ArrowRightIcon className="size-4" aria-hidden="true" />
        </Button>
      </div>

      <section className="grid gap-4" aria-label="Semantic color tokens">
        {swatchGroups.map((group) => (
          <Card key={group.title}>
            <CardHeader>
              <CardTitle className="text-base">{group.title}</CardTitle>
              <CardDescription>{group.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {group.swatches.map((swatch) => (
                  <div
                    key={swatch.cssVar}
                    className="flex flex-col overflow-hidden rounded-lg border bg-background"
                    data-token={swatch.cssVar}
                  >
                    <div
                      className="h-14 w-full border-b"
                      style={{ backgroundColor: `var(${swatch.cssVar})` }}
                    />
                    <div className="grid gap-0.5 p-2.5">
                      <span className="truncate text-xs font-medium">
                        {swatch.name}
                      </span>
                      <code className="truncate font-mono text-[11px] text-muted-foreground">
                        {swatch.cssVar}
                      </code>
                      <span className="truncate text-[11px] text-muted-foreground/80">
                        {swatch.role}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Typography Scale</CardTitle>
            <CardDescription>
              Driven by <code>--font-heading</code>, <code>--font-sans</code>,
              and <code>--font-mono</code>.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-1">
              <span className="font-mono text-[11px] text-muted-foreground">
                H1 · text-3xl font-semibold tracking-tight
              </span>
              <p className="text-3xl font-semibold tracking-tight">
                Desktop Workspace
              </p>
            </div>
            <Separator />
            <div className="grid gap-1">
              <span className="font-mono text-[11px] text-muted-foreground">
                H2 · text-2xl font-semibold tracking-tight
              </span>
              <p className="text-2xl font-semibold tracking-tight">
                Section Heading
              </p>
            </div>
            <Separator />
            <div className="grid gap-1">
              <span className="font-mono text-[11px] text-muted-foreground">
                H3 · text-lg font-medium tracking-tight
              </span>
              <p className="text-lg font-medium tracking-tight">
                Card Group Title
              </p>
            </div>
            <Separator />
            <div className="grid gap-1">
              <span className="font-mono text-[11px] text-muted-foreground">
                H4 · text-base font-medium
              </span>
              <p className="text-base font-medium">Subsection Label</p>
            </div>
            <Separator />
            <div className="grid gap-1.5">
              <span className="font-mono text-[11px] text-muted-foreground">
                Body · Muted · Monospace
              </span>
              <p className="text-sm leading-relaxed">
                Semantic tokens keep UI primitives portable across light, dark,
                and custom brand palettes without rewriting component styles.
              </p>
              <p className="text-sm text-muted-foreground">
                Muted copy explains settings, keyboard shortcuts, and empty
                states with calm hierarchy.
              </p>
              <p className="rounded-md border bg-muted/50 px-2.5 py-1.5 font-mono text-xs tabular-nums">
                pnpm run template:init -- --name &quot;Studio&quot; # 0123456789
              </p>
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-4 content-start">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Border Radius Scale</CardTitle>
              <CardDescription>
                Proportional steps derived from <code>--radius</code>.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-3">
                {radiusScale.map((item) => (
                  <div
                    key={item.label}
                    className="flex flex-col items-center gap-2 rounded-lg border bg-muted/30 p-3 text-center"
                  >
                    <div
                      className={`size-12 border-2 border-primary/60 bg-primary/15 ${item.className}`}
                    />
                    <div className="grid gap-0.5">
                      <span className="text-xs font-medium">{item.label}</span>
                      <code className="font-mono text-[10px] text-muted-foreground">
                        {item.token}
                      </code>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Surface Elevation</CardTitle>
              <CardDescription>
                Layered depth across canvas, cards, popovers, and dialogs.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border bg-background p-3">
                  <p className="text-xs font-medium">Flat Surface</p>
                  <p className="text-[11px] text-muted-foreground">
                    bg-background · border
                  </p>
                </div>
                <div className="rounded-lg border bg-card p-3 shadow-xs">
                  <p className="text-xs font-medium">Elevated Card</p>
                  <p className="text-[11px] text-muted-foreground">
                    bg-card · shadow-xs
                  </p>
                </div>
                <div className="rounded-lg border bg-popover p-3 shadow-md">
                  <p className="text-xs font-medium">Popover Layer</p>
                  <p className="text-[11px] text-muted-foreground">
                    bg-popover · shadow-md
                  </p>
                </div>
                <div className="rounded-lg border bg-popover p-3 shadow-2xl">
                  <p className="text-xs font-medium">Modal Dialog</p>
                  <p className="text-[11px] text-muted-foreground">
                    bg-popover · shadow-2xl
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
