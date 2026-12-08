import { z } from "zod";
import { fail, ok, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { joinWaitlist } from "@/lib/operations";
import { rateLimit } from "@/lib/rate-limit";

const schema = z.object({
  routeId: z.number().int().positive(),
  direction: z.union([z.literal(0), z.literal(1)]),
  departAt: z.number().int().positive(),
  seats: z.number().int().min(1).max(10),
});

/** Départ complet : le voyageur s'inscrit en liste d'attente (alerte « car supplémentaire » pour l'admin) */
export async function POST(request: Request) {
  const user = await requireUser();
  if (!user) return fail(401, "unauthorized");
  if (user.role !== "user") return fail(403, "forbidden");
  if (!rateLimit(`wait:${user.id}`, 20, 10 * 60_000)) return fail(429, "too_many_requests");
  const body = await readJson(request, schema);
  if (!body) return fail(400, "invalid_input");
  const result = await joinWaitlist(user.id, body);
  if (result !== "ok") return fail(409, result);
  return ok({ done: true });
}
