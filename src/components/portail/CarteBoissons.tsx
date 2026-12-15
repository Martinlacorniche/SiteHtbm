"use client";

// LA CARTE DES BOISSONS — le bar de La Corniche et le rooftop des Voiles.
//
// 🔑 UNE SEULE CARTE, DEUX FAÇONS DE DIRE LE PRIX. Les deux pages étaient deux
// copies : mêmes tables (`wifi_bar`, la tuile pour l'ordre et les prix de
// catégorie), même rendu. Seul le prix change de place — à la ligne au bar,
// en tête de catégorie au rooftop (formule à prix unique).

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { Carte, PiedSousPage, SousPage, useLangPortail } from "@/components/portail/SousPage";
import type { Lang } from "@/components/portail/Portail";

type BarItem = {
  id: string; categorie: string;
  nom: string; nom_en: string | null;
  description: string | null; description_en: string | null;
  prix: string; actif: boolean; ordre: number; quantite: number | null; local: boolean;
};

export type TextesCarte = {
  back: string; hotel: string; title: string; subtitle: string; empty: string;
  cta_title: string; cta_desc: string; cta_home: string; local: string;
};

const euros = (brut: string) => (brut.includes("€") ? brut : `${brut.trim()} €`);

export function CarteBoissons({ hotelId, slug, retour, textes, prix }: {
  hotelId: string;
  /** La tuile qui porte l'ordre, les traductions et les prix des catégories. */
  slug: string;
  retour: string;
  textes: Record<Lang, TextesCarte>;
  /** `ligne` : chaque article porte son prix (celui de sa catégorie en repli).
   *  `categorie` : un prix par catégorie, en tête ; et les catégories « hors
   *  carte » (vendables au POS, absentes d'ici) sont retirées. */
  prix: "ligne" | "categorie";
}) {
  const reduced = useReducedMotion();
  const [lang, setLang] = useLangPortail();
  const [items, setItems] = useState<BarItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [catEn, setCatEn] = useState<Record<string, string>>({});
  const [catPrix, setCatPrix] = useState<Record<string, string>>({});
  const [active, setActive] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const t = textes[lang];

  useEffect(() => {
    Promise.all([
      supabase.from("wifi_bar").select("*").eq("hotel_id", hotelId).eq("actif", true).order("ordre"),
      supabase.from("wifi_tiles").select("config").eq("slug", slug).eq("hotel_id", hotelId).single(),
    ]).then(([{ data: barData }, { data: tileData }]) => {
      if (barData) {
        setItems(barData);
        const dbCats = [...new Set(barData.map((i: BarItem) => i.categorie))];
        let orderedCats = dbCats;
        if (tileData?.config?.categories_ordre) {
          const saved = tileData.config.categories_ordre as string[];
          orderedCats = [...new Set([...saved, ...dbCats])].filter((c) => dbCats.includes(c));
        }
        // Deux masquages, et ils ne veulent PAS dire la même chose :
        //   • categories_masquees   → retirée PARTOUT, POS de l'équipe compris.
        //   • categories_hors_carte → vendable au POS, absente de cette carte.
        // La seconde existe parce que `wifi_bar.actif` et `categories_masquees`
        // pilotent les deux à la fois : sans elle, cacher une bouteille au client
        // la retirerait aussi de la caisse du rooftop.
        const hidden = new Set([
          ...((tileData?.config?.categories_masquees ?? []) as string[]),
          ...(prix === "categorie" ? ((tileData?.config?.categories_hors_carte ?? []) as string[]) : []),
        ]);
        orderedCats = orderedCats.filter((c) => !hidden.has(c));
        setCategories(orderedCats);
        if (orderedCats.length > 0) setActive(orderedCats[0]);
      }
      if (tileData?.config?.en?.categories) {
        setCatEn(tileData.config.en.categories as Record<string, string>);
      }
      /* Le prix de la CATÉGORIE, en repli de celui de l'article.
       *
       * Les deux existent : l'article porte le sien quand il se distingue (un
       * vin au verre et à la bouteille), sinon il suit sa catégorie. La page
       * ne lisait que l'article — d'où « Azuria - Limo » affiché avec un prix
       * VIDE au client, parce que personne n'avait rempli cette ligne. */
      if (tileData?.config?.categories_prix) {
        setCatPrix(tileData.config.categories_prix as Record<string, string>);
      }
      setLoading(false);
    });
  }, [hotelId, slug, prix]);

  const displayCat = (cat: string) => (lang === "en" && catEn[cat]) || cat;
  const displayNom = (i: BarItem) => (lang === "en" && i.nom_en) || i.nom;
  const displayDesc = (i: BarItem) => (lang === "en" && i.description_en) || i.description;
  const catItems = items.filter((i) => i.categorie === active);
  const prixActif = (catPrix[active] ?? "").trim();

  return (
    <SousPage retour={retour} retourTexte={t.back} hotel={t.hotel} titre={t.title} sousTitre={t.subtitle} lang={lang} onLang={setLang}>
      {loading ? (
        <Carte>
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex h-[58px] items-center border-t border-slate-100 px-5 first:border-t-0">
              <span className="h-3.5 w-36 animate-pulse rounded bg-slate-100" />
            </div>
          ))}
        </Carte>
      ) : categories.length === 0 ? (
        <Carte className="p-7 text-center">
          <p className="text-[15px] text-slate-600">{t.empty}</p>
        </Carte>
      ) : (
        <Carte>
          {/* Les catégories défilent sur une ligne : la liste ne saute plus de
              hauteur selon le nombre de pastilles. */}
          <div className="flex gap-2 overflow-x-auto px-4 pb-3 pt-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex-wrap">
            {categories.map((cat) => (
              <button key={cat} type="button" onClick={() => setActive(cat)} aria-pressed={active === cat}
                className={`h-10 shrink-0 rounded-full px-4 text-[13px] font-semibold transition-colors ${
                  active === cat ? "bg-navy text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}>
                {displayCat(cat)}
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={active}
              initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}>
              {prix === "categorie" && prixActif && (
                <div className="flex items-baseline justify-between gap-3 border-t border-slate-100 bg-gold/[0.08] px-5 py-3.5">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-ink">{displayCat(active)}</span>
                  <span className="text-[17px] font-semibold tabular-nums text-slate-900">{euros(prixActif)}</span>
                </div>
              )}
              <ul>
                {catItems.map((item) => {
                  const desc = displayDesc(item);
                  const brut = (item.prix ?? "").trim() || (catPrix[item.categorie] ?? "").trim();
                  return (
                    <li key={item.id} className="flex items-start justify-between gap-4 border-t border-slate-100 px-5 py-3.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-[15px] font-medium text-slate-900">{displayNom(item)}</span>
                          {item.local && (
                            <span className="shrink-0 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700">
                              🌿 {t.local}
                            </span>
                          )}
                        </div>
                        {(desc || item.quantite != null) && (
                          <p className="mt-0.5 text-[13px] leading-snug text-slate-500">
                            {desc}
                            {desc && item.quantite != null && " · "}
                            {item.quantite != null && <span>{item.quantite} cl</span>}
                          </p>
                        )}
                      </div>
                      {/* Sans prix nulle part, on n'affiche RIEN plutôt qu'un « € »
                          orphelin : un tarif vide inquiète plus qu'il n'informe. */}
                      {prix === "ligne" && brut && (
                        <span className="shrink-0 text-[15px] font-semibold tabular-nums text-slate-900">{euros(brut)}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </motion.div>
          </AnimatePresence>
        </Carte>
      )}

      {!loading && categories.length > 0 && (
        <PiedSousPage titre={t.cta_title} texte={t.cta_desc} lien={t.cta_home} retour={retour} />
      )}
    </SousPage>
  );
}
