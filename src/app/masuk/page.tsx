"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ArrowRight,
  CheckCircle,
  CircleNotch,
  Eye,
  EyeSlash,
  Storefront,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { Logo, Wordmark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, demoCredentials, isDemoMode } from "@/lib/api";

const schema = z.object({
  email: z
    .string()
    .min(1, "Email wajib diisi.")
    .email("Format email belum benar."),
  password: z.string().min(1, "Kata sandi wajib diisi."),
});

type FormValues = z.infer<typeof schema>;

const benefits = [
  "Catat penjualan dan pesanan dalam satu alur.",
  "Stok tiap produk selalu terlihat.",
  "Laba harian dihitung otomatis, tanpa kalkulator.",
];

export default function LoginPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: isDemoMode ? demoCredentials.email : "",
      password: isDemoMode ? demoCredentials.password : "",
    },
  });

  const onSubmit = async (values: FormValues) => {
    setServerError(null);

    try {
      await api.login(values.email, values.password);
      toast.success("Selamat datang kembali, Ajung.");
      router.replace("/ringkasan");
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Tidak bisa masuk. Coba lagi sebentar lagi.";
      setServerError(message);
    }
  };

  return (
    <div className="min-h-dvh bg-cream lg:grid lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-brand-deep p-12 text-cream lg:flex lg:flex-col lg:justify-between xl:p-16">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -right-24 size-[420px] rounded-full border border-cream/10"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -top-8 -right-8 size-[280px] rounded-full border border-cream/10"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-32 -left-24 size-[380px] rounded-full bg-brand/40 blur-3xl"
        />

        <div className="relative flex items-center gap-3">
          <Logo size={52} priority />
          <Wordmark className="text-cream" subtitleClassName="text-cream/60" />
        </div>

        <div className="relative max-w-lg">
          <span className="inline-flex items-center gap-2 rounded-full bg-cream/10 px-3 py-1.5 text-[0.68rem] font-bold tracking-[0.16em] text-cream/80 uppercase ring-1 ring-cream/10">
            <Storefront size={14} />
            Ruang kerja toko donat
          </span>
          <h1 className="mt-6 font-heading text-4xl leading-[1.08] font-extrabold tracking-tight text-cream xl:text-[3.15rem]">
            Catatan rapi,
            <br />
            jualan lancar.
          </h1>
          <p className="mt-5 max-w-md text-[0.95rem] leading-relaxed text-cream/70">
            Satu tempat untuk penjualan harian, pesanan mendatang, stok produk, dan
            perkiraan laba Dapoer Ajung.
          </p>

          <ul className="mt-8 flex flex-col gap-3.5">
            {benefits.map((benefit) => (
              <li key={benefit} className="flex items-start gap-3 text-sm text-cream/85">
                <CheckCircle
                  size={19}
                  weight="fill"
                  className="mt-0.5 shrink-0 text-gold"
                />
                <span>{benefit}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center gap-3 text-[0.7rem] text-cream/45">
          <span className="h-px w-8 bg-cream/25" />
          Dapoer Ajung · MVP 2026 · Selalu online
        </div>
      </section>

      <section className="flex min-h-dvh flex-col justify-center px-5 py-10 sm:px-10 lg:px-14">
        <div className="mx-auto w-full max-w-[26rem]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <Logo size={46} priority />
            <Wordmark />
          </div>

          <p className="text-[0.68rem] font-bold tracking-[0.2em] text-brand uppercase">
            Masuk ke toko
          </p>
          <h2 className="mt-2 font-heading text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Selamat datang kembali
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Masuk untuk mencatat penjualan hari ini dan menyiapkan pesanan.
          </p>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-7 flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder="nama@dapoer.id"
                aria-invalid={Boolean(errors.email)}
                {...register("email")}
              />
              {errors.email ? (
                <p className="text-xs font-medium text-brick">{errors.email.message}</p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="password">Kata sandi</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Kata sandi"
                  className="pr-12"
                  aria-invalid={Boolean(errors.password)}
                  {...register("password")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:text-foreground"
                  aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                >
                  {showPassword ? <EyeSlash size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.password ? (
                <p className="text-xs font-medium text-brick">
                  {errors.password.message}
                </p>
              ) : null}
            </div>

            {serverError ? (
              <div
                role="alert"
                className="rounded-xl border border-brick/20 bg-brick-soft px-3.5 py-3 text-xs leading-relaxed font-medium text-brick"
              >
                {serverError}
              </div>
            ) : null}

            <Button
              type="submit"
              size="lg"
              disabled={isSubmitting}
              className="mt-1 w-full justify-center"
            >
              {isSubmitting ? (
                <>
                  <CircleNotch size={18} className="animate-spin" />
                  Memeriksa akun…
                </>
              ) : (
                <>
                  Masuk ke toko
                  <ArrowRight size={18} weight="bold" />
                </>
              )}
            </Button>
          </form>

          {isDemoMode ? (
            <div className="mt-6 rounded-xl border border-dashed border-border bg-card/60 px-4 py-3.5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[0.62rem] font-bold tracking-[0.16em] text-muted-foreground uppercase">
                  Akun demo
                </p>
                <button
                  type="button"
                  onClick={() => {
                    reset(demoCredentials);
                    setServerError(null);
                  }}
                  className="text-[0.68rem] font-bold text-brand-deep underline-offset-2 hover:underline"
                >
                  Isi otomatis
                </button>
              </div>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                <dt className="text-muted-foreground">Email</dt>
                <dd className="font-semibold text-foreground">{demoCredentials.email}</dd>
                <dt className="text-muted-foreground">Sandi</dt>
                <dd className="font-semibold text-foreground">{demoCredentials.password}</dd>
              </dl>
            </div>
          ) : null}

          <p className="mt-6 text-center text-[0.68rem] leading-relaxed text-muted-foreground">
            Aplikasi ini membutuhkan koneksi internet. Data tidak tersimpan saat offline.
          </p>
        </div>
      </section>
    </div>
  );
}
