import { appConfig } from '../../app.config'
import { createNativeBrowserActivitySource } from '../../platform/browser/native-browser-activity-source'
import { createNativeBrowserConnectivitySource } from '../../platform/browser/native-browser-connectivity-source'
import { createNativeBrowserConsoleLogSink } from '../../platform/browser/native-browser-console-log-sink'
import { createNativeBrowserErrorSource } from '../../platform/browser/native-browser-error-source'
import { createNativeBrowserHotkeySource } from '../../platform/browser/native-browser-hotkey-source'
import { createNativeBrowserPreferencesStorage } from '../../platform/browser/native-browser-preferences-storage'
import { createNativeBrowserThemeEnvironment } from '../../platform/browser/native-browser-theme-api'
import { createTauriDesktopFileApi } from '../../platform/desktop/desktop-file-api'
import { createDesktopFileService } from '../../platform/desktop/desktop-file-service'
import { createTauriActivitySource } from '../../platform/desktop/tauri-activity-source'
import { createTauriClipboardApi } from '../../platform/desktop/tauri-clipboard-api'
import { createTauriCloseGuardAdapter } from '../../platform/desktop/tauri-close-guard-adapter'
import { createTauriLogSink } from '../../platform/desktop/tauri-log-sink'
import { createTauriPlatformService } from '../../platform/desktop/tauri-platform-service'
import { createTauriUpdateService } from '../../platform/desktop/tauri-update-service'
import {
  type ActivityListener,
  type ActivitySource,
  createActivityService,
} from './activity-service'
import type { AppServices } from './app-services'
import { createClipboardService } from './clipboard-service'
import { createCloseGuardService } from './close-guard-service'
import { createCommandService } from './command-service'
import { createConnectivityService } from './connectivity-service'
import { createHotkeyService } from './hotkey-service'
import { createLogService } from './log-service'
import { createPreferencesService } from './preferences-service'
import { createThemeService } from './theme-service'

function createDesktopActivitySource(): ActivitySource {
  const sources = [
    createNativeBrowserActivitySource(),
    createTauriActivitySource(),
  ]

  return {
    subscribe(listener: ActivityListener) {
      const unsubscribers: Array<() => void> = []

      try {
        for (const source of sources) {
          unsubscribers.push(source.subscribe(listener))
        }
      } catch (error) {
        for (const unsubscribe of unsubscribers) unsubscribe()
        throw error
      }

      let subscribed = true

      return () => {
        if (!subscribed) return
        subscribed = false
        for (const unsubscribe of unsubscribers) unsubscribe()
      }
    },
  }
}

export function createDesktopAppServices(): AppServices {
  const clipboardApi = createTauriClipboardApi()
  const paletteIds = appConfig.palettes.map((palette) => palette.id)
  const log = createLogService(
    [createNativeBrowserConsoleLogSink(), createTauriLogSink()],
    createNativeBrowserErrorSource(),
  )

  return {
    platform: createTauriPlatformService({ log }),
    files: createDesktopFileService(createTauriDesktopFileApi()),
    theme: createThemeService(
      createNativeBrowserThemeEnvironment({
        storagePrefix: appConfig.storagePrefix,
        defaultPalette: appConfig.defaultPalette,
        validPalettes: paletteIds,
      }),
      {
        defaultPalette: appConfig.defaultPalette,
        validPalettes: paletteIds,
      },
    ),
    preferences: createPreferencesService(
      createNativeBrowserPreferencesStorage(),
      `${appConfig.storagePrefix}.pref`,
    ),
    clipboard: createClipboardService(clipboardApi, clipboardApi.capabilities),
    activity: createActivityService(createDesktopActivitySource()),
    connectivity: createConnectivityService(
      createNativeBrowserConnectivitySource(),
    ),
    hotkeys: createHotkeyService(createNativeBrowserHotkeySource()),
    commands: createCommandService(),
    updates: createTauriUpdateService(),
    log,
    closeGuard: createCloseGuardService(createTauriCloseGuardAdapter()),
  }
}
