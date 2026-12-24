import type { Metadata } from "next";
import Link from "next/link";
import SiteBrand from "@/components/SiteBrand";
import PiedDePage from "@/components/PiedDePage";
import {
  disponibilitesGardees, prixBas, verifierSejour, weekEndsLibres, PERSONNES_MAX,
  type Disponibilites, type Montant, type Releve, type Sejour, type WeekEnd,
} from "@/lib/disponibilites";
import { ETABLISSEMENTS, REOUVERTURE_VOILES, SITE_URL, lienReservation, type Hotel } from "@/lib/site";
import { jourParis } from "@/lib/jourParis";

/* LES PRIX DES DEUX HÔTELS, ÉCRITS DANS LE HTML (24/12/2026).
 *
 *   /disponibilites                                                   les prochains week-ends, avec leur prix
 *   /disponibilites?arrivee=2027-05-15&depart=2027-05-17&adultes=2    toutes les chambres libres à ces dates
 *
 * Google, ChatGPT ou Claude lisent cette page sans jouer de JavaScript ; les tunnels, eux, sont rendus dans le navigateur.
 * Les prix sont ceux du tunnel (`src/lib/disponibilites.ts`), et chaque ligne y mène.
 *
 * ⚠️ LA PAGE DATÉE NE S'INDEXE PAS. Un prix gardé des semaines dans un moteur de recherche ment ; et des milliers de
 * couples de dates feraient autant de pages creuses. Elle se lit à la demande, la page sans dates s'indexe. */

export const dynamic = "force-dynamic";

type Params = Promise<Record<string, string | string[] | undefined>>;
const HOTELS: Hotel[] = ["corniche", "voiles"];
const etab = (h: Hotel) => ETABLISSEMENTS.find((e) => e.hotel === h)!;

const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const euros = (n: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);
const date = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", ...o }).format(new Date(`${iso}T12:00:00Z`)).replace(/^1 /, "1er ");
const longue = (iso: string) => date(iso, { day: "numeric", month: "long", year: "numeric" });
const courte = (iso: string) => date(iso, { day: "numeric", month: "long" });
const heure = (ms: number) => new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" }).format(new Date(ms)).replace(":", " h ");
const nuitsDit = (n: number) => `${n} nuit${n > 1 ? "s" : ""}`;
const adultesDit = (n: number) => `${n} adulte${n > 1 ? "s" : ""}`;

async function demande(searchParams: Params) {
  const p = await searchParams;
  const arrivee = un(p.arrivee) ?? un(p.arrival) ?? un(p.checkin);
  const depart = un(p.depart) ?? un(p.departure) ?? un(p.checkout);
  if (!arrivee && !depart) return null;
  return verifierSejour(arrivee, depart, un(p.adultes) ?? un(p.adults));
}

export async function generateMetadata({ searchParams }: { searchParams: Params }): Promise<Metadata> {
  const d = await demande(searchParams);
  if (d && "sejour" in d) {
    const s = d.sejour;
    return {
      title: `Chambres libres à Toulon du ${longue(s.arrivee)} au ${longue(s.depart)}`,
      description: `Prix et chambres disponibles au Best Western Plus La Corniche et à l’Hôtel-Rooftop Les Voiles, Toulon Mourillon, pour ${adultesDit(s.adultes)}.`,
      robots: { index: false, follow: true },
    };
  }
  return {
    title: "Disponibilités et prix — hôtels au Mourillon, Toulon",
    description: "Les chambres libres et les prix des prochains week-ends au Best Western Plus La Corniche et à l’Hôtel-Rooftop Les Voiles, Toulon Mourillon. En direct des hôtels.",
    alternates: { canonical: `${SITE_URL}/disponibilites` },
    ...(d ? { robots: { index: false, follow: true } } : {}),
  };
}

/* ── Ce que lit une machine ── */
const hotelBalise = (h: Hotel) => {
  const e = etab(h);
  const [rue, ville] = e.adresse.split(", ");
  return {
    "@type": "Hotel", "@id": `${SITE_URL}${e.page}#hotel`, name: e.nom, url: `${SITE_URL}${e.page}`, telephone: e.telephone,
    starRating: { "@type": "Rating", ratingValue: String(e.etoiles) },
    address: { "@type": "PostalAddress", streetAddress: rue, postalCode: ville.slice(0, 5), addressLocality: ville.slice(6), addressCountry: "FR" },
  };
};
const offre = (nom: string, s: { arrivee: string; depart: string }, prix: number, url: string, personnes: number) => ({
  "@type": ["Offer", "LodgingReservation"], name: nom, url, checkinTime: s.arrivee, checkoutTime: s.depart,
  availability: "https://schema.org/InStock",
  itemOffered: { "@type": "HotelRoom", name: nom, occupancy: { "@type": "QuantitativeValue", maxValue: personnes } },
  priceSpecification: { "@type": "CompoundPriceSpecification", price: prix, priceCurrency: "EUR" },
});
/* `<` échappé : un nom de chambre ne doit jamais pouvoir refermer la balise. */
const Balise = ({ graphe }: { graphe: unknown[] }) => (
  <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@graph": graphe }).replace(/</g, "\\u003c") }} />
);

export default async function Page({ searchParams }: { searchParams: Params }) {
  const d = await demande(searchParams);
  const sejour = d && "sejour" in d ? d.sejour : null;
  return (
    <>
      <main className="mx-auto max-w-4xl px-4 py-12 text-slate-800">
        <SiteBrand />
        {sejour ? <Datee s={sejour} /> : <Prochains refus={d && "refus" in d ? d.refus : null} />}
      </main>
      <PiedDePage />
    </>
  );
}

const Titre = ({ children, sous }: { children: React.ReactNode; sous: string }) => (
  <header className="space-y-2">
    <h1 className="font-serif text-3xl text-slate-900 md:text-4xl">{children}</h1>
    <p className="text-slate-600">{sous}</p>
  </header>
);

const NomHotel = ({ h }: { h: Hotel }) => (
  <h2 className="font-serif text-2xl text-slate-900">
    <Link href={etab(h).page} className="hover:text-gold-ink">{etab(h).nom}</Link>
    <span className="ml-2 align-middle text-[11px] tracking-widest text-gold-ink" aria-label={`${etab(h).etoiles} étoiles`}>{"★".repeat(etab(h).etoiles)}</span>
  </h2>
);

const COMPRIS: Record<Hotel, string> = {
  voiles: "Petit-déjeuner et taxe de séjour compris.",
  corniche: "Taxe de séjour comprise. Petit-déjeuner en option.",
};

/* ══ Aux dates demandées ══ */

async function Datee({ s }: { s: Sejour }) {
  const releves = await Promise.all(HOTELS.map((h) => disponibilitesGardees(h, s)));
  const vues = releves.map((r) => r.valeur);
  return (
    <article className="space-y-10">
      <Balise graphe={vues.map((v) => ({
        ...hotelBalise(v.hotel),
        ...(v.etat === "libre" ? {
          makesOffer: v.chambres.flatMap((c) => [
            c.prepaye && offre(`${c.nom} — prépayé, non remboursable`, s, c.prepaye.total, v.lien, c.personnes),
            c.flexible && offre(`${c.nom} — flexible, annulable`, s, c.flexible.total, v.lien, c.personnes),
          ].filter(Boolean)),
        } : {}),
      }))} />
      <Titre sous={`${nuitsDit(vues[0].nuits)} · ${adultesDit(s.adultes)} · Toulon, Le Mourillon`}>
        Du {courte(s.arrivee)} au {longue(s.depart)}
      </Titre>
      {vues.map((v, i) => <Hotelier key={v.hotel} v={v} le={releves[i].le} s={s} />)}
      <p className="text-sm text-slate-500">
        Prépayé : réglé à la réservation, non remboursable. Flexible : annulable sans frais jusqu’au jour d’arrivée à 18 h.
      </p>
      <p><Link href="/disponibilites" className="font-semibold text-navy hover:text-gold-ink">Voir les prochains week-ends</Link></p>
    </article>
  );
}

function Hotelier({ v, le, s }: { v: Disponibilites; le: number; s: Sejour }) {
  const e = etab(v.hotel);
  const lien = v.lien.replace(SITE_URL, "");
  return (
    <section className="space-y-3">
      <NomHotel h={v.hotel} />
      {v.etat === "ferme" && <p>Fermé pour l’hiver, réouverture le {longue(v.rouvre!)}.</p>}
      {v.etat === "complet" && <p>Complet à ces dates.</p>}
      {v.etat === "trop" && <p>{adultesDit(PERSONNES_MAX[v.hotel])} au plus par chambre, {adultesDit(s.adultes)} demandés.</p>}
      {v.etat === "muet" && <p>Les prix ne répondent pas pour l’instant. L’hôtel vous renseigne au {e.telephone}.</p>}
      {v.etat === "libre" && (
        <>
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-200 text-sm text-slate-500">
                <th scope="col" className="py-2 pr-3 font-normal">Chambre</th>
                <th scope="col" className="py-2 pr-3 text-right font-normal">Prépayé</th>
                <th scope="col" className="py-2 text-right font-normal">Flexible</th>
              </tr>
            </thead>
            <tbody>
              {v.chambres.map((c) => (
                <tr key={c.id} className="border-b border-slate-100 align-top">
                  <th scope="row" className="py-3 pr-3 font-normal">
                    <span className="font-semibold text-slate-900">{c.nom}</span>
                    {c.surface ? <span className="text-sm text-slate-500"> · {c.surface} m²</span> : null}
                  </th>
                  <Prix m={c.prepaye} nuits={v.nuits} classe="pr-3" />
                  <Prix m={c.flexible} nuits={v.nuits} />
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-sm text-slate-500">Prix du séjour, relevés à {heure(le)}. {COMPRIS[v.hotel]}</p>
          <a href={lien} className="inline-block rounded-full bg-navy px-6 py-3 font-semibold text-white hover:opacity-90">
            Réserver dès {euros(prixBas(v.chambres[0]))}
          </a>
        </>
      )}
    </section>
  );
}

const Prix = ({ m, nuits, classe = "" }: { m: Montant | null; nuits: number; classe?: string }) => (
  <td className={`whitespace-nowrap py-3 text-right tabular-nums ${classe}`}>
    {m ? <>{euros(m.total)}{nuits > 1 ? <span className="block text-sm text-slate-500">{euros(m.parNuit)} / nuit</span> : null}</> : "—"}
  </td>
);

/* ══ Sans dates : les prochains week-ends ══ */

async function Prochains({ refus }: { refus: string | null }) {
  const releves = await Promise.all(HOTELS.map((h) => weekEndsLibres(h)));
  return (
    <article className="space-y-10">
      <Balise graphe={HOTELS.map((h, i) => ({
        ...hotelBalise(h),
        potentialAction: { "@type": "SearchAction", name: "Chambres libres et prix à des dates données",
          target: `${SITE_URL}/disponibilites?arrivee={arrivee}&depart={depart}&adultes={adultes}`,
          "query-input": "required name=arrivee, required name=depart, name=adultes" },
        makesOffer: (releves[i]?.valeur ?? []).filter((w) => w.des).map((w) =>
          offre(`Week-end du ${courte(w.arrivee)} au ${longue(w.depart)}, chambre pour 2`, w, w.des!.total, `${SITE_URL}${versDates(w)}`, 2)),
      }))} />
      {refus && <p className="rounded-xl bg-slate-100 px-4 py-3">{refus}</p>}
      <Titre sous="Les prochains week-ends, du vendredi au dimanche, pour deux adultes.">Disponibilités et prix</Titre>
      {HOTELS.map((h, i) => <WeekEnds key={h} h={h} r={releves[i]} />)}
    </article>
  );
}

const versDates = (w: { arrivee: string; depart: string }) => `/disponibilites?arrivee=${w.arrivee}&depart=${w.depart}&adultes=2`;

function WeekEnds({ h, r }: { h: Hotel; r: Releve<WeekEnd[]> | null }) {
  return (
    <section className="space-y-3">
      <NomHotel h={h} />
      {h === "voiles" && jourParis() < REOUVERTURE_VOILES && <p>Fermé pour l’hiver, réouverture le {longue(REOUVERTURE_VOILES)}.</p>}
      {r ? (
        <>
          <ul>
            {r.valeur.map((w) => (
              <li key={w.arrivee} className="border-b border-slate-100">
                {w.des ? (
                  <Link href={versDates(w)} prefetch={false} className="flex items-baseline justify-between gap-4 py-3 hover:text-gold-ink">
                    <span>{courte(w.arrivee)} – {longue(w.depart)}</span>
                    <span className="whitespace-nowrap font-semibold tabular-nums">dès {euros(w.des.total)}</span>
                  </Link>
                ) : (
                  <span className="flex items-baseline justify-between gap-4 py-3 text-slate-500">
                    <span>{courte(w.arrivee)} – {longue(w.depart)}</span><span>complet</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
          <p className="text-sm text-slate-500">Prix des deux nuits, relevés à {heure(r.le)}. {COMPRIS[h]}</p>
        </>
      ) : <p>Les prix ne répondent pas pour l’instant. L’hôtel vous renseigne au {etab(h).telephone}.</p>}
      <a href={lienReservation(h)} className="inline-block font-semibold text-navy hover:text-gold-ink">Choisir d’autres dates</a>
    </section>
  );
}
