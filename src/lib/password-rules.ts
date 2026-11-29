import { z } from "zod";

/**
 * Password rules of the Portal Jemaat (brief §17.5): at least 8 characters
 * (at most 72, bcrypt's limit), not the username, and not a common password.
 * Used by Ganti Password, the forced change after a temporary password, and
 * /auth/reset-password. Client-safe, so a form can show the same message.
 */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

export const PASSWORD_HINT = "Minimal 8 karakter, bukan username Anda, dan bukan password yang umum dipakai.";

/**
 * Passwords people pick first, compared case-insensitively and after
 * removing spaces: the usual international lists plus Indonesian and church
 * words. Short on purpose (a handful of guesses is what the login lockout
 * allows); anything here would be among the first tried.
 */
const PASSWORD_UMUM = new Set([
  "12345678", "123456789", "1234567890", "0123456789", "87654321", "11111111", "00000000", "12341234",
  "11223344", "12121212", "88888888", "99999999", "123123123", "1q2w3e4r", "1qaz2wsx", "qwertyui",
  "qwerty123", "qwertyuiop", "asdfghjk", "asdfasdf", "zxcvbnm1", "password", "password1", "password123",
  "passw0rd", "p@ssw0rd", "iloveyou", "sunshine", "princess", "football", "baseball", "welcome1",
  "abc12345", "abcd1234", "aaaaaaaa", "letmein1", "superman", "trustno1", "admin123", "changeme",
  "rahasia", "rahasia1", "rahasia123", "katasandi", "katasandi1", "sandi123", "bismillah", "sayang123",
  "sayangku", "cintaku", "indonesia", "indonesia1", "merdeka45", "jakarta1", "bandung1", "banten123",
  "rangkasbitung", "lebak123", "gereja123", "gerejaku", "jemaat123", "jesuschrist", "yesus123",
  "yesuskristus", "tuhanyesus", "haleluya", "haleluyah", "hallelujah", "amin1234", "immanuel",
  "imanuel1", "gkp12345", "gkprangkasbitung", "portaljemaat", "majelis1", "pemilihan",
]);

function normalisasi(value: string): string {
  return value.toLowerCase().replace(/\s+/g, "");
}

export function passwordUmum(password: string): boolean {
  return PASSWORD_UMUM.has(normalisasi(password));
}

/** The first rule a new password breaks, or null. `username` is the account's (null for an email account). */
export function passwordBaruError(password: string, username: string | null): string | null {
  if (password.length < PASSWORD_MIN) return `Password minimal ${PASSWORD_MIN} karakter.`;
  if (password.length > PASSWORD_MAX) return `Password maksimal ${PASSWORD_MAX} karakter.`;
  if (username && normalisasi(password) === normalisasi(username)) return "Password tidak boleh sama dengan username.";
  if (passwordUmum(password)) return "Password ini terlalu umum dan mudah ditebak. Pilih password lain.";
  return null;
}

/** New password + confirmation, checked against the rules above. */
export function passwordBaruSchema(username: string | null) {
  return z
    .object({ password: z.string(), confirm: z.string() })
    .superRefine((value, context) => {
      const error = passwordBaruError(value.password, username);
      if (error) context.addIssue({ code: "custom", message: error, path: ["password"] });
      else if (value.password !== value.confirm) {
        context.addIssue({ code: "custom", message: "Konfirmasi password tidak sama.", path: ["confirm"] });
      }
    });
}
