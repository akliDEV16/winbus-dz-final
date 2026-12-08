/**
 * Villes desservies par les trajets (centres-villes) et calcul des heures de passage
 * à chaque arrêt, au prorata des distances. Partagé par la recherche, le billet et les alertes.
 */
import { MINUTE } from "./time";

/** Coordonnées (centres-villes) des villes desservies par les trajets */
export const PLACES: Record<string, [number, number]> = {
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

export function distanceKm(a: [number, number], b: [number, number]) {
  const r = Math.PI / 180;
  const dLat = (b[0] - a[0]) * r;
  const dLng = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Heure prévue à chaque arrêt (dans l'ordre du voyage), répartie selon les distances */
export function planStops(ordered: string[], departAt: number, durationMin: number) {
  const cumul = [0];
  for (let i = 1; i < ordered.length; i++) {
    const p = PLACES[ordered[i - 1]];
    const q = PLACES[ordered[i]];
    cumul.push(cumul[i - 1] + (p && q ? distanceKm(p, q) : 0));
  }
  const total = cumul.at(-1) ?? 0;
  const duration = durationMin * MINUTE;
  return ordered.map((name, i) => ({
    name,
    // sans coordonnées connues, l'heure est répartie selon la position dans la liste
    at: departAt + Math.round(duration * (total > 0 ? cumul[i] / total : i / Math.max(1, ordered.length - 1))),
  }));
}
