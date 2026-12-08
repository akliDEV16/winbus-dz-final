import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { getFormatter, getTranslations } from "next-intl/server";
import { History } from "lucide-react";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { qrValidations, reservations, tickets, users } from "@/lib/db/schema";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("driver");
  return { title: t("historyTitle") };
}

const LABEL = { validated: "validated", already_used: "already_used", invalid: "invalid", wrong_line: "wrong_line", cancelled: "cancelled", expired: "expired", qr_expired: "qr_expired" } as const;

/** Historique des billets contrôlés par ce chauffeur */
export default async function HistoryPage() {
  const user = await requireUser();
  if (!user) redirect("/connexion");
  if (user.role !== "driver") redirect("/espace");
  const t = await getTranslations("driver");
  const tt = await getTranslations("tickets");
  const format = await getFormatter();
  const db = await getDb();
  const rows = await db
    .select({ v: qrValidations, code: reservations.code, seats: reservations.seats, passenger: users.name })
    .from(qrValidations)
    .leftJoin(tickets, eq(tickets.id, qrValidations.ticketId))
    .leftJoin(reservations, eq(reservations.id, tickets.reservationId))
    .leftJoin(users, eq(users.id, reservations.userId))
    .where(eq(qrValidations.driverId, user.id))
    .orderBy(desc(qrValidations.createdAt))
    .limit(100);
  return (
    <>
      <PageHeader title={t("historyTitle")} icon={<History className="size-5" />} />
      {rows.length === 0 ? (
        <Empty text={t("historyEmpty")} />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-surface-2 text-xs text-muted">
              <tr>
                <th className="px-3 py-2 text-start">{tt("date")}</th>
                <th className="px-3 py-2 text-start">{tt("passenger")}</th>
                <th className="px-3 py-2 text-start">{tt("reservationNo")}</th>
                <th className="px-3 py-2 text-start">{tt("seats")}</th>
                <th className="px-3 py-2 text-start">{tt("status")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ v, code, seats, passenger }) => (
                <tr key={v.id} className="border-t border-border">
                  <td className="px-3 py-2">{format.dateTime(v.createdAt, { dateStyle: "short", timeStyle: "short" })}</td>
                  <td className="px-3 py-2">{passenger ?? "—"}</td>
                  <td className="px-3 py-2" dir="ltr">{code ?? "—"}</td>
                  <td className="px-3 py-2">{seats ?? "—"}</td>
                  <td className="px-3 py-2">
                    <Badge tone={v.result === "validated" ? "success" : "danger"}>{t(LABEL[v.result])}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
