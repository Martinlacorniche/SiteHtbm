import type { Metadata } from "next";
import { alternatesFor, lienReservation, REOUVERTURE_VOILES } from "@/lib/site";
import Link from "next/link";
import SiteBrand from "@/components/SiteBrand";
import PiedDePage from "@/components/PiedDePage";

/* La page de l'hôtel, et de lui seul (01/12/2026). Jusque-là, Google rattachait
 * Les Voiles à /hotel-plage-mourillon, une page qui parle des deux hôtels :
 * aucune page ne répondait à « Hôtel Les Voiles Toulon ». Les faits sont ceux
 * de la fiche UCP (src/lib/ucp/hotel.ts) — une page qui contredirait la fiche
 * lue par les agents vaudrait moins que pas de page du tout. */

export const metadata: Metadata = {
  alternates: alternatesFor("/hotel-les-voiles-toulon"),
  title: "Hôtel-Rooftop Les Voiles – Hôtel 3 étoiles à Toulon, Mourillon",
  description:
    "Boutique-hôtel 3 étoiles de 16 chambres sur les hauteurs du Mourillon à Toulon, à 300 m des plages. Rooftop au 4ᵉ étage ouvert sur la rade, petit-déjeuner inclus.",
};

// Le bandeau « fermé pour l’hiver » se recalcule chaque jour, pas au seul build.
export const revalidate = 86400;

const reouverture = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" })
  .format(new Date(`${REOUVERTURE_VOILES}T12:00:00`))
  .replace(/^1 /, "1er ");
const fermeLHiver = new Date().toISOString().slice(0, 10) < REOUVERTURE_VOILES;

export default function Page() {
  return (
    <>
    <main className="mx-auto max-w-4xl px-4 py-12 text-slate-800">
      <SiteBrand />
      <article className="space-y-6">
        <header className="space-y-2">
          <p className="text-xs uppercase tracking-[0.25em] text-slate-500">
            Toulon • Mourillon • Rooftop
          </p>
          <h1 className="font-serif text-3xl md:text-4xl text-slate-900">
            Hôtel-Rooftop Les Voiles, hôtel 3 étoiles à Toulon
          </h1>
        </header>

        {fermeLHiver && (
          <p className="rounded-xl bg-slate-100 px-4 py-3">
            L’hôtel est fermé pour l’hiver et rouvre le {reouverture}. Les réservations
            pour la saison sont ouvertes.
          </p>
        )}

        <p>
          L’Hôtel-Rooftop Les Voiles est un boutique-hôtel 3 étoiles de 16 chambres,
          au 124 rue Gubler, sur les hauteurs du Mourillon à Toulon. Le quartier est
          résidentiel et très calme ; les plages du Mourillon sont en bas de la
          colline, à environ 300 mètres.
        </p>

        <p>
          Au 4ᵉ étage, le rooftop s’ouvre sur la rade de Toulon : bar à cocktails,
          tapas et desserts glacés, les soirs d’ouverture, de 17 h à 22 h.
        </p>

        <section className="space-y-3">
          <h2 className="font-serif text-2xl text-slate-900">Les chambres</h2>
          <p>
            Trois catégories : Individuelle, Confort, et Supérieure avec vue sur la
            rade. Une chambre Confort est accessible aux personnes à mobilité réduite.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-serif text-2xl text-slate-900">Bon à savoir</h2>
          <ul className="list-disc list-inside space-y-1">
            <li>Petit-déjeuner buffet et taxe de séjour compris dans le prix</li>
            <li>Wi-Fi fibre</li>
            <li>Arrivée autonome dès 15 h, départ jusqu’à 12 h en réservation directe</li>
            <li>Pas de réception 24 h/24 : l’après-midi, l’équipe est au rooftop</li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="font-serif text-2xl text-slate-900">Réserver</h2>
          <p>
            <Link
              href={lienReservation("voiles", "fr")}
              className="text-sky-700 underline underline-offset-2"
            >
              Réserver à l’Hôtel-Rooftop Les Voiles
            </Link>
          </p>
          <p>
            Pour un séjour entre proches, la maison se privatise en entier :{" "}
            <Link href="/villa-les-voiles-toulon" className="text-sky-700 underline underline-offset-2">
              la Villa Les Voiles
            </Link>
            . Face à la mer, notre autre adresse au Mourillon est le{" "}
            <Link href="/hotel-bord-de-mer-toulon" className="text-sky-700 underline underline-offset-2">
              Best Western Plus La Corniche
            </Link>
            .
          </p>
          <p>
            124 rue Gubler, 83000 Toulon · 04 94 41 36 23 · contact-lesvoiles@htbm.fr
          </p>
        </section>
      </article>
    </main>
    <PiedDePage />
    </>
  );
}
