"use client";

import { MapPin, Printer, Star, XCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Alert, Button, Card, Field, Textarea } from "@/components/ui";
import { api, cn } from "@/lib/utils";

/** Annulation, « Où est mon car ? » et avis sur le trajet */
export function TicketActions({ reservationId, canCancel, canTrack, canReview, reviewed }: { reservationId: number; canCancel: boolean; canTrack: boolean; canReview: boolean; reviewed: boolean }) {
  const t = useTranslations("tickets");
  const te = useTranslations("errors");
  const tc = useTranslations("common");
  const format = useFormatter();
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [position, setPosition] = useState<{ lat: number; lng: number; updatedAt: number; speedKmh: number | null } | null | undefined>(undefined);
  const [now, setNow] = useState(0);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [sent, setSent] = useState(reviewed);

  const track = useCallback(async () => {
    const res = await api<{ position: { lat: number; lng: number; updatedAt: number; speedKmh: number | null } | null }>(`/api/reservations/${reservationId}/position`);
    if (res.ok) {
      setPosition(res.data.position);
      setNow(Date.now());
    }
  }, [reservationId]);

  useEffect(() => {
    if (!canTrack) return;
    const first = setTimeout(track, 0);
    const timer = setInterval(track, 15000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [canTrack, track]);

  const cancel = async () => {
    const res = await api(`/api/reservations/${reservationId}/annuler`, { body: {} });
    if (!res.ok) return toast.error(te(res.error as never));
    toast.success(t("cancelled"));
    router.refresh();
  };

  const review = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api(`/api/reservations/${reservationId}/avis`, { body: { rating, comment } });
    if (!res.ok) return toast.error(te(res.error as never));
    setSent(true);
    toast.success(t("reviewDone"));
  };

  return (
    <div className="space-y-4 print:hidden">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => window.print()}>
          <Printer className="size-4" aria-hidden />
          {t("print")}
        </Button>
        {canCancel &&
          (confirm ? (
            <>
              <Button variant="danger" size="sm" onClick={cancel}>
                {t("confirmCancel")}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirm(false)}>
                {tc("cancel")}
              </Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setConfirm(true)}>
              <XCircle className="size-4 text-danger" aria-hidden />
              {t("cancel")}
            </Button>
          ))}
      </div>
      {canCancel && <p className="text-xs text-muted">{t("cancelDeadline")}</p>}
      {canTrack && (
        <Card className="p-4">
          <p className="mb-2 flex items-center gap-2 font-semibold">
            <MapPin className="size-4 text-primary" aria-hidden />
            {t("where")}
          </p>
          {position ? (
            <div className="space-y-2">
              <iframe
                title={t("where")}
                className="h-56 w-full rounded-xl border border-border"
                src={`https://www.openstreetmap.org/export/embed.html?bbox=${position.lng - 0.02},${position.lat - 0.012},${position.lng + 0.02},${position.lat + 0.012}&layer=mapnik&marker=${position.lat},${position.lng}`}
              />
              <p className="text-xs text-muted">{t("whereUpdated", { time: format.relativeTime(position.updatedAt, now || position.updatedAt) })}</p>
            </div>
          ) : position === null ? (
            <p className="text-sm text-muted">{t("whereNone")}</p>
          ) : null}
        </Card>
      )}
      {canReview && (
        <Card className="p-4">
          <p className="mb-2 font-semibold">{t("review")}</p>
          {sent ? (
            <Alert tone="success">{t("reviewed")}</Alert>
          ) : (
            <form onSubmit={review} className="space-y-3">
              <div className="flex gap-1" dir="ltr">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n}/5`} aria-pressed={rating === n}>
                    <Star className={cn("size-7", n <= rating ? "fill-amber-400 text-amber-400" : "text-border")} />
                  </button>
                ))}
              </div>
              <Field label={t("review")} htmlFor="rv">
                <Textarea id="rv" required minLength={3} maxLength={500} placeholder={t("reviewPlaceholder")} value={comment} onChange={(e) => setComment(e.target.value)} className="min-h-20" />
              </Field>
              <Button type="submit" size="sm">
                {t("reviewSend")}
              </Button>
            </form>
          )}
        </Card>
      )}
    </div>
  );
}
