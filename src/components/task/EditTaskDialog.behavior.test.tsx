import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EditTaskDialog from "./EditTaskDialog";
import { useBoardStore, selectTasks } from "@/stores/useBoardStore";
import { addTaskToStore, createMockTask, resetStore } from "@/test-utils/mockStore";

const stored = () => selectTasks(useBoardStore.getState())["t"];
const onClose = vi.fn();
const open = (isNewTask = false, overrides = {}) => {
  const task = createMockTask({ id: "t", title: "元の題", ...overrides });
  addTaskToStore(task);
  return render(<EditTaskDialog task={task} open onClose={onClose} isNewTask={isNewTask} />);
};
const titleInput = () => screen.getByLabelText("タイトル");
const typeTitle = (value: string) => fireEvent.change(titleInput(), { target: { value } });

describe("EditTaskDialog の保存とキャンセル", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetStore();
  });

  it("開いた直後にタイトルへフォーカスする", () => {
    open();
    expect(titleInput()).toHaveFocus();
  });

  it("入力が止まったら自動保存する", () => {
    vi.useFakeTimers();
    try {
      open();
      typeTitle("新しい題");
      expect(stored().title).toBe("元の題");
      act(() => void vi.advanceTimersByTime(500));
      expect(stored().title).toBe("新しい題");
    } finally {
      vi.useRealTimers();
    }
  });

  it("自動保存の前にEscで閉じても変更を失わない", async () => {
    open();
    typeTitle("新しい題");
    await userEvent.keyboard("{Escape}");
    expect(stored().title).toBe("新しい題");
    expect(onClose).toHaveBeenCalled();
  });

  it("画面ごと消えても変更を失わない", () => {
    const { unmount } = open();
    typeTitle("新しい題");
    unmount();
    expect(stored().title).toBe("新しい題");
  });

  it("キャンセルすると、サブタスクも含めて開く前に戻す", async () => {
    open(false, { subtasks: [{ id: "s", title: "手順", completed: false }], position: 3 });
    typeTitle("新しい題");
    await userEvent.click(screen.getByRole("checkbox"));
    expect(stored().subtasks?.[0].completed).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "キャンセル" }));
    expect(stored()).toMatchObject({
      title: "元の題",
      position: 3,
      subtasks: [{ completed: false }],
    });
  });

  it("タイトルを空にしても、元のタイトルを残して他の変更を保存する", async () => {
    open();
    typeTitle("  ");
    fireEvent.change(screen.getByLabelText("説明"), { target: { value: "新しい説明" } });
    await userEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(screen.getByText("空白のみは入力できません")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.keyboard("{Escape}");
    expect(stored()).toMatchObject({ title: "元の題", description: "新しい説明" });
  });

  it("ダイアログを開いた後のサブタスクの変更を、保存で巻き戻さない", async () => {
    open(false, { subtasks: [{ id: "s", title: "手順", completed: false }] });
    await userEvent.click(screen.getByRole("checkbox"));
    typeTitle("新しい題");
    await userEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(stored().subtasks?.[0].completed).toBe(true);
  });

  it("追加ボタンを押し忘れたサブタスクも保存する", async () => {
    open();
    await userEvent.type(screen.getByTestId("new-subtask-input"), "忘れ物");
    await userEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(stored().subtasks?.map((s) => s.title)).toEqual(["忘れ物"]);
  });

  it("日本語変換を確定するEnterではサブタスクを追加しない", () => {
    open();
    const input = screen.getByTestId("new-subtask-input");
    fireEvent.change(input, { target: { value: "確認" } });
    fireEvent.keyDown(input, { key: "Enter", keyCode: 229 });
    expect(stored().subtasks).toBeUndefined();
    fireEvent.keyDown(input, { key: "Enter", keyCode: 13 });
    expect(stored().subtasks).toHaveLength(1);
  });

  describe("新規タスク", () => {
    it("何も入力せずに閉じたら残さない", async () => {
      open(true);
      await userEvent.keyboard("{Escape}");
      expect(stored()).toBeUndefined();
    });

    it("入力してから閉じたら残す", async () => {
      open(true);
      typeTitle("書きかけ");
      await userEvent.keyboard("{Escape}");
      expect(stored().title).toBe("書きかけ");
    });

    it("キャンセルしたら入力していても残さない", async () => {
      open(true);
      typeTitle("書きかけ");
      await userEvent.click(screen.getByRole("button", { name: "キャンセル" }));
      expect(stored()).toBeUndefined();
    });
  });
});
