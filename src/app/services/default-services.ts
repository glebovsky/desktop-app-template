import { isDesktopRuntime } from '../../platform/desktop/runtime'
import { createBrowserAppServices } from './browser-services'
import { createDesktopAppServices } from './desktop-services'

export function createDefaultAppServices() {
  return isDesktopRuntime()
    ? createDesktopAppServices()
    : createBrowserAppServices()
}
