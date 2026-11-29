"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { logActivity, quote } from "@/lib/activity-log";
import { buatKodeVerifikasi, cekPasswordSaatIni, hashKodeVerifikasi } from "@/lib/auth/akun-keamanan";
import { accountLabel, isStaff } from "@/lib/auth/portal";
import { requireJemaat, type AuthUser } from "@/lib/auth/session";
import { menit, throttle, throttleSubject } from "@/lib/auth/throttle";
import { kodeEmailPemulihanMail, sendMail } from "@/lib/mail";
import { passwordBaruSchema } from "@/lib/password-rules";
import { isPortalInternalEmail, portalAuthEmail } from "@/lib/portal-login-domain";
import { cariAkunPortal, emailVerifikasi, setUserEmail } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * Akun Saya's account security (brief §17.5, stage 14f): Ganti Password and
 * Email Pemulihan. Every action re-checks the session (requireJemaat), and
 * none ever logs, stores, or returns a password or a code.
 */

const AKUN_PATH = "/jemaat/akun";
const GENERIC = "Terjadi kesalahan. Coba lagi beberapa saat lagi.";
const EMAIL_DIPAKAI = "Email sudah dipakai akun lain.";
const STAFF_EMAIL = "Email akun pengurus diatur oleh super admin lewat Pengguna, bukan dari Portal Jemaat.";

// ---------------------------------------------------------------------------
// Ganti Password
// ---------------------------------------------------------------------------

export type GantiPasswordAkunState = { error: string | null; sukses: string | null };

/**
 * Current password + new password + confirmation. The server re-verifies the
 * current password (throttled per account), sets the new one on this
 * session, signs out every other session of the account, and clears the
 * temporary-password flags.
 */
export async function gantiPasswordAkun(
  _previous: GantiPasswordAkunState,
  formData: FormData,
): Promise<GantiPasswordAkunState> {
  const user = await requireJemaat();
  const saatIni = String(formData.get("current") ?? "");
  if (!saatIni) return { error: "Masukkan password saat ini.", sukses: null };
  const parsed = passwordBaruSchema(user.username).safeParse({
    password: String(formData.get("password") ?? ""),
    confirm: String(formData.get("confirm") ?? ""),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Password tidak valid.", sukses: null };
  if (parsed.data.password === saatIni) {
    return { error: "Password baru harus berbeda dari password saat ini.", sukses: null };
  }

  const supabase = await createClient();
  const salah = await cekPasswordSaatIni(supabase, user, saatIni);
  if (salah) return { error: salah, sukses: null };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return { error: "Password baru harus berbeda dari password saat ini.", sukses: null };
    if (error.code === "weak_password") return { error: "Password terlalu lemah. Pakai gabungan huruf dan angka.", sukses: null };
    console.error("[akun] updateUser failed:", error.code ?? error.status);
    return { error: "Gagal menyimpan password. Coba lagi.", sukses: null };
  }

  // The password changed; what follows never undoes that, so failures only warn.
  let peringatan = "";
  const others = await supabase.auth.signOut({ scope: "others" });
  if (others.error) {
    console.error("[akun] signing out other sessions failed:", others.error.code ?? others.error.status);
    peringatan = " Perangkat lain belum berhasil dikeluarkan; keluar dan masuk kembali di perangkat ini untuk mencoba lagi.";
  }
  const cleared = await supabase.rpc("selesai_ganti_password_sementara");
  if (cleared.error) console.error("[akun] clearing the temporary-password flags failed:", cleared.error.code);

  await logActivity({ supabase, user, module: "akun", activity: "Mengganti password" });
  return {
    error: null,
    sukses: peringatan ? `Password berhasil diganti.${peringatan}` : "Password berhasil diganti. Perangkat lain sudah dikeluarkan.",
  };
}

// ---------------------------------------------------------------------------
// Email Pemulihan
// ---------------------------------------------------------------------------

export type EmailPemulihanState = {
  error: string | null;
  sukses: string | null;
  /** A code is waiting for this address (the form's second step). */
  menungguKode: { email: string; kedaluwarsa: string } | null;
};

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Email terlalu panjang.")
  .pipe(z.email({ error: "Format email tidak valid." }));

function kosong(partial: Partial<EmailPemulihanState>): EmailPemulihanState {
  return { error: null, sukses: null, menungguKode: null, ...partial };
}

/** A username account still on its internal address has no email pemulihan (null). */
function emailPemulihanSaatIni(user: AuthUser): string | null {
  return isPortalInternalEmail(user.email) ? null : user.email;
}

/**
 * Step 1: email + current password. Sends a 6-digit code (15 minutes, 5
 * attempts) to that address through the project's SMTP. Resending is
 * limited to 1 per minute and 5 per hour. Whether the address is used by
 * another account is only said after the code proves the mailbox (step 2),
 * so this form can't be used to probe addresses.
 */
export async function kirimKodeEmail(_previous: EmailPemulihanState, formData: FormData): Promise<EmailPemulihanState> {
  const user = await requireJemaat();
  if (isStaff(user)) return kosong({ error: STAFF_EMAIL });
  const email = emailSchema.safeParse(formData.get("email") ?? "");
  if (!email.success) return kosong({ error: email.error.issues[0]?.message ?? "Format email tidak valid." });
  const password = String(formData.get("current") ?? "");
  if (!password) return kosong({ error: "Masukkan password saat ini." });
  if (isPortalInternalEmail(email.data)) return kosong({ error: "Pakai alamat email pribadi Anda." });
  if (email.data === user.email.toLowerCase()) return kosong({ error: "Email ini sudah terpasang di akun Anda." });

  const supabase = await createClient();
  const salah = await cekPasswordSaatIni(supabase, user, password);
  if (salah) return kosong({ error: salah });

  const wait = await throttle(
    supabase,
    [{ bucket: "email_verif_kirim", subject: throttleSubject("akun", user.id) }],
    true,
  );
  if (wait > 0) return kosong({ error: `Kode baru bisa dikirim lagi dalam ${menit(wait)}.` });

  const kode = buatKodeVerifikasi();
  let kedaluwarsa: string;
  try {
    kedaluwarsa = await emailVerifikasi.simpan(user.id, email.data, hashKodeVerifikasi(user.id, kode));
  } catch (error) {
    console.error("[akun]", error instanceof Error ? error.message : "email_verifikasi_simpan failed");
    return kosong({ error: GENERIC });
  }

  const sent = await sendMail(kodeEmailPemulihanMail({ to: email.data, kode, akun: accountLabel(user) }));
  if (!sent) {
    await emailVerifikasi.hapus(user.id).catch((error: unknown) => {
      console.error("[akun]", error instanceof Error ? error.message : "email_verifikasi_hapus failed");
    });
    return kosong({ error: "Kode gagal dikirim. Periksa alamat email, atau coba lagi beberapa saat lagi." });
  }

  await logActivity({ supabase, user, module: "akun", activity: `Mengirim kode verifikasi email pemulihan ke ${quote(email.data)}` });
  return kosong({ menungguKode: { email: email.data, kedaluwarsa } });
}

/**
 * Step 2: the code. Right → the account's auth email becomes that address
 * (admin API, already confirmed; profiles.email follows), and the pending
 * row is gone. Wrong → attempts left; after 5, or past 15 minutes, a new
 * code is needed.
 */
export async function verifikasiKodeEmail(_previous: EmailPemulihanState, formData: FormData): Promise<EmailPemulihanState> {
  const user = await requireJemaat();
  if (isStaff(user)) return kosong({ error: STAFF_EMAIL });
  const menunggu = {
    email: String(formData.get("email") ?? ""),
    kedaluwarsa: String(formData.get("kedaluwarsa") ?? ""),
  };
  const kode = String(formData.get("kode") ?? "").replace(/\s+/g, "");
  if (!/^[0-9]{6}$/.test(kode)) return kosong({ error: "Kode terdiri dari 6 angka.", menungguKode: menunggu });

  let hasil: Awaited<ReturnType<typeof emailVerifikasi.cek>>;
  try {
    hasil = await emailVerifikasi.cek(user.id, hashKodeVerifikasi(user.id, kode));
  } catch (error) {
    console.error("[akun]", error instanceof Error ? error.message : "email_verifikasi_cek failed");
    return kosong({ error: GENERIC, menungguKode: menunggu });
  }
  switch (hasil.status) {
    case "salah":
      return kosong({ error: `Kode salah. Sisa ${hasil.sisa} percobaan.`, menungguKode: menunggu });
    case "habis":
      return kosong({ error: "Kode salah 5 kali. Minta kode baru." });
    case "kedaluwarsa":
      return kosong({ error: "Kode sudah kedaluwarsa. Minta kode baru." });
    case "tidak_ada":
      return kosong({ error: "Tidak ada kode yang aktif. Minta kode baru." });
  }

  // The code proved the mailbox; only now is it said whether another account has the address.
  // GoTrue answers a taken email with a bare 500, so the lookup decides (before, and again after a failure).
  const dipakaiAkunLain = async () => {
    const pemilik = await cariAkunPortal({ email: hasil.email });
    return pemilik !== null && pemilik.userId !== user.id;
  };
  try {
    if (await dipakaiAkunLain()) return kosong({ error: EMAIL_DIPAKAI });
  } catch (error) {
    console.error("[akun]", error instanceof Error ? error.message : "cari_akun_portal failed");
    return kosong({ error: GENERIC });
  }
  const set = await setUserEmail(user.id, hasil.email);
  if (!set.ok) {
    if (set.reason === "taken" || (await dipakaiAkunLain().catch(() => false))) return kosong({ error: EMAIL_DIPAKAI });
    console.error("[akun] setting the email failed:", set.message);
    return kosong({ error: GENERIC });
  }

  const supabase = await createClient();
  const sebelumnya = emailPemulihanSaatIni(user);
  await logActivity({
    supabase,
    user,
    module: "akun",
    activity: sebelumnya
      ? `Mengganti email pemulihan menjadi ${quote(hasil.email)}`
      : `Memasang email pemulihan ${quote(hasil.email)}`,
  });
  revalidatePath(AKUN_PATH);
  return kosong({ sukses: `Email pemulihan ${hasil.email} terpasang. Anda juga bisa masuk dengan email ini.` });
}

/**
 * Removes the email pemulihan of a username account (current password
 * required): its auth email goes back to the internal address. Accounts
 * without a username keep their email (it is their only login).
 */
export async function hapusEmailPemulihan(_previous: EmailPemulihanState, formData: FormData): Promise<EmailPemulihanState> {
  const user = await requireJemaat();
  if (isStaff(user)) return kosong({ error: STAFF_EMAIL });
  const sebelumnya = emailPemulihanSaatIni(user);
  if (!user.username || !sebelumnya) return kosong({ error: "Akun ini tidak punya email pemulihan yang bisa dihapus." });
  const password = String(formData.get("current") ?? "");
  if (!password) return kosong({ error: "Masukkan password saat ini." });

  const supabase = await createClient();
  const salah = await cekPasswordSaatIni(supabase, user, password);
  if (salah) return kosong({ error: salah });

  const set = await setUserEmail(user.id, portalAuthEmail(user.username));
  if (!set.ok) {
    console.error("[akun] removing the email failed:", set.message);
    return kosong({ error: GENERIC });
  }
  await logActivity({ supabase, user, module: "akun", activity: `Menghapus email pemulihan ${quote(sebelumnya)}` });
  revalidatePath(AKUN_PATH);
  return kosong({ sukses: "Email pemulihan dihapus. Masuk dengan username seperti biasa." });
}

/** One entry point for the Email Pemulihan form, by `intent` (kirim / verifikasi / hapus). */
export async function emailPemulihan(previous: EmailPemulihanState, formData: FormData): Promise<EmailPemulihanState> {
  switch (formData.get("intent")) {
    case "kirim":
      return kirimKodeEmail(previous, formData);
    case "verifikasi":
      return verifikasiKodeEmail(previous, formData);
    case "hapus":
      return hapusEmailPemulihan(previous, formData);
    default:
      return kosong({ error: GENERIC });
  }
}
