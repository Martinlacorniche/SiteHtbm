"use client";

// LE MENU DU JOUR DE LA CORNICHE (Martin, 01/01/2027 : « cette page aussi elle a vieilli »).
//
// 🔑 LES PRIX D'ABORD, PUIS ON COMPOSE AU DOIGT. Ils étaient tout en bas, et l'assiette dessinée montrait qu'il
// fallait choisir sans laisser choisir. Ici on touche une base, un accompagnement, un dessert : le total suit en
// bas de l'écran, avec le bouton qui appelle la réception. Rien ne s'envoie : la commande se passe de vive voix.
//
// ⛔ UNE LECTURE RATÉE SE DIT. Elle affichait « Aucun menu publié » : le client croyait la cuisine fermée.

import React, { useCallback, useEffect, useState } from "react";
import { Check, Phone } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { ETABLISSEMENTS } from "@/lib/site";
import { Carte, PiedSousPage, SousPage, useLangPortail } from "@/components/portail/SousPage";

const HOTEL_ID = "f9d59e56-9a2f-433e-bcf4-f9753f105f32";
const CONTACT = ETABLISSEMENTS.find((e) => e.hotel === "corniche")!;

type Categorie = "base" | "garniture" | "dessert";
type MenuItem = { id: string; categorie: Categorie; nom: string; nom_en: string | null };
type Prix = { plat: string | null; dessert: string | null; menu: string | null };

const T = {
  fr: {
    back: "Retour",
    hotel: "Best Western Plus La Corniche",
    title: "Menu du jour",
    empty: "Pas de menu aujourd’hui.",
    panne: "Le menu ne s’affiche pas",
    panneTexte: "Réessayez, ou appelez la réception : elle vous le lira.",
    retry: "Réessayer",
    plat: "Plat",
    dessert: "Dessert",
    menu: "Plat + dessert",
    base: "La base",
    garniture: "L’accompagnement",
    platSeul: "Le plat",
    desserts: "Le dessert",
    note: "À commander avant 19 h à la réception.",
    appeler: "Appeler",
    appelerLong: "Appeler la réception",
    cta_title: "Ça vous dit ?",
    cta_desc: "Passez à la réception, on s’occupe du reste.",
    cta_home: "Retour à l’accueil",
    dateLocale: "fr-FR",
  },
  en: {
    back: "Back",
    hotel: "Best Western Plus La Corniche",
    title: "Today’s menu",
    empty: "No menu today.",
    panne: "The menu won’t load",
    panneTexte: "Try again, or call the front desk and we’ll read it to you.",
    retry: "Try again",
    plat: "Main",
    dessert: "Dessert",
    menu: "Main + dessert",
    base: "The base",
    garniture: "The topping",
    platSeul: "The main",
    desserts: "The dessert",
    note: "Order before 7 pm at the front desk.",
    appeler: "Call",
    appelerLong: "Call the front desk",
    cta_title: "Tempted?",
    cta_desc: "Come to the front desk, we’ll handle the rest.",
    cta_home: "Back to home",
    dateLocale: "en-GB",
  },
} as const;

const nombre = (p: string | null) => {
  const n = Number(String(p ?? "").replace("€", "").replace(",", ".").trim());
  return p && Number.isFinite(n) && n > 0 ? n : null;
};

export default function MenuPage() {
  const [lang, setLang] = useLangPortail();
  const t = T[lang];
  /* ⚠️ La date se lit APRÈS le montage : la page est pré-rendue. */
  const [jour, setJour] = useState<Date | null>(null);
  const [etat, setEtat] = useState<"charge" | "pret" | "panne">("charge");
  const [items, setItems] = useState<MenuItem[]>([]);
  const [prix, setPrix] = useState<Prix>({ plat: null, dessert: null, menu: null });
  const [telephone, setTelephone] = useState(CONTACT.telephone);
  const [choix, setChoix] = useState<Partial<Record<Categorie, string>>>({});

  const lire = useCallback(async () => {
    try {
      const [menu, tuiles] = await Promise.all([
        supabase.from("wifi_menu").select("id, categorie, nom, nom_en").eq("hotel_id", HOTEL_ID).eq("actif", true).order("ordre").order("nom"),
        supabase.from("wifi_tiles").select("slug, config").eq("hotel_id", HOTEL_ID).in("slug", ["menu", "urgences"]),
      ]);
      if (menu.error) throw menu.error;
      setItems((menu.data ?? []) as MenuItem[]);
      const de = (slug: string) => tuiles.data?.find((x) => x.slug === slug)?.config;
      const m = de("menu");
      setPrix({ plat: m?.prix_plat ?? null, dessert: m?.prix_dessert ?? null, menu: m?.prix_menu ?? null });
      setTelephone(String(de("urgences")?.telephone ?? "").trim() || CONTACT.telephone);
      setEtat("pret");
    } catch {
      setEtat("panne");
    }
  }, []);

  useEffect(() => {
    setJour(new Date());
    void lire();
  }, [lire]);

  const de = (c: Categorie) => items.filter((i) => i.categorie === c);
  const bases = de("base"), garnitures = de("garniture"), desserts = de("dessert");
  const nom = (i: MenuItem) => (lang === "en" && i.nom_en) || i.nom;
  const montant = (n: number) => {
    const s = n.toLocaleString(t.dateLocale, { minimumFractionDigits: n % 1 ? 2 : 0 });
    return lang === "en" ? `€${s}` : `${s} €`;
  };

  /* Retoucher son choix l'enlève : on peut ne vouloir qu'un dessert. */
  const choisir = (i: MenuItem) => setChoix((c) => ({ ...c, [i.categorie]: c[i.categorie] === i.id ? undefined : i.id }));
  const pris = [...bases, ...garnitures, ...desserts].filter((i) => choix[i.categorie] === i.id);
  const avecPlat = pris.some((i) => i.categorie !== "dessert");
  const avecDessert = pris.some((i) => i.categorie === "dessert");
  const p = { plat: nombre(prix.plat), dessert: nombre(prix.dessert), menu: nombre(prix.menu) };
  const total = avecPlat && avecDessert ? p.menu ?? (p.plat && p.dessert ? p.plat + p.dessert : null)
    : avecPlat ? p.plat : avecDessert ? p.dessert : null;
  const tel = `tel:${telephone.replace(/[^+\d]/g, "")}`;

  const tarifs = [
    { cle: "plat", nom: t.plat, prix: p.plat, actif: avecPlat && !avecDessert },
    { cle: "dessert", nom: t.dessert, prix: p.dessert, actif: avecDessert && !avecPlat },
    { cle: "menu", nom: t.menu, prix: p.menu, actif: avecPlat && avecDessert },
  ].filter((x) => x.prix !== null);

  const liste = (titre: string, lignes: MenuItem[]) => lignes.length > 0 && (
    <section role="group" aria-label={titre}>
      <h2 className="mb-2.5 px-1 font-serif text-[1.5rem] font-semibold leading-snug text-navy-deep">{titre}</h2>
      <Carte>
        {lignes.map((i) => {
          const oui = choix[i.categorie] === i.id;
          return (
            <button key={i.id} type="button" aria-pressed={oui} onClick={() => choisir(i)}
              className={`flex min-h-16 w-full items-center gap-4 border-t border-slate-100 px-5 py-3.5 text-left transition-colors first:border-t-0 ${oui ? "bg-navy/[0.06]" : "active:bg-slate-100 [@media(hover:hover)]:hover:bg-slate-50"}`}>
              <span className={`min-w-0 flex-1 text-[17px] leading-snug ${oui ? "font-semibold text-navy-deep" : "font-medium text-slate-800"}`}>{nom(i)}</span>
              <span aria-hidden className={`flex size-6 shrink-0 items-center justify-center rounded-full transition-colors ${oui ? "bg-navy text-white" : "bg-slate-100 text-transparent"}`}>
                <Check size={14} strokeWidth={3} />
              </span>
            </button>
          );
        })}
      </Carte>
    </section>
  );

  return (
    <SousPage retour="/wifi" retourTexte={t.back} hotel={t.hotel} titre={t.title} large
      sousTitre={jour ? jour.toLocaleDateString(t.dateLocale, { weekday: "long", day: "numeric", month: "long" }) : undefined}
      lang={lang} onLang={setLang}>
      {etat === "charge" ? (
        <>
          <div className="h-[92px] animate-pulse rounded-3xl bg-white ring-1 ring-slate-900/[0.06]" />
          <div className="mt-10 h-32 animate-pulse rounded-3xl bg-white ring-1 ring-slate-900/[0.06]" />
          <div className="mt-10 h-64 animate-pulse rounded-3xl bg-white ring-1 ring-slate-900/[0.06]" />
        </>
      ) : etat === "panne" ? (
        <Carte className="p-7 text-center">
          <div role="alert">
            <p className="text-[18px] font-semibold text-navy-deep">{t.panne}</p>
            <p className="mt-1.5 text-[15px] text-slate-600">{t.panneTexte}</p>
          </div>
          <div className="mx-auto mt-5 flex max-w-sm flex-col gap-2.5">
            <button type="button" onClick={() => { setEtat("charge"); void lire(); }}
              className="min-h-12 rounded-full bg-navy px-6 text-[15px] font-semibold text-white transition hover:bg-navy-deep active:scale-[0.98]">{t.retry}</button>
            <a href={tel} className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-navy/[0.09] px-6 text-[15px] font-semibold text-navy transition hover:bg-navy/[0.14] active:scale-[0.98]">
              <Phone size={17} aria-hidden /> {t.appelerLong}
            </a>
          </div>
        </Carte>
      ) : items.length === 0 ? (
        <Carte className="p-7 text-center"><p className="text-[16px] text-slate-600">{t.empty}</p></Carte>
      ) : (
        <>
          <Carte className="px-2 py-5">
            {tarifs.length > 0 && (
              <div className="flex">
                {tarifs.map((x) => (
                  <div key={x.cle} className="flex-1 px-1 text-center">
                    <p className="text-[26px] font-semibold leading-none tabular-nums text-navy-deep">{montant(x.prix!)}</p>
                    <p className={`mt-2 text-[13px] leading-tight ${x.actif ? "font-semibold text-navy" : "text-slate-600"}`}>{x.nom}</p>
                  </div>
                ))}
              </div>
            )}
            <p className={`px-3 text-center text-[14px] text-slate-600 ${tarifs.length > 0 ? "mt-4" : ""}`}>{t.note}</p>
          </Carte>

          <div className="mt-4 grid gap-7 md:grid-cols-2 md:items-start md:gap-x-5">
            <div className="flex flex-col gap-7">
              {liste(garnitures.length > 0 ? t.base : t.platSeul, bases)}
              <div className="hidden md:block">{liste(t.desserts, desserts)}</div>
            </div>
            {liste(bases.length > 0 ? t.garniture : t.platSeul, garnitures)}
            <div className="md:hidden">{liste(t.desserts, desserts)}</div>
          </div>
        </>
      )}

      {etat === "pret" && <PiedSousPage titre={t.cta_title} texte={t.cta_desc} lien={t.cta_home} retour="/wifi" />}

      {/* La place de la barre, toujours réservée : rien ne bouge quand elle arrive. */}
      <div className="h-20" aria-hidden />
      <div inert={pris.length === 0}
        className={`fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition duration-200 ease-out motion-reduce:transition-none ${pris.length > 0 ? "translate-y-0 opacity-100" : "translate-y-full opacity-0"}`}>
        <div className="mx-auto flex max-w-2xl items-center gap-3 rounded-3xl bg-navy-deep py-3 pl-5 pr-3 text-white shadow-[0_12px_32px_-8px_rgba(1,58,92,0.55)]">
          <div className="min-w-0 flex-1" aria-live="polite">
            {total !== null && <p className="text-[20px] font-semibold leading-tight tabular-nums">{montant(total)}</p>}
            <p className="line-clamp-2 text-[13.5px] leading-snug text-white/85">{pris.map(nom).join(", ")}</p>
          </div>
          <a href={tel} aria-label={t.appelerLong}
            className="flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-white px-5 text-[15px] font-semibold text-navy transition hover:text-navy active:scale-[0.97]">
            <Phone size={17} aria-hidden /> {t.appeler}
          </a>
        </div>
      </div>
    </SousPage>
  );
}
