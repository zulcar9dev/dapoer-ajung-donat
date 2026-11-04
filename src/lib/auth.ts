import type { Session } from "./types";

export const SESSION_COOKIE = "dapoer_session";
const MAX_AGE = 60 * 60 * 24 * 7;

export function saveSession(session: Session) {
  if (typeof document === "undefined") return;
  const value = encodeURIComponent(JSON.stringify(session));
  document.cookie = `${SESSION_COOKIE}=${value}; path=/; max-age=${MAX_AGE}; samesite=lax`;
}

export function readSession(): Session | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${SESSION_COOKIE}=`));

  if (!match) return null;

  try {
    return JSON.parse(decodeURIComponent(match.slice(SESSION_COOKIE.length + 1))) as Session;
  } catch {
    return null;
  }
}

export function clearSession() {
  if (typeof document === "undefined") return;
  document.cookie = `${SESSION_COOKIE}=; path=/; max-age=0; samesite=lax`;
}
