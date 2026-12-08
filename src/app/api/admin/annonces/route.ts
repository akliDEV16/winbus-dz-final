import { after } from "next/server";
import { and, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { announcements, users } from "@/lib/db/schema";
import { liveSnapshot } from "@/lib/data";
import { fail, ok, readJson } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { notifyUsers } from "@/lib/notify";

const schema = z.object({
  lineIds: z.array(z.string().max(60)).max(40),
  everyone: z.boolean(),
  title: z.string().trim().min(3).max(100),
  body: z.string().trim().min(5).max(800),
  email: z.boolean().optional(),
});

/** Annonce officielle envoyée aux voyageurs d'une ou plusieurs lignes (ou à tous) */
export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) return fail(403, "forbidden");
  const body = await readJson(request, schema);
  if (!body || (!body.everyone && !body.lineIds.length)) return fail(400, "invalid_input");
  const db = await getDb();
  await db.insert(announcements).values({ lineIds: JSON.stringify(body.lineIds), title: body.title, body: body.body, createdBy: admin.id, createdAt: Date.now() });
  let recipients;
  if (body.everyone) {
    recipients = await db.query.users.findMany({ where: and(eq(users.status, "active"), ne(users.role, "admin")) });
  } else {
    // Voyageurs dont l'arrêt habituel est desservi par les lignes concernées
    const { network } = await liveSnapshot();
    const stopIds = [...new Set(network.lines.filter((l) => body.lineIds.includes(l.id)).flatMap((l) => l.stopIds))];
    recipients = stopIds.length ? await db.query.users.findMany({ where: and(inArray(users.homeStopId, stopIds), eq(users.status, "active")) }) : [];
  }
  after(() => notifyUsers(db, recipients, "announcement", (t) => ({ title: t("notif.announcementTitle", { title: body.title }), body: body.body }), { link: "/espace/notifications", email: Boolean(body.email) }));
  return ok({ sent: recipients.length });
}
