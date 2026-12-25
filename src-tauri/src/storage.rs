//! ボードデータの永続化。
//!
//! 途中でアプリやPCが落ちてもデータを失わないよう、次の方針で保存する。
//! - 一時ファイルに書き切ってから rename で置き換える（中途半端なファイルを残さない）
//! - 置き換える前の正常なデータを1世代だけ `.bak` に残す
//! - 本体が壊れていたら退避したうえで `.bak` から復旧する

use serde::Serialize;
use serde_json::Value;
use std::fs::{self, File, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const DATA_FILE: &str = "kanban_board.json";
const BACKUP_FILE: &str = "kanban_board.json.bak";
const TEMP_FILE: &str = "kanban_board.json.tmp";

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadedData {
    pub data: String,
    pub recovered_from_backup: bool,
}

pub struct BoardStorage {
    dir: PathBuf,
}

impl BoardStorage {
    pub fn new(dir: PathBuf) -> Self {
        Self { dir }
    }

    fn data_path(&self) -> PathBuf {
        self.dir.join(DATA_FILE)
    }

    fn backup_path(&self) -> PathBuf {
        self.dir.join(BACKUP_FILE)
    }

    pub fn save(&self, data: &str) -> Result<(), String> {
        if !is_json_object(data) {
            return Err("保存データの形式が不正です".to_string());
        }
        fs::create_dir_all(&self.dir).map_err(describe)?;

        let temp = self.dir.join(TEMP_FILE);
        write_private(&temp, data).map_err(describe)?;

        // 壊れた本体で正常なバックアップを上書きしない
        let current = self.data_path();
        if let Some(existing) = read_optional(&current)? {
            if is_json_object(&existing) {
                fs::rename(&current, self.backup_path()).map_err(describe)?;
            }
        }
        fs::rename(&temp, &current).map_err(describe)
    }

    pub fn load(&self) -> Result<Option<LoadedData>, String> {
        let current = read_optional(&self.data_path())?;
        if let Some(data) = &current {
            if is_json_object(data) {
                return Ok(non_empty(data, false));
            }
        }

        match read_optional(&self.backup_path())? {
            Some(backup) if is_json_object(&backup) => {
                if current.is_some() {
                    self.quarantine_file(&self.data_path())?;
                }
                Ok(non_empty(&backup, true))
            }
            _ if current.is_some() => Err("保存データが壊れています".to_string()),
            _ => Ok(None),
        }
    }

    pub fn read_raw(&self) -> Result<Option<String>, String> {
        match fs::read(self.data_path()) {
            Ok(bytes) => Ok(Some(String::from_utf8_lossy(&bytes).into_owned())),
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(describe(e)),
        }
    }

    /// 現在のデータを別名で残し、未作成の状態に戻す
    pub fn quarantine(&self) -> Result<(), String> {
        self.quarantine_file(&self.data_path())?;
        self.quarantine_file(&self.backup_path())
    }

    fn quarantine_file(&self, path: &Path) -> Result<(), String> {
        if !path.exists() {
            return Ok(());
        }
        let millis = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or_default();
        let name = path
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default();
        fs::rename(path, self.dir.join(format!("{name}.corrupt-{millis}"))).map_err(describe)
    }
}

fn describe(error: io::Error) -> String {
    format!("ファイル操作に失敗しました: {error}")
}

fn is_json_object(data: &str) -> bool {
    matches!(serde_json::from_str::<Value>(data), Ok(Value::Object(_)))
}

fn non_empty(data: &str, recovered_from_backup: bool) -> Option<LoadedData> {
    if data.trim() == "{}" {
        return None;
    }
    Some(LoadedData {
        data: data.to_string(),
        recovered_from_backup,
    })
}

/// ファイルがなければ None。UTF-8として読めない場合は壊れたデータとして扱う。
fn read_optional(path: &Path) -> Result<Option<String>, String> {
    match fs::read(path) {
        Ok(bytes) => Ok(Some(String::from_utf8_lossy(&bytes).into_owned())),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(describe(e)),
    }
}

/// 所有者だけが読めるファイルとして書き込み、ディスクへの反映まで待つ
fn write_private(path: &Path, data: &str) -> io::Result<()> {
    let mut options = OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut file: File = options.open(path)?;
    file.write_all(data.as_bytes())?;
    file.sync_all()
}

#[cfg(test)]
mod tests {
    use super::*;

    struct TestDir(PathBuf);

    impl TestDir {
        fn new(name: &str) -> Self {
            let dir = std::env::temp_dir().join(format!("kanban-{}-{name}", std::process::id()));
            let _ = fs::remove_dir_all(&dir);
            Self(dir)
        }
        fn storage(&self) -> BoardStorage {
            BoardStorage::new(self.0.clone())
        }
        fn corrupt_files(&self) -> usize {
            fs::read_dir(&self.0)
                .unwrap()
                .filter(|e| {
                    let name = e.as_ref().unwrap().file_name();
                    name.to_string_lossy().contains(".corrupt-")
                })
                .count()
        }
    }

    impl Drop for TestDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn loaded(data: &str, recovered_from_backup: bool) -> Option<LoadedData> {
        Some(LoadedData {
            data: data.to_string(),
            recovered_from_backup,
        })
    }

    #[test]
    fn returns_none_when_nothing_is_saved() {
        let dir = TestDir::new("empty");
        assert_eq!(dir.storage().load(), Ok(None));
    }

    #[test]
    fn saves_and_loads_keeping_previous_generation() {
        let dir = TestDir::new("roundtrip");
        let storage = dir.storage();
        storage.save(r#"{"v":1}"#).unwrap();
        storage.save(r#"{"v":2}"#).unwrap();
        assert_eq!(storage.load(), Ok(loaded(r#"{"v":2}"#, false)));
        assert_eq!(
            fs::read_to_string(dir.0.join(BACKUP_FILE)).unwrap(),
            r#"{"v":1}"#
        );
        assert!(!dir.0.join(TEMP_FILE).exists());
    }

    #[test]
    fn rejects_non_object_json() {
        let dir = TestDir::new("reject");
        let storage = dir.storage();
        storage.save(r#"{"v":1}"#).unwrap();
        assert!(storage.save("broken").is_err());
        assert!(storage.save("[]").is_err());
        assert_eq!(storage.load(), Ok(loaded(r#"{"v":1}"#, false)));
    }

    #[test]
    fn recovers_from_backup_and_preserves_corrupt_file() {
        let dir = TestDir::new("recover");
        let storage = dir.storage();
        storage.save(r#"{"v":1}"#).unwrap();
        storage.save(r#"{"v":2}"#).unwrap();
        fs::write(dir.0.join(DATA_FILE), r#"{"v":"#).unwrap();
        assert_eq!(storage.load(), Ok(loaded(r#"{"v":1}"#, true)));
        assert_eq!(dir.corrupt_files(), 1);
    }

    #[test]
    fn recovers_when_crash_happened_between_renames() {
        let dir = TestDir::new("rename");
        let storage = dir.storage();
        storage.save(r#"{"v":1}"#).unwrap();
        fs::rename(dir.0.join(DATA_FILE), dir.0.join(BACKUP_FILE)).unwrap();
        assert_eq!(storage.load(), Ok(loaded(r#"{"v":1}"#, true)));
    }

    #[test]
    fn errors_when_corrupt_without_backup_and_keeps_raw_data() {
        let dir = TestDir::new("corrupt");
        let storage = dir.storage();
        fs::create_dir_all(&dir.0).unwrap();
        fs::write(dir.0.join(DATA_FILE), "broken").unwrap();
        assert!(storage.load().is_err());
        assert_eq!(storage.read_raw(), Ok(Some("broken".to_string())));
    }

    #[test]
    fn quarantine_resets_but_keeps_files() {
        let dir = TestDir::new("quarantine");
        let storage = dir.storage();
        storage.save(r#"{"v":1}"#).unwrap();
        storage.save(r#"{"v":2}"#).unwrap();
        storage.quarantine().unwrap();
        assert_eq!(storage.load(), Ok(None));
        assert_eq!(dir.corrupt_files(), 2);
    }

    #[cfg(unix)]
    #[test]
    fn data_file_is_readable_only_by_owner() {
        use std::os::unix::fs::PermissionsExt;
        let dir = TestDir::new("mode");
        dir.storage().save(r#"{"v":1}"#).unwrap();
        let mode = fs::metadata(dir.0.join(DATA_FILE)).unwrap().permissions().mode();
        assert_eq!(mode & 0o777, 0o600);
    }
}
