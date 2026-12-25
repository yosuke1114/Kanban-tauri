import { describe, expect, it } from "vitest";
import { InvalidAppStateError, parseAppState } from "./appState";

const parse = (value: unknown) => parseAppState(JSON.stringify(value));
const boardWith = (tasks: Record<string, unknown>, extra = {}) => ({
  boards: {
    b1: {
      name: "ボード",
      columns: { a: { title: "列A", color: "#112233" }, b: { title: "列B" } },
      columnOrder: ["a", "b"],
      tasks,
      ...extra,
    },
  },
});
const parseTask = (task: unknown) => parse(boardWith({ t1: task })).boards.b1.tasks.t1;

describe("parseAppState", () => {
  it.each([
    ["JSONでない", "{broken"],
    ["配列", "[]"],
    ["無関係なJSON", '{"name":"x"}'],
    ["ボードが空", '{"boards":{}}'],
  ])("%s場合は拒否する", (_name, json) => {
    expect(() => parseAppState(json)).toThrow(InvalidAppStateError);
  });

  it("書き出したデータをもう一度読み込んでも変わらない", () => {
    const first = parse(boardWith({ t1: { title: "タスク", columnId: "b", dueDate: "2026-01-02" } }));
    expect(parseAppState(JSON.stringify(first))).toEqual(JSON.parse(JSON.stringify(first)));
  });

  it("欠けた項目を既定値で補う", () => {
    expect(parseTask({})).toMatchObject({
      title: "（無題）",
      priority: "medium",
      assigneeIds: [],
      tagIds: [],
      status: "active",
    });
  });

  it("存在しない列のタスクは先頭の列に入れる", () => {
    expect(parseTask({ columnId: "missing" }).columnId).toBe("a");
    expect(parseTask({ columnId: "constructor" }).columnId).toBe("a");
  });

  it("不正な日付は期限なしとして扱う", () => {
    expect(parseTask({ dueDate: "2026-02-31" }).dueDate).toBeUndefined();
    expect(parseTask({ dueDate: "あした" }).dueDate).toBeUndefined();
    expect(parseTask({ dueDate: 123 }).dueDate).toBeUndefined();
  });

  it("極端な繰り返し間隔を上限に丸める", () => {
    expect(parseTask({ recurrence: { type: "daily", interval: 1e300 } }).recurrence?.interval).toBe(
      365
    );
    expect(parseTask({ recurrence: { type: "hourly", interval: 1 } }).recurrence).toBeUndefined();
  });

  it("CSSに注入できる色を受け付けない", () => {
    const state = parse(
      boardWith({}, { tags: { x: { name: "タグ", color: "url(https://example.com/a.png)" } } })
    );
    expect(state.boards.b1.tags.x.color).toBe("#94a3b8");
  });

  it("プロトタイプを汚染するキーを無視する", () => {
    const state = parseAppState(
      '{"boards":{"__proto__":{"name":"x","polluted":true},"b1":{"name":"ok"}}}'
    );
    expect(Object.keys(state.boards)).toEqual(["b1"]);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("並び順から漏れたボードと、存在しない選択ボードを補正する", () => {
    const state = parse({
      ...boardWith({}),
      boardOrder: ["ghost"],
      currentBoardId: "ghost",
    });
    expect(state.boardOrder).toEqual(["b1"]);
    expect(state.currentBoardId).toBe("b1");
  });

  it("旧形式（単一ボード）を読み込む", () => {
    const state = parse({
      tasks: { t: { title: "旧タスク", columnId: "todo" } },
      columns: { todo: { title: "未着手" } },
      columnOrder: ["todo"],
    });
    expect(state.boards.default.tasks.t.title).toBe("旧タスク");
  });
});
