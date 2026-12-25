import { create } from "zustand";
import { v4 as uuidv4 } from "uuid";
import {
  Board,
  Column,
  DEFAULT_NOTIFICATION_SETTINGS,
  FilterState,
  Member,
  NotificationSettings,
  Subtask,
  Tag,
  Task,
} from "@/types";
import { generateNextTasks } from "@/services/recurrence/recurrenceService";
import { storage } from "@/services/storage/storage";
import {
  createDefaultColumns,
  DEFAULT_BOARD_ID,
  parseAppState,
  PersistedAppState,
} from "@/services/storage/appState";
import { INPUT_LIMITS } from "@/constants/validation";
import { toast } from "@/hooks/use-toast";
import { showUndoToast } from "@/lib/undoToast";
import {
  countActiveFilters,
  EMPTY_FILTERS,
  filterTasks,
  getColumnTasks,
  getNextPosition,
  isActiveTask,
} from "@/utils/task";

/** ゴミ箱のタスクを自動削除するまでの日数 */
export const TRASH_RETENTION_DAYS = 30;

const createDefaultBoard = (): Board => {
  const now = new Date().toISOString();
  return {
    id: DEFAULT_BOARD_ID,
    name: "メインボード",
    description: "",
    tasks: {},
    columns: createDefaultColumns(),
    columnOrder: ["todo", "inProgress", "done"],
    tags: {},
    createdAt: now,
    updatedAt: now,
  };
};

/**
 * 保存データの読み込み状態。
 * loading / error の間は、空の初期状態で既存データを上書きしないよう保存を止める。
 */
export type StorageStatus = "idle" | "loading" | "ready" | "error";

interface BoardStoreState {
  // マルチボード対応
  boards: { [key: string]: Board };
  boardOrder: string[];
  currentBoardId: string;

  // グローバル設定（全ボード共通）
  members: { [key: string]: Member };
  currentUserId?: string;
  notificationSettings: NotificationSettings;

  // UIステート
  filters: FilterState;
  searchQuery: string;
  storageStatus: StorageStatus;
  storageError: string | null;
}

const createInitialState = (): BoardStoreState => ({
  boards: { [DEFAULT_BOARD_ID]: createDefaultBoard() },
  boardOrder: [DEFAULT_BOARD_ID],
  currentBoardId: DEFAULT_BOARD_ID,
  members: {},
  currentUserId: undefined,
  notificationSettings: DEFAULT_NOTIFICATION_SETTINGS,
  filters: EMPTY_FILTERS,
  searchQuery: "",
  storageStatus: "idle",
  storageError: null,
});

interface BoardStore extends BoardStoreState {
  // ボード操作
  addBoard: (name: string, description?: string) => string;
  updateBoard: (boardId: string, updates: Partial<Pick<Board, "name" | "description">>) => void;
  deleteBoard: (boardId: string) => void;
  duplicateBoard: (boardId: string) => string;
  switchBoard: (boardId: string) => void;

  // 現在のボードに対するタスク操作
  addTask: (columnId: string, title: string, showToast?: boolean) => string;
  duplicateTask: (taskId: string) => string;
  updateTask: (taskId: string, updates: Partial<Task>) => void;
  /** ゴミ箱を経由せずに削除する（作成を取り消した新規タスク用） */
  deleteTask: (taskId: string, showToast?: boolean) => void;
  /** newPosition は、移動後の列の中で上から何番目に置くか（0始まり） */
  moveTask: (taskId: string, targetColumnId: string, newPosition: number) => void;

  // 論理削除操作
  archiveTask: (taskId: string) => void;
  archiveColumnTasks: (columnId: string) => void;
  softDeleteTask: (taskId: string) => void;
  restoreTask: (taskId: string) => void;
  permanentDeleteTask: (taskId: string) => void;
  emptyTrash: () => void;

  // サブタスク操作
  addSubtask: (taskId: string, title: string) => void;
  toggleSubtask: (taskId: string, subtaskId: string) => void;
  deleteSubtask: (taskId: string, subtaskId: string) => void;
  updateSubtask: (taskId: string, subtaskId: string, updates: Partial<Subtask>) => void;

  // 列操作
  addColumn: (title: string, color: string) => void;
  updateColumn: (columnId: string, updates: Partial<Column>) => void;
  deleteColumn: (columnId: string) => void;
  reorderColumns: (newOrder: string[]) => void;

  // メンバー操作（グローバル）
  addMember: (name: string, color: string) => void;
  updateMember: (memberId: string, updates: Partial<Member>) => void;
  deleteMember: (memberId: string) => void;

  // 通知設定操作（グローバル）
  updateNotificationSettings: (updates: Partial<NotificationSettings>) => void;

  // タグ操作（ボードごと）
  addTag: (name: string, color: string) => void;
  updateTag: (tagId: string, updates: Partial<Tag>) => void;
  deleteTag: (tagId: string) => void;

  // フィルター・検索操作
  setFilters: (filters: Partial<FilterState>) => void;
  clearFilters: () => void;
  getFilteredTasks: () => Task[];
  hasActiveFilters: () => boolean;
  setSearchQuery: (query: string) => void;

  // 定期処理（全ボード対象）
  /** 繰り返しタスクの次回分を生成し、生成したタスクを返す */
  generateRecurringTasks: () => Task[];
  /** 保存期間を過ぎたゴミ箱のタスクを削除し、件数を返す */
  cleanupExpiredTasks: () => number;

  // データ読み込み・保存
  loadFromStorage: () => Promise<void>;
  saveToStorage: () => void;
  exportData: () => string;
  /** 検証済みのデータで全体を置き換える。不正なデータなら例外を投げ、現在のデータは変えない */
  importData: (json: string) => Promise<void>;
  /** 別のタブで保存されたデータを取り込む（表示中のボードは維持する） */
  syncFromOtherTab: (json: string) => void;
  /** 読み込めないデータを退避し、初期状態から始める */
  resetStorage: () => Promise<void>;
}

const toPersisted = (state: BoardStoreState): PersistedAppState => ({
  boards: state.boards,
  boardOrder: state.boardOrder,
  currentBoardId: state.currentBoardId,
  members: state.members,
  currentUserId: state.currentUserId,
  notificationSettings: state.notificationSettings,
});

const omit = <T>(items: { [key: string]: T }, key: string): { [key: string]: T } => {
  const { [key]: _, ...rest } = items;
  return rest;
};

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** 更新日時と同期用バージョンを進めたタスクを返す */
const touchTask = (task: Task, updates: Partial<Task>, now: string): Task => ({
  ...task,
  ...updates,
  updatedAt: now,
  sync: { ...task.sync, version: task.sync.version + 1, lastModifiedAt: now },
});

export const useBoardStore = create<BoardStore>((set, get) => {
  /** 現在のボードを更新して保存する。updater が null を返した場合は何もしない */
  const updateCurrentBoard = (
    updater: (board: Board, now: string) => Partial<Board> | null
  ): boolean => {
    const { boards, currentBoardId } = get();
    const board = boards[currentBoardId];
    if (!board) return false;

    const now = new Date().toISOString();
    const changes = updater(board, now);
    if (!changes) return false;

    set({
      boards: { ...boards, [currentBoardId]: { ...board, ...changes, updatedAt: now } },
    });
    get().saveToStorage();
    return true;
  };

  /** 現在のボードのタスク1件を更新して保存する */
  const patchTask = (
    taskId: string,
    updater: (task: Task, board: Board, now: string) => Partial<Task> | null
  ): boolean =>
    updateCurrentBoard((board, now) => {
      const task = board.tasks[taskId];
      if (!task) return null;
      const updates = updater(task, board, now);
      return updates && { tasks: { ...board.tasks, [taskId]: touchTask(task, updates, now) } };
    });

  /** 全ボードのタスクをまとめて更新する。updater が null を返したボードは変更しない */
  const updateAllBoards = (
    updater: (board: Board) => { [key: string]: Task } | null
  ): void => {
    const now = new Date().toISOString();
    const boards = { ...get().boards };
    let changed = false;
    Object.values(boards).forEach((board) => {
      const tasks = updater(board);
      if (!tasks) return;
      boards[board.id] = { ...board, tasks, updatedAt: now };
      changed = true;
    });
    if (!changed) return;
    set({ boards });
    get().saveToStorage();
  };

  const getTask = (taskId: string): Task | undefined => {
    const { boards, currentBoardId } = get();
    return boards[currentBoardId]?.tasks[taskId];
  };

  /** ゴミ箱・アーカイブへ移したタスクを、移す前の状態に戻す（別のボードを表示中でも動作する） */
  const undoRemoval = (boardId: string, taskIds: string[]) => {
    updateAllBoards((board) => {
      if (board.id !== boardId) return null;
      const tasks = { ...board.tasks };
      const now = new Date().toISOString();
      taskIds.forEach((id) => {
        if (!tasks[id]) return;
        tasks[id] = touchTask(
          tasks[id],
          { status: "active", archivedAt: undefined, deletedAt: undefined },
          now
        );
      });
      return tasks;
    });
  };

  const openBoard = (board: Board) => {
    set((state) => ({
      boards: { ...state.boards, [board.id]: board },
      boardOrder: [...state.boardOrder, board.id],
      currentBoardId: board.id,
      filters: EMPTY_FILTERS,
      searchQuery: "",
    }));
    get().saveToStorage();
  };

  return {
    ...createInitialState(),

    // ===== ボード操作 =====
    addBoard: (name, description) => {
      const board: Board = {
        ...createDefaultBoard(),
        id: uuidv4(),
        name,
        description: description || "",
      };
      openBoard(board);
      toast({ title: "ボードを作成しました", description: name });
      return board.id;
    },

    updateBoard: (boardId, updates) => {
      const board = get().boards[boardId];
      if (!board) return;
      set((state) => ({
        boards: {
          ...state.boards,
          [boardId]: { ...board, ...updates, updatedAt: new Date().toISOString() },
        },
      }));
      get().saveToStorage();
    },

    deleteBoard: (boardId) => {
      const { boards, boardOrder, currentBoardId } = get();
      const reject = (description: string) =>
        toast({ title: "削除できません", description, variant: "destructive" });

      if (boardId === DEFAULT_BOARD_ID) {
        reject("デフォルトボードは削除できません");
        return;
      }
      if (boardOrder.length <= 1) {
        reject("最低1つのボードが必要です");
        return;
      }

      const newOrder = boardOrder.filter((id) => id !== boardId);
      const isCurrent = boardId === currentBoardId;
      set({
        boards: omit(boards, boardId),
        boardOrder: newOrder,
        ...(isCurrent && {
          currentBoardId: newOrder[0],
          filters: EMPTY_FILTERS,
          searchQuery: "",
        }),
      });
      get().saveToStorage();
      toast({ title: "ボードを削除しました", description: boards[boardId]?.name });
    },

    duplicateBoard: (boardId) => {
      const source = get().boards[boardId];
      if (!source) return "";

      const now = new Date().toISOString();
      const suffix = " (コピー)";
      const board: Board = {
        ...source,
        id: uuidv4(),
        name: source.name.slice(0, INPUT_LIMITS.BOARD_NAME - suffix.length) + suffix,
        createdAt: now,
        updatedAt: now,
        // タスクIDも新規に振り直す
        tasks: Object.fromEntries(
          Object.values(source.tasks).map((task) => {
            const id = uuidv4();
            return [id, { ...task, id }];
          })
        ),
      };
      openBoard(board);
      toast({ title: "ボードを複製しました", description: board.name });
      return board.id;
    },

    switchBoard: (boardId) => {
      if (!get().boards[boardId]) return;
      set({ currentBoardId: boardId, filters: EMPTY_FILTERS, searchQuery: "" });
      get().saveToStorage();
    },

    // ===== タスク操作 =====
    addTask: (columnId, title, showToast = true) => {
      const id = uuidv4();
      const added = updateCurrentBoard((board, now) => ({
        tasks: {
          ...board.tasks,
          [id]: {
            id,
            title,
            description: "",
            columnId,
            position: getNextPosition(board.tasks, columnId),
            priority: "medium",
            assigneeIds: [],
            tagIds: [],
            createdAt: now,
            updatedAt: now,
            sync: { version: 1, lastModifiedAt: now, syncStatus: "local" },
          },
        },
      }));
      if (!added) return "";
      if (showToast) toast({ title: "タスクを作成しました", description: title });
      return id;
    },

    duplicateTask: (taskId) => {
      const id = uuidv4();
      const suffix = " (コピー)";
      const added = updateCurrentBoard((board, now) => {
        const source = board.tasks[taskId];
        if (!source) return null;
        const copy: Task = {
          ...source,
          id,
          title: source.title.slice(0, INPUT_LIMITS.TASK_TITLE - suffix.length) + suffix,
          position: getNextPosition(board.tasks, source.columnId),
          recurrenceGenerated: undefined,
          subtasks: source.subtasks?.map((st) => ({ ...st, id: uuidv4() })),
          createdAt: now,
          updatedAt: now,
          sync: { version: 1, lastModifiedAt: now, syncStatus: "local" },
        };
        return { tasks: { ...board.tasks, [id]: copy } };
      });
      if (!added) return "";
      toast({ title: "タスクを複製しました", description: getTask(id)?.title });
      return id;
    },

    updateTask: (taskId, updates) => {
      patchTask(taskId, (task, board) => {
        const movesColumn = updates.columnId !== undefined && updates.columnId !== task.columnId;
        // 期限を変えたタスクは、改めて次回分を生成できるようにする
        const reschedules = "dueDate" in updates && updates.dueDate !== task.dueDate;
        return {
          ...(movesColumn && { position: getNextPosition(board.tasks, updates.columnId!) }),
          ...(reschedules && { recurrenceGenerated: undefined }),
          ...updates,
        };
      });
    },

    deleteTask: (taskId, showToast = true) => {
      const task = getTask(taskId);
      if (!task) return;
      updateCurrentBoard((board) => ({ tasks: omit(board.tasks, taskId) }));
      if (showToast) toast({ title: "タスクを削除しました", description: task.title });
    },

    moveTask: (taskId, targetColumnId, newPosition) => {
      updateCurrentBoard((board, now) => {
        const task = board.tasks[taskId];
        if (!task) return null;

        const ordered = getColumnTasks(board.tasks, targetColumnId).filter(
          (t) => t.id !== taskId
        );
        const index = Math.max(0, Math.min(newPosition, ordered.length));
        if (task.columnId === targetColumnId) {
          const currentIndex = getColumnTasks(board.tasks, targetColumnId).indexOf(task);
          if (currentIndex === index) return null;
        }
        ordered.splice(index, 0, task);

        const tasks = { ...board.tasks };
        ordered.forEach((t, position) => {
          if (t.id === taskId) {
            tasks[t.id] = touchTask(t, { columnId: targetColumnId, position }, now);
          } else if (t.position !== position) {
            tasks[t.id] = { ...t, position };
          }
        });
        return { tasks };
      });
    },

    // ===== 論理削除操作 =====
    archiveTask: (taskId) => {
      const boardId = get().currentBoardId;
      const done = patchTask(taskId, (_task, _board, now) => ({
        status: "archived",
        archivedAt: now,
      }));
      if (!done) return;
      showUndoToast("タスクをアーカイブしました", getTask(taskId)?.title ?? "", () =>
        undoRemoval(boardId, [taskId])
      );
    },

    archiveColumnTasks: (columnId) => {
      const boardId = get().currentBoardId;
      let archived: Task[] = [];
      let columnTitle = "";
      updateCurrentBoard((board, now) => {
        archived = getColumnTasks(board.tasks, columnId);
        columnTitle = board.columns[columnId]?.title ?? "";
        if (archived.length === 0) return null;
        const tasks = { ...board.tasks };
        archived.forEach((t) => {
          tasks[t.id] = touchTask(t, { status: "archived", archivedAt: now }, now);
        });
        return { tasks };
      });
      if (archived.length === 0) return;
      showUndoToast(
        `${archived.length}件のタスクをアーカイブしました`,
        columnTitle,
        () => undoRemoval(boardId, archived.map((t) => t.id))
      );
    },

    softDeleteTask: (taskId) => {
      const boardId = get().currentBoardId;
      const done = patchTask(taskId, (_task, _board, now) => ({
        status: "deleted",
        deletedAt: now,
      }));
      if (!done) return;
      showUndoToast(
        "タスクをゴミ箱に移動しました",
        `${getTask(taskId)?.title ?? ""}（${TRASH_RETENTION_DAYS}日後に自動削除されます）`,
        () => undoRemoval(boardId, [taskId])
      );
    },

    restoreTask: (taskId) => {
      const done = patchTask(taskId, (task, board) => {
        // 元の列がなくなっている場合は先頭の列に戻す
        const columnId = board.columns[task.columnId] ? task.columnId : board.columnOrder[0];
        return {
          status: "active",
          deletedAt: undefined,
          archivedAt: undefined,
          columnId,
          position: getNextPosition(board.tasks, columnId),
        };
      });
      if (done) {
        toast({ title: "タスクを復元しました", description: getTask(taskId)?.title });
      }
    },

    permanentDeleteTask: (taskId) => {
      const task = getTask(taskId);
      if (!task) return;
      updateCurrentBoard((board) => ({ tasks: omit(board.tasks, taskId) }));
      toast({ title: "タスクを完全に削除しました", description: task.title });
    },

    emptyTrash: () => {
      let count = 0;
      updateCurrentBoard((board) => {
        const remaining = Object.values(board.tasks).filter((t) => t.status !== "deleted");
        count = Object.keys(board.tasks).length - remaining.length;
        return count > 0 ? { tasks: Object.fromEntries(remaining.map((t) => [t.id, t])) } : null;
      });
      if (count > 0) {
        toast({
          title: "ゴミ箱を空にしました",
          description: `${count}件のタスクを完全に削除しました`,
        });
      }
    },

    // ===== サブタスク操作 =====
    addSubtask: (taskId, title) => {
      patchTask(taskId, (task) => ({
        subtasks: [...(task.subtasks ?? []), { id: uuidv4(), title, completed: false }],
      }));
    },

    toggleSubtask: (taskId, subtaskId) => {
      patchTask(taskId, (task) => ({
        subtasks: task.subtasks?.map((st) =>
          st.id === subtaskId ? { ...st, completed: !st.completed } : st
        ),
      }));
    },

    deleteSubtask: (taskId, subtaskId) => {
      patchTask(taskId, (task) => ({
        subtasks: task.subtasks?.filter((st) => st.id !== subtaskId),
      }));
    },

    updateSubtask: (taskId, subtaskId, updates) => {
      patchTask(taskId, (task) => ({
        subtasks: task.subtasks?.map((st) => (st.id === subtaskId ? { ...st, ...updates } : st)),
      }));
    },

    // ===== 列操作 =====
    addColumn: (title, color) => {
      updateCurrentBoard((board) => {
        const column: Column = {
          id: uuidv4(),
          title,
          color,
          position: board.columnOrder.length,
          isDefault: false,
        };
        return {
          columns: { ...board.columns, [column.id]: column },
          columnOrder: [...board.columnOrder, column.id],
        };
      });
    },

    updateColumn: (columnId, updates) => {
      updateCurrentBoard((board) => {
        const column = board.columns[columnId];
        return (
          column && { columns: { ...board.columns, [columnId]: { ...column, ...updates } } }
        );
      });
    },

    deleteColumn: (columnId) => {
      updateCurrentBoard((board) => {
        // 列がなくなるとタスクを置けなくなる
        if (!board.columns[columnId] || board.columnOrder.length <= 1) return null;
        return {
          columns: omit(board.columns, columnId),
          columnOrder: board.columnOrder.filter((id) => id !== columnId),
          tasks: Object.fromEntries(
            Object.entries(board.tasks).filter(([, t]) => t.columnId !== columnId)
          ),
        };
      });
    },

    reorderColumns: (newOrder) => {
      updateCurrentBoard(() => ({ columnOrder: newOrder }));
    },

    // ===== メンバー操作 =====
    addMember: (name, color) => {
      const member: Member = { id: uuidv4(), name, color, isActive: true };
      set((state) => ({ members: { ...state.members, [member.id]: member } }));
      get().saveToStorage();
    },

    updateMember: (memberId, updates) => {
      const member = get().members[memberId];
      if (!member) return;
      set((state) => ({
        members: { ...state.members, [memberId]: { ...member, ...updates } },
        // 無効化したメンバーはフィルターの選択肢から消えるため、選択も外す
        filters:
          updates.isActive === false
            ? {
                ...state.filters,
                assigneeIds: state.filters.assigneeIds.filter((id) => id !== memberId),
              }
            : state.filters,
      }));
      get().saveToStorage();
    },

    deleteMember: (memberId) => {
      set((state) => ({
        members: omit(state.members, memberId),
        currentUserId: state.currentUserId === memberId ? undefined : state.currentUserId,
        filters: {
          ...state.filters,
          assigneeIds: state.filters.assigneeIds.filter((id) => id !== memberId),
        },
        // 全ボードのタスクから担当者を外す
        boards: Object.fromEntries(
          Object.entries(state.boards).map(([boardId, board]) => [
            boardId,
            {
              ...board,
              tasks: Object.fromEntries(
                Object.entries(board.tasks).map(([id, task]) => [
                  id,
                  task.assigneeIds.includes(memberId)
                    ? { ...task, assigneeIds: task.assigneeIds.filter((a) => a !== memberId) }
                    : task,
                ])
              ),
            },
          ])
        ),
      }));
      get().saveToStorage();
    },

    // ===== 通知設定 =====
    updateNotificationSettings: (updates) => {
      set((state) => ({
        notificationSettings: { ...state.notificationSettings, ...updates },
      }));
      get().saveToStorage();
    },

    // ===== タグ操作 =====
    addTag: (name, color) => {
      const tag: Tag = { id: uuidv4(), name, color };
      updateCurrentBoard((board) => ({ tags: { ...board.tags, [tag.id]: tag } }));
    },

    updateTag: (tagId, updates) => {
      updateCurrentBoard((board) => {
        const tag = board.tags[tagId];
        return tag && { tags: { ...board.tags, [tagId]: { ...tag, ...updates } } };
      });
    },

    deleteTag: (tagId) => {
      set((state) => ({
        filters: {
          ...state.filters,
          tagIds: state.filters.tagIds.filter((id) => id !== tagId),
        },
      }));
      updateCurrentBoard((board) => ({
        tags: omit(board.tags, tagId),
        tasks: Object.fromEntries(
          Object.entries(board.tasks).map(([id, task]) => [
            id,
            task.tagIds.includes(tagId)
              ? { ...task, tagIds: task.tagIds.filter((t) => t !== tagId) }
              : task,
          ])
        ),
      }));
    },

    // ===== フィルター・検索 =====
    setFilters: (filters) => {
      set((state) => ({ filters: { ...state.filters, ...filters } }));
    },

    clearFilters: () => {
      set({ filters: EMPTY_FILTERS });
    },

    getFilteredTasks: () => {
      const { boards, currentBoardId, filters, searchQuery } = get();
      return filterTasks(boards[currentBoardId]?.tasks ?? {}, filters, searchQuery);
    },

    hasActiveFilters: () => selectIsFiltering(get()),

    setSearchQuery: (query) => {
      set({ searchQuery: query });
    },

    // ===== 定期処理 =====
    generateRecurringTasks: () => {
      const now = new Date();
      const generated: Task[] = [];
      updateAllBoards((board) => {
        const result = generateNextTasks(board, now);
        if (result) generated.push(...result.generated);
        return result && result.tasks;
      });
      if (generated.length > 0) {
        toast({
          title: "繰り返しタスクを生成しました",
          description: `${generated.length}件のタスクを追加しました`,
        });
      }
      return generated;
    },

    cleanupExpiredTasks: () => {
      const expiresBefore = Date.now() - TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;
      const isExpired = (task: Task) =>
        task.status === "deleted" &&
        !!task.deletedAt &&
        new Date(task.deletedAt).getTime() < expiresBefore;

      let count = 0;
      updateAllBoards((board) => {
        const tasks = Object.values(board.tasks);
        const remaining = tasks.filter((t) => !isExpired(t));
        if (remaining.length === tasks.length) return null;
        count += tasks.length - remaining.length;
        return Object.fromEntries(remaining.map((t) => [t.id, t]));
      });
      return count;
    },

    // ===== データ読み込み・保存 =====
    loadFromStorage: async () => {
      set({ storageStatus: "loading", storageError: null });
      try {
        const loaded = await storage.load();
        set({
          ...(loaded && parseAppState(loaded.data)),
          storageStatus: "ready",
        });
        if (loaded?.recoveredFromBackup) {
          toast({
            title: "バックアップから復旧しました",
            description:
              "前回のデータが壊れていたため、1つ前の保存内容を読み込みました。直前の変更を確認してください。",
            variant: "destructive",
            duration: 30000,
          });
        }
      } catch (error) {
        console.error("データの読み込みに失敗しました:", error);
        set({ storageStatus: "error", storageError: errorMessage(error) });
      }
    },

    saveToStorage: () => {
      const state = get();
      if (state.storageStatus === "loading" || state.storageStatus === "error") return;

      storage.save(JSON.stringify(toPersisted(state))).catch((error) => {
        console.error("データの保存に失敗しました:", error);
        toast({
          title: "データを保存できませんでした",
          description:
            "このまま終了すると変更が失われます。「管理」→「データ保存設定」からエクスポートして、空き容量を確認してください。",
          variant: "destructive",
          duration: 30000,
        });
      });
    },

    exportData: () => JSON.stringify(toPersisted(get()), null, 2),

    importData: async (json) => {
      const imported = parseAppState(json);
      // 保存できることを確認してから画面に反映する
      await storage.save(JSON.stringify(imported));
      set({
        ...imported,
        filters: EMPTY_FILTERS,
        searchQuery: "",
        storageStatus: "ready",
        storageError: null,
      });
    },

    syncFromOtherTab: (json) => {
      try {
        const incoming = parseAppState(json);
        const { currentBoardId } = get();
        set({
          ...incoming,
          currentBoardId: incoming.boards[currentBoardId]
            ? currentBoardId
            : incoming.currentBoardId,
        });
      } catch (error) {
        console.error("別タブの変更を取り込めませんでした:", error);
      }
    },

    resetStorage: async () => {
      await storage.quarantine();
      set({ ...createInitialState(), storageStatus: "ready" });
    },
  };
});

// デフォルト値（参照の安定性のため）
const EMPTY_OBJECT = {};
const EMPTY_ARRAY: string[] = [];

// セレクターヘルパー（現在のボードのデータにアクセスするため）
export const selectCurrentBoard = (state: BoardStoreState): Board | undefined =>
  state.boards[state.currentBoardId];

export const selectTasks = (state: BoardStoreState): { [key: string]: Task } =>
  selectCurrentBoard(state)?.tasks ?? EMPTY_OBJECT;

export const selectColumns = (state: BoardStoreState): { [key: string]: Column } =>
  selectCurrentBoard(state)?.columns ?? EMPTY_OBJECT;

export const selectColumnOrder = (state: BoardStoreState): string[] =>
  selectCurrentBoard(state)?.columnOrder ?? EMPTY_ARRAY;

export const selectTags = (state: BoardStoreState): { [key: string]: Tag } =>
  selectCurrentBoard(state)?.tags ?? EMPTY_OBJECT;

/** 検索・フィルターで絞り込み中か */
export const selectIsFiltering = (state: BoardStoreState): boolean =>
  countActiveFilters(state.filters) > 0 || state.searchQuery.trim() !== "";

// ゴミ箱内のタスク数を取得（削除済み + アーカイブ済み）
export const selectTrashCount = (state: BoardStoreState): number =>
  Object.values(selectTasks(state)).filter((task) => !isActiveTask(task)).length;
