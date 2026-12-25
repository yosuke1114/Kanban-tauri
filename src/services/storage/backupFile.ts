import { isTauriApp } from "@/lib/platform";
import { toDateKey } from "@/utils/dueDate";

/** インポートを受け付ける最大サイズ */
export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

const JSON_FILTER = { name: "JSON", extensions: ["json"] };

/**
 * JSONをファイルに書き出す。
 * @returns 保存先の説明。ユーザーがキャンセルした場合は null
 */
export async function saveJsonFile(json: string, prefix: string): Promise<string | null> {
  const fileName = `${prefix}-${toDateKey(new Date())}.json`;

  if (isTauriApp()) {
    // 書き込みが許可されるのは、ユーザーがダイアログで選んだファイルだけ
    const { save } = await import("@tauri-apps/api/dialog");
    const filePath = await save({ defaultPath: fileName, filters: [JSON_FILTER] });
    if (!filePath) return null;
    const { writeTextFile } = await import("@tauri-apps/api/fs");
    await writeTextFile(filePath, json);
    return filePath;
  }

  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  return `${fileName}（ダウンロードフォルダ）`;
}

export async function readBackupFile(file: File): Promise<string> {
  if (file.size > MAX_IMPORT_BYTES) {
    throw new Error("ファイルが大きすぎます（上限20MB）");
  }
  return file.text();
}
