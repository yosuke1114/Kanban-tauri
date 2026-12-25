import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/api/notification";
import { Task } from "@/types";
import { PRIORITY_LABELS } from "@/constants/priority";
import { isTauriApp } from "@/lib/platform";

/** 例外を握りつぶさずログに残し、通知の失敗でアプリの処理を止めない */
async function send(title: string, body: string): Promise<boolean> {
  try {
    await sendNotification({ title, body, icon: "icon.png" });
    return true;
  } catch (error) {
    console.error("通知の送信に失敗しました:", error);
    return false;
  }
}

/** 先頭3件のタスクを箇条書きにする */
const formatTaskList = (tasks: Task[]): string =>
  tasks
    .slice(0, 3)
    .map((t) => `- ${t.title} (優先度: ${PRIORITY_LABELS[t.priority]})`)
    .join("\n");

/**
 * 通知権限を確認・要求
 */
export async function requestNotificationPermission(): Promise<boolean> {
  try {
    // Web版ではTauriのAPIが権限確認に失敗するため、ブラウザのAPIを直接使う
    if (!isTauriApp()) {
      if (typeof Notification === "undefined") return false;
      return (await Notification.requestPermission()) === "granted";
    }

    let permissionGranted = await isPermissionGranted();

    if (!permissionGranted) {
      const permission = await requestPermission();
      permissionGranted = permission === "granted";
    }

    return permissionGranted;
  } catch (error) {
    console.error("通知権限の確認に失敗しました:", error);
    return false;
  }
}

/**
 * 期限24時間前の通知を表示
 */
export async function notifyDueTomorrow(tasks: Task[]): Promise<void> {
  if (tasks.length === 0) return;

  const title = `明日が期限のタスク (${tasks.length}件)`;
  await send(title, formatTaskList(tasks));
}

/**
 * 期限当日の通知を表示
 */
export async function notifyDueToday(tasks: Task[]): Promise<void> {
  if (tasks.length === 0) return;

  const title = `今日が期限のタスク (${tasks.length}件)`;
  await send(title, formatTaskList(tasks));
}

/**
 * 期限超過の通知を表示
 */
export async function notifyOverdue(tasks: Task[]): Promise<void> {
  if (tasks.length === 0) return;

  const title = `期限切れのタスク (${tasks.length}件)`;
  await send(title, "タスクを確認してください");
}

/**
 * 繰り返しタスク生成の通知を表示
 */
export async function notifyRecurringTaskGenerated(task: Task): Promise<void> {
  const title = "繰り返しタスクを生成しました";
  const body = `${task.title} (期限: ${task.dueDate || "未設定"})`;
  await send(title, body);
}

/** テスト通知を送る。権限がない、または送信に失敗したら false */
export async function sendTestNotification(): Promise<boolean> {
  return (
    (await requestNotificationPermission()) &&
    send("テスト通知", "通知が正しく設定されています")
  );
}
