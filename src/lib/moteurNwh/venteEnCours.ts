/* LA VENTE EN ATTENTE DE PAIEMENT, GARDÉE PAR LE NAVIGATEUR QUI L'A OUVERTE (incident Corniche du 08/12/2026).
 *
 * Un client part chez Stripe, perd la page, revient : sans ce relais, SA PROPRE option HotSoft lui cachait la chambre
 * pendant la demi-heure de la session. NWH rend désormais un JETON SIGNÉ à l'ouverture de la vente ; ce navigateur le
 * garde et s'en sert pour :
 *   · proposer « Reprendre / Annuler » en revenant sur la page (`lire`, `reprendre`, `annuler`) ;
 *   · annuler la vente précédente quand le client relance une recherche ou une nouvelle vente (`venteEnCours`).
 * Côté NWH : `src/lib/moteur/venteEnCours.ts` et `/api/reserver/en-cours`, relayé ici par `/api/corniche/en-cours`.
 *
 * `localStorage` et pas `sessionStorage` (cf. `reprise3ds.ts`) : le cas à couvrir est justement l'onglet perdu.
 * Rien de ce qui est écrit ici ne fait foi : le serveur relit la vente avant de proposer quoi que ce soit ; le reste
 * (chambres, dates) ne sert qu'à écrire le bandeau. */

export type VenteGardee = {
  /** Le slug NWH de l'hôtel qui a vendu (celui que les routes du moteur exigent). */
  hotel: string;
  jeton: string;
  /** L'écran de paiement qui l'a ouverte : un second clic du même écran n'annule pas sa propre vente. */
  cle: string;
  chambres: string;
  arrivee: string;
  depart: string;
  poseeA: number;
};

/** `page` : la page qui garde la vente (le slug de l'hôtel pour la Corniche, « voiles » pour `/reserver`). */
const CLE = (page: string) => `htbm.venteEnCours.${page}`;
/* La durée du jeton chez NWH : au-delà, il ne vaut plus rien. */
const PEREMPTION = 6 * 3600_000;

export function garderVente(page: string, v: Omit<VenteGardee, "poseeA">): void {
  try { localStorage.setItem(CLE(page), JSON.stringify({ ...v, poseeA: Date.now() })); } catch { /* navigation privée : tant pis */ }
}

export function venteGardee(page: string): VenteGardee | null {
  try {
    const brut = localStorage.getItem(CLE(page));
    if (!brut) return null;
    const v = JSON.parse(brut) as VenteGardee;
    if (typeof v?.jeton !== "string" || typeof v?.hotel !== "string" || !Number.isFinite(v.poseeA) || Date.now() - v.poseeA > PEREMPTION) {
      localStorage.removeItem(CLE(page));
      return null;
    }
    return v;
  } catch { return null; }
}

export function oublierVenteGardee(page: string): void {
  try { localStorage.removeItem(CLE(page)); } catch { /* rien */ }
}

export type ReponseEnCours = {
  enCours?: boolean; arrivee?: string | null; depart?: string | null; reprenable?: boolean;
  redirection?: string; annulee?: boolean; erreur?: string;
};

/** Demande à NWH (relayé) ce qu'il en est de la vente gardée. `null` si la réponse n'arrive pas. */
export function demanderEnCours(g: VenteGardee, action: "lire" | "reprendre" | "annuler"): Promise<ReponseEnCours | null> {
  return fetch("/api/corniche/en-cours", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      hotel: g.hotel, jeton: g.jeton, action,
      /* Reprendre peut ouvrir une page Stripe neuve : elle revient sur CETTE page (NWH borne le chemin). */
      ...(action === "reprendre" ? { pageRetour: window.location.pathname } : {}),
    }),
  }).then((r) => r.json() as Promise<ReponseEnCours>).catch(() => null);
}

/** Une clé par écran de paiement ouvert (voir `VenteGardee.cle`). */
export const nouvelleCleEcran = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
