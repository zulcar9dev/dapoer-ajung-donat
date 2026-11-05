import { cookies } from "next/headers";
import { createServerClient } from "@insforge/sdk/ssr";

/**
 * Klien InsForge untuk Server Component, Route Handler, dan Server Action.
 * Access token dibaca dari cookie; refresh token tetap milik server.
 */
export async function createInsForgeServerClient() {
  return createServerClient({
    cookies: await cookies(),
  });
}
