"use client";

// LES CURIOSITÉS DE LA CORNICHE. L'en-tête et le pied viennent de
// `components/portail/SousPage.tsx` ; le détail d'un objet s'ouvre dans la même
// feuille que les tuiles du portail — la grille ne se décale plus.

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { CalendarCheck, Check, Clock, HeartHandshake } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { Feuille } from "@/components/portail/Portail";
import { Carte, PiedSousPage, SousPage, useLangPortail } from "@/components/portail/SousPage";

type CurioItem = {
  id: string;
  nom: string;
  nom_en: string | null;
  emoji: string | null;
  image_url: string | null;
  dispo: boolean;
  description: string | null;
  description_en: string | null;
  tags: string[];
  duree_heures: number;
  prix_reservation: number;
};

const T = {
  fr: {
    back: "Retour",
    hotel: "Best Western Plus La Corniche",
    title: "Curiosités",
    subtitle: "Des objets un peu rares à découvrir — parce que voyager, c'est aussi ça.",
    explainerFree: ["L'objet est disponible → c'est gratuit", ", demandez-le simplement à la réception."] as const,
    explainerResa: ["Vous voulez être sûr qu'il soit dispo ? Alors ", "réservez-le", " — le prix est indiqué sur chaque objet."] as const,
    explainerTrust: "On vous fait confiance — retournez-le en bon état 🙌",
    resa: "Résa",
    max: (h: number) => h < 24 ? `${h}h max` : (Math.floor(h/24) === 1 ? "1 nuit max" : `${Math.floor(h/24)} nuits max`),
    cta_title: "Ça vous tente ?",
    cta_desc: "Passez à la réception — on est là 24h/24.",
    cta_home: "Retour à l'accueil",
  },
  en: {
    back: "Back",
    hotel: "Best Western Plus La Corniche",
    title: "Curiosities",
    subtitle: "Unusual little things to discover — because that's part of traveling too.",
    explainerFree: ["The item is available → it's free", " — just ask at the front desk."] as const,
    explainerResa: ["Want to make sure it's yours? ", "Reserve it", " — the price is shown on each item."] as const,
    explainerTrust: "We trust you — please return it in good condition 🙌",
    resa: "Reserve",
    max: (h: number) => h < 24 ? `${h}h max` : (Math.floor(h/24) === 1 ? "1 night max" : `${Math.floor(h/24)} nights max`),
    cta_title: "Tempted?",
    cta_desc: "Come to the front desk — we're here 24/7.",
    cta_home: "Back to home",
  },
} as const;

const TAG_COLORS: Record<string, string> = {
  tech:        "bg-blue-50 text-blue-700",
  waterproof:  "bg-cyan-50 text-cyan-700",
  détente:     "bg-purple-50 text-purple-700",
  detente:     "bg-purple-50 text-purple-700",
  lecture:     "bg-amber-50 text-amber-700",
  sport:       "bg-green-50 text-green-700",
  musique:     "bg-pink-50 text-pink-700",
  photo:       "bg-orange-50 text-orange-700",
  "bien-être": "bg-rose-50 text-rose-700",
};

function tagColor(tag: string) {
  return TAG_COLORS[tag.toLowerCase()] ?? "bg-slate-100 text-slate-600";
}

export default function CuriositesPage() {
  const reduced = useReducedMotion();
  const [lang, setLang] = useLangPortail();
  const [items, setItems] = useState<CurioItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const t = T[lang];

  useEffect(() => {
    supabase.from("wifi_curiosites").select("*").order("ordre")
      .then(({ data }) => {
        if (data) setItems(data);
        setLoading(false);
      });
  }, []);

  const nom = (i: CurioItem) => (lang === "en" && i.nom_en) || i.nom;
  const desc = (i: CurioItem) => (lang === "en" && i.description_en) || i.description;
  const ouvert = items.find((i) => i.id === openId) ?? null;

  return (
    <SousPage retour="/wifi" retourTexte={t.back} hotel={t.hotel} titre={t.title} sousTitre={t.subtitle} lang={lang} onLang={setLang}>

      {/* ── Comment ça marche ── */}
      <Carte className="space-y-3.5 px-5 py-5">
        <Regle icone={<Check size={15} strokeWidth={2.25} aria-hidden />}>
          <strong className="font-semibold text-slate-900">{t.explainerFree[0]}</strong>{t.explainerFree[1]}
        </Regle>
        <Regle icone={<CalendarCheck size={15} aria-hidden />}>
          {t.explainerResa[0]}<strong className="font-semibold text-slate-900">{t.explainerResa[1]}</strong>{t.explainerResa[2]}
        </Regle>
        <Regle icone={<HeartHandshake size={15} aria-hidden />}>{t.explainerTrust}</Regle>
      </Carte>

      {/* ── Les objets ── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="overflow-hidden rounded-2xl bg-white ring-1 ring-slate-900/5">
                <div className="aspect-square animate-pulse bg-slate-100" />
                <div className="h-[52px]" />
              </div>
            ))
          : items.map((item, i) => (
              <motion.button key={item.id} type="button" onClick={() => setOpenId(item.id)} aria-haspopup="dialog"
                className="group flex flex-col overflow-hidden rounded-2xl bg-white text-left shadow-[0_1px_2px_rgba(1,58,92,0.06)] ring-1 ring-slate-900/[0.06] transition-shadow hover:shadow-[0_12px_28px_-12px_rgba(1,58,92,0.3)]"
                initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: reduced ? 0 : Math.min(i, 8) * 0.04, ease: [0.23, 1, 0.32, 1] }}
                whileTap={reduced ? undefined : { scale: 0.98 }}>
                <span className="relative block aspect-square w-full overflow-hidden bg-slate-100">
                  {item.image_url ? (
                    <Image src={item.image_url} alt="" fill className="object-cover" loading={i < 2 ? "eager" : "lazy"}
                      sizes="(max-width: 640px) 46vw, 210px" />
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center bg-cream text-5xl" aria-hidden>{item.emoji ?? "📦"}</span>
                  )}
                </span>
                <span className="flex min-h-[52px] flex-1 items-center px-3.5 py-2.5 text-[14.5px] font-semibold leading-tight text-slate-900">
                  {nom(item)}
                </span>
              </motion.button>
            ))}
      </div>

      <PiedSousPage titre={t.cta_title} texte={t.cta_desc} lien={t.cta_home} retour="/wifi" />

      <AnimatePresence>
        {ouvert && (
          <Feuille key={ouvert.id} titre={nom(ouvert)} accroche="" image={ouvert.image_url} cadrage={{}}
            fermer={lang === "en" ? "Close" : "Fermer"} onFermer={() => setOpenId(null)}>
            <div className="space-y-4">
              {(ouvert.tags ?? []).length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {(ouvert.tags ?? []).map((tag) => (
                    <span key={tag} className={`rounded-full px-2.5 py-1 text-[12px] font-medium ${tagColor(tag)}`}>{tag}</span>
                  ))}
                </div>
              )}
              {desc(ouvert) && <p className="whitespace-pre-line text-[15px] leading-relaxed text-slate-600">{desc(ouvert)}</p>}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 pt-4 text-[14px] text-slate-600">
                <span className="flex items-center gap-1.5"><Clock size={14} aria-hidden />{t.max(ouvert.duree_heures)}</span>
                {ouvert.prix_reservation > 0 && (
                  <span className="font-semibold text-gold-ink">{t.resa} : {ouvert.prix_reservation} €</span>
                )}
              </div>
            </div>
          </Feuille>
        )}
      </AnimatePresence>
    </SousPage>
  );
}

function Regle({ icone, children }: { icone: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 text-[14.5px] leading-snug text-slate-600">
      <span className="mt-px flex size-7 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold-ink">{icone}</span>
      <span className="pt-0.5">{children}</span>
    </div>
  );
}
