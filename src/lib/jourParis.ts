// LE JOUR DE L'HÔTEL, PAS CELUI DU TÉLÉPHONE.
//
// Un visiteur aux Amériques est encore à la veille quand Toulon a passé minuit : sa page cherchait « hier », que
// l'hôtel refuse, et il lisait une panne au lieu des chambres (revue du 24/12/2026).

/** 'AAAA-MM-JJ' à l'heure de Paris. */
export const jourParis = (d: Date = new Date()): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

/** Le jour qui tombe `n` jours après `jour`. À midi UTC : un changement d'heure ne décale rien. */
export const jourApres = (jour: string, n: number): string =>
  new Date(Date.parse(`${jour}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Un séjour dont l'arrivée est passée (onglet rouvert après minuit) repart de ce soir ; les autres ne bougent pas. */
export function sejourAVenir(arrivee: string, depart: string, aujourdhui: string = jourParis()): { arrivee: string; depart: string } {
  if (!arrivee || arrivee >= aujourdhui) return { arrivee, depart };
  return { arrivee: aujourdhui, depart: depart > aujourdhui ? depart : jourApres(aujourdhui, 1) };
}
