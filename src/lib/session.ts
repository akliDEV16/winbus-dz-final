import { SignJWT, jwtVerify } from "jose";

/**
 * Session = jeton signé (JWT) stocké dans un cookie httpOnly, illisible par le JavaScript de la page.
 * mfa = true quand un administrateur a saisi son code de double authentification.
 */
export const SESSION_COOKIE = "qatra_session";
export const SESSION_DAYS = 7;

/** fp = empreinte du compte (id + e-mail + date de création) : un ancien jeton ne peut pas ouvrir un autre compte */
export type SessionPayload = { uid: number; role: "user" | "admin"; mfa: boolean; fp?: string };

function secret() {
  const value = process.env.SESSION_SECRET || "qatra-dev-secret-a-changer-avant-mise-en-ligne-2026";
  return new TextEncoder().encode(value);
}

export async function createSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secret());
}

export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (typeof payload.uid !== "number") return null;
    return {
      uid: payload.uid,
      role: payload.role === "admin" ? "admin" : "user",
      mfa: payload.mfa === true,
      fp: typeof payload.fp === "string" ? payload.fp : "",
    };
  } catch {
    return null;
  }
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_DAYS * 24 * 60 * 60,
};

/** Chemin secret de l'espace administrateur (jamais affiché sur le site) */
export function adminPath(): string {
  const raw = process.env.ADMIN_PATH || "gestion-qx7";
  return "/" + raw.replace(/^\/+|\/+$/g, "");
}
