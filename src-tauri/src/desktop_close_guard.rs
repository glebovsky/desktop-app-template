use serde::Serialize;
use std::sync::{Mutex, MutexGuard, PoisonError};
use tauri::{AppHandle, CloseRequestApi, Emitter, ExitRequestApi, Manager, Runtime, Window};

pub const CLOSE_REQUESTED_EVENT: &str = "app://close-requested";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CloseRequestedPayload {
    pub request_id: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PendingCloseAction {
    CloseWindow,
    QuitApp,
}

#[derive(Debug, Default)]
struct CloseGuardInner {
    active: bool,
    next_request_id: u64,
    pending: Option<(u64, PendingCloseAction)>,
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

    pub fn set_active(&self, active: bool, cancel_request_id: Option<u64>) {
        let mut inner = self.lock_inner();
        if let Some(cancel_id) = cancel_request_id {
            if inner
                .pending
                .is_some_and(|(pending_id, _)| pending_id == cancel_id)
            {
                inner.pending = None;
            }
            if !active {
                inner.active = false;
                inner.pending = None;
                inner.confirmed = false;
            }
            return;
        }

        if !active {
            inner.active = false;
            inner.pending = None;
            inner.confirmed = false;
            return;
        }

        inner.active = true;
        inner.confirmed = false;
    }

    pub fn is_active(&self) -> bool {
        self.lock_inner().active
    }

    pub fn pending_action(&self) -> Option<(u64, PendingCloseAction)> {
        self.lock_inner().pending
    }

    fn record_pending(&self, action: PendingCloseAction) -> Option<u64> {
        let mut inner = self.lock_inner();
        if inner.active && !inner.confirmed {
            inner.next_request_id = inner.next_request_id.wrapping_add(1).max(1);
            let request_id = inner.next_request_id;
            inner.pending = Some((request_id, action));
            Some(request_id)
        } else {
            None
        }
    }

    /// Records a pending `CloseWindow` with a fresh request ID and returns it
    /// when the guard is active and the close has not already been confirmed.
    pub fn intercept_window_close(&self) -> Option<u64> {
        self.record_pending(PendingCloseAction::CloseWindow)
    }

    /// Records a pending `QuitApp` with a fresh request ID and returns it when
    /// the guard is active and the exit has not already been confirmed. Updater
    /// restarts bypass the guard because the new bundle is already written to disk.
    pub fn intercept_quit(&self, exit_code: Option<i32>) -> Option<u64> {
        if exit_code == Some(tauri::RESTART_EXIT_CODE) {
            return None;
        }
        self.record_pending(PendingCloseAction::QuitApp)
    }

    /// Consumes the pending close or quit action (when `request_id` is `None`
    /// or matches the current pending request), clears the guard, and marks
    /// the follow-up close/exit confirmed so it is not re-intercepted.
    pub fn confirm_close(&self, request_id: Option<u64>) -> Option<PendingCloseAction> {
        let mut inner = self.lock_inner();
        let (pending_id, action) = inner.pending?;
        if let Some(expected_id) = request_id {
            if pending_id != expected_id {
                return None;
            }
        }
        inner.pending = None;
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
    if let Some(request_id) = state.intercept_window_close() {
        api.prevent_close();
        let _ = app.emit_to(
            "main",
            CLOSE_REQUESTED_EVENT,
            CloseRequestedPayload { request_id },
        );
    }
}

pub fn handle_quit_menu_action<R: Runtime>(app: &AppHandle<R>) {
    let Some(window) = app.get_webview_window("main") else {
        app.exit(0);
        return;
    };
    let state = app.state::<DesktopCloseGuardState>();
    if let Some(request_id) = state.intercept_quit(None) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
        let _ = app.emit_to(
            "main",
            CLOSE_REQUESTED_EVENT,
            CloseRequestedPayload { request_id },
        );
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
    if let Some(request_id) = state.intercept_quit(code) {
        api.prevent_exit();
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
        let _ = app.emit_to(
            "main",
            CLOSE_REQUESTED_EVENT,
            CloseRequestedPayload { request_id },
        );
    }
}

#[tauri::command]
pub(crate) fn desktop_set_close_guard(
    state: tauri::State<'_, DesktopCloseGuardState>,
    active: bool,
    cancel_request_id: Option<u64>,
) {
    state.set_active(active, cancel_request_id);
}

#[tauri::command]
pub(crate) fn desktop_confirm_close<R: Runtime>(
    app: AppHandle<R>,
    state: tauri::State<'_, DesktopCloseGuardState>,
    request_id: Option<u64>,
) {
    let Some(action) = state.confirm_close(request_id) else {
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
        assert_eq!(state.intercept_window_close(), None);
        assert_eq!(state.intercept_quit(None), None);
        assert_eq!(state.intercept_quit(Some(0)), None);
        assert_eq!(state.pending_action(), None);
        assert_eq!(state.confirm_close(None), None);
    }

    #[test]
    fn active_guard_intercepts_window_close_and_confirm_clears_state() {
        let state = DesktopCloseGuardState::default();
        state.set_active(true, None);

        assert!(state.is_active());
        let request_id = state.intercept_window_close().expect("intercepted");
        assert_eq!(request_id, 1);
        assert_eq!(
            state.pending_action(),
            Some((1, PendingCloseAction::CloseWindow))
        );

        assert_eq!(
            state.confirm_close(Some(1)),
            Some(PendingCloseAction::CloseWindow)
        );
        assert!(!state.is_active());
        assert_eq!(state.pending_action(), None);

        // Follow-up close and exit events are not re-intercepted after confirm.
        assert_eq!(state.intercept_window_close(), None);
        assert_eq!(state.intercept_quit(None), None);
        assert_eq!(state.confirm_close(None), None);
    }

    #[test]
    fn active_guard_intercepts_quit_and_overwrites_earlier_pending_action() {
        let state = DesktopCloseGuardState::default();
        state.set_active(true, None);

        let first = state.intercept_window_close().expect("first intercepted");
        assert_eq!(first, 1);
        assert_eq!(
            state.pending_action(),
            Some((1, PendingCloseAction::CloseWindow))
        );

        let second = state.intercept_quit(None).expect("second intercepted");
        assert_eq!(second, 2);
        assert_eq!(
            state.pending_action(),
            Some((2, PendingCloseAction::QuitApp))
        );

        // Stale confirm for the first request must not consume the second request.
        assert_eq!(state.confirm_close(Some(first)), None);
        assert_eq!(
            state.pending_action(),
            Some((2, PendingCloseAction::QuitApp))
        );

        assert_eq!(
            state.confirm_close(Some(second)),
            Some(PendingCloseAction::QuitApp)
        );
        assert!(!state.is_active());
        assert_eq!(state.intercept_quit(Some(0)), None);
    }

    #[test]
    fn disabling_guard_clears_pending_action() {
        let state = DesktopCloseGuardState::default();
        state.set_active(true, None);
        let request_id = state.intercept_window_close().expect("intercepted");
        assert_eq!(
            state.pending_action(),
            Some((request_id, PendingCloseAction::CloseWindow))
        );

        state.set_active(false, None);
        assert!(!state.is_active());
        assert_eq!(state.pending_action(), None);
        assert_eq!(state.confirm_close(None), None);
    }

    #[test]
    fn matching_cancel_clears_pending_action_and_subsequent_confirm_is_noop() {
        let state = DesktopCloseGuardState::default();
        state.set_active(true, None);

        let close_id = state.intercept_window_close().expect("intercepted");
        state.set_active(true, Some(close_id));
        assert!(state.is_active());
        assert_eq!(state.pending_action(), None);
        assert_eq!(state.confirm_close(Some(close_id)), None);
        assert_eq!(state.confirm_close(None), None);

        let quit_id = state.intercept_quit(None).expect("intercepted");
        state.set_active(true, Some(quit_id));
        assert!(state.is_active());
        assert_eq!(state.pending_action(), None);
        assert_eq!(state.confirm_close(Some(quit_id)), None);
        assert_eq!(state.confirm_close(None), None);
    }

    #[test]
    fn stale_cancel_does_not_clear_newer_pending_request() {
        let state = DesktopCloseGuardState::default();
        state.set_active(true, None);

        let request_a = state.intercept_window_close().expect("close A");
        let request_b = state.intercept_quit(None).expect("quit B");
        assert_ne!(request_a, request_b);

        // Stale cancel for request A arrives after request B was intercepted.
        state.set_active(true, Some(request_a));
        assert!(state.is_active());
        assert_eq!(
            state.pending_action(),
            Some((request_b, PendingCloseAction::QuitApp))
        );

        // Normal set_active(true, None) also leaves request B untouched.
        state.set_active(true, None);
        assert_eq!(
            state.pending_action(),
            Some((request_b, PendingCloseAction::QuitApp))
        );

        // Confirming request B still completes request B.
        assert_eq!(
            state.confirm_close(Some(request_b)),
            Some(PendingCloseAction::QuitApp)
        );

        // Even a stale cancel arriving after B already confirmed must not re-arm the guard.
        state.set_active(true, Some(request_a));
        assert!(!state.is_active());
        assert_eq!(state.intercept_window_close(), None);
        assert_eq!(state.intercept_quit(None), None);
    }

    #[test]
    fn reenabling_guard_after_confirmed_close_restores_interception() {
        let state = DesktopCloseGuardState::default();
        state.set_active(true, None);
        let first = state.intercept_window_close().expect("intercepted");
        assert_eq!(
            state.confirm_close(Some(first)),
            Some(PendingCloseAction::CloseWindow)
        );

        state.set_active(true, None);
        assert!(state.is_active());
        let second = state.intercept_window_close().expect("re-intercepted");
        assert_eq!(
            state.pending_action(),
            Some((second, PendingCloseAction::CloseWindow))
        );
    }

    #[test]
    fn confirm_without_pending_action_is_a_noop_even_while_active() {
        let state = DesktopCloseGuardState::default();
        state.set_active(true, None);

        assert_eq!(state.confirm_close(None), None);
        assert_eq!(state.confirm_close(Some(1)), None);
        assert!(state.is_active());
    }

    #[test]
    fn updater_restart_bypasses_exit_interception() {
        let state = DesktopCloseGuardState::default();
        state.set_active(true, None);

        assert_eq!(state.intercept_quit(Some(tauri::RESTART_EXIT_CODE)), None);
        assert_eq!(state.pending_action(), None);
        assert!(state.is_active());
    }

    #[test]
    fn close_requested_event_and_payload_serialize_as_expected() {
        assert_eq!(CLOSE_REQUESTED_EVENT, "app://close-requested");
        assert_eq!(
            serde_json::to_value(CloseRequestedPayload { request_id: 7 }).unwrap(),
            serde_json::json!({ "requestId": 7 })
        );
    }
}
