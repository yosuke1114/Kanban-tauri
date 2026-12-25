import React from "react";
import { Priority } from "@/types";
import { cn } from "@/lib/utils";
import { PRIORITY_COLORS, PRIORITY_CONFIG } from "@/constants/priority";

export const PriorityBadge: React.FC<{ priority: Priority }> = ({ priority }) => {
  const { icon: Icon, label } = PRIORITY_CONFIG[priority];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium shrink-0 whitespace-nowrap",
        PRIORITY_COLORS[priority]
      )}
    >
      <Icon size={12} aria-hidden="true" />
      {label}
    </span>
  );
};
