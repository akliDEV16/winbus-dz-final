import { generateText, isStepCount, tool } from "ai";
import { z } from "zod";
import { fail, ok, readJson } from "@/lib/api";
import { liveSnapshot } from "@/lib/data";
import { aiConfigured, aiModel } from "@/lib/ai";
import { describeArrivals, describeRoute, describeStatus } from "@/lib/assistant-tools";
import { algiersDate, describeMyReservations, describeTrips, localAnswerFull } from "@/lib/assistant-booking";
import { getSessionUser } from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { safeLocale } from "@/lib/i18n-server";
import { formatMinutes, minutesOfDay } from "@/lib/time";

export const maxDuration = 30;

const schema = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(1500) }))
    .min(1)
    .max(16),
  locale: z.string().optional(),
});

/**
 * Assistant WinBus : un modèle de langage qui utilise de VRAIS outils (Dijkstra, prochains
 * passages, état des lignes). Il ne devine rien : il appelle l'outil puis reformule.
 * Sans clé IA, une réponse est calculée directement (la démonstration ne casse jamais).
 */
export async function POST(request: Request) {
  if (!rateLimit(`assistant:${clientIp(request)}`, 20, 5 * 60_000)) return fail(429, "too_many_requests");
  const body = await readJson(request, schema);
  if (!body) return fail(400, "invalid_input");
  const locale = safeLocale(body.locale);
  const snap = await liveSnapshot();
  const question = body.messages.at(-1)!.content;
  const me = await getSessionUser();
  const userId = me && me.status === "active" ? me.id : null;
  const fallback = () => localAnswerFull(snap, question, locale, userId);
  // Protection des données dès la conception : les réservations (données personnelles)
  // sont affichées directement à l'utilisateur et ne sont JAMAIS transmises au modèle d'IA.
  let privateBlock: string | null = null;

  if (!aiConfigured()) return ok({ reply: await fallback(), source: "local" });

  const stopIds = snap.network.stops.map((s) => s.id) as [string, ...string[]];
  const lineIds = snap.network.lines.map((l) => l.id) as [string, ...string[]];
  try {
    const result = await generateText({
      model: aiModel(),
      instructions: `Tu es l'assistant de WinBus DZ, l'application des bus de Tizi Ouzou (Algérie).
Date du jour : ${algiersDate()} (demain : ${algiersDate(1)}). Heure actuelle à Tizi Ouzou : ${formatMinutes(minutesOfDay(snap.now))}.
Réponds TOUJOURS dans la langue et le registre de la dernière question : français, anglais, arabe, ou darija algérienne (si on t'écrit en darija en lettres latines, réponds en darija en lettres latines). Langue de l'interface : ${locale}.
Utilise les outils pour toute question d'itinéraire, de prochain bus ou de retard. N'invente jamais d'horaire ni de prix.
Prix, durée, villes traversées, horaires et places d'un trajet entre deux communes ou wilayas (local à Tizi Ouzou ou interwilaya, ex. Tizi Ouzou → Alger, Azazga, Béjaïa) : outil trajets_et_prix.
« Mes réservations », « mes billets », « mes voyages », historique : outil mes_reservations.
Les arrêts traversés en bus urbain sont donnés par l'outil itineraire. Le tarif des bus urbains n'est pas dans les données : dis-le simplement.
Pour une question hors transport, réponds en une phrase puis propose ton aide pour le voyage.
Ne demande jamais d'informations personnelles (mot de passe, numéro de carte, adresse, pièce d'identité).
Réponses courtes (5 lignes maximum), claires, avec les numéros de ligne. Les bus sont simulés pour la démonstration, sauf ceux marqués GPS.
Arrêts (identifiant = nom) : ${snap.network.stops.map((s) => `${s.id} = ${s.name.fr} / ${s.name.ar}`).join(" ; ")}.
Lignes : ${snap.network.lines.map((l) => `${l.id} = ligne ${l.code} (${l.name})`).join(" ; ")}.
Si on te parle de « l'université » ou « la fac », c'est hasnaoua (ou oued-aissi si précisé). « La gare » = bouhinoun. « L'hôpital » = chu.`,
      messages: body.messages,
      tools: {
        itineraire: tool({
          description: "Calcule le trajet le plus rapide entre deux arrêts (algorithme de Dijkstra, retards en cours inclus).",
          inputSchema: z.object({ depart: z.enum(stopIds), arrivee: z.enum(stopIds) }),
          execute: async ({ depart, arrivee }) => describeRoute(snap, depart, arrivee, locale),
        }),
        prochains_bus: tool({
          description: "Donne les prochains passages de bus à un arrêt, éventuellement pour une seule ligne.",
          inputSchema: z.object({ arret: z.enum(stopIds), ligne: z.enum(lineIds).nullable().optional() }),
          execute: async ({ arret, ligne }) => describeArrivals(snap, arret, locale, ligne ?? null),
        }),
        trajets_et_prix: tool({
          description: "Prix par place, durée, villes traversées, horaires de départ et places restantes entre deux communes ou wilayas (trajets locaux et interwilayas).",
          inputSchema: z.object({
            depart: z.string().min(2).max(60).describe("Commune ou wilaya de départ, ex. Tizi Ouzou"),
            arrivee: z.string().min(2).max(60).describe("Commune ou wilaya d'arrivée, ex. Alger"),
            date: z.string().nullable().optional().describe("AAAA-MM-JJ ; vide = aujourd'hui (ou demain s'il n'y a plus de départ)"),
            places: z.number().int().min(1).max(10).nullable().optional(),
          }),
          execute: async (input) => describeTrips(input, locale),
        }),
        mes_reservations: tool({
          description: "Réservations et historique de voyages de la personne connectée (billets à venir, voyages effectués, annulations).",
          inputSchema: z.object({}),
          execute: async () => {
            privateBlock = await describeMyReservations(userId, locale);
            return "Liste affichée directement à l'utilisateur par l'application (données personnelles non transmises au modèle). Réponds seulement par une courte phrase d'introduction, sans inventer de détails.";
          },
        }),
        etat_des_lignes: tool({
          description: "Donne l'état actuel de toutes les lignes : retards signalés ou prévus, pannes, bus bondés.",
          inputSchema: z.object({}),
          execute: async () => describeStatus(snap, locale),
        }),
      },
      stopWhen: isStepCount(5),
      maxOutputTokens: 500,
      abortSignal: AbortSignal.timeout(20000),
    });
    const reply = result.text.trim();
    if (privateBlock) return ok({ reply: `${reply}\n\n${privateBlock}`.trim(), source: "ai" });
    return ok({ reply: reply || (await fallback()), source: reply ? "ai" : "local" });
  } catch (error) {
    console.error("Assistant IA indisponible", error);
    return ok({ reply: await fallback(), source: "local" });
  }
}
