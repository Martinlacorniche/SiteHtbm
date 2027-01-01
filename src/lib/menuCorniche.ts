// LA COMMANDE DU MENU DU JOUR (Martin, 01/01/2027 : « un petit mail de commande avec horaire, pour le jour J uniquement »).
// Ce que la page et la route partagent : la page affiche, la route décide.

export const HOTEL_CORNICHE = "f9d59e56-9a2f-433e-bcf4-f9753f105f32";

export type Categorie = "base" | "garniture" | "dessert";
export type Repas = Partial<Record<Categorie, string>>;
export type Tarifs = { plat: number | null; dessert: number | null; menu: number | null };

/** On commande jusqu'à 19 h, heure de l'hôtel. */
export const FIN_COMMANDE = 19;
/** Les heures de repas proposées. */
export const HEURES_REPAS = ["19:00", "19:30", "20:00", "20:30", "21:00", "21:30"];
export const REPAS_MAX = 6;

const heureParis = (d: Date) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }).format(d));
/** Sur un poste de développement, NEXT_PUBLIC_MENU_ESSAI=1 ouvre la commande à toute heure, et aucun mail ne part. */
export const MENU_ESSAI = process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_MENU_ESSAI === "1";
export const commandeOuverte = (d: Date = new Date()) => MENU_ESSAI || heureParis(d) < FIN_COMMANDE;

export const nombre = (p: unknown): number | null => {
  const n = Number(String(p ?? "").replace("€", "").replace(",", ".").trim());
  return p && Number.isFinite(n) && n > 0 ? n : null;
};

/** Un plat, c'est une base ET un accompagnement, dès que le menu du jour propose les deux. */
export function manque(r: Repas, ilYA: Record<Categorie, boolean>): "rien" | Categorie | null {
  if (!r.base && !r.garniture) return r.dessert ? null : "rien";
  if (ilYA.base && !r.base) return "base";
  if (ilYA.garniture && !r.garniture) return "garniture";
  return null;
}

export function prixRepas(r: Repas, t: Tarifs): number | null {
  const plat = !!(r.base || r.garniture);
  if (plat && r.dessert) return t.menu ?? (t.plat && t.dessert ? t.plat + t.dessert : null);
  return plat ? t.plat : r.dessert ? t.dessert : null;
}
