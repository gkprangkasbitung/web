import "server-only";

import nodemailer from "nodemailer";

/**
 * The app's own mail (stage 14f: the Email Pemulihan code, brief §17.5),
 * through the project's SMTP: the same provider and sender that Supabase
 * Auth uses (docs/deploy-checklist.md §4). Server-only env:
 *
 *   SMTP_HOST, SMTP_PORT (default 587), SMTP_USER, SMTP_PASS (both optional,
 *   for an open relay like Mailpit), SMTP_FROM ("Nama <alamat>"),
 *   SMTP_SECURE ("true" for implicit TLS, usually port 465).
 *
 * Locally SMTP_HOST=127.0.0.1 and SMTP_PORT=54325 deliver to Mailpit
 * (supabase/config.toml [local_smtp] smtp_port).
 *
 * Nothing about a message's content is ever logged: a failure logs the
 * transport's error code only.
 */
type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  auth?: { user: string; pass: string };
  from: string;
};

export function smtpConfig(env: NodeJS.ProcessEnv = process.env): SmtpConfig | null {
  const host = env.SMTP_HOST?.trim();
  const from = env.SMTP_FROM?.trim();
  if (!host || !from) return null;
  const port = Number(env.SMTP_PORT ?? 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS;
  return {
    host,
    port,
    secure: env.SMTP_SECURE === "true",
    ...(user && pass ? { auth: { user, pass } } : {}),
    from,
  };
}

type Transport = ReturnType<typeof nodemailer.createTransport>;

let cached: { key: string; transport: Transport } | null = null;

function transport(config: SmtpConfig): Transport {
  const key = JSON.stringify([config.host, config.port, config.secure, config.auth?.user]);
  if (cached?.key !== key) {
    cached = {
      key,
      transport: nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        auth: config.auth,
        // Never log messages or the SMTP conversation (it would carry the code).
        logger: false,
        debug: false,
        connectionTimeout: 10_000,
        socketTimeout: 15_000,
      }),
    };
  }
  return cached.transport;
}

export type Mail = { to: string; subject: string; text: string; html: string };

/** Sends one message; false (with only an error code in the log) when it couldn't. */
export async function sendMail(mail: Mail): Promise<boolean> {
  const config = smtpConfig();
  if (!config) {
    console.error("[mail] SMTP_HOST and SMTP_FROM must be set to send email.");
    return false;
  }
  try {
    await transport(config).sendMail({ from: config.from, ...mail });
    return true;
  } catch (error) {
    const code = (error as { code?: unknown; responseCode?: unknown }) ?? {};
    console.error("[mail] sending failed:", String(code.code ?? code.responseCode ?? "unknown"));
    return false;
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/** The Email Pemulihan code message, in Bahasa Indonesia (§17.5). */
export function kodeEmailPemulihanMail({ to, kode, akun }: { to: string; kode: string; akun: string }): Mail {
  const subject = "Kode verifikasi email Portal Jemaat GKP Rangkasbitung";
  const text = [
    `Kode verifikasi Anda: ${kode}`,
    "",
    `Masukkan kode ini di halaman Akun Saya Portal Jemaat untuk memasang ${to} sebagai email pemulihan akun ${akun}.`,
    "Kode berlaku 15 menit dan hanya bisa dipakai sekali.",
    "",
    "Kalau Anda tidak meminta kode ini, abaikan email ini. Jangan berikan kode ini kepada siapa pun, termasuk panitia atau sekretariat.",
    "",
    "GKP Rangkasbitung",
  ].join("\n");
  const html = `<h2>Kode verifikasi email</h2>
<p>Masukkan kode ini di halaman Akun Saya Portal Jemaat untuk memasang <strong>${escapeHtml(to)}</strong> sebagai email pemulihan akun <strong>${escapeHtml(akun)}</strong>:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:6px;font-family:monospace">${escapeHtml(kode)}</p>
<p>Kode berlaku 15 menit dan hanya bisa dipakai sekali.</p>
<p>Kalau Anda tidak meminta kode ini, abaikan email ini. Jangan berikan kode ini kepada siapa pun, termasuk panitia atau sekretariat.</p>
<p>GKP Rangkasbitung</p>`;
  return { to, subject, text, html };
}
