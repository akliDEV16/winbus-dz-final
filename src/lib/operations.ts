import "server-only";
import { and, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "./db";
import { communes, driverAssignments, lostItems, reservations, routes, sentAlerts, trips, users, waitlist } from "./db/schema";
import { reservationDetails, toRouteView } from "./booking";
import { notifyAdmins, notifyUsers, onceOnly } from "./notify";
import { DAY, DZ_OFFSET, HOUR, MINUTE, formatMinutes, minutesOfDay } from "./time";

/** Départ de nuit : à partir de 19 h ou avant 6 h (heure algérienne) */
export function isNight(departAt: number) {
  const m = minutesOfDay(departAt);
  return m >= 19 * 60 || m < 6 * 60;
}

/** Seuil de places en attente qui déclenche l'alerte « car supplémentaire » (plus bas la nuit) */
export const extraBusThreshold = (departAt: number) => (isNight(departAt) ? 3 : 6);

async function namesOf(routeId: number, direction: number) {
  const db = await getDb();
  const route = await db.query.routes.findFirst({ where: eq(routes.id, routeId) });
  if (!route) return null;
  const [o, d] = await Promise.all([
    db.query.communes.findFirst({ where: eq(communes.id, route.originCommuneId) }),
    db.query.communes.findFirst({ where: eq(communes.id, route.destCommuneId) }),
  ]);
  const from = direction === 0 ? o?.name : d?.name;
  const to = direction === 0 ? d?.name : o?.name;
  return { route, label: `${from ?? "?"} → ${to ?? "?"}` };
}

const hhmm = (ts: number) => formatMinutes(minutesOfDay(ts));

/* ------------------------------------------------------------------ */
/*  Liste d'attente et car supplémentaire                              */
/* ------------------------------------------------------------------ */

export async function joinWaitlist(userId: number, input: { routeId: number; direction: 0 | 1; departAt: number; seats: number }): Promise<"ok" | "invalid_trip" | "too_late"> {
  const db = await getDb();
  const route = await db.query.routes.findFirst({ where: and(eq(routes.id, input.routeId), eq(routes.active, true)) });
  if (!route) return "invalid_trip";
  const minutes = Math.round((((input.departAt + DZ_OFFSET) % DAY) + DAY) % DAY / MINUTE);
  if (!toRouteView(route).departures.includes(formatMinutes(minutes))) return "invalid_trip";
  if (input.departAt < Date.now() + 5 * MINUTE) return "too_late";
  if (input.departAt > Date.now() + 60 * DAY) return "invalid_trip";
  await db
    .insert(waitlist)
    .values({ userId, routeId: route.id, direction: input.direction, departAt: input.departAt, seats: input.seats, createdAt: Date.now() })
    .onConflictDoUpdate({ target: [waitlist.userId, waitlist.routeId, waitlist.direction, waitlist.departAt], set: { seats: input.seats, notifiedAt: null } });

  // Forte demande : on prévient l'administration (une alerte par palier, e-mail compris)
  const [row] = await db
    .select({ seats: sql<number>`coalesce(sum(${waitlist.seats}), 0)`, people: sql<number>`count(*)` })
    .from(waitlist)
    .where(and(eq(waitlist.routeId, route.id), eq(waitlist.direction, input.direction), eq(waitlist.departAt, input.departAt), isNull(waitlist.notifiedAt)));
  const threshold = extraBusThreshold(input.departAt);
  const waiting = Number(row?.seats ?? 0);
  if (waiting >= threshold && (await onceOnly(db, `extra:${route.id}:${input.direction}:${input.departAt}:${Math.floor(waiting / threshold)}`))) {
    const n = await namesOf(route.id, input.direction);
    await notifyAdmins(
      db,
      "extra_bus",
      (t) => ({
        title: t(isNight(input.departAt) ? "notif.extraBusNightTitle" : "notif.extraBusTitle"),
        body: t("notif.extraBusBody", { trip: n?.label ?? route.code, time: hhmm(input.departAt), seats: waiting, people: Number(row?.people ?? 0) }),
      }),
      { link: "/console/exploitation", email: true },
    );
  }
  return "ok";
}

/** Demandes en attente (pour l'administration), les plus urgentes d'abord */
export async function demandList() {
  const db = await getDb();
  const rows = await db
    .select({
      routeId: waitlist.routeId,
      direction: waitlist.direction,
      departAt: waitlist.departAt,
      seats: sql<number>`sum(${waitlist.seats})`,
      people: sql<number>`count(*)`,
    })
    .from(waitlist)
    .where(and(isNull(waitlist.notifiedAt), gt(waitlist.departAt, Date.now())))
    .groupBy(waitlist.routeId, waitlist.direction, waitlist.departAt)
    .orderBy(waitlist.departAt);
  const out = [];
  for (const r of rows) {
    const n = await namesOf(r.routeId, r.direction);
    out.push({ ...r, seats: Number(r.seats), people: Number(r.people), label: n?.label ?? "?", code: n?.route.code ?? "?", night: isNight(r.departAt), urgent: Number(r.seats) >= extraBusThreshold(r.departAt) });
  }
  return out.sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.departAt - b.departAt);
}

/** Prévient les voyageurs en attente d'un départ (places libérées ou car supplémentaire) */
async function notifyWaiting(routeId: number, direction: number, departAt: number, kind: "seat_freed" | "extra_bus_added") {
  const db = await getDb();
  const waiting = await db
    .select({ id: waitlist.id, userId: waitlist.userId })
    .from(waitlist)
    .where(and(eq(waitlist.routeId, routeId), eq(waitlist.direction, direction), eq(waitlist.departAt, departAt), isNull(waitlist.notifiedAt)));
  if (!waiting.length) return 0;
  const recipients = await db.query.users.findMany({ where: and(inArray(users.id, waiting.map((w) => w.userId)), eq(users.status, "active")) });
  const n = await namesOf(routeId, direction);
  const trip = n?.label ?? "";
  await notifyUsers(
    db,
    recipients,
    kind,
    (t) =>
      kind === "seat_freed"
        ? { title: t("notif.seatFreedTitle"), body: t("notif.seatFreedBody", { trip, time: hhmm(departAt) }) }
        : { title: t("notif.extraBusAddedTitle"), body: t("notif.extraBusAddedBody", { trip, time: hhmm(departAt) }) },
    { link: "/voyages", email: true },
  );
  await db.update(waitlist).set({ notifiedAt: Date.now() }).where(inArray(waitlist.id, waiting.map((w) => w.id)));
  return recipients.length;
}

/** Annulation d'un voyageur : la place libérée est proposée aux personnes en attente */
export async function onSeatFreed(routeId: number, direction: number, departAt: number) {
  return notifyWaiting(routeId, direction, departAt, "seat_freed");
}

/** L'administration ajoute un car supplémentaire (places en plus sur ce départ) */
export async function addExtraBus(input: { routeId: number; direction: 0 | 1; departAt: number; extraSeats: number }) {
  const db = await getDb();
  const route = await db.query.routes.findFirst({ where: eq(routes.id, input.routeId) });
  if (!route) return null;
  await db.insert(trips).values({ routeId: route.id, direction: input.direction, departAt: input.departAt, seats: route.seats }).onConflictDoNothing();
  const [trip] = await db
    .update(trips)
    .set({ seats: sql`${trips.seats} + ${input.extraSeats}` })
    .where(and(eq(trips.routeId, route.id), eq(trips.direction, input.direction), eq(trips.departAt, input.departAt)))
    .returning();
  const notified = await notifyWaiting(route.id, input.direction, input.departAt, "extra_bus_added");
  return { seats: trip?.seats ?? route.seats, notified };
}

/* ------------------------------------------------------------------ */
/*  Objets perdus                                                      */
/* ------------------------------------------------------------------ */

export async function declareLostItem(userId: number, reservationId: number, description: string): Promise<"ok" | "not_found"> {
  const db = await getDb();
  const d = await reservationDetails({ reservationId });
  if (!d || d.userId !== userId) return "not_found";
  const now = Date.now();
  await db.insert(lostItems).values({ userId, reservationId, routeId: d.routeId, description, createdAt: now, updatedAt: now });
  const trip = `${d.from.commune} → ${d.to.commune}`;
  await notifyAdmins(db, "lost_item", (t) => ({ title: t("notif.lostTitle"), body: t("notif.lostBody", { trip, code: d.code, description }) }), { link: "/console/exploitation", email: true });
  // Le chauffeur de la ligne est prévenu pour vérifier son car
  const drivers = await db
    .select({ u: users })
    .from(driverAssignments)
    .innerJoin(users, eq(users.id, driverAssignments.driverId))
    .where(and(eq(driverAssignments.routeId, d.routeId), eq(driverAssignments.active, true)));
  await notifyUsers(db, drivers.map((x) => x.u), "lost_item", (t) => ({ title: t("notif.lostTitle"), body: t("notif.lostBody", { trip, code: d.code, description }) }), { link: "/espace/chauffeur" });
  return "ok";
}

export async function lostItemsOf(userId: number) {
  const db = await getDb();
  return db.select().from(lostItems).where(eq(lostItems.userId, userId)).orderBy(desc(lostItems.createdAt));
}

export async function updateLostItem(id: number, status: "found" | "returned" | "not_found", note: string | null) {
  const db = await getDb();
  const [item] = await db.update(lostItems).set({ status, note, updatedAt: Date.now() }).where(eq(lostItems.id, id)).returning();
  if (!item) return false;
  const owner = await db.query.users.findFirst({ where: eq(users.id, item.userId) });
  if (owner) {
    await notifyUsers(
      db,
      [owner],
      "lost_item",
      (t) => ({ title: t("notif.lostUpdateTitle"), body: `${t(`notif.lostStatus.${status}`, { description: item.description })}${note ? ` — ${note}` : ""}` }),
      { link: `/espace/reservations/${item.reservationId}`, email: true },
    );
  }
  return true;
}

/* ------------------------------------------------------------------ */
/*  Arrivée du car à chaque arrêt (à partir du GPS du chauffeur)       */
/* ------------------------------------------------------------------ */

/** Coordonnées (centres-villes) des villes desservies par les trajets */
const PLACES: Record<string, [number, number]> = {
  "Tizi Ouzou": [36.7169, 4.0497],
  Azazga: [36.7447, 4.3717],
  "Aïn El Hammam": [36.5683, 4.3094],
  Boghni: [36.5422, 3.9533],
  "Bordj Bou Arréridj": [36.0731, 4.7611],
  Bouira: [36.38, 3.9014],
  Boumerdès: [36.7664, 3.4772],
  Béjaïa: [36.7509, 5.0567],
  Chlef: [36.165, 1.3317],
  Constantine: [36.365, 6.6147],
  "Draâ Ben Khedda": [36.7333, 3.9667],
  "Draâ El Mizan": [36.5333, 3.8333],
  Fréha: [36.7528, 4.3156],
  Irdjen: [36.6667, 4.15],
  "Larbaâ Nath Irathen": [36.6333, 4.2],
  Makouda: [36.7917, 4.0667],
  Mechtras: [36.55, 4.0167],
  Oran: [35.6971, -0.6308],
  Ouaguenoun: [36.775, 4.1667],
  Sétif: [36.1911, 5.4137],
  Tigzirt: [36.8936, 4.1225],
  "Tizi Gheniff": [36.59, 3.77],
  "Tizi Rached": [36.6717, 4.1919],
  Alger: [36.7754, 3.0589],
  "Alger-Centre": [36.7754, 3.0589],
};

function distanceKm(a: [number, number], b: [number, number]) {
  const r = Math.PI / 180;
  const dLat = (b[0] - a[0]) * r;
  const dLng = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Arrêts d'un trajet dans le sens du voyage, avec l'heure prévue à chacun (au prorata des distances) */
async function stopsPlan(route: typeof routes.$inferSelect, direction: number, departAt: number) {
  const db = await getDb();
  const [o, d] = await Promise.all([
    db.query.communes.findFirst({ where: eq(communes.id, route.originCommuneId) }),
    db.query.communes.findFirst({ where: eq(communes.id, route.destCommuneId) }),
  ]);
  const names = [o?.name ?? "", ...toRouteView(route).via, d?.name ?? ""];
  const ordered = direction === 0 ? names : [...names].reverse();
  const cumul = [0];
  for (let i = 1; i < ordered.length; i++) {
    const p = PLACES[ordered[i - 1]];
    const q = PLACES[ordered[i]];
    cumul.push(cumul[i - 1] + (p && q ? distanceKm(p, q) : 0));
  }
  const total = cumul.at(-1) || 1;
  const duration = route.durationMin * MINUTE;
  return ordered.map((name, i) => ({
    name,
    coords: PLACES[name] ?? null,
    // sans coordonnées connues, on répartit l'heure selon la position dans la liste
    expectedAt: departAt + Math.round(duration * (cumul.at(-1) ? cumul[i] / total : i / Math.max(1, ordered.length - 1))),
  }));
}

/** Appelé à chaque position GPS du chauffeur : à chaque arrêt, les voyageurs reçoivent heure, retard, prochain arrêt et arrivée prévue */
export async function notifyStopArrivals(routeId: number, lat: number, lng: number) {
  const db = await getDb();
  const route = await db.query.routes.findFirst({ where: eq(routes.id, routeId) });
  if (!route) return;
  const now = Date.now();
  const running = await db
    .select()
    .from(trips)
    .where(and(eq(trips.routeId, routeId), gt(trips.departAt, now - route.durationMin * MINUTE - 2 * HOUR), sql`${trips.departAt} <= ${now + 20 * MINUTE}`));
  const here: [number, number] = [lat, lng];
  for (const trip of running) {
    const plan = await stopsPlan(route, trip.direction, trip.departAt);
    const idx = plan.findIndex((p) => p.coords && distanceKm(here, p.coords) <= 2);
    if (idx < 0) continue;
    const stop = plan[idx];
    if (!(await onceOnly(db, `arrival:${trip.id}:${stop.name}`))) continue;
    const passengers = await db
      .select({ u: users })
      .from(reservations)
      .innerJoin(users, eq(users.id, reservations.userId))
      .where(and(eq(reservations.tripId, trip.id), eq(reservations.status, "confirmed")));
    if (!passengers.length) continue;
    const last = idx === plan.length - 1;
    // Retard mesuré à cet arrêt, reporté sur la suite du trajet
    const delayMin = Math.round((now - stop.expectedAt) / MINUTE);
    const shift = Math.max(0, now - stop.expectedAt);
    const next = last ? null : plan[idx + 1];
    const dest = plan[plan.length - 1];
    const time = hhmm(now);
    await notifyUsers(
      db,
      passengers.map((p) => p.u),
      "arrival",
      (t) => {
        const delay = delayMin > 2 ? t("notif.lateBy", { minutes: delayMin }) : t("notif.onTime");
        return last
          ? {
              title: t("notif.arrivedFinalTitle", { stop: stop.name, time }),
              body: t("notif.arrivedFinalBody", { stop: stop.name, time, minutes: Math.max(1, Math.round((now - trip.departAt) / MINUTE)), delay }),
            }
          : {
              title: t("notif.arrivalTitle", { stop: stop.name, time }),
              body: t("notif.arrivalBody", {
                stop: stop.name,
                time,
                delay,
                next: next!.name,
                nextTime: hhmm(next!.expectedAt + shift),
                dest: dest.name,
                destTime: hhmm(dest.expectedAt + shift),
                left: plan.length - 1 - idx,
              }),
            };
      },
      { link: "/espace/reservations" },
    );
  }
}

/** Frise du trajet pour le billet : arrêts passés (heure réelle) et à venir (heure prévue) */
export async function tripTimeline(routeId: number, direction: number, departAt: number) {
  const db = await getDb();
  const route = await db.query.routes.findFirst({ where: eq(routes.id, routeId) });
  if (!route) return [];
  const trip = await db.query.trips.findFirst({ where: and(eq(trips.routeId, routeId), eq(trips.direction, direction), eq(trips.departAt, departAt)) });
  const plan = await stopsPlan(route, direction, departAt);
  const passed = trip
    ? await db
        .select({ key: sentAlerts.key, at: sentAlerts.createdAt })
        .from(sentAlerts)
        .where(inArray(sentAlerts.key, plan.map((p) => `arrival:${trip.id}:${p.name}`)))
    : [];
  return plan.map((p) => ({ name: p.name, expectedAt: p.expectedAt, passedAt: passed.find((x) => x.key === `arrival:${trip!.id}:${p.name}`)?.at ?? null }));
}

/* ------------------------------------------------------------------ */
/*  Trajets favoris (enregistrés automatiquement dès 2 réservations)   */
/* ------------------------------------------------------------------ */

export async function favoriteTrips(userId: number) {
  const db = await getDb();
  const rows = await db
    .select({ routeId: trips.routeId, direction: trips.direction, times: sql<number>`count(*)` })
    .from(reservations)
    .innerJoin(trips, eq(trips.id, reservations.tripId))
    .where(and(eq(reservations.userId, userId), eq(reservations.status, "confirmed")))
    .groupBy(trips.routeId, trips.direction)
    .having(sql`count(*) >= 2`)
    .orderBy(sql`count(*) desc`)
    .limit(4);
  const out = [];
  for (const r of rows) {
    const route = await db.query.routes.findFirst({ where: eq(routes.id, r.routeId) });
    if (!route) continue;
    const from = r.direction === 0 ? route.originCommuneId : route.destCommuneId;
    const to = r.direction === 0 ? route.destCommuneId : route.originCommuneId;
    const n = await namesOf(r.routeId, r.direction);
    out.push({ from, to, label: n?.label ?? "", times: Number(r.times) });
  }
  return out;
}
