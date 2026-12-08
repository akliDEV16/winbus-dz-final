import { z } from "zod";
import { fail, ok, readJson } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { addExtraBus } from "@/lib/operations";

const schema = z.object({
  routeId: z.number().int().positive(),
  direction: z.union([z.literal(0), z.literal(1)]),
  departAt: z.number().int().positive(),
  extraSeats: z.number().int().min(1).max(100),
});

/** Ajout d'un car supplémentaire sur un départ : places en plus + voyageurs en attente prévenus */
export async function POST(request: Request) {
  const admin = await requireAdmin();
  if (!admin) return fail(403, "forbidden");
  const body = await readJson(request, schema);
  if (!body) return fail(400, "invalid_input");
  const result = await addExtraBus(body);
  if (!result) return fail(404, "not_found");
  return ok(result);
}
