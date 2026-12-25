import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { CheckSquare, Plus, Trash2 } from "lucide-react";
import { Subtask } from "@/types";
import { useBoardStore } from "@/stores/useBoardStore";
import { INPUT_LIMITS, validateInput } from "@/constants/validation";
import { isImeComposing } from "@/lib/keyboard";

interface SubtaskEditorProps {
  taskId: string;
  subtasks?: Subtask[];
  newTitle: string;
  onNewTitleChange: (title: string) => void;
}

export const SubtaskEditor: React.FC<SubtaskEditorProps> = ({
  taskId,
  subtasks = [],
  newTitle,
  onNewTitleChange,
}) => {
  const addSubtask = useBoardStore((state) => state.addSubtask);
  const toggleSubtask = useBoardStore((state) => state.toggleSubtask);
  const deleteSubtask = useBoardStore((state) => state.deleteSubtask);
  const updateSubtask = useBoardStore((state) => state.updateSubtask);
  const [error, setError] = useState<string | null>(null);

  const handleAdd = () => {
    const validationError = validateInput.general(newTitle, INPUT_LIMITS.SUBTASK_TITLE);
    setError(validationError);
    if (validationError) return;
    addSubtask(taskId, newTitle.trim());
    onNewTitleChange("");
  };

  return (
    <div role="group" aria-label="サブタスク">
      <p className="flex items-center gap-2 text-sm font-medium leading-none">
        <CheckSquare size={16} aria-hidden="true" />
        サブタスク
      </p>
      <div className="mt-2 space-y-2">
        <div className="space-y-1">
          <div className="flex gap-2">
            <Input
              data-testid="new-subtask-input"
              aria-label="新しいサブタスク"
              placeholder="新しいサブタスクを追加..."
              value={newTitle}
              onChange={(e) => {
                setError(null);
                onNewTitleChange(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || isImeComposing(e)) return;
                e.preventDefault();
                handleAdd();
              }}
              className="flex-1"
              maxLength={INPUT_LIMITS.SUBTASK_TITLE}
            />
            <Button
              type="button"
              size="icon"
              data-testid="add-subtask-button"
              onClick={handleAdd}
              disabled={!newTitle.trim()}
              aria-label="サブタスクを追加"
            >
              <Plus size={20} />
            </Button>
          </div>
          {error && <p className="text-xs text-destructive">{error}</p>}
          {newTitle && (
            <p className="text-xs text-muted-foreground text-right">
              {newTitle.length}/{INPUT_LIMITS.SUBTASK_TITLE}
            </p>
          )}
        </div>
        {subtasks.map((subtask) => (
          <div
            key={subtask.id}
            data-testid={`subtask-item-${subtask.id}`}
            className="flex items-center gap-2 p-2 rounded-md border"
          >
            <Checkbox
              checked={subtask.completed}
              onCheckedChange={() => toggleSubtask(taskId, subtask.id)}
              data-testid={`subtask-checkbox-${subtask.id}`}
              aria-label={subtask.title}
            />
            <span
              className={`flex-1 min-w-0 break-words text-sm ${
                subtask.completed ? "line-through text-muted-foreground" : ""
              }`}
            >
              {subtask.title}
            </span>
            <Input
              type="date"
              max="9999-12-31"
              value={subtask.dueDate || ""}
              onChange={(e) =>
                updateSubtask(taskId, subtask.id, { dueDate: e.target.value || undefined })
              }
              className="w-auto h-8 text-xs"
              aria-label={`「${subtask.title}」の期限`}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              data-testid={`delete-subtask-${subtask.id}`}
              onClick={() => deleteSubtask(taskId, subtask.id)}
              className="h-8 w-8"
              aria-label={`「${subtask.title}」を削除`}
            >
              <Trash2 size={16} />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
};
