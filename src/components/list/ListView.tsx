import React, { useState, useMemo, useCallback } from "react";
import { useBoardStore, selectColumns, selectTags, selectTasks, selectIsFiltering } from "@/stores/useBoardStore";
import { useFilteredTasks } from "@/hooks/useFilteredTasks";
import { SortField, SortDirection } from "@/types";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { format } from "date-fns";
import { ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import EditTaskDialog from "../task/EditTaskDialog";
import { ColorChip } from "@/components/shared/ColorChip";
import { PriorityBadge } from "@/components/shared/PriorityBadge";
import { PRIORITY_ORDER } from "@/constants/priority";
import { formatDueDate, getDueDateColorClass } from "@/utils/dueDate";
import { isCompletedColumn } from "@/utils/column";

interface SortableHeadProps {
  field: SortField;
  label: string;
  sortField: SortField;
  sortDirection: SortDirection;
  onSort: (field: SortField) => void;
}

const SortableHead: React.FC<SortableHeadProps> = ({
  field,
  label,
  sortField,
  sortDirection,
  onSort,
}) => {
  const isActive = sortField === field;
  const Icon = !isActive ? ArrowUpDown : sortDirection === "asc" ? ArrowUp : ArrowDown;
  return (
    <TableHead
      aria-sort={!isActive ? "none" : sortDirection === "asc" ? "ascending" : "descending"}
    >
      <Button variant="ghost" size="sm" onClick={() => onSort(field)} className="h-8 px-2">
        {label}
        <Icon size={14} aria-hidden="true" className={isActive ? "ml-1" : "ml-1 opacity-40"} />
      </Button>
    </TableHead>
  );
};

const ListView: React.FC = React.memo(() => {
  const columns = useBoardStore(selectColumns);
  const members = useBoardStore((state) => state.members);
  const tags = useBoardStore(selectTags);
  const tasks = useBoardStore(selectTasks);
  const isFiltering = useBoardStore(selectIsFiltering);

  const filteredTasks = useFilteredTasks();

  const [sortField, setSortField] = useState<SortField>("createdAt");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const selectedTask = selectedTaskId ? tasks[selectedTaskId] : undefined;

  const handleSort = useCallback((field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  }, [sortField, sortDirection]);

  const sortedTasks = useMemo(() => {
    return [...filteredTasks].sort((a, b) => {
      const direction = sortDirection === "asc" ? 1 : -1;

      switch (sortField) {
        case "title":
          return direction * a.title.localeCompare(b.title, "ja");
        case "priority":
          return direction * (PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
        case "dueDate":
          if (!a.dueDate && !b.dueDate) return 0;
          // 期限なしは並び順にかかわらず末尾に置く
          if (!a.dueDate) return 1;
          if (!b.dueDate) return -1;
          return direction * a.dueDate.localeCompare(b.dueDate);
        case "createdAt":
          return (
            direction *
            (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
          );
        default:
          return 0;
      }
    });
  }, [filteredTasks, sortField, sortDirection]);

  return (
    <div className="w-full h-full overflow-auto p-4">
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <SortableHead
                field="title"
                label="タスク"
                sortField={sortField}
                sortDirection={sortDirection}
                onSort={handleSort}
              />
              <SortableHead
                field="priority"
                label="優先度"
                sortField={sortField}
                sortDirection={sortDirection}
                onSort={handleSort}
              />
              <TableHead>ステータス</TableHead>
              <SortableHead
                field="dueDate"
                label="期限"
                sortField={sortField}
                sortDirection={sortDirection}
                onSort={handleSort}
              />
              <TableHead>担当者</TableHead>
              <TableHead>タグ</TableHead>
              <SortableHead
                field="createdAt"
                label="作成日"
                sortField={sortField}
                sortDirection={sortDirection}
                onSort={handleSort}
              />
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedTasks.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                  {isFiltering ? "条件に一致するタスクがありません" : "タスクがありません"}
                </TableCell>
              </TableRow>
            ) : (
              sortedTasks.map((task) => {
                const column = columns[task.columnId];
                const taskMembers = task.assigneeIds
                  .map((id) => members[id])
                  .filter(Boolean);
                const taskTags = task.tagIds.map((id) => tags[id]).filter(Boolean);

                return (
                  <TableRow
                    key={task.id}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => setSelectedTaskId(task.id)}
                  >
                    <TableCell className="font-medium min-w-[12rem] max-w-xs">
                      {/* キーボードからも行を開けるようにボタンにする（クリックは行が受け取る） */}
                      <button type="button" className="block w-full truncate text-left">
                        {task.title}
                      </button>
                      {task.description && (
                        <div className="text-sm text-muted-foreground truncate mt-1">
                          {task.description}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <PriorityBadge priority={task.priority} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {column && (
                        <ColorChip color={column.color}>{column.title}</ColorChip>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {task.dueDate ? (
                        <span
                          className={
                            isCompletedColumn(column) ? "" : getDueDateColorClass(task.dueDate)
                          }
                        >
                          {formatDueDate(task.dueDate)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell className="min-w-[9rem]">
                      <div className="flex gap-1 flex-wrap">
                        {taskMembers.length > 0 ? (
                          taskMembers.map((member) => (
                            <ColorChip key={member.id} color={member.color}>
                              {member.name}
                            </ColorChip>
                          ))
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="min-w-[9rem]">
                      <div className="flex gap-1 flex-wrap">
                        {taskTags.length > 0 ? (
                          taskTags.map((tag) => (
                            <ColorChip key={tag.id} color={tag.color}>
                              {tag.name}
                            </ColorChip>
                          ))
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {format(new Date(task.createdAt), "yyyy/M/d")}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {selectedTask && (
        <EditTaskDialog task={selectedTask} open onClose={() => setSelectedTaskId(null)} />
      )}
    </div>
  );
});

ListView.displayName = "ListView";

export default ListView;
