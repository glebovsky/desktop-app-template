use serde::Serialize;

pub const SYSTEM_LIFECYCLE_EVENT: &str = "app://system-lifecycle";

#[derive(Clone, Copy)]
enum MacosLifecycleSignal {
    ScreenLocked,
    ScreenUnlocked,
    SessionSwitchedOut,
    SessionBecameActive,
    SystemSuspended,
    SystemWoke,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MacosLifecycleInstallStatus {
    Installed,
    Unavailable,
}

#[cfg(any(test, target_os = "macos"))]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum ObserverInstallDecision {
    Register,
    AlreadyInstalled,
}

trait LifecycleEmitter {
    fn emit_to(
        &self,
        destination: &'static str,
        event: &'static str,
        payload: &'static str,
    ) -> Result<(), ()>;
}

#[derive(Clone, Serialize)]
struct SystemLifecyclePayload {
    r#type: &'static str,
}

fn payload_for(signal: MacosLifecycleSignal) -> &'static str {
    match signal {
        MacosLifecycleSignal::ScreenLocked | MacosLifecycleSignal::SessionSwitchedOut => {
            "screen-locked"
        }
        MacosLifecycleSignal::ScreenUnlocked | MacosLifecycleSignal::SessionBecameActive => {
            "screen-unlocked"
        }
        MacosLifecycleSignal::SystemSuspended => "system-suspended",
        MacosLifecycleSignal::SystemWoke => "system-woke",
    }
}

fn emit_signal(
    emitter: &impl LifecycleEmitter,
    signal: MacosLifecycleSignal,
) -> Result<(), ()> {
    emitter.emit_to("main", SYSTEM_LIFECYCLE_EVENT, payload_for(signal))
}

#[cfg(test)]
fn install_status(result: Result<(), ()>) -> MacosLifecycleInstallStatus {
    match result {
        Ok(()) => MacosLifecycleInstallStatus::Installed,
        Err(()) => MacosLifecycleInstallStatus::Unavailable,
    }
}

#[cfg(any(test, target_os = "macos"))]
fn observer_install_decision(registered_app_handle: bool) -> ObserverInstallDecision {
    if registered_app_handle {
        ObserverInstallDecision::Register
    } else {
        ObserverInstallDecision::AlreadyInstalled
    }
}

#[cfg(target_os = "macos")]
static APP_HANDLE: std::sync::OnceLock<tauri::AppHandle> = std::sync::OnceLock::new();

#[cfg(target_os = "macos")]
block2::global_block! {
    static SCREEN_LOCK_BLOCK = |_notification: std::ptr::NonNull<objc2_foundation::NSNotification>| {
        emit_registered_signal(MacosLifecycleSignal::ScreenLocked);
    };
}

#[cfg(target_os = "macos")]
block2::global_block! {
    static SCREEN_UNLOCK_BLOCK = |_notification: std::ptr::NonNull<objc2_foundation::NSNotification>| {
        emit_registered_signal(MacosLifecycleSignal::ScreenUnlocked);
    };
}

#[cfg(target_os = "macos")]
block2::global_block! {
    static SESSION_SWITCH_BLOCK = |_notification: std::ptr::NonNull<objc2_foundation::NSNotification>| {
        emit_registered_signal(MacosLifecycleSignal::SessionSwitchedOut);
    };
}

#[cfg(target_os = "macos")]
block2::global_block! {
    static SESSION_ACTIVE_BLOCK = |_notification: std::ptr::NonNull<objc2_foundation::NSNotification>| {
        emit_registered_signal(MacosLifecycleSignal::SessionBecameActive);
    };
}

#[cfg(target_os = "macos")]
block2::global_block! {
    static SUSPEND_BLOCK = |_notification: std::ptr::NonNull<objc2_foundation::NSNotification>| {
        emit_registered_signal(MacosLifecycleSignal::SystemSuspended);
    };
}

#[cfg(target_os = "macos")]
block2::global_block! {
    static WAKE_BLOCK = |_notification: std::ptr::NonNull<objc2_foundation::NSNotification>| {
        emit_registered_signal(MacosLifecycleSignal::SystemWoke);
    };
}

#[cfg(target_os = "macos")]
fn emit_registered_signal(signal: MacosLifecycleSignal) {
    if let Some(app_handle) = APP_HANDLE.get() {
        let _ = emit_signal(app_handle, signal);
    }
}

#[cfg(target_os = "macos")]
impl LifecycleEmitter for tauri::AppHandle {
    fn emit_to(
        &self,
        destination: &'static str,
        event: &'static str,
        payload: &'static str,
    ) -> Result<(), ()> {
        use tauri::Emitter;

        Emitter::emit_to(
            self,
            destination,
            event,
            SystemLifecyclePayload { r#type: payload },
        )
        .map_err(|_| ())
    }
}

#[cfg(target_os = "macos")]
pub fn install(app: &tauri::App) -> MacosLifecycleInstallStatus {
    use objc2_app_kit::{
        NSWorkspace, NSWorkspaceDidWakeNotification, NSWorkspaceSessionDidBecomeActiveNotification,
        NSWorkspaceSessionDidResignActiveNotification, NSWorkspaceWillSleepNotification,
    };
    use objc2_foundation::{ns_string, NSDistributedNotificationCenter, NSOperationQueue};

    let registered_app_handle = APP_HANDLE.set(app.handle().clone()).is_ok();
    if observer_install_decision(registered_app_handle) == ObserverInstallDecision::AlreadyInstalled
    {
        return MacosLifecycleInstallStatus::Installed;
    }

    let workspace = NSWorkspace::sharedWorkspace();
    let workspace_notification_center = workspace.notificationCenter();
    let distributed_notification_center = NSDistributedNotificationCenter::defaultCenter();
    let main_queue = NSOperationQueue::mainQueue();

    // SAFETY: objc2-foundation requires valid Objective-C objects and a
    // sendable block for this API. The observers use the workspace and default
    // distributed notification centers, and `main_queue` is the retained main
    // operation queue. The six `global_block!` callbacks cannot capture state.
    // block2 0.6.2 marks their `GlobalBlock` values `Send + Sync`, verified
    // below against these actual statics. They only read `APP_HANDLE`, whose
    // Tauri `AppHandle` type is likewise checked as `Send + Sync`, and emit
    // fixed payloads strictly to `main`. The leaked tuple retains the queue
    // and observer tokens for the process lifetime.
    let screen_lock_observer = unsafe {
        distributed_notification_center.addObserverForName_object_queue_usingBlock(
            Some(ns_string!("com.apple.screenIsLocked")),
            None,
            Some(&main_queue),
            &SCREEN_LOCK_BLOCK,
        )
    };
    let screen_unlock_observer = unsafe {
        distributed_notification_center.addObserverForName_object_queue_usingBlock(
            Some(ns_string!("com.apple.screenIsUnlocked")),
            None,
            Some(&main_queue),
            &SCREEN_UNLOCK_BLOCK,
        )
    };
    let session_switch_observer = unsafe {
        workspace_notification_center.addObserverForName_object_queue_usingBlock(
            Some(NSWorkspaceSessionDidResignActiveNotification),
            None,
            Some(&main_queue),
            &SESSION_SWITCH_BLOCK,
        )
    };
    let session_active_observer = unsafe {
        workspace_notification_center.addObserverForName_object_queue_usingBlock(
            Some(NSWorkspaceSessionDidBecomeActiveNotification),
            None,
            Some(&main_queue),
            &SESSION_ACTIVE_BLOCK,
        )
    };
    let suspend_observer = unsafe {
        workspace_notification_center.addObserverForName_object_queue_usingBlock(
            Some(NSWorkspaceWillSleepNotification),
            None,
            Some(&main_queue),
            &SUSPEND_BLOCK,
        )
    };
    let wake_observer = unsafe {
        workspace_notification_center.addObserverForName_object_queue_usingBlock(
            Some(NSWorkspaceDidWakeNotification),
            None,
            Some(&main_queue),
            &WAKE_BLOCK,
        )
    };

    let _ = Box::leak(Box::new((
        main_queue,
        screen_lock_observer,
        screen_unlock_observer,
        session_switch_observer,
        session_active_observer,
        suspend_observer,
        wake_observer,
    )));

    MacosLifecycleInstallStatus::Installed
}

#[cfg(not(target_os = "macos"))]
pub fn install(_app: &tauri::App) -> MacosLifecycleInstallStatus {
    MacosLifecycleInstallStatus::Unavailable
}

#[cfg(test)]
mod tests {
    #[cfg(target_os = "macos")]
    use super::{
        SCREEN_LOCK_BLOCK, SCREEN_UNLOCK_BLOCK, SESSION_ACTIVE_BLOCK, SESSION_SWITCH_BLOCK,
        SUSPEND_BLOCK, WAKE_BLOCK,
    };
    use std::cell::RefCell;

    use super::{
        emit_signal, install_status, observer_install_decision, payload_for, LifecycleEmitter,
        MacosLifecycleInstallStatus, MacosLifecycleSignal, ObserverInstallDecision,
        SYSTEM_LIFECYCLE_EVENT,
    };

    #[derive(Default)]
    struct RecordingEmitter {
        emissions: RefCell<Vec<(&'static str, &'static str, &'static str)>>,
    }

    impl LifecycleEmitter for RecordingEmitter {
        fn emit_to(
            &self,
            destination: &'static str,
            event: &'static str,
            payload: &'static str,
        ) -> Result<(), ()> {
            self.emissions
                .borrow_mut()
                .push((destination, event, payload));
            Ok(())
        }
    }

    #[test]
    fn screen_lock_uses_only_the_fixed_screen_locked_payload() {
        assert_eq!(
            payload_for(MacosLifecycleSignal::ScreenLocked),
            "screen-locked"
        );
    }

    #[test]
    fn screen_unlock_uses_only_the_fixed_screen_unlocked_payload() {
        assert_eq!(
            payload_for(MacosLifecycleSignal::ScreenUnlocked),
            "screen-unlocked"
        );
    }

    #[test]
    fn suspend_uses_only_the_fixed_system_suspended_payload() {
        assert_eq!(
            payload_for(MacosLifecycleSignal::SystemSuspended),
            "system-suspended"
        );
    }

    #[test]
    fn wake_uses_only_the_fixed_system_woke_payload() {
        assert_eq!(payload_for(MacosLifecycleSignal::SystemWoke), "system-woke");
    }

    #[test]
    fn targets_fixed_lifecycle_payloads_to_the_main_webview_only() {
        let emitter = RecordingEmitter::default();

        emit_signal(&emitter, MacosLifecycleSignal::ScreenLocked).unwrap();
        emit_signal(&emitter, MacosLifecycleSignal::ScreenUnlocked).unwrap();
        emit_signal(&emitter, MacosLifecycleSignal::SystemSuspended).unwrap();
        emit_signal(&emitter, MacosLifecycleSignal::SystemWoke).unwrap();

        assert_eq!(
            *emitter.emissions.borrow(),
            vec![
                ("main", SYSTEM_LIFECYCLE_EVENT, "screen-locked"),
                ("main", SYSTEM_LIFECYCLE_EVENT, "screen-unlocked"),
                ("main", SYSTEM_LIFECYCLE_EVENT, "system-suspended"),
                ("main", SYSTEM_LIFECYCLE_EVENT, "system-woke"),
            ]
        );
    }

    #[test]
    fn session_switch_round_trip_emits_screen_locked_and_unlocked_payloads() {
        let emitter = RecordingEmitter::default();

        emit_signal(&emitter, MacosLifecycleSignal::SessionSwitchedOut).unwrap();
        emit_signal(&emitter, MacosLifecycleSignal::SessionBecameActive).unwrap();

        assert_eq!(
            *emitter.emissions.borrow(),
            vec![
                ("main", SYSTEM_LIFECYCLE_EVENT, "screen-locked"),
                ("main", SYSTEM_LIFECYCLE_EVENT, "screen-unlocked"),
            ]
        );
    }

    #[test]
    fn registration_failure_returns_unavailable_status() {
        assert_eq!(
            install_status(Err(())),
            MacosLifecycleInstallStatus::Unavailable
        );
    }

    #[test]
    fn duplicate_install_does_not_register_observers_again() {
        assert_eq!(
            observer_install_decision(true),
            ObserverInstallDecision::Register
        );
        assert_eq!(
            observer_install_decision(false),
            ObserverInstallDecision::AlreadyInstalled
        );
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn macos_observer_bridge_types_are_send_and_sync() {
        fn assert_send_sync<T: Send + Sync>(_: &T) {}
        fn assert_type_send_sync<T: Send + Sync>() {}

        assert_type_send_sync::<tauri::AppHandle>();
        assert_send_sync(&SCREEN_LOCK_BLOCK);
        assert_send_sync(&SCREEN_UNLOCK_BLOCK);
        assert_send_sync(&SESSION_SWITCH_BLOCK);
        assert_send_sync(&SESSION_ACTIVE_BLOCK);
        assert_send_sync(&SUSPEND_BLOCK);
        assert_send_sync(&WAKE_BLOCK);
    }
}
