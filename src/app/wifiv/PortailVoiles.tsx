"use client";

// LE PORTAIL DE CHAMBRE DES VOILES — ses textes et ses contenus.
// Tout ce qui se voit (en-tête, bloc de l'essentiel, cartes, feuille de détail,
// jeu, Noël) vit dans `components/portail/Portail.tsx`, partagé avec /wifi.
//
// 🔑 DEUX VERSIONS, UNE ADRESSE. Quand la maison est louée en entier (`lib/villaEnCours.ts`), la même page parle à des
// gens qui ont loué une villa : pas de petit-déjeuner, pas de note de chambre, leurs horaires, leurs règles.

import React from "react";
import { ETABLISSEMENTS, lienReservation } from "@/lib/site";
import { AUTOUR_VILLA, AUTOUR_VOILES } from "@/components/portail/autour";
import {
  Portail, Row, TuileLibre,
  type DbTile, type Essentiel, type Lang, type TileConfig, type TextesPortail,
} from "@/components/portail/Portail";

const CONTACT = ETABLISSEMENTS.find((e) => e.hotel === "voiles")!;
const VOILES_ID = "ded6e6fb-ff3c-4fa8-ad07-403ee316be53";

const DEFAULT_TILES: DbTile[] = [
  { id: "pdj-v",      slug: "pdj",      emoji: "☕", title: "", tagline: "", image_url: null, visible: true, ordre: 0, config: {} },
  { id: "checkin-v",  slug: "checkin",  emoji: "🔑", title: "", tagline: "", image_url: null, visible: true, ordre: 1, config: {} },
  { id: "checkout-v", slug: "checkout", emoji: "🚪", title: "", tagline: "", image_url: null, visible: true, ordre: 2, config: {} },
  { id: "rooftop-v",  slug: "rooftop",  emoji: "🌅", title: "", tagline: "", image_url: null, visible: true, ordre: 3, config: {} },
  { id: "urgences-v", slug: "urgences", emoji: "🆘", title: "", tagline: "", image_url: null, visible: true, ordre: 4, config: {} },
  { id: "regles-v",   slug: "regles",   emoji: "📋", title: "", tagline: "", image_url: null, visible: true, ordre: 5, config: {} },
];

const FALLBACK_GRADIENTS: Record<string, string> = {
  pdj:      "linear-gradient(145deg, #7a5010, var(--color-gold))",
  checkin:  "linear-gradient(145deg, #1a4a35, #52b788)",
  checkout: "linear-gradient(145deg, #334155, #64748b)",
  rooftop:  "linear-gradient(145deg, #7c2d12, #f97316)",
  urgences: "linear-gradient(145deg, #7f1d1d, #ef4444)",
  regles:   "linear-gradient(145deg, #1e3a5f, #3b82f6)",
};

type Translations = Omit<TextesPortail, "voirPage"> & {
  welcome: string;
  tiles: Record<string, { title: string; tagline: string }>;
  rows: Record<string, string>;
  defaults: Record<string, Record<string, string>>;
  seeMap: string;
};

const T: Record<"fr" | "en", Translations> = {
  fr: {
    welcome: "Bienvenue chez vous",
    location: "Toulon · Mourillon",
    tiles: {
      pdj:      { title: "Petit-déjeuner",       tagline: "Buffet inclus" },
      checkin:  { title: "Check-in",             tagline: "À partir de 15h" },
      checkout: { title: "Check-out",            tagline: "11h — midi en direct" },
      rooftop:  { title: "Rooftop",              tagline: "Bar & panorama" },
      urgences: { title: "Urgences",             tagline: "Réception 24h/24" },
      regles:   { title: "Règles de la maison",  tagline: "Pour votre séjour" },
    },
    rows: {
      daily: "Tous les jours",
      price: "Tarif",
      arrival: "Arrivée",
      checkout_std: "Départ standard",
      reception: "Réception",
    },
    defaults: {
      pdj:      { horaires: "7h00 – 10h00" },
      checkin:  { heure: "À partir de 15h", note: "Dépôt des bagages possible avant." },
      checkout: { standard: "avant 11h — midi si vous avez réservé en direct" },
      rooftop:  { description: "Vue panoramique sur Toulon et la rade. Boissons & petite restauration." },
      urgences: { message: "Contactez la réception immédiatement." },
      regles:   { texte: "Bienvenue aux Voiles ! Merci de respecter la tranquillité des autres clients et nos espaces communs." },
    },
    seeMap: "Voir la carte",
    urgent: "Urgent",
    info: "Les Voiles · Info",
    ok: "OK",
    book: "Réserver un séjour",
    bookUrl: lienReservation("voiles", "fr"),
  },
  en: {
    welcome: "Welcome home",
    location: "Toulon · Mourillon",
    tiles: {
      pdj:      { title: "Breakfast",      tagline: "Buffet included" },
      checkin:  { title: "Check-in",       tagline: "From 15:00" },
      checkout: { title: "Check-out",      tagline: "11:00 — noon if booked direct" },
      rooftop:  { title: "Rooftop",        tagline: "Bar & view" },
      urgences: { title: "Emergencies",    tagline: "24/7 reception" },
      regles:   { title: "House rules",    tagline: "For your stay" },
    },
    rows: {
      daily: "Every day",
      price: "Price",
      arrival: "Arrival",
      checkout_std: "Standard departure",
      reception: "Reception",
    },
    defaults: {
      pdj:      { horaires: "7:00 – 10:00" },
      checkin:  { heure: "From 15:00", note: "Early luggage drop-off available." },
      checkout: { standard: "before 11:00 — noon if you booked direct" },
      rooftop:  { description: "Panoramic view over Toulon and the bay. Drinks & light fare." },
      urgences: { message: "Contact the front desk immediately." },
      regles:   { texte: "Welcome to Les Voiles! Please respect the peace of other guests and our shared spaces." },
    },
    seeMap: "See menu",
    urgent: "Urgent",
    info: "Les Voiles · Info",
    ok: "OK",
    book: "Book a stay",
    bookUrl: lienReservation("voiles", "en"),
  },
};

function cfgVal(config: TileConfig | undefined, lang: Lang, slug: string, key: string): string | undefined {
  const en = config?.en as Record<string, string> | undefined;
  if (lang === "en" && en?.[key]) return en[key];
  if (config?.[key]) return config[key];
  return T[lang].defaults?.[slug]?.[key];
}

function tileTitle(tile: DbTile, lang: Lang): string {
  const en = tile.config?.en as Record<string, string> | undefined;
  if (lang === "en" && en?.title) return en.title;
  // « Check-in / Check-out » se lit mal pour un client français : Arrivée / Départ, sauf autre nom écrit dans NWH.os.
  if (lang === "fr" && /^check[- ]?in$/i.test(tile.title.trim())) return "Arrivée";
  if (lang === "fr" && /^check[- ]?out$/i.test(tile.title.trim())) return "Départ";
  if (tile.title) return tile.title;
  return T[lang].tiles?.[tile.slug]?.title ?? tile.slug;
}

function tileTagline(tile: DbTile, lang: Lang): string {
  const en = tile.config?.en as Record<string, string> | undefined;
  if (lang === "en" && en?.tagline) return en.tagline;
  if (tile.tagline) return tile.tagline;
  return T[lang].tiles?.[tile.slug]?.tagline ?? "";
}


const TEXTE = "text-[15px] leading-relaxed text-slate-600 whitespace-pre-line";

function renderContent(tile: DbTile, lang: Lang): React.ReactNode {
  const { slug, config } = tile;
  const t = T[lang];
  const enCfg = config?.en as Record<string, string> | undefined;

  switch (slug) {
    case "pdj":
      return (
        <div className="space-y-3 text-[15px]">
          <Row label={t.rows.daily} value={cfgVal(config, lang, slug, "horaires") ?? ""} />
          {cfgVal(config, lang, slug, "prix") && <Row label={t.rows.price} value={cfgVal(config, lang, slug, "prix")!} sep />}
        </div>
      );
    case "checkin":
      return (
        <div className="space-y-3 text-[15px]">
          <Row label={t.rows.arrival} value={cfgVal(config, lang, slug, "heure") ?? ""} />
          {cfgVal(config, lang, slug, "note") && <p className="pt-1 text-[13px] text-slate-500">{cfgVal(config, lang, slug, "note")}</p>}
        </div>
      );
    case "checkout":
      return (
        <div className="space-y-3 text-[15px]">
          <Row label={t.rows.checkout_std} value={cfgVal(config, lang, slug, "standard") ?? ""} />
          {cfgVal(config, lang, slug, "note") && <p className="text-[13px] text-slate-500">{cfgVal(config, lang, slug, "note")}</p>}
        </div>
      );
    case "rooftop":
      return <p className={TEXTE}>{cfgVal(config, lang, slug, "description")}</p>;
    case "regles":
      return <p className={TEXTE}>{cfgVal(config, lang, slug, "texte")}</p>;
    default:
      /* Une tuile libre, réglée dans NWH.os (config `lien_url` / `lien_nom`,
         `en.lien_nom` en anglais) — même règle que la page de La Corniche. */
      return (
        <TuileLibre texte={(lang === "en" && enCfg?.texte) || config?.texte}
          lienUrl={config?.lien_url} lienNom={cfgVal(config, lang, slug, "lien_nom")}
          parDefaut={lang === "en" ? "Open" : "Ouvrir"} />
      );
  }
}

const HREFS: Record<string, string> = { rooftop: "/rooftop-les-voiles" };

/* 🔑 CE QUI SE LIT SANS TOUCHER, dans cet ordre. Les Voiles n'ont pas de
 * réception la nuit : le numéro d'urgence est le bouton « Appeler », juste dessous. */
const ESSENTIEL: Record<string, (tile: DbTile, lang: Lang) => Essentiel> = {
  pdj: (tile, lang) => ({ valeur: cfgVal(tile.config, lang, "pdj", "horaires") ?? "", note: T[lang].rows.daily }),
  checkout: (tile, lang) => ({ valeur: tileTagline(tile, lang) || (cfgVal(tile.config, lang, "checkout", "standard") ?? "") }),
  checkin: (tile, lang) => ({ valeur: cfgVal(tile.config, lang, "checkin", "heure") ?? "" }),
};

const TEXTES: Record<Lang, TextesPortail> = {
  fr: { ...T.fr, voirPage: T.fr.seeMap },
  en: { ...T.en, voirPage: T.en.seeMap },
};

const CONCEPT: Record<Lang, string> = {
  fr: "Pas de réception la nuit, mais toujours quelqu’un au téléphone.",
  en: "No front desk at night, but someone is always on the phone.",
};

/* ── LA VILLA ── ce que la maison louée en entier change (Martin, 29/12/2026). */
const VILLA: Record<Lang, {
  accueil: { titre: string; sous: string }; concept: string; arrivee: string; depart: string;
  rooftop: { accroche: string; texte: string }; regles: { accroche: string; texte: string };
}> = {
  fr: {
    accueil: { titre: "Bienvenue à la villa", sous: "Elle est à vous" },
    concept: "Pas de réception sur place, mais toujours quelqu’un au téléphone.",
    arrivee: "À partir de 16h", depart: "Avant 11h",
    rooftop: { accroche: "Il est à vous", texte: "Le rooftop est à vous pendant tout votre séjour." },
    regles: { accroche: "On fume dehors, animaux acceptés", texte: "On fume dehors uniquement : à l’intérieur, l’alarme se déclenche à la moindre fumée.\n\nLes animaux sont acceptés." },
  },
  en: {
    accueil: { titre: "Welcome to the villa", sous: "It is all yours" },
    concept: "No front desk on site, but someone is always on the phone.",
    arrivee: "From 4 p.m.", depart: "Before 11 a.m.",
    rooftop: { accroche: "It is all yours", texte: "The rooftop is yours for your whole stay." },
    regles: { accroche: "Smoking outside only, pets welcome", texte: "Smoking is outside only: indoors, the alarm goes off at the slightest smoke.\n\nPets are welcome." },
  },
};

const ESSENTIEL_VILLA: typeof ESSENTIEL = {
  checkout: (_, lang) => ({ valeur: VILLA[lang].depart }),
  checkin: (_, lang) => ({ valeur: VILLA[lang].arrivee }),
};

const accrocheVilla = (tile: DbTile, lang: Lang): string =>
  tile.slug === "rooftop" ? VILLA[lang].rooftop.accroche : tile.slug === "regles" ? VILLA[lang].regles.accroche : "";

function contenuVilla({ slug }: DbTile, lang: Lang): React.ReactNode {
  const v = VILLA[lang];
  if (slug === "checkin") return <Row label={T[lang].rows.arrival} value={v.arrivee} />;
  if (slug === "checkout") return <Row label={T[lang].rows.checkout_std} value={v.depart} />;
  return <p className={TEXTE}>{slug === "rooftop" ? v.rooftop.texte : v.regles.texte}</p>;
}

export default function PortailVoiles({ villa }: { villa: boolean }) {
  const commun = {
    hotelId: VOILES_ID, nom: "Les Voiles · Toulon", etoiles: 3, textes: TEXTES, defaut: DEFAULT_TILES,
    degrades: FALLBACK_GRADIENTS, titre: tileTitle, contact: CONTACT,
  };
  if (villa) return (
    <Portail {...commun} hrefs={{}} accroche={accrocheVilla} contenu={contenuVilla} essentiel={ESSENTIEL_VILLA}
      garder={["rooftop", "regles"]} autour={AUTOUR_VILLA}
      accueil={{ fr: VILLA.fr.accueil, en: VILLA.en.accueil }} concept={{ fr: VILLA.fr.concept, en: VILLA.en.concept }} />
  );
  return (
    <Portail {...commun} hrefs={HREFS} accroche={tileTagline} contenu={renderContent} essentiel={ESSENTIEL}
      autour={AUTOUR_VOILES} concept={CONCEPT} />
  );
}
