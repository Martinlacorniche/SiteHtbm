"use client";

// LE MENU DU JOUR DE LA CORNICHE (Martin, 01/01/2027 : « cette page aussi elle a vieilli »).
//
// 🔑 LES PRIX D'ABORD, PUIS ON COMPOSE AU DOIGT. On touche une base, un accompagnement : ils volent dans l'assiette,
// le total suit, et la commande part par mail à la réception, avec la chambre et l'heure.
// Le jour même et avant 19 h ; après, le bouton appelle. C'est la route `/api/menu-commande` qui tranche.
//
// ⛔ UNE LECTURE RATÉE SE DIT. Elle affichait « Aucun menu publié » : le client croyait la cuisine fermée.

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Check, Phone, Plus, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { ETABLISSEMENTS } from "@/lib/site";
import { jourParis } from "@/lib/jourParis";
import { commandeOuverte, HEURES_REPAS, HOTEL_CORNICHE as HOTEL_ID, manque, nombre, prixRepas, REPAS_MAX, type Categorie, type Repas } from "@/lib/menuCorniche";
import { Assiette, AlimentVolant, dessinDe } from "@/components/portail/Assiette";
import { Feuille } from "@/components/portail/Portail";
import { Carte, PiedSousPage, SousPage, useLangPortail } from "@/components/portail/SousPage";

const CONTACT = ETABLISSEMENTS.find((e) => e.hotel === "corniche")!;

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
    note: "À commander avant 19 h, pour ce soir.",
    clos: "Les commandes du soir sont closes depuis 19 h. Appelez la réception.",
    composer: "Composez votre assiette",
    manqueBase: "Choisissez une base",
    manqueGarniture: "Choisissez un accompagnement",
    commander: "Commander",
    commande: "Votre commande",
    autre: "Ajouter un repas",
    retirer: "Retirer",
    heure: "À quelle heure ?",
    chambre: "Chambre",
    votreNom: "Nom",
    remarque: "Allergie, remarque",
    envoyer: "Envoyer la commande",
    envoi: "Envoi…",
    fermer: "Fermer",
    envoyee: "Commande envoyée",
    envoyeeTexte: (h: string, c: string) => `La réception l’a reçue, pour ${h}, chambre ${c}.`,
    ok: "OK",
    erreurs: {
      nom: "Il manque votre nom.", chambre: "Ce numéro de chambre n’existe pas.", horaire: "Choisissez une heure.",
      heure: "Les commandes sont closes depuis 19 h. Appelez la réception.",
      jour: "Ce menu n’est plus celui du jour. Rechargez la page.",
      plat: "Un plat vient d’être retiré du menu. Rechargez la page.",
      trop: "Trop de commandes pour cette chambre. Appelez la réception.",
      panne: "La commande n’est pas partie. Réessayez, ou appelez la réception.",
    } as Record<string, string>,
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
    note: "Order before 7 pm, for tonight.",
    clos: "Orders for tonight closed at 7 pm. Please call the front desk.",
    composer: "Build your plate",
    manqueBase: "Choose a base",
    manqueGarniture: "Choose a topping",
    commander: "Order",
    commande: "Your order",
    autre: "Add a meal",
    retirer: "Remove",
    heure: "What time?",
    chambre: "Room",
    votreNom: "Name",
    remarque: "Allergies, notes",
    envoyer: "Send the order",
    envoi: "Sending…",
    fermer: "Close",
    envoyee: "Order sent",
    envoyeeTexte: (h: string, c: string) => `The front desk has it, for ${h}, room ${c}.`,
    ok: "OK",
    erreurs: {
      nom: "Please enter your name.", chambre: "This room number does not exist.", horaire: "Choose a time.",
      heure: "Orders closed at 7 pm. Please call the front desk.",
      jour: "This menu is no longer today’s. Reload the page.",
      plat: "A dish has just been taken off the menu. Reload the page.",
      trop: "Too many orders for this room. Please call the front desk.",
      panne: "The order was not sent. Try again, or call the front desk.",
    } as Record<string, string>,
    appeler: "Call",
    appelerLong: "Call the front desk",
    cta_title: "Tempted?",
    cta_desc: "Come to the front desk, we’ll handle the rest.",
    cta_home: "Back to home",
    dateLocale: "en-GB",
  },
} as const;

type Vol = { cle: number; dessin: ReturnType<typeof dessinDe>; x: number; y: number; dx: number; dy: number };

export default function MenuPage() {
  const [lang, setLang] = useLangPortail();
  const t = T[lang];
  /* ⚠️ La date se lit APRÈS le montage : la page est pré-rendue. */
  const [jour, setJour] = useState<Date | null>(null);
  const [etat, setEtat] = useState<"charge" | "pret" | "panne">("charge");
  const [items, setItems] = useState<MenuItem[]>([]);
  const [prix, setPrix] = useState<Prix>({ plat: null, dessert: null, menu: null });
  const [telephone, setTelephone] = useState(CONTACT.telephone);
  const [choix, setChoix] = useState<Repas>({});
  const [panier, setPanier] = useState<Repas[]>([]);
  const [feuille, setFeuille] = useState<"non" | "commande" | "envoyee">("non");
  const [ouvert, setOuvert] = useState(true);
  const [fiche, setFiche] = useState({ heure: "", chambre: "", nom: "", note: "", site: "" });
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [vol, setVol] = useState<Vol | null>(null);
  const assiette = useRef<HTMLDivElement | null>(null);
  const jourLu = useRef("");
  const envoi = useRef("");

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
    jourLu.current = jourParis();
    setOuvert(commandeOuverte());
    const horloge = setInterval(() => setOuvert(commandeOuverte()), 30_000);
    void lire();
    return () => clearInterval(horloge);
  }, [lire]);

  const de = (c: Categorie) => items.filter((i) => i.categorie === c);
  const bases = de("base"), garnitures = de("garniture"), desserts = de("dessert");
  const nom = (i: MenuItem) => (lang === "en" && i.nom_en) || i.nom;
  const montant = (n: number) => {
    const s = n.toLocaleString(t.dateLocale, { minimumFractionDigits: n % 1 ? 2 : 0 });
    return lang === "en" ? `€${s}` : `${s} €`;
  };

  const un = (id?: string) => items.find((i) => i.id === id);
  const dessin = (i?: MenuItem) => (i ? dessinDe(i.nom, i.categorie === "base") : null);
  const heureDite = (h: string) => lang === "en"
    ? `${Number(h.slice(0, 2)) - 12}:${h.slice(3)} pm` : h.replace(":", " h ").replace(" h 00", " h");

  /* Retoucher son choix l'enlève : on peut ne vouloir qu'un dessert. */
  const choisir = (i: MenuItem, bouton: HTMLElement) => {
    const retire = choix[i.categorie] === i.id;
    setChoix((c) => ({ ...c, [i.categorie]: retire ? undefined : i.id }));
    if (retire || i.categorie === "dessert" || !assiette.current) { setVol(null); return; }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const de = bouton.getBoundingClientRect(), a = assiette.current.getBoundingClientRect();
    setVol({ cle: Date.now(), dessin: dessin(i)!, x: a.x, y: a.y, dx: de.right - 32 - (a.x + a.width / 2), dy: de.y + de.height / 2 - (a.y + a.height / 2) });
  };
  const tarifsLus = { plat: nombre(prix.plat), dessert: nombre(prix.dessert), menu: nombre(prix.menu) };
  const p = tarifsLus;
  const ilYA = { base: bases.length > 0, garniture: garnitures.length > 0, dessert: desserts.length > 0 };
  const reste = manque(choix, ilYA);
  const pris = [un(choix.base), un(choix.garniture), un(choix.dessert)].filter((i): i is MenuItem => !!i);
  const avecPlat = !!(choix.base || choix.garniture), avecDessert = !!choix.dessert;
  const repas = reste === null ? [...panier, choix] : panier;
  const prixDe = repas.map((r) => prixRepas(r, p));
  const total = repas.length > 0 && prixDe.every((x) => x !== null) ? prixDe.reduce<number>((s, x) => s + x!, 0) : null;
  const pretACommander = repas.length > 0 && (reste === null || reste === "rien");
  const enVol = vol ? { base: vol.dessin === dessin(un(choix.base)), garniture: vol.dessin === dessin(un(choix.garniture)) } : null;

  const fermer = useCallback(() => setFeuille("non"), []);
  const commander = () => { setErreur(null); envoi.current = crypto.randomUUID(); setFeuille("commande"); };
  const ajouter = () => { if (reste === null) { setPanier((l) => [...l, choix]); setChoix({}); } setFeuille("non"); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const retirer = (n: number) => {
    if (n < panier.length) setPanier((l) => l.filter((_, i) => i !== n)); else setChoix({});
    if (repas.length === 1) setFeuille("non");
  };
  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (enCours) return;
    if (!fiche.heure) { setErreur("horaire"); return; }
    setEnCours(true); setErreur(null);
    try {
      const r = await fetch("/api/menu-commande", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...fiche, jour: jourLu.current, id: envoi.current, repas }) });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.ok) { setPanier([]); setChoix({}); setFeuille("envoyee"); } else setErreur(t.erreurs[d.erreur] ? d.erreur : "panne");
    } catch { setErreur("panne"); }
    setEnCours(false);
  };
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
            <button key={i.id} type="button" aria-pressed={oui} onClick={(e) => choisir(i, e.currentTarget)}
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
            <p className={`px-3 text-center text-[14px] text-slate-600 ${tarifs.length > 0 ? "mt-4" : ""}`}>{ouvert ? t.note : t.clos}</p>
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

      {/* ── L'ASSIETTE ET LA COMMANDE ── toujours là : rien ne bouge quand on choisit. */}
      {etat === "pret" && items.length > 0 && (
        <>
          <div className="h-24" aria-hidden />
          <div className="fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="mx-auto flex h-[84px] max-w-2xl items-center gap-3 rounded-3xl bg-navy-deep pl-3 pr-3 text-white shadow-[0_12px_32px_-8px_rgba(1,58,92,0.55)]">
              <div ref={assiette} className="-mt-9 size-[92px] shrink-0 drop-shadow-[0_6px_10px_rgba(0,0,0,0.3)]">
                <Assiette base={enVol?.base ? null : dessin(un(choix.base))} garniture={enVol?.garniture ? null : dessin(un(choix.garniture))} />
              </div>
              <div className="min-w-0 flex-1" aria-live="polite">
                {total !== null && <p className="text-[20px] font-semibold leading-tight tabular-nums">{montant(total)}</p>}
                <p className="line-clamp-2 text-[13.5px] leading-snug text-white/85">
                  {reste === "base" ? t.manqueBase : reste === "garniture" ? t.manqueGarniture
                    : pris.length > 0 ? pris.map(nom).join(", ") : panier.length > 0 ? t.commande : t.composer}
                </p>
              </div>
              {ouvert ? (
                pretACommander && <button type="button" onClick={commander}
                  className="min-h-12 shrink-0 rounded-full bg-white px-5 text-[15px] font-semibold text-navy transition active:scale-[0.97]">{t.commander}</button>
              ) : (
                <a href={tel} aria-label={t.appelerLong} className="flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-white px-5 text-[15px] font-semibold text-navy transition hover:text-navy active:scale-[0.97]">
                  <Phone size={17} aria-hidden /> {t.appeler}
                </a>
              )}
            </div>
          </div>
          {vol && (
            <div key={vol.cle} aria-hidden onAnimationEnd={(e) => { if (e.target === e.currentTarget) setVol(null); }}
              className="assiette-vol pointer-events-none fixed z-30 size-[92px]"
              style={{ left: vol.x, top: vol.y, "--dx": `${vol.dx}px`, "--dy": `${vol.dy}px` } as React.CSSProperties}>
              <div className="assiette-arc size-full"><AlimentVolant dessin={vol.dessin} /></div>
            </div>
          )}
        </>
      )}

      <AnimatePresence>
        {feuille === "commande" && (
          <Feuille key="commande" titre={t.commande} accroche="" fermer={t.fermer} image={null} cadrage={{}} onFermer={fermer}>
            <form onSubmit={envoyer} noValidate>
              {repas.map((r, n) => (
                <div key={n} className="flex items-center gap-3 border-t border-slate-100 py-2 first:border-t-0">
                  <p className="min-w-0 flex-1 text-[16px] font-medium leading-snug text-slate-800">{[un(r.base), un(r.garniture), un(r.dessert)].filter((i): i is MenuItem => !!i).map(nom).join(", ")}</p>
                  {prixDe[n] !== null && <span className="text-[16px] font-semibold tabular-nums text-navy-deep">{montant(prixDe[n]!)}</span>}
                  <button type="button" onClick={() => retirer(n)} aria-label={t.retirer} className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100"><X size={17} aria-hidden /></button>
                </div>
              ))}
              {repas.length < REPAS_MAX && (
                <button type="button" onClick={ajouter} className="-ml-2 flex min-h-11 items-center gap-1.5 rounded-full px-2 text-[15px] font-semibold text-navy"><Plus size={17} aria-hidden /> {t.autre}</button>
              )}

              <p id="menu-heure" className="mb-2 mt-4 text-[15px] font-semibold text-navy-deep">{t.heure}</p>
              <div role="group" aria-labelledby="menu-heure" className="grid grid-cols-3 gap-2">
                {HEURES_REPAS.map((h) => (
                  <button key={h} type="button" aria-pressed={fiche.heure === h} onClick={() => { setFiche((f) => ({ ...f, heure: h })); setErreur(null); }}
                    className={`min-h-12 rounded-2xl text-[16px] font-semibold tabular-nums transition-colors ${fiche.heure === h ? "bg-navy text-white" : "bg-slate-100 text-slate-800"}`}>{heureDite(h)}</button>
                ))}
              </div>

              <div className="mt-4 grid grid-cols-[6.5rem_1fr] gap-2">
                {([["chambre", t.chambre, "numeric", 4], ["nom", t.votreNom, "text", 80]] as const).map(([k, l, mode, max]) => (
                  <label key={k} className="block text-[14px] text-slate-600">{l}
                    <input value={fiche[k]} maxLength={max} inputMode={mode} autoComplete={k === "nom" ? "family-name" : "off"} required
                      onChange={(e) => { setFiche((f) => ({ ...f, [k]: e.target.value })); setErreur(null); }}
                      className="mt-1 block h-12 w-full rounded-2xl bg-slate-100 px-4 text-[17px] font-medium text-slate-900 outline-none focus:ring-2 focus:ring-navy" />
                  </label>
                ))}
                <label className="col-span-2 block text-[14px] text-slate-600">{t.remarque}
                  <input value={fiche.note} maxLength={300} onChange={(e) => setFiche((f) => ({ ...f, note: e.target.value }))}
                    className="mt-1 block h-12 w-full rounded-2xl bg-slate-100 px-4 text-[17px] text-slate-900 outline-none focus:ring-2 focus:ring-navy" />
                </label>
              </div>
              <input value={fiche.site} onChange={(e) => setFiche((f) => ({ ...f, site: e.target.value }))} name="site" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] size-px" />

              {erreur && <p role="alert" className="mt-4 text-[15px] font-medium text-red-700">{t.erreurs[erreur]}</p>}
              <button type="submit" disabled={enCours}
                className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-navy px-6 text-[16px] font-semibold text-white transition hover:bg-navy-deep active:scale-[0.98] disabled:opacity-60">
                {enCours ? t.envoi : <>{t.envoyer}{total !== null && <span className="tabular-nums">{montant(total)}</span>}</>}
              </button>
              {erreur && ["panne", "heure", "trop"].includes(erreur) && (
                <a href={tel} className="mt-2.5 flex min-h-12 items-center justify-center gap-2 rounded-full bg-navy/[0.09] px-6 text-[15px] font-semibold text-navy"><Phone size={17} aria-hidden /> {t.appelerLong}</a>
              )}
            </form>
          </Feuille>
        )}
        {feuille === "envoyee" && (
          <Feuille key="envoyee" titre={t.envoyee} accroche="" fermer={t.fermer} image={null} cadrage={{}} onFermer={fermer}>
            <p role="status" className="text-[16px] leading-relaxed text-slate-700">{t.envoyeeTexte(heureDite(fiche.heure), fiche.chambre)}</p>
            <button type="button" onClick={fermer} className="mt-5 min-h-12 w-full rounded-full bg-navy text-[15px] font-semibold text-white">{t.ok}</button>
          </Feuille>
        )}
      </AnimatePresence>
    </SousPage>
  );
}
