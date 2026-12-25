import React from "react";
import { cn } from "@/lib/utils";
import { getReadableTextColor } from "@/lib/color";

/** タグ・メンバーなど、ユーザーが選んだ色の塗りつぶしチップ */
export const ColorChip: React.FC<{ color: string; children: React.ReactNode }> = ({
  color,
  children,
}) => (
  <span
    className="inline-flex px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap"
    style={{ backgroundColor: color, color: getReadableTextColor(color) }}
  >
    {children}
  </span>
);

interface ToggleChipProps {
  color: string;
  pressed: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

/** 選択・解除を切り替えるチップ。選択中は塗りつぶし、未選択は枠線で表す */
export const ToggleChip: React.FC<ToggleChipProps> = ({
  color,
  pressed,
  onToggle,
  children,
}) => (
  <button
    type="button"
    aria-pressed={pressed}
    onClick={onToggle}
    className={cn(
      "cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium",
      !pressed && "bg-background text-foreground hover:bg-muted"
    )}
    style={{
      borderColor: color,
      ...(pressed && { backgroundColor: color, color: getReadableTextColor(color) }),
    }}
  >
    {!pressed && (
      <span
        aria-hidden="true"
        className="w-2 h-2 rounded-full"
        style={{ backgroundColor: color }}
      />
    )}
    {children}
  </button>
);
