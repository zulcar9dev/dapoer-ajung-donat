import { cn } from "cn";
import { formatCompactRupiah, formatRupiah } from "@/lib/format";

export function Money({
  value,
  compact = false,
  className,
}: {
  value: number;
  compact?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("money whitespace-nowrap", className)}>
      {compact ? formatCompactRupiah(value) : formatRupiah(value)}
    </span>
  );
}
