import type { Metadata } from "next";

import { PortalFormHeading, PortalSplitLayout } from "@/components/portal/portal-split-layout";

import { LupaPasswordForm } from "./lupa-password-form";

export const metadata: Metadata = { title: "Lupa Password" };

/**
 * Lupa Password for the Portal Jemaat (brief §17.5). A tautan reset only goes
 * to an account that has an email pemulihan; the page never says which.
 */
export default function LupaPasswordPage() {
  return (
    <PortalSplitLayout
      variant="jemaat"
      eyebrow="Portal Jemaat"
      headline="Lupa password?"
      description="Kalau akun Anda sudah memasang email pemulihan, kami kirim tautan untuk membuat password baru."
    >
      <PortalFormHeading title="Lupa Password">
        <p>
          Masukkan username atau email akun Portal Jemaat Anda. Belum memasang email pemulihan? Minta panitia atau
          sekretariat mereset password Anda.
        </p>
      </PortalFormHeading>
      <LupaPasswordForm />
    </PortalSplitLayout>
  );
}
