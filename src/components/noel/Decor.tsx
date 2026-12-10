"use client";

// LE DÉCOR DE NOËL DE L'ACCUEIL : une neige légère, des lutins cachés qui font coucou, un traîneau qui passe de
// loin en loin (Martin, 10/12/2026). Que du SVG et du CSS ; tout est posé en `fixed` ou en absolu (aucun décalage),
// rien ne capte le clic sauf les lutins, et rien ne bouge pour qui a demandé moins d'animations.

import { useMemo, useState } from "react";
import { NUIT, OR, type Noel } from "./useNoel";

/** Un lutin caché : il dépasse à peine ; survolé ou touché, il sort la tête et fait coucou. */
export function Lutin({ className = "", cote = "gauche", petit = false }: { className?: string; cote?: "gauche" | "droite"; petit?: boolean }) {
  const [coucou, setCoucou] = useState(false);
  const t = petit ? 30 : 38;
  return (
    <span className={`lutin ${coucou ? "lutin-coucou" : ""} ${className}`} style={{ width: t, height: t * 1.3 }}
      onMouseEnter={() => setCoucou(true)} onMouseLeave={() => setCoucou(false)}
      onTouchStart={() => { setCoucou(true); window.setTimeout(() => setCoucou(false), 1600); }} aria-hidden>
      <svg viewBox="0 0 40 52" width={t} height={t * 1.3} style={{ transform: cote === "droite" ? "scaleX(-1)" : undefined }}>
        <path d="M8 20 Q20 -6 34 16 Q36 19 33 21 Z" fill="#2f7a46" />
        <circle cx="35" cy="17" r="3.4" fill="#fff" />
        <rect x="7" y="18" width="27" height="5" rx="2.5" fill="#fff" />
        <circle cx="20" cy="30" r="10" fill="#f3d2b5" />
        <circle cx="16.5" cy="29" r="1.3" fill={NUIT} />
        <circle cx="23.5" cy="29" r="1.3" fill={NUIT} />
        <path d="M16.5 34 Q20 37 23.5 34" stroke="#b8312a" strokeWidth="1.4" fill="none" strokeLinecap="round" />
        <circle cx="13" cy="33" r="1.8" fill="#f2a7a0" opacity=".7" />
        <circle cx="27" cy="33" r="1.8" fill="#f2a7a0" opacity=".7" />
        <path d="M10 40 Q20 46 30 40 L32 52 L8 52 Z" fill="#b8312a" />
        <g className="lutin-main"><circle cx="35" cy="38" r="3" fill="#f3d2b5" /></g>
      </svg>
    </span>
  );
}

function Neige() {
  const flocons = useMemo(() => Array.from({ length: 22 }, (_, i) => ({
    left: (i * 37 + 11) % 100, delai: (i * 1.9) % 14, duree: 12 + ((i * 13) % 10), taille: 3 + ((i * 7) % 4), derive: ((i * 11) % 40) - 20,
  })), []);
  return (
    <div aria-hidden className="noel-neige pointer-events-none fixed inset-0 z-[5] overflow-hidden">
      {flocons.map((f, i) => (
        <span key={i} style={{ left: `${f.left}%`, width: f.taille, height: f.taille, animationDelay: `-${f.delai}s`, animationDuration: `${f.duree}s`, ["--derive" as string]: `${f.derive}px` }} />
      ))}
    </div>
  );
}

/** Le traîneau : il traverse le haut de l'écran une fois par minute et demie, le reste du temps il n'est pas là. */
function Traineau() {
  return (
    <div aria-hidden className="noel-traineau pointer-events-none fixed left-0 top-[14vh] z-[6]">
      <svg viewBox="0 0 180 50" width="150" height="42">
        <g fill={NUIT} opacity=".85">
          <path d="M8 24 l6 -8 4 4 4 -8 2 10 10 2 -10 4 -4 8 -3 -8 -9 -4Z" />
          <path d="M40 24 l6 -8 4 4 4 -8 2 10 10 2 -10 4 -4 8 -3 -8 -9 -4Z" />
        </g>
        <path d="M58 26 Q90 20 110 28" stroke={OR} strokeWidth="1.2" fill="none" />
        <path d="M108 18 h40 q10 0 12 12 h-58 Z" fill="#b8312a" />
        <circle cx="128" cy="12" r="6" fill="#f3d2b5" />
        <path d="M122 10 Q128 -2 136 8 Z" fill="#b8312a" />
        <path d="M100 36 h64 q8 0 10 -6" stroke={OR} strokeWidth="2" fill="none" strokeLinecap="round" />
        <rect x="140" y="10" width="12" height="10" rx="1.5" fill={OR} />
      </svg>
    </div>
  );
}

export function DecorNoel({ noel }: { noel: Noel }) {
  if (!noel.visible) return null;
  return (
    <>
      <style>{CSS_NOEL}</style>
      <Neige />
      <Traineau />
      {/* Le lutin du coin : il dépasse du bas de l'écran, à gauche. */}
      <Lutin className="!fixed bottom-0 left-3 z-[7] translate-y-[55%]" cote="gauche" />
    </>
  );
}

export const CSS_NOEL = `
.noel-neige span{position:absolute;top:-10px;border-radius:9999px;background:#b9cbdb;opacity:.55;animation:noel-flocon linear infinite;will-change:transform}
@keyframes noel-flocon{to{transform:translate3d(var(--derive),105vh,0)}}
.noel-traineau{animation:noel-traineau 90s linear infinite;animation-delay:6s;transform:translateX(-200px)}
@keyframes noel-traineau{0%{transform:translate(-200px,0)}9%{transform:translate(calc(100vw + 40px),-40px)}100%{transform:translate(calc(100vw + 40px),-40px)}}
.lutin{position:absolute;display:inline-block;transition:transform .35s cubic-bezier(.3,1.6,.5,1);cursor:pointer;pointer-events:auto}
.lutin-coucou{transform:translateY(-35%) rotate(-6deg)}
.lutin-coucou.\\!fixed{transform:translateY(0) rotate(-6deg)}
.lutin-coucou .lutin-main{animation:noel-main .5s ease-in-out infinite alternate;transform-origin:30px 40px}
@keyframes noel-main{from{transform:rotate(-20deg)}to{transform:rotate(25deg) translateY(-3px)}}
.sapin-noeuds circle{animation:noel-noeud 5s ease-in-out infinite}
@keyframes noel-noeud{0%,100%{opacity:.85}45%{opacity:.85}55%{opacity:1;filter:drop-shadow(0 0 3px #f3dfae)}65%{opacity:.85}}
.sapin-guirlande circle{animation:noel-lumiere 3.2s ease-in-out infinite}
@keyframes noel-lumiere{0%,100%{opacity:.35}50%{opacity:1}}
.sapin-etoile{animation:noel-etoile 4.5s ease-in-out infinite}
@keyframes noel-etoile{0%,100%{transform:scale(1);filter:none}50%{transform:scale(1.08);filter:drop-shadow(0 0 4px rgba(220,192,126,.9))}}
.flocon-grave{animation:noel-flocon-grave 7s ease-in-out infinite;opacity:.7}
@keyframes noel-flocon-grave{0%,100%{transform:rotate(0);opacity:.55}50%{transform:rotate(30deg);opacity:.95}}
.cadeau-scintille{animation:noel-scintille 1.8s ease-in-out infinite}
@keyframes noel-scintille{0%,100%{transform:scale(.4);opacity:0}50%{transform:scale(1.1);opacity:1}}
.cadeau-decor{transition:transform .3s cubic-bezier(.3,1.6,.5,1);transform-origin:50% 90%}
.cadeau-decor:hover{transform:rotate(-6deg) translateY(-2px)}
.cadeau-jour{animation:noel-cadeau 2.4s ease-in-out infinite;transform-origin:50% 90%}
@keyframes noel-cadeau{0%,82%,100%{transform:none}86%{transform:rotate(-8deg)}90%{transform:rotate(7deg)}94%{transform:rotate(-4deg)}}
.cadeau-halo{position:absolute;inset:-30%;border-radius:9999px;background:radial-gradient(circle,rgba(220,192,126,.75),rgba(220,192,126,.25) 45%,transparent 70%);animation:noel-halo 2.4s ease-in-out infinite}
@keyframes noel-halo{0%,100%{opacity:.4}50%{opacity:1}}
.noel-entree{animation:noel-entree .8s .3s ease-out both}
@keyframes noel-entree{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion: reduce){
  .noel-neige,.noel-traineau{display:none}
  .sapin-noeuds circle,.sapin-guirlande circle,.sapin-etoile,.flocon-grave,.cadeau-scintille,.cadeau-jour,.cadeau-halo,.noel-entree,.lutin-coucou .lutin-main{animation:none!important}
  .lutin,.cadeau-decor{transition:none}
}
`;
