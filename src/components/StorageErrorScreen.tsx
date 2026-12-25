import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { DatabaseZap } from "lucide-react";
import { useBoardStore } from "@/stores/useBoardStore";
import { storage } from "@/services/storage/storage";
import { saveJsonFile } from "@/services/storage/backupFile";

/**
 * 保存データを読み込めなかったときの画面。
 * 空のボードを表示して既存データを上書きしないよう、復旧方法を選ぶまで先へ進めない。
 */
export const StorageErrorScreen: React.FC<{ onRetry: () => void }> = ({ onRetry }) => {
  const storageError = useBoardStore((state) => state.storageError);
  const resetStorage = useBoardStore((state) => state.resetStorage);
  const [isConfirming, setIsConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const run = async (action: () => Promise<string | null>) => {
    try {
      setMessage(await action());
    } catch (error) {
      setMessage(`失敗しました: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const exportRaw = () =>
    run(async () => {
      const raw = await storage.loadRaw();
      if (raw === null) return "書き出せるデータがありません";
      const location = await saveJsonFile(raw, "kanban-recovery");
      return location && `書き出しました: ${location}`;
    });

  const startFresh = () =>
    run(async () => {
      await resetStorage();
      return null;
    });

  return (
    <div role="alert" className="h-screen flex items-center justify-center bg-background p-6">
      <div className="max-w-md space-y-4 text-center">
        <DatabaseZap size={40} className="mx-auto text-destructive" aria-hidden="true" />
        <h1 className="text-xl font-semibold">保存データを読み込めませんでした</h1>
        <p className="text-sm text-muted-foreground">
          データを上書きしないよう、アプリを停止しています。まず再試行し、直らない場合はデータを書き出してから初期状態で始めてください。
        </p>
        <p className="text-xs text-muted-foreground bg-muted rounded-md p-2 break-all">
          {storageError}
        </p>

        {isConfirming ? (
          <div className="space-y-2">
            <p className="text-sm">
              空のボードで始めます。読み込めなかったデータは、別名で保存場所に残します。
            </p>
            <div className="flex justify-center gap-2">
              <Button variant="outline" onClick={() => setIsConfirming(false)}>
                戻る
              </Button>
              <Button variant="destructive" onClick={startFresh}>
                初期状態で始める
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={onRetry}>再試行</Button>
            <Button variant="outline" onClick={exportRaw}>
              データを書き出す
            </Button>
            <Button variant="ghost" onClick={() => setIsConfirming(true)}>
              初期状態で始める…
            </Button>
          </div>
        )}
        {message && <p className="text-sm">{message}</p>}
      </div>
    </div>
  );
};
