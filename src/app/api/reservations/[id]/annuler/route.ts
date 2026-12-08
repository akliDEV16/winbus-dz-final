import { fail, ok } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { cancelReservation, reservationDetails } from "@/lib/booking";
import { notifyDriversOfBooking, onSeatFreed } from "@/lib/operations";

export async function POST(_request: Request, ctx: RouteContext<"/api/reservations/[id]/annuler">) {
  const user = await requireUser();
  if (!user) return fail(401, "unauthorized");
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return fail(400, "invalid_input");
  const result = await cancelReservation(user.id, id);
  if (result === "not_found") return fail(404, "not_found");
  if (result === "too_late") return fail(409, "too_late");
  // La place libérée est proposée tout de suite aux voyageurs en liste d'attente
  const d = await reservationDetails({ reservationId: id });
  if (d) {
    await onSeatFreed(d.routeId, d.direction, d.departAt);
    await notifyDriversOfBooking(d, "cancelled");
  }
  return ok({ done: true });
}
