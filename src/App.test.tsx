import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { useBoardStore, selectTasks } from "@/stores/useBoardStore";
import { storage } from "@/services/storage/storage";
import { createMockBoard, createMockTask } from "@/test-utils/mockStore";

vi.mock("@/services/storage/storage", () => ({
  LOCAL_STORAGE_KEY: "kanbanBoardState",
  storage: {
    save: vi.fn(),
    load: vi.fn(),
    loadRaw: vi.fn(),
    quarantine: vi.fn(),
    getDataPath: vi.fn(),
  },
}));
vi.mock("@/services/notification/notificationService", () => ({
  requestNotificationPermission: vi.fn().mockResolvedValue(false),
  notifyRecurringTaskGenerated: vi.fn(),
  notifyDueTomorrow: vi.fn(),
  notifyDueToday: vi.fn(),
  notifyOverdue: vi.fn(),
  sendTestNotification: vi.fn(),
}));

const initialState = useBoardStore.getInitialState();

describe("App", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useBoardStore.setState(initialState, true);
    vi.mocked(storage.save).mockResolvedValue(undefined);
    vi.mocked(storage.quarantine).mockResolvedValue(undefined);
    window.matchMedia = vi.fn().mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
  });

  it("保存データを1回だけ読み込んで表示する", async () => {
    const board = createMockBoard({
      id: "b",
      tasks: { t: createMockTask({ id: "t", title: "保存済みタスク" }) },
    });
    vi.mocked(storage.load).mockResolvedValue({
      data: JSON.stringify({ boards: { b: board } }),
      recoveredFromBackup: false,
    });
    render(
      <StrictMode>
        <App />
      </StrictMode>
    );
    expect(screen.getByRole("status")).toHaveTextContent("読み込み中");
    expect(await screen.findByText("保存済みタスク")).toBeInTheDocument();
    expect(storage.load).toHaveBeenCalledTimes(1);
  });

  it("読み込めないときは復旧画面を出し、確認してから初期化する", async () => {
    vi.mocked(storage.load).mockResolvedValue({ data: "壊れたデータ", recoveredFromBackup: false });
    render(<App />);
    expect(await screen.findByText("保存データを読み込めませんでした")).toBeInTheDocument();
    expect(storage.save).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "初期状態で始める…" }));
    expect(storage.quarantine).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "初期状態で始める" }));
    expect(await screen.findByRole("heading", { name: "未着手" })).toBeInTheDocument();
    expect(storage.quarantine).toHaveBeenCalledTimes(1);
  });

  it("列の＋ボタンで、その列にタスクを作る", async () => {
    vi.mocked(storage.load).mockResolvedValue(null);
    render(<App />);
    await userEvent.click(await screen.findByRole("button", { name: "「進行中」にタスクを追加" }));
    const dialog = screen.getByRole("dialog", { name: "タスクを作成" });
    // 仮のタイトルは選択済みなので、そのまま打てば置き換わる
    await userEvent.keyboard("対応中の件");
    await userEvent.click(within(dialog).getByRole("button", { name: "保存" }));
    expect(Object.values(selectTasks(useBoardStore.getState()))).toEqual([
      expect.objectContaining({ title: "対応中の件", columnId: "inProgress" }),
    ]);
  });
});
