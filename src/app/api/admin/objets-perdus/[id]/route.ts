import { z } from "zod";
import { fail, ok, readJson } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { updateLostItem } from "@/lib/operations";

const schema = z.object({ status: z.enum(["found", "returned", "not_found"]), note: z.string().trim().max(300).optional() });

/** Suivi d'un objet perdu : le voyageur est prévenu (application + e-mail) */
export async function POST(request: Request, ctx: RouteContext<"/api/admin/objets-perdus/[id]">) {
  const admin = await requireAdmin();
  if (!admin) return fail(403, "forbidden");
  const id = Number((await ctx.params).id);
  const body = await readJson(request, schema);
  if (!body || !Number.isInteger(id)) return fail(400, "invalid_input");
  if (!(await updateLostItem(id, body.status, body.note || null))) return fail(404, "not_found");
  return ok({ done: true });
}
