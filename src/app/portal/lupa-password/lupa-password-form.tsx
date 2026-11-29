"use client";

import { Loader2Icon } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";

import { PortalAlert } from "@/components/portal/portal-alert";
import { portalButtonClass, portalInputClass, portalLinkClass } from "@/components/portal/portal-split-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { mintaResetPassword, type LupaPasswordState } from "./actions";
import { LUPA_PASSWORD_TERKIRIM } from "./copy";

/** Username or email → always the same answer (brief §17.5). */
export function LupaPasswordForm() {
  const [state, formAction, pending] = useActionState<LupaPasswordState, FormData>(mintaResetPassword, {
    error: null,
    terkirim: false,
  });
  const errorId = "lupa-password-error";

  return (
    <form action={formAction} noValidate className="flex flex-col gap-7">
      <PortalAlert id={errorId} tone="error">
        {state.error}
      </PortalAlert>
      <PortalAlert tone="info">{state.terkirim ? LUPA_PASSWORD_TERKIRIM : null}</PortalAlert>
      <div className="flex flex-col gap-2">
        <Label htmlFor="lupa-identifier">Username atau email</Label>
        <Input
          id="lupa-identifier"
          name="identifier"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="mis. yohanes.santoso"
          required
          aria-invalid={Boolean(state.error) || undefined}
          aria-describedby={errorId}
          className={portalInputClass}
        />
      </div>
      <Button type="submit" disabled={pending} className={portalButtonClass}>
        {pending && <Loader2Icon aria-hidden="true" className="motion-safe:animate-spin" />}
        Kirim Tautan Reset
      </Button>
      <p className="text-sm leading-relaxed text-muted-foreground">
        Sudah ingat?{" "}
        <Link href="/portal/masuk" className={portalLinkClass}>
          Kembali ke halaman masuk
        </Link>
        .
      </p>
    </form>
  );
}
