import { FilterState, Task } from "@/types";
import { parseDueDate } from "@/utils/dueDate";

export const EMPTY_FILTERS: FilterState = {
  tagIds: [],
  assigneeIds: [],
  priorities: [],
};

/** ゴミ箱・アーカイブに入っていないタスクか（status未設定の旧データはactive扱い） */
export const isActiveTask = (task: Task): boolean =>
  !task.status || task.status === "active";

export const countActiveFilters = (filters: FilterState): number =>
  filters.tagIds.length +
  filters.assigneeIds.length +
  filters.priorities.length +
  (filters.dueDateRange ? 1 : 0);

/** 全角/半角・大文字/小文字の差を吸収する */
const normalize = (text: string): string => text.normalize("NFKC").toLowerCase();

/** アクティブなタスクをフィルターと検索語で絞り込む */
export const filterTasks = (
  tasks: { [key: string]: Task },
  filters: FilterState,
  searchQuery: string
): Task[] => {
  const query = normalize(searchQuery.trim());
  const { tagIds, assigneeIds, priorities, dueDateRange } = filters;
  const rangeStart = dueDateRange && parseDueDate(dueDateRange.start);
  const rangeEnd = dueDateRange && parseDueDate(dueDateRange.end);

  return Object.values(tasks).filter((task) => {
    if (!isActiveTask(task)) return false;

    if (
      query &&
      !normalize(task.title).includes(query) &&
      !normalize(task.description).includes(query)
    ) {
      return false;
    }
    if (tagIds.length > 0 && !task.tagIds.some((id) => tagIds.includes(id))) {
      return false;
    }
    if (
      assigneeIds.length > 0 &&
      !task.assigneeIds.some((id) => assigneeIds.includes(id))
    ) {
      return false;
    }
    if (priorities.length > 0 && !priorities.includes(task.priority)) return false;

    if (rangeStart && rangeEnd) {
      if (!task.dueDate) return false;
      const dueDate = parseDueDate(task.dueDate);
      if (dueDate < rangeStart || dueDate > rangeEnd) return false;
    }
    return true;
  });
};

/** 指定列のアクティブなタスクを表示順で取得 */
export const getColumnTasks = (
  tasks: { [key: string]: Task },
  columnId: string
): Task[] =>
  Object.values(tasks)
    .filter((t) => t.columnId === columnId && isActiveTask(t))
    .sort((a, b) => a.position - b.position);

/** 列の末尾に追加するときのposition */
export const getNextPosition = (
  tasks: { [key: string]: Task },
  columnId: string
): number =>
  Object.values(tasks).reduce(
    (max, t) => (t.columnId === columnId ? Math.max(max, t.position + 1) : max),
    0
  );
