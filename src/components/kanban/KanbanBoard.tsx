import React, { useCallback, useState, useMemo } from "react";
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useBoardStore, selectTasks, selectColumns, selectColumnOrder, selectIsFiltering } from "@/stores/useBoardStore";
import { useFilteredTasks } from "@/hooks/useFilteredTasks";
import { useViewportSize } from "@/hooks/useMediaQuery";
import { useSwipe } from "@/hooks/useSwipe";
import { Task } from "@/types";
import KanbanColumn from "./KanbanColumn";
import TaskCard from "../task/TaskCard";
import EditTaskDialog from "../task/EditTaskDialog";
import {
  createAnnouncements,
  detectKanbanCollision,
  resolveDropTarget,
  screenReaderInstructions,
} from "./dnd";
import { ChevronLeft, ChevronRight } from "lucide-react";

// Enterは編集に使うため、持ち上げはスペースキーだけにする
const KEYBOARD_CODES = {
  start: ["Space"],
  cancel: ["Escape"],
  end: ["Space", "Enter"],
};

const NO_TASKS: Task[] = [];

interface KanbanBoardProps {
  onAddTask?: (columnId: string) => void;
}

const KanbanBoard: React.FC<KanbanBoardProps> = ({ onAddTask }) => {
  const tasks = useBoardStore(selectTasks);
  const columns = useBoardStore(selectColumns);
  const columnOrder = useBoardStore(selectColumnOrder);
  const moveTask = useBoardStore((state) => state.moveTask);
  const isFiltering = useBoardStore(selectIsFiltering);

  const filteredTasks = useFilteredTasks();

  // タスクをカラムごとにグループ化（パフォーマンス最適化）
  const tasksByColumn = useMemo(() => {
    const grouped: Record<string, Task[]> = {};
    filteredTasks.forEach((task) => {
      (grouped[task.columnId] ??= []).push(task);
    });
    Object.values(grouped).forEach((list) => list.sort((a, b) => a.position - b.position));
    return grouped;
  }, [filteredTasks]);

  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [selectedColumnId, setSelectedColumnId] = useState("");

  const activeTask = activeTaskId ? tasks[activeTaskId] : undefined;
  const editingTask = editingTaskId ? tasks[editingTaskId] : undefined;
  // ボード切り替えや列の削除で選択中の列がなくなったら、先頭の列を表示する
  const activeColumnId = columnOrder.includes(selectedColumnId)
    ? selectedColumnId
    : columnOrder[0] ?? "";

  // レスポンシブ対応: ビューポートサイズ判定
  const viewportSize = useViewportSize();
  const isMobile = viewportSize === "mobile";

  // スワイプでカラム切り替え（モバイルのみ）
  const handleSwipeLeft = useCallback(() => {
    if (!isMobile) return;
    const currentIndex = columnOrder.indexOf(activeColumnId);
    if (currentIndex < columnOrder.length - 1) {
      setSelectedColumnId(columnOrder[currentIndex + 1]);
    }
  }, [columnOrder, activeColumnId, isMobile]);

  const handleSwipeRight = useCallback(() => {
    if (!isMobile) return;
    const currentIndex = columnOrder.indexOf(activeColumnId);
    if (currentIndex > 0) {
      setSelectedColumnId(columnOrder[currentIndex - 1]);
    }
  }, [columnOrder, activeColumnId, isMobile]);

  const swipeHandlers = useSwipe({
    onSwipeLeft: handleSwipeLeft,
    onSwipeRight: handleSwipeRight,
    threshold: 50,
  });

  // 現在のカラムインデックス（モバイル表示用）
  const currentColumnIndex = columnOrder.indexOf(activeColumnId);
  const canGoLeft = currentColumnIndex > 0;
  const canGoRight = currentColumnIndex < columnOrder.length - 1;

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    // タッチは長押しで持ち上げる（スクロール・スワイプと区別するため）
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: KEYBOARD_CODES,
    })
  );

  const accessibility = useMemo(
    () => ({
      announcements: createAnnouncements(tasks, columns),
      screenReaderInstructions,
    }),
    [tasks, columns]
  );

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveTaskId(String(event.active.id));
  }, []);

  const handleDragEnd = useCallback(
    ({ active, over }: DragEndEvent) => {
      setActiveTaskId(null);
      if (!over) return;
      const target = resolveDropTarget(tasks, columns, String(active.id), String(over.id));
      if (target) moveTask(String(active.id), target.columnId, target.position);
    },
    [tasks, columns, moveTask]
  );

  return (
    <div className="w-full h-full p-4 overflow-hidden flex flex-col">
      {/* モバイル: スワイプインジケーター */}
      {isMobile && (
        <div className="mb-4">
          <div className="flex items-center justify-between px-2">
            <button
              onClick={handleSwipeRight}
              disabled={!canGoLeft}
              className="p-2 rounded-full hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              aria-label="前のカラム"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="flex gap-1.5">
              {columnOrder.map((columnId, index) => (
                <button
                  key={columnId}
                  onClick={() => setSelectedColumnId(columnId)}
                  className={`w-2 h-2 rounded-full transition-all ${
                    index === currentColumnIndex
                      ? "bg-primary w-4"
                      : "bg-muted-foreground/30 hover:bg-muted-foreground/50"
                  }`}
                  aria-label={`「${columns[columnId]?.title ?? ""}」を表示`}
                  aria-current={index === currentColumnIndex}
                />
              ))}
            </div>
            <button
              onClick={handleSwipeLeft}
              disabled={!canGoRight}
              className="p-2 rounded-full hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              aria-label="次のカラム"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
          <p className="text-xs text-muted-foreground text-center">
            左右にスワイプしてカラムを切り替え
          </p>
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={detectKanbanCollision}
        accessibility={accessibility}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveTaskId(null)}
      >
        <div
          className={`
            gap-4 overflow-y-hidden pb-2 flex-1 min-h-0 scroll-smooth
            ${viewportSize === "mobile" ? "flex flex-col" : ""}
            ${viewportSize === "tablet" ? "flex flex-row overflow-x-auto snap-x snap-mandatory" : ""}
            ${viewportSize === "desktop" ? "flex flex-row overflow-x-auto" : ""}
          `}
          {...(isMobile ? swipeHandlers : {})}
        >
          {columnOrder.map((columnId) => {
            const column = columns[columnId];
            if (!column) return null;

            // モバイル: アクティブカラムのみ表示
            // タブレット/デスクトップ: すべて表示（横スクロール可能）
            const isVisible = !isMobile || columnId === activeColumnId;

            if (!isVisible) return null;

            return (
              <KanbanColumn
                key={columnId}
                column={column}
                tasks={tasksByColumn[columnId] ?? NO_TASKS}
                viewportSize={viewportSize}
                isFiltering={isFiltering}
                onEditTask={setEditingTaskId}
                onAddTask={onAddTask}
              />
            );
          })}
        </div>

        <DragOverlay>
          {activeTask ? (
            <div className="drag-overlay">
              <TaskCard task={activeTask} isDragging />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {editingTask && (
        <EditTaskDialog task={editingTask} open onClose={() => setEditingTaskId(null)} />
      )}
    </div>
  );
};

export default KanbanBoard;
