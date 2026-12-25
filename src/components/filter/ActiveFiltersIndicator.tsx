import React from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PRIORITY_LABELS } from "@/constants/priority";
import { getReadableTextColor } from "@/lib/color";
import { useBoardStore, selectTags } from "@/stores/useBoardStore";
import { countActiveFilters } from "@/utils/task";

const FilterChip: React.FC<{ label: string; color?: string; onRemove: () => void }> = ({
  label,
  color,
  onRemove,
}) => (
  <button
    type="button"
    onClick={onRemove}
    aria-label={`「${label}」の絞り込みを解除`}
    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium bg-primary text-primary-foreground hover:opacity-80"
    style={color ? { backgroundColor: color, color: getReadableTextColor(color) } : undefined}
  >
    {label}
    <X size={12} aria-hidden="true" />
  </button>
);

export function ActiveFiltersIndicator() {
  const filters = useBoardStore((state) => state.filters);
  const setFilters = useBoardStore((state) => state.setFilters);
  const clearFilters = useBoardStore((state) => state.clearFilters);
  const members = useBoardStore((state) => state.members);
  const tags = useBoardStore(selectTags);

  if (countActiveFilters(filters) === 0) return null;

  const { tagIds, assigneeIds, priorities } = filters;

  return (
    <div className="flex items-center gap-2 px-4 py-2 bg-muted/50 border-b">
      <span className="text-sm font-medium text-muted-foreground shrink-0">絞り込み中:</span>
      <div className="flex flex-wrap gap-2 flex-1">
        {tagIds.map(
          (id) =>
            tags[id] && (
              <FilterChip
                key={id}
                label={tags[id].name}
                color={tags[id].color}
                onRemove={() => setFilters({ tagIds: tagIds.filter((t) => t !== id) })}
              />
            )
        )}
        {assigneeIds.map(
          (id) =>
            members[id] && (
              <FilterChip
                key={id}
                label={members[id].name}
                color={members[id].color}
                onRemove={() =>
                  setFilters({ assigneeIds: assigneeIds.filter((a) => a !== id) })
                }
              />
            )
        )}
        {priorities.map((priority) => (
          <FilterChip
            key={priority}
            label={PRIORITY_LABELS[priority]}
            onRemove={() =>
              setFilters({ priorities: priorities.filter((p) => p !== priority) })
            }
          />
        ))}
      </div>
      <Button
        variant="ghost"
        size="sm"
        onClick={clearFilters}
        className="h-7 px-2 text-xs shrink-0"
      >
        すべてクリア
      </Button>
    </div>
  );
}
