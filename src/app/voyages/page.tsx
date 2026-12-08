import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { eq } from "drizzle-orm";
import { Ticket } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { BookingSearch } from "@/components/booking/booking-search";
import { loadGeo } from "@/lib/booking";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { routes } from "@/lib/db/schema";
import { favoriteTrips } from "@/lib/operations";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("booking");
  return { title: t("title"), description: t("subtitle") };
}

export default async function BookingPage() {
  const t = await getTranslations("booking");
  const geo = await loadGeo();
  const user = await getSessionUser();
  const db = await getDb();
  const active = await db.select().from(routes).where(eq(routes.active, true)).limit(8);
  const name = (id: number) => geo.communes.find((c) => c.id === id)?.name ?? "";
  const popular = active.map((r) => ({ from: r.originCommuneId, to: r.destCommuneId, label: `${name(r.originCommuneId)} → ${name(r.destCommuneId)}` }));
  const favorites = user && user.role === "user" ? await favoriteTrips(user.id) : [];
  return (
    <div className="mx-auto max-w-7xl px-3 py-6 sm:px-6">
      <PageHeader title={t("title")} subtitle={t("subtitle")} icon={<Ticket className="size-5" />} />
      <BookingSearch geo={geo} loggedIn={Boolean(user && user.status === "active")} canBook={user?.role === "user"} popular={popular} favorites={favorites} />
    </div>
  );
}
