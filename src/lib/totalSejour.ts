// LE TOTAL QUE LE CLIENT LIT AVANT DE PAYER : chambres + petit-déjeuner coché + taxe de séjour.
//
// 🔑 C'est ce montant, au centime, qui part chez NWH avec la réservation (`totalAffiche`) : NWH refait le compte avec
// ses propres prix et ne vend pas s'il tombe ailleurs. Aucun prix ne se décide ici.

export type CompteSejour = {
  /** Le prix de chaque chambre pour tout le séjour, sans la taxe. */
  chambres: number[];
  personnes: number;
  nuits: number;
  /** Par personne et par nuit. */
  taxe: number;
  /** Le petit-déjeuner coché, par personne et par nuit ; 0 s'il ne l'est pas ou s'il est déjà compris. */
  petitDejeuner?: number;
};

const centimes = (n: number) => Math.round(n * 100) / 100;

export function totalSejour(c: CompteSejour): number {
  return centimes(
    centimes(c.chambres.reduce((t, x) => t + x, 0))
    + centimes((c.petitDejeuner ?? 0) * c.personnes * c.nuits)
    + centimes(c.taxe * c.personnes * c.nuits),
  );
}
