import type { Icon } from "@phosphor-icons/react";
import { cn } from "cn";

export function IconBubble({
  icon: IconComponent,
  tone = "brand",
  size = "md",
  className,
}: {
  icon: Icon;
  tone?: "brand" | "gold" | "brick" | "cocoa";
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const tones = {
    brand: "bg-brand-soft text-brand-deep",
    gold: "bg-gold-soft text-[#7c5a12]",
    brick: "bg-brick-soft text-brick",
    cocoa: "bg-[#efe6da] text-cocoa",
  } as const;

  const sizes = {
    sm: "size-9",
    md: "size-11",
    lg: "size-14",
  } as const;

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-xl",
        tones[tone],
        sizes[size],
        className
      )}
    >
      <IconComponent
        size={size === "lg" ? 26 : size === "sm" ? 16 : 20}
        weight="duotone"
      />
    </span>
  );
}
