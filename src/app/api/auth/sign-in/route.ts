import { NextResponse, type NextRequest } from "next/server";
import { createAuthActions } from "@insforge/sdk/ssr";

type SignInBody = {
  email?: unknown;
  password?: unknown;
};

export async function POST(request: NextRequest) {
  let body: SignInBody | null = null;

  try {
    body = (await request.json()) as SignInBody;
  } catch {
    body = null;
  }

  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";

  if (!email || !password) {
    return NextResponse.json(
      { message: "Email dan kata sandi wajib diisi." },
      { status: 400 }
    );
  }

  const response = NextResponse.json({ ok: true });

  const auth = createAuthActions({
    requestCookies: request.cookies,
    responseCookies: response.cookies,
  });

  const { data, error } = await auth.signInWithPassword({ email, password });

  if (error || !data?.user) {
    return NextResponse.json(
      {
        message:
          error?.statusCode === 403
            ? "Email belum diverifikasi. Hubungi pemilik toko."
            : "Email atau kata sandi tidak cocok.",
      },
      { status: error?.statusCode && error.statusCode < 500 ? error.statusCode : 401 }
    );
  }

  return NextResponse.json(
    {
      user: {
        id: data.user.id,
        email: data.user.email,
        name: data.user.profile?.name ?? data.user.email.split("@")[0],
      },
    },
    { headers: response.headers }
  );
}
