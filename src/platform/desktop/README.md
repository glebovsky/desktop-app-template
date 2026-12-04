# Desktop Platform Adapters (Tauri 2)

This directory implements the Tauri desktop adapters for `AppServices`:

- **Runtime detection (`runtime.ts`)**: Isolates `__TAURI_INTERNALS__` and macOS platform checks behind the platform boundary.
- **Files (`desktop-file-api.ts`, `desktop-file-service.ts`)**: Talks to the five custom Rust commands (`desktop_open_file`, `desktop_read_file`, `desktop_save_file`, `desktop_save_as_file`, `desktop_release_file`) using opaque UUID session IDs, SHA-256 conflict detection, and atomic saves with `.bak` backups.
- **Clipboard (`tauri-clipboard-api.ts`)**: Uses `tauri-plugin-clipboard-manager` with write-text and clear permissions only (never clipboard read).
- **Activity (`tauri-activity-source.ts`)**: Combines window blur/focus/minimize checks (`onFocusChanged` + `isMinimized`) with macOS `NSWorkspace` / `NSDistributedNotificationCenter` observers emitting `app://system-lifecycle` (`screen-locked`, `screen-unlocked`, `system-suspended`, `system-woke`). Windows and Linux do not yet emit OS screen-lock or suspend signals; this adapter does not observe every operating-system event and does not make a security protection claim on its own.
- **Platform (`tauri-platform-service.ts`)**: Subscribes to native menu `app://open-settings` events, observes fullscreen state changes so macOS traffic-light safe areas collapse in fullscreen, and reveals the initially hidden main window after first React paint. `openExternal` checks the URL and sends it to the Rust command `desktop_open_external`, which checks it again and opens the system handler.
- **Log (`tauri-log-sink.ts`)**: Forwards `LogService` entries to the Rust command `desktop_log`, which writes them to the `tauri-plugin-log` outputs. A failed invoke is dropped so it cannot throw into the app or re-enter the logger.
- **Close guard (`tauri-close-guard-adapter.ts`)**: Syncs guard state to Rust via `desktop_set_close_guard`, listens for `app://close-requested` when Rust intercepts window close or quit, and invokes `desktop_confirm_close` after the user chooses to discard changes.
