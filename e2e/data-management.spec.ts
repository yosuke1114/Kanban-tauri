import { test, expect, type Page } from '@playwright/test';
import fs from 'fs';

test.describe('データ管理（エクスポート/インポート）', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('h1').first()).toBeVisible();
  });

  test('データをエクスポートできる', async ({ page }) => {
    // テスト用タスクを作成
    await page.getByTestId('add-task-button').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByLabel(/タイトル/i).fill('エクスポートテスト');
    await page.getByRole('button', { name: /保存|閉じる/i }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible();

    // 管理メニューを開く
    await page.getByRole('button', { name: '管理', exact: true }).click();

    // データ保存設定をクリック
    await page.getByTestId('open-storage-settings').click();

    // データ保存設定ダイアログが開くまで待機
    await expect(page.getByRole('dialog', { name: /データ保存設定/i })).toBeVisible();

    // エクスポートボタンをクリック
    const downloadPromise = page.waitForEvent('download', { timeout: 10000 });
    const exportButton = page.getByRole('button', { name: /エクスポート/i });
    await expect(exportButton).toBeVisible();
    await exportButton.click();

    // ダウンロードが開始されることを確認
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^kanban-backup-.*\.json$/);

    // ダウンロードしたファイルの内容を確認
    const downloadPath = await download.path();
    if (downloadPath) {
      const content = fs.readFileSync(downloadPath, 'utf-8');
      const data = JSON.parse(content);

      // データ構造を確認
      expect(data).toHaveProperty('boards');
      expect(data).toHaveProperty('members');

      // テストタスクが含まれていることを確認
      const tasks = Object.values(data.boards).flatMap((board: any) => Object.values(board.tasks || {}));
      const testTask = tasks.find((task: any) => task.title === 'エクスポートテスト');
      expect(testTask).toBeDefined();
    }
  });

  const openStorageSettings = async (page: Page) => {
    await page.getByRole('button', { name: '管理', exact: true }).click();
    await page.getByTestId('open-storage-settings').click();
  };

  test('データをインポートできる', async ({ page }) => {
    const data = {
      boards: {
        imported: {
          name: '取り込んだボード',
          tasks: { t1: { title: '取り込んだタスク', columnId: 'todo' } },
        },
      },
    };
    await openStorageSettings(page);
    await page.getByLabel('バックアップファイル').setInputFiles({
      name: 'backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(data)),
    });

    // 置き換える前に確認する
    await expect(page.getByRole('alertdialog')).toContainText('ボード1件・タスク1件');
    await page.getByRole('button', { name: '置き換える' }).click();

    const card = page.locator('[data-task-card]').filter({ hasText: '取り込んだタスク' });
    await expect(card).toBeVisible();
    await page.reload();
    await expect(card).toBeVisible();
  });

  test('不正なファイルは取り込まない', async ({ page }) => {
    await openStorageSettings(page);
    await page.getByLabel('バックアップファイル').setInputFiles({
      name: 'broken.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{broken'),
    });
    await expect(page.getByText('このファイルは読み込めません', { exact: true })).toBeVisible();
    await expect(page.getByRole('alertdialog')).not.toBeVisible();
  });

  test('保存データが壊れていても上書きせず、復旧画面を表示する', async ({ page }) => {
    await page.evaluate(() => localStorage.setItem('kanbanBoardState', '{broken'));
    await page.reload();
    await expect(
      page.getByRole('heading', { name: '保存データを読み込めませんでした' })
    ).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('kanbanBoardState'))).toBe('{broken');

    await page.getByRole('button', { name: '初期状態で始める…' }).click();
    await page.getByRole('button', { name: '初期状態で始める' }).click();
    await expect(page.getByRole('heading', { name: '未着手' })).toBeVisible();
    const kept = await page.evaluate(() =>
      Object.entries(localStorage).filter(([key]) => key.includes('.corrupt-'))
    );
    expect(kept.map(([, value]) => value)).toEqual(['{broken']);
  });

  test('localStorage/ファイルストレージが正しく保存される', async ({ page }) => {
    // タスクを作成
    await page.getByTestId('add-task-button').click();
    await page.getByLabel(/タイトル/i).fill('保存テスト');
    await page.getByRole('button', { name: /保存|閉じる/i }).click();

    // タスクが表示されることを確認（タスクカード内）
    await expect(page.locator('[data-task-card]').getByText('保存テスト')).toBeVisible();

    // ページをリロード
    await page.reload();

    // タスクが復元されることを確認
    await expect(page.locator('[data-task-card]').getByText('保存テスト')).toBeVisible();
  });

  test('データ削除後にクリーンな状態に戻る', async ({ page }) => {
    // タスクを作成
    await page.getByTestId('add-task-button').click();
    await page.getByLabel(/タイトル/i).fill('削除テスト');
    await page.getByRole('button', { name: /保存|閉じる/i }).click();

    // localStorageをクリア（開発者ツールで実行）
    await page.evaluate(() => {
      localStorage.clear();
    });

    // ページをリロード
    await page.reload();

    // タスクが消えていることを確認
    await expect(page.getByText('削除テスト')).not.toBeVisible();

    // デフォルトのカラムは存在することを確認
    await expect(page.getByRole('heading', { name: /未着手/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /進行中/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /完了/i })).toBeVisible();
  });
});
