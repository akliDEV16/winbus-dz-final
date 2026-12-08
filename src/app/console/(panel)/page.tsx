import type { Metadata } from "next";
import Link from "next/link";
import { adminPath } from "@/lib/session";
import { count, eq, gte } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { AlertTriangle, Bus, Clock, Route, ShieldCheck, Siren, SteeringWheel, Ticket, TicketCheck, Users, Wallet } from "lucide-react";
import { Card, LineBadge, PageHeader } from "@/components/ui";
import { AdminReport } from "@/components/admin/admin-report";
import { DemoReset } from "@/components/admin/demo-reset";
import { LineStatus } from "@/components/network/line-status";
import { getDb } from "@/lib/db";
import { reports, reservations, routes, tickets, trips, users } from "@/lib/db/schema";
import { sql } from "drizzle-orm";
import { liveSnapshot } from "@/lib/data";
import { stopName } from "@/lib/network";
import { DAY } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: t("title") };
}

export default async function AdminDashboard() {
  const t = await getTranslations("admin");
  const tr = await getTranslations("reportTypes");
  const locale = await getLocale();
  const db = await getDb();
  const snap = await liveSnapshot();
  const [[active], [drivers], [pending], [recent]] = await Promise.all([
    db.select({ n: count() }).from(users).where(eq(users.status, "active")),
    db.select({ n: count() }).from(users).where(eq(users.role, "driver")),
    db.select({ n: count() }).from(users).where(eq(users.status, "pending")),
    db.select({ n: count() }).from(reports).where(gte(reports.createdAt, snap.now - 7 * DAY)),
  ]);
  const stats = [
    { label: t("stats.users"), value: active?.n ?? 0, icon: Users },
    { label: t("stats.drivers"), value: drivers?.n ?? 0, icon: SteeringWheel },
    { label: t("stats.pending"), value: pending?.n ?? 0, icon: Clock },
    { label: t("stats.reports7"), value: recent?.n ?? 0, icon: Siren },
    { label: t("stats.buses"), value: snap.buses.length, icon: Bus },
  ];
  // Statistiques de transport (réservations et billets)
  const [bk] = await db
    .select({
      total: sql<number>`count(*)`,
      used: sql<number>`sum(case when ${tickets.status} = 'used' then 1 else 0 end)`,
      unused: sql<number>`sum(case when ${tickets.status} = 'valid' then 1 else 0 end)`,
      revenue: sql<number>`sum(case when ${reservations.status} = 'confirmed' then ${reservations.seats} * ${routes.priceDa} else 0 end)`,
    })
    .from(reservations)
    .innerJoin(tickets, eq(tickets.reservationId, reservations.id))
    .innerJoin(trips, eq(trips.id, reservations.tripId))
    .innerJoin(routes, eq(routes.id, trips.routeId));
  const [activeRoutes] = await db.select({ n: count() }).from(routes).where(eq(routes.active, true));
  const bstats = [
    { label: t("bstats.reservations"), value: Number(bk?.total ?? 0), icon: TicketCheck },
    { label: t("bstats.validated"), value: Number(bk?.used ?? 0), icon: ShieldCheck },
    { label: t("bstats.unused"), value: Number(bk?.unused ?? 0), icon: Ticket },
    { label: t("bstats.revenue"), value: Number(bk?.revenue ?? 0), icon: Wallet },
    { label: t("bstats.routes"), value: activeRoutes?.n ?? 0, icon: Route },
  ];
  const alerts = snap.network.lines.filter((l) => snap.states[l.id]?.disruption || (snap.states[l.id]?.delay.source === "reported" && snap.states[l.id].delay.minutes > 0));

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} icon={<AlertTriangle className="size-5" />} />
      {(pending?.n ?? 0) > 0 && (
        <Link href={`${adminPath()}/utilisateurs`} className="mb-5 flex items-center gap-3 rounded-2xl border-2 border-warning/50 bg-warning/10 p-4 font-semibold text-warning transition hover:bg-warning/15">
          <SteeringWheel className="size-6 shrink-0" aria-hidden />
          <span className="flex-1">{t("pendingBanner", { count: pending?.n ?? 0 })}</span>
          <span className="text-sm underline">{t("pendingAction")}</span>
        </Link>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {stats.map((s) => (
          <Card key={s.label} className="p-4">
            <s.icon className="mb-2 size-5 text-primary" aria-hidden />
            <p className="text-2xl font-bold tabular-nums">{s.value}</p>
            <p className="text-xs text-muted">{s.label}</p>
          </Card>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {bstats.map((s) => (
          <Card key={s.label} className="p-4">
            <s.icon className="mb-2 size-5 text-success" aria-hidden />
            <p className="text-2xl font-bold tabular-nums">{s.value.toLocaleString("fr-DZ")}</p>
            <p className="text-xs text-muted">{s.label}</p>
          </Card>
        ))}
      </div>
      <Card>
        <h2 className="mb-3 font-semibold">{t("alertsTitle")}</h2>
        {alerts.length === 0 ? (
          <p className="text-sm text-muted">{t("noAlerts")}</p>
        ) : (
          <ul className="space-y-3">
            {alerts.map((l) => {
              const st = snap.states[l.id];
              const stop = snap.network.stops.find((s) => s.id === st.disruptionStopId);
              return (
                <li key={l.id} className="flex flex-wrap items-center gap-3">
                  <LineBadge code={l.code} color={l.color} />
                  <LineStatus line={l} state={st} now={snap.now} />
                  {st.disruption && stop && (
                    <span className="text-sm text-muted">
                      {tr(st.disruption)} · {stopName(stop, locale)}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <AdminReport />
      <DemoReset />
    </div>
  );
}
