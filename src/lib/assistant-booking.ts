import "server-only";
import type { LiveSnapshot } from "./data";
import { loadGeo, searchTrips, userReservations, type Geo } from "./booking";
import { localAnswer } from "./assistant-tools";
import { normalize } from "./text-match";
import { DAY, DZ_OFFSET, formatMinutes, minutesOfDay } from "./time";

/**
 * Outils « voyage » de l'assistant : prix, horaires, places et villes traversées
 * (trajets locaux et interwilayas), et réservations de la personne connectée.
 * Toutes les réponses viennent de la base de données : rien n'est inventé.
 */

const L = {
  fr: {
    unknown: (x: string) => `Je ne trouve pas « ${x} » parmi les communes desservies.`,
    none: (a: string, b: string, d: string) => `Aucun trajet ${a} → ${b} le ${d}. Essayez une autre date sur la page Voyages.`,
    price: (p: number) => `${p} DA par place`,
    via: "passe par",
    departures: "Départs",
    seats: (n: number) => `${n} places`,
    full: "complet",
    book: "Réservez sur la page Voyages.",
    total: (seats: number, total: number) => `Pour ${seats} places : ${total} DA.`,
    login: "Connectez-vous pour voir vos réservations.",
    empty: "Vous n'avez encore aucune réservation.",
    mine: (n: number) => `Vous avez ${n} réservation(s) :`,
    status: { valid: "à venir", used: "voyage effectué", cancelled: "annulée" },
  },
  en: {
    unknown: (x: string) => `I can't find "${x}" among the served municipalities.`,
    none: (a: string, b: string, d: string) => `No trip ${a} → ${b} on ${d}. Try another date on the Trips page.`,
    price: (p: number) => `${p} DA per seat`,
    via: "via",
    departures: "Departures",
    seats: (n: number) => `${n} seats`,
    full: "full",
    book: "Book on the Trips page.",
    total: (seats: number, total: number) => `For ${seats} seats: ${total} DA.`,
    login: "Log in to see your bookings.",
    empty: "You have no booking yet.",
    mine: (n: number) => `You have ${n} booking(s):`,
    status: { valid: "upcoming", used: "travelled", cancelled: "cancelled" },
  },
  ar: {
    unknown: (x: string) => `لم أجد «${x}» ضمن البلديات المخدومة.`,
    none: (a: string, b: string, d: string) => `لا توجد رحلة ${a} ← ${b} يوم ${d}. جرّب تاريخًا آخر في صفحة الرحلات.`,
    price: (p: number) => `${p} دج للمقعد`,
    via: "مرورًا بـ",
    departures: "الانطلاقات",
    seats: (n: number) => `${n} مقاعد`,
    full: "ممتلئة",
    book: "احجز من صفحة الرحلات.",
    total: (seats: number, total: number) => `لـ ${seats} مقاعد: ${total} دج.`,
    login: "سجّل الدخول لرؤية حجوزاتك.",
    empty: "ليس لديك أي حجز بعد.",
    mine: (n: number) => `لديك ${n} حجز:`,
    status: { valid: "قادمة", used: "تمت الرحلة", cancelled: "ملغاة" },
  },
};
const tr = (locale: string) => L[(locale in L ? locale : "fr") as keyof typeof L];

/** Date du jour à Tizi Ouzou au format AAAA-MM-JJ (décalage en jours possible) */
export function algiersDate(offsetDays = 0) {
  return new Date(Date.now() + DZ_OFFSET + offsetDays * DAY).toISOString().slice(0, 10);
}

/** Toutes les façons de nommer un lieu : communes, et wilayas (→ leur chef-lieu) */
function places(geo: Geo) {
  const list: { key: string; communeId: number }[] = [];
  for (const c of geo.communes) list.push({ key: normalize(c.name), communeId: c.id });
  for (const w of geo.wilayas) {
    const inW = geo.communes.filter((c) => c.wilayaId === w.id);
    const chef = inW.find((c) => normalize(c.name).startsWith(normalize(w.nameFr))) ?? (inW.length === 1 ? inW[0] : undefined);
    if (!chef) continue;
    list.push({ key: normalize(w.nameFr), communeId: chef.id }, { key: normalize(w.nameAr), communeId: chef.id });
  }
  const alger = geo.communes.find((c) => c.name === "Alger-Centre");
  if (alger) for (const k of ["algiers", "dzayer", "alger"]) list.push({ key: k, communeId: alger.id });
  return list.filter((p) => p.key.length >= 3).sort((a, b) => b.key.length - a.key.length);
}

export function resolvePlace(geo: Geo, text: string): number | null {
  const n = normalize(text).trim();
  const all = places(geo);
  return all.find((p) => p.key === n)?.communeId ?? all.find((p) => n.includes(p.key) || p.key.startsWith(n))?.communeId ?? null;
}

/** Lieux cités dans une phrase, dans l'ordre où ils apparaissent */
export function placesInText(geo: Geo, text: string): number[] {
  let n = ` ${normalize(text)} `;
  const found: { at: number; id: number }[] = [];
  for (const p of places(geo)) {
    const at = n.indexOf(p.key);
    if (at < 0) continue;
    const before = n[at - 1];
    const after = n[at + p.key.length];
    if (before && /[a-z0-9]/.test(before)) continue;
    if (after && /[a-z0-9]/.test(after)) continue;
    found.push({ at, id: p.communeId });
    n = n.slice(0, at) + " ".repeat(p.key.length) + n.slice(at + p.key.length);
  }
  const ordered = found.sort((a, b) => a.at - b.at).map((f) => f.id);
  return ordered.filter((id, i) => ordered.indexOf(id) === i);
}

const name = (geo: Geo, id: number) => geo.communes.find((c) => c.id === id)?.name ?? "?";

/** Prix, durée, villes traversées, départs et places restantes entre deux lieux */
export async function describeTrips(input: { depart: string | number; arrivee: string | number; date?: string | null; places?: number | null }, locale: string) {
  const t = tr(locale);
  const geo = await loadGeo();
  const from = typeof input.depart === "number" ? input.depart : resolvePlace(geo, input.depart);
  const to = typeof input.arrivee === "number" ? input.arrivee : resolvePlace(geo, input.arrivee);
  if (!from) return t.unknown(String(input.depart));
  if (!to) return t.unknown(String(input.arrivee));
  const seats = Math.min(10, Math.max(1, input.places ?? 1));
  let date = input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : algiersDate();
  let offers = await searchTrips({ fromCommuneId: from, toCommuneId: to, date, seats });
  if (!offers.length && !input.date) {
    date = algiersDate(1); // plus de départ aujourd'hui : on regarde demain
    offers = await searchTrips({ fromCommuneId: from, toCommuneId: to, date, seats });
  }
  if (!offers.length) return t.none(name(geo, from), name(geo, to), date);
  const o = offers[0];
  const hours = Math.floor((o.arriveAt - o.departAt) / 3_600_000);
  const minutes = Math.round(((o.arriveAt - o.departAt) % 3_600_000) / 60_000);
  const duration = `${hours ? `${hours} h ` : ""}${minutes ? `${minutes} min` : ""}`.trim();
  const list = offers
    .slice(0, 8)
    .map((x) => `${formatMinutes(minutesOfDay(x.departAt))} (${x.seatsLeft >= seats ? t.seats(x.seatsLeft) : t.full})`)
    .join(", ");
  return [
    `${name(geo, from)} → ${name(geo, to)} · ${date} · ${t.price(o.priceDa)} · ${duration}${o.via.length ? ` · ${t.via} ${o.via.join(", ")}` : ""}.`,
    seats > 1 ? t.total(seats, seats * o.priceDa) : "",
    `${t.departures} : ${list}.`,
    t.book,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Réservations de la personne connectée (et seulement les siennes) */
export async function describeMyReservations(userId: number | null, locale: string) {
  const t = tr(locale);
  if (!userId) return t.login;
  const list = await userReservations(userId);
  if (!list.length) return t.empty;
  const lines = list.slice(0, 8).map((r) => {
    const state = r.status === "cancelled" ? "cancelled" : r.ticketStatus === "used" || r.departAt < Date.now() ? "used" : "valid";
    const day = new Date(r.departAt + DZ_OFFSET).toISOString().slice(0, 10);
    return `• ${r.code} · ${r.from.commune} → ${r.to.commune} · ${day} ${formatMinutes(minutesOfDay(r.departAt))} · ${r.seats} × ${r.priceDa} DA · ${t.status[state]}`;
  });
  return `${t.mine(list.length)}\n${lines.join("\n")}`;
}

const MINE = /(mes (reservations|billets|voyages|trajets)|historique|my (bookings|tickets|trips)|history|حجوزات|تذاكري|رحلاتي)/;
const PRICE = /(combien|prix|cout|coute|tarif|how much|price|cost|fare|chhal|qdech|bech|قداش|كم|سعر|ثمن|تكلفة)/;
const TOMORROW = /(demain|tomorrow|ghedwa|غدا|غدوة)/;

/** Réponse sans IA générative : on reconnaît la question et on appelle le bon outil */
export async function localAnswerFull(snap: LiveSnapshot, question: string, locale: string, userId: number | null) {
  const n = normalize(question);
  if (MINE.test(n)) return describeMyReservations(userId, locale);
  const geo = await loadGeo();
  const found = placesInText(geo, question);
  if (found.length >= 2 || (found.length === 1 && PRICE.test(n))) {
    const tizi = geo.communes.find((c) => c.name === "Tizi Ouzou")?.id;
    const [a, b] = found.length >= 2 ? found : [tizi ?? found[0], found[0]];
    if (a !== b) return describeTrips({ depart: a, arrivee: b, date: TOMORROW.test(n) ? algiersDate(1) : null }, locale);
  }
  return localAnswer(snap, question, locale);
}
