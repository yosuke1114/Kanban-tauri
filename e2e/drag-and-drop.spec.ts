import { test, expect, type Locator, type Page } from '@playwright/test';

const addTask = async (page: Page, title: string) => {
  await page.getByTestId('add-task-button').click();
  await page.getByLabel(/タイトル/i).fill(title);
  await page.getByTestId('save-task-button').click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
};

const column = (page: Page, id: string) => page.locator(`[data-column-id="${id}"]`);
const card = (page: Page, title: string) =>
  page.locator('[data-task-card]').filter({ hasText: title });
const titles = (page: Page, id: string) => column(page, id).locator('[data-task-card] p:first-child');

/** 実際のドラッグと同じように、少しずつポインターを動かす */
const drag = async (page: Page, from: Locator, to: Locator) => {
  const start = (await from.boundingBox())!;
  const end = (await to.boundingBox())!;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 12 });
  await page.mouse.up();
  // ドロップのアニメーションが終わるまで待つ
  await expect(page.locator('.drag-overlay')).toHaveCount(0);
};

test.describe('ドラッグ&ドロップ', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('add-task-button')).toBeVisible();
  });

  test('タスクを空の列に移動でき、再読み込み後も残る', async ({ page }) => {
    await addTask(page, '移動するタスク');
    await drag(page, card(page, '移動するタスク'), column(page, 'inProgress'));

    await expect(titles(page, 'inProgress')).toHaveText(['移動するタスク']);
    await expect(titles(page, 'todo')).toHaveCount(0);
    // ドラッグの終わりをクリックと誤認して編集画面を開かない
    await expect(page.getByRole('dialog')).not.toBeVisible();

    await page.reload();
    await expect(titles(page, 'inProgress')).toHaveText(['移動するタスク']);
  });

  test('同じ列の中で順序を変更できる', async ({ page }) => {
    for (const title of ['A', 'B', 'C']) await addTask(page, title);
    await drag(page, titles(page, 'todo').nth(0), titles(page, 'todo').nth(2));
    await expect(titles(page, 'todo')).toHaveText(['B', 'C', 'A']);
    await drag(page, titles(page, 'todo').nth(2), titles(page, 'todo').nth(0));
    await expect(titles(page, 'todo')).toHaveText(['A', 'B', 'C']);
  });

  test('別の列のカードの上に置くと、その直前に入る', async ({ page }) => {
    for (const title of ['A', 'B', 'C']) await addTask(page, title);
    await drag(page, card(page, 'A'), column(page, 'done'));
    await expect(titles(page, 'done')).toHaveText(['A']);
    await drag(page, card(page, 'B'), column(page, 'done')); // カードより下 → 末尾
    await expect(titles(page, 'done')).toHaveText(['A', 'B']);
    await drag(page, card(page, 'C'), card(page, 'B'));
    await expect(titles(page, 'done')).toHaveText(['A', 'C', 'B']);
  });

  test('キーボードだけで移動・編集できる', async ({ page }) => {
    await addTask(page, 'キー操作');
    const wrapper = column(page, 'todo').getByRole('button', { name: /キー操作/ });
    await wrapper.focus();
    await page.keyboard.press('Space');
    await page.waitForTimeout(100);
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(100);
    await page.keyboard.press('Space');
    await expect(titles(page, 'inProgress')).toHaveText(['キー操作']);

    await column(page, 'inProgress').getByRole('button', { name: /キー操作/ }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'タスクを編集' })).toBeVisible();
  });
});

test.describe('モバイル表示', () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test('列を切り替えられ、ヘッダーのボタンが画面内に収まる', async ({ page }) => {
    await page.goto('/');
    await expect(column(page, 'todo')).toBeVisible();
    await page.getByRole('button', { name: '次のカラム' }).click();
    await expect(column(page, 'inProgress')).toBeVisible();
    await expect(column(page, 'todo')).not.toBeVisible();

    for (const name of [/^タスク追加/, /^フィルター/, /^管理$/, /^ゴミ箱/]) {
      await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
    }
  });
});
