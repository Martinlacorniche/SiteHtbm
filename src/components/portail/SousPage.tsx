"use client";

// LA COQUILLE DES SOUS-PAGES DU PORTAIL (bar, menu, plage, curiosités, rooftop).
//
// 🔑 LE MÊME EN-TÊTE QUE LE PORTAIL : marine et or, la lumière de l'heure, la
// bascule FR | EN, Noël sur les mêmes dates (`NoelPortail`). Chaque sous-page
// ne garde que ses textes et son contenu.
//
// ⚠️ L'HEURE ET LA LANGUE SONT LUES APRÈS LE MONTAGE, jamais au rendu : la page
// est pré-rendue par le serveur.

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { momentDe, type Moment } from "@/components/portail/Ciel";
import { NoelHero, useNoelPortail } from "@/components/portail/NoelPortail";
import type { Lang } from "@/components/portail/Portail";

/** La langue du portail : celle déjà choisie, sinon celle du téléphone. */
export function useLangPortail(): [Lang, (l: Lang) => void] {
  const [lang, setLang] = useState<Lang>("fr");
  useEffect(() => {
    const saved = localStorage.getItem("wifi-lang");
    if (saved === "en" || saved === "fr") setLang(saved);
    else if (!navigator.language.toLowerCase().startsWith("fr")) setLang("en");
  }, []);
  const choisir = (l: Lang) => {
    setLang(l);
    try { localStorage.setItem("wifi-lang", l); } catch { /* navigation privée */ }
  };
  return [lang, choisir];
}

export function SousPage({ retour, retourTexte, hotel, titre, sousTitre, lang, onLang, large = false, children }: {
  /** Le portail d'où l'on vient. */
  retour: string;
  retourTexte: string;
  hotel: string;
  titre: string;
  sousTitre?: string;
  lang: Lang;
  onLang: (l: Lang) => void;
  /** Une colonne plus large (le menu, qui passe en colonnes sur bureau). */
  large?: boolean;
  children: React.ReactNode;
}) {
  const [moment, setMoment] = useState<Moment>("jour");
  useEffect(() => { setMoment(momentDe(new Date().getHours())); }, []);
  const noel = useNoelPortail();
  const colonne = large ? "max-w-4xl" : "max-w-2xl";

  return (
    <div data-portail data-moment={moment} data-noel={noel ? "oui" : undefined}
      className="relative min-h-screen bg-cream font-sans text-slate-900">
      <header className="portail-hero relative overflow-hidden text-white">
        {noel ? <NoelHero /> : null}
        <div className={`relative mx-auto w-full ${colonne} px-5 pb-16 pt-4 md:px-6 md:pb-20 md:pt-7`}>
          <div className="flex items-center justify-between gap-3">
            <Link href={retour}
              className="-ml-2 flex h-11 items-center gap-1.5 rounded-full px-3 text-[14px] font-medium text-white/85 transition hover:bg-white/10 hover:text-white">
              <ArrowLeft size={16} aria-hidden /> {retourTexte}
            </Link>
            <div role="group" aria-label="Langue / Language" className="flex shrink-0 rounded-full bg-white/10 p-0.5 ring-1 ring-white/20 backdrop-blur">
              {(["fr", "en"] as const).map((l) => (
                <button key={l} type="button" onClick={() => onLang(l)} aria-pressed={lang === l} lang={l}
                  className={`h-10 min-w-11 rounded-full px-3 text-[12px] font-semibold tracking-wider transition-colors ${lang === l ? "bg-white text-navy" : "text-white/80 hover:text-white"}`}>
                  {l.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <p className="mt-7 text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/75 md:mt-10 md:text-[11px] md:tracking-[0.18em]">{hotel}</p>
          <h1 className="mt-2 font-serif text-[2.5rem] font-semibold leading-none tracking-tight md:text-[3.4rem]">{titre}</h1>
          {sousTitre && (
            <p className={`mt-3 text-[14px] leading-snug text-white/80 md:max-w-lg md:text-[15px] ${noel ? "max-w-[15.5rem]" : "max-w-[19rem]"}`}>{sousTitre}</p>
          )}
        </div>
      </header>

      <main className={`relative mx-auto -mt-9 flex w-full ${colonne} flex-col gap-4 px-4 pb-12 md:-mt-11 md:px-6`}>
        {children}
      </main>
    </div>
  );
}

/** Une carte blanche de sous-page. */
export function Carte({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={`overflow-hidden rounded-3xl bg-white shadow-[0_1px_2px_rgba(1,58,92,0.06)] ring-1 ring-slate-900/[0.06] ${className}`}>
      {children}
    </div>
  );
}

/** Le petit titre d'une carte. */
export function TitreCarte({ children }: { children: React.ReactNode }) {
  return <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-ink">{children}</p>;
}

/** Le pied d'une sous-page : le mot de la fin, et le retour au portail. */
export function PiedSousPage({ titre, texte, lien, retour }: { titre: string; texte: string; lien: string; retour: string }) {
  return (
    <div className="px-2 pt-4 text-center">
      <div className="mx-auto mb-4 h-px w-8 bg-gold" />
      <p className="font-serif text-[1.2rem] font-semibold text-navy-deep">{titre}</p>
      <p className="mt-1 text-[14px] text-slate-600">{texte}</p>
      <Link href={retour}
        className="mx-auto mt-4 flex min-h-12 w-full max-w-xs items-center justify-center rounded-full bg-navy px-6 text-[14px] font-semibold text-white transition hover:bg-navy-deep hover:text-white active:scale-[0.98]">
        {lien}
      </Link>
    </div>
  );
}
