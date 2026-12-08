"use client";

import { Camera, CameraOff, CheckCircle2, RotateCcw, ShieldCheck, XCircle } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import jsQR from "jsqr";
import { Alert, Button, Card, Field, Input } from "@/components/ui";
import { api, cn } from "@/lib/utils";

type Details = { passenger: string; seats: number; code: string; ticketCode: string; departAt: number; from: { commune: string }; to: { commune: string }; routeCode: string; usedAt: number | null };
type Outcome = { result: "valid" | "validated" | "already_used" | "invalid" | "wrong_line" | "cancelled" | "expired" | "qr_expired"; details: Details | null; manual?: boolean };

type Detector = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/**
 * Scanner de billets : caméra du téléphone (BarcodeDetector, sinon décodage jsQR),
 * vérification sur le serveur, puis validation atomique de l'embarquement.
 */
export function TicketScanner() {
  const t = useTranslations("driver");
  const tt = useTranslations("tickets");
  const format = useFormatter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const loopRef = useRef<number | null>(null);
  const busy = useRef(false);
  const [camera, setCamera] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [manual, setManual] = useState("");
  const [payload, setPayload] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [loading, setLoading] = useState(false);

  const stopCamera = useCallback(() => {
    if (loopRef.current) cancelAnimationFrame(loopRef.current);
    loopRef.current = null;
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    setCamera(false);
  }, []);

  const check = useCallback(
    async (value: string) => {
      if (busy.current) return;
      busy.current = true;
      setLoading(true);
      stopCamera();
      setPayload(value);
      const res = await api<Outcome>("/api/chauffeur/billet/verifier", { body: { payload: value } });
      setLoading(false);
      busy.current = false;
      setOutcome(res.ok ? res.data : { result: "invalid", details: null });
      if (navigator.vibrate) navigator.vibrate(res.ok && res.data.result === "valid" ? 80 : [80, 60, 80]);
    },
    [stopCamera],
  );

  const startCamera = async () => {
    setCameraError(false);
    setOutcome(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      streamRef.current = stream;
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play();
      setCamera(true);
      const Native = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
      const detector = Native ? new Native({ formats: ["qr_code"] }) : null;
      const tick = async () => {
        if (!streamRef.current || busy.current) return;
        try {
          let text: string | null = null;
          if (detector) {
            const codes = await detector.detect(video);
            text = codes[0]?.rawValue ?? null;
          } else if (video.videoWidth) {
            const canvas = canvasRef.current!;
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
            ctx.drawImage(video, 0, 0);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            text = jsQR(img.data, img.width, img.height)?.data ?? null;
          }
          if (text) return check(text);
        } catch {
          /* image suivante */
        }
        loopRef.current = requestAnimationFrame(tick);
      };
      loopRef.current = requestAnimationFrame(tick);
    } catch {
      setCameraError(true);
      stopCamera();
    }
  };

  useEffect(() => () => stopCamera(), [stopCamera]);

  const validate = async () => {
    if (!payload) return;
    setLoading(true);
    const res = await api<Outcome>("/api/chauffeur/billet/valider", { body: { payload } });
    setLoading(false);
    setOutcome(res.ok ? res.data : { result: "invalid", details: null });
    if (navigator.vibrate) navigator.vibrate(res.ok && res.data.result === "validated" ? [60, 40, 60] : [200]);
  };

  const reset = () => {
    setOutcome(null);
    setPayload(null);
    setManual("");
  };

  const good = outcome?.result === "valid" || outcome?.result === "validated";
  const message = outcome ? (outcome.result === "valid" ? t("ready") : t(outcome.result)) : "";

  return (
    <div className="mx-auto max-w-xl space-y-4">
      {!outcome && (
        <Card className="space-y-4 p-4">
          <div className="relative aspect-square overflow-hidden rounded-2xl bg-slate-950">
            <video ref={videoRef} className={cn("h-full w-full object-cover", !camera && "hidden")} playsInline muted />
            <canvas ref={canvasRef} className="hidden" />
            {camera ? (
              <div className="pointer-events-none absolute inset-10 rounded-3xl border-4 border-white/80 shadow-[0_0_0_999px_rgba(0,0,0,0.35)]" aria-hidden />
            ) : (
              <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-white/80">{t("scanHint")}</div>
            )}
          </div>
          {camera ? (
            <Button variant="outline" className="w-full" onClick={stopCamera}>
              <CameraOff className="size-4" aria-hidden />
              {t("stopCamera")}
            </Button>
          ) : (
            <Button className="w-full" size="lg" onClick={startCamera} loading={loading}>
              <Camera className="size-5" aria-hidden />
              {t("startCamera")}
            </Button>
          )}
          {cameraError && <Alert tone="warning">{t("cameraError")}</Alert>}
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (manual.trim()) check(manual.trim());
            }}
          >
            <div className="flex-1">
              <Field label={t("manual")} htmlFor="manual">
                <Input id="manual" dir="ltr" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="T-XXXXXXXXXX" autoComplete="off" />
              </Field>
            </div>
            <Button type="submit" variant="outline" disabled={!manual.trim()} loading={loading}>
              {t("check")}
            </Button>
          </form>
        </Card>
      )}

      {outcome && (
        <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <Card className={cn("space-y-4 border-2 p-5", good ? "border-success" : "border-danger")}>
            <div className={cn("flex items-center gap-3 rounded-2xl p-4 text-lg font-bold", good ? "bg-success/12 text-success" : "bg-danger/12 text-danger")} role="status">
              {good ? <CheckCircle2 className="size-8 shrink-0" aria-hidden /> : <XCircle className="size-8 shrink-0" aria-hidden />}
              {message}
            </div>
            {outcome.details && (
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs text-muted">{tt("passenger")}</dt>
                  <dd className="font-semibold">{outcome.details.passenger}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{tt("seats")}</dt>
                  <dd className="text-2xl font-black">{outcome.details.seats}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{tt("from")} → {tt("to")}</dt>
                  <dd className="font-semibold">
                    {outcome.details.from.commune} → {outcome.details.to.commune}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{tt("date")}</dt>
                  <dd className="font-semibold">{format.dateTime(outcome.details.departAt, { dateStyle: "medium", timeStyle: "short" })}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{tt("reservationNo")}</dt>
                  <dd className="font-semibold" dir="ltr">{outcome.details.code}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">{tt("route", { code: "" })}</dt>
                  <dd className="font-semibold">{outcome.details.routeCode}</dd>
                </div>
                {outcome.details.usedAt && (
                  <div className="col-span-2">
                    <dt className="text-xs text-muted">{tt("status")}</dt>
                    <dd className="font-semibold">{tt("usedAt", { date: format.dateTime(outcome.details.usedAt, { dateStyle: "medium", timeStyle: "short" }) })}</dd>
                  </div>
                )}
              </dl>
            )}
            {outcome.manual && (outcome.result === "valid" || outcome.result === "validated") && (
              <p className="rounded-xl border-2 border-warning bg-warning/10 p-3 text-center text-sm font-bold text-warning" role="alert">
                🪪 {t("identityCheck", { name: outcome.details?.passenger ?? "" })}
              </p>
            )}
            {outcome.result === "valid" && (
              <Button size="lg" variant="success" className="w-full" onClick={validate} loading={loading}>
                <ShieldCheck className="size-5" aria-hidden />
                {t("validate")}
              </Button>
            )}
            <Button variant="outline" className="w-full" onClick={reset}>
              <RotateCcw className="size-4" aria-hidden />
              {t("scanNext")}
            </Button>
          </Card>
        </motion.div>
      )}
    </div>
  );
}
