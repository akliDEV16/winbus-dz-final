import "server-only";
import webpush from "web-push";
import { eq, inArray } from "drizzle-orm";
import type { Db } from "./db";
import { pushSubscriptions } from "./db/schema";

/**
 * Notifications push sur le téléphone (Web Push, protocole standard des navigateurs).
 * Clés VAPID à générer une fois : npx web-push generate-vapid-keys
 */
let configured: boolean | null = null;

export function pushConfigured(): boolean {
  if (configured !== null) return configured;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return (configured = false);
  try {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:contact@winbus.dz", publicKey, privateKey);
    configured = true;
  } catch (error) {
    console.error("Clés VAPID invalides", error);
    configured = false;
  }
  return configured;
}

export async function sendPush(db: Db, userIds: number[], payload: { title: string; body: string; link?: string | null }) {
  if (!userIds.length || !pushConfigured()) return;
  const subs = await db.query.pushSubscriptions.findMany({ where: inArray(pushSubscriptions.userId, userIds) });
  const data = JSON.stringify({ title: payload.title, body: payload.body, url: payload.link || "/espace" });
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, data, { TTL: 3600 });
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        // Abonnement expiré : on le supprime
        if (status === 404 || status === 410) await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
      }
    }),
  );
}
