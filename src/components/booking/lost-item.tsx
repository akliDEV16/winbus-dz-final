"use client";

import { PackageSearch } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Alert, Badge, Button, Card, Textarea } from "@/components/ui";
import { api } from "@/lib/utils";

type Item = { id: number; description: string; status: "open" | "found" | "returned" | "not_found"; note: string | null };

/** Déclaration d'un objet perdu sur ce trajet + suivi des déclarations du voyageur */
export function LostItem({ reservationId, items }: { reservationId: number; items: Item[] }) {
  const t = useTranslations("ops");
  const te = useTranslations("errors");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tones = { open: "warning", found: "success", returned: "primary", not_found: "danger" } as const;
  return (
    <Card className="space-y-3 p-4">
      <p className="flex items-center gap-2 font-semibold">
        <PackageSearch className="size-5 text-primary" aria-hidden />
        {t("lostTitle")}
      </p>
      {items.length > 0 && (
        <ul className="space-y-2">
          {items.map((i) => (
            <li key={i.id} className="rounded-xl bg-surface-2 p-3 text-sm">
              <Badge tone={tones[i.status]}>{t(`status.${i.status}`)}</Badge>
              <p className="mt-1">{i.description}</p>
              {i.note && <p className="text-xs text-muted">{i.note}</p>}
            </li>
          ))}
        </ul>
      )}
      {sent ? (
        <Alert tone="success">{t("lostSent")}</Alert>
      ) : (
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            setLoading(true);
            const res = await api("/api/objets-perdus", { body: { reservationId, description } });
            setLoading(false);
            if (!res.ok) return setError(te(res.error as never));
            setSent(true);
          }}
        >
          <p className="text-sm text-muted">{t("lostText")}</p>
          <Textarea aria-label={t("lostTitle")} required minLength={3} maxLength={400} placeholder={t("lostPlaceholder")} value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-20" />
          {error && <Alert tone="danger">{error}</Alert>}
          <Button type="submit" size="sm" variant="outline" loading={loading}>
            {t("lostSend")}
          </Button>
        </form>
      )}
    </Card>
  );
}
