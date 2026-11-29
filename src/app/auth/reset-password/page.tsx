import type { Metadata } from "next";
import Link from "next/link";

import { PortalAlert } from "@/components/portal/portal-alert";
import { PortalFormHeading, PortalSplitLayout, portalLinkClass } from "@/components/portal/portal-split-layout";
import { accountLabel } from "@/lib/auth/portal";
import { sesiResetBerlaku } from "@/lib/auth/reset-session";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

import { TAUTAN_TIDAK_BERLAKU } from "./copy";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "Atur Ulang Password" };

/**
 * Where the Lupa Password email lands (brief §17.5), through /auth/callback,
 * which turned the link into a session. Without a session from a link opened
 * in the last hour, only a notice and the way back to "Lupa password?".
 */
export default async function ResetPasswordPage() {
  const user = await getAuthenticatedUser();
  const berlaku = user ? await sesiResetBerlaku(await createClient()) : false;

  return (
    <PortalSplitLayout
      variant="jemaat"
      eyebrow="Portal Jemaat"
      headline="Buat password baru"
      description="Password baru menggantikan password lama di semua perangkat."
    >
      <PortalFormHeading title="Atur Ulang Password">
        {user && berlaku ? (
          <p>
            Buat password baru untuk akun <span className="font-medium text-foreground">{accountLabel(user)}</span>.
          </p>
        ) : (
          <p>Tautan ini tidak bisa dipakai lagi.</p>
        )}
      </PortalFormHeading>
      {user && berlaku ? (
        <ResetPasswordForm />
      ) : (
        <>
          <PortalAlert tone="error">{TAUTAN_TIDAK_BERLAKU}</PortalAlert>
          <p className="text-sm leading-relaxed text-muted-foreground">
            <Link href="/portal/lupa-password" className={portalLinkClass}>
              Minta tautan baru
            </Link>{" "}
            atau{" "}
            <Link href="/portal/masuk" className={portalLinkClass}>
              kembali ke halaman masuk
            </Link>
            .
          </p>
        </>
      )}
    </PortalSplitLayout>
  );
}
