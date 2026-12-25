import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { checkDueDateNotifications, useDueDateNotifications } from "./useDueDateNotifications";
import {
  notifyDueToday,
  notifyDueTomorrow,
  notifyOverdue,
  requestNotificationPermission,
} from "@/services/notification/notificationService";
import { DEFAULT_NOTIFICATION_SETTINGS, type Task } from "@/types";
import { createMockBoard, createMockTask, resetStore } from "@/test-utils/mockStore";

vi.mock("@/services/notification/notificationService", () => ({
  requestNotificationPermission: vi.fn().mockResolvedValue(true),
  notifyDueTomorrow: vi.fn().mockResolvedValue(undefined),
  notifyDueToday: vi.fn().mockResolvedValue(undefined),
  notifyOverdue: vi.fn().mockResolvedValue(undefined),
}));

const settings = {
  ...DEFAULT_NOTIFICATION_SETTINGS,
  deadlineNotificationHour: 9,
  deadlineNotificationMinute: 30,
};
const at = (hour: number, minute = 0) => new Date(2026, 1, 2, hour, minute);

const check = async (tasks: Task[], now = at(10), overrides = {}) => {
  vi.setSystemTime(now);
  const boards = {
    b: createMockBoard({ tasks: Object.fromEntries(tasks.map((t) => [t.id, t])) }),
  };
  const done = checkDueDateNotifications(boards, { ...settings, ...overrides }, now);
  await vi.advanceTimersByTimeAsync(10_000);
  await done;
};
const task = (id: string, dueDate: string, overrides: Partial<Task> = {}) =>
  createMockTask({ id, title: id, dueDate, ...overrides });
const idsOf = (mock: typeof notifyDueToday) =>
  vi.mocked(mock).mock.calls.map(([tasks]) => tasks.map((t) => t.id));

describe("checkDueDateNotifications", () => {
  const saved = new Map<string, string>();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    saved.clear();
    vi.mocked(localStorage.getItem).mockImplementation((key) => saved.get(key) ?? null);
    vi.mocked(localStorage.setItem).mockImplementation((key, value) => void saved.set(key, value));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.mocked(localStorage.getItem).mockReset();
    vi.mocked(localStorage.setItem).mockReset();
  });

  it("明日・今日・期限切れに分けて通知する", async () => {
    await check([task("明日", "2026-02-03"), task("今日", "2026-02-02"), task("昨日", "2026-02-01")]);
    expect(idsOf(notifyDueTomorrow)).toEqual([["明日"]]);
    expect(idsOf(notifyDueToday)).toEqual([["今日"]]);
    expect(idsOf(notifyOverdue)).toEqual([["昨日"]]);
  });

  it("優先度の高い順に並べる", async () => {
    await check([
      task("低", "2026-02-02", { priority: "low" }),
      task("緊急", "2026-02-02", { priority: "urgent" }),
      task("中", "2026-02-02", { priority: "medium" }),
    ]);
    expect(idsOf(notifyDueToday)).toEqual([["緊急", "中", "低"]]);
  });

  it("完了済み・ゴミ箱・アーカイブのタスクは通知しない", async () => {
    await check([
      task("完了", "2026-02-02", { columnId: "done" }),
      task("削除", "2026-02-02", { status: "deleted" }),
      task("保管", "2026-02-02", { status: "archived" }),
    ]);
    expect(notifyDueToday).not.toHaveBeenCalled();
  });

  it("設定時刻（分まで）になるまで通知せず、過ぎていればその日のうちに通知する", async () => {
    const tasks = [task("今日", "2026-02-02")];
    await check(tasks, at(9, 29));
    expect(notifyDueToday).not.toHaveBeenCalled();
    await check(tasks, at(15));
    expect(notifyDueToday).toHaveBeenCalledTimes(1);
  });

  it("同じ日には1回だけ通知する", async () => {
    const tasks = [task("今日", "2026-02-02")];
    await check(tasks, at(10));
    await check(tasks, at(11));
    expect(notifyDueToday).toHaveBeenCalledTimes(1);
  });

  it("期限通知がオフなら通知しない", async () => {
    await check([task("今日", "2026-02-02")], at(10), { deadlineNotificationsEnabled: false });
    expect(notifyDueToday).not.toHaveBeenCalled();
  });
});

describe("useDueDateNotifications", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetStore();
  });

  it("データの読み込みが終わってから権限を求める", () => {
    const { rerender } = renderHook(({ ready }) => useDueDateNotifications(ready), {
      initialProps: { ready: false },
    });
    expect(requestNotificationPermission).not.toHaveBeenCalled();
    rerender({ ready: true });
    expect(requestNotificationPermission).toHaveBeenCalledTimes(1);
  });
});
