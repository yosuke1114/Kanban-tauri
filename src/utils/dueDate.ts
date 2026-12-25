import { differenceInCalendarDays, format, isThisYear, parseISO } from "date-fns";
import { ja } from "date-fns/locale";

/** Dateをローカルタイムゾーンの YYYY-MM-DD に変換（toISOStringはUTCになるため使わない） */
export const toDateKey = (date: Date): string => format(date, "yyyy-MM-dd");

/**
 * 期限日をローカルタイムゾーンの日付として解釈する。
 * 日付のみの文字列は new Date() だとUTC扱いになり、時差の分だけずれる。
 */
export const parseDueDate = (dueDate: string): Date => parseISO(dueDate);

/** 期限日を表示用に整形する。今年以外は年も付ける */
export const formatDueDate = (dueDate: string): string => {
  const date = parseDueDate(dueDate);
  if (Number.isNaN(date.getTime())) return dueDate;
  return format(date, isThisYear(date) ? "M/d (E)" : "yyyy/M/d (E)", { locale: ja });
};

/**
 * 期限日の状態を判定
 * @returns status: "overdue" | "today" | "soon" | "future"、期限なし・不正値は null
 *          daysUntilDue: 期限までの日数（過去の場合は負の値）
 */
export const getDueDateStatus = (dueDate?: string) => {
  if (!dueDate) return null;

  const days = differenceInCalendarDays(parseDueDate(dueDate), new Date());
  if (Number.isNaN(days)) return null;

  if (days < 0) return { status: "overdue" as const, daysUntilDue: days };
  if (days === 0) return { status: "today" as const, daysUntilDue: 0 };
  if (days <= 3) return { status: "soon" as const, daysUntilDue: days };
  return { status: "future" as const, daysUntilDue: days };
};

/** 期限日の状態に応じたCSSクラスを取得 */
export const getDueDateColorClass = (dueDate?: string): string => {
  switch (getDueDateStatus(dueDate)?.status) {
    case "overdue":
      return "text-red-700 font-semibold";
    case "today":
      return "text-orange-700 font-semibold";
    case "soon":
      return "text-amber-700";
    default:
      return "";
  }
};
