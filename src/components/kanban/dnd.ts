import {
  Announcements,
  closestCenter,
  closestCorners,
  CollisionDetection,
  ScreenReaderInstructions,
  UniqueIdentifier,
  pointerWithin,
} from "@dnd-kit/core";
import { Column, Task } from "@/types";
import { getColumnTasks } from "@/utils/task";

interface ItemMap<T> {
  [key: string]: T;
}

/**
 * ポインターの下にあるカードを優先して判定する。
 * カードの隙間では最も近いカード、最後のカードより下では列（＝末尾）を返す。
 */
export const detectKanbanCollision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  // キーボード操作中、または列の外にいるとき
  if (hits.length === 0 || !args.pointerCoordinates) return closestCorners(args);

  const containerIdOf = (id: UniqueIdentifier) =>
    args.droppableContainers.find((c) => c.id === id)?.data.current?.sortable?.containerId;

  const cardHit = hits.find((hit) => containerIdOf(hit.id) !== undefined);
  if (cardHit) return [cardHit];

  const columnHit = hits[0];
  const cards = args.droppableContainers.filter(
    (c) => c.data.current?.sortable?.containerId === columnHit.id
  );
  const lastBottom = Math.max(
    ...cards.map((c) => args.droppableRects.get(c.id)?.bottom ?? -Infinity)
  );
  if (args.pointerCoordinates.y > lastBottom) return [columnHit];
  return closestCenter({ ...args, droppableContainers: cards });
};

/**
 * ドロップ先の列と、その列の中での位置を求める。
 * 絞り込みで隠れているタスクも数えるため、表示中のリストではなく全タスクから計算する。
 */
export const resolveDropTarget = (
  tasks: ItemMap<Task>,
  columns: ItemMap<Column>,
  activeId: string,
  overId: string
): { columnId: string; position: number } | null => {
  if (columns[overId]) {
    return { columnId: overId, position: getColumnTasks(tasks, overId).length };
  }
  const overTask = tasks[overId];
  if (!overTask || activeId === overId) return null;
  return {
    columnId: overTask.columnId,
    position: getColumnTasks(tasks, overTask.columnId).indexOf(overTask),
  };
};

export const screenReaderInstructions: ScreenReaderInstructions = {
  draggable:
    "Enterキーで編集、スペースキーで持ち上げます。持ち上げたら矢印キーで移動し、スペースキーで確定、Escapeキーで取り消します。",
};

/** スクリーンリーダー向けに、ドラッグの状況をタスク名と列名で読み上げる */
export const createAnnouncements = (
  tasks: ItemMap<Task>,
  columns: ItemMap<Column>
): Announcements => {
  const nameOf = (id: UniqueIdentifier) => tasks[id]?.title ?? "タスク";
  const placeOf = (id: UniqueIdentifier) =>
    columns[id]
      ? `「${columns[id].title}」列`
      : `「${columns[tasks[id]?.columnId]?.title ?? ""}」列の「${nameOf(id)}」の位置`;

  return {
    onDragStart: ({ active }) => `「${nameOf(active.id)}」を持ち上げました`,
    onDragOver: ({ over }) =>
      over ? `${placeOf(over.id)}に移動しています` : "移動できない場所です",
    onDragEnd: ({ active, over }) =>
      over
        ? `「${nameOf(active.id)}」を${placeOf(over.id)}に置きました`
        : `「${nameOf(active.id)}」を元の位置に戻しました`,
    onDragCancel: ({ active }) => `「${nameOf(active.id)}」の移動を取り消しました`,
  };
};
