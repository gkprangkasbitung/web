"use client";

import { useEffect } from "react";

export const PESAN_PERINGATAN_KELUAR = "Pilihan Anda belum dikirim dan akan hilang jika Anda meninggalkan halaman ini. Tetap tinggalkan halaman?";

/**
 * Warns before leaving a page that holds unsent work (the ballot, §18.3):
 * the browser's own prompt on reload/close/typing another address
 * (`beforeunload`), and a confirm() before following a link inside the app
 * (the App Router has no navigation-blocking API, so link clicks are caught
 * in the capture phase, before Next's <Link> handler runs). The browser's
 * Back button inside the app is not caught.
 */
export function usePeringatanKeluar(aktif: boolean, pesan: string = PESAN_PERINGATAN_KELUAR) {
  useEffect(() => {
    if (!aktif) return;

    function onBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      // Older browsers still need returnValue set to show the prompt.
      event.returnValue = "";
    }

    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      const here = window.location;
      // In-page anchors (skip link, #id) don't leave the page.
      if (url.origin === here.origin && url.pathname === here.pathname && url.search === here.search) return;
      if (!window.confirm(pesan)) {
        event.preventDefault();
        event.stopPropagation();
      }
    }

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [aktif, pesan]);
}
