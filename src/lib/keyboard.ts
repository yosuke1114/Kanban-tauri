import type { KeyboardEvent as ReactKeyboardEvent } from "react";

/**
 * IME変換中のキー入力か判定する。
 * WebKit（macOS版Tauri/Safari）は変換確定のEnterで isComposing が false になるため、
 * keyCode 229 も合わせて確認する。
 */
export const isImeComposing = (e: KeyboardEvent | ReactKeyboardEvent): boolean => {
  const native = "nativeEvent" in e ? e.nativeEvent : e;
  return native.isComposing || native.keyCode === 229;
};
