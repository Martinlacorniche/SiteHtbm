"use client";

// NOËL SUR LES PORTAILS DE CHAMBRE — une neige fine et le sapin d'or de
// l'accueil, dans l'en-tête, et rien d'autre.
//
// 🔑 LA SAISON VIENT DE `noel/useNoel.ts` (`enDecor`) : les mêmes dates que le
// décor de l'accueil et la neige des moteurs, à l'heure de Paris. Aucune date
// n'est écrite ici — déplacer la saison là-bas la déplace partout.
//
// 🔑 UN INTERRUPTEUR : `NOEL_PORTAIL`. À `false`, les portails sont ceux de
// tous les jours, sans rien d'autre à toucher. Tout ce qui est de Noël vit dans
// ce fichier et sous `[data-noel]` dans `globals.css`.
//
// ⛔ LE DÉCOR RESTE DANS L'EN-TÊTE. Le travail de la page est qu'on lise l'heure
// du petit-déjeuner : rien ne tombe ni ne clignote sur les informations.

import { useEffect, useState } from "react";
import { enDecor } from "@/components/noel/useNoel";
import { Arbre } from "@/components/noel/Sapin";
import { CSS_NOEL } from "@/components/noel/Decor";

export const NOEL_PORTAIL = true;

/** Le jour à Paris (AAAA-MM-JJ), vu du navigateur. */
const jourParis = () => new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

/** Vrai pendant la saison. ⚠️ Lu APRÈS le montage : la page est pré-rendue. */
export function useNoelPortail(): boolean {
  const [noel, setNoel] = useState(false);
  useEffect(() => { setNoel(NOEL_PORTAIL && enDecor(jourParis())); }, []);
  return noel;
}

const FLOCONS = Array.from({ length: 14 }, (_, i) => ({
  left: (i * 37 + 5) % 100, delai: (i * 1.9) % 14, duree: 13 + ((i * 7) % 8), taille: 2 + ((i * 5) % 3), derive: ((i * 13) % 30) - 15,
}));

export function NoelHero() {
  return (
    <div aria-hidden className="noel-portail pointer-events-none absolute inset-0 overflow-hidden">
      <style>{CSS_NOEL}</style>
      {FLOCONS.map((f, i) => (
        <span key={i} className="noel-portail-flocon"
          style={{ left: `${f.left}%`, width: f.taille, height: f.taille, animationDelay: `-${f.delai}s`, animationDuration: `${f.duree}s`, ["--derive" as string]: `${f.derive}px` }} />
      ))}
      <div className="absolute inset-x-0 bottom-0 mx-auto h-full w-full max-w-6xl">
        <div className="noel-portail-sapin absolute bottom-12 right-3 h-[104px] w-[84px] md:bottom-14 md:right-10 md:h-[190px] md:w-[152px]">
          <Arbre />
        </div>
      </div>
    </div>
  );
}
