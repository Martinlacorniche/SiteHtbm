"use client";

// LA PLAGE, VUE DE LA CORNICHE. L'en-tête et le pied viennent de
// `components/portail/SousPage.tsx`.

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Backpack, Footprints, Waves } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { IconeMeteo, tempsDe } from "@/components/portail/Meteo";
import type { Lang } from "@/components/portail/Portail";
import { Carte, PiedSousPage, SousPage, TitreCarte, useLangPortail } from "@/components/portail/SousPage";

const HOTEL_ID = "f9d59e56-9a2f-433e-bcf4-f9753f105f32";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TileConfig = Record<string, any>;

type WeatherState = { air: number | null; sea: number | null; code: number | null };

const T = {
  fr: {
    back: "Retour",
    hotel: "Best Western Plus La Corniche",
    title: "La plage",
    subtitle: "Les plages du Mourillon, à quelques minutes à pied.",
    description: "Les plages du Mourillon sont à 2 minutes à pied. Accès direct depuis l'hôtel.",
    seaTemp: "Température de la mer",
    seaPending: "Mesure en cours…",
    seaOff: "Température indisponible pour le moment.",
    seaNote: "Relevé du jour à 12 h, au large de Toulon.",
    airLabel: "dans l'air",
    beaches: "Les plages",
    mapLink: "Y aller",
    tip_title: "Avant de partir",
    tip_desc: "Serviettes, masques de plongée et paddles s'empruntent à la réception.",
    tip_link: "Voir les curiosités",
    cta_title: "Une question ?",
    cta_desc: "Passez à la réception — on est là 24h/24.",
    cta_home: "Retour à l'accueil",
    names: ["Plage du Mourillon", "Plage de la Mitre", "Plage du Lido"] as const,
  },
  en: {
    back: "Back",
    hotel: "Best Western Plus La Corniche",
    title: "The beach",
    subtitle: "The Mourillon beaches, just a few minutes' walk away.",
    description: "The Mourillon beaches are a 2-minute walk away. Direct access from the hotel.",
    seaTemp: "Sea temperature",
    seaPending: "Measuring…",
    seaOff: "Temperature unavailable right now.",
    seaNote: "Today's reading at 12 pm, off the coast of Toulon.",
    airLabel: "in the air",
    beaches: "The beaches",
    mapLink: "Take me there",
    tip_title: "Before you go",
    tip_desc: "Towels, snorkelling masks and paddleboards can be borrowed at the front desk.",
    tip_link: "See the curiosities",
    cta_title: "Any questions?",
    cta_desc: "Come to the front desk — we're here 24/7.",
    cta_home: "Back to home",
    names: ["Mourillon Beach", "La Mitre Beach", "Lido Beach"] as const,
  },
} as const;

const FALLBACK_URLS = [
  "https://maps.google.com/?q=Plage+du+Mourillon,Toulon",
  "https://maps.google.com/?q=Plage+de+la+Mitre,Toulon",
  "https://maps.google.com/?q=Plage+du+Lido,Toulon",
] as const;

// Même résolution FR/EN que la page d'accueil : config.en surcharge config.
function cfgVal(config: TileConfig | undefined, lang: Lang, key: string): string | undefined {
  const en = config?.en as Record<string, string> | undefined;
  if (lang === "en" && en?.[key]) return en[key];
  if (config?.[key]) return config[key];
  return undefined;
}

export default function PlagePage() {
  const [lang, setLang] = useLangPortail();
  const [config, setConfig] = useState<TileConfig>({});
  const [weather, setWeather] = useState<WeatherState | null>(null);
  const [seaFailed, setSeaFailed] = useState(false);
  const reduced = useReducedMotion();
  const t = T[lang];

  useEffect(() => {
    supabase
      .from("wifi_tiles")
      .select("config")
      .eq("slug", "plage")
      .eq("hotel_id", HOTEL_ID)
      .single()
      .then(({ data }) => { if (data?.config) setConfig(data.config); });

    fetch("/api/meteo")
      .then(r => r.json())
      .then(setWeather)
      .catch(() => setSeaFailed(true));
  }, []);

  const beaches = [1, 2, 3].map((n, i) => ({
    nom: cfgVal(config, lang, `plage${n}_nom`) ?? t.names[i],
    url: (config?.[`plage${n}_url`] as string | undefined) ?? FALLBACK_URLS[i],
    // temps de marche optionnel : affiché seulement si renseigné côté admin
    marche: cfgVal(config, lang, `plage${n}_marche`),
  }));

  const sea = weather?.sea ?? null;
  const air = weather?.air ?? null;
  const seaUnavailable = seaFailed || (weather !== null && sea === null);

  return (
    <SousPage retour="/wifi" retourTexte={t.back} hotel={t.hotel} titre={t.title} sousTitre={t.subtitle} lang={lang} onLang={setLang}>

      {/* ── Température de la mer ── */}
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 380, damping: 30 }}
        className="overflow-hidden rounded-3xl text-white shadow-[0_10px_40px_-12px_rgba(1,58,92,0.35)]"
        style={{ background: "linear-gradient(150deg, #0077a3 0%, #009dc4 55%, #48cae4 100%)", ["--brand" as string]: "#ffffff", ["--accent" as string]: "#fbe7b5" }}
      >
        <div className="flex items-end justify-between gap-4 px-6 py-6">
          <div>
            <p className="flex items-center gap-2 whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.12em] text-white/85">
              <Waves size={14} aria-hidden /> {t.seaTemp}
            </p>
            {!seaUnavailable && sea === null ? (
              <div className="mt-3 h-14 w-28 animate-pulse rounded-xl bg-white/20" aria-label={t.seaPending} />
            ) : sea !== null ? (
              <p className="mt-2 font-serif text-[4rem] font-semibold leading-none tabular-nums">
                {Math.round(sea)}
                <span className="ml-1 align-super text-[1.6rem] font-normal text-white/80">°C</span>
              </p>
            ) : (
              <p className="mt-3 text-[15px] text-white/90">{t.seaOff}</p>
            )}
          </div>
          {air !== null && (
            <p className="flex shrink-0 items-center gap-1.5 pb-1 text-[14px] text-white/90">
              <IconeMeteo temps={tempsDe(weather?.code ?? null)} taille={18} /> {Math.round(air)} °C {t.airLabel}
            </p>
          )}
        </div>
        {sea !== null && (
          <p className="border-t border-white/20 px-6 py-3 text-[12.5px] leading-snug text-white/85">{t.seaNote}</p>
        )}
      </motion.div>

      {/* ── Accès, et les trois plages ── */}
      <Carte>
        <p className="px-5 pb-4 pt-5 text-[15px] leading-relaxed text-slate-600">
          {cfgVal(config, lang, "description") ?? t.description}
        </p>
        <div className="border-t border-slate-100 px-5 pb-1 pt-4"><TitreCarte>{t.beaches}</TitreCarte></div>
        <ul>
          {beaches.map((b, i) => (
            <li key={b.nom} className={i > 0 ? "border-t border-slate-100" : ""}>
              <a href={b.url} target="_blank" rel="noopener noreferrer"
                className="group flex min-h-[56px] items-center justify-between gap-3 px-5 py-2.5 transition-colors hover:bg-slate-50 active:bg-slate-100">
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-medium text-slate-900">{b.nom}</span>
                  {b.marche && (
                    <span className="mt-0.5 flex items-center gap-1 text-[12.5px] text-slate-500">
                      <Footprints size={12} aria-hidden /> {b.marche}
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-1 text-[13px] font-semibold text-navy group-hover:text-azure">
                  {t.mapLink} <ArrowUpRight size={14} aria-hidden />
                </span>
              </a>
            </li>
          ))}
        </ul>
      </Carte>

      {/* ── Conseil pratique ── */}
      <Carte className="px-5 py-5">
        <TitreCarte>{t.tip_title}</TitreCarte>
        <p className="mt-2 text-[15px] leading-relaxed text-slate-600">{t.tip_desc}</p>
        <Link href="/wifi/curiosites"
          className="mt-3 inline-flex min-h-11 items-center gap-2 text-[14px] font-semibold text-navy transition hover:text-azure">
          <Backpack size={16} aria-hidden /> {t.tip_link} <ArrowRight size={14} aria-hidden />
        </Link>
      </Carte>

      <PiedSousPage titre={t.cta_title} texte={t.cta_desc} lien={t.cta_home} retour="/wifi" />
    </SousPage>
  );
}
