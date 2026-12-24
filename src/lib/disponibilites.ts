// LES CHAMBRES LIBRES DES DEUX MAISONS, LISIBLES SANS JAVASCRIPT (24/12/2026).
//
// 🔑 POURQUOI. Les moteurs de réservation sont rendus dans le navigateur : ni Google au premier passage, ni les robots
// d'OpenAI, d'Anthropic ou de Perplexity n'y voient une chambre ou un prix. Et un assistant qui demandait un prix aux
// Voiles recevait un refus depuis le passage à lessclic. Une seule lecture sert donc les deux : la page
// `/disponibilites` et l'outil `check_availability` du connecteur. Deux copies auraient fini par se contredire.
//
// ⚠️ LECTURE SEULE. Rien n'est tenu, rien n'est vendu : la réservation se fait dans le tunnel de chaque hôtel.
// ⚠️ LE TOTAL COMPREND LA TAXE DE SÉJOUR : c'est, au centime, celui du tunnel. Sans elle, pas de prix du tout.
// ⚠️ UN MOTEUR MUET N'EST PAS UN HÔTEL COMPLET : les deux se disent séparément.

import { unstable_cache } from "next/cache";
import { after } from "next/server";
import { HOTEL_VOILES_NWH } from "./moteurVoiles";
import { categoriesVoiles, disponibiliteVoiles } from "./moteurVoilesServeur";
import { HOTEL_CORNICHE } from "./moteurNwh/pageCorniche";
import { chargerCategories, chercherDisponibilite, estPrepaye, type ConfigMoteur } from "./moteurNwh/mews";
import { jourApres, jourParis } from "./jourParis";
import { REOUVERTURE_VOILES, SITE_URL, lienReservation, type Hotel } from "./site";
import { taxeSejour } from "./taxeSejour";
import { totalSejour } from "./totalSejour";

export type Montant = { total: number; parNuit: number };

export type ChambreLibre = {
  id: string; nom: string; description: string | null; surface: number | null; personnes: number;
  /** Payé à la réservation, non remboursable. */
  prepaye: Montant | null;
  /** Annulable, carte en garantie. */
  flexible: Montant | null;
};

export type Etat = "libre" | "complet" | "ferme" | "trop" | "muet";

export type Disponibilites = {
  hotel: Hotel; etat: Etat; nuits: number; chambres: ChambreLibre[];
  /** Le jour de réouverture, quand `etat` vaut « ferme ». */
  rouvre?: string;
  /** Le tunnel de l'hôtel, sur les mêmes dates. */
  lien: string;
};

export type Sejour = { arrivee: string; depart: string; adultes: number };

/** Ce qu'une chambre accueille au plus, vendue en ligne. */
export const PERSONNES_MAX: Record<Hotel, number> = { voiles: 2, corniche: 4 };
export const NUITS_MAX = 30;

const estDate = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))
  && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

export const nuitsDe = (arrivee: string, depart: string) =>
  Math.round((Date.parse(`${depart}T00:00:00Z`) - Date.parse(`${arrivee}T00:00:00Z`)) / 86_400_000);

/** Un séjour demandé, vérifié ; sinon la raison, dite pour être répétée au client. */
export function verifierSejour(
  arrivee: unknown, depart: unknown, adultes: unknown, aujourdhui: string = jourParis(),
): { sejour: Sejour } | { refus: string } {
  if (!estDate(arrivee) || !estDate(depart)) return { refus: "Dates attendues au format AAAA-MM-JJ : une arrivée et un départ." };
  if (depart <= arrivee) return { refus: "Le départ doit suivre l’arrivée." };
  if (arrivee < aujourdhui) return { refus: "La date d’arrivée est passée." };
  if (nuitsDe(arrivee, depart) > NUITS_MAX) return { refus: `Séjour de ${NUITS_MAX} nuits au plus en ligne.` };
  const n = adultes == null || adultes === "" ? 2 : Number(adultes);
  if (!Number.isInteger(n) || n < 1 || n > 4) return { refus: "De 1 à 4 adultes par chambre." };
  return { sejour: { arrivee, depart, adultes: n } };
}

export const lienTunnel = (hotel: Hotel, s: Sejour) =>
  `${SITE_URL}${lienReservation(hotel)}?arrivee=${s.arrivee}&depart=${s.depart}&adultes=${s.adultes}`;

/* La Corniche, côté serveur : ces lectures de NWH sont publiques (rien que le tunnel ne montre déjà). */
const cfgCorniche = (): ConfigMoteur => {
  const base = (process.env.GROUPE_RELAIS_NWH || "").replace(/\/$/, "");
  if (!base) throw new Error("NWH non configuré");
  return { client: "nwh-os-hotsoft", configurationId: HOTEL_CORNICHE, hotelId: HOTEL_CORNICHE, base: `${base}/api/moteur-hotsoft` };
};

/* Les noms des chambres : dix minutes de mémoire, et une seule lecture quand huit week-ends partent ensemble. Un échec
 * ne se garde pas. */
const noms = new Map<Hotel, { le: number; lecture: ReturnType<typeof lireNoms> }>();
const lireNoms = async (hotel: Hotel): Promise<Map<string, { nom: string; surface: number | null; description?: string }>> =>
  (hotel === "voiles" ? categoriesVoiles("fr") : chargerCategories(cfgCorniche(), "fr"));
function nomsDe(hotel: Hotel) {
  const m = noms.get(hotel);
  if (m && Date.now() - m.le < 10 * 60_000) return m.lecture;
  const lecture = lireNoms(hotel);
  noms.set(hotel, { le: Date.now(), lecture });
  lecture.then((c) => { if (!c.size) noms.delete(hotel); }, () => noms.delete(hotel));
  return lecture;
}

/** Les chambres libres d'un hôtel. Ne lève jamais : un moteur qui ne répond pas rend `muet`. */
export async function disponibilites(hotel: Hotel, s: Sejour): Promise<Disponibilites> {
  const nuits = nuitsDe(s.arrivee, s.depart);
  const rendre = (etat: Etat, chambres: ChambreLibre[] = [], plus: Partial<Disponibilites> = {}): Disponibilites =>
    ({ hotel, etat, nuits, chambres, lien: lienTunnel(hotel, s), ...plus });

  if (s.adultes > PERSONNES_MAX[hotel]) return rendre("trop");
  /* La fermeture se dit AVANT d'interroger le moteur : il rend l'hiver une liste vide, que rien ne distingue du complet. */
  if (hotel === "voiles" && s.arrivee < REOUVERTURE_VOILES) return rendre("ferme", [], { rouvre: REOUVERTURE_VOILES });

  try {
    const q = { arrivee: s.arrivee, depart: s.depart, adultes: s.adultes, langue: "fr" as const };
    const [d, categories, taxe] = await Promise.all([
      hotel === "voiles" ? disponibiliteVoiles(q) : chercherDisponibilite(cfgCorniche(), q),
      nomsDe(hotel),
      taxeSejour(hotel === "voiles" ? HOTEL_VOILES_NWH : HOTEL_CORNICHE),
    ]);
    if (taxe === null) return rendre("muet");

    const montant = (chambre: number): Montant => {
      const total = totalSejour({ chambres: [chambre], personnes: s.adultes, nuits, taxe });
      return { total, parNuit: Math.round((total / nuits) * 100) / 100 };
    };

    const chambres: ChambreLibre[] = [];
    for (const o of d.offres) {
      /* 🔴 L'OCCUPATION EXACTE. Un moteur peut rendre l'Individuelle, au prix d'une personne, sur une recherche à deux. */
      if (o.chambresRestantes < 1 || o.pourPersonnes !== s.adultes) continue;
      const c = categories.get(o.categorieId);
      if (!c?.nom) continue;
      const bas = (prepaye: boolean) => o.prix
        .filter((p) => estPrepaye(d.tarifs.find((t) => t.Id === p.tarifId) as Parameters<typeof estPrepaye>[0], d.groupes) === prepaye)
        .reduce<number | null>((m, p) => (m === null || p.total < m ? p.total : m), null);
      const pre = bas(true), flex = bas(false);
      if (pre === null && flex === null) continue;
      chambres.push({
        id: o.categorieId, nom: c.nom, description: c.description || null, surface: c.surface ?? null, personnes: s.adultes,
        prepaye: pre === null ? null : montant(pre), flexible: flex === null ? null : montant(flex),
      });
    }
    chambres.sort((a, b) => prixBas(a) - prixBas(b));
    return rendre(chambres.length ? "libre" : "complet", chambres);
  } catch (e) {
    console.error(`[disponibilites] ${hotel} muet :`, e instanceof Error ? e.message : e);
    return rendre("muet");
  }
}

export const prixBas = (c: ChambreLibre) => Math.min(c.prepaye?.total ?? Infinity, c.flexible?.total ?? Infinity);

/* ── Pour la page : la même lecture, gardée quelques minutes ───────────────────────────────────────────────────────
 *
 * ⚠️ LE CACHE DE NEXT REND L'ANCIEN PENDANT QU'IL REFAIT : passé son âge, une réponse d'hier serait servie une fois.
 * On regarde donc l'heure du relevé, et trop vieux se relit. Un moteur muet lève : il n'est jamais gardé. */

const MINUTE = 60_000;
export type Releve<T> = { le: number; valeur: T };

const garde = unstable_cache(async (hotel: Hotel, arrivee: string, depart: string, adultes: number): Promise<Releve<Disponibilites>> => {
  const valeur = await disponibilites(hotel, { arrivee, depart, adultes });
  if (valeur.etat === "muet") throw new Error("moteur muet");
  return { le: Date.now(), valeur };
}, ["disponibilites"], { revalidate: 300 });

export async function disponibilitesGardees(hotel: Hotel, s: Sejour): Promise<Releve<Disponibilites>> {
  const r = await garde(hotel, s.arrivee, s.depart, s.adultes).catch(() => null);
  if (r && Date.now() - r.le < 10 * MINUTE) return r;
  return { le: Date.now(), valeur: await disponibilites(hotel, s) };
}

/* ── Les prochains week-ends, pour la page sans dates ─────────────────────────────────────────────────────────── */

export type WeekEnd = { arrivee: string; depart: string; etat: "libre" | "complet"; des: Montant | null };

/** Les `n` prochains week-ends (vendredi → dimanche) où l'hôtel est ouvert, à partir d'`aujourdhui`. */
export function prochainsWeekEnds(hotel: Hotel, aujourdhui: string = jourParis(), n = 8): { arrivee: string; depart: string }[] {
  const depuis = hotel === "voiles" && aujourdhui < REOUVERTURE_VOILES ? REOUVERTURE_VOILES : aujourdhui;
  const jourSemaine = new Date(`${depuis}T12:00:00Z`).getUTCDay();
  const vendredi = jourApres(depuis, (5 - jourSemaine + 7) % 7);
  return Array.from({ length: n }, (_, i) => ({ arrivee: jourApres(vendredi, 7 * i), depart: jourApres(vendredi, 7 * i + 2) }));
}

const weekEnds = async (hotel: Hotel): Promise<Releve<WeekEnd[]>> => {
  const valeur: WeekEnd[] = [];
  const dates = prochainsWeekEnds(hotel);
  /* Quatre à la fois : HotSoft répond en une à deux secondes et n'a pas à prendre huit lectures d'un coup. */
  for (let i = 0; i < dates.length; i += 4) {
    const lot = await Promise.all(dates.slice(i, i + 4).map(async (w) => ({ w, d: await disponibilites(hotel, { ...w, adultes: 2 }) })));
    for (const { w, d } of lot) {
      if (d.etat !== "libre" && d.etat !== "complet") continue;
      const bas = d.chambres[0];
      valeur.push({ ...w, etat: d.etat, des: bas ? [bas.prepaye, bas.flexible].filter((m): m is Montant => !!m).sort((a, b) => a.total - b.total)[0] : null });
    }
  }
  if (!valeur.length) throw new Error("aucun week-end relevé");
  return { le: Date.now(), valeur };
};
const weekEndsGardes = unstable_cache(weekEnds, ["disponibilites-week-ends"], { revalidate: 3600 });

/** `null` : le moteur ne répond pas, ou pas assez vite. La page ne s'attend pas plus de `PATIENCE` ; le relevé se termine
 *  derrière et sert au visiteur suivant. */
const PATIENCE = 8_000;
export async function weekEndsLibres(hotel: Hotel): Promise<Releve<WeekEnd[]> | null> {
  const lecture = (async () => {
    const r = await weekEndsGardes(hotel).catch(() => null);
    return r && Date.now() - r.le < 6 * 60 * MINUTE ? r : weekEnds(hotel).catch(() => null);
  })();
  after(() => lecture);
  return Promise.race([lecture, new Promise<null>((ok) => setTimeout(() => ok(null), PATIENCE))]);
}
