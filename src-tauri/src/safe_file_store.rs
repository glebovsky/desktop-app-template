use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};

pub(crate) const DEFAULT_MAX_FILE_BYTES: u64 = 256 * 1024 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct SafeFileStoreConfig {
    pub(crate) max_bytes: u64,
    pub(crate) create_backup: bool,
}

impl Default for SafeFileStoreConfig {
    fn default() -> Self {
        Self {
            max_bytes: DEFAULT_MAX_FILE_BYTES,
            create_backup: true,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct FileSnapshot {
    pub(crate) bytes: Vec<u8>,
    pub(crate) fingerprint: [u8; 32],
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum StoreError {
    InvalidRequest,
    Conflict,
    PermissionDenied,
    Io,
}

pub(crate) fn compute_fingerprint(bytes: &[u8]) -> [u8; 32] {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    hasher.finalize().into()
}

pub(crate) fn map_io_error(err: std::io::Error) -> StoreError {
    match err.kind() {
        std::io::ErrorKind::PermissionDenied => StoreError::PermissionDenied,
        _ => StoreError::Io,
    }
}

pub(crate) fn backup_path_for(target: &Path) -> Result<PathBuf, StoreError> {
    let mut backup_name = target
        .file_name()
        .ok_or(StoreError::InvalidRequest)?
        .to_os_string();
    backup_name.push(".bak");
    Ok(target.with_file_name(backup_name))
}

pub(crate) fn read_file_with_config(
    path: &Path,
    config: SafeFileStoreConfig,
) -> Result<FileSnapshot, StoreError> {
    use std::io::Read;
    let metadata = std::fs::metadata(path).map_err(map_io_error)?;
    if !metadata.is_file() {
        return Err(StoreError::InvalidRequest);
    }
    let len = metadata.len();
    if len == 0 || len > config.max_bytes {
        return Err(StoreError::InvalidRequest);
    }
    let file = std::fs::File::open(path).map_err(map_io_error)?;
    let mut reader = file.take(config.max_bytes + 1);
    let mut bytes = Vec::with_capacity(len as usize);
    reader.read_to_end(&mut bytes).map_err(map_io_error)?;
    if bytes.is_empty() || bytes.len() as u64 > config.max_bytes {
        return Err(StoreError::InvalidRequest);
    }
    let fingerprint = compute_fingerprint(&bytes);
    Ok(FileSnapshot { bytes, fingerprint })
}

pub(crate) fn read_file(path: &Path) -> Result<FileSnapshot, StoreError> {
    read_file_with_config(path, SafeFileStoreConfig::default())
}

pub(crate) trait AtomicWriter {
    fn replace(&self, target: &Path, bytes: &[u8]) -> std::io::Result<()>;
}

pub(crate) struct DefaultAtomicWriter;

impl AtomicWriter for DefaultAtomicWriter {
    fn replace(&self, target: &Path, bytes: &[u8]) -> std::io::Result<()> {
        use std::io::Write;
        let mut file = atomic_write_file::AtomicWriteFile::options().open(target)?;
        file.write_all(bytes)?;
        file.commit()?;
        Ok(())
    }
}

pub(crate) trait BackupWriter {
    fn write_backup(&self, backup_path: &Path, bytes: &[u8]) -> std::io::Result<()>;
}

pub(crate) struct DefaultBackupWriter;

impl BackupWriter for DefaultBackupWriter {
    fn write_backup(&self, backup_path: &Path, bytes: &[u8]) -> std::io::Result<()> {
        use std::io::Write;
        let mut file = atomic_write_file::AtomicWriteFile::options().open(backup_path)?;
        file.write_all(bytes)?;
        file.commit()?;
        Ok(())
    }
}

pub(crate) fn write_with_config<W: AtomicWriter, B: BackupWriter>(
    writer: &W,
    backup_writer: &B,
    target: &Path,
    expected_baseline: Option<&[u8; 32]>,
    bytes: &[u8],
    config: SafeFileStoreConfig,
) -> Result<[u8; 32], StoreError> {
    if bytes.is_empty() || bytes.len() as u64 > config.max_bytes {
        return Err(StoreError::InvalidRequest);
    }

    match std::fs::metadata(target) {
        Ok(metadata) => {
            if !metadata.is_file() {
                return Err(StoreError::InvalidRequest);
            }
            if metadata.len() > config.max_bytes {
                return Err(if expected_baseline.is_some() {
                    StoreError::Conflict
                } else {
                    StoreError::InvalidRequest
                });
            }

            if expected_baseline.is_some() || config.create_backup {
                use std::io::Read;
                let file = std::fs::File::open(target).map_err(map_io_error)?;
                let mut reader = file.take(config.max_bytes + 1);
                let mut current_bytes =
                    Vec::with_capacity(std::cmp::min(metadata.len(), config.max_bytes) as usize);
                reader
                    .read_to_end(&mut current_bytes)
                    .map_err(map_io_error)?;
                if current_bytes.len() as u64 > config.max_bytes {
                    return Err(if expected_baseline.is_some() {
                        StoreError::Conflict
                    } else {
                        StoreError::InvalidRequest
                    });
                }

                if let Some(baseline) = expected_baseline {
                    let current_fingerprint = compute_fingerprint(&current_bytes);
                    if &current_fingerprint != baseline {
                        return Err(StoreError::Conflict);
                    }
                }

                if config.create_backup {
                    let backup_path = backup_path_for(target)?;
                    backup_writer
                        .write_backup(&backup_path, &current_bytes)
                        .map_err(map_io_error)?;
                }
            }
        }
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
            if expected_baseline.is_some() {
                return Err(StoreError::Conflict);
            }
        }
        Err(err) => return Err(map_io_error(err)),
    }

    writer.replace(target, bytes).map_err(map_io_error)?;

    Ok(compute_fingerprint(bytes))
}

pub(crate) fn write_with<W: AtomicWriter, B: BackupWriter>(
    writer: &W,
    backup_writer: &B,
    target: &Path,
    expected_baseline: Option<&[u8; 32]>,
    bytes: &[u8],
) -> Result<[u8; 32], StoreError> {
    write_with_config(
        writer,
        backup_writer,
        target,
        expected_baseline,
        bytes,
        SafeFileStoreConfig::default(),
    )
}

#[allow(dead_code)]
pub(crate) fn write_file(
    target: &Path,
    baseline: &[u8; 32],
    bytes: &[u8],
) -> Result<[u8; 32], StoreError> {
    write_with(
        &DefaultAtomicWriter,
        &DefaultBackupWriter,
        target,
        Some(baseline),
        bytes,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    struct FailingBackupWriter;
    impl BackupWriter for FailingBackupWriter {
        fn write_backup(&self, _backup_path: &Path, _bytes: &[u8]) -> std::io::Result<()> {
            Err(std::io::Error::new(
                std::io::ErrorKind::PermissionDenied,
                "forced backup error",
            ))
        }
    }

    struct FailingAtomicWriter;
    impl AtomicWriter for FailingAtomicWriter {
        fn replace(&self, _target: &Path, _bytes: &[u8]) -> std::io::Result<()> {
            Err(std::io::Error::other("forced atomic replace error"))
        }
    }

    #[test]
    fn changed_target_returns_conflict_without_writing() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("document.bin");
        std::fs::write(&path, [1, 2]).unwrap();
        let baseline = compute_fingerprint(&[1, 2]);

        std::fs::write(&path, [3, 4]).unwrap();

        assert_eq!(
            write_file(&path, &baseline, &[5, 6]),
            Err(StoreError::Conflict)
        );
        assert_eq!(std::fs::read(&path).unwrap(), vec![3, 4]);
    }

    #[test]
    fn read_rejects_empty_and_directories_and_respects_max_size() {
        let dir = tempdir().unwrap();
        let empty_path = dir.path().join("empty.bin");
        std::fs::write(&empty_path, []).unwrap();

        assert_eq!(read_file(&empty_path), Err(StoreError::InvalidRequest));
        assert_eq!(read_file(dir.path()), Err(StoreError::InvalidRequest));

        let sized_path = dir.path().join("sized.bin");
        std::fs::write(&sized_path, [1, 2, 3, 4, 5]).unwrap();
        let tight_config = SafeFileStoreConfig {
            max_bytes: 4,
            create_backup: true,
        };
        assert_eq!(
            read_file_with_config(&sized_path, tight_config),
            Err(StoreError::InvalidRequest)
        );
    }

    #[test]
    fn successful_read_computes_fingerprint() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("document.bin");
        let initial_bytes = vec![42, 43, 44];
        std::fs::write(&path, &initial_bytes).unwrap();

        let snapshot = read_file(&path).unwrap();
        assert_eq!(snapshot.bytes, initial_bytes);
        assert_eq!(snapshot.fingerprint, compute_fingerprint(&initial_bytes));
    }

    #[test]
    fn new_target_has_no_backup() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("new_document.bin");
        let bytes = vec![1, 2, 3];

        let result = write_with(
            &DefaultAtomicWriter,
            &DefaultBackupWriter,
            &path,
            None,
            &bytes,
        );
        assert_eq!(result.unwrap(), compute_fingerprint(&bytes));
        assert_eq!(std::fs::read(&path).unwrap(), bytes);

        let backup_path = dir.path().join("new_document.bin.bak");
        assert!(!backup_path.exists());
    }

    #[test]
    fn backup_can_be_disabled_via_config() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("no_backup.bin");
        let initial_bytes = vec![10, 20];
        std::fs::write(&path, &initial_bytes).unwrap();
        let baseline = compute_fingerprint(&initial_bytes);

        let new_bytes = vec![30, 40];
        let config = SafeFileStoreConfig {
            max_bytes: DEFAULT_MAX_FILE_BYTES,
            create_backup: false,
        };
        let new_fp = write_with_config(
            &DefaultAtomicWriter,
            &FailingBackupWriter,
            &path,
            Some(&baseline),
            &new_bytes,
            config,
        )
        .unwrap();

        assert_eq!(new_fp, compute_fingerprint(&new_bytes));
        assert_eq!(std::fs::read(&path).unwrap(), new_bytes);
        assert!(!dir.path().join("no_backup.bin.bak").exists());
    }

    #[test]
    fn deleted_target_returns_conflict_during_normal_save() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("deleted.bin");
        let baseline = compute_fingerprint(&[1, 2, 3]);

        assert_eq!(
            write_file(&path, &baseline, &[4, 5, 6]),
            Err(StoreError::Conflict)
        );
        assert!(!path.exists());
    }

    #[test]
    fn existing_target_creates_backup_and_refreshes_fingerprint() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("document.bin");
        let initial_bytes = vec![10, 20];
        std::fs::write(&path, &initial_bytes).unwrap();
        let baseline = compute_fingerprint(&initial_bytes);

        let new_bytes = vec![30, 40, 50];
        let new_fp = write_file(&path, &baseline, &new_bytes).unwrap();

        assert_eq!(new_fp, compute_fingerprint(&new_bytes));
        assert_eq!(std::fs::read(&path).unwrap(), new_bytes);

        let backup_path = dir.path().join("document.bin.bak");
        assert!(backup_path.exists());
        assert_eq!(std::fs::read(&backup_path).unwrap(), initial_bytes);
    }

    #[test]
    fn forced_backup_failure_preserves_target() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("document.bin");
        let initial_bytes = vec![1, 2, 3];
        std::fs::write(&path, &initial_bytes).unwrap();
        let baseline = compute_fingerprint(&initial_bytes);

        let result = write_with(
            &DefaultAtomicWriter,
            &FailingBackupWriter,
            &path,
            Some(&baseline),
            &[4, 5, 6],
        );

        assert_eq!(result, Err(StoreError::PermissionDenied));
        assert_eq!(std::fs::read(&path).unwrap(), initial_bytes);
    }

    #[test]
    fn forced_replacement_failure_preserves_target() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("document.bin");
        let initial_bytes = vec![1, 2, 3];
        std::fs::write(&path, &initial_bytes).unwrap();
        let baseline = compute_fingerprint(&initial_bytes);

        let result = write_with(
            &FailingAtomicWriter,
            &DefaultBackupWriter,
            &path,
            Some(&baseline),
            &[4, 5, 6],
        );

        assert_eq!(result, Err(StoreError::Io));
        assert_eq!(std::fs::read(&path).unwrap(), initial_bytes);
    }

    #[test]
    fn write_rejects_empty_bytes() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("document.bin");
        let baseline = [0u8; 32];

        assert_eq!(
            write_file(&path, &baseline, &[]),
            Err(StoreError::InvalidRequest)
        );
    }

    #[test]
    fn read_and_write_reject_sparse_oversized_file() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("sparse_oversized.bin");
        let file = std::fs::File::create(&path).unwrap();
        file.set_len(DEFAULT_MAX_FILE_BYTES + 1024).unwrap();
        drop(file);

        assert_eq!(read_file(&path), Err(StoreError::InvalidRequest));

        let baseline = [0u8; 32];
        assert_eq!(
            write_file(&path, &baseline, &[1, 2, 3]),
            Err(StoreError::Conflict)
        );
    }
}
