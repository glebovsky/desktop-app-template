# Browser Platform Adapters

This directory implements the browser-side adapters for `AppServices`:

- **Files (`browser-file-service.ts`, `native-browser-file-api.ts`)**: Uses the File System Access API when available, with `<input type="file">` and `<a download>` fallbacks and SHA-256 conflict checks via Web Crypto.
- **Clipboard (`native-browser-clipboard-api.ts`)**: Wraps `navigator.clipboard.writeText` with best-effort clearing.
- **Activity (`native-browser-activity-source.ts`)**: Observes window blur/focus, document visibility transitions (`visibilitychange`), and optional user inactivity timeouts (`user-idle`).
- **Connectivity (`native-browser-connectivity-source.ts`)**: Reads `navigator.onLine` and observes `window` `online` and `offline` events. Reused by the desktop app services.
- **Hotkeys (`native-browser-hotkey-source.ts`)**: Normalizes `keydown` events into platform-independent `primary` (`Cmd` on macOS, `Ctrl` elsewhere), `alt`, and `shift` modifiers.
- **Theme (`native-browser-theme-api.ts`)**: Persists theme mode and palette to `localStorage`, follows `prefers-color-scheme`, and applies updates with View Transitions when supported and reduced motion is not enabled.
- **Preferences (`native-browser-preferences-storage.ts`)**: Persists Zod-validated versioned preferences to `localStorage` with an in-memory fallback when storage is unavailable.
- **Platform (`native-browser-platform-service.ts`)**: Exposes browser runtime metadata and reduced-motion queries. `openExternal` opens an `https:` or `mailto:` URL in a new tab with `noopener,noreferrer`.
- **Log (`native-browser-console-log-sink.ts`, `native-browser-error-source.ts`)**: Writes `LogService` entries to the matching `console` method and reports uncaught `window` `error` and `unhandledrejection` events to the service.
- **Updates (`browser-update-service.ts`)**: Polls `version.json` with `cache: 'no-store'` on an interval and throttled tab visibility returns in production builds, listens for `vite:preloadError`, and reloads the window on apply.
- **Close guard (`native-browser-close-guard-adapter.ts`)**: Attaches a `window` `beforeunload` listener only while at least one unsaved-changes guard is active, and removes it as soon as the last guard releases.
