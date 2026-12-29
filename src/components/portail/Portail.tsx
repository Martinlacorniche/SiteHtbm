"use client";

// LA COQUILLE DES DEUX PORTAILS DE CHAMBRE (/wifi et /wifiv).
//
// 🔑 UNE SEULE COQUILLE, DEUX MAISONS. Les deux pages étaient deux copies de
// 600 lignes qui avaient déjà divergé (lien de réservation, bouton des tuiles
// libres, adresses cliquables d'un seul côté). Chaque page ne garde que ce qui
// lui appartient — ses textes, ses contenus, son identifiant — et tout ce qui
// se voit vit ici.
//
// 🔑 L'ESSENTIEL SE LIT SANS TOUCHER. Le travail de cette page est qu'on trouve
// l'heure du petit-déjeuner en dix secondes : elle est écrite en haut, avec le
// check-out et la réception, au lieu d'attendre derrière une photo. Le reste
// (bar, plage, soins…) vient ensuite, en cartes dont le titre est posé SOUS la
// photo — un titre blanc sur une photo claire ne se lisait pas.
//
// ⛔ RIEN NE SE DÉCALE. Le détail d'une tuile s'ouvre dans une feuille (bas
// d'écran sur téléphone, fenêtre sur bureau) : la grille ne bouge plus.
//
// ⚠️ L'HEURE EST LUE APRÈS LE MONTAGE, jamais au rendu : la page est pré-rendue
// par le serveur, et une heure lue au rendu ferait diverger les deux.

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight, ChevronRight, Coffee, ConciergeBell, DoorOpen, Info, KeyRound, Luggage, Mail, Phone, Star, X,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, motion, useDragControls, useReducedMotion } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { momentDe, salutDe, type Moment } from "@/components/portail/Ciel";
import { Jeu } from "@/components/portail/Jeu";
import { IconeMeteo, IconeMer, tempsDe } from "@/components/portail/Meteo";
import { NoelHero, useNoelPortail } from "@/components/portail/NoelPortail";
import { positionDe, zoomDe } from "@/lib/cadragePhoto";
import type { LigneAutour } from "@/components/portail/autour";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type TileConfig = Record<string, any>;

export type DbTile = {
  id: string;
  slug: string;
  emoji: string;
  title: string;
  tagline: string;
  image_url: string | null;
  visible: boolean;
  ordre: number;
  config: TileConfig;
};

export type Lang = "fr" | "en";
export type Meteo = { air: number | null; sea: number | null; code: number | null };

/** Ce qu'une tuile dit en une ligne, dans le bloc du haut. */
export type Essentiel = { valeur: string; note?: string };

export type TextesPortail = {
  location: string;
  urgent: string;
  info: string;
  ok: string;
  book: string;
  bookUrl: string;
  /** Le bouton qui mène à la sous-page d'une tuile. */
  voirPage: string;
};

const ICONES: Record<string, LucideIcon> = {
  pdj: Coffee, checkin: KeyRound, checkout: DoorOpen, reception: ConciergeBell, urgences: Phone,
};

const COMMUN: Record<Lang, { fermer: string; jeu: string; etoiles: string; air: string; mer: string; appeler: string; ecrire: string; autour: string }> = {
  fr: { fermer: "Fermer", jeu: "Le jeu de la valise", etoiles: "étoiles", air: "Air", mer: "Mer", appeler: "Appeler", ecrire: "Écrire à l’hôtel", autour: "Autour de vous" },
  en: { fermer: "Close", jeu: "The suitcase game", etoiles: "stars", air: "Air", mer: "Sea", appeler: "Call", ecrire: "Email the hotel", autour: "Around you" },
};

/** Le style d'une photo recadrée. ⚠️ Le zoom tourne autour du POINT CHOISI dans
 *  Wifi client, pas du centre du cadre : sans ça, resserrer sur un détail le
 *  fait aussitôt sortir de la vignette. */
function cadrageDe(tile: DbTile): React.CSSProperties {
  const cfg = (tile.config ?? {}) as Record<string, unknown>;
  const pos = positionDe(cfg.cadrage);
  const z = zoomDe(cfg.zoom);
  return { objectPosition: pos, transform: z > 1 ? `scale(${z})` : undefined, transformOrigin: pos };
}

export function Portail({
  hotelId, nom, etoiles, textes, defaut, degrades, hrefs, titre, accroche, contenu, essentiel, concept, pied,
  contact, autour, accueil, garder,
}: {
  hotelId: string;
  nom: string;
  etoiles: number;
  textes: Record<Lang, TextesPortail>;
  /** Les tuiles de repli, si la base est vide ou muette. */
  defaut: DbTile[];
  /** Le fond d'une tuile sans photo. */
  degrades: Record<string, string>;
  hrefs: Record<string, string>;
  titre: (tile: DbTile, lang: Lang) => string;
  accroche: (tile: DbTile, lang: Lang) => string;
  contenu: (tile: DbTile, lang: Lang, meteo: Meteo) => React.ReactNode;
  /** Les tuiles du bloc du haut, DANS L'ORDRE d'affichage : slug → sa ligne. */
  essentiel: Record<string, (tile: DbTile, lang: Lang) => Essentiel>;
  /** Une phrase, en bas : comment la maison est tenue. */
  concept?: Record<Lang, string>;
  pied?: React.ReactNode;
  contact: { telephone: string; email: string };
  autour: LigneAutour[];
  /** Le titre et sa ligne, quand ce n'est pas « Bonjour » (la villa). */
  accueil?: Record<Lang, { titre: string; sous: string }>;
  /** Les seules tuiles à montrer (la villa) ; absent = toutes. */
  garder?: string[];
}) {
  const reduced = useReducedMotion();
  const [lang, setLang] = useState<Lang>("fr");
  const [tiles, setTiles] = useState<DbTile[]>([]);
  const [pret, setPret] = useState(false);
  const [annonce, setAnnonce] = useState<DbTile | null>(null);
  const [ouverte, setOuverte] = useState<DbTile | null>(null);
  const [liste, setListe] = useState<LigneAutour | null>(null);
  const [meteo, setMeteo] = useState<Meteo>({ air: null, sea: null, code: null });
  const [moment, setMoment] = useState<Moment>("jour");
  /* ⛔ Rien du jeu ne se charge tant qu'on ne l'ouvre pas. */
  const [jeu, setJeu] = useState(false);
  const noel = useNoelPortail();
  const t = textes[lang];
  const c = COMMUN[lang];

  useEffect(() => {
    const saved = localStorage.getItem("wifi-lang");
    if (saved === "en" || saved === "fr") setLang(saved);
    else if (!navigator.language.toLowerCase().startsWith("fr")) setLang("en");
    setMoment(momentDe(new Date().getHours()));
    fetch("/api/meteo").then((r) => r.json()).then(setMeteo).catch(() => {});

    supabase
      .from("wifi_tiles")
      .select("*")
      .eq("hotel_id", hotelId)
      .eq("visible", true)
      .order("ordre")
      .then(({ data }) => {
        const lignes = (data ?? []) as DbTile[];
        setAnnonce(lignes.find((x) => x.slug === "annonce") ?? null);
        const autres = lignes.filter((x) => x.slug !== "annonce");
        setTiles(autres.length > 0 ? autres : defaut);
        setPret(true);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hotelId]);

  const choisirLangue = (l: Lang) => {
    setLang(l);
    try { localStorage.setItem("wifi-lang", l); } catch { /* navigation privée */ }
  };

  const lignes = Object.keys(essentiel)
    .map((slug) => tiles.find((x) => x.slug === slug))
    .filter((x): x is DbTile => !!x);
  /* Les urgences sont le bouton « Appeler » : le numéro réglé dans NWH.os, s'il y en a un. */
  const cartes = tiles.filter((x) => !essentiel[x.slug] && x.slug !== "urgences" && (!garder || garder.includes(x.slug)));
  const telephone = String(tiles.find((x) => x.slug === "urgences")?.config?.telephone ?? "").trim() || contact.telephone;

  return (
    <div data-portail data-moment={moment} data-noel={noel ? "oui" : undefined}
      className="relative min-h-screen bg-cream font-sans text-slate-900">

      {/* ── EN-TÊTE ── */}
      <header className="portail-hero relative overflow-hidden text-white">
        {noel ? <NoelHero /> : null}
        <div className="relative mx-auto w-full max-w-6xl px-5 pb-16 pt-4 md:px-10 md:pb-24 md:pt-7">
          <div className="flex items-center justify-between gap-3">
            <p className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/80 md:text-[11px] md:tracking-[0.18em]">
              <span className="flex shrink-0 gap-0.5" role="img" aria-label={`${etoiles} ${c.etoiles}`}>
                {Array.from({ length: etoiles }).map((_, i) => <Star key={i} size={11} className="fill-gold" stroke="none" aria-hidden />)}
              </span>
              <span>{nom}</span>
            </p>
            <div role="group" aria-label="Langue / Language" className="flex shrink-0 rounded-full bg-white/10 p-0.5 ring-1 ring-white/20 backdrop-blur">
              {(["fr", "en"] as const).map((l) => (
                <button key={l} type="button" onClick={() => choisirLangue(l)} aria-pressed={lang === l} lang={l}
                  className={`h-10 min-w-11 rounded-full px-3 text-[12px] font-semibold tracking-wider transition-colors ${lang === l ? "bg-white text-navy" : "text-white/80 hover:text-white"}`}>
                  {l.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {/* ⚠️ « BIENVENUE CHEZ VOUS » NE VAUT QUE LE PREMIER JOUR. Un client
              reste trois nuits et ouvre cette page dix fois : « Bonsoir » est
              juste à chaque fois. */}
          <h1 className="mt-9 font-serif text-[2.9rem] font-semibold leading-none tracking-tight md:mt-14 md:text-[4.2rem]">
            {accueil ? accueil[lang].titre : salutDe(moment, lang === "en")}
          </h1>
          <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[14px] text-white/80 md:text-[15px]">
            <span>{accueil ? accueil[lang].sous : t.location}</span>
            {/* La météo, dessinée : la seule donnée vivante de la page, celle
                qu'on regarde pour savoir si on sort. */}
            {meteo.air !== null && (
              <span data-meteo className="inline-flex items-center gap-3 tabular-nums">
                <span className="inline-flex items-center gap-1.5" aria-label={`${c.air} ${Math.round(meteo.air)} °C`}>
                  <IconeMeteo temps={tempsDe(meteo.code)} taille={17} />{Math.round(meteo.air)} °C
                </span>
                {meteo.sea !== null && (
                  <span className="inline-flex items-center gap-1.5" aria-label={`${c.mer} ${Math.round(meteo.sea)} °C`}>
                    <IconeMer taille={17} />{Math.round(meteo.sea)} °C
                  </span>
                )}
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="relative mx-auto -mt-9 grid w-full max-w-6xl gap-6 px-4 pb-12 md:-mt-12 md:px-10 lg:grid-cols-[23rem_1fr] lg:grid-rows-[auto_1fr] lg:gap-x-8">

        {/* ── L'ESSENTIEL ── */}
        <div className="flex flex-col gap-3 lg:col-start-1">
        <section className="overflow-hidden rounded-3xl bg-white shadow-[0_10px_40px_-12px_rgba(1,58,92,0.28)] ring-1 ring-slate-900/5">
          {!pret
            ? Array.from({ length: Object.keys(essentiel).length }).map((_, i) => (
                <div key={i} className="flex h-[68px] items-center gap-3.5 border-t border-slate-100 px-4 first:border-t-0">
                  <span className="size-10 animate-pulse rounded-full bg-slate-100" />
                  <span className="h-3.5 w-28 animate-pulse rounded bg-slate-100" />
                </div>
              ))
            : lignes.map((tile) => {
                const Icone = ICONES[tile.slug] ?? Info;
                const e = essentiel[tile.slug](tile, lang);
                return (
                  <button key={tile.id} type="button" onClick={() => setOuverte(tile)} aria-haspopup="dialog"
                    className="group flex min-h-[68px] w-full items-center gap-3.5 border-t border-slate-100 px-4 py-3 text-left transition-colors first:border-t-0 hover:bg-slate-50 active:bg-slate-100">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-navy/[0.07] text-navy">
                      <Icone size={18} strokeWidth={1.75} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] text-slate-500">{titre(tile, lang)}</span>
                      <span className="block text-[16px] font-semibold leading-snug text-slate-900 tabular-nums">{e.valeur}</span>
                    </span>
                    {e.note && <span className="max-w-[38%] shrink-0 text-right text-[12px] leading-tight text-slate-500">{e.note}</span>}
                    <ChevronRight size={16} className="shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </button>
                );
              })}
        </section>

        {/* ── JOINDRE L'HÔTEL ── le numéro est écrit : il se lit aussi depuis un ordinateur. */}
        <a href={`tel:${telephone.replace(/[^+\d]/g, "")}`}
          className="mt-1 flex min-h-[68px] items-center justify-center gap-3.5 rounded-2xl bg-navy px-5 text-white transition hover:bg-navy-deep hover:text-white active:scale-[0.98]">
          <Phone size={22} strokeWidth={1.75} aria-hidden />
          <span className="text-left">
            <span className="block text-[15px] font-semibold leading-tight">{c.appeler}</span>
            <span className={`block text-[20px] font-semibold leading-tight tabular-nums ${pret ? "" : "opacity-0"}`}>{telephone}</span>
          </span>
        </a>
        <a href={`mailto:${contact.email}`}
          className="flex min-h-14 items-center justify-center gap-3 rounded-2xl bg-navy/[0.09] px-5 text-[17px] font-semibold text-navy transition hover:bg-navy/[0.14] active:scale-[0.98]">
          <Mail size={20} strokeWidth={1.75} aria-hidden /> {c.ecrire}
        </a>
        </div>

        {/* ── LES CARTES ── */}
        <div className="flex flex-col gap-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-[4.5rem]">
        <section className="grid grid-cols-2 content-start gap-3 sm:grid-cols-3 md:gap-4">
          {!pret
            ? Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-900/5">
                  <div className="aspect-[4/3] animate-pulse bg-slate-100" />
                  <div className="h-[62px]" />
                </div>
              ))
            : cartes.map((tile, i) => (
                <motion.button key={tile.id} type="button" onClick={() => setOuverte(tile)} aria-haspopup="dialog"
                  className="group flex flex-col overflow-hidden rounded-2xl bg-white text-left shadow-[0_1px_2px_rgba(1,58,92,0.06)] ring-1 ring-slate-900/[0.06] transition-shadow hover:shadow-[0_12px_28px_-12px_rgba(1,58,92,0.3)]"
                  initial={reduced ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: reduced ? 0 : Math.min(i, 8) * 0.04, ease: [0.23, 1, 0.32, 1] }}
                  whileTap={reduced ? undefined : { scale: 0.98 }}>
                  <span className="relative block aspect-[4/3] w-full overflow-hidden bg-slate-100">
                    {tile.image_url ? (
                      <Image src={tile.image_url} alt="" fill style={cadrageDe(tile)} className="object-cover"
                        loading={i < 2 ? "eager" : "lazy"}
                        sizes="(max-width: 640px) 46vw, (max-width: 1024px) 31vw, 250px" />
                    ) : (
                      <span className="absolute inset-0 flex items-center justify-center text-3xl"
                        style={{ background: degrades[tile.slug] ?? "linear-gradient(145deg,var(--color-navy),var(--color-azure))" }}>
                        <span aria-hidden>{tile.emoji}</span>
                      </span>
                    )}
                  </span>
                  <span className="flex min-h-[62px] flex-1 flex-col justify-center px-3.5 py-2.5">
                    <span className="block text-[14.5px] font-semibold leading-tight text-slate-900">{titre(tile, lang)}</span>
                    {accroche(tile, lang) && (
                      <span className="mt-0.5 line-clamp-2 block text-[12px] leading-snug text-slate-500">{accroche(tile, lang)}</span>
                    )}
                  </span>
                </motion.button>
              ))}
        </section>

        {/* ── AUTOUR DE VOUS ── */}
        <section>
          <h2 className="mb-3 px-1 font-serif text-[1.5rem] font-semibold leading-snug text-navy-deep">{c.autour}</h2>
          <div className="overflow-hidden rounded-3xl bg-white shadow-[0_1px_2px_rgba(1,58,92,0.06)] ring-1 ring-slate-900/[0.06]">
            {autour.map((l) => {
              const Icone = l.icone;
              const classe = "group flex min-h-[68px] w-full items-center gap-3.5 border-t border-slate-100 px-4 py-3 text-left transition-colors first:border-t-0 hover:bg-slate-50 active:bg-slate-100";
              const dedans = (
                <>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-navy/[0.07] text-navy">
                    <Icone size={18} strokeWidth={1.75} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] text-slate-500">{l.titre[lang]}</span>
                    <span className="block text-[16px] font-semibold leading-snug text-slate-900">{l.valeur[lang]}</span>
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </>
              );
              if (!l.lien) return <button key={l.cle} type="button" onClick={() => setListe(l)} aria-haspopup="dialog" className={classe}>{dedans}</button>;
              const appel = l.lien.startsWith("tel:");
              return <a key={l.cle} href={l.lien} {...(appel ? {} : { target: "_blank", rel: "noopener noreferrer" })} className={classe}>{dedans}</a>;
            })}
          </div>
        </section>

        {concept && <p className="px-3 text-center text-[15px] leading-relaxed text-slate-600">{concept[lang]}</p>}
        </div>

        {/* ── LA SUITE : réserver (discret : on est déjà là), le jeu ── */}
        <section className="flex flex-col gap-3 lg:col-start-1 lg:row-start-2">

          {!accueil && (
            <a href={t.bookUrl} target="_blank" rel="noopener noreferrer"
              className="mx-auto flex min-h-11 items-center px-4 text-[15px] text-slate-600 underline underline-offset-4 hover:text-navy">
              {t.book}
            </a>
          )}

          {pied}

          {/* 🔑 LE JEU RESTE CACHÉ (Martin, 15/12/2026 : « le jeu doit rester caché »).
              Une petite valise sans texte, à peine visible : qui la trouve joue,
              au doigt comme à la souris. */}
          <button type="button" onClick={() => setJeu(true)} aria-label={c.jeu}
            className="mx-auto -mt-1 flex size-9 items-center justify-center rounded-full text-slate-400/40 transition hover:text-gold-ink active:scale-90">
            <Luggage size={15} strokeWidth={1.5} aria-hidden />
          </button>
        </section>
      </main>

      {jeu ? <Jeu accent="#C6A972" encre="#004e7c" hotel={hotelId} en={lang === "en"} onFermer={() => setJeu(false)} /> : null}

      <AnimatePresence>
        {ouverte && (
          <Feuille key={ouverte.id} titre={titre(ouverte, lang)} accroche={accroche(ouverte, lang)} fermer={c.fermer}
            image={ouverte.image_url} cadrage={cadrageDe(ouverte)} onFermer={() => setOuverte(null)}>
            {contenu(ouverte, lang, meteo)}
            {hrefs[ouverte.slug] && (
              <Link href={hrefs[ouverte.slug]}
                className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-navy px-5 text-sm font-semibold text-white transition hover:bg-navy-deep hover:text-white">
                {t.voirPage} <ArrowRight size={14} aria-hidden />
              </Link>
            )}
          </Feuille>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {liste && (
          <Feuille key={liste.cle} titre={liste.titre[lang]} accroche="" fermer={c.fermer} image={null} cadrage={{}} onFermer={() => setListe(null)}>
            {(liste.choix ?? []).map((x) => (
              <a key={x.nom} href={x.lien} target="_blank" rel="noopener noreferrer"
                className="group flex min-h-14 items-center justify-between gap-3 border-t border-slate-100 text-[17px] font-semibold text-navy first:border-t-0 hover:text-azure">
                {x.nom} <ChevronRight size={18} className="text-slate-300" aria-hidden />
              </a>
            ))}
          </Feuille>
        )}
      </AnimatePresence>

      {/* ── L'ANNONCE DU JOUR ── */}
      <AnimatePresence>
        {annonce && (
          <Annonce urgent={annonce.config?.type === "urgent"} etiquette={annonce.config?.type === "urgent" ? t.urgent : t.info}
            message={(lang === "en" && annonce.config?.en?.message) || annonce.config?.message} ok={t.ok}
            onFermer={() => setAnnonce(null)} />
        )}
      </AnimatePresence>
    </div>
  );
}

/** Ferme sur Échap, bloque le défilement de la page, et rend le focus à ce qui
 *  avait ouvert la fenêtre. */
function useFenetre(onFermer: () => void) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const avant = document.activeElement as HTMLElement | null;
    const echap = (ev: KeyboardEvent) => { if (ev.key === "Escape") onFermer(); };
    window.addEventListener("keydown", echap);
    const racine = document.documentElement;
    const defilement = racine.style.overflow;
    racine.style.overflow = "hidden";
    ref.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener("keydown", echap);
      racine.style.overflow = defilement;
      avant?.focus?.({ preventScroll: true });
    };
  }, [onFermer]);
  return ref;
}

/** Le détail d'une tuile : une feuille qui monte du bas sur téléphone, une
 *  fenêtre centrée au-delà. On la ferme par la croix, le voile, Échap, ou en
 *  tirant la poignée vers le bas. */
export function Feuille({ titre, accroche, image, cadrage, fermer, onFermer, children }: {
  titre: string; accroche: string; image: string | null; cadrage: React.CSSProperties;
  fermer: string; onFermer: () => void; children: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  const stable = useCallback(() => onFermer(), [onFermer]);
  const ref = useFenetre(stable);
  const poignee = useDragControls();
  return (
    <motion.div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
      <div className="absolute inset-0 bg-navy-deep/55 backdrop-blur-[3px]" onClick={onFermer} />
      <motion.div ref={ref} role="dialog" aria-modal="true" aria-label={titre} tabIndex={-1}
        className="relative flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl outline-none md:max-w-lg md:rounded-[28px]"
        initial={reduced ? false : { y: 48, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={reduced ? { opacity: 0 } : { y: 48, opacity: 0 }}
        transition={{ type: "spring", stiffness: 420, damping: 38 }}
        drag={reduced ? false : "y"} dragControls={poignee} dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.7 }}
        onDragEnd={(_, info) => { if (info.offset.y > 90 || info.velocity.y > 600) onFermer(); }}>
        <div onPointerDown={(e) => poignee.start(e)} className="absolute inset-x-0 top-0 z-10 flex h-7 touch-none justify-center pt-2 md:hidden">
          <span className={`h-1 w-9 rounded-full ${image ? "bg-white/80" : "bg-slate-300"}`} />
        </div>
        <button type="button" onClick={onFermer} aria-label={fermer}
          className={`absolute right-3 top-3 z-10 flex size-11 items-center justify-center rounded-full transition ${image ? "bg-black/35 text-white backdrop-blur hover:bg-black/55" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
          <X size={18} aria-hidden />
        </button>
        <div className="min-h-0 overflow-y-auto overscroll-contain">
          {image && (
            <div className="relative h-44 w-full overflow-hidden bg-slate-100 md:h-52">
              <Image src={image} alt="" fill style={cadrage} className="object-cover" sizes="(max-width: 768px) 100vw, 512px" />
            </div>
          )}
          <div className={`px-6 pb-[max(1.75rem,env(safe-area-inset-bottom))] ${image ? "pt-5" : "pt-9"}`}>
            <h2 className="pr-10 font-serif text-[1.6rem] font-semibold leading-tight text-navy-deep">{titre}</h2>
            {accroche && <p className="mt-1 text-[13px] text-slate-500">{accroche}</p>}
            <div className="mt-4">{children}</div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

function Annonce({ urgent, etiquette, message, ok, onFermer }: {
  urgent: boolean; etiquette: string; message: string; ok: string; onFermer: () => void;
}) {
  const stable = useCallback(() => onFermer(), [onFermer]);
  const ref = useFenetre(stable);
  return (
    <motion.div className="fixed inset-0 z-[60] flex items-center justify-center px-5"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
      <div className="absolute inset-0 bg-navy-deep/55 backdrop-blur-[3px]" onClick={onFermer} />
      <motion.div ref={ref} role="alertdialog" aria-modal="true" aria-label={etiquette} tabIndex={-1}
        className="relative flex max-h-[calc(100dvh-3rem)] w-full max-w-md flex-col overflow-hidden rounded-[28px] bg-white shadow-2xl outline-none"
        initial={{ opacity: 0, scale: 0.94, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }}
        transition={{ type: "spring", stiffness: 420, damping: 32 }}>
        <div className="min-h-0 overflow-y-auto px-6 pb-4 pt-7 text-left sm:px-8 sm:pt-8">
          <p className={`mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] ${urgent ? "text-red-600" : "text-gold-ink"}`}>{etiquette}</p>
          <p className="whitespace-pre-line break-words text-[15px] font-medium leading-[1.6] text-slate-900">{message}</p>
        </div>
        <div className="flex shrink-0 justify-end px-6 pb-6 pt-2 sm:px-8 sm:pb-7">
          <button type="button" onClick={onFermer}
            className={`min-h-11 w-full rounded-full px-8 text-[14px] font-semibold transition-colors sm:w-auto ${urgent ? "bg-red-50 text-red-700 hover:bg-red-100" : "bg-navy text-white hover:bg-navy-deep"}`}>
            {ok}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

/** Une ligne « libellé · valeur » dans le détail d'une tuile. */
export function Row({ label, value, sep }: { label: string; value: React.ReactNode; sep?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 ${sep ? "border-t border-slate-100 pt-3" : ""}`}>
      <span className="shrink-0 text-slate-500">{label}</span>
      <span className="text-right font-semibold text-slate-900">{value}</span>
    </div>
  );
}

/* Le texte d'une tuile, avec ses adresses rendues cliquables.
 *
 * ⚠️ UNE ADRESSE COLLÉE DANS UN TEXTE EST UNE ADRESSE MORTE. Le portail
 * l'affichait en toutes lettres, sur deux lignes, et le client la recopiait à
 * la main (Martin, 11/09/2026). Le lien s'affiche par son DOMAINE : une adresse
 * de réservation porte des paramètres que personne ne lit.
 *
 * ⚠️ ET ON N'ÉCRIT PAS DE HTML. Le texte vient de la réception : le passer par
 * `dangerouslySetInnerHTML` ouvrirait une injection sur la première page que
 * voit un client. On découpe, et React pose les liens lui-même. */
export function AvecLiens({ texte }: { texte: string }) {
  const morceaux = texte.split(/(https?:\/\/[^\s<>"')]+)/gi);
  if (morceaux.length === 1) return <>{texte}</>;
  return (
    <>
      {morceaux.map((m, i) => {
        if (!/^https?:\/\//i.test(m)) return <span key={i}>{m}</span>;
        const fin = m.match(/[.,;:!?]+$/)?.[0] ?? "";
        const url = fin ? m.slice(0, -fin.length) : m;
        let nom = url;
        try { nom = new URL(url).hostname.replace(/^www\./, ""); } catch { /* adresse tordue : on la laisse */ }
        return (
          <span key={i}>
            <a href={url} target="_blank" rel="noopener noreferrer"
              className="font-medium text-navy underline underline-offset-2 break-words hover:text-azure">{nom} ↗</a>
            {fin}
          </span>
        );
      })}
    </>
  );
}

/** Le contenu d'une tuile libre, réglée dans NWH.os (Wifi client → la tuile) :
 *  son texte, puis son bouton.
 *
 *  ⚠️ L'ADRESSE EST ACCEPTÉE DANS L'UN OU L'AUTRE DES DEUX CHAMPS. Martin a
 *  collé la sienne dans « ce qui est écrit dessus » le jour même de la mise en
 *  ligne (11/09/2026) — et c'est le geste attendu : on a une adresse en main,
 *  on la colle dans le champ du bouton. */
export function TuileLibre({ texte, lienUrl, lienNom, parDefaut }: {
  texte?: string; lienUrl?: string; lienNom?: string; parDefaut: string;
}) {
  const brutUrl = (lienUrl ?? "").trim();
  const brutNom = (lienNom ?? "").trim();
  const estUrl = (v: string) => /^https?:\/\//i.test(v);
  const lien = brutUrl || (estUrl(brutNom) ? brutNom : "");
  const nom = estUrl(brutNom) && !brutUrl ? "" : brutNom;
  if (!texte && !lien) return null;
  return (
    <div className="space-y-5">
      {texte && (
        <p className="whitespace-pre-line text-[15px] leading-relaxed text-slate-600">
          <AvecLiens texte={texte} />
        </p>
      )}
      {lien && (
        <a href={lien} target="_blank" rel="noopener noreferrer"
          className="flex min-h-12 w-full items-center justify-center rounded-full bg-navy px-5 text-center text-sm font-semibold text-white transition hover:bg-navy-deep hover:text-white">
          {nom || parDefaut}
        </a>
      )}
    </div>
  );
}
