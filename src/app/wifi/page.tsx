"use client";

// LE PORTAIL DE CHAMBRE DE LA CORNICHE — ses textes et ses contenus.
// Tout ce qui se voit (en-tête, bloc de l'essentiel, cartes, feuille de détail,
// jeu, Noël) vit dans `components/portail/Portail.tsx`, partagé avec /wifiv.
//
// ⚠️ CE PORTAIL A UN JUMEAU DANS NWH.os (`src/app/h/[slug]/wifi/Portail.tsx`).
// HTBM a le forfait personnalisation : ses pages publiques sont servies par CE
// dépôt, pas par le produit. Une amélioration doit être portée des deux côtés.

import React from "react";
import { Instagram, Facebook } from "lucide-react";
import { ETABLISSEMENTS, lienReservation } from "@/lib/site";
import { AUTOUR_CORNICHE } from "@/components/portail/autour";
import {
  Portail, Row, TuileLibre,
  type DbTile, type Essentiel, type Lang, type Meteo, type TileConfig, type TextesPortail,
} from "@/components/portail/Portail";

const CONTACT = ETABLISSEMENTS.find((e) => e.hotel === "corniche")!;
const HOTEL_ID = "f9d59e56-9a2f-433e-bcf4-f9753f105f32";

// ─────────────────────────────────────────────────────────────
// Traductions (FR + EN)
// ─────────────────────────────────────────────────────────────
type Translations = Omit<TextesPortail, "bookUrl" | "voirPage"> & {
  welcome: string;
  connected: string;
  visit: string;
  viewPage: string;
  seaTemp: string;
  mapLink: string;
  weekend: string;
  tiles: Record<string, { title: string; tagline: string }>;
  rows: Record<string, string>;
  defaults: Record<string, Record<string, string>>;
};

const T: Record<"fr" | "en", Translations> = {
  fr: {
    welcome: "Bienvenue chez vous",
    location: "Toulon · Mourillon",
    connected: "WiFi connecté",
    book: "Réserver un séjour",
    visit: "Visiter notre site",
    viewPage: "Voir la page",
    seaTemp: "Température mer",
    mapLink: "Voir sur la carte",
    weekend: "C'est le weekend — une heure de plus ☕",
    urgent: "Urgent",
    info: "Hôtel · Info",
    ok: "OK",
    tiles: {
      reception:  { title: "Réception",      tagline: "24h / 24" },
      pdj:        { title: "Petit-déjeuner", tagline: "Buffet inclus" },
      checkout:   { title: "Check-out",      tagline: "Avant 12h" },
      plage:      { title: "La plage",       tagline: "2 min à pied" },
      menu:       { title: "Menu du jour",   tagline: "Restauration légère" },
      curiosites: { title: "Curiosités",     tagline: "Gratuit si dispo" },
      byca:       { title: "Soins Byca",     tagline: "Cosmétiques artisanaux" },
      bar:        { title: "Bar",            tagline: "Cocktails & boissons" },
    },
    rows: {
      weekdays: "Lundi – Vendredi",
      weekend: "Samedi & Dimanche",
      price: "Tarif",
      checkout_std: "Départ standard",
      late: "Late check-out",
    },
    defaults: {
      reception: { message: "On est là 24h/24 — pour n'importe quelle question ou problème, venez nous voir à la réception." },
      pdj:       { semaine: "6h30 – 10h00", weekend: "7h00 – 10h30", prix: "20 € / pers." },
      checkout:  { standard: "avant 12h", late: "jusqu'à 15h · 30 €", note: "Sur demande à la réception, sous réserve de disponibilité." },
      plage:     { description: "Les plages du Mourillon sont à 2 minutes à pied. Accès direct depuis l'hôtel.", plage1_nom: "Plage du Mourillon", plage2_nom: "Plage de la Mitre", plage3_nom: "Plage du Lido" },
      menu:      { description: "Restauration légère disponible à la réception." },
      curiosites:{ description: "SUP, vélos, masques, jeux de société…", note_prix: "Gratuit si disponible · 10 € pour réserver" },
      byca:      { description: "Cosmétiques artisanaux disponibles à la réception." },
      bar:       { description: "Softs, bières, vins et cocktails à la réception." },
    },
  },
  en: {
    welcome: "Welcome home",
    location: "Toulon · Mourillon",
    connected: "WiFi connected",
    book: "Book a stay",
    visit: "Visit our website",
    viewPage: "View page",
    seaTemp: "Sea temperature",
    mapLink: "View on map",
    weekend: "It's the weekend — one extra hour ☕",
    urgent: "Urgent",
    info: "Hotel · Info",
    ok: "OK",
    tiles: {
      reception:  { title: "Front desk",     tagline: "24/7" },
      pdj:        { title: "Breakfast",      tagline: "Buffet included" },
      checkout:   { title: "Check-out",      tagline: "Before 12:00" },
      plage:      { title: "The beach",      tagline: "2 min walk" },
      menu:       { title: "Daily menu",     tagline: "Light dining" },
      curiosites: { title: "Curiosities",    tagline: "Free if available" },
      byca:       { title: "Byca care",      tagline: "Artisanal cosmetics" },
      bar:        { title: "Bar",            tagline: "Cocktails & drinks" },
    },
    rows: {
      weekdays: "Monday – Friday",
      weekend: "Saturday & Sunday",
      price: "Price",
      checkout_std: "Standard departure",
      late: "Late check-out",
    },
    defaults: {
      reception: { message: "We're here 24/7 — for any question or issue, come see us at the front desk." },
      pdj:       { semaine: "6:30 – 10:00", weekend: "7:00 – 10:30", prix: "€20 / person" },
      checkout:  { standard: "before 12:00", late: "until 15:00 · €30", note: "On request at the front desk, subject to availability." },
      plage:     { description: "The Mourillon beaches are a 2-minute walk away. Direct access from the hotel.", plage1_nom: "Mourillon Beach", plage2_nom: "La Mitre Beach", plage3_nom: "Lido Beach" },
      menu:      { description: "Light dining available at the front desk." },
      curiosites:{ description: "SUP, bikes, masks, board games…", note_prix: "Free if available · €10 to reserve" },
      byca:      { description: "Artisanal cosmetics available at the front desk." },
      bar:       { description: "Soft drinks, beers, wines and cocktails at the front desk." },
    },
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
  // « Check-out » se lit mal pour un client français : Départ, sauf autre nom écrit dans NWH.os.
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


// ─────────────────────────────────────────────────────────────
// Le détail d'une tuile — utilise les valeurs de config (DB)
// ─────────────────────────────────────────────────────────────
const TEXTE = "text-[15px] leading-relaxed text-slate-600 whitespace-pre-line";

function renderContent(tile: DbTile, lang: Lang, weather: Meteo): React.ReactNode {
  const { slug, config } = tile;
  const t = T[lang];
  const enCfg = config?.en as Record<string, string> | undefined;

  switch (slug) {
    case "pdj": {
      const we = [0, 6].includes(new Date().getDay());
      return (
        <div className="space-y-3 text-[15px]">
          <Row label={t.rows.weekdays} value={cfgVal(config, lang, slug, "semaine") ?? ""} />
          <Row label={t.rows.weekend} value={cfgVal(config, lang, slug, "weekend") ?? ""} sep />
          <Row label={t.rows.price} value={cfgVal(config, lang, slug, "prix") ?? ""} sep />
          {we && <p className="pt-1 text-[13px] text-slate-500">{t.weekend}</p>}
        </div>
      );
    }
    case "checkout":
      return (
        <div className="space-y-3 text-[15px]">
          <Row label={t.rows.checkout_std} value={cfgVal(config, lang, slug, "standard") ?? ""} />
          <Row label={t.rows.late} value={cfgVal(config, lang, slug, "late") ?? ""} sep />
          {cfgVal(config, lang, slug, "note") && <p className="text-[13px] text-slate-500">{cfgVal(config, lang, slug, "note")}</p>}
        </div>
      );
    case "plage": {
      const beaches = [
        { nom: cfgVal(config, lang, slug, "plage1_nom") ?? "", url: config?.plage1_url ?? "https://maps.google.com/?q=Plage+du+Mourillon,Toulon" },
        { nom: cfgVal(config, lang, slug, "plage2_nom") ?? "", url: config?.plage2_url ?? "https://maps.google.com/?q=Plage+de+la+Mitre,Toulon" },
        { nom: cfgVal(config, lang, slug, "plage3_nom") ?? "", url: config?.plage3_url ?? "https://maps.google.com/?q=Plage+du+Lido,Toulon" },
      ];
      return (
        <div className="space-y-3 text-[15px]">
          <p className={TEXTE}>{cfgVal(config, lang, slug, "description")}</p>
          {weather.sea !== null && <Row label={t.seaTemp} value={`${Math.round(weather.sea)} °C`} sep />}
          <div className="border-t border-slate-100">
            {beaches.map((b) => (
              <a key={b.nom} href={b.url} target="_blank" rel="noopener noreferrer"
                className="group flex min-h-11 items-center justify-between gap-3 border-b border-slate-100 text-navy last:border-b-0 hover:text-azure">
                <span className="font-medium">{b.nom}</span>
                <span className="shrink-0 text-[11px] uppercase tracking-widest text-slate-500 group-hover:text-azure">{t.mapLink} →</span>
              </a>
            ))}
          </div>
        </div>
      );
    }
    case "reception":
      return <p className={TEXTE}>{cfgVal(config, lang, slug, "message")}</p>;
    case "menu":
    case "curiosites":
    case "bar":
    case "byca":
      return <p className={TEXTE}>{cfgVal(config, lang, slug, "description")}</p>;
    default:
      /* Une tuile libre, réglée dans NWH.os : son texte, puis son bouton. */
      return (
        <TuileLibre texte={(lang === "en" && enCfg?.texte) || config?.texte}
          lienUrl={config?.lien_url} lienNom={cfgVal(config, lang, slug, "lien_nom")}
          parDefaut={lang === "en" ? "Book" : "Réserver"} />
      );
  }
}

const HREFS: Record<string, string> = { menu: "/wifi/menu", curiosites: "/wifi/curiosites", bar: "/wifi/bar", plage: "/wifi/plage" };

const FALLBACK_GRADIENTS: Record<string, string> = {
  reception:  "linear-gradient(145deg, var(--color-navy), #0077b6)",
  pdj:        "linear-gradient(145deg, #7a5010, var(--color-gold))",
  checkout:   "linear-gradient(145deg, #1a4a35, #52b788)",
  plage:      "linear-gradient(145deg, #006d8f, #48cae4)",
  menu:       "linear-gradient(145deg, #a33000, #f4a261)",
  curiosites: "linear-gradient(145deg, #40015c, #c77dff)",
  byca:       "linear-gradient(145deg, #1c2e20, #81b29a)",
  bar:        "linear-gradient(145deg, #1a0030, #6b21a8)",
};

// Tuiles par défaut si la DB est vide ou inaccessible (titres/contenus résolus via T[lang])
const DEFAULT_TILES: DbTile[] = [
  { id: "reception",  slug: "reception",  emoji: "📞", title: "", tagline: "", image_url: null, visible: true, ordre: 0, config: {} },
  { id: "pdj",        slug: "pdj",        emoji: "☕", title: "", tagline: "", image_url: null, visible: true, ordre: 1, config: {} },
  { id: "checkout",   slug: "checkout",   emoji: "🔑", title: "", tagline: "", image_url: null, visible: true, ordre: 2, config: {} },
  { id: "plage",      slug: "plage",      emoji: "🏖️", title: "", tagline: "", image_url: null, visible: true, ordre: 3, config: {} },
  { id: "menu",       slug: "menu",       emoji: "🍽️", title: "", tagline: "", image_url: null, visible: true, ordre: 4, config: {} },
  { id: "curiosites", slug: "curiosites", emoji: "🎒", title: "", tagline: "", image_url: null, visible: true, ordre: 5, config: {} },
  { id: "byca",       slug: "byca",       emoji: "🌿", title: "", tagline: "", image_url: null, visible: true, ordre: 6, config: {} },
  { id: "bar",        slug: "bar",        emoji: "🍹", title: "", tagline: "", image_url: null, visible: true, ordre: 7, config: {} },
];

/* 🔑 CE QUI SE LIT SANS TOUCHER, dans cet ordre. Le petit-déjeuner donne
 * l'horaire DU JOUR (semaine ou week-end) : c'est celui qu'on cherche. */
const ESSENTIEL: Record<string, (tile: DbTile, lang: Lang) => Essentiel> = {
  pdj: (tile, lang) => {
    const we = [0, 6].includes(new Date().getDay());
    return {
      valeur: cfgVal(tile.config, lang, "pdj", we ? "weekend" : "semaine") ?? "",
      note: we ? T[lang].rows.weekend : T[lang].rows.weekdays,
    };
  },
  checkout: (tile, lang) => ({ valeur: tileTagline(tile, lang) || (cfgVal(tile.config, lang, "checkout", "standard") ?? "") }),
  reception: (tile, lang) => ({ valeur: tileTagline(tile, lang) }),
};

const TEXTES: Record<Lang, TextesPortail> = {
  fr: { ...T.fr, voirPage: T.fr.viewPage, bookUrl: lienReservation("corniche", "fr") },
  en: { ...T.en, voirPage: T.en.viewPage, bookUrl: lienReservation("corniche", "en") },
};

export default function WifiPage() {
  return (
    <Portail
      hotelId={HOTEL_ID}
      nom="Best Western Plus La Corniche"
      etoiles={4}
      textes={TEXTES}
      defaut={DEFAULT_TILES}
      degrades={FALLBACK_GRADIENTS}
      hrefs={HREFS}
      titre={tileTitle}
      accroche={tileTagline}
      contenu={renderContent}
      essentiel={ESSENTIEL}
      contact={CONTACT}
      autour={AUTOUR_CORNICHE}
      pied={
        <div className="flex justify-center gap-2 pt-1">
          <a href="https://www.instagram.com/hotels_toulon_mer/" target="_blank" rel="noopener noreferrer" aria-label="Instagram"
            className="flex size-11 items-center justify-center rounded-full text-slate-500 transition hover:bg-white hover:text-navy"><Instagram size={19} aria-hidden /></a>
          <a href="https://www.facebook.com/hotelstbm" target="_blank" rel="noopener noreferrer" aria-label="Facebook"
            className="flex size-11 items-center justify-center rounded-full text-slate-500 transition hover:bg-white hover:text-navy"><Facebook size={19} aria-hidden /></a>
        </div>
      }
    />
  );
}
