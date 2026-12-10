"use client";

// LE SAPIN ET SES DOUZE CADEAUX (Martin, 10/12/2026). Celui du jour brille et se trémousse : un clic ouvre le jeu.
// Les passés sont ouverts (le père Noël est passé), les suivants restent fermés. Tout en SVG, sans image à charger.
//
// Deux places, sans jamais décaler la page : dans le blanc du hero sur grand écran (posé en absolu), et en bandeau
// sous les cartes ailleurs — la barre de réservation reste dans le premier écran du téléphone.

import { useId } from "react";
import { CREME, NUIT, OR, jourChiffre, jourLong, type Case, type Noel } from "./useNoel";
import { Lutin } from "./Decor";

function Arbre() {
  /* Un identifiant par sapin : le dégradé d'un sapin masqué (display:none) ne se peint pas ailleurs. */
  const id = `sapin-${useId().replace(/:/g, '')}`;
  return (
    <svg viewBox="0 0 200 230" className="h-full w-full" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b5580" />
          <stop offset="1" stopColor={NUIT} />
        </linearGradient>
      </defs>
      <path d="M100 14 L136 70 L122 70 L156 122 L138 122 L176 182 L24 182 L62 122 L44 122 L78 70 L64 70 Z" fill={`url(#${id})`} />
      {/* La guirlande dorée, en biais d'étage en étage. */}
      <g fill="none" stroke={OR} strokeWidth="2" strokeLinecap="round" opacity=".9">
        <path d="M82 64 Q104 76 124 62" />
        <path d="M66 116 Q102 132 140 112" />
        <path d="M46 172 Q100 194 158 168" />
      </g>
      <g className="boules">
        {[[88, 92, OR], [118, 98, CREME], [74, 146, CREME], [128, 152, OR], [100, 122, "#b8312a"], [58, 170, OR], [148, 172, CREME], [104, 168, "#b8312a"]].map(([x, y, c], i) => (
          <circle key={i} cx={x as number} cy={y as number} r="4.6" fill={c as string} style={{ animationDelay: `${i * 0.45}s` }} />
        ))}
      </g>
      <rect x="90" y="182" width="20" height="20" rx="2" fill="#6b4f2e" />
      <path className="etoile" d="M100 2 l4.6 9.4 10.4 1.5 -7.5 7.3 1.8 10.3 -9.3 -4.9 -9.3 4.9 1.8 -10.3 -7.5 -7.3 10.4 -1.5Z" fill={OR} style={{ transformOrigin: "100px 15px" }} />
    </svg>
  );
}

/** Un cadeau. `ouvert` = déjà tiré : le couvercle est posé à côté. */
export function Cadeau({ c, taille = 30 }: { c: Case; taille?: number }) {
  const corps = c.etat === "du_jour" ? "#b8312a" : c.etat === "passee" ? "#c8bfae" : NUIT;
  const ruban = c.etat === "passee" ? "#ffffff" : OR;
  return (
    <svg viewBox="0 0 40 40" width={taille} height={taille} aria-hidden className={c.etat === "du_jour" ? "cadeau-jour" : ""}>
      {c.etat === "passee" ? (
        <>
          <rect x="6" y="18" width="28" height="18" rx="2" fill={corps} />
          <rect x="17.5" y="18" width="5" height="18" fill={ruban} />
          <rect x="22" y="9" width="16" height="6" rx="1.5" fill={corps} transform="rotate(24 30 12)" />
        </>
      ) : (
        <>
          <path d="M20 12 C15 3 7 6 10 11 C12 14 17 13 20 12 C23 13 28 14 30 11 C33 6 25 3 20 12Z" fill={ruban} />
          <rect x="4" y="12" width="32" height="8" rx="1.5" fill={corps} />
          <rect x="6" y="20" width="28" height="16" rx="2" fill={corps} />
          <rect x="17.5" y="12" width="5" height="24" fill={ruban} />
          <text x="20" y="32" textAnchor="middle" fontSize="9" fontFamily="Georgia, serif" fill="#fff">{jourChiffre(c.jour)}</text>
        </>
      )}
    </svg>
  );
}

function PiedDuSapin({ noel, taille }: { noel: Noel; taille: number }) {
  const e = noel.etat!;
  return (
    <div className="flex flex-wrap justify-center gap-x-1 gap-y-0.5">
      {e.cases.map((c) => c.etat === "du_jour" ? (
        <button key={c.jour} type="button" onClick={noel.ouvrir} aria-label={`Ouvrir le cadeau du ${jourLong(c.jour)}`}
          className="relative rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[#b5934f]">
          <span aria-hidden className="cadeau-halo" />
          <Cadeau c={c} taille={taille + 8} />
        </button>
      ) : (
        <span key={c.jour} title={c.etat === "passee" ? "Le père Noël est passé" : jourLong(c.jour)}>
          <Cadeau c={c} taille={taille} />
        </span>
      ))}
    </div>
  );
}

/** Grand écran : dans le blanc à droite du titre, en absolu (aucun décalage), loin de la barre de réservation. */
export function SapinHero({ noel }: { noel: Noel }) {
  if (!noel.actif) return null;
  return (
    <div className="noel-entree pointer-events-none absolute right-[2.5%] top-24 z-10 hidden w-[200px] xl:block 2xl:right-[6%] 2xl:w-[230px]">
      <div className="pointer-events-auto relative">
        <div className="relative mx-auto h-[170px] w-[150px] 2xl:h-[190px] 2xl:w-[168px]">
          <Arbre />
          <Lutin className="absolute -left-5 bottom-3" cote="gauche" />
        </div>
        <div className="-mt-3"><PiedDuSapin noel={noel} taille={24} /></div>
      </div>
    </div>
  );
}

/** Téléphone et tablette : une fine pastille sous la barre de réservation (Martin, 10/12/2026 : pas de grand sapin
 *  dans la page). Touchée, elle se déplie en douceur sur le sapin compact et ses douze cadeaux ; elle se replie de
 *  même. Elle arrive APRÈS la barre : la barre reste dans le premier écran. */
export function SapinBande({ noel }: { noel: Noel }) {
  if (!noel.actif) return null;
  const { deplie, basculer } = noel;
  const e = noel.etat!;
  return (
    <div className="noel-entree mx-auto mt-4 w-full max-w-md px-1 text-left xl:hidden">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white/90 shadow-sm">
        <button type="button" onClick={basculer} aria-expanded={deplie}
          className="flex w-full items-center gap-3 px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-[#b5934f]">
          <span className="relative h-7 w-6 shrink-0"><Arbre /></span>
          <span className="flex-1 font-serif text-[15px] text-slate-900">Le calendrier de l’Avent</span>
          {noel.duJour && <span className="relative"><span aria-hidden className="cadeau-halo" /><Cadeau c={noel.duJour} taille={24} /></span>}
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden className={`text-slate-400 transition-transform duration-300 ${deplie ? "rotate-180" : ""}`}>
            <path d="M2 4 L6 8 L10 4" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          </svg>
        </button>
        <div className="grid transition-[grid-template-rows] duration-500 ease-out" style={{ gridTemplateRows: deplie ? "1fr" : "0fr" }}>
          <div className="min-h-0 overflow-hidden">
            <div className="flex items-end gap-3 border-t border-slate-100 px-3 pb-3 pt-3">
              <div className="relative h-[104px] w-[90px] shrink-0">
                <Arbre />
                <Lutin className="absolute -right-3 bottom-0" cote="droite" petit />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs text-slate-500">Jusqu’au {jourLong(e.fin)}, un cadeau à ouvrir chaque jour.</div>
                <div className="mt-2 -ml-1"><PiedDuSapin noel={noel} taille={22} /></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
