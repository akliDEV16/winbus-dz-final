import { sqliteTable, text, integer, real, index, uniqueIndex } from "drizzle-orm/sqlite-core";

/** Comptes : voyageurs, chauffeurs (validés par l'admin) et administrateurs */
export const users = sqliteTable(
  "users",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role", { enum: ["user", "driver", "admin"] }).notNull().default("user"),
    // email_pending : code pas encore saisi · pending : attend l'admin · active · refused · suspended
    status: text("status", { enum: ["email_pending", "pending", "active", "refused", "suspended"] })
      .notNull()
      .default("email_pending"),
    refusalReason: text("refusal_reason"),
    wantsDriver: integer("wants_driver", { mode: "boolean" }).notNull().default(false),
    assignedLineId: text("assigned_line_id"),
    homeStopId: text("home_stop_id"),
    trust: real("trust").notNull().default(1),
    notifyEmail: integer("notify_email", { mode: "boolean" }).notNull().default(true),
    notifyPush: integer("notify_push", { mode: "boolean" }).notNull().default(true),
    locale: text("locale").notNull().default("fr"),
    demo: integer("demo", { mode: "boolean" }).notNull().default(false),
    consentAt: integer("consent_at"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email)],
);

/** Codes à 6 chiffres (vérification e-mail, mot de passe oublié, double authentification admin) */
export const codes = sqliteTable(
  "codes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    email: text("email").notNull(),
    purpose: text("purpose", { enum: ["verify", "reset", "admin2fa"] }).notNull(),
    hash: text("hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: integer("expires_at").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("codes_email_idx").on(t.email, t.purpose)],
);

/** Arrêts de bus */
export const stops = sqliteTable("stops", {
  id: text("id").primaryKey(),
  nameFr: text("name_fr").notNull(),
  nameEn: text("name_en").notNull(),
  nameAr: text("name_ar").notNull(),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  createdAt: integer("created_at").notNull(),
});

/** Lignes de bus : liste ordonnée d'arrêts, fréquence, vitesse moyenne, horaires de service */
export const lines = sqliteTable("lines", {
  id: text("id").primaryKey(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  color: text("color").notNull(),
  stopIds: text("stop_ids").notNull(), // liste JSON ordonnée
  headwayMin: integer("headway_min").notNull(), // un bus toutes les X minutes
  speedKmh: real("speed_kmh").notNull(),
  firstDeparture: integer("first_departure").notNull(), // minutes depuis minuit
  lastDeparture: integer("last_departure").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at").notNull(),
});

/** Signalements des voyageurs */
export const reports = sqliteTable(
  "reports",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id"),
    lineId: text("line_id").notNull(),
    stopId: text("stop_id"),
    type: text("type", { enum: ["delay", "crowded", "breakdown", "detour", "stop_blocked"] }).notNull(),
    delayMinutes: integer("delay_minutes"),
    note: text("note"),
    source: text("source", { enum: ["app", "voice", "driver", "demo"] }).notNull().default("app"),
    geoVerified: integer("geo_verified", { mode: "boolean" }).notNull().default(false),
    hidden: integer("hidden", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("reports_line_idx").on(t.lineId, t.createdAt)],
);

/** Confirmations ou contestations des signalements par les autres voyageurs */
export const confirmations = sqliteTable(
  "confirmations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reportId: integer("report_id").notNull(),
    userId: integer("user_id").notNull(),
    agree: integer("agree", { mode: "boolean" }).notNull().default(true),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [uniqueIndex("confirm_unique_idx").on(t.reportId, t.userId)],
);

/** Lignes suivies par un voyageur (alertes ciblées) */
export const favorites = sqliteTable(
  "favorites",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").notNull(),
    lineId: text("line_id").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [uniqueIndex("favorites_unique_idx").on(t.userId, t.lineId)],
);

/** Position GPS réelle envoyée par le téléphone d'un chauffeur en service */
export const liveBuses = sqliteTable("live_buses", {
  driverId: integer("driver_id").primaryKey(),
  lineId: text("line_id").notNull(),
  direction: integer("direction").notNull().default(0), // 0 = aller, 1 = retour
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  speedKmh: real("speed_kmh"),
  accuracy: real("accuracy"),
  crowded: integer("crowded", { mode: "boolean" }).notNull().default(false),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  updatedAt: integer("updated_at").notNull(),
});

/** Annonces officielles (déviation, grève, nouvelle ligne…) envoyées aux voyageurs d'une ligne */
export const announcements = sqliteTable("announcements", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  lineIds: text("line_ids").notNull(), // liste JSON
  title: text("title").notNull(),
  body: text("body").notNull(),
  createdBy: integer("created_by"),
  createdAt: integer("created_at").notNull(),
});

/** Notifications dans l'application (cloche) */
export const notifications = sqliteTable(
  "notifications",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").notNull(),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    link: text("link"),
    read: integer("read", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("notif_user_idx").on(t.userId, t.createdAt)],
);

/** Abonnements aux notifications push du téléphone */
export const pushSubscriptions = sqliteTable(
  "push_subscriptions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").notNull(),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [uniqueIndex("push_endpoint_idx").on(t.endpoint)],
);

/** Messages envoyés depuis la page Contact */
export const messages = sqliteTable("messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  category: text("category", { enum: ["question", "bug", "suggestion", "other"] }).notNull().default("question"),
  name: text("name").notNull(),
  email: text("email").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  read: integer("read", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull(),
});

/** Avis des utilisateurs (publiés seulement après modération) */
export const reviews = sqliteTable("reviews", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  rating: integer("rating").notNull(),
  comment: text("comment").notNull(),
  status: text("status", { enum: ["pending", "approved", "rejected"] }).notNull().default("pending"),
  createdAt: integer("created_at").notNull(),
});

/** Évite d'envoyer deux fois la même alerte automatique */
export const sentAlerts = sqliteTable(
  "sent_alerts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    key: text("key").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [uniqueIndex("sent_alerts_key_idx").on(t.key)],
);

export type User = typeof users.$inferSelect;
export type Report = typeof reports.$inferSelect;
export type ReportType = Report["type"];
export type StopRow = typeof stops.$inferSelect;
export type LineRow = typeof lines.$inferSelect;

/* ================================================================
 *  Réservations : géographie, trajets, départs, billets, contrôles
 * ================================================================ */

/** Wilayas (code officiel 1 à 58) */
export const wilayas = sqliteTable("wilayas", {
  id: integer("id").primaryKey(), // code officiel
  nameFr: text("name_fr").notNull(),
  nameAr: text("name_ar").notNull(),
});

export const dairas = sqliteTable(
  "dairas",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    wilayaId: integer("wilaya_id").notNull(),
    name: text("name").notNull(),
  },
  (t) => [uniqueIndex("dairas_unique_idx").on(t.wilayaId, t.name)],
);

export const communes = sqliteTable(
  "communes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    wilayaId: integer("wilaya_id").notNull(),
    dairaId: integer("daira_id"),
    name: text("name").notNull(),
    lat: real("lat"),
    lng: real("lng"),
  },
  (t) => [uniqueIndex("communes_unique_idx").on(t.wilayaId, t.name)],
);

/** Trajets (locaux ou interwilayas), desservis dans les deux sens */
export const routes = sqliteTable("routes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  code: text("code").notNull(),
  kind: text("kind", { enum: ["local", "interwilaya"] }).notNull(),
  originCommuneId: integer("origin_commune_id").notNull(),
  destCommuneId: integer("dest_commune_id").notNull(),
  via: text("via").notNull().default("[]"), // liste JSON de villes traversées (affichage)
  priceDa: integer("price_da").notNull(),
  durationMin: integer("duration_min").notNull(),
  seats: integer("seats").notNull(),
  departures: text("departures").notNull(), // liste JSON "HH:MM"
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at").notNull(),
});

/** Départs réels (créés à la première réservation) */
export const trips = sqliteTable(
  "trips",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    routeId: integer("route_id").notNull(),
    direction: integer("direction").notNull(), // 0 = aller, 1 = retour
    departAt: integer("depart_at").notNull(),
    seats: integer("seats").notNull(),
  },
  (t) => [uniqueIndex("trips_unique_idx").on(t.routeId, t.direction, t.departAt)],
);

/** Affectation d'un chauffeur à UNE seule ligne active (index unique partiel) */
export const driverAssignments = sqliteTable("driver_assignments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  driverId: integer("driver_id").notNull(),
  routeId: integer("route_id").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  assignedAt: integer("assigned_at").notNull(),
  assignedBy: integer("assigned_by"),
});

export const reservations = sqliteTable(
  "reservations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    code: text("code").notNull(),
    userId: integer("user_id").notNull(),
    tripId: integer("trip_id").notNull(),
    seats: integer("seats").notNull(),
    status: text("status", { enum: ["confirmed", "cancelled"] }).notNull().default("confirmed"),
    createdAt: integer("created_at").notNull(),
    cancelledAt: integer("cancelled_at"),
  },
  (t) => [uniqueIndex("reservations_code_idx").on(t.code), index("reservations_user_idx").on(t.userId)],
);

export const tickets = sqliteTable(
  "tickets",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reservationId: integer("reservation_id").notNull(),
    code: text("code").notNull(),
    status: text("status", { enum: ["valid", "used", "cancelled"] }).notNull().default("valid"),
    usedAt: integer("used_at"),
    usedBy: integer("used_by"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [uniqueIndex("tickets_code_idx").on(t.code), uniqueIndex("tickets_reservation_idx").on(t.reservationId)],
);

/** Historique de chaque scan de QR code par un chauffeur */
export const qrValidations = sqliteTable(
  "qr_validations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    ticketId: integer("ticket_id"),
    driverId: integer("driver_id").notNull(),
    result: text("result", { enum: ["validated", "already_used", "invalid", "wrong_line", "cancelled", "expired", "qr_expired"] }).notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("qr_driver_idx").on(t.driverId, t.createdAt)],
);

/** Avis des voyageurs sur un trajet (après le voyage) */
export const routeReviews = sqliteTable(
  "route_reviews",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    routeId: integer("route_id").notNull(),
    userId: integer("user_id").notNull(),
    reservationId: integer("reservation_id").notNull(),
    rating: integer("rating").notNull(),
    comment: text("comment").notNull(),
    hidden: integer("hidden", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [uniqueIndex("route_reviews_res_idx").on(t.reservationId)],
);

export type RouteRow = typeof routes.$inferSelect;

/** Liste d'attente sur un départ complet (sert aussi à détecter le besoin d'un car supplémentaire) */
export const waitlist = sqliteTable(
  "waitlist",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").notNull(),
    routeId: integer("route_id").notNull(),
    direction: integer("direction").notNull(),
    departAt: integer("depart_at").notNull(),
    seats: integer("seats").notNull(),
    notifiedAt: integer("notified_at"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [uniqueIndex("waitlist_user_trip_idx").on(t.userId, t.routeId, t.direction, t.departAt)],
);

/** Objets perdus déclarés par les voyageurs sur un de leurs trajets */
export const lostItems = sqliteTable("lost_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  reservationId: integer("reservation_id").notNull(),
  routeId: integer("route_id").notNull(),
  description: text("description").notNull(),
  status: text("status", { enum: ["open", "found", "returned", "not_found"] }).notNull().default("open"),
  note: text("note"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});
