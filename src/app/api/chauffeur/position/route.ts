import { after } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { liveBuses } from "@/lib/db/schema";
import { fail, ok, readJson } from "@/lib/api";
import { requireDriver } from "@/lib/driver";
import { invalidateSnapshot } from "@/lib/data";
import { activeAssignment } from "@/lib/booking";
import { notifyCarOnTheWay, notifyStopArrivals } from "@/lib/operations";
import { rateLimit } from "@/lib/rate-limit";

const schema = z.object({
  lineId: z.string().max(60).optional(),
  direction: z.union([z.literal(0), z.literal(1)]),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  speedKmh: z.number().min(0).max(200).nullable().optional(),
  accuracy: z.number().min(0).max(100000).nullable().optional(),
  crowded: z.boolean().optional(),
});

/** Le téléphone du chauffeur envoie la position du bus (toutes les 5 secondes environ) */
export async function POST(request: Request) {
  const auth = await requireDriver();
  if (!auth.ok) return fail(auth.status, auth.error);
  if (!rateLimit(`gps:${auth.user.id}`, 40, 60_000)) return fail(429, "too_many_requests");
  const body = await readJson(request, schema);
  if (!body) return fail(400, "invalid_input");
  // La position est rattachée à la ligne affectée par l'admin (le chauffeur ne choisit pas)
  const assignment = await activeAssignment(auth.user.id);
  if (!assignment) return fail(403, "no_assignment");
  const lineId = `route-${assignment.route.id}`;
  const db = await getDb();
  const values = {
    lineId,
    direction: body.direction,
    lat: body.lat,
    lng: body.lng,
    speedKmh: body.speedKmh ?? null,
    accuracy: body.accuracy ?? null,
    crowded: Boolean(body.crowded),
    active: true,
    updatedAt: Date.now(),
  };
  await db.insert(liveBuses).values({ driverId: auth.user.id, ...values }).onConflictDoUpdate({ target: liveBuses.driverId, set: values });
  invalidateSnapshot();
  // Chaque voyageur du car est prévenu à l'arrivée à chaque arrêt
  // Car en route (une fois par départ) puis arrivée à chaque arrêt
  after(async () => {
    await notifyCarOnTheWay(assignment.route.id);
    await notifyStopArrivals(assignment.route.id, body.lat, body.lng);
  });
  return ok({ done: true, lineId });
}
