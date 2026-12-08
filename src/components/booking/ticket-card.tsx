import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { ArrowRight, Bus } from "lucide-react";
import type { ReservationDetails } from "@/lib/booking";
import { Badge } from "@/components/ui";

export function ticketState(d: Pick<ReservationDetails, "status" | "ticketStatus" | "departAt">): "valid" | "used" | "cancelled" | "expired" {
  if (d.status === "cancelled" || d.ticketStatus === "cancelled") return "cancelled";
  if (d.ticketStatus === "used") return "used";
  if (d.departAt < Date.now() - 12 * 3600_000) return "expired";
  return "valid";
}

const TONE = { valid: "success", used: "primary", cancelled: "danger", expired: "neutral" } as const;
const LABEL = { valid: "statusValid", used: "statusUsed", cancelled: "statusCancelled", expired: "statusExpired" } as const;

/** Billet électronique (QR code + toutes les informations du voyage) */
export async function TicketCard({ d, qr, now }: { d: ReservationDetails; qr: React.ReactNode; now: number }) {
  const t = await getTranslations("tickets");
  const tb = await getTranslations("booking");
  const format = await getFormatter();
  const locale = await getLocale();
  const state = d.status === "cancelled" || d.ticketStatus === "cancelled" ? "cancelled" : d.ticketStatus === "used" ? "used" : d.departAt < now - 12 * 3600_000 ? "expired" : "valid";
  const w = (x: ReservationDetails["from"]) => (locale === "ar" ? x.wilayaAr : x.wilaya);
  const rows: [string, string][] = [
    [t("passenger"), d.passenger],
    [t("date"), format.dateTime(d.departAt, { dateStyle: "full" })],
    [t("time"), format.dateTime(d.departAt, { hour: "2-digit", minute: "2-digit" })],
    [t("seats"), String(d.seats)],
    [t("price"), tb("total", { price: d.totalDa })],
    [t("reservationNo"), d.code],
    [t("ticketNo"), d.ticketCode],
  ];
  return (
    <div className="overflow-hidden rounded-[1.75rem] border border-border bg-surface shadow-xl">
      <div className="bg-gradient-to-br from-[#0b1b3a] via-[#1d4ed8] to-[#0891b2] p-5 text-white">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 font-bold">
            <Bus className="size-5" aria-hidden />
            WinBus DZ · {t("ticket")}
          </span>
          <Badge tone={TONE[state]} className="bg-white text-[#0b1b3a]">
            {t(LABEL[state])}
          </Badge>
        </div>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-2xl font-black">{d.from.commune}</p>
            <p className="text-sm text-white/80">{w(d.from)}</p>
          </div>
          <ArrowRight className="size-6 shrink-0 rtl:-scale-x-100" aria-hidden />
          <div className="text-end">
            <p className="text-2xl font-black">{d.to.commune}</p>
            <p className="text-sm text-white/80">{w(d.to)}</p>
          </div>
        </div>
        <p className="mt-2 text-xs text-white/75">
          {t("route", { code: d.routeCode })} · {d.kind === "interwilaya" ? tb("interwilaya") : tb("local")}
          {d.via.length ? ` · ${tb("via", { cities: d.via.join(" · ") })}` : ""}
        </p>
      </div>
      <div className="relative grid gap-5 p-5 sm:grid-cols-[1fr_auto]">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-muted">{k}</dt>
              <dd className="font-semibold" dir={k === t("reservationNo") || k === t("ticketNo") ? "ltr" : undefined}>
                {v}
              </dd>
            </div>
          ))}
          {d.usedAt && (
            <div className="col-span-2">
              <dt className="text-xs text-muted">{t("status")}</dt>
              <dd className="font-semibold text-primary">{t("usedAt", { date: format.dateTime(d.usedAt, { dateStyle: "medium", timeStyle: "short" }) })}</dd>
            </div>
          )}
        </dl>
        {qr && (
          <div className="text-center">
            {qr}
            {state !== "valid" && <p className="mt-2 max-w-48 text-xs text-muted">{t("showQr")}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
