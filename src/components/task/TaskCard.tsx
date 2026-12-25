import React from "react";
import { Task } from "@/types";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { useBoardStore, selectColumns, selectTags } from "@/stores/useBoardStore";
import { Calendar, CheckSquare, Repeat } from "lucide-react";
import { cn } from "@/lib/utils";
import { isCompletedColumn } from "@/utils/column";
import { formatDueDate, getDueDateColorClass, getDueDateStatus } from "@/utils/dueDate";

interface TaskCardProps {
  task: Task;
  isDragging?: boolean;
  onClick?: () => void;
}

const DUE_DATE_STATUS_LABELS = {
  overdue: "期限切れ",
  today: "今日",
  soon: "期限間近",
  future: "",
} as const;

const TaskCard: React.FC<TaskCardProps> = ({ task, isDragging, onClick }) => {
  const members = useBoardStore((state) => state.members);
  const tags = useBoardStore(selectTags);
  const columns = useBoardStore(selectColumns);

  // 完了済みのタスクに期限の警告は出さない
  const isCompleted = isCompletedColumn(columns[task.columnId]);
  const dueStatus = isCompleted ? null : getDueDateStatus(task.dueDate);
  const dueLabel = dueStatus ? DUE_DATE_STATUS_LABELS[dueStatus.status] : "";

  const taskTags = task.tagIds.map((id) => tags[id]).filter(Boolean);
  const assignees = task.assigneeIds.map((id) => members[id]).filter(Boolean);
  const subtasks = task.subtasks ?? [];
  const completedSubtasks = subtasks.filter((st) => st.completed).length;

  return (
    <Card
      data-task-card
      className={cn(
        "group cursor-pointer rounded-lg border border-border bg-background p-3 space-y-2",
        "shadow-sm transition-shadow duration-150 hover:shadow-apple-md",
        isDragging && "rotate-2 shadow-apple-xl ring-2 ring-primary/30"
      )}
      onClick={onClick}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold leading-snug break-words flex-1 min-w-0 line-clamp-2 group-hover:text-primary transition-colors">
          {task.title}
        </p>
        <PriorityBadge priority={task.priority} />
      </div>

      {task.description && (
        <p className="text-xs text-muted-foreground line-clamp-2 break-words">
          {task.description}
        </p>
      )}

      {taskTags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {taskTags.map((tag) => (
            <span
              key={tag.id}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs"
              style={{ borderColor: tag.color }}
            >
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: tag.color }}
              />
              {tag.name}
            </span>
          ))}
        </div>
      )}

      {(task.dueDate || task.recurrence || assignees.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {task.dueDate && (
            <span
              className={cn(
                "inline-flex items-center gap-1",
                !isCompleted && getDueDateColorClass(task.dueDate)
              )}
            >
              <Calendar size={12} aria-hidden="true" />
              {formatDueDate(task.dueDate)}
              {dueLabel && ` - ${dueLabel}`}
            </span>
          )}
          {task.recurrence && <Repeat size={12} aria-label="繰り返しタスク" />}
          {assignees.map((member) => (
            <span key={member.id} className="inline-flex items-center gap-1 text-foreground">
              <span
                aria-hidden="true"
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: member.color }}
              />
              <span className="font-medium">{member.name}</span>
            </span>
          ))}
        </div>
      )}

      {subtasks.length > 0 && (
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <CheckSquare size={12} aria-hidden="true" />
            <span className="font-medium">
              {completedSubtasks}/{subtasks.length} 完了
            </span>
          </div>
          <Progress
            value={(completedSubtasks / subtasks.length) * 100}
            className="h-1.5"
            aria-label="サブタスクの進捗"
          />
        </div>
      )}
    </Card>
  );
};

export default React.memo(TaskCard);
