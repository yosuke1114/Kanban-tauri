import { beforeEach, describe, expect, it, vi } from "vitest";
import { useBoardStore } from "./useBoardStore";
import { storage } from "@/services/storage/storage";
import { toast } from "@/hooks/use-toast";
import { createMockBoard, createMockTask, resetStore } from "@/test-utils/mockStore";
import type { Task } from "@/types";

vi.mock("@/services/storage/storage", () => ({
  storage: { save: vi.fn(), load: vi.fn(), quarantine: vi.fn() },
}));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));

const store = () => useBoardStore.getState();
const tasks = () => store().boards[store().currentBoardId].tasks;
const titles = (columnId: string) =>
  Object.values(tasks())
    .filter((t) => t.columnId === columnId && t.status !== "archived" && t.status !== "deleted")
    .sort((a, b) => a.position - b.position)
    .map((t) => t.title);
const withTasks = (...list: Partial<Task>[]) =>
  resetStore({
    tasks: Object.fromEntries(
      list.map((t, position) => {
        const task = createMockTask({ position, title: t.id, ...t });
        return [task.id, task];
      })
    ),
  });
const undoLastToast = () => {
  const { action } = vi.mocked(toast).mock.lastCall![0];
  (action as unknown as { props: { onClick: () => void } }).props.onClick();
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(storage.save).mockResolvedValue(undefined);
  resetStore();
  useBoardStore.setState({
    storageStatus: "ready",
    storageError: null,
    filters: { tagIds: [], assigneeIds: [], priorities: [] },
    searchQuery: "",
  });
});

describe("読み込みと保存", () => {
  it("読み込みに失敗したら、操作しても既存データを上書きしない", async () => {
    vi.mocked(storage.load).mockRejectedValue(new Error("壊れています"));
    await store().loadFromStorage();
    expect(store()).toMatchObject({ storageStatus: "error", storageError: "壊れています" });
    store().addTask("todo", "タスク");
    expect(storage.save).not.toHaveBeenCalled();
  });

  it("壊れた内容も読み込みエラーとして扱う", async () => {
    vi.mocked(storage.load).mockResolvedValue({ data: "{}", recoveredFromBackup: false });
    await store().loadFromStorage();
    expect(store().storageStatus).toBe("error");
  });

  it("バックアップから復旧したことを知らせる", async () => {
    vi.mocked(storage.load).mockResolvedValue({
      data: store().exportData(),
      recoveredFromBackup: true,
    });
    await store().loadFromStorage();
    expect(store().storageStatus).toBe("ready");
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "バックアップから復旧しました" })
    );
  });

  it("保存に失敗したら知らせる", async () => {
    vi.mocked(storage.save).mockRejectedValue(new Error("容量不足"));
    store().addTask("todo", "タスク", false);
    await vi.waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: "データを保存できませんでした" })
      )
    );
  });
});

describe("インポート", () => {
  it("書き出したデータを読み込める", async () => {
    store().addTask("todo", "残すタスク");
    const json = store().exportData();
    resetStore();
    await store().importData(json);
    expect(titles("todo")).toEqual(["残すタスク"]);
  });

  it("不正なデータや保存の失敗では、現在のデータを変えない", async () => {
    store().addTask("todo", "元のタスク");
    await expect(store().importData("{}")).rejects.toThrow();
    vi.mocked(storage.save).mockRejectedValueOnce(new Error("容量不足"));
    const other = JSON.stringify({ boards: { x: createMockBoard({ id: "x" }) } });
    await expect(store().importData(other)).rejects.toThrow("容量不足");
    expect(titles("todo")).toEqual(["元のタスク"]);
  });
});

describe("タスクの移動", () => {
  beforeEach(() => withTasks({ id: "A" }, { id: "B" }, { id: "C" }));

  it("下にも上にも指定した位置へ動かす", () => {
    store().moveTask("A", "todo", 2);
    expect(titles("todo")).toEqual(["B", "C", "A"]);
    store().moveTask("A", "todo", 0);
    expect(titles("todo")).toEqual(["A", "B", "C"]);
  });

  it("アーカイブ済みのタスクは位置に数えない", () => {
    withTasks({ id: "隠", status: "archived" }, { id: "A" }, { id: "B" });
    store().moveTask("B", "todo", 0);
    expect(titles("todo")).toEqual(["B", "A"]);
  });

  it("位置が変わらなければ保存しない", () => {
    store().moveTask("B", "todo", 1);
    expect(storage.save).not.toHaveBeenCalled();
  });
});

describe("元に戻す", () => {
  it.each(["softDeleteTask", "archiveTask"] as const)("%s を取り消せる", (action) => {
    withTasks({ id: "A" }, { id: "B" });
    store()[action]("A");
    expect(titles("todo")).toEqual(["B"]);
    undoLastToast();
    expect(titles("todo")).toEqual(["A", "B"]);
  });

  it("一括アーカイブを、別のボードに切り替えた後でも取り消せる", () => {
    withTasks({ id: "A", columnId: "done" }, { id: "B", columnId: "done" });
    const boardId = store().currentBoardId;
    store().archiveColumnTasks("done");
    const undo = vi.mocked(toast).mock.lastCall!;
    store().addBoard("別のボード");
    (undo[0].action as unknown as { props: { onClick: () => void } }).props.onClick();
    store().switchBoard(boardId);
    expect(titles("done")).toEqual(["A", "B"]);
  });
});

describe("複製・復元・掃除", () => {
  it("複製は内容を引き継ぎ、サブタスクのIDは分ける", () => {
    withTasks({
      id: "A",
      priority: "high",
      dueDate: "2026-05-01",
      subtasks: [{ id: "s", title: "手順", completed: true }],
    });
    const copyId = store().duplicateTask("A");
    const copy = tasks()[copyId];
    expect(copy).toMatchObject({ title: "A (コピー)", priority: "high", dueDate: "2026-05-01" });
    expect(copy.subtasks?.[0].id).not.toBe("s");
  });

  it("元の列がなくなったタスクは先頭の列に復元する", () => {
    withTasks({ id: "A", columnId: "消えた列", status: "deleted" });
    store().restoreTask("A");
    expect(titles("todo")).toEqual(["A"]);
  });

  it("表示していないボードのゴミ箱も期限で掃除する", () => {
    withTasks(
      { id: "古い", status: "deleted", deletedAt: "2020-01-01T00:00:00.000Z" },
      { id: "新しい", status: "deleted", deletedAt: new Date().toISOString() }
    );
    const boardId = store().currentBoardId;
    store().addBoard("別のボード");
    expect(store().cleanupExpiredTasks()).toBe(1);
    expect(Object.keys(store().boards[boardId].tasks)).toEqual(["新しい"]);
  });
});

describe("フィルター", () => {
  it("消したタグ・無効化したメンバーを選択から外す", () => {
    store().addTag("タグ", "#112233");
    store().addMember("田中", "#112233");
    const tagId = Object.keys(store().boards[store().currentBoardId].tags)[0];
    const memberId = Object.keys(store().members)[0];
    store().setFilters({ tagIds: [tagId], assigneeIds: [memberId] });
    store().deleteTag(tagId);
    store().updateMember(memberId, { isActive: false });
    expect(store().filters).toMatchObject({ tagIds: [], assigneeIds: [] });
  });

  it("全角と半角を区別せずに検索する", () => {
    withTasks({ id: "ＡＢＣ商事への見積" });
    store().setSearchQuery("abc");
    expect(store().getFilteredTasks()).toHaveLength(1);
  });
});

it("別タブの変更を取り込んでも、表示中のボードは変えない", () => {
  const mainId = store().currentBoardId;
  store().addBoard("別のボード");
  const other = JSON.parse(store().exportData());
  other.boards[mainId].name = "変更後";
  store().switchBoard(mainId);
  store().syncFromOtherTab(JSON.stringify(other));
  expect(store().currentBoardId).toBe(mainId);
  expect(store().boards[mainId].name).toBe("変更後");
});
