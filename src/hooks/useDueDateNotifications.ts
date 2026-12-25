import { useEffect } from "react";
import { useBoardStore } from "@/stores/useBoardStore";
import {
  requestNotificationPermission,
  notifyDueTomorrow,
  notifyDueToday,
  notifyOverdue,
} from "@/services/notification/notificationService";
import { PRIORITY_ORDER } from "@/constants/priority";
import { isTauriApp } from "@/lib/platform";
import { Board, NotificationSettings, Task } from "@/types";
import { isCompletedColumn } from "@/utils/column";
import { getDueDateStatus, toDateKey } from "@/utils/dueDate";
import { isActiveTask } from "@/utils/task";

/**
 * 種類ごとに最後に通知した日付（YYYY-MM-DD）
 */
interface NotificationState {
  due24Hours: string | null;
  dueToday: string | null;
  overdue: string | null;
}

const NOTIFICATION_STATE_KEY = "notificationState";
const CHECK_INTERVAL_MS = 60 * 1000;
const NOTIFICATION_GAP_MS = 2000;

const loadNotificationState = (): NotificationState => {
  const empty: NotificationState = { due24Hours: null, dueToday: null, overdue: null };
  try {
    return { ...empty, ...JSON.parse(localStorage.getItem(NOTIFICATION_STATE_KEY) || "{}") };
  } catch (error) {
    console.error("通知ステートの読み込みに失敗しました:", error);
    return empty;
  }
};

const saveNotificationState = (state: NotificationState) => {
  try {
    localStorage.setItem(NOTIFICATION_STATE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error("通知ステートの保存に失敗しました:", error);
  }
};

/**
 * 優先度順にタスクをソート（urgent > high > medium > low）。同じ優先度なら期限が早い順
 */
const sortTasksByPriority = (tasks: Task[]): Task[] =>
  [...tasks].sort(
    (a, b) =>
      PRIORITY_ORDER[b.priority] - PRIORITY_ORDER[a.priority] ||
      (a.dueDate ?? "").localeCompare(b.dueDate ?? "")
  );

/** 設定した通知時刻を過ぎているか。時刻ちょうどに起動していなくても、その日のうちに通知する */
const isPastNotificationTime = (settings: NotificationSettings, now: Date): boolean =>
  now.getHours() * 60 + now.getMinutes() >=
  settings.deadlineNotificationHour * 60 + settings.deadlineNotificationMinute;

/**
 * 全ボードの未完了タスクを調べ、まだ今日通知していないものを通知する
 */
export async function checkDueDateNotifications(
  boards: { [key: string]: Board },
  settings: NotificationSettings,
  now: Date = new Date()
): Promise<void> {
  if (!settings.enabled || !settings.deadlineNotificationsEnabled) return;
  if (!isPastNotificationTime(settings, now)) return;

  const today = toDateKey(now);
  const state = loadNotificationState();

  const openTasks = sortTasksByPriority(
    Object.values(boards).flatMap((board) =>
      Object.values(board.tasks).filter(
        (task) =>
          isActiveTask(task) &&
          !!task.dueDate &&
          !isCompletedColumn(board.columns[task.columnId] ?? { id: task.columnId, title: "" })
      )
    )
  );
  const daysUntilDue = (task: Task) => getDueDateStatus(task.dueDate)?.daysUntilDue ?? Infinity;

  const candidates: Array<{
    key: keyof NotificationState;
    tasks: Task[];
    notify: (tasks: Task[]) => Promise<void>;
  }> = [
    {
      key: "due24Hours",
      tasks: openTasks.filter((t) => daysUntilDue(t) === 1),
      notify: notifyDueTomorrow,
    },
    {
      key: "dueToday",
      tasks: openTasks.filter((t) => daysUntilDue(t) === 0),
      notify: notifyDueToday,
    },
    {
      key: "overdue",
      tasks: openTasks.filter((t) => daysUntilDue(t) < 0),
      notify: notifyOverdue,
    },
  ];
  const targets = candidates.filter((c) => c.tasks.length > 0 && state[c.key] !== today);
  if (targets.length === 0) return;

  // 送信中に次のチェックが走っても重複しないよう、送信前に記録する
  targets.forEach((c) => {
    state[c.key] = today;
  });
  saveNotificationState(state);

  for (const [index, target] of targets.entries()) {
    if (index > 0) {
      await new Promise((resolve) => setTimeout(resolve, NOTIFICATION_GAP_MS));
    }
    await target.notify(target.tasks);
  }
}

/**
 * 期限チェック・通知フック
 * 1分ごとに期限をチェックし、設定時刻を過ぎたら1日1回だけ通知する
 */
export function useDueDateNotifications(ready = true) {
  const notificationsEnabled = useBoardStore((state) => state.notificationSettings.enabled);

  // ブラウザは操作なしの権限要求を嫌うため、起動時の要求はデスクトップ版だけで行う
  // （Web版では通知設定の「通知をテスト」から許可できる）
  useEffect(() => {
    if (ready && notificationsEnabled && isTauriApp()) {
      requestNotificationPermission();
    }
  }, [ready, notificationsEnabled]);

  useEffect(() => {
    if (!ready || !notificationsEnabled) return;

    const check = () => {
      const { boards, notificationSettings } = useBoardStore.getState();
      void checkDueDateNotifications(boards, notificationSettings);
    };
    check();
    const interval = setInterval(check, CHECK_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [ready, notificationsEnabled]);
}
