import { after } from "next/server";
import { notifyDriversOfBooking } from "@/lib/operations";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { fail, ok, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { reservationDetails, reserve, userReservations } from "@/lib/booking";
import { notifyUsers } from "@/lib/notify";
import { rateLimit } from "@/lib/rate-limit";

export async function GET() {
  const user = await requireUser();
  if (!user) return fail(401, "unauthorized");
  return ok({ reservations: await userReservations(user.id) });
}

const schema = z.object({
  routeId: z.number().int().positive(),
  direction: z.union([z.literal(0), z.literal(1)]),
  departAt: z.number().int().positive(),
  seats: z.number().int().min(1).max(10),
});

/** Réserver : seuls les voyageurs (pas les chauffeurs ni l'admin) */
export async function POST(request: Request) {
  const user = await requireUser();
  if (!user) return fail(401, "unauthorized");
  if (user.role !== "user") return fail(403, "forbidden");
  if (!rateLimit(`reserve:${user.id}`, 10, 10 * 60_000)) return fail(429, "too_many_requests");
  const body = await readJson(request, schema);
  if (!body) return fail(400, "invalid_input");
  const result = await reserve(user.id, body);
  if ("error" in result) return fail(409, result.error);
  const d = await reservationDetails({ reservationId: result.reservationId });
  if (d) {
    const db = await getDb();
    // Le chauffeur de la ligne est prévenu de la nouvelle réservation (après la réponse)
    after(() => notifyDriversOfBooking(d, "booked"));
    await notifyUsers(db, [user], "booking", (t) => ({ title: t("booking.notifTitle", { code: d.code }), body: t("booking.notifBody", { from: d.from.commune, to: d.to.commune }) }), { link: `/espace/reservations/${d.reservationId}` });
  }
  return ok({ reservationId: result.reservationId, code: result.code });
}
