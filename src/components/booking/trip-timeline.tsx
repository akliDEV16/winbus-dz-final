import { getTranslations } from "next-intl/server";
import { MapPin } from "lucide-react";
import { Card } from "@/components/ui";
import { formatMinutes, minutesOfDay } from "@/lib/time";
import { cn } from "@/lib/utils";

type Stop = { name: string; expectedAt: number; passedAt: number | null };

/** Frise verticale : arrêts passés (heure réelle, GPS du chauffeur) et à venir (heure prévue) */
export async function TripTimeline({ stops }: { stops: Stop[] }) {
  const t = await getTranslations("tickets");
  const lastPassed = stops.reduce((acc, s, i) => (s.passedAt ? i : acc), -1);
  const hh = (ts: number) => formatMinutes(minutesOfDay(ts));
  return (
    <Card className="p-4">
      <p className="mb-3 flex items-center gap-2 font-semibold">
        <MapPin className="size-5 text-primary" aria-hidden />
        {t("timeline")}
      </p>
      <ol className="relative ms-2 border-s-2 border-border">
        {stops.map((s, i) => {
          const done = i <= lastPassed;
          const current = i === lastPassed;
          return (
            <li key={s.name + i} className="relative ps-5 pb-4 last:pb-0">
              <span
                className={cn(
                  "absolute -start-[9px] top-0.5 grid size-4 place-items-center rounded-full border-2",
                  done ? "border-success bg-success" : "border-border bg-surface",
                )}
                aria-hidden
              >
                {current && <span className="absolute size-4 animate-ping rounded-full bg-success/50" />}
              </span>
              <p className={cn("font-semibold", !done && "text-muted")}>{s.name}</p>
              <p className="text-xs text-muted">
                {s.passedAt ? t("passedAt", { time: hh(s.passedAt) }) : t("expectedAt", { time: hh(s.expectedAt) })}
                {current && <span className="ms-2 font-semibold text-success">· {t("here")}</span>}
              </p>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
