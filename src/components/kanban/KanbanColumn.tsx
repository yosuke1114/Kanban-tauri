import React, { useMemo } from "react";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Column, Task } from "@/types";
import { ViewportSize } from "@/hooks/useMediaQuery";
import { useBoardStore } from "@/stores/useBoardStore";
import { Button } from "@/components/ui/button";
import { Archive, Plus } from "lucide-react";
import SortableTaskCard from "../task/SortableTaskCard";
import { isCompletedColumn } from "@/utils/column";
import { cn } from "@/lib/utils";

interface KanbanColumnProps {
  column: Column;
  tasks: Task[];
  viewportSize?: ViewportSize;
  /** 検索・フィルターで絞り込み中か */
  isFiltering?: boolean;
  onEditTask: (taskId: string) => void;
  onAddTask?: (columnId: string) => void;
}

const COLUMN_WIDTH_CLASSES: Record<ViewportSize, string> = {
  mobile: "w-full flex-1 min-h-0",
  tablet: "w-[calc(50%-0.5rem)] min-w-[320px] h-full snap-start",
  desktop: "w-96 min-w-[320px] h-full xl:flex-1 xl:max-w-md",
};

const KanbanColumn: React.FC<KanbanColumnProps> = ({
  column,
  tasks,
  viewportSize = "desktop",
  isFiltering = false,
  onEditTask,
  onAddTask,
}) => {
  const { setNodeRef, isOver, over } = useDroppable({ id: column.id });
  const archiveColumnTasks = useBoardStore((state) => state.archiveColumnTasks);

  const isDropTarget =
    isOver || over?.data.current?.sortable?.containerId === column.id;
  const taskIds = useMemo(() => tasks.map((t) => t.id), [tasks]);

  return (
    <section
      ref={setNodeRef}
      data-column-id={column.id}
      aria-label={column.title}
      className={cn(
        "flex-shrink-0 flex flex-col bg-secondary/60 rounded-lg border border-border p-3 transition-colors",
        isDropTarget && "border-primary/60 bg-primary/5",
        COLUMN_WIDTH_CLASSES[viewportSize]
      )}
    >
      <div className="mb-3 flex items-center gap-2 flex-shrink-0">
        <div
          aria-hidden="true"
          className="w-1 h-5 rounded-full shrink-0"
          style={{ backgroundColor: column.color }}
        />
        <h3 className="font-semibold text-base text-foreground truncate" title={column.title}>
          {column.title}
        </h3>
        <span className="text-xs font-medium text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
          {tasks.length}
        </span>
        <div className="ml-auto flex items-center">
          {/* 絞り込み中は、見えていないタスクまでアーカイブされるため出さない */}
          {isCompletedColumn(column) && tasks.length > 0 && !isFiltering && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => archiveColumnTasks(column.id)}
              className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              <Archive size={14} className="mr-1" />
              すべてアーカイブ
            </Button>
          )}
          {onAddTask && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onAddTask(column.id)}
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              aria-label={`「${column.title}」にタスクを追加`}
              title="この列にタスクを追加"
            >
              <Plus size={16} />
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-2 overflow-y-auto flex-1 min-h-0 -mx-1 px-1 py-1">
        <SortableContext id={column.id} items={taskIds} strategy={verticalListSortingStrategy}>
          {tasks.map((task) => (
            <SortableTaskCard key={task.id} task={task} onEdit={onEditTask} />
          ))}
        </SortableContext>
        {tasks.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {isFiltering ? "条件に一致するタスクはありません" : "タスクはありません"}
          </p>
        )}
      </div>
    </section>
  );
};

export default React.memo(KanbanColumn);
