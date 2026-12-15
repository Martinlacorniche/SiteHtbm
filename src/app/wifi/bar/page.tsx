"use client";

// LE BAR DE LA CORNICHE — ses textes. La carte elle-même vit dans
// `components/portail/CarteBoissons.tsx`, partagée avec le rooftop des Voiles.

import { CarteBoissons, type TextesCarte } from "@/components/portail/CarteBoissons";

const T: Record<"fr" | "en", TextesCarte> = {
  fr: {
    back: "Retour",
    hotel: "Best Western Plus La Corniche",
    title: "Bar",
    subtitle: "Commande à passer à la réception",
    empty: "La carte n'est pas encore disponible.",
    cta_title: "Ça vous tente ?",
    cta_desc: "Passez à la réception — on s'occupe du reste.",
    cta_home: "Retour à l'accueil",
    local: "local",
  },
  en: {
    back: "Back",
    hotel: "Best Western Plus La Corniche",
    title: "Bar",
    subtitle: "Order at the front desk",
    empty: "The menu is not yet available.",
    cta_title: "Tempted?",
    cta_desc: "Come to the front desk — we'll handle the rest.",
    cta_home: "Back to home",
    local: "local",
  },
};

export default function BarPage() {
  return <CarteBoissons hotelId="f9d59e56-9a2f-433e-bcf4-f9753f105f32" slug="bar" retour="/wifi" textes={T} prix="ligne" />;
}
