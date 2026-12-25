import { toast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";

/** 「元に戻す」ボタン付きのトーストを表示する */
export const showUndoToast = (title: string, description: string, onUndo: () => void) => {
  toast({
    title,
    description,
    duration: 8000,
    action: (
      <ToastAction altText="元に戻す" onClick={onUndo}>
        元に戻す
      </ToastAction>
    ),
  });
};
