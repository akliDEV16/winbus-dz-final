"use client";

import { PackageSearch } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Alert, Button, Card, Field, Select, Textarea } from "@/components/ui";
import { api } from "@/lib/utils";

/** Déclarer un objet perdu en choisissant l'un de ses voyages */
export function LostItemsCenter({ trips }: { trips: { id: number; label: string }[] }) {
  const t = useTranslations("ops");
  const te = useTranslations("errors");
  const router = useRouter();
  const [reservationId, setReservationId] = useState(trips[0] ? String(trips[0].id) : "");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!trips.length) return <Alert tone="primary">{t("lostNoTrip")}</Alert>;
  return (
    <Card className="space-y-3">
      <p className="flex items-center gap-2 font-semibold">
        <PackageSearch className="size-5 text-primary" aria-hidden />
        {t("lostTitle")}
      </p>
      <p className="text-sm text-muted">{t("lostText")}</p>
      {sent && <Alert tone="success">{t("lostSent")}</Alert>}
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          setSent(false);
          setLoading(true);
          const res = await api("/api/objets-perdus", { body: { reservationId: Number(reservationId), description } });
          setLoading(false);
          if (!res.ok) return setError(te(res.error as never));
          setSent(true);
          setDescription("");
          router.refresh();
        }}
      >
        <Field label={t("lostTrip")} htmlFor="lost-trip">
          <Select id="lost-trip" value={reservationId} onChange={(e) => setReservationId(e.target.value)}>
            {trips.map((tr) => (
              <option key={tr.id} value={tr.id}>
                {tr.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("lostWhat")} htmlFor="lost-desc">
          <Textarea id="lost-desc" required minLength={3} maxLength={400} placeholder={t("lostPlaceholder")} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        {error && <Alert tone="danger">{error}</Alert>}
        <Button type="submit" loading={loading}>
          {t("lostSend")}
        </Button>
      </form>
    </Card>
  );
}
