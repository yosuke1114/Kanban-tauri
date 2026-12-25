import { Board, RecurrenceRule, Task } from "@/types";
import { addDays, addMonths, addWeeks, parseISO, startOfDay } from "date-fns";
import { v4 as uuidv4 } from "uuid";
import { isCompletedColumn } from "@/utils/column";
import { getNextPosition } from "@/utils/task";
import { toDateKey } from "@/utils/dueDate";

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

const addOccurrences = (from: Date, rule: RecurrenceRule, count: number): Date => {
  const amount = Math.max(1, Math.floor(rule.interval) || 1) * count;
  switch (rule.type) {
    case "daily":
      return addDays(from, amount);
    case "weekly":
      return addWeeks(from, amount);
    case "monthly":
      return addMonths(from, amount);
  }
};

/**
 * 繰り返しルールに基づいて次の期限を計算。
 * 戻り値は入力と同じ形式（YYYY-MM-DD なら YYYY-MM-DD、日時ならISO文字列）。
 */
export function calculateNextDueDate(
  currentDueDate: string,
  recurrence: RecurrenceRule
): string {
  const next = addOccurrences(parseISO(currentDueDate), recurrence, 1);
  return DATE_ONLY.test(currentDueDate) ? toDateKey(next) : next.toISOString();
}

/**
 * 今日以降で最初に来る期限を計算（YYYY-MM-DD）。
 * しばらくアプリを開かなかった場合に、期限切れのタスクが生成されるのを防ぐ。
 * 月次は起点から数えるため、31日起点が月をまたいで28日に固定されることはない。
 */
export function calculateUpcomingDueDate(
  currentDueDate: string,
  recurrence: RecurrenceRule,
  now: Date
): string {
  const from = startOfDay(parseISO(currentDueDate));
  const today = startOfDay(now);
  let count = 1;
  let next = addOccurrences(from, recurrence, count);
  while (next < today) {
    count += 1;
    next = addOccurrences(from, recurrence, count);
  }
  return toDateKey(next);
}

/**
 * 繰り返しが終了しているかチェック
 */
export function isRecurrenceEnded(
  nextDueDate: string,
  recurrence: RecurrenceRule
): boolean {
  if (!recurrence.endDate) return false;
  return new Date(nextDueDate) > new Date(recurrence.endDate);
}

export interface RecurrenceResult {
  tasks: { [key: string]: Task };
  generated: Task[];
}

/**
 * 完了済みで期限を過ぎた繰り返しタスクから、次回分を生成する。
 * 生成元には recurrenceGenerated を付け、起動のたびに重複生成されないようにする。
 * 変更がなければ null。
 */
export function generateNextTasks(board: Board, now: Date): RecurrenceResult | null {
  const targetColumnId = board.columns["todo"] ? "todo" : board.columnOrder[0];
  if (!targetColumnId) return null;

  const tasks = { ...board.tasks };
  const generated: Task[] = [];
  let changed = false;
  const timestamp = now.toISOString();
  const today = startOfDay(now);

  Object.values(board.tasks).forEach((task) => {
    const { recurrence, dueDate } = task;
    if (!recurrence || !dueDate || task.recurrenceGenerated) return;
    if (task.status === "deleted") return;
    if (!isCompletedColumn(board.columns[task.columnId])) return;
    if (!(startOfDay(parseISO(dueDate)) < today)) return;

    changed = true;
    tasks[task.id] = { ...task, recurrenceGenerated: true };

    const nextDueDate = calculateUpcomingDueDate(dueDate, recurrence, now);
    if (isRecurrenceEnded(nextDueDate, recurrence)) return;

    // 旧バージョンで生成済みの次回分があれば二重に作らない
    const alreadyExists = Object.values(tasks).some(
      (t) =>
        t.id !== task.id &&
        t.createdAt > task.createdAt &&
        t.title === task.title &&
        t.description === task.description &&
        t.recurrence?.type === recurrence.type &&
        t.recurrence.interval === recurrence.interval &&
        !!t.dueDate &&
        startOfDay(parseISO(t.dueDate)) > startOfDay(parseISO(dueDate))
    );
    if (alreadyExists) return;

    const next: Task = {
      ...task,
      id: uuidv4(),
      dueDate: nextDueDate,
      columnId: targetColumnId,
      position: getNextPosition(tasks, targetColumnId),
      status: "active",
      archivedAt: undefined,
      deletedAt: undefined,
      recurrenceGenerated: undefined,
      subtasks: task.subtasks?.map((st) => ({
        ...st,
        id: uuidv4(),
        completed: false,
        dueDate: undefined,
      })),
      createdAt: timestamp,
      updatedAt: timestamp,
      sync: { version: 1, lastModifiedAt: timestamp, syncStatus: "local" },
    };
    tasks[next.id] = next;
    generated.push(next);
  });

  return changed ? { tasks, generated } : null;
}

/**
 * 繰り返しルールの説明テキストを生成
 */
export function getRecurrenceDescription(recurrence: RecurrenceRule): string {
  const typeLabels = {
    daily: "日",
    weekly: "週",
    monthly: "ヶ月",
  };

  const intervalText =
    recurrence.interval === 1
      ? `毎${typeLabels[recurrence.type]}`
      : `${recurrence.interval}${typeLabels[recurrence.type]}ごと`;

  if (recurrence.endDate) {
    return `${intervalText} (${recurrence.endDate}まで)`;
  }

  return intervalText;
}
