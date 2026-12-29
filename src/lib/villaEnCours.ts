// LA MAISON EST-ELLE LOUÉE EN ENTIER EN CE MOMENT ?
//
// Une villa (« complete » comme « demi ») est TOUJOURS une privatisation (Martin, 04/09/2026) : pendant ces dates il n'y
// a pas d'autres clients aux Voiles, et la page wifi parle à des gens qui ont loué une maison.
//
// La bascule se fait à midi, heure de Paris : les partants sont sortis (11 h), les arrivants ne sont pas là (15 h ou 16 h).

export type SejourVilla = { date_arrivee: string; date_depart: string };

/** 'AAAA-MM-JJTHH' à l'heure de Paris. */
const heureParis = (d: Date): string => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
      .formatToParts(d).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}`;
};

export function villaEnCours(sejours: SejourVilla[], maintenant: Date = new Date()): boolean {
  const h = heureParis(maintenant);
  return sejours.some((s) => h >= `${s.date_arrivee}T12` && h < `${s.date_depart}T12`);
}
