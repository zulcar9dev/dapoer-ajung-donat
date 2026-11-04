import { Minus, Plus } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { cn } from "cn";

export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max = 99,
  disabled,
  className,
  size = "md",
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  className?: string;
  size?: "sm" | "md";
}) {
  return (
    <div
      className={cn(
        "inline-flex items-center rounded-lg border border-border bg-card p-0.5",
        className
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className={cn(size === "sm" && "size-8")}
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={disabled || value <= min}
        aria-label="Kurangi jumlah"
      >
        <Minus size={14} weight="bold" />
      </Button>
      <span
        className={cn(
          "text-center text-sm font-bold tabular-nums text-foreground",
          size === "sm" ? "w-7" : "w-8"
        )}
      >
        {value}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className={cn(size === "sm" && "size-8")}
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={disabled || value >= max}
        aria-label="Tambah jumlah"
      >
        <Plus size={14} weight="bold" />
      </Button>
    </div>
  );
}
