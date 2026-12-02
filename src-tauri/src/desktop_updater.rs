use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

#[cfg(desktop)]
use std::sync::{atomic::AtomicU64, Arc};
#[cfg(desktop)]
use tauri::Emitter;
#[cfg(desktop)]
use tauri_plugin_updater::UpdaterExt;

pub const UPDATER_PROGRESS_EVENT: &str = "app://updater-progress";

/// Returns `true` only when `plugins.updater` in `tauri.conf.json` specifies both
/// a non-empty trimmed `pubkey` string and a non-empty `endpoints` array containing
/// at least one non-empty trimmed URL string.
pub fn is_updater_configured(config_value: Option<&serde_json::Value>) -> bool {
    let Some(object) = config_value.and_then(serde_json::Value::as_object) else {
        return false;
    };

    let has_pubkey = object
        .get("pubkey")
        .and_then(serde_json::Value::as_str)
        .is_some_and(|pubkey| !pubkey.trim().is_empty());

    let has_endpoint = object
        .get("endpoints")
        .and_then(serde_json::Value::as_array)
        .is_some_and(|endpoints| {
            endpoints.iter().any(|entry| {
                entry
                    .as_str()
                    .is_some_and(|endpoint| !endpoint.trim().is_empty())
            })
        });

    has_pubkey && has_endpoint
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum UpdaterErrorCode {
    Unconfigured,
    Busy,
    NoPendingUpdate,
    CheckFailed,
    InstallFailed,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdaterError {
    pub code: UpdaterErrorCode,
    pub message: String,
}

impl UpdaterError {
    pub fn unconfigured() -> Self {
        Self {
            code: UpdaterErrorCode::Unconfigured,
            message: "Desktop updater is not configured.".to_string(),
        }
    }

    pub fn busy() -> Self {
        Self {
            code: UpdaterErrorCode::Busy,
            message: "An update operation is already in progress.".to_string(),
        }
    }

    pub fn no_pending_update() -> Self {
        Self {
            code: UpdaterErrorCode::NoPendingUpdate,
            message: "No pending update is available to install.".to_string(),
        }
    }

    pub fn check_failed(message: impl Into<String>) -> Self {
        Self {
            code: UpdaterErrorCode::CheckFailed,
            message: message.into(),
        }
    }

    pub fn install_failed(message: impl Into<String>) -> Self {
        Self {
            code: UpdaterErrorCode::InstallFailed,
            message: message.into(),
        }
    }
}

impl std::fmt::Display for UpdaterError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{:?}: {}", self.code, self.message)
    }
}

impl std::error::Error for UpdaterError {}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopUpdaterStatus {
    pub configured: bool,
    pub current_version: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum DesktopCheckStatus {
    Unconfigured,
    UpToDate,
    Available,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopCheckForUpdateResult {
    pub status: DesktopCheckStatus,
    pub current_version: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub next_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

impl DesktopCheckForUpdateResult {
    pub fn unconfigured(current_version: String) -> Self {
        Self {
            status: DesktopCheckStatus::Unconfigured,
            current_version,
            next_version: None,
            notes: None,
        }
    }

    pub fn up_to_date(current_version: String) -> Self {
        Self {
            status: DesktopCheckStatus::UpToDate,
            current_version,
            next_version: None,
            notes: None,
        }
    }

    pub fn available(current_version: String, next_version: String, notes: Option<String>) -> Self {
        Self {
            status: DesktopCheckStatus::Available,
            current_version,
            next_version: Some(next_version),
            notes,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdaterProgressEvent {
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub finished: Option<bool>,
}

pub(crate) struct BusyGuard<'a>(&'a AtomicBool);

impl Drop for BusyGuard<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

pub struct DesktopUpdaterState {
    configured: bool,
    busy: AtomicBool,
    #[cfg(desktop)]
    pending_update: Mutex<Option<tauri_plugin_updater::Update>>,
}

impl Default for DesktopUpdaterState {
    fn default() -> Self {
        Self::new(false)
    }
}

impl DesktopUpdaterState {
    pub fn new(configured: bool) -> Self {
        Self {
            configured,
            busy: AtomicBool::new(false),
            #[cfg(desktop)]
            pending_update: Mutex::new(None),
        }
    }

    pub fn is_configured(&self) -> bool {
        self.configured
    }

    pub fn status(&self, current_version: String) -> DesktopUpdaterStatus {
        DesktopUpdaterStatus {
            configured: self.configured,
            current_version,
        }
    }

    pub(crate) fn acquire_busy(&self) -> Result<BusyGuard<'_>, UpdaterError> {
        match self
            .busy
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        {
            Ok(_) => Ok(BusyGuard(&self.busy)),
            Err(_) => Err(UpdaterError::busy()),
        }
    }

    pub(crate) fn begin_check(
        &self,
        current_version: &str,
    ) -> Result<CheckPreflight<'_>, UpdaterError> {
        if !self.configured {
            return Ok(CheckPreflight::Unconfigured(
                DesktopCheckForUpdateResult::unconfigured(current_version.to_string()),
            ));
        }

        let guard = self.acquire_busy()?;
        Ok(CheckPreflight::Ready(guard))
    }

    #[cfg(desktop)]
    pub(crate) fn begin_install(
        &self,
    ) -> Result<(BusyGuard<'_>, tauri_plugin_updater::Update), UpdaterError> {
        if !self.configured {
            return Err(UpdaterError::unconfigured());
        }

        let guard = self.acquire_busy()?;
        let pending = self
            .pending_update
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clone()
            .ok_or_else(UpdaterError::no_pending_update)?;

        Ok((guard, pending))
    }

    #[cfg(desktop)]
    fn set_pending_update(&self, update: Option<tauri_plugin_updater::Update>) {
        let mut slot = self
            .pending_update
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        *slot = update;
    }
}

pub(crate) enum CheckPreflight<'a> {
    Unconfigured(DesktopCheckForUpdateResult),
    Ready(BusyGuard<'a>),
}

#[tauri::command]
pub(crate) fn desktop_updater_status<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    state: tauri::State<'_, DesktopUpdaterState>,
) -> DesktopUpdaterStatus {
    state.status(app.package_info().version.to_string())
}

#[tauri::command]
pub(crate) async fn desktop_check_for_update<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    state: tauri::State<'_, DesktopUpdaterState>,
) -> Result<DesktopCheckForUpdateResult, UpdaterError> {
    let current_version = app.package_info().version.to_string();

    let _guard = match state.begin_check(&current_version)? {
        CheckPreflight::Unconfigured(result) => return Ok(result),
        CheckPreflight::Ready(guard) => guard,
    };

    #[cfg(desktop)]
    {
        let updater = app
            .updater()
            .map_err(|err| UpdaterError::check_failed(err.to_string()))?;
        let update = updater
            .check()
            .await
            .map_err(|err| UpdaterError::check_failed(err.to_string()))?;

        match update {
            Some(update) => {
                let result = DesktopCheckForUpdateResult::available(
                    update.current_version.clone(),
                    update.version.clone(),
                    update.body.clone(),
                );
                state.set_pending_update(Some(update));
                Ok(result)
            }
            None => {
                state.set_pending_update(None);
                Ok(DesktopCheckForUpdateResult::up_to_date(current_version))
            }
        }
    }

    #[cfg(not(desktop))]
    {
        Ok(DesktopCheckForUpdateResult::unconfigured(current_version))
    }
}

#[tauri::command]
pub(crate) async fn desktop_install_update<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    state: tauri::State<'_, DesktopUpdaterState>,
) -> Result<(), UpdaterError> {
    #[cfg(desktop)]
    {
        let (_guard, pending) = state.begin_install()?;

        let downloaded = Arc::new(AtomicU64::new(0));
        let total = Arc::new(Mutex::new(None::<u64>));

        let progress_app = app.clone();
        let progress_downloaded = Arc::clone(&downloaded);
        let progress_total = Arc::clone(&total);

        let finish_app = app.clone();
        let finish_downloaded = Arc::clone(&downloaded);
        let finish_total = Arc::clone(&total);

        pending
            .download_and_install(
                move |chunk_length, content_length| {
                    let bytes = progress_downloaded
                        .fetch_add(chunk_length as u64, Ordering::SeqCst)
                        .saturating_add(chunk_length as u64);
                    if let Some(len) = content_length {
                        let mut guard = progress_total
                            .lock()
                            .unwrap_or_else(|poisoned| poisoned.into_inner());
                        *guard = Some(len);
                    }
                    let _ = progress_app.emit_to(
                        "main",
                        UPDATER_PROGRESS_EVENT,
                        UpdaterProgressEvent {
                            downloaded_bytes: bytes,
                            total_bytes: content_length,
                            finished: None,
                        },
                    );
                },
                move || {
                    let bytes = finish_downloaded.load(Ordering::SeqCst);
                    let total_bytes = *finish_total
                        .lock()
                        .unwrap_or_else(|poisoned| poisoned.into_inner());
                    let _ = finish_app.emit_to(
                        "main",
                        UPDATER_PROGRESS_EVENT,
                        UpdaterProgressEvent {
                            downloaded_bytes: bytes,
                            total_bytes,
                            finished: Some(true),
                        },
                    );
                },
            )
            .await
            .map_err(|err| UpdaterError::install_failed(err.to_string()))?;

        state.set_pending_update(None);
        app.request_restart();
        Ok(())
    }

    #[cfg(not(desktop))]
    {
        let _ = (app, state);
        Err(UpdaterError::unconfigured())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn is_updater_configured_rejects_missing_or_incomplete_configs() {
        assert!(!is_updater_configured(None));
        assert!(!is_updater_configured(Some(&json!(null))));
        assert!(!is_updater_configured(Some(&json!("invalid"))));
        assert!(!is_updater_configured(Some(&json!({}))));
        assert!(!is_updater_configured(Some(&json!({
            "pubkey": "",
            "endpoints": ["https://updates.example.com/latest.json"]
        }))));
        assert!(!is_updater_configured(Some(&json!({
            "pubkey": "   ",
            "endpoints": ["https://updates.example.com/latest.json"]
        }))));
        assert!(!is_updater_configured(Some(&json!({
            "pubkey": "dW50cnVzdGVkIGNvbW1lbnQ6...",
            "endpoints": []
        }))));
        assert!(!is_updater_configured(Some(&json!({
            "pubkey": "dW50cnVzdGVkIGNvbW1lbnQ6...",
            "endpoints": ["", "   "]
        }))));
        assert!(!is_updater_configured(Some(&json!({
            "pubkey": "dW50cnVzdGVkIGNvbW1lbnQ6...",
            "endpoints": [123, null]
        }))));
        assert!(!is_updater_configured(Some(&json!({
            "pubkey": 42,
            "endpoints": ["https://updates.example.com/latest.json"]
        }))));
    }

    #[test]
    fn is_updater_configured_accepts_valid_pubkey_and_endpoints() {
        assert!(is_updater_configured(Some(&json!({
            "pubkey": "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk=",
            "endpoints": ["https://github.com/acme/app/releases/latest/download/latest.json"]
        }))));

        assert!(is_updater_configured(Some(&json!({
            "pubkey": "  dW50cnVzdGVk  ",
            "endpoints": ["", " https://updates.example.com/{{target}}/{{arch}}/{{current_version}} "]
        }))));
    }

    #[test]
    fn unconfigured_state_reports_status_and_blocks_install() {
        let state = DesktopUpdaterState::new(false);
        assert!(!state.is_configured());
        assert_eq!(
            state.status("1.0.0".to_string()),
            DesktopUpdaterStatus {
                configured: false,
                current_version: "1.0.0".to_string(),
            }
        );

        match state.begin_check("1.0.0").unwrap() {
            CheckPreflight::Unconfigured(result) => {
                assert_eq!(
                    result,
                    DesktopCheckForUpdateResult::unconfigured("1.0.0".to_string())
                );
            }
            CheckPreflight::Ready(_) => panic!("expected unconfigured preflight"),
        }

        #[cfg(desktop)]
        {
            let err = state.begin_install().err().expect("expected error");
            assert_eq!(err.code, UpdaterErrorCode::Unconfigured);
        }
    }

    #[test]
    fn configured_state_enforces_single_flight_and_requires_pending_update() {
        let state = DesktopUpdaterState::new(true);
        assert!(state.is_configured());

        #[cfg(desktop)]
        {
            let err = state.begin_install().err().expect("expected error");
            assert_eq!(err.code, UpdaterErrorCode::NoPendingUpdate);
        }

        let guard = match state.begin_check("1.0.0").unwrap() {
            CheckPreflight::Ready(guard) => guard,
            CheckPreflight::Unconfigured(_) => panic!("expected ready preflight"),
        };

        let busy_check = state.begin_check("1.0.0").err().expect("expected busy");
        assert_eq!(busy_check.code, UpdaterErrorCode::Busy);

        #[cfg(desktop)]
        {
            let busy_install = state.begin_install().err().expect("expected busy");
            assert_eq!(busy_install.code, UpdaterErrorCode::Busy);
        }

        drop(guard);

        assert!(matches!(
            state.begin_check("1.0.0").unwrap(),
            CheckPreflight::Ready(_)
        ));
    }

    #[test]
    fn ipc_payloads_serialize_with_expected_camel_case_and_kebab_case_fields() {
        let status_json = serde_json::to_value(DesktopUpdaterStatus {
            configured: true,
            current_version: "1.2.3".to_string(),
        })
        .unwrap();
        assert_eq!(
            status_json,
            json!({
                "configured": true,
                "currentVersion": "1.2.3"
            })
        );

        let check_up_to_date =
            serde_json::to_value(DesktopCheckForUpdateResult::up_to_date("1.2.3".to_string()))
                .unwrap();
        assert_eq!(
            check_up_to_date,
            json!({
                "status": "up-to-date",
                "currentVersion": "1.2.3"
            })
        );

        let check_available = serde_json::to_value(DesktopCheckForUpdateResult::available(
            "1.2.3".to_string(),
            "1.3.0".to_string(),
            Some("Bug fixes".to_string()),
        ))
        .unwrap();
        assert_eq!(
            check_available,
            json!({
                "status": "available",
                "currentVersion": "1.2.3",
                "nextVersion": "1.3.0",
                "notes": "Bug fixes"
            })
        );

        let chunk_progress = serde_json::to_value(UpdaterProgressEvent {
            downloaded_bytes: 512,
            total_bytes: Some(1024),
            finished: None,
        })
        .unwrap();
        assert_eq!(
            chunk_progress,
            json!({
                "downloadedBytes": 512,
                "totalBytes": 1024
            })
        );

        let finished_progress = serde_json::to_value(UpdaterProgressEvent {
            downloaded_bytes: 1024,
            total_bytes: Some(1024),
            finished: Some(true),
        })
        .unwrap();
        assert_eq!(
            finished_progress,
            json!({
                "downloadedBytes": 1024,
                "totalBytes": 1024,
                "finished": true
            })
        );

        let error_json = serde_json::to_value(UpdaterError::no_pending_update()).unwrap();
        assert_eq!(
            error_json,
            json!({
                "code": "no-pending-update",
                "message": "No pending update is available to install."
            })
        );
    }

    #[test]
    fn updater_progress_event_uses_app_scheme() {
        assert_eq!(UPDATER_PROGRESS_EVENT, "app://updater-progress");
    }
}
