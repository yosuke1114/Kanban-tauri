import { describe, expect, it } from "vitest";
import { resolveDropTarget } from "./dnd";
import { createMockBoard, createMockTask } from "@/test-utils/mockStore";

const { columns } = createMockBoard();
const tasks = Object.fromEntries(
  (
    [
      ["a", "todo", 0, "active"],
      ["hidden", "todo", 1, "archived"],
      ["b", "todo", 2, "active"],
      ["c", "done", 0, "active"],
    ] as const
  ).map(([id, columnId, position, status]) => [
    id,
    createMockTask({ id, columnId, position, status }),
  ])
);

describe("resolveDropTarget", () => {
  it("カードの上に置くと、そのカードの位置になる", () => {
    expect(resolveDropTarget(tasks, columns, "c", "b")).toEqual({ columnId: "todo", position: 1 });
  });
  it("列に置くと末尾になる", () => {
    expect(resolveDropTarget(tasks, columns, "c", "todo")).toEqual({
      columnId: "todo",
      position: 2,
    });
  });
  it("自分自身や不明な場所に置いたら何もしない", () => {
    expect(resolveDropTarget(tasks, columns, "a", "a")).toBeNull();
    expect(resolveDropTarget(tasks, columns, "a", "?")).toBeNull();
  });
});
