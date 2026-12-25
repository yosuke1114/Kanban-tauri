import React, { useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Download, Upload, Info } from "lucide-react";
import { useBoardStore } from "@/stores/useBoardStore";
import { storage } from "@/services/storage/storage";
import { parseAppState } from "@/services/storage/appState";
import { readBackupFile, saveJsonFile } from "@/services/storage/backupFile";
import { toast } from "@/hooks/use-toast";

interface DataStorageSettingsProps {
  open: boolean;
  onClose: () => void;
}

interface PendingImport {
  fileName: string;
  json: string;
  boardCount: number;
  taskCount: number;
}

const showError = (title: string, error: unknown) =>
  toast({
    title,
    description: error instanceof Error ? error.message : String(error),
    variant: "destructive",
  });

export const DataStorageSettings: React.FC<DataStorageSettingsProps> = ({ open, onClose }) => {
  const exportData = useBoardStore((state) => state.exportData);
  const importData = useBoardStore((state) => state.importData);

  const [dataPath, setDataPath] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    storage
      .getDataPath()
      .then((path) => !cancelled && setDataPath(path))
      .catch((error) => {
        console.error("保存先の取得に失敗しました:", error);
        if (!cancelled) setDataPath("取得できませんでした");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleExport = async () => {
    setIsBusy(true);
    try {
      const location = await saveJsonFile(exportData(), "kanban-backup");
      if (location) toast({ title: "エクスポートしました", description: location });
    } catch (error) {
      showError("エクスポートできませんでした", error);
    } finally {
      setIsBusy(false);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // 同じファイルをもう一度選べるようにする
    if (!file) return;
    try {
      const json = await readBackupFile(file);
      const boards = Object.values(parseAppState(json).boards);
      setPendingImport({
        fileName: file.name,
        json,
        boardCount: boards.length,
        taskCount: boards.reduce((sum, b) => sum + Object.keys(b.tasks).length, 0),
      });
    } catch (error) {
      showError("このファイルは読み込めません", error);
    }
  };

  const handleImport = async () => {
    if (!pendingImport) return;
    setIsBusy(true);
    try {
      await importData(pendingImport.json);
      toast({ title: "インポートしました", description: pendingImport.fileName });
      onClose();
    } catch (error) {
      showError("インポートできませんでした", error);
    } finally {
      setIsBusy(false);
      setPendingImport(null);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
        <DialogContent className="sm:max-w-lg rounded-lg border-border/50 shadow-apple-xl glass">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold tracking-tight">
              データ保存設定
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              データの保存場所の確認と、バックアップの書き出し・読み込みができます
            </DialogDescription>
          </DialogHeader>

          <div className="bg-muted p-3 rounded-lg flex items-start gap-2">
            <Info size={16} className="mt-0.5 text-muted-foreground shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm font-medium">保存場所</p>
              <p className="text-xs text-muted-foreground mt-1 break-all">{dataPath}</p>
              <p className="text-xs text-muted-foreground mt-1">
                変更は自動で保存されます。データは暗号化されません。
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium">バックアップ</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={handleExport} disabled={isBusy}>
                <Download size={16} className="mr-2" />
                エクスポート
              </Button>
              <Button
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={isBusy}
              >
                <Upload size={16} className="mr-2" />
                インポート
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                aria-label="バックアップファイル"
                onChange={handleFileSelected}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              全ボード・メンバー・設定をJSONファイルで書き出します。タスクの内容がそのまま含まれるため、共有時は取り扱いに注意してください。
            </p>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!pendingImport}
        onOpenChange={(isOpen) => !isOpen && setPendingImport(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>現在のデータを置き換えますか？</AlertDialogTitle>
            <AlertDialogDescription>
              「{pendingImport?.fileName}」（ボード{pendingImport?.boardCount}件・タスク
              {pendingImport?.taskCount}件）を読み込みます。現在のデータはすべて置き換わります。必要な場合は、先にエクスポートしてください。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>キャンセル</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleImport}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              置き換える
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
