import { useAppServices } from '@app/providers'
import { Button } from '@ui/primitives/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@ui/primitives/card'
import { Kbd } from '@ui/primitives/kbd'
import { ExternalLink } from '@ui/shell/external-link'
import { HotkeyLabel } from '@ui/shell/hotkey-label'
import { NavigationLink } from '@ui/shell/navigation-link'
import { Page, PageHeader } from '@ui/shell/page-layout'

import { appConfig } from '@/app.config'
import { BuildManifestCard } from '../components/build-manifest-card'

export function HomePage() {
  const { platform } = useAppServices()

  return (
    <Page width="default">
      <PageHeader
        eyebrow={appConfig.tagline}
        title={`Welcome to ${appConfig.name}`}
        description="A reusable desktop and web application foundation with semantic OKLCH theme tokens, swappable UI primitives, and typed platform services."
      />

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Command Palette</CardTitle>
            <CardDescription>
              Jump to routes, switch themes, or invoke registered module actions
              from anywhere.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Kbd>
              <HotkeyLabel
                hotkey={{ key: 'k', modifiers: ['primary'] }}
                isMacOS={platform.isMacOS}
              />
            </Kbd>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Keyboard Shortcuts</CardTitle>
            <CardDescription>
              Inspect shell and module shortcuts or toggle the navigation
              sidebar without leaving the keyboard.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center gap-2">
            <Kbd>
              <HotkeyLabel
                hotkey={{ key: '/', modifiers: ['primary'] }}
                isMacOS={platform.isMacOS}
              />
            </Kbd>
            <Kbd>
              <HotkeyLabel
                hotkey={{ key: 'b', modifiers: ['primary'] }}
                isMacOS={platform.isMacOS}
              />
            </Kbd>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Visual Tokens</CardTitle>
            <CardDescription>
              Edit <code>src/theme/tokens.css</code> to rebrand colors, fonts,
              radii, and palettes in one place.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2">
            <Button
              variant="default"
              size="sm"
              nativeButton={false}
              render={<NavigationLink to="/design-system/components" />}
            >
              Components Gallery
            </Button>
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<NavigationLink to="/design-system" />}
            >
              Token Foundations
            </Button>
          </CardContent>
        </Card>
      </div>

      <BuildManifestCard />

      <p className="text-sm text-muted-foreground">
        The desktop shell runs on Tauri. The{' '}
        <ExternalLink
          href="https://tauri.app/"
          className="font-medium text-foreground underline decoration-foreground/40 underline-offset-4 transition-colors hover:decoration-foreground"
        >
          Tauri documentation
        </ExternalLink>{' '}
        opens in your default browser.
      </p>
    </Page>
  )
}
