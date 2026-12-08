"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { Button, Input } from "@/components/ui";
import { api } from "@/lib/utils";

type Props = { kind: "bus"; routeId: number; direction: 0 | 1; departAt: number; seats: number } | { kind: "lost"; id: number };

/** Actions de l'administrateur : ajouter un car / suivre un objet perdu */
export function OpsActions(props: Props) {
  const t = useTranslations("adminOps");
  const te = useTranslations("errors");
  const router = useRouter();
  const [loading, setLoading] = useState<string | null>(null);
  const [note, setNote] = useState("");

  if (props.kind === "bus") {
    return (
      <Button
        className="mt-3"
        size="sm"
        loading={loading === "bus"}
        onClick={async () => {
          setLoading("bus");
          const res = await api<{ notified: number }>("/api/admin/renfort", { body: { routeId: props.routeId, direction: props.direction, departAt: props.departAt, extraSeats: props.seats } });
          setLoading(null);
          if (!res.ok) return toast.error(te(res.error as never));
          toast.success(t("added", { count: res.data.notified }));
          router.refresh();
        }}
      >
        {t("addBus", { seats: props.seats })}
      </Button>
    );
  }
  const send = async (status: "found" | "returned" | "not_found") => {
    setLoading(status);
    const res = await api(`/api/admin/objets-perdus/${props.id}`, { body: { status, note } });
    setLoading(null);
    if (!res.ok) return toast.error(te(res.error as never));
    setNote("");
    router.refresh();
  };
  return (
    <div className="mt-3 space-y-2">
      <Input aria-label={t("note")} placeholder={t("note")} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="success" loading={loading === "found"} onClick={() => send("found")}>
          {t("markFound")}
        </Button>
        <Button size="sm" variant="outline" loading={loading === "returned"} onClick={() => send("returned")}>
          {t("markReturned")}
        </Button>
        <Button size="sm" variant="danger" loading={loading === "not_found"} onClick={() => send("not_found")}>
          {t("markNotFound")}
        </Button>
      </div>
    </div>
  );
}
