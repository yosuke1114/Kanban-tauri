/** Tauriデスクトップアプリ内で動作しているか */
export const isTauriApp = (): boolean =>
  typeof window !== "undefined" && "__TAURI__" in window;
