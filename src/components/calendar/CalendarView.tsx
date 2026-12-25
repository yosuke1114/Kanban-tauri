import React, { useState, useMemo } from "react";
import { DayPicker } from "react-day-picker";
import { ja } from "date-fns/locale";
import { format } from "date-fns";
import { useBoardStore, selectColumns, selectTasks } from "@/stores/useBoardStore";
import { useFilteredTasks } from "@/hooks/useFilteredTasks";
import { Task } from "@/types";
import { Calendar as CalendarIcon, User, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import EditTaskDialog from "../task/EditTaskDialog";
import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { isCompletedColumn } from "@/utils/column";
import { getDueDateStatus, parseDueDate, toDateKey } from "@/utils/dueDate";
import "react-day-picker/dist/style.css";
import "./CalendarView.css";

const CalendarView: React.FC = React.memo(() => {
  const filteredTasks = useFilteredTasks();
  const members = useBoardStore((state) => state.members);
  const columns = useBoardStore(selectColumns);
  const tasks = useBoardStore(selectTasks);
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const editingTask = editingTaskId ? tasks[editingTaskId] : undefined;

  // 期限があるタスクを日付ごとにグループ化
  const tasksByDate = useMemo(() => {
    const grouped: Record<string, Task[]> = {};
    filteredTasks.forEach((task) => {
      if (task.dueDate) (grouped[task.dueDate] ??= []).push(task);
    });
    return grouped;
  }, [filteredTasks]);

  const isOverdue = (task: Task) =>
    !isCompletedColumn(columns[task.columnId]) &&
    getDueDateStatus(task.dueDate)?.status === "overdue";

  const dateKeys = Object.keys(tasksByDate);
  const modifiers = {
    hasTasks: dateKeys.map(parseDueDate),
    overdue: dateKeys.filter((key) => tasksByDate[key].some(isOverdue)).map(parseDueDate),
  };
  const selectedDateTasks = tasksByDate[toDateKey(selectedDate)] ?? [];

  return (
    <div className="w-full h-full flex flex-col lg:flex-row gap-4 md:gap-6 p-3 md:p-6 overflow-auto">
      {/* カレンダー部分 */}
      <div className="flex-shrink-0 lg:w-auto w-full lg:max-w-md">
        <div className="bg-background rounded-lg border border-border/50 shadow-apple p-3 md:p-6">
          <div className="flex items-center gap-2 mb-3 md:mb-4">
            <CalendarIcon size={18} className="text-primary md:w-5 md:h-5" />
            <h2 className="text-base md:text-lg font-semibold tracking-tight">カレンダー</h2>
          </div>
          <DayPicker
            mode="single"
            required
            selected={selectedDate}
            onSelect={setSelectedDate}
            locale={ja}
            modifiers={modifiers}
            modifiersClassNames={{
              hasTasks: "has-tasks",
              overdue: "overdue-date",
            }}
            className="calendar-apple"
          />
        </div>
      </div>

      {/* タスクリスト部分 */}
      <div className="flex-1 overflow-hidden flex flex-col min-h-[300px] lg:min-h-0">
        <div className="bg-background rounded-lg border border-border/50 shadow-apple p-3 md:p-6 flex flex-col h-full">
          <div className="flex items-center justify-between mb-3 md:mb-4 flex-shrink-0">
            <h2 className="text-base md:text-lg font-semibold tracking-tight">
              {format(selectedDate, "M月d日（E）", { locale: ja })}
            </h2>
            <span className="text-xs md:text-sm text-muted-foreground">
              {selectedDateTasks.length}件
            </span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-3 pr-2 -mr-2">
            {selectedDateTasks.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <CalendarIcon size={48} className="mb-4 opacity-20" />
                <p className="text-sm">この日のタスクはありません</p>
              </div>
            ) : (
              selectedDateTasks.map((task) => {
                const overdue = isOverdue(task);
                const column = columns[task.columnId];

                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => setEditingTaskId(task.id)}
                    className={cn(
                      "block w-full text-left p-3 md:p-4 rounded-lg border hover:shadow-apple-md",
                      overdue ? "border-red-200 bg-red-50/50" : "border-border bg-background"
                    )}
                  >
                    <span className="flex items-start justify-between gap-2 md:gap-3">
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm md:text-base font-medium text-foreground truncate">
                          {task.title}
                        </span>
                        {task.description && (
                          <span className="text-xs md:text-sm text-muted-foreground mt-1 line-clamp-2">
                            {task.description}
                          </span>
                        )}
                      </span>
                      <PriorityBadge priority={task.priority} />
                    </span>

                    <span className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs text-muted-foreground">
                      {column && (
                        <span className="flex items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: column.color }}
                          />
                          {column.title}
                        </span>
                      )}
                      {overdue && (
                        <span className="flex items-center gap-1 text-red-700 font-medium">
                          <AlertCircle size={12} aria-hidden="true" />
                          期限切れ
                        </span>
                      )}
                      {task.assigneeIds.length > 0 && (
                        <span className="flex items-center gap-1">
                          <User size={12} aria-hidden="true" />
                          <span className="truncate">
                            {task.assigneeIds
                              .map((id) => members[id]?.name || "不明")
                              .join(", ")}
                          </span>
                        </span>
                      )}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* タスク編集ダイアログ */}
      {editingTask && (
        <EditTaskDialog task={editingTask} open onClose={() => setEditingTaskId(null)} />
      )}
    </div>
  );
});

CalendarView.displayName = "CalendarView";

export default CalendarView;
