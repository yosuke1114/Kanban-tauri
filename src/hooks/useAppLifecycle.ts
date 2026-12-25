import { useCallback, useEffect } from "react";
import { useBoardStore } from "@/stores/useBoardStore";
import { isTauriApp } from "@/lib/platform";
import { LOCAL_STORAGE_KEY } from "@/services/storage/storage";
import {
  notifyRecurringTaskGenerated,
  requestNotificationPermission,
} from "@/services/notification/notificationService";

const MAINTENANCE_INTERVAL_MS = 60 * 60 * 1000;

/** 期限切れのゴミ箱を整理し、繰り返しタスクの次回分を作る（何度実行しても重複しない） */
export const runMaintenance = async () => {
  const { cleanupExpiredTasks, generateRecurringTasks, notificationSettings } =
    useBoardStore.getState();
  cleanupExpiredTasks();
  const generated = generateRecurringTasks();

  const { enabled, recurringGeneratedEnabled } = notificationSettings;
  if (generated.length === 0 || !enabled || !recurringGeneratedEnabled) return;
  if (!(await requestNotificationPermission())) return;
  for (const task of generated) await notifyRecurringTaskGenerated(task);
};

const initialize = async () => {
  await useBoardStore.getState().loadFromStorage();
  if (useBoardStore.getState().storageStatus === "ready") await runMaintenance();
};

/** 起動時の読み込み、1時間ごとの定期処理、別タブとの同期を行う */
export const useAppLifecycle = () => {
  const isReady = useBoardStore((state) => state.storageStatus === "ready");

  useEffect(() => {
    // StrictModeの二重実行や再マウントでは読み込み直さない
    if (useBoardStore.getState().storageStatus === "idle") initialize();
  }, []);

  useEffect(() => {
    if (!isReady) return;
    const interval = setInterval(runMaintenance, MAINTENANCE_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [isReady]);

  useEffect(() => {
    if (!isReady || isTauriApp()) return;
    const handleStorage = (e: StorageEvent) => {
      if (e.key === LOCAL_STORAGE_KEY && e.newValue) {
        useBoardStore.getState().syncFromOtherTab(e.newValue);
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [isReady]);

  const retry = useCallback(() => {
    initialize();
  }, []);

  return { retry };
};
