"use client";

import { Bus, ExternalLink, Workflow, Globe2, Route, TicketCheck, LayoutDashboard, LogOut, Megaphone, MessageSquare, Siren, Star, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const ITEMS = [
  { path: "", key: "dashboard", icon: LayoutDashboard },
  { path: "/reservations", key: "bookings", icon: TicketCheck },
  { path: "/exploitation", key: "ops", icon: Workflow },
  { path: "/trajets", key: "routes", icon: Route },
  { path: "/geographie", key: "geo", icon: Globe2 },
  { path: "/utilisateurs", key: "users", icon: Users },
  { path: "/signalements", key: "reports", icon: Siren },
  { path: "/reseau", key: "network", icon: Bus },
  { path: "/annonces", key: "announcements", icon: Megaphone },
  { path: "/messages", key: "messages", icon: MessageSquare },
  { path: "/avis", key: "reviews", icon: Star },
] as const;

/** Menu de l'administration (les liens utilisent le chemin secret) */
export function AdminNav({ base, counts }: { base: string; counts: Partial<Record<(typeof ITEMS)[number]["key"], number>> }) {
  const t = useTranslations("admin");
  const pathname = usePathname();
  const router = useRouter();
  const current = pathname.startsWith(base) ? pathname.slice(base.length) : pathname.replace(/^\/console/, "");
  const logout = async () => {
    await fetch("/api/admin/deconnexion", { method: "POST" });
    router.push("/");
    router.refresh();
  };
  return (
    <nav aria-label={t("title")} className="card p-2 lg:sticky lg:top-20">
      <ul className="flex gap-1 overflow-x-auto lg:flex-col">
        {ITEMS.map((item) => {
          const active = item.path === "" ? current === "" || current === "/" : current.startsWith(item.path);
          const n = counts[item.key];
          return (
            <li key={item.key} className="shrink-0">
              <Link href={`${base}${item.path}`} className={cn("flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition", active ? "bg-primary/10 text-primary" : "hover:bg-surface-2")} aria-current={active ? "page" : undefined}>
                <item.icon className="size-4" aria-hidden />
                {t(`menu.${item.key}`)}
                {n ? <span className="ms-auto grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1 text-[11px] font-bold text-white">{n}</span> : null}
              </Link>
            </li>
          );
        })}
        <li className="shrink-0 lg:mt-2 lg:border-t lg:border-border lg:pt-2">
          <Link href="/" className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium hover:bg-surface-2">
            <ExternalLink className="size-4" aria-hidden />
            {t("backToSite")}
          </Link>
        </li>
        <li className="shrink-0">
          <button type="button" onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-danger hover:bg-surface-2">
            <LogOut className="size-4" aria-hidden />
            {t("logout")}
          </button>
        </li>
      </ul>
    </nav>
  );
}
