// CE QUE DIT UN REFUS DE NWH — un code, jamais un texte technique.
//
// 🔴 Le client lisait « plus disponible » (en français sur la page anglaise) ou « HotSoft a refusé la chambre : … ».
// NWH rend un code dans `erreur` ; l'écran choisit sa phrase, dans la langue du client.

/** Les refus dont NWH a écrit la phrase exprès pour le client, dans sa langue. Tout autre message est ignoré. */
const PHRASES_DE_NWH = new Set(["prepaye indisponible", "tarifs incompatibles", "moteur change"]);

export type RefusVente =
  /** La chambre est partie, ou son prix a bougé : l'écran relance la recherche. */
  | { perdue: "pris" | "prix" }
  /** Le reste : la phrase de NWH, ou `null` et l'écran dit la sienne. */
  | { perdue: null; message: string | null };

export function lireRefus(statut: number, corps: unknown): RefusVente {
  const j = (corps ?? {}) as { erreur?: unknown; message?: unknown };
  const code = typeof j.erreur === "string" ? j.erreur : "";
  if (PHRASES_DE_NWH.has(code) && typeof j.message === "string" && j.message) return { perdue: null, message: j.message };
  if (code === "prix change") return { perdue: "prix" };
  if (code === "plus disponible" || statut === 409) return { perdue: "pris" };
  return { perdue: null, message: null };
}
