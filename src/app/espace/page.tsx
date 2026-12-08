import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { AlertTriangle, ArrowRight, Bus, Map, Mic, Siren, Star, Ticket, TicketCheck } from "lucide-react";
import { Card, Empty, LineBadge, buttonClasses } from "@/components/ui";
import { HomeArrivals } from "@/components/space/home-arrivals";
import { ReviewForm } from "@/components/review-form";
import { getDb } from "@/lib/db";
import { reviews } from "@/lib/db/schema";
import { and, eq, ne } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { liveSnapshot, recentReports } from "@/lib/data";
import { userReservations } from "@/lib/booking";
import { arrivalsAtStop, stopName } from "@/lib/network";
import { nowMs, startOfDay } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("dashboard") };
}

export default async function DashboardPage() {
  const user = await requireUser();
  if (!user) redirect("/connexion");
  if (user.role === "driver") redirect("/espace/chauffeur");
  const t = await getTranslations("dashboard");
  const tn = await getTranslations("nav");
  const tr = await getTranslations("reportTypes");
  const tt = await getTranslations("tickets");
  const locale = await getLocale();
  const format = await getFormatter();
  const snap = await liveSnapshot();
  const now = nowMs();
  const reports = await recentReports(40);
  const home = snap.network.stops.find((s) => s.id === user.homeStopId);
  const homeLines = home ? snap.network.lines.filter((l) => l.stopIds.includes(home.id)).map((l) => l.id) : [];
  const alerts = reports.filter((r) => homeLines.includes(r.lineId)).slice(0, 5);
  // Note de l'application : un avis par compte (un avis refusé peut être refait)
  const db = await getDb();
  const myReview = await db.query.reviews.findFirst({ where: and(eq(reviews.userId, user.id), ne(reviews.status, "rejected")) });
  const homeArrivals = home ? arrivalsAtStop(snap.network, home.id, snap.delays, snap.buses, snap.now, 2) : [];
  const trips = await userReservations(user.id);
  const next = trips.filter((r) => r.status === "confirmed" && r.ticketStatus === "valid" && r.departAt > now - 3600_000).sort((a, b) => a.departAt - b.departAt)[0];
  const stats = [
    { label: t("busesNow"), value: snap.buses.length, icon: Bus },
    { label: t("reportsToday"), value: reports.filter((r) => r.createdAt >= startOfDay(snap.now)).length, icon: Siren },
    { label: t("linesDelayed"), value: Object.values(snap.states).filter((s) => s.delay.minutes > 0 || s.disruption).length, icon: AlertTriangle },
  ];
  const actions = [
    { href: "/voyages", label: tn("book"), icon: Ticket },
    { href: "/espace/reservations", label: tn("myTrips"), icon: TicketCheck },
    { href: "/carte", label: tn("map"), icon: Map },
    { href: "/espace/assistant", label: tn("assistant"), icon: Mic },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">{t("hello", { name: user.name.split(" ")[0] })}</h1>
        <p className="text-muted">{t("subtitle")}</p>
      </div>

      <Card className="relative overflow-hidden bg-gradient-to-br from-[#0b1b3a] via-[#1d4ed8] to-[#0891b2] p-6 text-white">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/70">{t("nextTrip")}</p>
        {next ? (
          <Link href={`/espace/reservations/${next.reservationId}`} className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 text-2xl font-black">
                {next.from.commune} <ArrowRight className="size-5 rtl:-scale-x-100" aria-hidden /> {next.to.commune}
              </p>
              <p className="text-sm text-white/80">{format.dateTime(next.departAt, { dateStyle: "full", timeStyle: "short" })}</p>
            </div>
            <span className={buttonClasses("secondary", "md", "bg-white text-[#1d4ed8] hover:bg-white/90")}>{tt("open")}</span>
          </Link>
        ) : (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <p className="text-lg font-semibold">{t("noTrip")}</p>
            <Link href="/voyages" className={buttonClasses("secondary", "md", "bg-white text-[#1d4ed8] hover:bg-white/90")}>
              {tn("book")}
            </Link>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {actions.map((a) => (
          <Link key={a.href} href={a.href} className="card group flex flex-col items-center gap-2 p-4 text-center text-sm font-semibold transition hover:-translate-y-0.5 hover:border-primary/40">
            <span className="grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-white">
              <a.icon className="size-5" aria-hidden />
            </span>
            {a.label}
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-3">
        {stats.map((s) => (
          <Card key={s.label} className="p-4">
            <s.icon className="mb-2 size-5 text-primary" aria-hidden />
            <p className="text-2xl font-bold tabular-nums">{s.value}</p>
            <p className="text-xs text-muted">{s.label}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-1 font-semibold">{home ? t("nextAtHome", { stop: stopName(home, locale) }) : t("homeStop")}</h2>
          {home ? (
            <HomeArrivals stopId={home.id} network={snap.network} initial={homeArrivals} initialNow={snap.now} />
          ) : (
            <Empty text={t("setHomeStop")} action={<Link href="/espace/profil" className={buttonClasses("outline", "sm")}>{t("setHomeStop")}</Link>} />
          )}
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold">{t("alerts")}</h2>
          {alerts.length ? (
            <ul className="divide-y divide-border">
              {alerts.map((r) => {
                const line = snap.network.lines.find((l) => l.id === r.lineId);
                const stop = snap.network.stops.find((s) => s.id === r.stopId);
                return (
                  <li key={r.id} className="flex items-center gap-3 py-2.5 text-sm">
                    {line && <LineBadge code={line.code} color={line.color} />}
                    <span className="font-medium">{tr(r.type)}</span>
                    {r.delayMinutes ? <span className="text-warning">+{r.delayMinutes} min</span> : null}
                    {stop && <span className="truncate text-muted">· {stopName(stop, locale)}</span>}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted">{t("noAlerts")}</p>
          )}
        </Card>
      </div>

      {/* Noter l'application depuis son compte */}
      <Card>
        <h2 className="mb-1 flex items-center gap-2 font-semibold">
          <Star className="size-5 fill-amber-400 text-amber-400" aria-hidden />
          {t("rateTitle")}
        </h2>
        {myReview ? (
          <p className="text-sm text-success">
            {t("rateDone")} {"★".repeat(myReview.rating)}
          </p>
        ) : (
          <>
            <p className="mb-4 text-sm text-muted">{t("rateText")}</p>
            <ReviewForm />
          </>
        )}
      </Card>
    </div>
  );
}
