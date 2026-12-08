"use client";

import QRCode from "qrcode";
import { ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

const STEP = 30_000;

function fromB64url(s: string) {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
function toB64url(buf: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * QR dynamique : recalculé sur le téléphone toutes les 30 secondes (fonctionne aussi hors connexion
 * une fois le billet ouvert). Une capture d'écran est figée et sera refusée au scan.
 */
export function DynamicQr({ code, secret, serverNow, active }: { code: string; secret: string; serverNow: number; active: boolean }) {
  const t = useTranslations("tickets");
  const [src, setSrc] = useState<string | null>(null);
  const [now, setNow] = useState(serverNow);
  const skew = useRef<number | null>(null);
  const lastStep = useRef<number>(-1);

  useEffect(() => {
    if (!active) return;
    // Décalage entre l'horloge du serveur et celle du téléphone (téléphone mal réglé)
    if (skew.current === null) skew.current = serverNow - Date.now();
    let cancelled = false;
    const key = crypto.subtle.importKey("raw", fromB64url(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const tick = async () => {
      const at = Date.now() + (skew.current ?? 0);
      setNow(at);
      const step = Math.floor(at / STEP);
      if (step === lastStep.current) return;
      lastStep.current = step;
      const sig = toB64url(await crypto.subtle.sign("HMAC", await key, new TextEncoder().encode(`${code}.${step}`))).slice(0, 22);
      const url = await QRCode.toDataURL(`WB2.${code}.${step}.${sig}`, { margin: 1, width: 360, errorCorrectionLevel: "M" });
      if (!cancelled) setSrc(url);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [active, code, secret, serverNow]);

  const left = Math.ceil((STEP - (now % STEP)) / 1000);
  const clock = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Africa/Algiers" }).format(now);

  if (!active) {
    return <div className="mx-auto grid size-48 place-items-center rounded-2xl border border-dashed border-border text-xs text-muted">QR</div>;
  }
  return (
    <div className="mx-auto w-52 text-center">
      <div className="relative rounded-2xl border-2 border-success/60 bg-white p-2 shadow-lg shadow-success/20">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={t("qrLive")} data-qr-live className="w-full" />
        ) : (
          <div className="aspect-square animate-pulse rounded-xl bg-surface-2" />
        )}
        <span className="pointer-events-none absolute inset-x-3 top-3 h-0.5 animate-[scan_2.4s_ease-in-out_infinite] rounded-full bg-success/70" aria-hidden />
      </div>
      <p className="mt-2 font-mono text-lg font-bold tabular-nums text-success" dir="ltr" aria-live="off">
        {clock}
      </p>
      <div className="mx-auto mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-2" aria-hidden>
        <div className="h-full rounded-full bg-success transition-[width] duration-1000 ease-linear" style={{ width: `${(left / 30) * 100}%` }} />
      </div>
      <p className="mt-2 flex items-center justify-center gap-1 text-xs font-semibold text-success">
        <ShieldCheck className="size-3.5" aria-hidden />
        {t("qrLive")}
      </p>
      <p className="mt-1 text-xs text-muted">{t("qrLiveHint", { seconds: left })}</p>
    </div>
  );
}
