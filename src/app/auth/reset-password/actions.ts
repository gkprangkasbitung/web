"use server";

import { redirect } from "next/navigation";

import { logActivity } from "@/lib/activity-log";
import { homePath, NO_ACCESS_PATH } from "@/lib/auth/portal";
import { sesiResetBerlaku } from "@/lib/auth/reset-session";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { passwordBaruSchema } from "@/lib/password-rules";
import { createClient } from "@/lib/supabase/server";

import { TAUTAN_TIDAK_BERLAKU } from "./copy";

export type ResetPasswordState = { error: string | null };

/**
 * The new password after Lupa Password (brief §17.5), on the session the
 * emailed link opened: same rules as Ganti Password, then the
 * temporary-password flags are cleared (selesai_reset_password, which again
 * checks the session came from the link in the last hour), every other
 * session is signed out, and the account continues to its home. Neither
 * password is logged or echoed.
 */
export async function resetPassword(_previous: ResetPasswordState, formData: FormData): Promise<ResetPasswordState> {
  const user = await getAuthenticatedUser();
  if (!user) return { error: TAUTAN_TIDAK_BERLAKU };
  const supabase = await createClient();
  if (!(await sesiResetBerlaku(supabase))) return { error: TAUTAN_TIDAK_BERLAKU };

  const parsed = passwordBaruSchema(user.username).safeParse({
    password: String(formData.get("password") ?? ""),
    confirm: String(formData.get("confirm") ?? ""),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Password tidak valid." };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return { error: "Password baru harus berbeda dari password lama." };
    if (error.code === "weak_password") return { error: "Password terlalu lemah. Pakai gabungan huruf dan angka." };
    console.error("[reset-password] updateUser failed:", error.code ?? error.status);
    return { error: "Gagal menyimpan password. Coba lagi." };
  }

  const cleared = await supabase.rpc("selesai_reset_password");
  if (cleared.error) {
    // The password did change; signing in with it works, the flag stays until the next reset.
    console.error("[reset-password] selesai_reset_password failed:", cleared.error.code);
    return { error: "Password tersimpan, tapi gagal melanjutkan. Masuk kembali dengan password baru." };
  }
  const others = await supabase.auth.signOut({ scope: "others" });
  if (others.error) console.error("[reset-password] signing out other sessions failed:", others.error.code ?? others.error.status);

  await logActivity({ supabase, user, module: "akun", activity: "Mengatur ulang password lewat email" });
  redirect(homePath(user) ?? NO_ACCESS_PATH);
}
