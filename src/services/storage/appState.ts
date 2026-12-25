import {
  AppState,
  Board,
  Column,
  DEFAULT_NOTIFICATION_SETTINGS,
  Member,
  NotificationSettings,
  Priority,
  RecurrenceRule,
  Subtask,
  Tag,
  Task,
  TaskStatus,
} from "@/types";
import { MAX_RECURRENCE_INTERVAL } from "@/constants/validation";
import { parseDueDate, toDateKey } from "@/utils/dueDate";

/**
 * 保存データ・インポートファイルの検証と正規化。
 *
 * ファイルは壊れていたり、第三者が作成したものかもしれないため信用しない。
 * - 全体の構造が読み取れない場合は InvalidAppStateError を投げる
 * - 個々の項目が欠けている・不正な場合は既定値で補い、アプリが落ちないようにする
 */
export class InvalidAppStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidAppStateError";
  }
}

export const DEFAULT_BOARD_ID = "default";
const FALLBACK_COLOR = "#94a3b8";
const PRIORITIES: readonly string[] = ["low", "medium", "high", "urgent"];
const STATUSES: readonly string[] = ["active", "archived", "deleted"];
const RECURRENCE_TYPES: readonly string[] = ["daily", "weekly", "monthly"];
const FORBIDDEN_KEYS: readonly string[] = ["__proto__", "constructor", "prototype"];

type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const hasOwn = (target: object, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(target, key);

const str = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : fallback;

const num = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

const bool = (value: unknown, fallback: boolean): boolean =>
  typeof value === "boolean" ? value : fallback;

const color = (value: unknown): string =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : FALLBACK_COLOR;

const strArray = (value: unknown): string[] =>
  Array.isArray(value)
    ? [...new Set(value.filter((v): v is string => typeof v === "string"))]
    : [];

const isoDateTime = (value: unknown, fallback: string): string =>
  typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : fallback;

const optionalDateTime = (value: unknown): string | undefined =>
  isoDateTime(value, "") || undefined;

/** 期限を YYYY-MM-DD に統一する（旧バージョンはISO日時で保存することがあった） */
const optionalDate = (value: unknown): string | undefined => {
  if (typeof value !== "string" || !value) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    // 2月31日のような存在しない日付を除く
    return Number.isNaN(parseDueDate(value).getTime()) ? undefined : value;
  }
  const time = Date.parse(value);
  return Number.isNaN(time) ? undefined : toDateKey(new Date(time));
};

const parseMap = <T>(
  value: unknown,
  parseItem: (raw: Raw, id: string) => T
): { [key: string]: T } => {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value)
      .filter(
        (entry): entry is [string, Raw] =>
          isRecord(entry[1]) && !FORBIDDEN_KEYS.includes(entry[0])
      )
      .map(([id, raw]) => [id, parseItem(raw, id)])
  );
};

/** 並び順の配列を実在するIDだけに整え、漏れているIDを末尾に補う */
const parseOrder = (value: unknown, items: { [key: string]: unknown }): string[] => {
  const known = strArray(value).filter((id) => hasOwn(items, id));
  const missing = Object.keys(items).filter((id) => !known.includes(id));
  return [...known, ...missing];
};

const parseRecurrence = (value: unknown): RecurrenceRule | undefined => {
  if (!isRecord(value) || !RECURRENCE_TYPES.includes(str(value.type))) return undefined;
  return {
    type: value.type as RecurrenceRule["type"],
    interval: Math.min(MAX_RECURRENCE_INTERVAL, Math.max(1, Math.floor(num(value.interval, 1)))),
    endDate: optionalDate(value.endDate),
  };
};

const parseSubtasks = (value: unknown): Subtask[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  return value.filter(isRecord).map((raw, index) => ({
    id: str(raw.id) || `subtask-${index}`,
    title: str(raw.title),
    completed: bool(raw.completed, false),
    dueDate: optionalDate(raw.dueDate),
  }));
};

const parseTask = (raw: Raw, id: string, board: Pick<Board, "columns" | "columnOrder">, now: string): Task => {
  const sync = isRecord(raw.sync) ? raw.sync : {};
  const updatedAt = isoDateTime(raw.updatedAt, now);
  const status = STATUSES.includes(str(raw.status)) ? (raw.status as TaskStatus) : "active";
  const columnId = str(raw.columnId);
  return {
    id,
    title: str(raw.title) || "（無題）",
    description: str(raw.description),
    // 存在しない列のタスクは画面に出せず失われたように見えるため、先頭の列に入れる
    columnId: hasOwn(board.columns, columnId) ? columnId : board.columnOrder[0],
    position: num(raw.position, 0),
    priority: PRIORITIES.includes(str(raw.priority)) ? (raw.priority as Priority) : "medium",
    dueDate: optionalDate(raw.dueDate),
    assigneeIds: strArray(raw.assigneeIds),
    tagIds: strArray(raw.tagIds),
    recurrence: parseRecurrence(raw.recurrence),
    recurrenceGenerated: raw.recurrenceGenerated === true || undefined,
    subtasks: parseSubtasks(raw.subtasks),
    createdAt: isoDateTime(raw.createdAt, now),
    updatedAt,
    sync: {
      version: num(sync.version, 1),
      lastModifiedAt: isoDateTime(sync.lastModifiedAt, updatedAt),
      syncStatus: "local",
    },
    status,
    deletedAt: status === "deleted" ? isoDateTime(raw.deletedAt, now) : undefined,
    archivedAt: status === "archived" ? optionalDateTime(raw.archivedAt) : undefined,
  };
};

export const createDefaultColumns = (): { [key: string]: Column } => ({
  todo: { id: "todo", title: "未着手", color: "#94a3b8", position: 0, isDefault: true },
  inProgress: { id: "inProgress", title: "進行中", color: "#60a5fa", position: 1, isDefault: true },
  done: { id: "done", title: "完了", color: "#34d399", position: 2, isDefault: true },
});

const parseBoard = (raw: Raw, id: string): Board => {
  const now = new Date().toISOString();
  const parsedColumns = parseMap<Column>(raw.columns, (c, columnId) => ({
    id: columnId,
    title: str(c.title) || "（無題の列）",
    color: color(c.color),
    position: num(c.position, 0),
    isDefault: bool(c.isDefault, false),
  }));
  const columns = Object.keys(parsedColumns).length > 0 ? parsedColumns : createDefaultColumns();
  const columnOrder = parseOrder(raw.columnOrder, columns);
  return {
    id,
    name: str(raw.name) || "メインボード",
    description: str(raw.description),
    columns,
    columnOrder,
    tasks: parseMap<Task>(raw.tasks, (t, taskId) =>
      parseTask(t, taskId, { columns, columnOrder }, now)
    ),
    tags: parseMap<Tag>(raw.tags, (t, tagId) => ({
      id: tagId,
      name: str(t.name) || "（無題のタグ）",
      color: color(t.color),
    })),
    createdAt: isoDateTime(raw.createdAt, now),
    updatedAt: isoDateTime(raw.updatedAt, now),
  };
};

const parseNotificationSettings = (value: unknown): NotificationSettings => {
  const raw = isRecord(value) ? value : {};
  const d = DEFAULT_NOTIFICATION_SETTINGS;
  const clamp = (n: number, max: number) => Math.min(max, Math.max(0, Math.floor(n)));
  return {
    enabled: bool(raw.enabled, d.enabled),
    deadlineNotificationsEnabled: bool(raw.deadlineNotificationsEnabled, d.deadlineNotificationsEnabled),
    deadlineNotificationHour: clamp(num(raw.deadlineNotificationHour, d.deadlineNotificationHour), 23),
    deadlineNotificationMinute: clamp(num(raw.deadlineNotificationMinute, d.deadlineNotificationMinute), 59),
    recurringGeneratedEnabled: bool(raw.recurringGeneratedEnabled, d.recurringGeneratedEnabled),
  };
};

export type PersistedAppState = AppState & { notificationSettings: NotificationSettings };

export const parseAppState = (json: string): PersistedAppState => {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new InvalidAppStateError("無効なJSON形式です");
  }
  if (!isRecord(raw)) {
    throw new InvalidAppStateError("カンバンボードのデータではありません");
  }

  // 旧形式（単一ボード）はデフォルトボードとして読み込む
  const rawBoards = isRecord(raw.boards)
    ? raw.boards
    : isRecord(raw.tasks) && isRecord(raw.columns)
      ? { [DEFAULT_BOARD_ID]: raw }
      : null;
  if (!rawBoards) {
    throw new InvalidAppStateError("カンバンボードのデータではありません");
  }

  const boards = parseMap(rawBoards, parseBoard);
  const boardOrder = parseOrder(raw.boardOrder, boards);
  if (boardOrder.length === 0) {
    throw new InvalidAppStateError("ボードが1つも含まれていません");
  }

  const currentBoardId = str(raw.currentBoardId);
  return {
    boards,
    boardOrder,
    currentBoardId: hasOwn(boards, currentBoardId) ? currentBoardId : boardOrder[0],
    members: parseMap<Member>(raw.members, (m, id) => ({
      id,
      name: str(m.name) || "（名前なし）",
      color: color(m.color),
      isActive: bool(m.isActive, true),
    })),
    currentUserId: str(raw.currentUserId) || undefined,
    notificationSettings: parseNotificationSettings(raw.notificationSettings),
  };
};
