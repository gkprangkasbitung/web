"use client";

import { Loader2Icon } from "lucide-react";
import { useActionState, useState } from "react";

import {
  emailPemulihan,
  gantiPasswordAkun,
  type EmailPemulihanState,
  type GantiPasswordAkunState,
} from "@/app/jemaat/(portal)/akun/actions";
import { PortalAlert } from "@/components/portal/portal-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatTimeWib } from "@/lib/dates";
import { PASSWORD_HINT } from "@/lib/password-rules";

import { jemaatButtonClass, jemaatFieldClass } from "./control-classes";

function Field({
  id,
  label,
  hint,
  errorId,
  invalid,
  ...input
}: {
  id: string;
  label: string;
  hint?: string;
  errorId: string;
  invalid: boolean;
} & React.ComponentProps<typeof Input>) {
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        autoCapitalize="none"
        aria-invalid={invalid || undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(" ")}
        className={jemaatFieldClass}
        {...input}
      />
      {hint && (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Ganti Password (brief §17.5): current, new, confirmation. The fields clear after every submit. */
export function GantiPasswordAkunForm() {
  const [state, formAction, pending] = useActionState<GantiPasswordAkunState, FormData>(gantiPasswordAkun, {
    error: null,
    sukses: null,
  });
  const errorId = "ganti-password-akun-error";
  const invalid = Boolean(state.error);
  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      <PortalAlert id={errorId} tone="error">
        {state.error}
      </PortalAlert>
      <PortalAlert tone="info">{state.sukses}</PortalAlert>
      <Field
        id="akun-password-saat-ini"
        name="current"
        type="password"
        label="Password saat ini"
        autoComplete="current-password"
        required
        errorId={errorId}
        invalid={invalid}
      />
      <Field
        id="akun-password-baru"
        name="password"
        type="password"
        label="Password baru"
        autoComplete="new-password"
        hint={PASSWORD_HINT}
        required
        errorId={errorId}
        invalid={invalid}
      />
      <Field
        id="akun-password-ulang"
        name="confirm"
        type="password"
        label="Ulangi password baru"
        autoComplete="new-password"
        required
        errorId={errorId}
        invalid={invalid}
      />
      <Button type="submit" disabled={pending} className={`${jemaatButtonClass} w-fit`}>
        {pending && <Loader2Icon aria-hidden="true" className="motion-safe:animate-spin" />}
        Ganti Password
      </Button>
    </form>
  );
}

/**
 * Email Pemulihan (brief §17.5): email + current password → a 6-digit code
 * by email → the code. `menunggu` is a code still pending from an earlier
 * visit. Removing it (username accounts only) asks for the password too.
 */
export function EmailPemulihanSection({
  emailSaatIni,
  bisaDihapus,
  menunggu,
}: {
  /** The account's email pemulihan, or null while it has none. */
  emailSaatIni: string | null;
  /** A username account can fall back to its username; an email account can't remove its only email. */
  bisaDihapus: boolean;
  menunggu: { email: string; kedaluwarsa: string } | null;
}) {
  const [state, formAction, pending] = useActionState<EmailPemulihanState, FormData>(emailPemulihan, {
    error: null,
    sukses: null,
    menungguKode: menunggu,
  });
  // "Ganti email / kirim ulang" goes back to step 1 without a request; the next submit replaces the old code.
  const [langkahSatu, setLangkahSatu] = useState(false);
  const [mode, setMode] = useState<"ganti" | "hapus">("ganti");
  const errorId = "email-pemulihan-error";
  const invalid = Boolean(state.error);
  const kode = !langkahSatu ? state.menungguKode : null;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-0.5">
        <span className="text-sm text-muted-foreground">Email pemulihan</span>
        <span className="text-base font-medium break-all">{emailSaatIni ?? "Belum dipasang"}</span>
      </div>
      <PortalAlert id={errorId} tone="error">
        {state.error}
      </PortalAlert>
      <PortalAlert tone="info">{state.sukses}</PortalAlert>

      {kode ? (
        <form action={formAction} noValidate className="flex flex-col gap-5">
          <input type="hidden" name="intent" value="verifikasi" />
          <input type="hidden" name="email" value={kode.email} />
          <input type="hidden" name="kedaluwarsa" value={kode.kedaluwarsa} />
          <p className="text-base">
            Kode 6 angka sudah dikirim ke <span className="font-medium break-all">{kode.email}</span>
            {kode.kedaluwarsa && <> dan berlaku sampai pukul {formatTimeWib(kode.kedaluwarsa)}</>}. Periksa juga folder
            Spam.
          </p>
          <Field
            id="email-pemulihan-kode"
            name="kode"
            label="Kode verifikasi"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            required
            errorId={errorId}
            invalid={invalid}
          />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={pending} className={jemaatButtonClass}>
              {pending && <Loader2Icon aria-hidden="true" className="motion-safe:animate-spin" />}
              Verifikasi
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              className={jemaatButtonClass}
              onClick={() => {
                setMode("ganti");
                setLangkahSatu(true);
              }}
            >
              Ganti email / kirim ulang kode
            </Button>
          </div>
        </form>
      ) : mode === "hapus" ? (
        <form action={formAction} noValidate className="flex flex-col gap-5">
          <input type="hidden" name="intent" value="hapus" />
          <p className="text-base">
            Setelah dihapus, Anda masuk dengan username saja, dan &quot;Lupa password?&quot; tidak bisa dipakai sampai
            email dipasang lagi.
          </p>
          <Field
            id="email-pemulihan-hapus-password"
            name="current"
            type="password"
            label="Password saat ini"
            autoComplete="current-password"
            required
            errorId={errorId}
            invalid={invalid}
          />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" variant="destructive" disabled={pending} className={jemaatButtonClass}>
              {pending && <Loader2Icon aria-hidden="true" className="motion-safe:animate-spin" />}
              Hapus Email Pemulihan
            </Button>
            <Button type="button" variant="outline" disabled={pending} className={jemaatButtonClass} onClick={() => setMode("ganti")}>
              Batal
            </Button>
          </div>
        </form>
      ) : (
        <form
          action={(formData) => {
            setLangkahSatu(false);
            formAction(formData);
          }}
          noValidate
          className="flex flex-col gap-5"
        >
          <input type="hidden" name="intent" value="kirim" />
          <p className="text-base text-muted-foreground">
            Dengan email pemulihan, Anda bisa mengatur ulang password sendiri lewat &quot;Lupa password?&quot; dan masuk
            dengan email. Kami mengirim kode ke email itu untuk memastikan email milik Anda.
          </p>
          <Field
            id="email-pemulihan-email"
            name="email"
            type="email"
            inputMode="email"
            label={emailSaatIni ? "Email pemulihan baru" : "Email"}
            autoComplete="email"
            placeholder="nama@email.com"
            required
            errorId={errorId}
            invalid={invalid}
          />
          <Field
            id="email-pemulihan-password"
            name="current"
            type="password"
            label="Password saat ini"
            autoComplete="current-password"
            required
            errorId={errorId}
            invalid={invalid}
          />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={pending} className={jemaatButtonClass}>
              {pending && <Loader2Icon aria-hidden="true" className="motion-safe:animate-spin" />}
              Kirim Kode
            </Button>
            {emailSaatIni && bisaDihapus && (
              <Button type="button" variant="outline" disabled={pending} className={jemaatButtonClass} onClick={() => setMode("hapus")}>
                Hapus email pemulihan
              </Button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
