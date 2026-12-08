import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { PackageSearch } from "lucide-react";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { LostItemsCenter } from "@/components/space/lost-items-center";
import { requireUser } from "@/lib/auth";
import { userReservations } from "@/lib/booking";
import { lostItemsOf } from "@/lib/operations";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ops");
  return { title: t("lostPage") };
}

/** Objets perdus : déclarer un objet oublié dans un car et suivre la réponse de l'exploitant */
export default async function LostItemsPage() {
  const user = await requireUser();
  if (!user) redirect("/connexion");
  if (user.role === "driver") redirect("/espace/chauffeur");
  const t = await getTranslations("ops");
  const format = await getFormatter();
  const reservations = (await userReservations(user.id)).filter((r) => r.status === "confirmed");
  const label = (r: (typeof reservations)[number]) =>
    `${r.from.commune} → ${r.to.commune} · ${format.dateTime(r.departAt, { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Algiers" })} · ${r.code}`;
  const items = await lostItemsOf(user.id);
  const tone = { open: "warning", found: "success", returned: "primary", not_found: "danger" } as const;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={t("lostPage")} subtitle={t("lostPageText")} icon={<PackageSearch className="size-5" />} />
      <LostItemsCenter trips={reservations.map((r) => ({ id: r.reservationId, label: label(r) }))} />
      <h2 className="text-lg font-bold">{t("lostMine")}</h2>
      {items.length === 0 ? (
        <Empty text={t("lostNone")} />
      ) : (
        <div className="space-y-3">
          {items.map((i) => {
            const r = reservations.find((x) => x.reservationId === i.reservationId);
            return (
              <Card key={i.id} className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone={tone[i.status]}>{t(`status.${i.status}`)}</Badge>
                  <span className="text-xs text-muted">{format.dateTime(i.createdAt, { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Algiers" })}</span>
                </div>
                <p className="mt-2 font-semibold">{i.description}</p>
                {r && <p className="text-sm text-muted">{label(r)}</p>}
                {i.note && <p className="mt-1 rounded-lg bg-surface-2 p-2 text-sm">{i.note}</p>}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
