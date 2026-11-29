import "server-only";

import { createClient } from "@supabase/supabase-js";

import { supabaseEnv } from "@/lib/supabase/env";
import type { Database } from "@/types/database";

/** A client with no cookies and no stored session: nothing it does touches the visitor's own session. */
function statelessClient() {
  const { url, anonKey } = supabaseEnv();
  return createClient<Database>(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, flowType: "implicit" },
  });
}

export type VerifyPasswordResult = "ok" | "wrong" | "rate_limited" | "failed";

/**
 * Re-checks the signed-in account's current password (brief §17.5) with a
 * password sign-in on a stateless client, then revokes the session that
 * sign-in created, so the check leaves nothing behind. The visitor's own
 * session is untouched. Never logs the password.
 */
export async function verifyCurrentPassword(email: string, password: string): Promise<VerifyPasswordResult> {
  const client = statelessClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    if (error?.status === 429) return "rate_limited";
    if (!error || error.code === "invalid_credentials" || error.status === 400) return "wrong";
    console.error("[verify-password] sign-in failed:", error.code ?? error.status);
    return "failed";
  }
  const { error: signOutError } = await client.auth.signOut({ scope: "local" });
  if (signOutError) console.error("[verify-password] revoking the check's session failed:", signOutError.code ?? signOutError.status);
  return "ok";
}

/**
 * Supabase's reset-password email (Lupa Password, §17.5). The link itself is
 * built by the Reset Password template from the Site URL; `redirectTo` must
 * be in the project's Redirect URLs (docs/deploy-checklist.md). Runs on a
 * stateless client in the implicit flow: there is no PKCE verifier to keep,
 * so the link works on any device.
 */
export async function sendPasswordResetEmail(email: string, redirectTo: string): Promise<boolean> {
  const { error } = await statelessClient().auth.resetPasswordForEmail(email, { redirectTo });
  if (error) {
    console.error("[lupa-password] resetPasswordForEmail failed:", error.code ?? error.status);
    return false;
  }
  return true;
}
