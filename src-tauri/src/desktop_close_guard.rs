use std::sync::{Mutex, MutexGuard, PoisonError};
use tauri::{AppHandle, CloseRequestApi, Emitter, ExitRequestApi, Manager, Runtime, Window};

pub const CLOSE_REQUESTED_EVENT: &str = "app://close-requested";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PendingCloseAction {
    CloseWindow,
    QuitApp,
}

#[derive(Debug, Default)]
struct CloseGuardInner {
    active: bool,
    pending_action: Option<PendingCloseAction>,
    confirmed: bool,
}

#[derive(Debug, Default)]
pub struct DesktopCloseGuardState {
    inner: Mutex<CloseGuardInner>,
}

impl DesktopCloseGuardState {
    fn lock_inner(&self) -> MutexGuard<'_, CloseGuardInner> {
        self.inner.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn set_active(&self, active: bool) {
        let mut inner = self.lock_inner();
        inner.active = active;
        inner.pending_action = None;
        if active {
            inner.confirmed = false;
        }
    }

    pub fn is_active(&self) -> bool {
        self.lock_inner().active
    }

    pub fn pending_action(&self) -> Option<PendingCloseAction> {
        self.lock_inner().pending_action
    }

    /// Records a pending `CloseWindow` and returns `true` when the guard is
    /// active and the close has not already been confirmed.
    pub fn intercept_window_close(&self) -> bool {
        let mut inner = self.lock_inner();
        if inner.active && !inner.confirmed {
            inner.pending_action = Some(PendingCloseAction::CloseWindow);
            true
        } else {
            false
        }
    }

    /// Records a pending `QuitApp` and returns `true` when the guard is active
    /// and the exit has not already been confirmed. Updater restarts bypass the
    /// guard because the new bundle is already written to disk.
    pub fn intercept_quit(&self, exit_code: Option<i32>) -> bool {
        if exit_code == Some(tauri::RESTART_EXIT_CODE) {
            return false;
        }
        let mut inner = self.lock_inner();
        if inner.active && !inner.confirmed {
            inner.pending_action = Some(PendingCloseAction::QuitApp);
            true
        } else {
            false
        }
    }

    /// Consumes the pending close or quit action, clears the guard, and marks
    /// the follow-up close/exit confirmed so it is not re-intercepted.
    pub fn confirm_close(&self) -> Option<PendingCloseAction> {
        let mut inner = self.lock_inner();
        let action = inner.pending_action.take()?;
        inner.active = false;
        inner.confirmed = true;
        Some(action)
    }

    fn reset_confirmed(&self) {
        self.lock_inner().confirmed = false;
    }
}

pub fn handle_window_close_requested<R: Runtime>(window: &Window<R>, api: &CloseRequestApi) {
    if window.label() != "main" {
        return;
    }
    let app = window.app_handle();
    let state = app.state::<DesktopCloseGuardState>();
    if state.intercept_window_close() {
        api.prevent_close();
        let _ = app.emit_to("main", CLOSE_REQUESTED_EVENT, ());
    }
}

pub fn handle_quit_menu_action<R: Runtime>(app: &AppHandle<R>) {
    let Some(window) = app.get_webview_window("main") else {
        app.exit(0);
        return;
    };
    let state = app.state::<DesktopCloseGuardState>();
    if state.intercept_quit(None) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
        let _ = app.emit_to("main", CLOSE_REQUESTED_EVENT, ());
    } else {
        app.exit(0);
    }
}

pub fn handle_exit_requested<R: Runtime>(
    app: &AppHandle<R>,
    code: Option<i32>,
    api: &ExitRequestApi,
) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let state = app.state::<DesktopCloseGuardState>();
    if state.intercept_quit(code) {
        api.prevent_exit();
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
        let _ = app.emit_to("main", CLOSE_REQUESTED_EVENT, ());
    }
}

#[tauri::command]
pub(crate) fn desktop_set_close_guard(
    state: tauri::State<'_, DesktopCloseGuardState>,
    active: bool,
) {
    state.set_active(active);
}

#[tauri::command]
pub(crate) fn desktop_confirm_close<R: Runtime>(
    app: AppHandle<R>,
    state: tauri::State<'_, DesktopCloseGuardState>,
) {
    let Some(action) = state.confirm_close() else {
        return;
    };
    match action {
        PendingCloseAction::CloseWindow => {
            if let Some(window) = app.get_webview_window("main") {
                if window.close().is_err() {
                    state.reset_confirmed();
                }
            } else {
                state.reset_confirmed();
            }
        }
        PendingCloseAction::QuitApp => {
            app.exit(0);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn inactive_guard_does_not_intercept_window_close_or_quit() {
        let state = DesktopCloseGuardState::default();

        assert!(!state.is_active());
        assert!(!state.intercept_window_close());
        assert!(!state.intercept_quit(None));
        assert!(!state.intercept_quit(Some(0)));
        assert_eq!(state.pending_action(), None);
        assert_eq!(state.confirm_close(), None);
    }

    #[test]
    fn active_guard_intercepts_window_close_and_confirm_clears_state() {
        let state = DesktopCloseGuardState::default();
        state.set_active(true);

        assert!(state.is_active());
        assert!(state.intercept_window_close());
        assert_eq!(
            state.pending_action(),
            Some(PendingCloseAction::CloseWindow)
        );

        assert_eq!(state.confirm_close(), Some(PendingCloseAction::CloseWindow));
        assert!(!state.is_active());
        assert_eq!(state.pending_action(), None);

        // Follow-up close and exit events are not re-intercepted after confirm.
        assert!(!state.intercept_window_close());
        assert!(!state.intercept_quit(None));
        assert_eq!(state.confirm_close(), None);
    }

    #[test]
    fn active_guard_intercepts_quit_and_overwrites_earlier_pending_action() {
        let state = DesktopCloseGuardState::default();
        state.set_active(true);

        // User cancelled a window close, then pressed Cmd+Q.
        assert!(state.intercept_window_close());
        assert_eq!(
            state.pending_action(),
            Some(PendingCloseAction::CloseWindow)
        );

        assert!(state.intercept_quit(None));
        assert_eq!(state.pending_action(), Some(PendingCloseAction::QuitApp));

        assert_eq!(state.confirm_close(), Some(PendingCloseAction::QuitApp));
        assert!(!state.is_active());
        assert!(!state.intercept_quit(Some(0)));
    }

    #[test]
    fn disabling_guard_clears_pending_action() {
        let state = DesktopCloseGuardState::default();
        state.set_active(true);
        assert!(state.intercept_window_close());
        assert_eq!(
            state.pending_action(),
            Some(PendingCloseAction::CloseWindow)
        );

        state.set_active(false);
        assert!(!state.is_active());
        assert_eq!(state.pending_action(), None);
        assert_eq!(state.confirm_close(), None);
    }

    #[test]
    fn reasserting_active_guard_drops_pending_window_close_and_quit() {
        let state = DesktopCloseGuardState::default();
        state.set_active(true);

        assert!(state.intercept_window_close());
        assert_eq!(
            state.pending_action(),
            Some(PendingCloseAction::CloseWindow)
        );

        // Keep editing re-sends desktop_set_close_guard(true), dropping the pending request.
        state.set_active(true);
        assert!(state.is_active());
        assert_eq!(state.pending_action(), None);
        assert_eq!(state.confirm_close(), None);

        // Same behavior after a blocked quit request.
        assert!(state.intercept_quit(None));
        assert_eq!(state.pending_action(), Some(PendingCloseAction::QuitApp));

        state.set_active(true);
        assert!(state.is_active());
        assert_eq!(state.pending_action(), None);
        assert_eq!(state.confirm_close(), None);
    }

    #[test]
    fn reenabling_guard_after_confirmed_close_restores_interception() {
        let state = DesktopCloseGuardState::default();
        state.set_active(true);
        assert!(state.intercept_window_close());
        assert_eq!(state.confirm_close(), Some(PendingCloseAction::CloseWindow));

        state.set_active(true);
        assert!(state.is_active());
        assert!(state.intercept_window_close());
        assert_eq!(
            state.pending_action(),
            Some(PendingCloseAction::CloseWindow)
        );
    }

    #[test]
    fn confirm_without_pending_action_is_a_noop_even_while_active() {
        let state = DesktopCloseGuardState::default();
        state.set_active(true);

        assert_eq!(state.confirm_close(), None);
        assert!(state.is_active());
    }

    #[test]
    fn updater_restart_bypasses_exit_interception() {
        let state = DesktopCloseGuardState::default();
        state.set_active(true);

        assert!(!state.intercept_quit(Some(tauri::RESTART_EXIT_CODE)));
        assert_eq!(state.pending_action(), None);
        assert!(state.is_active());
    }

    #[test]
    fn close_requested_event_uses_app_scheme() {
        assert_eq!(CLOSE_REQUESTED_EVENT, "app://close-requested");
    }
}
