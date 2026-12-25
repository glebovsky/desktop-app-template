import { useAppServices } from '@app/providers'
import { Card, CardContent } from '@ui/primitives/card'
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
        description="Semantic OKLCH tokens and global .prose typography."
      />
      <PageSection title="Highlights">
        <article className="prose">
          <p>All surfaces follow active light, dark, and palette tokens live.</p>
        </article>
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
              Apply the global{' '}
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                .prose
              </code>{' '}
              class from{' '}
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                src/theme/prose.css
              </code>{' '}
              to style bare semantic HTML with tokens from{' '}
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
            <CardContent className="py-1">
              <article className="prose prose-full">
                <p className="mb-1 text-xs font-medium tracking-wider text-muted-foreground uppercase">
                  Architecture Note · Updated Today
                </p>
                <h2 className="mt-0">
                  Keeping desktop interfaces legible across themes
                </h2>
                <p className="text-muted-foreground">
                  Long-form views need a steady reading rhythm, predictable
                  contrast in both light and dark modes, and line lengths that
                  stay around 65 to 75 characters.
                </p>

                <p>
                  Every text color on this page maps to semantic CSS custom
                  properties rather than raw hex or OKLCH literals. Primary
                  paragraphs inherit the base foreground ink so body copy stays
                  clear over cards, popovers, and elevated panels.
                </p>
                <p>
                  When a downstream app adds a brand palette, headings, links,
                  and muted captions recalibrate together. Designers and
                  engineers can inspect realistic copy here before shipping
                  documentation views, release notes, or structured reports.
                </p>

                <hr />

                <h3>Subsection heading (H3)</h3>
                <p>
                  Secondary explanations stay scannable under balanced headings
                  so readers can skim section titles first and drop into detail
                  when needed.
                </p>

                <h4>Minor group label (H4)</h4>
                <p>
                  <small>
                    Caption metadata: small muted text for timestamps, file
                    paths, and audit footnotes.
                  </small>
                </p>
              </article>
            </CardContent>
          </Card>
        </PageSection>

        <PageSection
          title="Inline Formatting"
          description="Emphasis, links, inline code, keyboard chips, abbreviations, deletions, and accent highlights."
        >
          <Card>
            <CardContent className="prose prose-full py-1">
              <p>
                Combine <strong>strong emphasis</strong> for key decisions with{' '}
                <em>italic stress</em> for nuanced terms and{' '}
                <abbr title="Web Content Accessibility Guidelines">WCAG</abbr>{' '}
                abbreviations. Jump straight to{' '}
                <NavigationLink to="/design-system">
                  Token Foundations
                </NavigationLink>{' '}
                to inspect the underlying variables.
              </p>
              <p>
                Reference tokens like <code>--surface-elevated</code> inline,
                label shortcuts such as{' '}
                <kbd>
                  <HotkeyLabel
                    hotkey={{ key: 'k', modifiers: ['primary'] }}
                    isMacOS={platform.isMacOS}
                  />
                </kbd>{' '}
                or{' '}
                <kbd>
                  <HotkeyLabel
                    hotkey={{ key: 'b', modifiers: ['primary'] }}
                    isMacOS={platform.isMacOS}
                  />
                </kbd>
                , retire old patterns like <del>ad-hoc page wrappers</del>, and
                call attention to <mark>live palette updates</mark>.
              </p>
            </CardContent>
          </Card>
        </PageSection>

        <PageSection
          title="Lists"
          description="Unordered lists with nesting, ordered steps, and definition lists."
        >
          <Card>
            <CardContent className="prose prose-full py-1">
              <h3>Unordered checklist</h3>
              <ul>
                <li>
                  Keep semantic design tokens in{' '}
                  <code>src/theme/tokens.css</code>.
                </li>
                <li>
                  Compose pages with shared shell layout containers:
                  <ul>
                    <li>
                      Use <code>narrow</code> for settings and focused forms.
                    </li>
                    <li>
                      Use <code>wide</code> for dashboards, galleries, and
                      showcase views.
                    </li>
                  </ul>
                </li>
                <li>
                  Verify contrast across light mode, dark mode, and every custom
                  palette.
                </li>
              </ul>

              <hr />

              <h3>Ordered rollout steps</h3>
              <ol>
                <li>
                  <strong>Register the module.</strong> Add routes, icons, and
                  command palette entries in <code>src/app.config.ts</code>.
                </li>
                <li>
                  <strong>Build the feature view.</strong> Keep feature code
                  platform-agnostic by calling <code>AppServices</code> hooks
                  instead of host APIs.
                </li>
                <li>
                  <strong>Run the quality gates.</strong> Confirm Biome,
                  TypeScript, Vitest, Knip, and Playwright all pass cleanly.
                </li>
              </ol>

              <hr />

              <h3>Key-value metadata</h3>
              <dl>
                <dt>Heading &amp; Body Font</dt>
                <dd>
                  Geist Variable (<code>--font-sans</code>)
                </dd>
                <dt>Monospace Font</dt>
                <dd>
                  <code>var(--font-mono)</code> with tabular numerals
                </dd>
                <dt>Default Prose Measure</dt>
                <dd>
                  <code>65ch</code> (opt out with <code>.prose-full</code> or{' '}
                  <code>max-w-none</code>)
                </dd>
                <dt>Scroll Container</dt>
                <dd>Single AppShell &lt;main&gt; landmark</dd>
              </dl>
            </CardContent>
          </Card>
        </PageSection>

        <PageSection
          title="Blockquotes & Callouts"
          description="Editorial quotations paired with .not-prose isolated UI callouts."
        >
          <Card>
            <CardContent className="prose prose-full py-1">
              <figure>
                <blockquote>
                  <p>
                    &ldquo;Good desktop typography gets out of the way. When
                    spacing, contrast, and measure stay consistent across every
                    panel, users read the content instead of noticing the
                    chrome.&rdquo;
                  </p>
                </blockquote>
                <figcaption>
                  Template Shell Guidelines · Typography &amp; Readability
                </figcaption>
              </figure>

              <div
                className="not-prose mt-5 grid gap-3"
                data-testid="typography-not-prose-callouts"
              >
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
            <CardContent className="prose prose-full py-1">
              <pre>
                <code>{sampleSnippet}</code>
              </pre>

              <hr />

              <div className="overflow-x-auto">
                <table>
                  <caption>Release build budgets and measured timings</caption>
                  <thead>
                    <tr>
                      <th scope="col">Surface</th>
                      <th scope="col" className="text-right">
                        Target
                      </th>
                      <th scope="col" className="text-right">
                        Measured
                      </th>
                      <th scope="col" className="text-right">
                        Delta
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {releaseMetrics.map((row) => (
                      <tr key={row.surface}>
                        <td>
                          <strong>{row.surface}</strong>
                        </td>
                        <td className="text-right font-mono text-muted-foreground">
                          {row.budget}
                        </td>
                        <td className="text-right font-mono">{row.measured}</td>
                        <td className="text-right">
                          <span className="inline-flex rounded-full bg-secondary px-2 py-0.5 font-mono text-xs font-medium text-secondary-foreground">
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
          description="Bare semantic HTML rendered directly on the page canvas with .prose and no per-element typography classes."
        >
          <article
            className="prose prose-full pt-1"
            data-testid="typography-uncarded-article"
          >
            <p className="mb-1 text-xs font-medium tracking-wider text-muted-foreground uppercase">
              Legal · Effective December 1, 2026 · Version 2.1
            </p>
            <p className="mt-0 mb-2 text-2xl font-semibold tracking-tight">
              Terms of Service
            </p>
            <p className="text-muted-foreground">
              These terms govern your access to the desktop and web workspace
              application, local storage services, and connected synchronization
              features. Read them carefully before creating or importing files.
            </p>

            <section>
              <h3>1. Scope and Workspace Access</h3>
              <p>
                By launching the application, you agree to operate within your
                assigned license tier and maintain accurate local configuration.
                You can review your active runtime profile and appearance
                defaults at any time under{' '}
                <NavigationLink to="/settings">Settings</NavigationLink>, or
                open the command palette with{' '}
                <kbd>
                  <HotkeyLabel
                    hotkey={{ key: 'k', modifiers: ['primary'] }}
                    isMacOS={platform.isMacOS}
                  />
                </kbd>
                .
              </p>
              <p>
                Preferences are stored locally under your configured{' '}
                <code>storagePrefix</code> key. We treat your local files as{' '}
                <strong>strictly yours</strong> and never upload file contents
                unless you <em>explicitly</em> enable an external sync provider.
              </p>
            </section>

            <section>
              <h3>2. Acceptable Use and Obligations</h3>
              <p>
                Every workspace operator agrees to follow three baseline rules
                when extending or distributing builds created from this
                software:
              </p>
              <ol>
                <li>
                  <strong>Protect local credentials.</strong> Keep API keys and
                  signing certificates in your operating system keychain rather
                  than plain configuration files.
                </li>
                <li>
                  <strong>Respect least-privilege boundaries.</strong> Grant
                  desktop capabilities only for paths and commands required by
                  your active feature modules.
                </li>
                <li>
                  <strong>Preserve attribution notices.</strong> Retain upstream
                  copyright and license headers when shipping redistributed
                  binaries.
                </li>
              </ol>

              <h4>2.1 Permitted and Restricted Activities</h4>
              <ul>
                <li>
                  Permitted workspace workflows include:
                  <ul>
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

            <blockquote>
              <p>
                Notice of Limitation: This software is provided &ldquo;as
                is&rdquo; without warranty of uninterrupted operation. Always
                keep verified off-device backups of critical records alongside
                atomic local snapshots.
              </p>
            </blockquote>

            <section>
              <h3>3. Notices and Response Times</h3>
              <p>
                Formal notices should include the workspace version and category
                header below so requests route to the right maintainer queue:
              </p>

              <pre>
                <code>{noticeHeaderSnippet}</code>
              </pre>

              <hr />

              <div className="overflow-x-auto">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Notice Type</th>
                      <th scope="col">Channel</th>
                      <th scope="col">Response Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {noticeChannels.map((entry) => (
                      <tr key={entry.type}>
                        <td>
                          <strong>{entry.type}</strong>
                        </td>
                        <td>
                          <code>{entry.channel}</code>
                        </td>
                        <td>{entry.responseSla}</td>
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
