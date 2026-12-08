import "server-only";
import type { LiveSnapshot } from "./data";
import { arrivalsAtStop, planRoute, stopName, type Network } from "./network";
import { formatMinutes, minutesOfDay } from "./time";
import { findLine, findStops, findType, normalize } from "./text-match";
import { translator } from "./i18n-server";

/** Résumés textuels utilisés par l'assistant (avec ou sans IA générative) */
export function describeRoute(snap: LiveSnapshot, fromId: string, toId: string, locale: string): string {
  const { network } = snap;
  const s = (id: string) => stopName(network.stops.find((x) => x.id === id), locale);
  const route = planRoute(network, { kind: "stop", stopId: fromId }, { kind: "stop", stopId: toId }, snap.delays, snap.now);
  const t = translator(locale);
  if (!route) return t("route.noRoute");
  const parts = route.legs.map((leg) => {
    if (leg.type === "walk") return `${t("route.walk", { minutes: Math.max(1, Math.round(leg.minutes)), distance: `${Math.round(leg.distanceM)} m` })}${leg.toStopId ? ` ${t("route.walkTo", { stop: s(leg.toStopId) })}` : ""}`;
    const line = network.lines.find((l) => l.id === leg.lineId);
    const terminus = line ? (leg.direction === 0 ? line.stopIds.at(-1)! : line.stopIds[0]) : leg.toStopId;
    // Arrêts traversés sur ce tronçon, dans le sens du trajet
    let between: string[] = [];
    if (line) {
      const a = line.stopIds.indexOf(leg.fromStopId);
      const b = line.stopIds.indexOf(leg.toStopId);
      if (a >= 0 && b >= 0) between = (a <= b ? line.stopIds.slice(a, b + 1) : line.stopIds.slice(b, a + 1).reverse()).map(s);
    }
    const via = between.length > 2 ? ` — ${t("route.stopsVia", { stops: between.join(" · ") })}` : "";
    return `${t("route.takeLine", { code: line?.code ?? "" })} (${s(leg.fromStopId)}, ${t("route.direction", { stop: s(terminus) })}) → ${t("route.getOff", { stop: s(leg.toStopId) })}${via}`;
  });
  const next = route.nextDepartureAt ? ` ${t("route.nextBus", { time: formatMinutes(minutesOfDay(route.nextDepartureAt)) })}.` : "";
  return `${s(fromId)} → ${s(toId)} : ${t("route.total", { minutes: route.totalMin })}, ${t("route.transfers", { count: route.transfers })}.${next}\n${parts.map((p, i) => `${i + 1}. ${p}`).join("\n")}`;
}

export function describeArrivals(snap: LiveSnapshot, stopId: string, locale: string, lineId?: string | null): string {
  const { network } = snap;
  const t = translator(locale);
  const stop = network.stops.find((x) => x.id === stopId);
  const list = arrivalsAtStop(network, stopId, snap.delays, snap.buses, snap.now, 2)
    .filter((a) => !lineId || a.lineId === lineId)
    .slice(0, 5);
  if (!list.length) return `${stopName(stop, locale)} : ${t("map.noArrivals")}`;
  const lines = list.map((a) => {
    const line = network.lines.find((l) => l.id === a.lineId);
    const minutes = Math.max(0, Math.round((a.at - snap.now) / 60000));
    const delay = a.delayMin > 0 ? ` (+${a.delayMin} min)` : "";
    return `• ${t("route.takeLine", { code: line?.code ?? "" })} ${t("map.towards", { stop: stopName(network.stops.find((x) => x.id === a.terminusId), locale) })} : ${t("common.inMinutes", { count: minutes })}${delay}`;
  });
  return `${t("map.nextArrivals")} — ${stopName(stop, locale)}\n${lines.join("\n")}`;
}

export function describeStatus(snap: LiveSnapshot, locale: string): string {
  const t = translator(locale);
  return snap.network.lines
    .map((l) => {
      const st = snap.states[l.id];
      const parts: string[] = [];
      if (st?.disruption) parts.push(t(`reportTypes.${st.disruption}`));
      if (st && st.delay.minutes > 0) parts.push(st.delay.source === "reported" ? t("status.delayReported", { minutes: st.delay.minutes }) : t("status.delayPredicted", { minutes: st.delay.minutes }));
      if (st?.crowded) parts.push(t("status.crowded"));
      return `• ${l.code} · ${l.name} : ${parts.length ? parts.join(", ") : t("status.normal")}`;
    })
    .join("\n");
}

/** Réponse sans IA générative : on comprend la question avec des règles simples */
export function localAnswer(snap: LiveSnapshot, question: string, locale: string): string {
  const network: Network = snap.network;
  const stops = findStops(network, question);
  const lineId = findLine(network, question);
  const n = normalize(question);
  const t = translator(locale);
  if (stops.length >= 2) return describeRoute(snap, stops[0], stops[1], locale);
  if (stops.length === 1 && /(aller|go to|nrouh|rouh|كيفاش|comment|how|vers|to )/.test(n)) {
    // Une seule destination : on part de l'arrêt le plus central
    return describeRoute(snap, "centre" === stops[0] ? "bastos" : "centre", stops[0], locale);
  }
  if (stops.length === 1) return describeArrivals(snap, stops[0], locale, lineId);
  if (findType(question) || /retard|late|status|etat|perturb|تأخر|حالة/.test(n)) return describeStatus(snap, locale);
  return t("assistant.welcome");
}
