import { useMemo } from "react";
import { useBoardStore, selectTasks } from "@/stores/useBoardStore";
import { filterTasks } from "@/utils/task";

export function useFilteredTasks() {
  const tasks = useBoardStore(selectTasks);
  const filters = useBoardStore((state) => state.filters);
  const searchQuery = useBoardStore((state) => state.searchQuery);

  return useMemo(
    () => filterTasks(tasks, filters, searchQuery),
    [tasks, filters, searchQuery]
  );
}
