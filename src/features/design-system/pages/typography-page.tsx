import { useAppServices } from '@app/providers'
import { Card, CardContent } from '@ui/primitives/card'
import { Kbd } from '@ui/primitives/kbd'
import { Separator } from '@ui/primitives/separator'
import { HotkeyLabel } from '@ui/shell/hotkey-label'
import { NavigationLink } from '@ui/shell/navigation-link'
import { Page, PageHeader, PageSection } from '@ui/shell/page-layout'
import { AlertTriangleIcon, InfoIcon } from 'lucide-react'

import { ThemePreviewBar } from '../components/theme-preview-bar'

const releaseMetrics = [
  {
    surface: 'Main shell bundle',
    budget: '750 kB',
    measured: '737.9 kB',
    delta: '-1.6%',
  },
  {
    surface: 'Token stylesheet',
    budget: '120 kB',
    measured: '105.4 kB',
    delta: '-12.2%',
  },
  {
    surface: 'First paint reveal',
    budget: '150 ms',
    measured: '42 ms',
    delta: '-72.0%',
  },
  {
    surface: 'Playwright smoke suite',
    budget: '10.0 s',
    measured: '4.1 s',
    delta: '-59.0%',
  },
] as const

const sampleSnippet = `import { Page, PageHeader, PageSection } from '@ui/shell/page-layout'

export function ReleaseNotesPage() {
  return (
    <Page width="default">
      <PageHeader
        eyebrow="Changelog"
        title="Desktop Shell 1.0"
        description="Semantic OKLCH tokens and shared page layout primitives."
      />
      <PageSection title="Highlights">
        <p className="text-sm leading-relaxed">
          All surfaces follow active light, dark, and palette tokens live.
        </p>
      </PageSection>
    </Page>
  )
}`

const noticeHeaderSnippet = `Subject: Legal Notice - Desktop App Workspace
To: legal@example.com
X-Workspace-Version: 2.1
X-Notice-Category: Terms Inquiry`

const noticeChannels = [
  {
    type: 'Security disclosure',
    channel: 'security@example.com',
    responseSla: '24 hours',
  },
  {
    type: 'Privacy & data export',
    channel: 'privacy@example.com',
    responseSla: '3 business days',
  },
  {
    type: 'Billing & licensing',
    channel: 'billing@example.com',
    responseSla: '2 business days',
  },
  {
    type: 'General legal notice',
    channel: 'legal@example.com',
    responseSla: '5 business days',
  },
] as const

export function TypographyPage() {
  const { platform } = useAppServices()

  return (
    <Page width="wide" data-testid="design-system-typography">
      <ThemePreviewBar />

      <div
        className="mx-auto grid w-full max-w-3xl gap-6"
        data-testid="typography-reading-column"
      >
        <PageHeader
          eyebrow="Design System"
          title="Typography & Prose"
          description={
            <>
              Long-form headings, body copy, lists, quotes, code, and compact
              tables styled with semantic tokens from{' '}
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                src/theme/tokens.css
              </code>
              . Switch modes or palettes above to verify reading contrast across
              every text role.
            </>
          }
        />

        <PageSection
          title="Headings & Body Copy"
          description="Hierarchy, lead text, comfortable body measure, and supporting captions."
        >
          <Card>
            <CardContent className="grid gap-5 py-1">
              <article className="grid gap-4">
                <div className="grid gap-1.5">
                  <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                    Architecture Note · Updated Today
                  </p>
                  <h2 className="text-2xl font-semibold tracking-tight">
                    Keeping desktop interfaces legible across themes
                  </h2>
                  <p className="text-base leading-relaxed text-muted-foreground">
                    Long-form views need a steady reading rhythm, predictable
                    contrast in both light and dark modes, and line lengths that
                    stay around 65 to 75 characters.
                  </p>
                </div>

                <div className="grid gap-3 text-sm leading-7 text-foreground">
                  <p>
                    Every text color on this page maps to semantic CSS custom
                    properties rather than raw hex or OKLCH literals. Primary
                    paragraphs inherit the base foreground ink so body copy
                    stays clear over cards, popovers, and elevated panels.
                  </p>
                  <p>
                    When a downstream app adds a brand palette, headings, links,
                    and muted captions recalibrate together. Designers and
                    engineers can inspect realistic copy here before shipping
                    documentation views, release notes, or structured reports.
                  </p>
                </div>

                <Separator />

                <div className="grid gap-2">
                  <h3 className="text-lg font-medium tracking-tight">
                    Subsection heading (H3)
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Secondary explanations use muted foreground ink so readers
                    can scan section titles first and drop into detail when
                    needed.
                  </p>
                </div>

                <div className="grid gap-1.5">
                  <h4 className="text-base font-medium">
                    Minor group label (H4)
                  </h4>
                  <p className="text-xs text-muted-foreground">
                    Caption metadata: 12px muted text for timestamps, file
                    paths, and audit footnotes.
                  </p>
                </div>
              </article>
            </CardContent>
          </Card>
        </PageSection>

        <PageSection
          title="Inline Formatting"
          description="Emphasis, links, inline code, keyboard chips, deletions, and accent highlights."
        >
          <Card>
            <CardContent className="grid gap-4 py-1 text-sm leading-7">
              <p>
                Combine{' '}
                <strong className="font-semibold text-foreground">
                  strong emphasis
                </strong>{' '}
                for key decisions with <em className="italic">italic stress</em>{' '}
                for nuanced terms. Jump straight to{' '}
                <NavigationLink
                  to="/design-system"
                  className="font-medium text-foreground underline decoration-foreground/40 underline-offset-4 transition-colors hover:decoration-foreground"
                >
                  Token Foundations
                </NavigationLink>{' '}
                to inspect the underlying variables.
              </p>
              <p>
                Reference tokens like{' '}
                <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                  --surface-elevated
                </code>{' '}
                inline, label shortcuts such as{' '}
                <Kbd className="align-middle">
                  <HotkeyLabel
                    hotkey={{ key: 'k', modifiers: ['primary'] }}
                    isMacOS={platform.isMacOS}
                  />
                </Kbd>{' '}
                or{' '}
                <Kbd className="align-middle">
                  <HotkeyLabel
                    hotkey={{ key: 'b', modifiers: ['primary'] }}
                    isMacOS={platform.isMacOS}
                  />
                </Kbd>
                , retire old patterns like{' '}
                <del className="text-muted-foreground line-through">
                  ad-hoc page wrappers
                </del>
                , and call attention to{' '}
                <mark className="rounded bg-primary/15 px-1 py-0.5 text-foreground">
                  live palette updates
                </mark>
                .
              </p>
            </CardContent>
          </Card>
        </PageSection>

        <PageSection
          title="Lists"
          description="Unordered lists with nesting, ordered steps, and key-value descriptions."
        >
          <Card>
            <CardContent className="grid gap-5 py-1">
              <div className="grid gap-2">
                <h3 className="text-base font-medium">Unordered checklist</h3>
                <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
                  <li>
                    Keep semantic design tokens in{' '}
                    <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                      src/theme/tokens.css
                    </code>
                    .
                  </li>
                  <li>
                    Compose pages with shared shell layout containers:
                    <ul className="mt-1.5 list-[circle] space-y-1 pl-5 text-muted-foreground">
                      <li>
                        Use <code className="font-mono text-xs">narrow</code>{' '}
                        for settings and focused forms.
                      </li>
                      <li>
                        Use <code className="font-mono text-xs">wide</code> for
                        dashboards, galleries, and showcase views.
                      </li>
                    </ul>
                  </li>
                  <li>
                    Verify contrast across light mode, dark mode, and every
                    custom palette.
                  </li>
                </ul>
              </div>

              <Separator />

              <div className="grid gap-2">
                <h3 className="text-base font-medium">Ordered rollout steps</h3>
                <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed">
                  <li>
                    <strong className="font-medium text-foreground">
                      Register the module.
                    </strong>{' '}
                    <span className="text-muted-foreground">
                      Add routes, icons, and command palette entries in{' '}
                      <code className="font-mono text-xs text-foreground">
                        src/app.config.ts
                      </code>
                      .
                    </span>
                  </li>
                  <li>
                    <strong className="font-medium text-foreground">
                      Build the feature view.
                    </strong>{' '}
                    <span className="text-muted-foreground">
                      Keep feature code platform-agnostic by calling{' '}
                      <code className="font-mono text-xs text-foreground">
                        AppServices
                      </code>{' '}
                      hooks instead of host APIs.
                    </span>
                  </li>
                  <li>
                    <strong className="font-medium text-foreground">
                      Run the quality gates.
                    </strong>{' '}
                    <span className="text-muted-foreground">
                      Confirm Biome, TypeScript, Vitest, Knip, and Playwright
                      all pass cleanly.
                    </span>
                  </li>
                </ol>
              </div>

              <Separator />

              <div className="grid gap-2">
                <h3 className="text-base font-medium">Key-value metadata</h3>
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <div className="grid gap-0.5 rounded-lg border bg-muted/30 p-3">
                    <dt className="text-xs font-medium text-muted-foreground">
                      Heading & Body Font
                    </dt>
                    <dd className="font-medium">
                      Geist Variable (
                      <code className="font-mono text-xs">--font-sans</code>)
                    </dd>
                  </div>
                  <div className="grid gap-0.5 rounded-lg border bg-muted/30 p-3">
                    <dt className="text-xs font-medium text-muted-foreground">
                      Monospace Font
                    </dt>
                    <dd className="font-mono text-xs">
                      var(--font-mono) · tabular-nums
                    </dd>
                  </div>
                  <div className="grid gap-0.5 rounded-lg border bg-muted/30 p-3">
                    <dt className="text-xs font-medium text-muted-foreground">
                      Reading Measure
                    </dt>
                    <dd className="tabular-nums">max-w-3xl (48rem / 768px)</dd>
                  </div>
                  <div className="grid gap-0.5 rounded-lg border bg-muted/30 p-3">
                    <dt className="text-xs font-medium text-muted-foreground">
                      Scroll Container
                    </dt>
                    <dd>Single AppShell &lt;main&gt; landmark</dd>
                  </div>
                </dl>
              </div>
            </CardContent>
          </Card>
        </PageSection>

        <PageSection
          title="Blockquotes & Callouts"
          description="Editorial quotations paired with subtle informational and caution notes."
        >
          <Card>
            <CardContent className="grid gap-5 py-1">
              <figure className="grid gap-2">
                <blockquote className="border-l-2 border-primary pl-4 text-sm leading-relaxed text-foreground/90 italic">
                  &ldquo;Good desktop typography gets out of the way. When
                  spacing, contrast, and measure stay consistent across every
                  panel, users read the content instead of noticing the
                  chrome.&rdquo;
                </blockquote>
                <figcaption className="pl-4 text-xs text-muted-foreground">
                  Template Shell Guidelines · Typography &amp; Readability
                </figcaption>
              </figure>

              <div className="grid gap-3">
                <div
                  role="note"
                  aria-label="Information callout"
                  className="flex items-start gap-3 rounded-lg border bg-muted/50 p-3.5 text-sm"
                >
                  <InfoIcon
                    className="mt-0.5 size-4 shrink-0 text-foreground"
                    aria-hidden="true"
                  />
                  <div className="grid gap-1">
                    <p className="font-medium text-foreground">
                      Palette-aware accents
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Switch between Default, Forest, and Dusk in the bar above.
                      Callout borders, icons, and inline highlights update
                      without touching component markup.
                    </p>
                  </div>
                </div>

                <div
                  role="note"
                  aria-label="Caution callout"
                  className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3.5 text-sm"
                >
                  <AlertTriangleIcon
                    className="mt-0.5 size-4 shrink-0 text-destructive"
                    aria-hidden="true"
                  />
                  <div className="grid gap-1">
                    <p className="font-medium text-foreground">
                      Avoid nested vertical scrollboxes
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Never wrap feature pages in{' '}
                      <code className="font-mono text-foreground">
                        overflow-y-auto
                      </code>{' '}
                      or{' '}
                      <code className="font-mono text-foreground">
                        h-screen
                      </code>
                      . Let{' '}
                      <code className="font-mono text-foreground">
                        AppShell
                      </code>{' '}
                      scroll the page so sticky toolbars and route scroll resets
                      keep working.
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </PageSection>

        <PageSection
          title="Code Block & Compact Table"
          description="Fenced monospace code alongside structured tabular figures."
        >
          <Card>
            <CardContent className="grid gap-5 py-1">
              <pre className="overflow-x-auto rounded-lg border bg-muted/60 p-4 font-mono text-xs leading-relaxed text-foreground">
                <code>{sampleSnippet}</code>
              </pre>

              <Separator />

              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40 text-left text-xs font-medium text-muted-foreground">
                      <th scope="col" className="px-3.5 py-2.5">
                        Surface
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 text-right">
                        Target
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 text-right">
                        Measured
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 text-right">
                        Delta
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {releaseMetrics.map((row) => (
                      <tr
                        key={row.surface}
                        className="transition-colors hover:bg-muted/30"
                      >
                        <td className="px-3.5 py-2.5 font-medium">
                          {row.surface}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-xs text-muted-foreground tabular-nums">
                          {row.budget}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-xs tabular-nums">
                          {row.measured}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          <span className="inline-flex rounded-full bg-secondary px-2 py-0.5 font-mono text-xs font-medium text-secondary-foreground tabular-nums">
                            {row.delta}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </PageSection>

        <PageSection
          title="Long-form Document (Uncarded)"
          description="Continuous prose directly on the page canvas, such as Terms of Service, Privacy Policy, or release notes, without card chrome."
        >
          <article
            className="space-y-6 pt-1"
            data-testid="typography-uncarded-article"
          >
            <div className="space-y-2">
              <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                Legal · Effective December 1, 2026 · Version 2.1
              </p>
              <p className="text-2xl font-semibold tracking-tight">
                Terms of Service
              </p>
              <p className="text-base leading-relaxed text-muted-foreground">
                These terms govern your access to the desktop and web workspace
                application, local storage services, and connected
                synchronization features. Read them carefully before creating or
                importing files.
              </p>
            </div>

            <section className="space-y-3">
              <h3 className="text-lg font-semibold tracking-tight">
                1. Scope and Workspace Access
              </h3>
              <p className="text-sm leading-7 text-foreground">
                By launching the application, you agree to operate within your
                assigned license tier and maintain accurate local configuration.
                You can review your active runtime profile and appearance
                defaults at any time under{' '}
                <NavigationLink
                  to="/settings"
                  className="font-medium text-foreground underline decoration-foreground/40 underline-offset-4 transition-colors hover:decoration-foreground"
                >
                  Settings
                </NavigationLink>
                , or open the command palette with{' '}
                <Kbd className="align-middle">
                  <HotkeyLabel
                    hotkey={{ key: 'k', modifiers: ['primary'] }}
                    isMacOS={platform.isMacOS}
                  />
                </Kbd>
                .
              </p>
              <p className="text-sm leading-7 text-foreground">
                Preferences are stored locally under your configured{' '}
                <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                  storagePrefix
                </code>{' '}
                key. We treat your local files as{' '}
                <strong className="font-semibold text-foreground">
                  strictly yours
                </strong>{' '}
                and never upload file contents unless you{' '}
                <em className="italic">explicitly</em> enable an external sync
                provider.
              </p>
            </section>

            <section className="space-y-3">
              <h3 className="text-lg font-semibold tracking-tight">
                2. Acceptable Use and Obligations
              </h3>
              <p className="text-sm leading-7 text-foreground">
                Every workspace operator agrees to follow three baseline rules
                when extending or distributing builds created from this
                software:
              </p>
              <ol className="list-decimal space-y-2 pl-5 text-sm leading-7 text-foreground">
                <li>
                  <strong className="font-semibold">
                    Protect local credentials.
                  </strong>{' '}
                  Keep API keys and signing certificates in your operating
                  system keychain rather than plain configuration files.
                </li>
                <li>
                  <strong className="font-semibold">
                    Respect least-privilege boundaries.
                  </strong>{' '}
                  Grant desktop capabilities only for paths and commands
                  required by your active feature modules.
                </li>
                <li>
                  <strong className="font-semibold">
                    Preserve attribution notices.
                  </strong>{' '}
                  Retain upstream copyright and license headers when shipping
                  redistributed binaries.
                </li>
              </ol>

              <h4 className="pt-2 text-base font-medium tracking-tight">
                2.1 Permitted and Restricted Activities
              </h4>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-7 text-foreground">
                <li>
                  Permitted workspace workflows include:
                  <ul className="mt-1.5 list-[circle] space-y-1 pl-5 text-muted-foreground">
                    <li>
                      Customizing semantic palettes, typography, and layout
                      tiers for commercial or personal applications.
                    </li>
                    <li>
                      Running automated accessibility, security, and integration
                      tests against your own deployments.
                    </li>
                  </ul>
                </li>
                <li>
                  Restricted activities include attempting to bypass sandbox
                  boundaries, tampering with integrity checksums, or automating
                  abusive network traffic.
                </li>
              </ul>
            </section>

            <blockquote className="border-l-2 border-foreground/30 pl-4 text-sm leading-7 text-foreground/90 italic">
              Notice of Limitation: This software is provided &ldquo;as
              is&rdquo; without warranty of uninterrupted operation. Always keep
              verified off-device backups of critical records alongside atomic
              local snapshots.
            </blockquote>

            <section className="space-y-4">
              <h3 className="text-lg font-semibold tracking-tight">
                3. Notices and Response Times
              </h3>
              <p className="text-sm leading-7 text-foreground">
                Formal notices should include the workspace version and category
                header below so requests route to the right maintainer queue:
              </p>

              <pre className="overflow-x-auto rounded-lg border bg-muted/50 p-4 font-mono text-xs leading-relaxed text-foreground">
                <code>{noticeHeaderSnippet}</code>
              </pre>

              <Separator />

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs font-medium text-muted-foreground">
                      <th scope="col" className="py-2.5 pr-4">
                        Notice Type
                      </th>
                      <th scope="col" className="px-4 py-2.5">
                        Channel
                      </th>
                      <th scope="col" className="py-2.5 pl-4 text-right">
                        Response Time
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {noticeChannels.map((entry) => (
                      <tr key={entry.type}>
                        <td className="py-2.5 pr-4 font-medium text-foreground">
                          {entry.type}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                          {entry.channel}
                        </td>
                        <td className="py-2.5 pl-4 text-right font-mono text-xs text-foreground tabular-nums">
                          {entry.responseSla}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </article>
        </PageSection>
      </div>
    </Page>
  )
}
