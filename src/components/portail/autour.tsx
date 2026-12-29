// AUTOUR DE VOUS — ce qu'on demande à la réception, écrit sur la page wifi des deux hôtels (Martin, 29/12/2026).
// Chaque ligne se touche : un plan, un site, ou un numéro qui s'appelle.
// ⛔ Aucun code d'accès sur cette page : elle s'ouvre sans se connecter.

import { Bus, CarTaxiFront, SquareParking, Umbrella, Utensils, type LucideIcon } from "lucide-react";
import type { Lang } from "@/components/portail/Portail";

export type LigneAutour = {
  cle: string;
  icone: LucideIcon;
  titre: Record<Lang, string>;
  valeur: Record<Lang, string>;
  /** Un seul lien : la ligne l'ouvre. */
  lien?: string;
  /** Plusieurs adresses : la ligne ouvre la liste. */
  choix?: { nom: string; lien: string }[];
};

const plan = (recherche: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(recherche)}`;
const PARKING_PLAGES = plan("Parking des plages du Mourillon, Toulon");

const PLAGE: LigneAutour = {
  cle: "plage", icone: Umbrella, lien: plan("Plages du Mourillon, Toulon"),
  titre: { fr: "Plages du Mourillon", en: "Mourillon beaches" },
  valeur: { fr: "300 m à pied", en: "300 m on foot" },
};
const MANGER: LigneAutour = {
  cle: "manger", icone: Utensils,
  titre: { fr: "Où manger", en: "Where to eat" },
  valeur: { fr: "Le Petit Sud, L’Stac, Le Yen", en: "Le Petit Sud, L’Stac, Le Yen" },
  choix: [
    { nom: "Le Petit Sud", lien: plan("Le Petit Sud, restaurant, Littoral Frédéric Mistral, Toulon") },
    { nom: "L’Stac", lien: plan("L'Stac, restaurant, Mourillon, Toulon") },
    { nom: "Le Yen", lien: plan("Le Yen, restaurant, Mourillon, Toulon") },
  ],
};
const PARKING: LigneAutour = {
  cle: "parking", icone: SquareParking, lien: PARKING_PLAGES,
  titre: { fr: "Parking", en: "Parking" },
  valeur: { fr: "Gratuit dans la rue, ou parking des plages à 100 m", en: "Free on the street, or beach car park 100 m away" },
};
const PARKING_VILLA: LigneAutour = {
  ...PARKING,
  valeur: { fr: "2 places privées, puis gratuit dans la rue ou parking des plages à 100 m", en: "2 private spaces, then free on the street or beach car park 100 m away" },
};
const BUS: LigneAutour = {
  cle: "bus", icone: Bus, lien: "https://www.reseaumistral.com",
  titre: { fr: "Bus ligne 3", en: "Bus line 3" },
  valeur: { fr: "Centre-ville et gare", en: "Town centre and station" },
};
const TAXI: LigneAutour = {
  cle: "taxi", icone: CarTaxiFront, lien: "tel:0494935151",
  titre: { fr: "Les Taxis Toulonnais", en: "Les Taxis Toulonnais" },
  valeur: { fr: "04 94 93 51 51", en: "+33 4 94 93 51 51" },
};

export const AUTOUR_VOILES = [PLAGE, MANGER, PARKING, BUS, TAXI];
export const AUTOUR_VILLA = [PLAGE, MANGER, PARKING_VILLA, BUS, TAXI];
/** La plage a déjà sa carte (et sa page) à La Corniche. */
export const AUTOUR_CORNICHE = [MANGER, PARKING, BUS, TAXI];
