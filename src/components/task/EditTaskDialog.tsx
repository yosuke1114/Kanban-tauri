import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
  DialogFooter,
} from "@/components/ui/dialog";
import { DeleteConfirmationDialog } from "@/components/shared/DeleteConfirmationDialog";
import { ToggleChip } from "@/components/shared/ColorChip";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Task, Priority } from "@/types";
import { Trash2, Archive } from "lucide-react";
import {
  useBoardStore,
  selectTags,
  selectTasks,
  selectColumns,
  selectColumnOrder,
} from "@/stores/useBoardStore";
import { RecurrenceSettings } from "./RecurrenceSettings";
import { SubtaskEditor } from "./SubtaskEditor";
import { PRIORITY_OPTIONS } from "@/constants/priority";
import { INPUT_LIMITS, validateInput } from "@/constants/validation";
import { toast } from "@/hooks/use-toast";

interface EditTaskDialogProps {
  task: Task;
  open: boolean;
  onClose: () => void;
  isNewTask?: boolean;
}

/** このダイアログのフォームで編集する項目（サブタスクはストアを直接更新する） */
type TaskForm = Pick<
  Task,
  | "title"
  | "description"
  | "priority"
  | "columnId"
  | "dueDate"
  | "assigneeIds"
  | "tagIds"
  | "recurrence"
>;

const AUTO_SAVE_DELAY_MS = 500;

const toForm = (task: Task): TaskForm => ({
  title: task.title,
  description: task.description,
  priority: task.priority,
  columnId: task.columnId,
  dueDate: task.dueDate,
  assigneeIds: task.assigneeIds,
  tagIds: task.tagIds,
  recurrence: task.recurrence,
});

const toggleId = (ids: string[], id: string): string[] =>
  ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id];

const validateTitle = (title: string) =>
  validateInput.general(title, INPUT_LIMITS.TASK_TITLE);

const EditTaskForm: React.FC<Omit<EditTaskDialogProps, "open">> = ({
  task: openedTask,
  onClose,
  isNewTask = false,
}) => {
  const updateTask = useBoardStore((state) => state.updateTask);
  const deleteTask = useBoardStore((state) => state.deleteTask);
  const softDeleteTask = useBoardStore((state) => state.softDeleteTask);
  const archiveTask = useBoardStore((state) => state.archiveTask);
  const addSubtask = useBoardStore((state) => state.addSubtask);
  const members = useBoardStore((state) => state.members);
  const tags = useBoardStore(selectTags);
  const columns = useBoardStore(selectColumns);
  const columnOrder = useBoardStore(selectColumnOrder);

  // 開いた時点の内容。キャンセル時はここへ戻す
  const [original] = useState(openedTask);
  const taskId = original.id;
  const task = useBoardStore((state) => selectTasks(state)[taskId]) ?? openedTask;

  const [form, setForm] = useState<TaskForm>(() => toForm(original));
  const [titleError, setTitleError] = useState<string | null>(null);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const [showDeleteAlert, setShowDeleteAlert] = useState(false);

  // まだ保存していない変更
  const pendingChanges = useRef<Partial<TaskForm>>({});
  const autoSaveTimer = useRef<number | undefined>(undefined);

  const activeMembers = useMemo(
    () => Object.values(members).filter((m) => m.isActive),
    [members]
  );
  const allTags = useMemo(() => Object.values(tags), [tags]);

  const discardPendingChanges = useCallback(() => {
    window.clearTimeout(autoSaveTimer.current);
    pendingChanges.current = {};
  }, []);

  const savePendingChanges = useCallback(() => {
    const { title, ...changes } = pendingChanges.current;
    discardPendingChanges();
    const updates: Partial<Task> = { ...changes };
    // タイトルが空の間は、最後に入力された有効なタイトルを残す
    if (title !== undefined && !validateTitle(title)) updates.title = title.trim();
    if (Object.keys(updates).length > 0) updateTask(taskId, updates);
  }, [discardPendingChanges, taskId, updateTask]);

  const change = (changes: Partial<TaskForm>) => {
    setForm((prev) => ({ ...prev, ...changes }));
    pendingChanges.current = { ...pendingChanges.current, ...changes };
    window.clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = window.setTimeout(savePendingChanges, AUTO_SAVE_DELAY_MS);
  };

  // 画面切り替えなどで閉じられたときも、入力済みの変更を失わない
  useEffect(() => savePendingChanges, [savePendingChanges]);

  /** 開いてから変更されたか */
  const isModified = () =>
    Object.keys(pendingChanges.current).length > 0 || task.updatedAt !== original.updatedAt;

  const handleSave = () => {
    const error = validateTitle(form.title);
    if (error) {
      setTitleError(error);
      document.getElementById("title")?.focus();
      return;
    }

    // 追加ボタンを押し忘れたサブタスクも保存する
    if (!validateInput.general(newSubtaskTitle, INPUT_LIMITS.SUBTASK_TITLE)) {
      addSubtask(taskId, newSubtaskTitle.trim());
    }
    savePendingChanges();

    if (isNewTask) {
      const isVisible = useBoardStore
        .getState()
        .getFilteredTasks()
        .some((t) => t.id === taskId);
      toast({
        title: "タスクを作成しました",
        description: isVisible
          ? form.title.trim()
          : `${form.title.trim()}（現在の検索・フィルター条件では表示されません）`,
      });
    }
    onClose();
  };

  /** Esc・枠外クリック・×ボタン。入力済みの内容は保存する */
  const handleDismiss = () => {
    if (isNewTask && !isModified()) {
      deleteTask(taskId, false);
    } else {
      savePendingChanges();
    }
    onClose();
  };

  const handleCancel = () => {
    const modified = isModified();
    discardPendingChanges();
    if (isNewTask) {
      deleteTask(taskId, false);
    } else if (modified) {
      updateTask(taskId, {
        ...toForm(original),
        position: original.position,
        subtasks: original.subtasks,
        recurrenceGenerated: original.recurrenceGenerated,
      });
    }
    onClose();
  };

  const handleDelete = () => {
    savePendingChanges();
    softDeleteTask(taskId);
    onClose();
  };

  const handleArchive = () => {
    savePendingChanges();
    archiveTask(taskId);
    onClose();
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && handleDismiss()}>
      <DialogContent
        className="sm:max-w-2xl max-h-[90vh] flex flex-col gap-0 rounded-lg border-border/50 shadow-apple-xl glass p-0"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          const input = document.getElementById("title") as HTMLInputElement | null;
          input?.focus();
          if (isNewTask) input?.select();
        }}
      >
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-border/50">
          <div className="flex justify-between items-start pr-8">
            <div className="text-left">
              <DialogTitle className="text-xl font-semibold tracking-tight">
                {isNewTask ? "タスクを作成" : "タスクを編集"}
              </DialogTitle>
              <DialogDescription className="text-sm text-muted-foreground">
                入力内容は自動保存されます。「キャンセル」で
                {isNewTask ? "作成を取りやめます" : "開く前の内容に戻ります"}
              </DialogDescription>
            </div>
            {!isNewTask && (
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleArchive}
                  className="text-muted-foreground rounded-lg hover:bg-muted hover:text-foreground transition-apple"
                  aria-label="アーカイブ"
                  title="アーカイブ"
                >
                  <Archive size={20} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  data-testid="delete-task-button"
                  onClick={() => setShowDeleteAlert(true)}
                  className="text-destructive rounded-lg hover:bg-destructive/10 transition-apple"
                  aria-label="ゴミ箱に移動"
                  title="ゴミ箱に移動"
                >
                  <Trash2 size={20} />
                </Button>
              </div>
            )}
          </div>
        </DialogHeader>

        <div className="px-6 py-4 space-y-4 flex-1 min-h-0 overflow-y-auto">
          <div className="space-y-1">
            <Label htmlFor="title">タイトル</Label>
            <Input
              id="title"
              value={form.title}
              onChange={(e) => {
                setTitleError(null);
                change({ title: e.target.value });
              }}
              onBlur={() => setTitleError(validateTitle(form.title))}
              maxLength={INPUT_LIMITS.TASK_TITLE}
              aria-invalid={!!titleError}
              aria-describedby={titleError ? "title-error" : undefined}
            />
            {titleError && (
              <p id="title-error" className="text-xs text-destructive">
                {titleError}
              </p>
            )}
            <p className="text-xs text-muted-foreground text-right">
              {form.title.length}/{INPUT_LIMITS.TASK_TITLE}
            </p>
          </div>

          <div className="space-y-1">
            <Label htmlFor="description">説明</Label>
            <Textarea
              id="description"
              value={form.description}
              onChange={(e) => change({ description: e.target.value })}
              rows={4}
              maxLength={INPUT_LIMITS.TASK_DESCRIPTION}
            />
            <p className="text-xs text-muted-foreground text-right">
              {form.description.length}/{INPUT_LIMITS.TASK_DESCRIPTION}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <Label htmlFor="priority">優先度</Label>
              <Select
                value={form.priority}
                onValueChange={(priority: Priority) => change({ priority })}
              >
                <SelectTrigger id="priority">
                  <SelectValue placeholder="優先度を選択" />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITY_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="columnId">ステータス</Label>
              <Select
                value={form.columnId}
                onValueChange={(columnId) => change({ columnId })}
              >
                <SelectTrigger id="columnId">
                  <SelectValue placeholder="ステータスを選択" />
                </SelectTrigger>
                <SelectContent>
                  {columnOrder.map((columnId) => {
                    const column = columns[columnId];
                    if (!column) return null;
                    return (
                      <SelectItem key={column.id} value={column.id}>
                        {column.title}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="dueDate">期限</Label>
              <Input
                id="dueDate"
                type="date"
                max="9999-12-31"
                value={form.dueDate || ""}
                onChange={(e) => change({ dueDate: e.target.value || undefined })}
              />
            </div>
          </div>

          <div role="group" aria-label="担当者">
            <p className="text-sm font-medium leading-none">担当者</p>
            <div className="flex flex-wrap gap-2 mt-2">
              {activeMembers.map((member) => (
                <ToggleChip
                  key={member.id}
                  color={member.color}
                  pressed={form.assigneeIds.includes(member.id)}
                  onToggle={() =>
                    change({ assigneeIds: toggleId(form.assigneeIds, member.id) })
                  }
                >
                  {member.name}
                </ToggleChip>
              ))}
              {activeMembers.length === 0 && (
                <p className="text-sm text-muted-foreground">メンバーが登録されていません</p>
              )}
            </div>
          </div>

          <div role="group" aria-label="タグ">
            <p className="text-sm font-medium leading-none">タグ</p>
            <div className="flex flex-wrap gap-2 mt-2">
              {allTags.map((tag) => (
                <ToggleChip
                  key={tag.id}
                  color={tag.color}
                  pressed={form.tagIds.includes(tag.id)}
                  onToggle={() => change({ tagIds: toggleId(form.tagIds, tag.id) })}
                >
                  {tag.name}
                </ToggleChip>
              ))}
              {allTags.length === 0 && (
                <p className="text-sm text-muted-foreground">タグが登録されていません</p>
              )}
            </div>
          </div>

          <Separator />

          <SubtaskEditor
            taskId={taskId}
            subtasks={task.subtasks}
            newTitle={newSubtaskTitle}
            onNewTitleChange={setNewSubtaskTitle}
          />

          <Separator />

          <RecurrenceSettings
            recurrence={form.recurrence}
            onChange={(recurrence) => change({ recurrence })}
          />
        </div>

        <DialogFooter className="px-6 pb-6 pt-4 gap-2 sm:gap-0 border-t border-border/50 bg-muted/20">
          <Button
            variant="outline"
            onClick={handleCancel}
            className="rounded-md transition-apple"
          >
            キャンセル
          </Button>
          <Button
            data-testid="save-task-button"
            onClick={handleSave}
            className="rounded-md transition-apple"
          >
            保存
          </Button>
        </DialogFooter>
      </DialogContent>

      <DeleteConfirmationDialog
        open={showDeleteAlert}
        onOpenChange={setShowDeleteAlert}
        onConfirm={handleDelete}
        title="タスクをゴミ箱に移動しますか？"
        description={`タスク「${task.title}」はゴミ箱に移動されます。ゴミ箱から復元することができます。`}
      />
    </Dialog>
  );
};

/** 開くたびに新しいフォーム状態で始める */
const EditTaskDialog: React.FC<EditTaskDialogProps> = ({ open, ...props }) =>
  open ? <EditTaskForm key={props.task.id} {...props} /> : null;

export default EditTaskDialog;
