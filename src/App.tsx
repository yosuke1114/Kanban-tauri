import { useState, useRef, lazy, Suspense, useCallback } from "react";
import "./App.css";
import KanbanBoard from "./components/kanban/KanbanBoard";
import ListView from "./components/list/ListView";
import MemberManager from "./components/member/MemberManager";
import TagManager from "./components/tag/TagManager";
import ColumnManager from "./components/kanban/ColumnManager";
import TrashManager from "./components/task/TrashManager";
import { BoardManagerDialog } from "./components/board/BoardManagerDialog";
import { NotificationSettingsDialog } from "./components/settings/NotificationSettingsDialog";
import { AppHeader } from "./components/layout/AppHeader";
import { ActiveFiltersIndicator } from "./components/filter/ActiveFiltersIndicator";
import { ShortcutsDialog } from "./components/shortcuts/ShortcutsDialog";
import EditTaskDialog from "./components/task/EditTaskDialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./components/ui/tabs";
import { LayoutGrid, List, Calendar } from "lucide-react";
import { ViewMode } from "./types";
import { useDueDateNotifications } from "./hooks/useDueDateNotifications";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { useAppLifecycle } from "./hooks/useAppLifecycle";
import { useBoardStore, selectColumnOrder, selectTasks } from "./stores/useBoardStore";
import { StorageErrorScreen } from "./components/StorageErrorScreen";
import { Toaster } from "./components/ui/toaster";

// 動的インポート：使用頻度が低い大きなコンポーネント
const CalendarView = lazy(() => import("./components/calendar/CalendarView"));

function App() {
  const [showMemberManager, setShowMemberManager] = useState(false);
  const [showTagManager, setShowTagManager] = useState(false);
  const [showColumnManager, setShowColumnManager] = useState(false);
  const [showTrashManager, setShowTrashManager] = useState(false);
  const [showBoardManager, setShowBoardManager] = useState(false);
  const [showNotificationSettings, setShowNotificationSettings] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [newTaskId, setNewTaskId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("kanban");

  const searchInputRef = useRef<HTMLInputElement>(null);

  const storageStatus = useBoardStore((state) => state.storageStatus);
  const clearFilters = useBoardStore((state) => state.clearFilters);
  const addTask = useBoardStore((state) => state.addTask);
  const newTask = useBoardStore((state) =>
    newTaskId ? selectTasks(state)[newTaskId] : undefined
  );
  const firstColumnId = useBoardStore((state) => selectColumnOrder(state)[0]);

  const handleAddTaskToColumn = useCallback(
    (columnId: string) => {
      const taskId = addTask(columnId, "新しいタスク", false);
      if (taskId) setNewTaskId(taskId);
    },
    [addTask]
  );

  const handleAddNewTask = () => handleAddTaskToColumn(firstColumnId);

  const { retry } = useAppLifecycle();
  useDueDateNotifications(storageStatus === "ready");

  useKeyboardShortcuts({
    onSearch: () => searchInputRef.current?.focus(),
    onNewTask: handleAddNewTask,
    onShowShortcuts: () => setShowShortcuts(true),
    onSwitchToKanban: () => setViewMode("kanban"),
    onSwitchToList: () => setViewMode("list"),
    onSwitchToCalendar: () => setViewMode("calendar"),
    onOpenMembers: () => setShowMemberManager(true),
    onOpenTags: () => setShowTagManager(true),
    onOpenColumns: () => setShowColumnManager(true),
    onToggleFilter: () => setIsFilterOpen((open) => !open),
    onClearFilters: clearFilters,
  });

  if (storageStatus === "error") return <StorageErrorScreen onRetry={retry} />;

  // 読み込み前に操作されると、その変更が読み込んだデータで消えてしまう
  if (storageStatus !== "ready") {
    return (
      <div
        role="status"
        className="h-screen flex items-center justify-center bg-background text-sm text-muted-foreground"
      >
        読み込み中...
      </div>
    );
  }

  return (
    <div className="h-screen bg-background flex flex-col overflow-hidden">
      <AppHeader
        onOpenMemberManager={() => setShowMemberManager(true)}
        onOpenTagManager={() => setShowTagManager(true)}
        onOpenColumnManager={() => setShowColumnManager(true)}
        onOpenTrashManager={() => setShowTrashManager(true)}
        onOpenBoardManager={() => setShowBoardManager(true)}
        onOpenNotificationSettings={() => setShowNotificationSettings(true)}
        onAddNewTask={handleAddNewTask}
        onOpenShortcuts={() => setShowShortcuts(true)}
        searchInputRef={searchInputRef}
        isFilterOpen={isFilterOpen}
        onFilterOpenChange={setIsFilterOpen}
      />

      <ActiveFiltersIndicator />

      <main className="flex-1 flex flex-col overflow-hidden">
        <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as ViewMode)} className="flex-1 flex flex-col overflow-hidden">
          <div className="px-4 pt-3 flex-shrink-0">
            <TabsList>
              <TabsTrigger value="kanban" aria-label="カンバンビュー" className="flex items-center gap-2">
                <LayoutGrid size={16} />
                <span>カンバン<span className="hidden sm:inline">ビュー</span></span>
              </TabsTrigger>
              <TabsTrigger value="list" aria-label="リストビュー" className="flex items-center gap-2">
                <List size={16} />
                <span>リスト<span className="hidden sm:inline">ビュー</span></span>
              </TabsTrigger>
              <TabsTrigger value="calendar" aria-label="カレンダービュー" className="flex items-center gap-2">
                <Calendar size={16} />
                <span>カレンダー<span className="hidden sm:inline">ビュー</span></span>
              </TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="kanban" className="mt-0 flex-1 overflow-hidden">
            <KanbanBoard onAddTask={handleAddTaskToColumn} />
          </TabsContent>
          <TabsContent value="list" className="mt-0 flex-1 overflow-hidden">
            <ListView />
          </TabsContent>
          <TabsContent value="calendar" className="mt-0 flex-1 overflow-hidden">
            <Suspense fallback={
              <div className="flex items-center justify-center h-full">
                <div className="text-muted-foreground">カレンダーを読み込み中...</div>
              </div>
            }>
              <CalendarView />
            </Suspense>
          </TabsContent>
        </Tabs>
      </main>

      <ColumnManager
        open={showColumnManager}
        onClose={() => setShowColumnManager(false)}
      />
      <MemberManager
        open={showMemberManager}
        onClose={() => setShowMemberManager(false)}
      />
      <TagManager
        open={showTagManager}
        onClose={() => setShowTagManager(false)}
      />
      <NotificationSettingsDialog
        open={showNotificationSettings}
        onClose={() => setShowNotificationSettings(false)}
      />
      <ShortcutsDialog
        open={showShortcuts}
        onClose={() => setShowShortcuts(false)}
      />
      <TrashManager
        open={showTrashManager}
        onClose={() => setShowTrashManager(false)}
      />
      <BoardManagerDialog
        open={showBoardManager}
        onOpenChange={setShowBoardManager}
      />
      {newTask && (
        <EditTaskDialog task={newTask} open onClose={() => setNewTaskId(null)} isNewTask />
      )}
      <Toaster />
    </div>
  );
}

export default App;
