import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, type Db } from "./db";
import { communes, dairas, driverAssignments, liveBuses, qrValidations, reservations, routeReviews, routes, tickets, trips, users, wilayas } from "./db/schema";
import { DAY, DZ_OFFSET, MINUTE, formatMinutes } from "./time";
import { planStops } from "./places";

/* ------------------------------------------------------------------ */
/*  Géographie                                                         */
/* ------------------------------------------------------------------ */

export type Geo = {
  wilayas: { id: number; nameFr: string; nameAr: string }[];
  dairas: { id: number; wilayaId: number; name: string }[];
  communes: { id: number; wilayaId: number; dairaId: number | null; name: string; lat: number | null; lng: number | null }[];
};

export async function loadGeo(db?: Db): Promise<Geo> {
  const d = db ?? (await getDb());
  const [w, da, c] = await Promise.all([d.select().from(wilayas).orderBy(wilayas.id), d.select().from(dairas).orderBy(dairas.name), d.select().from(communes).orderBy(communes.name)]);
  return { wilayas: w, dairas: da, communes: c };
}

/* ------------------------------------------------------------------ */
/*  Recherche de trajets                                               */
/* ------------------------------------------------------------------ */

export type RouteView = {
  id: number;
  code: string;
  kind: "local" | "interwilaya";
  originCommuneId: number;
  destCommuneId: number;
  via: string[];
  priceDa: number;
  durationMin: number;
  seats: number;
  departures: string[];
  active: boolean;
};

export function toRouteView(r: typeof routes.$inferSelect): RouteView {
  return { ...r, via: JSON.parse(r.via) as string[], departures: (JSON.parse(r.departures) as string[]).sort() };
}

/** Minuit (heure algérienne) d'une date « AAAA-MM-JJ » */
export function dayStartOf(date: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - DZ_OFFSET;
}

function timeToMinutes(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export type TripOffer = {
  routeId: number;
  code: string;
  kind: "local" | "interwilaya";
  direction: 0 | 1;
  fromCommuneId: number;
  toCommuneId: number;
  via: string[];
  departAt: number;
  arriveAt: number;
  priceDa: number;
  seatsLeft: number;
  seatsTotal: number;
  rating: number | null;
  reviews: number;
  /** Tous les arrêts du trajet, dans l'ordre, avec l'heure de passage prévue */
  stops: { name: string; at: number }[];
};

/** Places déjà réservées pour un départ donné */
async function bookedSeats(db: Db, routeId: number, direction: number, departAts: number[]) {
  if (!departAts.length) return new Map<number, { booked: number; capacity: number }>();
  const rows = await db
    .select({ departAt: trips.departAt, capacity: trips.seats, seats: sql<number>`coalesce(sum(${reservations.seats}), 0)` })
    .from(trips)
    .leftJoin(reservations, and(eq(reservations.tripId, trips.id), eq(reservations.status, "confirmed")))
    .where(and(eq(trips.routeId, routeId), eq(trips.direction, direction), inArray(trips.departAt, departAts)))
    .groupBy(trips.departAt);
  // capacity : places du départ (augmentées quand l'admin ajoute un car supplémentaire)
  return new Map(rows.map((r) => [r.departAt, { booked: Number(r.seats), capacity: Number(r.capacity) }]));
}

/** Trouve automatiquement les trajets (dans les deux sens) reliant deux communes à une date */
export async function searchTrips(input: { fromCommuneId: number; toCommuneId: number; date: string; seats: number }): Promise<TripOffer[]> {
  const db = await getDb();
  const start = dayStartOf(input.date);
  if (start === null) return [];
  const all = (await db.select().from(routes).where(eq(routes.active, true))).map(toRouteView);
  const ratings = await db
    .select({ routeId: routeReviews.routeId, avg: sql<number>`avg(${routeReviews.rating})`, n: sql<number>`count(*)` })
    .from(routeReviews)
    .where(eq(routeReviews.hidden, false))
    .groupBy(routeReviews.routeId);
  const now = Date.now();
  const names = new Map((await db.select({ id: communes.id, name: communes.name }).from(communes)).map((c) => [c.id, c.name]));
  const offers: TripOffer[] = [];
  for (const r of all) {
    let direction: 0 | 1 | null = null;
    if (r.originCommuneId === input.fromCommuneId && r.destCommuneId === input.toCommuneId) direction = 0;
    else if (r.originCommuneId === input.toCommuneId && r.destCommuneId === input.fromCommuneId) direction = 1;
    if (direction === null) continue;
    const departAts = r.departures.map((t) => start + timeToMinutes(t) * MINUTE).filter((d) => d > now + 5 * MINUTE);
    const booked = await bookedSeats(db, r.id, direction, departAts);
    const rating = ratings.find((x) => x.routeId === r.id);
    for (const departAt of departAts) {
      const b = booked.get(departAt);
      const capacity = b?.capacity ?? r.seats;
      const left = capacity - (b?.booked ?? 0);
      offers.push({
        routeId: r.id,
        code: r.code,
        kind: r.kind,
        direction,
        fromCommuneId: input.fromCommuneId,
        toCommuneId: input.toCommuneId,
        via: direction === 0 ? r.via : [...r.via].reverse(),
        departAt,
        arriveAt: departAt + r.durationMin * MINUTE,
        priceDa: r.priceDa,
        seatsLeft: Math.max(0, left),
        seatsTotal: capacity,
        rating: rating ? Math.round(Number(rating.avg) * 10) / 10 : null,
        reviews: rating ? Number(rating.n) : 0,
        stops: planStops(
          direction === 0
            ? [names.get(r.originCommuneId) ?? "", ...r.via, names.get(r.destCommuneId) ?? ""]
            : [names.get(r.destCommuneId) ?? "", ...[...r.via].reverse(), names.get(r.originCommuneId) ?? ""],
          departAt,
          r.durationMin,
        ),
      });
    }
  }
  return offers.sort((a, b) => a.departAt - b.departAt);
}

/* ------------------------------------------------------------------ */
/*  Réservation et billet                                              */
/* ------------------------------------------------------------------ */

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function randomCode(length: number) {
  const bytes = randomBytes(length);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

function secret() {
  return process.env.SESSION_SECRET || "winbus-dev-secret-a-changer";
}

/* ------------------------------------------------------------------ */
/*  QR dynamique (anti-capture d'écran)                                 */
/*  Le billet affiche un QR recalculé toutes les 30 s sur le téléphone : */
/*  WB2.<code billet>.<tranche de 30 s>.<signature HMAC>                */
/*  Une capture d'écran est figée : elle expire au bout d'une minute.   */
/* ------------------------------------------------------------------ */

export const QR_STEP_MS = 30_000;

/** Clé propre à chaque billet (dérivée de la clé du serveur), confiée au seul propriétaire du billet */
export function ticketKey(code: string): string {
  return createHmac("sha256", secret()).update(`rot:${code}`).digest("base64url");
}

function rotatingSig(code: string, step: number) {
  return createHmac("sha256", Buffer.from(ticketKey(code), "base64url")).update(`${code}.${step}`).digest("base64url").slice(0, 22);
}

/** QR valide pour une tranche de 30 s (le téléphone calcule exactement la même chose) */
export function ticketPayload(code: string, at = Date.now()) {
  const step = Math.floor(at / QR_STEP_MS);
  return `WB2.${code}.${step}.${rotatingSig(code, step)}`;
}

export type ParsedPayload = { code: string; manual: boolean } | { error: "invalid" | "qr_expired" };

/**
 * Lecture d'un QR scanné :
 * - QR dynamique signé et récent (≤ 1 min, marge pour l'horloge du téléphone) → accepté ;
 * - QR dynamique trop ancien (capture d'écran) ou ancien QR fixe → « QR expiré » ;
 * - code du billet tapé à la main → accepté, mais contrôle d'identité obligatoire.
 */
export function parsePayload(payload: string, now = Date.now()): ParsedPayload {
  const text = payload.trim();
  const manual = /^T-[A-Z0-9]{10}$/.exec(text.toUpperCase());
  if (manual) return { code: manual[0], manual: true };
  if (/^WB1\./.test(text)) return { error: "qr_expired" };
  const m = /^WB2\.(T-[A-Z0-9]{10})\.(\d{1,12})\.([A-Za-z0-9_-]{22})$/.exec(text);
  if (!m) return { error: "invalid" };
  const step = Number(m[2]);
  const expected = Buffer.from(rotatingSig(m[1], step));
  const given = Buffer.from(m[3]);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { error: "invalid" };
  const current = Math.floor(now / QR_STEP_MS);
  if (step < current - 2 || step > current + 1) return { error: "qr_expired" };
  return { code: m[1], manual: false };
}

export type BookingError = "invalid_trip" | "no_seats" | "too_late";

/**
 * Réserve des places. La vérification des places restantes et l'insertion sont faites
 * dans UNE SEULE requête SQL (pas de surréservation, même avec des clics simultanés).
 */
export async function reserve(userId: number, input: { routeId: number; direction: 0 | 1; departAt: number; seats: number }): Promise<{ error: BookingError } | { reservationId: number; code: string }> {
  const db = await getDb();
  const route = await db.query.routes.findFirst({ where: and(eq(routes.id, input.routeId), eq(routes.active, true)) });
  if (!route) return { error: "invalid_trip" };
  const view = toRouteView(route);
  const minutes = Math.round((((input.departAt + DZ_OFFSET) % DAY) + DAY) % DAY / MINUTE);
  if (!view.departures.includes(formatMinutes(minutes))) return { error: "invalid_trip" };
  if (input.departAt < Date.now() + 5 * MINUTE) return { error: "too_late" };
  if (input.departAt > Date.now() + 60 * DAY) return { error: "invalid_trip" };

  await db.insert(trips).values({ routeId: route.id, direction: input.direction, departAt: input.departAt, seats: route.seats }).onConflictDoNothing();
  const trip = await db.query.trips.findFirst({ where: and(eq(trips.routeId, route.id), eq(trips.direction, input.direction), eq(trips.departAt, input.departAt)) });
  if (!trip) return { error: "invalid_trip" };

  const code = `WB-${randomCode(6)}`;
  const now = Date.now();
  const inserted = await db.all<{ id: number }>(sql`
    INSERT INTO reservations (code, user_id, trip_id, seats, status, created_at)
    SELECT ${code}, ${userId}, ${trip.id}, ${input.seats}, 'confirmed', ${now}
    WHERE (SELECT coalesce(sum(seats), 0) FROM reservations WHERE trip_id = ${trip.id} AND status = 'confirmed') + ${input.seats} <= ${trip.seats}
    RETURNING id`);
  if (!inserted.length) return { error: "no_seats" };
  const reservationId = inserted[0].id;
  await db.insert(tickets).values({ reservationId, code: `T-${randomCode(10)}`, createdAt: now });
  return { reservationId, code };
}

/** Détail complet d'une réservation (billet, trajet, voyageur) */
export async function reservationDetails(where: { reservationId?: number; ticketCode?: string }) {
  const db = await getDb();
  const rows = await db
    .select({ r: reservations, t: tickets, trip: trips, route: routes, passenger: users.name })
    .from(reservations)
    .innerJoin(tickets, eq(tickets.reservationId, reservations.id))
    .innerJoin(trips, eq(trips.id, reservations.tripId))
    .innerJoin(routes, eq(routes.id, trips.routeId))
    .innerJoin(users, eq(users.id, reservations.userId))
    .where(where.reservationId ? eq(reservations.id, where.reservationId) : eq(tickets.code, where.ticketCode ?? ""))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  const route = toRouteView(row.route);
  const from = row.trip.direction === 0 ? route.originCommuneId : route.destCommuneId;
  const to = row.trip.direction === 0 ? route.destCommuneId : route.originCommuneId;
  const names = await db.select({ id: communes.id, name: communes.name, wilayaId: communes.wilayaId }).from(communes).where(inArray(communes.id, [from, to]));
  const ws = await db.select().from(wilayas).where(inArray(wilayas.id, names.map((n) => n.wilayaId)));
  const label = (id: number) => {
    const c = names.find((n) => n.id === id);
    const w = ws.find((x) => x.id === c?.wilayaId);
    return { commune: c?.name ?? "", wilaya: w?.nameFr ?? "", wilayaAr: w?.nameAr ?? "", wilayaId: w?.id ?? 0 };
  };
  return {
    reservationId: row.r.id,
    userId: row.r.userId,
    code: row.r.code,
    status: row.r.status,
    seats: row.r.seats,
    createdAt: row.r.createdAt,
    ticketId: row.t.id,
    ticketCode: row.t.code,
    ticketStatus: row.t.status,
    usedAt: row.t.usedAt,
    passenger: row.passenger,
    routeId: route.id,
    routeCode: route.code,
    kind: route.kind,
    direction: row.trip.direction,
    departAt: row.trip.departAt,
    arriveAt: row.trip.departAt + route.durationMin * MINUTE,
    priceDa: route.priceDa,
    totalDa: route.priceDa * row.r.seats,
    from: label(from),
    to: label(to),
    via: row.trip.direction === 0 ? route.via : [...route.via].reverse(),
  };
}
export type ReservationDetails = NonNullable<Awaited<ReturnType<typeof reservationDetails>>>;

/** Liste des réservations d'un voyageur */
export async function userReservations(userId: number) {
  const db = await getDb();
  const ids = await db.select({ id: reservations.id }).from(reservations).where(eq(reservations.userId, userId));
  const list = (await Promise.all(ids.map((r) => reservationDetails({ reservationId: r.id })))).filter((x): x is ReservationDetails => Boolean(x));
  const reviewed = new Set((await db.select({ id: routeReviews.reservationId }).from(routeReviews).where(eq(routeReviews.userId, userId))).map((r) => r.id));
  return list.map((r) => ({ ...r, reviewed: reviewed.has(r.reservationId) })).sort((a, b) => b.departAt - a.departAt);
}

export const CANCEL_DEADLINE = 30 * MINUTE;

/** Annulation par le voyageur (avant le départ, billet non utilisé) */
export async function cancelReservation(userId: number, reservationId: number): Promise<"ok" | "not_found" | "too_late"> {
  const db = await getDb();
  const d = await reservationDetails({ reservationId });
  if (!d || d.userId !== userId || d.status !== "confirmed") return "not_found";
  // Annulation au plus tard 30 min avant le départ (la place peut encore être reprise)
  if (d.ticketStatus !== "valid" || d.departAt < Date.now() + CANCEL_DEADLINE) return "too_late";
  const updated = await db
    .update(tickets)
    .set({ status: "cancelled" })
    .where(and(eq(tickets.id, d.ticketId), eq(tickets.status, "valid")))
    .returning({ id: tickets.id });
  if (!updated.length) return "too_late";
  await db.update(reservations).set({ status: "cancelled", cancelledAt: Date.now() }).where(eq(reservations.id, reservationId));
  return "ok";
}

/* ------------------------------------------------------------------ */
/*  Chauffeur : affectation unique et contrôle des billets             */
/* ------------------------------------------------------------------ */

export async function activeAssignment(driverId: number) {
  const db = await getDb();
  const a = await db.query.driverAssignments.findFirst({ where: and(eq(driverAssignments.driverId, driverId), eq(driverAssignments.active, true)) });
  if (!a) return null;
  const route = await db.query.routes.findFirst({ where: eq(routes.id, a.routeId) });
  return route ? { assignment: a, route: toRouteView(route) } : null;
}

/** Affecte UNE ligne au chauffeur (l'ancienne affectation est désactivée) */
export async function assignRoute(driverId: number, routeId: number, adminId: number) {
  const db = await getDb();
  await db.update(driverAssignments).set({ active: false }).where(and(eq(driverAssignments.driverId, driverId), eq(driverAssignments.active, true)));
  await db.insert(driverAssignments).values({ driverId, routeId, active: true, assignedAt: Date.now(), assignedBy: adminId });
}

export type ScanResult = "valid" | "already_used" | "invalid" | "wrong_line" | "cancelled" | "expired" | "qr_expired";

/** Étape 1 du contrôle : lecture et vérification, sans rien modifier */
export async function checkTicket(driverId: number, payload: string): Promise<{ result: ScanResult; details: ReservationDetails | null; manual?: boolean }> {
  const parsed = parsePayload(payload);
  if ("error" in parsed) return { result: parsed.error, details: null };
  const details = await reservationDetails({ ticketCode: parsed.code });
  if (!details) return { result: "invalid", details: null };
  const manual = parsed.manual;
  const assignment = await activeAssignment(driverId);
  if (details.status === "cancelled" || details.ticketStatus === "cancelled") return { result: "cancelled", details };
  if (!assignment || assignment.route.id !== details.routeId) return { result: "wrong_line", details };
  if (details.ticketStatus === "used") return { result: "already_used", details };
  if (details.departAt < Date.now() - 12 * 60 * MINUTE) return { result: "expired", details };
  return { result: "valid", details, manual };
}

/**
 * Étape 2 : validation de l'embarquement.
 * UNE SEULE requête SQL conditionnelle : le billet passe à « utilisé » seulement s'il est encore
 * « valide », que sa réservation est confirmée et que son trajet est celui du chauffeur.
 * Deux validations simultanées du même billet : une seule peut réussir.
 */
export async function validateTicket(driverId: number, payload: string): Promise<{ result: ScanResult | "validated"; details: ReservationDetails | null; manual?: boolean }> {
  const db = await getDb();
  const check = await checkTicket(driverId, payload);
  if (check.result !== "valid" || !check.details) {
    await db.insert(qrValidations).values({ ticketId: check.details?.ticketId ?? null, driverId, result: check.result === "valid" ? "invalid" : check.result, createdAt: Date.now() });
    return check;
  }
  const now = Date.now();
  const updated = await db.all<{ id: number }>(sql`
    UPDATE tickets SET status = 'used', used_at = ${now}, used_by = ${driverId}
    WHERE id = ${check.details.ticketId}
      AND status = 'valid'
      AND EXISTS (
        SELECT 1 FROM reservations r
        JOIN trips t ON t.id = r.trip_id
        JOIN driver_assignments a ON a.route_id = t.route_id AND a.driver_id = ${driverId} AND a.active = 1
        WHERE r.id = tickets.reservation_id AND r.status = 'confirmed'
      )
    RETURNING id`);
  const result = updated.length ? "validated" : "already_used";
  await db.insert(qrValidations).values({ ticketId: check.details.ticketId, driverId, result, createdAt: now });
  return { result, manual: check.manual, details: { ...check.details, ticketStatus: updated.length ? "used" : check.details.ticketStatus, usedAt: updated.length ? now : check.details.usedAt } };
}

/** Position GPS en direct du car (chauffeur affecté au trajet, en service) */
export async function liveCarPosition(routeId: number) {
  const db = await getDb();
  const drivers = await db.select({ driverId: driverAssignments.driverId }).from(driverAssignments).where(and(eq(driverAssignments.routeId, routeId), eq(driverAssignments.active, true)));
  if (!drivers.length) return null;
  const live = await db.select().from(liveBuses).where(and(inArray(liveBuses.driverId, drivers.map((d) => d.driverId)), eq(liveBuses.active, true)));
  const fresh = live.filter((l) => Date.now() - l.updatedAt < 2 * 60 * MINUTE).sort((a, b) => b.updatedAt - a.updatedAt)[0];
  return fresh ? { lat: fresh.lat, lng: fresh.lng, speedKmh: fresh.speedKmh, updatedAt: fresh.updatedAt, crowded: fresh.crowded } : null;
}
