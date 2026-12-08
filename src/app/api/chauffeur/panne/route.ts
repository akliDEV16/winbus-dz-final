import { after } from "next/server";
import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { reservations, trips, users } from "@/lib/db/schema";
import { fail, ok } from "@/lib/api";
import { requireDriver } from "@/lib/driver";
import { activeAssignment } from "@/lib/booking";
import { notifyAdmins, notifyUsers, onceOnly } from "@/lib/notify";

/** Le chauffeur signale une panne : l'admin et les voyageurs ayant un billet proche sont prévenus */
export async function POST() {
  const auth = await requireDriver();
  if (!auth.ok) return fail(auth.status, auth.error);
  const assignment = await activeAssignment(auth.user.id);
  if (!assignment) return fail(403, "no_assignment");
  const db = await getDb();
  const slot = Math.floor(Date.now() / (15 * 60_000));
  if (!(await onceOnly(db, `breakdown:${assignment.route.id}:${slot}`))) return ok({ done: true });
  const code = assignment.route.code;
  await notifyAdmins(db, "breakdown", (t) => ({ title: t("notif.breakdownAdminTitle", { code }), body: t("notif.lineAlertBodyNoStop", { type: t("reportTypes.breakdown"), minutes: "none" }) }), { link: "/console/reservations" });
  const now = Date.now();
  const upcoming = await db
    .select({ userId: reservations.userId })
    .from(reservations)
    .innerJoin(trips, eq(trips.id, reservations.tripId))
    .where(and(eq(trips.routeId, assignment.route.id), eq(reservations.status, "confirmed"), gte(trips.departAt, now - 3 * 3600_000), lte(trips.departAt, now + 6 * 3600_000)));
  const ids = [...new Set(upcoming.map((u) => u.userId))];
  if (ids.length) {
    const recipients = await db.query.users.findMany({ where: inArray(users.id, ids) });
    // Envoi après la réponse : pas de délai dépassé même avec beaucoup de passagers
    after(() => notifyUsers(db, recipients, "line_alert", (t) => ({ title: t("notif.lineAlertTitle", { code, type: t("reportTypes.breakdown") }), body: t("notif.lineAlertBodyNoStop", { type: t("reportTypes.breakdown"), minutes: "none" }) }), { link: "/espace/reservations", email: true }));
  }
  return ok({ done: true });
}
