import { NextResponse } from "next/server";
import { hash } from "@node-rs/argon2";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";

/**
 * Kelola anggota tim toko. Hanya pemilik (owner) yang boleh mengundang,
 * mengubah peran, atau menghapus anggota. Penegakan peran untuk aksi
 * operasional dilakukan oleh trigger database (role_guard), bukan di sini.
 */

const PERAN_BARU = ["admin", "kasir"] as const;
type PeranBaru = (typeof PERAN_BARU)[number];

function errorResponse(code: string, message: string, status: number) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

function textField(body: Record<string, unknown>, key: string): string {
  const value = body[key];
  return typeof value === "string" ? value : "";
}

export async function POST(request: Request) {
  const session = await auth();
  const callerId = session?.user?.id;
  if (!callerId) {
    return errorResponse("UNAUTHENTICATED", "Sesi berakhir. Silakan masuk kembali.", 401);
  }

  const membership = await prisma.storeMember.findFirst({
    where: { userId: callerId },
    orderBy: { createdAt: "asc" },
  });

  if (!membership || membership.role !== "owner") {
    return errorResponse(
      "FORBIDDEN",
      "Hanya pemilik toko yang dapat mengelola anggota tim.",
      403
    );
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return errorResponse("VALIDATION", "Data tidak valid.", 400);
  }

  const aksi = textField(body, "aksi");
  const storeId = membership.storeId;

  try {
    if (aksi === "undang") {
      const email = textField(body, "email").trim().toLowerCase();
      const nama = textField(body, "nama").trim();
      const password = textField(body, "password");
      const peran = textField(body, "peran") as PeranBaru;

      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        return errorResponse("VALIDATION", "Email tidak valid.", 400);
      }
      if (nama.length < 2) {
        return errorResponse("VALIDATION", "Nama minimal 2 karakter.", 400);
      }
      if (!(PERAN_BARU as readonly string[]).includes(peran)) {
        return errorResponse("VALIDATION", "Peran harus admin atau kasir.", 400);
      }

      const targetId = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`select set_config('app.user_id', ${callerId}, true)`;

        let user = await tx.user.findUnique({ where: { email } });
        if (user && user.id === callerId) {
          throw new Error("Anda sudah menjadi anggota toko ini.");
        }

        const existingMember = user
          ? await tx.storeMember.findFirst({
              where: { storeId, userId: user.id },
            })
          : null;
        if (existingMember) {
          throw new Error("Email ini sudah menjadi anggota toko.");
        }

        if (!user) {
          if (password.length < 8) {
            throw new Error("Kata sandi sementara minimal 8 karakter.");
          }
          user = await tx.user.create({
            data: {
              email,
              name: nama,
              passwordHash: await hash(password),
            },
          });
        }

        await tx.storeMember.create({
          data: { storeId, userId: user.id, role: peran },
        });
        return user.id;
      });

      void targetId;
      return NextResponse.json({ ok: true });
    }

    if (aksi === "peran") {
      const targetUserId = textField(body, "userId");
      const peran = textField(body, "peran") as PeranBaru;

      if (!targetUserId || targetUserId === callerId) {
        return errorResponse("VALIDATION", "Peran anggota lain yang diubah.", 400);
      }
      if (!(PERAN_BARU as readonly string[]).includes(peran)) {
        return errorResponse("VALIDATION", "Peran harus admin atau kasir.", 400);
      }

      const target = await prisma.storeMember.findFirst({
        where: { storeId, userId: targetUserId },
      });
      if (!target) return errorResponse("NOT_FOUND", "Anggota tidak ditemukan.", 404);
      if (target.role === "owner") {
        return errorResponse("VALIDATION", "Peran pemilik tidak dapat diubah.", 400);
      }

      await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`select set_config('app.user_id', ${callerId}, true)`;
        await tx.storeMember.update({
          where: { storeId_userId: { storeId, userId: targetUserId } },
          data: { role: peran },
        });
      });
      return NextResponse.json({ ok: true });
    }

    if (aksi === "hapus") {
      const targetUserId = textField(body, "userId");

      if (!targetUserId || targetUserId === callerId) {
        return errorResponse("VALIDATION", "Anggota lain yang dihapus.", 400);
      }

      const target = await prisma.storeMember.findFirst({
        where: { storeId, userId: targetUserId },
      });
      if (!target) return errorResponse("NOT_FOUND", "Anggota tidak ditemukan.", 404);
      if (target.role === "owner") {
        return errorResponse("VALIDATION", "Pemilik toko tidak dapat dihapus.", 400);
      }

      await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`select set_config('app.user_id', ${callerId}, true)`;
        await tx.storeMember.delete({
          where: { storeId_userId: { storeId, userId: targetUserId } },
        });
      });
      return NextResponse.json({ ok: true });
    }

    return errorResponse("VALIDATION", "Aksi tidak dikenal.", 400);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Permintaan gagal diproses.";
    const friendly =
      message.includes("sudah menjadi anggota") ||
      message.includes("sudah menjadi") ||
      message.includes("minimal 8")
        ? message
        : "Permintaan gagal diproses. Coba lagi.";
    return errorResponse("VALIDATION", friendly, 400);
  }
}
