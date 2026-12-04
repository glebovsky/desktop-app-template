import type { ActivityService } from './activity-service'
import type { ClipboardService } from './clipboard-service'
import type { CloseGuardService } from './close-guard-service'
import type { CommandService } from './command-service'
import type { ConnectivityService } from './connectivity-service'
import type { FileService } from './file-service'
import type { HotkeyService } from './hotkey-service'
import type { LogService } from './log-service'
import type { PlatformService } from './platform-service'
import type { PreferencesService } from './preferences-service'
import type { ThemeService } from './theme-service'
import type { UpdateService } from './update-service'

export interface AppServices {
  readonly files: FileService
  readonly clipboard: ClipboardService
  readonly activity: ActivityService
  readonly connectivity: ConnectivityService
  readonly hotkeys: HotkeyService
  readonly theme: ThemeService
  readonly preferences: PreferencesService
  readonly commands: CommandService
  readonly platform: PlatformService
  readonly updates: UpdateService
  readonly log: LogService
  readonly closeGuard: CloseGuardService
}
