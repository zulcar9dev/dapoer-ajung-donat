import Image from "next/image";
import { cn } from "cn";

type LogoProps = {
  size?: number;
  className?: string;
  priority?: boolean;
};

export function Logo({ size = 40, className, priority }: LogoProps) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-cream-strong ring-1 ring-black/5",
        className
      )}
      style={{ width: size, height: size }}
    >
      <Image
        src="/brand/dapoer-ajung.png"
        alt="Logo Dapoer Ajung"
        width={size}
        height={size}
        priority={priority}
        className="h-full w-full object-cover"
      />
    </span>
  );
}

export function Wordmark({
  className,
  subtitleClassName,
}: {
  className?: string;
  subtitleClassName?: string;
}) {
  return (
    <span className={cn("flex flex-col leading-none", className)}>
      <span className="font-heading text-[0.98rem] font-extrabold tracking-tight">
        Dapoer Ajung
      </span>
      <span
        className={cn(
          "mt-1 text-[0.62rem] font-semibold tracking-[0.18em] uppercase opacity-60",
          subtitleClassName
        )}
      >
        Donat &amp; Paket
      </span>
    </span>
  );
}
