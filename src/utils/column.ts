import { Column } from "@/types";

/** 完了を表す列か（標準の「完了」列、または名前に「完了」を含む列） */
export const isCompletedColumn = (
  column: Pick<Column, "id" | "title"> | undefined
): boolean => {
  if (!column) return false;
  if (column.id === "done") return true;
  return column.title.includes("完了") && !column.title.includes("未完了");
};
