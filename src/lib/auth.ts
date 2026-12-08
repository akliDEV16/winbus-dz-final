import "server-only";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getDb } from "./db";
import { users, type User } from "./db/schema";
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions, verifySession, type SessionPayload } from "./session";

export type SessionUser = User & { mfa: boolean };

/**
 * Empreinte d'un compte, enregistrée dans le jeton de session. Si la base est recréée ou
 * si un identifiant est réattribué, un ancien cookie ne correspond plus : il est refusé.
 */
function accountFingerprint(user: Pick<User, "id" | "email" | "createdAt">) {
  return createHash("sha256").update(`${user.id}:${user.email.toLowerCase()}:${user.createdAt}`).digest("base64url").slice(0, 22);
}

/** Utilisateur connecté (ou null). Les comptes refusés ou suspendus sont déconnectés. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) return null;
  const db = await getDb();
  const user = await db.query.users.findFirst({ where: eq(users.id, session.uid) });
  if (!user || user.status === "refused" || user.status === "suspended" || user.status === "email_pending") return null;
  if (session.fp !== accountFingerprint(user)) return null;
  return { ...user, mfa: session.mfa };
}

/** Citoyen actif (validé par l'admin) */
export async function requireUser(): Promise<SessionUser | null> {
  const user = await getSessionUser();
  return user && user.status === "active" ? user : null;
}

/** Administrateur ayant saisi son code de double authentification */
export async function requireAdmin(): Promise<SessionUser | null> {
  const user = await getSessionUser();
  return user && user.role === "admin" && user.status === "active" && user.mfa ? user : null;
}

export async function startSession(payload: SessionPayload) {
  const db = await getDb();
  const user = await db.query.users.findFirst({ where: eq(users.id, payload.uid) });
  if (!user) return;
  const token = await createSessionToken({ ...payload, fp: accountFingerprint(user) });
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions);
}

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Informations publiques d'un utilisateur (jamais le mot de passe ni le jeton capteur) */
export function publicUser(user: User) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    homeStopId: user.homeStopId,
    assignedLineId: user.assignedLineId,
    wantsDriver: user.wantsDriver,
    notifyEmail: user.notifyEmail,
    notifyPush: user.notifyPush,
    trust: user.trust,
    locale: user.locale,
    demo: user.demo,
    createdAt: user.createdAt,
  };
}
export type PublicUser = ReturnType<typeof publicUser>;
