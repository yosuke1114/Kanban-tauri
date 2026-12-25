import { useEffect, useRef } from "react";
import { isImeComposing } from "@/lib/keyboard";

interface KeyboardShortcutsConfig {
  onSearch?: () => void;
  onNewTask?: () => void;
  onShowShortcuts?: () => void;
  onSwitchToKanban?: () => void;
  onSwitchToList?: () => void;
  onSwitchToCalendar?: () => void;
  onOpenMembers?: () => void;
  onOpenTags?: () => void;
  onOpenColumns?: () => void;
  onToggleFilter?: () => void;
  onClearFilters?: () => void;
}

/** ダイアログが開いているか（フィルターなどのポップオーバーは含めない） */
const isDialogOpen = (): boolean =>
  Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"]')).some(
    (el) => !el.closest("[data-radix-popper-content-wrapper]")
  );

const isMac = (): boolean => navigator.platform.toUpperCase().includes("MAC");

const findAction = (e: KeyboardEvent, config: KeyboardShortcutsConfig) => {
  const key = e.key.toLowerCase();
  if (e.shiftKey) {
    return key === "c" ? config.onClearFilters : undefined;
  }
  switch (key) {
    case "k":
      return config.onSearch;
    case "n":
      return config.onNewTask;
    case "/":
      return config.onShowShortcuts;
    case "1":
      return config.onSwitchToKanban;
    case "2":
      return config.onSwitchToList;
    case "3":
      return config.onSwitchToCalendar;
    case "m":
      return config.onOpenMembers;
    case "t":
      return config.onOpenTags;
    case "l":
      return config.onOpenColumns;
    case "f":
      return config.onToggleFilter;
  }
};

/**
 * キーボードショートカットフック（macOS: Cmd、Windows/Linux: Ctrl と組み合わせる）
 * 編集中の内容を失わないよう、ダイアログを開いている間は動作しない。
 */
export const useKeyboardShortcuts = (config: KeyboardShortcutsConfig) => {
  const configRef = useRef(config);
  useEffect(() => {
    configRef.current = config;
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const modifierPressed = isMac() ? e.metaKey : e.ctrlKey;
      if (!modifierPressed || e.altKey || isImeComposing(e)) return;

      const action = findAction(e, configRef.current);
      if (!action) return;

      e.preventDefault();
      if (!isDialogOpen()) action();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
};
