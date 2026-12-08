"use client";

import { AlertTriangle, Play, Satellite, Square, Users } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button, Card } from "@/components/ui";
import { api, cn } from "@/lib/utils";

/**
 * Partage GPS du chauffeur : la position est envoyée toutes les 5 secondes et rattachée
 * automatiquement à la ligne affectée par l'administrateur (le chauffeur ne choisit rien).
 * Les voyageurs ayant un billet voient le car en direct (« Où est mon car ? »).
 */
export function DriverConsole() {
  const t = useTranslations("driver");
  const te = useTranslations("errors");
  const format = useFormatter();
  const [live, setLive] = useState(false);
  const [crowded, setCrowded] = useState(false);
  const [lastSent, setLastSent] = useState<number | null>(null);
  const [count, setCount] = useState(0);
  const watchId = useRef<number | null>(null);
  const lastPos = useRef<GeolocationPosition | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const crowdedRef = useRef(crowded);
  // L'écran reste allumé pendant le partage GPS (sinon le navigateur coupe la position)
  const wake = useRef<{ release: () => Promise<void> } | null>(null);
  const keepAwake = async () => {
    try {
      const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } };
      if (nav.wakeLock && document.visibilityState === "visible") wake.current = await nav.wakeLock.request("screen");
    } catch {
      wake.current = null;
    }
  };
  const releaseAwake = () => {
    wake.current?.release().catch(() => {});
    wake.current = null;
  };

  useEffect(() => {
    crowdedRef.current = crowded;
  }, [crowded]);

  const send = async () => {
    const p = lastPos.current;
    if (!p) return;
    const speed = p.coords.speed !== null && p.coords.speed >= 0 ? p.coords.speed * 3.6 : null;
    const res = await api("/api/chauffeur/position", { body: { direction: 0, lat: p.coords.latitude, lng: p.coords.longitude, speedKmh: speed, accuracy: p.coords.accuracy, crowded: crowdedRef.current } });
    if (res.ok) {
      setLastSent(Date.now());
      setCount((c) => c + 1);
    } else toast.error(te(res.error as never));
  };

  const stop = async () => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    if (timer.current) clearInterval(timer.current);
    watchId.current = null;
    timer.current = null;
    lastPos.current = null;
    releaseAwake();
    setLive(false);
    await api("/api/chauffeur/fin", { body: {} });
  };

  const start = () => {
    if (!navigator.geolocation) return toast.error(t("geoDenied"));
    watchId.current = navigator.geolocation.watchPosition(
      (p) => {
        const first = !lastPos.current;
        lastPos.current = p;
        if (first) send();
      },
      () => {
        toast.error(t("geoDenied"));
        stop();
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 },
    );
    timer.current = setInterval(send, 5000);
    keepAwake();
    setLive(true);
  };

  useEffect(() => {
    // Au retour sur la page, on reprend le verrou d'écran si le partage est actif
    const onVisible = () => {
      if (document.visibilityState === "visible" && watchId.current !== null) keepAwake();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
      if (timer.current) clearInterval(timer.current);
      releaseAwake();
    };
  }, []);

  const breakdown = async () => {
    const res = await api("/api/chauffeur/panne", { body: {} });
    if (!res.ok) return toast.error(te(res.error as never));
    toast.success(t("breakdownSent"));
  };

  return (
    <Card className={cn("space-y-4", live && "animated-border")}>
      <div className="flex items-center gap-3">
        <div className={cn("relative grid size-14 place-items-center rounded-full", live ? "bg-success/15 text-success" : "bg-surface-2 text-muted")}>
          {live && <span className="absolute inset-0 animate-ping rounded-full bg-success/20" aria-hidden />}
          <Satellite className="size-7" aria-hidden />
        </div>
        <div>
          <p className="font-semibold">{t("gpsTitle")}</p>
          <p className="text-xs text-muted" aria-live="polite">
            {live ? `${t("live")} · ${t("sends", { count })}${lastSent ? ` · ${format.dateTime(lastSent, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}` : ""}` : t("gpsHint")}
          </p>
          {live && <p className="mt-1 text-xs font-medium text-success">{t("keepScreen")}</p>}
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {live ? (
          <Button variant="danger" onClick={stop}>
            <Square className="size-4" aria-hidden />
            {t("stop")}
          </Button>
        ) : (
          <Button onClick={start}>
            <Play className="size-4" aria-hidden />
            {t("start")}
          </Button>
        )}
        <Button variant={crowded ? "secondary" : "outline"} onClick={() => setCrowded((v) => !v)} aria-pressed={crowded}>
          <Users className="size-4" aria-hidden />
          {crowded ? t("crowded") : t("notCrowded")}
        </Button>
        <Button variant="outline" onClick={breakdown}>
          <AlertTriangle className="size-4 text-danger" aria-hidden />
          {t("reportBreakdown")}
        </Button>
      </div>
    </Card>
  );
}
