import "server-only";
import { mkdirSync } from "node:fs";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";
import { ensureAdmin, ensureNetwork, seedDemoData } from "./seed";
import { ensureGeo } from "./seed-geo";

export type Db = LibSQLDatabase<typeof schema>;

/**
 * Base de données :
 * - en local : fichier data/winbus.db (rien à installer)
 * - sur Vercel : base Turso (DATABASE_URL + DATABASE_AUTH_TOKEN)
 * - sur Vercel sans Turso : fichier temporaire /tmp (le site marche, mais les données repartent à zéro)
 */
function databaseUrl(): string {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  if (process.env.VERCEL) return "file:/tmp/winbus.db";
  mkdirSync("data", { recursive: true });
  return "file:data/winbus.db";
}

const DDL = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    status TEXT NOT NULL DEFAULT 'email_pending',
    refusal_reason TEXT,
    wants_driver INTEGER NOT NULL DEFAULT 0,
    assigned_line_id TEXT,
    home_stop_id TEXT,
    trust REAL NOT NULL DEFAULT 1,
    notify_email INTEGER NOT NULL DEFAULT 1,
    notify_push INTEGER NOT NULL DEFAULT 1,
    locale TEXT NOT NULL DEFAULT 'fr',
    demo INTEGER NOT NULL DEFAULT 0,
    consent_at INTEGER,
    created_at INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS users_email_idx ON users (email)`,
  `CREATE TABLE IF NOT EXISTS codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    purpose TEXT NOT NULL,
    hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS codes_email_idx ON codes (email, purpose)`,
  `CREATE TABLE IF NOT EXISTS stops (
    id TEXT PRIMARY KEY,
    name_fr TEXT NOT NULL,
    name_en TEXT NOT NULL,
    name_ar TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS lines (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    color TEXT NOT NULL,
    stop_ids TEXT NOT NULL,
    headway_min INTEGER NOT NULL,
    speed_kmh REAL NOT NULL,
    first_departure INTEGER NOT NULL,
    last_departure INTEGER NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    line_id TEXT NOT NULL,
    stop_id TEXT,
    type TEXT NOT NULL,
    delay_minutes INTEGER,
    note TEXT,
    source TEXT NOT NULL DEFAULT 'app',
    geo_verified INTEGER NOT NULL DEFAULT 0,
    hidden INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS reports_line_idx ON reports (line_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS confirmations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    agree INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS confirm_unique_idx ON confirmations (report_id, user_id)`,
  `CREATE TABLE IF NOT EXISTS favorites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    line_id TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS favorites_unique_idx ON favorites (user_id, line_id)`,
  `CREATE TABLE IF NOT EXISTS live_buses (
    driver_id INTEGER PRIMARY KEY,
    line_id TEXT NOT NULL,
    direction INTEGER NOT NULL DEFAULT 0,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    speed_kmh REAL,
    accuracy REAL,
    crowded INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS announcements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    line_ids TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    created_by INTEGER,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    link TEXT,
    read INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS notif_user_idx ON notifications (user_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS push_subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    endpoint TEXT NOT NULL,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS push_endpoint_idx ON push_subscriptions (endpoint)`,
  `CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL DEFAULT 'question',
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    read INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    rating INTEGER NOT NULL,
    comment TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sent_alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS sent_alerts_key_idx ON sent_alerts (key)`,
  `CREATE TABLE IF NOT EXISTS wilayas (id INTEGER PRIMARY KEY, name_fr TEXT NOT NULL, name_ar TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS dairas (id INTEGER PRIMARY KEY AUTOINCREMENT, wilaya_id INTEGER NOT NULL, name TEXT NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS dairas_unique_idx ON dairas (wilaya_id, name)`,
  `CREATE TABLE IF NOT EXISTS communes (id INTEGER PRIMARY KEY AUTOINCREMENT, wilaya_id INTEGER NOT NULL, daira_id INTEGER, name TEXT NOT NULL, lat REAL, lng REAL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS communes_unique_idx ON communes (wilaya_id, name)`,
  `CREATE TABLE IF NOT EXISTS routes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL,
    kind TEXT NOT NULL,
    origin_commune_id INTEGER NOT NULL,
    dest_commune_id INTEGER NOT NULL,
    via TEXT NOT NULL DEFAULT '[]',
    price_da INTEGER NOT NULL,
    duration_min INTEGER NOT NULL,
    seats INTEGER NOT NULL,
    departures TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS trips (id INTEGER PRIMARY KEY AUTOINCREMENT, route_id INTEGER NOT NULL, direction INTEGER NOT NULL, depart_at INTEGER NOT NULL, seats INTEGER NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS trips_unique_idx ON trips (route_id, direction, depart_at)`,
  `CREATE TABLE IF NOT EXISTS driver_assignments (id INTEGER PRIMARY KEY AUTOINCREMENT, driver_id INTEGER NOT NULL, route_id INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1, assigned_at INTEGER NOT NULL, assigned_by INTEGER)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS driver_one_active_idx ON driver_assignments (driver_id) WHERE active = 1`,
  `CREATE TABLE IF NOT EXISTS reservations (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL, user_id INTEGER NOT NULL, trip_id INTEGER NOT NULL, seats INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'confirmed', created_at INTEGER NOT NULL, cancelled_at INTEGER)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS reservations_code_idx ON reservations (code)`,
  `CREATE INDEX IF NOT EXISTS reservations_user_idx ON reservations (user_id)`,
  `CREATE TABLE IF NOT EXISTS tickets (id INTEGER PRIMARY KEY AUTOINCREMENT, reservation_id INTEGER NOT NULL, code TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'valid', used_at INTEGER, used_by INTEGER, created_at INTEGER NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS tickets_code_idx ON tickets (code)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS tickets_reservation_idx ON tickets (reservation_id)`,
  `CREATE TABLE IF NOT EXISTS qr_validations (id INTEGER PRIMARY KEY AUTOINCREMENT, ticket_id INTEGER, driver_id INTEGER NOT NULL, result TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS qr_driver_idx ON qr_validations (driver_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS route_reviews (id INTEGER PRIMARY KEY AUTOINCREMENT, route_id INTEGER NOT NULL, user_id INTEGER NOT NULL, reservation_id INTEGER NOT NULL, rating INTEGER NOT NULL, comment TEXT NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS route_reviews_res_idx ON route_reviews (reservation_id)`,
  `CREATE TABLE IF NOT EXISTS waitlist (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, route_id INTEGER NOT NULL, direction INTEGER NOT NULL, depart_at INTEGER NOT NULL, seats INTEGER NOT NULL, notified_at INTEGER, created_at INTEGER NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS waitlist_user_trip_idx ON waitlist (user_id, route_id, direction, depart_at)`,
  `CREATE TABLE IF NOT EXISTS lost_items (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, reservation_id INTEGER NOT NULL, route_id INTEGER NOT NULL, description TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', note TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
];

const globalForDb = globalThis as unknown as { winbusDb?: Promise<Db>; winbusClient?: Client };

async function init(): Promise<Db> {
  const client =
    globalForDb.winbusClient ??
    // timeout : avec une base locale (fichier SQLite), une écriture attend jusqu'à 5 s qu'une autre
    // se termine au lieu d'échouer (« database is locked »). Sans effet sur Turso (base distante).
    createClient({ url: databaseUrl(), authToken: process.env.DATABASE_AUTH_TOKEN, timeout: 5000 });
  globalForDb.winbusClient = client;
  await client.batch(DDL, "write");
  // Migrations douces pour une base créée par une version précédente
  for (const sql of ["ALTER TABLE users ADD COLUMN consent_at INTEGER"]) {
    try {
      await client.execute(sql);
    } catch {
      /* colonne déjà présente */
    }
  }
  const db = drizzle(client, { schema });
  await ensureAdmin(db);
  await ensureNetwork(db);
  await ensureGeo(db);
  if (process.env.DEMO_DATA !== "false") await seedDemoData(db);
  return db;
}

/** Renvoie la base, prête à l'emploi (tables créées, admin et données de démo en place). */
export function getDb(): Promise<Db> {
  if (!globalForDb.winbusDb) {
    globalForDb.winbusDb = init().catch((error) => {
      globalForDb.winbusDb = undefined;
      throw error;
    });
  }
  return globalForDb.winbusDb;
}

export { schema };
