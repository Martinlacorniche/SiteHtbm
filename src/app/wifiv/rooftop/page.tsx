"use client";

// LE ROOFTOP DES VOILES — ses textes. La carte elle-même vit dans
// `components/portail/CarteBoissons.tsx`, partagée avec le bar de La Corniche.

import { CarteBoissons, type TextesCarte } from "@/components/portail/CarteBoissons";

const VOILES_ID = "ded6e6fb-ff3c-4fa8-ad07-403ee316be53";

const T: Record<"fr" | "en", TextesCarte> = {
  fr: {
    back: "Retour",
    hotel: "Les Voiles · Toulon",
    title: "Rooftop",
    subtitle: "Commande à passer à la réception",
    empty: "La carte n'est pas encore disponible.",
    cta_title: "Ça vous tente ?",
    cta_desc: "Passez à la réception — on s'occupe du reste.",
    cta_home: "Retour à l'accueil",
    local: "local",
  },
  en: {
    back: "Back",
    hotel: "Les Voiles · Toulon",
    title: "Rooftop",
    subtitle: "Order at the front desk",
    empty: "The menu is not yet available.",
    cta_title: "Tempted?",
    cta_desc: "Come to the front desk — we'll handle the rest.",
    cta_home: "Back to home",
    local: "local",
  },
};

export default function RooftopPage() {
  return <CarteBoissons hotelId={VOILES_ID} slug="rooftop" retour="/wifiv" textes={T} prix="categorie" />;
}
