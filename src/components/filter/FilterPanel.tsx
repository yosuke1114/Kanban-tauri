import React, { useMemo } from "react";
import { useBoardStore, selectTags } from "@/stores/useBoardStore";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Filter, X } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { PRIORITY_OPTIONS } from "@/constants/priority";
import { ToggleChip } from "@/components/shared/ColorChip";
import { countActiveFilters } from "@/utils/task";

interface FilterPanelProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const toggle = <T,>(items: T[], item: T): T[] =>
  items.includes(item) ? items.filter((i) => i !== item) : [...items, item];

export const FilterPanel = React.memo<FilterPanelProps>(({ open, onOpenChange }) => {
  const filters = useBoardStore((state) => state.filters);
  const setFilters = useBoardStore((state) => state.setFilters);
  const clearFilters = useBoardStore((state) => state.clearFilters);
  const members = useBoardStore((state) => state.members);
  const tags = useBoardStore(selectTags);

  const activeMembers = useMemo(
    () => Object.values(members).filter((m) => m.isActive),
    [members]
  );

  const allTags = useMemo(() => Object.values(tags), [tags]);

  const activeCount = countActiveFilters(filters);

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant={activeCount > 0 ? "default" : "outline"}
          size="sm"
          className="relative rounded-lg transition-apple"
          aria-label={activeCount > 0 ? `フィルター（${activeCount}件適用中）` : "フィルター"}
        >
          <Filter size={16} className="lg:mr-2" />
          <span className="hidden lg:inline">フィルター</span>
          {activeCount > 0 && (
            <span className="ml-1.5 flex h-5 min-w-5 px-1 items-center justify-center rounded-full bg-primary-foreground text-xs font-semibold text-primary">
              {activeCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label="フィルター" className="w-80 max-w-[calc(100vw-1rem)] max-h-[70vh] overflow-y-auto" align="end">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold text-sm">フィルター</h4>
            {activeCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="h-8 px-2 text-xs"
              >
                <X size={14} className="mr-1" />
                クリア
              </Button>
            )}
          </div>

          <Separator />

          {/* タグフィルター */}
          <div role="group" aria-label="タグ">
            <p className="text-sm font-medium mb-2">タグ</p>
            {allTags.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                タグがありません
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {allTags.map((tag) => (
                  <ToggleChip
                    key={tag.id}
                    color={tag.color}
                    pressed={filters.tagIds.includes(tag.id)}
                    onToggle={() => setFilters({ tagIds: toggle(filters.tagIds, tag.id) })}
                  >
                    {tag.name}
                  </ToggleChip>
                ))}
              </div>
            )}
          </div>

          <Separator />

          {/* 担当者フィルター */}
          <div role="group" aria-label="担当者">
            <p className="text-sm font-medium mb-2">担当者</p>
            {activeMembers.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                メンバーがいません
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {activeMembers.map((member) => (
                  <ToggleChip
                    key={member.id}
                    color={member.color}
                    pressed={filters.assigneeIds.includes(member.id)}
                    onToggle={() =>
                      setFilters({ assigneeIds: toggle(filters.assigneeIds, member.id) })
                    }
                  >
                    {member.name}
                  </ToggleChip>
                ))}
              </div>
            )}
          </div>

          <Separator />

          {/* 優先度フィルター */}
          <div role="group" aria-label="優先度">
            <p className="text-sm font-medium mb-2">優先度</p>
            <div className="flex flex-wrap gap-2">
              {PRIORITY_OPTIONS.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filters.priorities.includes(value)}
                  onClick={() => setFilters({ priorities: toggle(filters.priorities, value) })}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-all ${
                    filters.priorities.includes(value)
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background hover:bg-accent border-border"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
});

FilterPanel.displayName = "FilterPanel";
