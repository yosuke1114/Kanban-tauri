import React from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Task } from "@/types";
import TaskCard from "./TaskCard";
import { TaskContextMenu } from "./TaskContextMenu";
import { useBoardStore } from "@/stores/useBoardStore";

interface SortableTaskCardProps {
  task: Task;
  onEdit: (taskId: string) => void;
}

const SortableTaskCard: React.FC<SortableTaskCardProps> = ({ task, onEdit }) => {
  const softDeleteTask = useBoardStore((state) => state.softDeleteTask);
  const archiveTask = useBoardStore((state) => state.archiveTask);
  const duplicateTask = useBoardStore((state) => state.duplicateTask);

  const {
    active,
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
    isOver,
  } = useSortable({
    id: task.id,
    attributes: { roleDescription: "タスクカード" },
  });

  // 別の列からドラッグ中は、このカードの直前に入ることを線で示す
  const isInsertionPoint =
    isOver && active?.data.current?.sortable?.containerId !== task.columnId;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" && !active) {
      e.preventDefault();
      onEdit(task.id);
      return;
    }
    listeners?.onKeyDown?.(e);
  };

  return (
    <TaskContextMenu
      onEdit={() => onEdit(task.id)}
      onDuplicate={() => duplicateTask(task.id)}
      onArchive={() => archiveTask(task.id)}
      onDelete={() => softDeleteTask(task.id)}
    >
      <div
        ref={setNodeRef}
        style={{ transform: CSS.Transform.toString(transform), transition }}
        className={`relative rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary ${
          isDragging ? "opacity-40" : ""
        }`}
        {...attributes}
        {...listeners}
        onKeyDown={handleKeyDown}
      >
        {isInsertionPoint && (
          <div
            data-testid="drop-indicator"
            className="absolute -top-1.5 inset-x-0 h-0.5 rounded-full bg-primary"
          />
        )}
        <TaskCard task={task} onClick={() => onEdit(task.id)} />
      </div>
    </TaskContextMenu>
  );
};

export default React.memo(SortableTaskCard);
