// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod storage;

use std::sync::{Mutex, MutexGuard};
use storage::{BoardStorage, LoadedData};
use tauri::api::path::app_data_dir;
use tauri::State;

/// 複数のコマンドが同時にファイルを触らないよう、排他制御したうえで共有する
struct AppStorage {
    dir: String,
    inner: Mutex<BoardStorage>,
}

impl AppStorage {
    fn lock(&self) -> MutexGuard<'_, BoardStorage> {
        // 状態はディレクトリのパスだけなので、他スレッドがpanicしていても続行できる
        self.inner.lock().unwrap_or_else(|e| e.into_inner())
    }
}

#[tauri::command(async)]
fn save_board_data(data: String, storage: State<'_, AppStorage>) -> Result<(), String> {
    storage.lock().save(&data)
}

#[tauri::command(async)]
fn load_board_data(storage: State<'_, AppStorage>) -> Result<Option<LoadedData>, String> {
    storage.lock().load()
}

#[tauri::command(async)]
fn read_raw_board_data(storage: State<'_, AppStorage>) -> Result<Option<String>, String> {
    storage.lock().read_raw()
}

#[tauri::command(async)]
fn quarantine_board_data(storage: State<'_, AppStorage>) -> Result<(), String> {
    storage.lock().quarantine()
}

#[tauri::command]
fn get_data_path(storage: State<'_, AppStorage>) -> String {
    storage.dir.clone()
}

fn main() {
    let context = tauri::generate_context!();
    let dir = app_data_dir(context.config())
        .expect("アプリデータの保存先を取得できませんでした");

    tauri::Builder::default()
        .manage(AppStorage {
            dir: dir.to_string_lossy().into_owned(),
            inner: Mutex::new(BoardStorage::new(dir)),
        })
        .invoke_handler(tauri::generate_handler![
            save_board_data,
            load_board_data,
            read_raw_board_data,
            quarantine_board_data,
            get_data_path
        ])
        .run(context)
        .expect("error while running tauri application");
}
