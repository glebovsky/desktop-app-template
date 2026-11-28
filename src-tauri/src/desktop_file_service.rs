use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use crate::safe_file_store::{
    read_file, write_with, AtomicWriter, BackupWriter, DefaultAtomicWriter, DefaultBackupWriter,
    StoreError, DEFAULT_MAX_FILE_BYTES,
};

pub const DESKTOP_FILE_SESSION_HEADER: &str = "x-desktop-file-session-id";
pub const DESKTOP_FILE_SUGGESTED_NAME_HEADER: &str = "x-desktop-file-suggested-name";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum FileErrorCode {
    Unsupported,
    PermissionDenied,
    Conflict,
    Io,
    StaleReference,
    Busy,
    InvalidRequest,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct CommandFailure {
    pub code: FileErrorCode,
}

impl CommandFailure {
    pub const UNSUPPORTED: Self = Self {
        code: FileErrorCode::Unsupported,
    };
    pub const PERMISSION_DENIED: Self = Self {
        code: FileErrorCode::PermissionDenied,
    };
    pub const CONFLICT: Self = Self {
        code: FileErrorCode::Conflict,
    };
    pub const IO: Self = Self {
        code: FileErrorCode::Io,
    };
    pub const STALE_REFERENCE: Self = Self {
        code: FileErrorCode::StaleReference,
    };
    pub const BUSY: Self = Self {
        code: FileErrorCode::Busy,
    };
    pub const INVALID_REQUEST: Self = Self {
        code: FileErrorCode::InvalidRequest,
    };
}

impl std::fmt::Display for CommandFailure {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{:?}", self.code)
    }
}

impl std::error::Error for CommandFailure {}

impl From<StoreError> for CommandFailure {
    fn from(err: StoreError) -> Self {
        match err {
            StoreError::InvalidRequest => CommandFailure::INVALID_REQUEST,
            StoreError::Conflict => CommandFailure::CONFLICT,
            StoreError::PermissionDenied => CommandFailure::PERMISSION_DENIED,
            StoreError::Io => CommandFailure::IO,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopFileDescriptor {
    pub session_id: String,
    pub name: String,
}

#[derive(Debug, Clone)]
pub(crate) struct ActiveSession {
    pub(crate) session_id: String,
    pub(crate) canonical_path: PathBuf,
    #[allow(dead_code)]
    pub(crate) display_name: String,
    pub(crate) baseline: [u8; 32],
    pub(crate) generation: u64,
}

#[derive(Debug, Clone)]
pub(crate) struct PendingSession {
    pub(crate) session_id: String,
    pub(crate) canonical_path: PathBuf,
    pub(crate) display_name: String,
}

#[derive(Default)]
struct SessionStore {
    active: Option<ActiveSession>,
    pending: Option<PendingSession>,
    generation_seq: u64,
}

pub(crate) trait FilePicker {
    fn pick_open_file(&self) -> Result<Option<PathBuf>, CommandFailure>;
    fn pick_save_file(&self, suggested_name: &str) -> Result<Option<PathBuf>, CommandFailure>;
}

struct BusyGuard<'a>(&'a AtomicBool);

impl Drop for BusyGuard<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

#[derive(Default)]
pub(crate) struct DesktopFileCore {
    sessions: Mutex<SessionStore>,
    busy: AtomicBool,
}

impl DesktopFileCore {
    fn acquire_busy(&self) -> Result<BusyGuard<'_>, CommandFailure> {
        match self
            .busy
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        {
            Ok(_) => Ok(BusyGuard(&self.busy)),
            Err(_) => Err(CommandFailure::BUSY),
        }
    }

    pub(crate) fn open(
        &self,
        picker: &impl FilePicker,
    ) -> Result<Option<DesktopFileDescriptor>, CommandFailure> {
        let _guard = self.acquire_busy()?;
        let picked = picker.pick_open_file()?;
        let path = match picked {
            Some(p) => p,
            None => return Ok(None),
        };

        let canonical = std::fs::canonicalize(&path).map_err(|err| match err.kind() {
            std::io::ErrorKind::PermissionDenied => CommandFailure::PERMISSION_DENIED,
            _ => CommandFailure::INVALID_REQUEST,
        })?;

        let metadata = std::fs::metadata(&canonical).map_err(|err| match err.kind() {
            std::io::ErrorKind::PermissionDenied => CommandFailure::PERMISSION_DENIED,
            _ => CommandFailure::IO,
        })?;

        if !metadata.is_file() {
            return Err(CommandFailure::INVALID_REQUEST);
        }

        let len = metadata.len();
        if len == 0 || len > DEFAULT_MAX_FILE_BYTES {
            return Err(CommandFailure::INVALID_REQUEST);
        }

        let display_name = canonical
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .ok_or(CommandFailure::INVALID_REQUEST)?;

        let session_id = uuid::Uuid::new_v4().to_string();

        let mut store = self.sessions.lock().unwrap();
        store.pending = Some(PendingSession {
            session_id: session_id.clone(),
            canonical_path: canonical,
            display_name: display_name.clone(),
        });

        Ok(Some(DesktopFileDescriptor {
            session_id,
            name: display_name,
        }))
    }

    pub(crate) fn read(&self, session_id: &str) -> Result<Vec<u8>, CommandFailure> {
        let _guard = self.acquire_busy()?;

        enum ReadTarget {
            Pending {
                canonical_path: PathBuf,
                display_name: String,
            },
            Active {
                canonical_path: PathBuf,
                generation: u64,
            },
        }

        let target = {
            let store = self.sessions.lock().unwrap();
            if let Some(pending) = store.pending.as_ref().filter(|p| p.session_id == session_id) {
                ReadTarget::Pending {
                    canonical_path: pending.canonical_path.clone(),
                    display_name: pending.display_name.clone(),
                }
            } else if let Some(active) = store.active.as_ref().filter(|a| a.session_id == session_id)
            {
                ReadTarget::Active {
                    canonical_path: active.canonical_path.clone(),
                    generation: active.generation,
                }
            } else {
                return Err(CommandFailure::STALE_REFERENCE);
            }
        };

        let (canonical_path, is_pending) = match &target {
            ReadTarget::Pending { canonical_path, .. } => (canonical_path.clone(), true),
            ReadTarget::Active { canonical_path, .. } => (canonical_path.clone(), false),
        };

        let snapshot = match read_file(&canonical_path) {
            Ok(s) => s,
            Err(err) => {
                if is_pending {
                    let mut store = self.sessions.lock().unwrap();
                    if store
                        .pending
                        .as_ref()
                        .is_some_and(|p| p.session_id == session_id)
                    {
                        store.pending = None;
                    }
                }
                return Err(CommandFailure::from(err));
            }
        };

        let mut store = self.sessions.lock().unwrap();
        match target {
            ReadTarget::Pending { display_name, .. } => {
                if store
                    .pending
                    .as_ref()
                    .is_some_and(|p| p.session_id == session_id)
                {
                    store.pending = None;
                    store.generation_seq += 1;
                    store.active = Some(ActiveSession {
                        session_id: session_id.to_string(),
                        canonical_path,
                        display_name,
                        baseline: snapshot.fingerprint,
                        generation: store.generation_seq,
                    });
                }
            }
            ReadTarget::Active { generation, .. } => {
                if let Some(active) = store.active.as_mut() {
                    if active.session_id == session_id && active.generation == generation {
                        active.baseline = snapshot.fingerprint;
                    }
                }
            }
        }

        Ok(snapshot.bytes)
    }

    pub(crate) fn save(&self, session_id: &str, bytes: &[u8]) -> Result<(), CommandFailure> {
        self.save_with(&DefaultAtomicWriter, &DefaultBackupWriter, session_id, bytes)
    }

    pub(crate) fn save_with<W: AtomicWriter, B: BackupWriter>(
        &self,
        writer: &W,
        backup_writer: &B,
        session_id: &str,
        bytes: &[u8],
    ) -> Result<(), CommandFailure> {
        let _guard = self.acquire_busy()?;

        if bytes.is_empty() || bytes.len() as u64 > DEFAULT_MAX_FILE_BYTES {
            return Err(CommandFailure::INVALID_REQUEST);
        }

        let (canonical_path, baseline, generation) = {
            let store = self.sessions.lock().unwrap();
            match store.active.as_ref() {
                Some(active) if active.session_id == session_id => (
                    active.canonical_path.clone(),
                    active.baseline,
                    active.generation,
                ),
                _ => return Err(CommandFailure::STALE_REFERENCE),
            }
        };

        let new_fingerprint =
            write_with(writer, backup_writer, &canonical_path, Some(&baseline), bytes)
                .map_err(CommandFailure::from)?;

        let mut store = self.sessions.lock().unwrap();
        let matches = store
            .active
            .as_ref()
            .is_some_and(|a| a.session_id == session_id && a.generation == generation);
        if matches {
            store.generation_seq += 1;
            let next_gen = store.generation_seq;
            if let Some(active) = store.active.as_mut() {
                active.baseline = new_fingerprint;
                active.generation = next_gen;
            }
        }

        Ok(())
    }

    pub(crate) fn save_as(
        &self,
        picker: &impl FilePicker,
        suggested_name: &str,
        bytes: &[u8],
    ) -> Result<Option<DesktopFileDescriptor>, CommandFailure> {
        self.save_as_with(
            picker,
            &DefaultAtomicWriter,
            &DefaultBackupWriter,
            suggested_name,
            bytes,
        )
    }

    pub(crate) fn save_as_with<W: AtomicWriter, B: BackupWriter>(
        &self,
        picker: &impl FilePicker,
        writer: &W,
        backup_writer: &B,
        suggested_name: &str,
        bytes: &[u8],
    ) -> Result<Option<DesktopFileDescriptor>, CommandFailure> {
        let _guard = self.acquire_busy()?;

        let trimmed_name = suggested_name.trim();
        if trimmed_name.is_empty()
            || bytes.is_empty()
            || bytes.len() as u64 > DEFAULT_MAX_FILE_BYTES
        {
            return Err(CommandFailure::INVALID_REQUEST);
        }

        let (initial_gen, captured_active) = {
            let store = self.sessions.lock().unwrap();
            (
                store.generation_seq,
                store
                    .active
                    .as_ref()
                    .map(|a| (a.session_id.clone(), a.generation)),
            )
        };

        let picked = picker.pick_save_file(trimmed_name)?;
        let picked_path = match picked {
            Some(p) => p,
            None => return Ok(None),
        };

        let parent = picked_path.parent().ok_or(CommandFailure::INVALID_REQUEST)?;
        let canonical_parent = std::fs::canonicalize(parent).map_err(|err| match err.kind() {
            std::io::ErrorKind::PermissionDenied => CommandFailure::PERMISSION_DENIED,
            _ => CommandFailure::INVALID_REQUEST,
        })?;

        let file_name = picked_path
            .file_name()
            .ok_or(CommandFailure::INVALID_REQUEST)?;
        let canonical_target = canonical_parent.join(file_name);
        let display_name = file_name.to_string_lossy().into_owned();

        let new_fingerprint =
            write_with(writer, backup_writer, &canonical_target, None, bytes)
                .map_err(CommandFailure::from)?;

        let new_session_id = uuid::Uuid::new_v4().to_string();

        let mut store = self.sessions.lock().unwrap();
        let still_valid = if let Some((expected_id, expected_gen)) = captured_active {
            store
                .active
                .as_ref()
                .is_some_and(|a| a.session_id == expected_id && a.generation == expected_gen)
        } else {
            store.generation_seq == initial_gen
        };

        if !still_valid {
            return Ok(None);
        }

        store.generation_seq += 1;
        store.active = Some(ActiveSession {
            session_id: new_session_id.clone(),
            canonical_path: canonical_target,
            display_name: display_name.clone(),
            baseline: new_fingerprint,
            generation: store.generation_seq,
        });
        store.pending = None;

        Ok(Some(DesktopFileDescriptor {
            session_id: new_session_id,
            name: display_name,
        }))
    }

    #[cfg(test)]
    pub(crate) fn describe(
        &self,
        session_id: &str,
    ) -> Result<DesktopFileDescriptor, CommandFailure> {
        let store = self.sessions.lock().unwrap();
        if let Some(active) = store.active.as_ref() {
            if active.session_id == session_id {
                return Ok(DesktopFileDescriptor {
                    session_id: active.session_id.clone(),
                    name: active.display_name.clone(),
                });
            }
        }
        if let Some(pending) = store.pending.as_ref() {
            if pending.session_id == session_id {
                return Ok(DesktopFileDescriptor {
                    session_id: pending.session_id.clone(),
                    name: pending.display_name.clone(),
                });
            }
        }
        Err(CommandFailure::STALE_REFERENCE)
    }

    pub(crate) fn release(&self, session_id: &str) -> Result<(), CommandFailure> {
        let mut store = self.sessions.lock().unwrap();
        let mut matched = false;
        if store
            .active
            .as_ref()
            .is_some_and(|a| a.session_id == session_id)
        {
            store.active = None;
            matched = true;
        }
        if store
            .pending
            .as_ref()
            .is_some_and(|p| p.session_id == session_id)
        {
            store.pending = None;
            matched = true;
        }
        if matched {
            store.generation_seq += 1;
        }
        Ok(())
    }
}

pub(crate) struct TauriFilePicker<R: tauri::Runtime> {
    pub(crate) app: tauri::AppHandle<R>,
}

impl<R: tauri::Runtime> FilePicker for TauriFilePicker<R> {
    fn pick_open_file(&self) -> Result<Option<PathBuf>, CommandFailure> {
        use tauri_plugin_dialog::DialogExt;
        let picked = self.app.dialog().file().blocking_pick_file();

        match picked {
            Some(file_path) => {
                let path = file_path
                    .into_path()
                    .map_err(|_| CommandFailure::INVALID_REQUEST)?;
                Ok(Some(path))
            }
            None => Ok(None),
        }
    }

    fn pick_save_file(&self, suggested_name: &str) -> Result<Option<PathBuf>, CommandFailure> {
        use tauri_plugin_dialog::DialogExt;
        let picked = self
            .app
            .dialog()
            .file()
            .set_file_name(suggested_name)
            .blocking_save_file();

        match picked {
            Some(file_path) => {
                let path = file_path
                    .into_path()
                    .map_err(|_| CommandFailure::INVALID_REQUEST)?;
                Ok(Some(path))
            }
            None => Ok(None),
        }
    }
}

#[derive(Default)]
pub struct DesktopFileState {
    pub(crate) core: DesktopFileCore,
}

fn extract_header_str(
    request: &tauri::ipc::Request<'_>,
    header_name: &str,
) -> Result<String, CommandFailure> {
    let value = request
        .headers()
        .get(header_name)
        .ok_or(CommandFailure::INVALID_REQUEST)?;
    let s = value
        .to_str()
        .map_err(|_| CommandFailure::INVALID_REQUEST)?
        .trim();
    if s.is_empty() {
        return Err(CommandFailure::INVALID_REQUEST);
    }
    Ok(s.to_string())
}

fn extract_request_bytes<'a>(
    request: &'a tauri::ipc::Request<'_>,
) -> Result<&'a [u8], CommandFailure> {
    match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes) => {
            if bytes.is_empty() || bytes.len() as u64 > DEFAULT_MAX_FILE_BYTES {
                Err(CommandFailure::INVALID_REQUEST)
            } else {
                Ok(bytes.as_slice())
            }
        }
        _ => Err(CommandFailure::INVALID_REQUEST),
    }
}

#[tauri::command]
pub(crate) async fn desktop_open_file<R: tauri::Runtime>(
    state: tauri::State<'_, DesktopFileState>,
    app: tauri::AppHandle<R>,
) -> Result<Option<DesktopFileDescriptor>, CommandFailure> {
    let picker = TauriFilePicker { app };
    state.core.open(&picker)
}

#[tauri::command]
pub(crate) async fn desktop_read_file(
    session_id: String,
    state: tauri::State<'_, DesktopFileState>,
) -> Result<tauri::ipc::Response, CommandFailure> {
    let bytes = state.core.read(&session_id)?;
    Ok(tauri::ipc::Response::new(bytes))
}

#[tauri::command]
pub(crate) async fn desktop_save_file(
    request: tauri::ipc::Request<'_>,
    state: tauri::State<'_, DesktopFileState>,
) -> Result<(), CommandFailure> {
    let session_id = extract_header_str(&request, DESKTOP_FILE_SESSION_HEADER)?;
    let bytes = extract_request_bytes(&request)?;
    state.core.save(&session_id, bytes)
}

#[tauri::command]
pub(crate) async fn desktop_save_as_file<R: tauri::Runtime>(
    request: tauri::ipc::Request<'_>,
    state: tauri::State<'_, DesktopFileState>,
    app: tauri::AppHandle<R>,
) -> Result<Option<DesktopFileDescriptor>, CommandFailure> {
    let raw_name = extract_header_str(&request, DESKTOP_FILE_SUGGESTED_NAME_HEADER)?;
    let suggested_name = percent_encoding::percent_decode_str(&raw_name)
        .decode_utf8()
        .map_err(|_| CommandFailure::INVALID_REQUEST)?
        .into_owned();
    let bytes = extract_request_bytes(&request)?;
    let picker = TauriFilePicker { app };
    state.core.save_as(&picker, &suggested_name, bytes)
}

#[tauri::command]
pub(crate) fn desktop_release_file(
    session_id: String,
    state: tauri::State<'_, DesktopFileState>,
) -> Result<(), CommandFailure> {
    state.core.release(&session_id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    struct FakePicker {
        open_result: Option<PathBuf>,
        save_result: Option<PathBuf>,
    }

    impl FilePicker for FakePicker {
        fn pick_open_file(&self) -> Result<Option<PathBuf>, CommandFailure> {
            Ok(self.open_result.clone())
        }

        fn pick_save_file(&self, _suggested: &str) -> Result<Option<PathBuf>, CommandFailure> {
            Ok(self.save_result.clone())
        }
    }

    struct ReleasingAtomicWriter<'a> {
        service: &'a DesktopFileCore,
        session_id: String,
    }

    impl AtomicWriter for ReleasingAtomicWriter<'_> {
        fn replace(&self, target: &std::path::Path, bytes: &[u8]) -> std::io::Result<()> {
            self.service.release(&self.session_id).unwrap();
            DefaultAtomicWriter.replace(target, bytes)
        }
    }

    #[test]
    fn release_makes_a_session_stale() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("notes.txt");
        std::fs::write(&path, [1, 2, 3]).unwrap();

        let service = DesktopFileCore::default();
        let picker = FakePicker {
            open_result: Some(path),
            save_result: None,
        };

        let opened = service.open(&picker).unwrap().unwrap();
        service.release(&opened.session_id).unwrap();

        assert_eq!(
            service.describe(&opened.session_id),
            Err(CommandFailure::STALE_REFERENCE)
        );
    }

    #[test]
    fn dismissed_picker_returns_none() {
        let service = DesktopFileCore::default();
        let picker = FakePicker {
            open_result: None,
            save_result: None,
        };

        assert_eq!(service.open(&picker).unwrap(), None);
    }

    #[test]
    fn read_failure_removes_pending_session() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("notes.txt");
        std::fs::write(&path, [1, 2, 3]).unwrap();

        let service = DesktopFileCore::default();
        let picker = FakePicker {
            open_result: Some(path.clone()),
            save_result: None,
        };

        let opened = service.open(&picker).unwrap().unwrap();
        std::fs::remove_file(&path).unwrap();

        assert_eq!(service.read(&opened.session_id), Err(CommandFailure::IO));
        assert_eq!(
            service.describe(&opened.session_id),
            Err(CommandFailure::STALE_REFERENCE)
        );
    }

    #[test]
    fn one_live_operation_returns_busy() {
        let service = DesktopFileCore::default();
        let _guard = service.acquire_busy().unwrap();

        let picker = FakePicker {
            open_result: None,
            save_result: None,
        };

        assert_eq!(service.open(&picker), Err(CommandFailure::BUSY));
        assert_eq!(service.read("session-1"), Err(CommandFailure::BUSY));
        assert_eq!(service.save("session-1", &[1]), Err(CommandFailure::BUSY));
        assert_eq!(
            service.save_as(&picker, "new.txt", &[1]),
            Err(CommandFailure::BUSY)
        );
    }

    #[test]
    fn save_as_failure_retains_old_session() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("notes.txt");
        std::fs::write(&path, [1, 2, 3]).unwrap();

        let service = DesktopFileCore::default();
        let picker = FakePicker {
            open_result: Some(path),
            save_result: Some(dir.path().join("missing_dir/copy.txt")),
        };

        let opened = service.open(&picker).unwrap().unwrap();
        let bytes = service.read(&opened.session_id).unwrap();
        assert_eq!(bytes, vec![1, 2, 3]);

        let save_as_res = service.save_as(&picker, "copy.txt", &[4, 5, 6]);
        assert_eq!(save_as_res, Err(CommandFailure::INVALID_REQUEST));

        assert_eq!(
            service.describe(&opened.session_id).unwrap().session_id,
            opened.session_id
        );
        assert!(service.save(&opened.session_id, &[7, 8, 9]).is_ok());
    }

    #[test]
    fn save_as_accepts_non_ascii_suggested_name() {
        let dir = tempdir().unwrap();
        let target_path = dir.path().join("документ.txt");

        let service = DesktopFileCore::default();
        let picker = FakePicker {
            open_result: None,
            save_result: Some(target_path.clone()),
        };

        let res = service
            .save_as(&picker, "документ.txt", &[1, 2, 3])
            .unwrap()
            .unwrap();

        assert_eq!(res.name, "документ.txt");
        assert_eq!(std::fs::read(&target_path).unwrap(), vec![1, 2, 3]);
    }

    #[test]
    fn save_as_cancellation_retains_old_session() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("notes.txt");
        std::fs::write(&path, [1, 2, 3]).unwrap();

        let service = DesktopFileCore::default();
        let picker = FakePicker {
            open_result: Some(path),
            save_result: None,
        };

        let opened = service.open(&picker).unwrap().unwrap();
        service.read(&opened.session_id).unwrap();

        let save_as_res = service.save_as(&picker, "copy.txt", &[4, 5, 6]).unwrap();
        assert_eq!(save_as_res, None);

        assert_eq!(
            service.describe(&opened.session_id).unwrap().session_id,
            opened.session_id
        );
    }

    #[test]
    fn successful_save_as_replaces_with_new_session() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("notes.txt");
        std::fs::write(&path, [1, 2, 3]).unwrap();
        let copy_path = dir.path().join("copy.txt");

        let service = DesktopFileCore::default();
        let picker = FakePicker {
            open_result: Some(path),
            save_result: Some(copy_path.clone()),
        };

        let opened = service.open(&picker).unwrap().unwrap();
        service.read(&opened.session_id).unwrap();

        let save_as_desc = service
            .save_as(&picker, "copy.txt", &[4, 5, 6])
            .unwrap()
            .unwrap();
        assert_ne!(save_as_desc.session_id, opened.session_id);
        assert_eq!(save_as_desc.name, "copy.txt");

        assert_eq!(
            service.describe(&opened.session_id),
            Err(CommandFailure::STALE_REFERENCE)
        );
        assert_eq!(
            service.describe(&save_as_desc.session_id).unwrap().session_id,
            save_as_desc.session_id
        );
        assert_eq!(std::fs::read(copy_path).unwrap(), vec![4, 5, 6]);
    }

    #[test]
    fn command_failures_serialize_to_exact_code() {
        let cases = [
            (CommandFailure::UNSUPPORTED, r#"{"code":"unsupported"}"#),
            (
                CommandFailure::PERMISSION_DENIED,
                r#"{"code":"permission-denied"}"#,
            ),
            (CommandFailure::CONFLICT, r#"{"code":"conflict"}"#),
            (CommandFailure::IO, r#"{"code":"io"}"#),
            (
                CommandFailure::STALE_REFERENCE,
                r#"{"code":"stale-reference"}"#,
            ),
            (CommandFailure::BUSY, r#"{"code":"busy"}"#),
            (
                CommandFailure::INVALID_REQUEST,
                r#"{"code":"invalid-request"}"#,
            ),
        ];

        for (failure, expected_json) in cases {
            assert_eq!(serde_json::to_string(&failure).unwrap(), expected_json);
        }
    }

    #[test]
    fn release_during_save_leaves_session_stale() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("notes.txt");
        std::fs::write(&path, [1, 2, 3]).unwrap();

        let service = DesktopFileCore::default();
        let picker = FakePicker {
            open_result: Some(path),
            save_result: None,
        };

        let opened = service.open(&picker).unwrap().unwrap();
        service.read(&opened.session_id).unwrap();

        let writer = ReleasingAtomicWriter {
            service: &service,
            session_id: opened.session_id.clone(),
        };
        service
            .save_with(&writer, &DefaultBackupWriter, &opened.session_id, &[4, 5, 6])
            .unwrap();

        assert_eq!(
            service.describe(&opened.session_id),
            Err(CommandFailure::STALE_REFERENCE)
        );
    }
}
