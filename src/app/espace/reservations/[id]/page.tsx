import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { and, desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { CANCEL_DEADLINE, reservationDetails, ticketKey } from "@/lib/booking";
import { DynamicQr } from "@/components/booking/dynamic-qr";
import { TicketCard } from "@/components/booking/ticket-card";
import { TicketActions } from "@/components/booking/ticket-actions";
import { getDb } from "@/lib/db";
import { lostItems, routeReviews } from "@/lib/db/schema";
import { LostItem } from "@/components/booking/lost-item";
import { TripTimeline } from "@/components/booking/trip-timeline";
import { tripTimeline } from "@/lib/operations";
import { nowMs } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("tickets");
  return { title: t("ticket") };
}

export default async function TicketPage({ params }: PageProps<"/espace/reservations/[id]">) {
  const user = await requireUser();
  if (!user) redirect("/connexion");
  if (user.role === "driver") redirect("/espace/chauffeur");
  const id = Number((await params).id);
  const d = Number.isInteger(id) ? await reservationDetails({ reservationId: id }) : null;
  // Un voyageur ne voit que SES billets
  if (!d || d.userId !== user.id) notFound();
  const now = nowMs();
  const valid = d.status === "confirmed" && d.ticketStatus === "valid";
  // QR dynamique : la clé du billet n'est donnée qu'à son propriétaire (page protégée ci-dessus)
  const qr = <DynamicQr code={d.ticketCode} secret={valid ? ticketKey(d.ticketCode) : ""} serverNow={now} active={valid} />;
  const db = await getDb();
  const reviewed = Boolean(await db.query.routeReviews.findFirst({ where: eq(routeReviews.reservationId, d.reservationId) }));
  const lost = await db
    .select({ id: lostItems.id, description: lostItems.description, status: lostItems.status, note: lostItems.note })
    .from(lostItems)
    .where(and(eq(lostItems.reservationId, d.reservationId), eq(lostItems.userId, user.id)))
    .orderBy(desc(lostItems.createdAt));
  const timeline = d.status === "confirmed" ? await tripTimeline(d.routeId, d.direction, d.departAt) : [];
  const travelled = d.status === "confirmed" && (d.ticketStatus === "used" || d.departAt < now);
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <TicketCard d={d} qr={qr} now={now} />
      <TicketActions
        reservationId={d.reservationId}
        canCancel={valid && d.departAt > now + CANCEL_DEADLINE}
        canTrack={valid && Math.abs(d.departAt - now) < 12 * 3600_000}
        canReview={travelled}
        reviewed={reviewed}
      />
      {timeline.length > 1 && <TripTimeline stops={timeline} />}
      {d.status === "confirmed" && d.departAt < now + 2 * 3600_000 && <LostItem reservationId={d.reservationId} items={lost} />}
    </div>
  );
}
