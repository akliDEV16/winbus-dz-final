import { z } from "zod";
import { fail, ok, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { declareLostItem, lostItemsOf } from "@/lib/operations";
import { rateLimit } from "@/lib/rate-limit";

export async function GET() {
  const user = await requireUser();
  if (!user) return fail(401, "unauthorized");
  return ok({ items: await lostItemsOf(user.id) });
}

const schema = z.object({ reservationId: z.number().int().positive(), description: z.string().trim().min(3).max(400) });

/** Déclaration d'un objet perdu sur un de SES trajets (admin + chauffeur de la ligne prévenus) */
export async function POST(request: Request) {
  const user = await requireUser();
  if (!user) return fail(401, "unauthorized");
  if (!rateLimit(`lost:${user.id}`, 5, 60 * 60_000)) return fail(429, "too_many_requests");
  const body = await readJson(request, schema);
  if (!body) return fail(400, "invalid_input");
  const result = await declareLostItem(user.id, body.reservationId, body.description);
  if (result !== "ok") return fail(404, "not_found");
  return ok({ done: true });
}
