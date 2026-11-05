import Image from "next/image";
import { Sparkle } from "@phosphor-icons/react";
import { cn } from "cn";

export function LoginBackdrop({
  priority = false,
  className,
}: {
  priority?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden",
        className
      )}
    >
      <Image
        src="/brand/login-bg.webp"
        alt=""
        fill
        priority={priority}
        sizes="(min-width: 1024px) 55vw, 100vw"
        className="object-cover object-[72%_38%] opacity-95 lg:object-center"
      />

      <div className="absolute inset-0 bg-[linear-gradient(100deg,rgba(51,38,27,0.92)_0%,rgba(79,94,18,0.88)_36%,rgba(79,94,18,0.42)_68%,rgba(79,94,18,0.16)_100%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_14%_18%,rgba(79,94,18,0.58),transparent_62%)]" />

      <div className="login-glaze absolute -right-24 -bottom-32 size-[28rem] rounded-full bg-[conic-gradient(from_210deg_at_50%_50%,rgba(238,197,91,0.28),rgba(217,138,43,0.12),rgba(126,142,33,0.04),rgba(238,197,91,0.22))] blur-3xl lg:size-[34rem]" />

      <div className="absolute -right-28 -bottom-28 size-[24rem] rounded-full border border-cream/10 lg:size-[32rem]" />
      <div className="absolute -right-10 -bottom-10 size-[16rem] rounded-full border border-gold/20 lg:size-[22rem]" />
      <div className="absolute top-[16%] -right-20 size-[20rem] rounded-full border border-cream/10 lg:size-[26rem]" />

      <Sparkle
        size={28}
        weight="fill"
        className="login-sparkle absolute top-[18%] right-[18%] text-gold/70"
        style={{ animationDelay: "-1.2s" }}
      />
      <Sparkle
        size={16}
        weight="fill"
        className="login-sparkle absolute top-[34%] right-[8%] text-cream/45"
        style={{ animationDelay: "-3.4s" }}
      />
      <Sparkle
        size={22}
        weight="fill"
        className="login-sparkle absolute bottom-[22%] left-[12%] text-gold/45"
        style={{ animationDelay: "-2.1s" }}
      />
      <Sparkle
        size={12}
        weight="fill"
        className="login-sparkle absolute top-[62%] right-[30%] text-cream/35"
        style={{ animationDelay: "-4.2s" }}
      />

      <div className="login-grain absolute inset-0 opacity-[0.055] mix-blend-soft-light" />
    </div>
  );
}
