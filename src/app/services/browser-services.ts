import { appConfig } from '../../app.config'
import { createBrowserFileService } from '../../platform/browser/browser-file-service'
import { createBrowserUpdateService } from '../../platform/browser/browser-update-service'
import { createNativeBrowserActivitySource } from '../../platform/browser/native-browser-activity-source'
import { createNativeBrowserClipboardApi } from '../../platform/browser/native-browser-clipboard-api'
import { createNativeBrowserCloseGuardAdapter } from '../../platform/browser/native-browser-close-guard-adapter'
import { createNativeBrowserConnectivitySource } from '../../platform/browser/native-browser-connectivity-source'
import { createNativeBrowserConsoleLogSink } from '../../platform/browser/native-browser-console-log-sink'
import { createNativeBrowserErrorSource } from '../../platform/browser/native-browser-error-source'
import { createNativeBrowserFileApi } from '../../platform/browser/native-browser-file-api'
import { createNativeBrowserHotkeySource } from '../../platform/browser/native-browser-hotkey-source'
import { createNativeBrowserPlatformService } from '../../platform/browser/native-browser-platform-service'
import { createNativeBrowserPreferencesStorage } from '../../platform/browser/native-browser-preferences-storage'
import { createNativeBrowserThemeEnvironment } from '../../platform/browser/native-browser-theme-api'
import { createActivityService } from './activity-service'
import type { AppServices } from './app-services'
import { createClipboardService } from './clipboard-service'
import { createCloseGuardService } from './close-guard-service'
import { createCommandService } from './command-service'
import { createConnectivityService } from './connectivity-service'
import { createHotkeyService } from './hotkey-service'
import { createLogService } from './log-service'
import { createPreferencesService } from './preferences-service'
import { createThemeService } from './theme-service'

export function createBrowserAppServices(): AppServices {
  const clipboardApi = createNativeBrowserClipboardApi()
  const paletteIds = appConfig.palettes.map((palette) => palette.id)
  const log = createLogService(
    [createNativeBrowserConsoleLogSink()],
    createNativeBrowserErrorSource(),
  )

  return {
    platform: createNativeBrowserPlatformService({ log }),
    files: createBrowserFileService(createNativeBrowserFileApi()),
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
    activity: createActivityService(createNativeBrowserActivitySource()),
    connectivity: createConnectivityService(
      createNativeBrowserConnectivitySource(),
    ),
    hotkeys: createHotkeyService(createNativeBrowserHotkeySource()),
    commands: createCommandService(),
    updates: createBrowserUpdateService(),
    log,
    closeGuard: createCloseGuardService(createNativeBrowserCloseGuardAdapter()),
  }
}
