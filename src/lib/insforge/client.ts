import { createBrowserClient } from "@insforge/sdk/ssr";

let client: ReturnType<typeof createBrowserClient> | undefined;

/**
 * Klien InsForge untuk komponen browser.
 * Dibuat sekali agar token, refresh, dan status realtime tetap konsisten.
 */
export function getInsForgeBrowserClient() {
  if (!client) {
    client = createBrowserClient();
  }

  return client;
}
