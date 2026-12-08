import { LineBadge } from "@/components/ui";
import { cn } from "@/lib/utils";

type Item = { code: string; color: string; text: string; tone: "ok" | "warn" | "bad" };

/** État du réseau urbain en direct : une pastille par ligne, sans défilement ni doublon */
export function NetworkStatus({ title, updated, items }: { title: string; updated: string; items: Item[] }) {
  const dot = { ok: "bg-success", warn: "bg-warning", bad: "bg-danger" } as const;
  return (
    <div className="border-y border-border bg-surface/70 py-3">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 sm:px-6">
        <p className="flex items-center gap-2 text-sm font-bold">
          <span className="relative flex size-2.5" aria-hidden>
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-75" />
            <span className="relative inline-flex size-2.5 rounded-full bg-success" />
          </span>
          {title}
          <span className="text-xs font-normal text-muted">· {updated}</span>
        </p>
        <ul className="flex flex-wrap gap-2">
          {items.map((it) => (
            <li key={it.code} className="flex items-center gap-2 rounded-full border border-border bg-surface px-2 py-1 text-xs font-medium shadow-sm transition hover:-translate-y-0.5">
              <LineBadge code={it.code} color={it.color} className="h-5 min-w-5 text-[10px]" />
              <span className={cn("size-2 rounded-full", dot[it.tone], it.tone !== "ok" && "animate-pulse")} aria-hidden />
              {it.text}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
