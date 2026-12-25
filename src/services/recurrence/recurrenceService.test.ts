import { describe, it, expect } from 'vitest';
import {
  calculateNextDueDate,
  isRecurrenceEnded,
  getRecurrenceDescription,
  calculateUpcomingDueDate,
  generateNextTasks,
} from './recurrenceService';
import type { Task } from '@/types';
import { createMockBoard, createMockTask } from '@/test-utils/mockStore';
import { RecurrenceRule } from '@/types';

describe('recurrenceService', () => {
  describe('calculateNextDueDate', () => {
    it('daily: 1日後の日付を計算する', () => {
      const currentDueDate = '2024-01-01T00:00:00.000Z';
      const recurrence: RecurrenceRule = {
        type: 'daily',
        interval: 1,
      };

      const result = calculateNextDueDate(currentDueDate, recurrence);
      const expected = new Date('2024-01-02T00:00:00.000Z').toISOString();

      expect(result).toBe(expected);
    });

    it('daily: 3日ごとの日付を計算する', () => {
      const currentDueDate = '2024-01-01T00:00:00.000Z';
      const recurrence: RecurrenceRule = {
        type: 'daily',
        interval: 3,
      };

      const result = calculateNextDueDate(currentDueDate, recurrence);
      const expected = new Date('2024-01-04T00:00:00.000Z').toISOString();

      expect(result).toBe(expected);
    });

    it('weekly: 1週間後の日付を計算する', () => {
      const currentDueDate = '2024-01-01T00:00:00.000Z';
      const recurrence: RecurrenceRule = {
        type: 'weekly',
        interval: 1,
      };

      const result = calculateNextDueDate(currentDueDate, recurrence);
      const expected = new Date('2024-01-08T00:00:00.000Z').toISOString();

      expect(result).toBe(expected);
    });

    it('weekly: 2週間ごとの日付を計算する', () => {
      const currentDueDate = '2024-01-01T00:00:00.000Z';
      const recurrence: RecurrenceRule = {
        type: 'weekly',
        interval: 2,
      };

      const result = calculateNextDueDate(currentDueDate, recurrence);
      const expected = new Date('2024-01-15T00:00:00.000Z').toISOString();

      expect(result).toBe(expected);
    });

    it('monthly: 1ヶ月後の日付を計算する', () => {
      const currentDueDate = '2024-01-01T00:00:00.000Z';
      const recurrence: RecurrenceRule = {
        type: 'monthly',
        interval: 1,
      };

      const result = calculateNextDueDate(currentDueDate, recurrence);
      const expected = new Date('2024-02-01T00:00:00.000Z').toISOString();

      expect(result).toBe(expected);
    });

    it('monthly: 3ヶ月ごとの日付を計算する', () => {
      const currentDueDate = '2024-01-01T00:00:00.000Z';
      const recurrence: RecurrenceRule = {
        type: 'monthly',
        interval: 3,
      };

      const result = calculateNextDueDate(currentDueDate, recurrence);
      const expected = new Date('2024-04-01T00:00:00.000Z').toISOString();

      expect(result).toBe(expected);
    });
  });

  describe('isRecurrenceEnded', () => {
    it('endDateがない場合はfalseを返す', () => {
      const nextDueDate = '2024-12-31T00:00:00.000Z';
      const recurrence: RecurrenceRule = {
        type: 'daily',
        interval: 1,
      };

      const result = isRecurrenceEnded(nextDueDate, recurrence);

      expect(result).toBe(false);
    });

    it('次の期限が終了日より前の場合はfalseを返す', () => {
      const nextDueDate = '2024-06-01T00:00:00.000Z';
      const recurrence: RecurrenceRule = {
        type: 'daily',
        interval: 1,
        endDate: '2024-12-31',
      };

      const result = isRecurrenceEnded(nextDueDate, recurrence);

      expect(result).toBe(false);
    });

    it('次の期限が終了日と同じ場合はfalseを返す', () => {
      const nextDueDate = '2024-12-31T00:00:00.000Z';
      const recurrence: RecurrenceRule = {
        type: 'daily',
        interval: 1,
        endDate: '2024-12-31',
      };

      const result = isRecurrenceEnded(nextDueDate, recurrence);

      expect(result).toBe(false);
    });

    it('次の期限が終了日より後の場合はtrueを返す', () => {
      const nextDueDate = '2025-01-01T00:00:00.000Z';
      const recurrence: RecurrenceRule = {
        type: 'daily',
        interval: 1,
        endDate: '2024-12-31',
      };

      const result = isRecurrenceEnded(nextDueDate, recurrence);

      expect(result).toBe(true);
    });
  });

  describe('getRecurrenceDescription', () => {
    it('daily: interval=1の場合は「毎日」と表示する', () => {
      const recurrence: RecurrenceRule = {
        type: 'daily',
        interval: 1,
      };

      const result = getRecurrenceDescription(recurrence);

      expect(result).toBe('毎日');
    });

    it('daily: interval>1の場合は「N日ごと」と表示する', () => {
      const recurrence: RecurrenceRule = {
        type: 'daily',
        interval: 3,
      };

      const result = getRecurrenceDescription(recurrence);

      expect(result).toBe('3日ごと');
    });

    it('weekly: interval=1の場合は「毎週」と表示する', () => {
      const recurrence: RecurrenceRule = {
        type: 'weekly',
        interval: 1,
      };

      const result = getRecurrenceDescription(recurrence);

      expect(result).toBe('毎週');
    });

    it('weekly: interval>1の場合は「N週ごと」と表示する', () => {
      const recurrence: RecurrenceRule = {
        type: 'weekly',
        interval: 2,
      };

      const result = getRecurrenceDescription(recurrence);

      expect(result).toBe('2週ごと');
    });

    it('monthly: interval=1の場合は「毎ヶ月」と表示する', () => {
      const recurrence: RecurrenceRule = {
        type: 'monthly',
        interval: 1,
      };

      const result = getRecurrenceDescription(recurrence);

      expect(result).toBe('毎ヶ月');
    });

    it('monthly: interval>1の場合は「Nヶ月ごと」と表示する', () => {
      const recurrence: RecurrenceRule = {
        type: 'monthly',
        interval: 3,
      };

      const result = getRecurrenceDescription(recurrence);

      expect(result).toBe('3ヶ月ごと');
    });

    it('endDateがある場合は終了日を含めた説明を表示する', () => {
      const recurrence: RecurrenceRule = {
        type: 'daily',
        interval: 1,
        endDate: '2024-12-31',
      };

      const result = getRecurrenceDescription(recurrence);

      expect(result).toBe('毎日 (2024-12-31まで)');
    });
  });
});

describe('generateNextTasks', () => {
  const now = new Date(2026, 0, 20, 10);
  const doneTask = (overrides: Partial<Task> = {}): Task =>
    createMockTask({
      id: 'src',
      columnId: 'done',
      dueDate: '2026-01-12',
      recurrence: { type: 'weekly', interval: 1 },
      createdAt: '2026-01-01T00:00:00.000Z',
      ...overrides,
    });
  const run = (task: Task) =>
    generateNextTasks(createMockBoard({ tasks: { [task.id]: task } }), now);

  it('完了して期限を過ぎたタスクの次回分を、今日以降の期限で作る', () => {
    const result = run(doneTask());
    expect(result?.generated).toHaveLength(1);
    // 1/19は過ぎているため、その次の回になる
    expect(result?.generated[0]).toMatchObject({ dueDate: '2026-01-26', columnId: 'todo' });
  });

  it('繰り返し実行しても重複して作らない', () => {
    const first = run(doneTask())!;
    expect(generateNextTasks(createMockBoard({ tasks: first.tasks }), now)).toBeNull();
  });

  it('次回分のサブタスクは未完了に戻す', () => {
    const result = run(
      doneTask({ subtasks: [{ id: 's', title: '確認', completed: true, dueDate: '2026-01-10' }] })
    );
    expect(result?.generated[0].subtasks).toEqual([
      expect.objectContaining({ title: '確認', completed: false, dueDate: undefined }),
    ]);
  });

  it.each([
    ['未完了', { columnId: 'todo' }],
    ['期限前', { dueDate: '2026-01-20' }],
    ['ゴミ箱の中', { status: 'deleted' as const }],
    ['繰り返しなし', { recurrence: undefined }],
  ])('%sのタスクからは作らない', (_name, overrides) => {
    expect(run(doneTask(overrides))).toBeNull();
  });

  it('終了日を過ぎる回は作らない', () => {
    const result = run(
      doneTask({ recurrence: { type: 'weekly', interval: 1, endDate: '2026-01-25' } })
    );
    expect(result?.generated).toHaveLength(0);
  });

  it('月末の繰り返しが月をまたいでも月末日を保つ', () => {
    expect(
      calculateUpcomingDueDate('2026-01-31', { type: 'monthly', interval: 1 }, new Date(2026, 2, 5))
    ).toBe('2026-03-31');
  });
});
