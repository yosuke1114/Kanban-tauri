import { invoke } from "@tauri-apps/api/tauri";
import { isTauriApp } from "@/lib/platform";

export interface LoadedData {
  data: string;
  /** 本体ファイルが壊れていたため、1世代前のバックアップから読み込んだ */
  recoveredFromBackup: boolean;
}

export interface StorageService {
  save: (data: string) => Promise<void>;
  /** データが未作成なら null。読み込みに失敗した場合は必ず例外を投げる */
  load: () => Promise<LoadedData | null>;
  /** 検証せずに生データを取得する（破損データの救出用） */
  loadRaw: () => Promise<string | null>;
  /** 現在のデータを退避し、未作成の状態に戻す */
  quarantine: () => Promise<void>;
  getDataPath: () => Promise<string>;
}

/**
 * デスクトップ版: Rust側でアプリデータディレクトリに保存する。
 * 書き込みは1つずつ順番に行い、待機中のものは最新の内容だけを残す。
 */
export class TauriStorage implements StorageService {
  private pending: { data: string; done: Promise<void> } | null = null;
  private running: Promise<void> = Promise.resolve();

  save(data: string): Promise<void> {
    if (this.pending) {
      this.pending.data = data;
      return this.pending.done;
    }
    const write = async () => {
      const latest = this.pending!.data;
      this.pending = null;
      await invoke("save_board_data", { data: latest });
    };
    const done = this.running.then(write, write);
    this.pending = { data, done };
    this.running = done;
    return done;
  }

  async load(): Promise<LoadedData | null> {
    return invoke<LoadedData | null>("load_board_data");
  }

  async loadRaw(): Promise<string | null> {
    return invoke<string | null>("read_raw_board_data");
  }

  async quarantine(): Promise<void> {
    await invoke("quarantine_board_data");
  }

  async getDataPath(): Promise<string> {
    return invoke<string>("get_data_path");
  }
}

export const LOCAL_STORAGE_KEY = "kanbanBoardState";

/** Web版: ブラウザのlocalStorageに保存する */
export class LocalStorage implements StorageService {
  async save(data: string): Promise<void> {
    localStorage.setItem(LOCAL_STORAGE_KEY, data);
  }

  async load(): Promise<LoadedData | null> {
    const data = localStorage.getItem(LOCAL_STORAGE_KEY);
    return data ? { data, recoveredFromBackup: false } : null;
  }

  async loadRaw(): Promise<string | null> {
    return localStorage.getItem(LOCAL_STORAGE_KEY);
  }

  async quarantine(): Promise<void> {
    const data = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (data) {
      localStorage.setItem(`${LOCAL_STORAGE_KEY}.corrupt-${Date.now()}`, data);
    }
    localStorage.removeItem(LOCAL_STORAGE_KEY);
  }

  async getDataPath(): Promise<string> {
    return "ブラウザストレージ（localStorage）";
  }
}

export const storage: StorageService = isTauriApp()
  ? new TauriStorage()
  : new LocalStorage();
