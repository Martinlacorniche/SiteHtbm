"use client";

// LE CLIN D'ŒIL DE NOËL DES MOTEURS (Martin, 10/12/2026) : une neige très légère, rien d'autre — ni lutin, ni
// traîneau, rien à cliquer. Dans le tunnel, l'œil doit rester sur les dates, le prix et le bouton. Mêmes dates que le
// décor de l'accueil (10 → 31 décembre, heure de Paris), éteinte le 1er janvier, et rien pour qui a demandé moins
// d'animations. Posée en `fixed` sous tout le reste : aucun décalage, aucun clic capté.

import { useEffect, useState } from "react";
import { enDecor } from "./useNoel";

const jourParis = () => new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

const FLOCONS = Array.from({ length: 12 }, (_, i) => ({
  left: (i * 41 + 7) % 100, delai: (i * 2.3) % 16, duree: 16 + ((i * 7) % 9), taille: 3 + ((i * 5) % 3), derive: ((i * 13) % 30) - 15,
}));

export default function NeigeLegere() {
  const [visible, setVisible] = useState(false);
  useEffect(() => { setVisible(enDecor(jourParis())); }, []);
  if (!visible) return null;
  return (
    <div aria-hidden className="neige-legere pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <style>{`.neige-legere span{position:absolute;top:-8px;border-radius:9999px;background:#b9cbdb;opacity:.5;animation:neige-legere linear infinite;will-change:transform}
@keyframes neige-legere{to{transform:translate3d(var(--derive),105vh,0)}}
@media (prefers-reduced-motion: reduce){.neige-legere{display:none}}`}</style>
      {FLOCONS.map((f, i) => (
        <span key={i} style={{ left: `${f.left}%`, width: f.taille, height: f.taille, animationDelay: `-${f.delai}s`, animationDuration: `${f.duree}s`, ["--derive" as string]: `${f.derive}px` }} />
      ))}
    </div>
  );
}
