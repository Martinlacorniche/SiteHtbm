"use client";

// LE SAPIN ET SES DOUZE CADEAUX (Martin, 10/12/2026). Celui du jour brille et se trémousse : un clic ouvre le jeu.
// Les passés sont ouverts (le père Noël est passé), les suivants restent fermés. Tout en SVG, sans image à charger.
//
// Le dessin suit la cigale de la maison : un fil d'or gravé, des facettes et des nœuds, pas un sapin de clip-art.
// Les nœuds et une guirlande de petits points scintillent, doucement.
//
// Deux places, sans jamais décaler la page : dans le blanc du hero sur grand écran (posé en absolu, à droite de la
// barre de réservation), et en pastille repliable sous la barre ailleurs.

import { useId } from "react";
import { CASES_DECOR, CREME, NUIT, OR, jourChiffre, jourLong, type Case, type Noel } from "./useNoel";
import { Lutin } from "./Decor";

const OR_CLAIR = "#dcc07e";
const OR_FONCE = "#9a773a";

/** Le contour à facettes, en trois étages. */
const CONTOUR = "M120 40 L176 116 L136 102 L200 192 L146 174 L220 262 L20 262 L94 174 L40 192 L104 102 L64 116 Z";
/** Les facettes intérieures : des V vers l'axe, comme les ailes de la cigale. */
const FACETTES = [
  "M120 40 L120 262",
  "M64 116 L120 132 L176 116", "M104 102 L120 84 L136 102",
  "M40 192 L120 206 L200 192", "M94 174 L120 150 L146 174",
  "M20 262 L120 238 L220 262",
];
const NOEUDS: [number, number][] = [
  [120, 40], [64, 116], [176, 116], [104, 102], [136, 102], [40, 192], [200, 192], [94, 174], [146, 174], [20, 262], [220, 262],
  [120, 84], [120, 132], [120, 150], [120, 206], [120, 238],
];
/** La guirlande : des points sur une courbe par étage. */
const GUIRLANDES: [number, number, number, number, number, number, number][] = [
  [103, 72, 120, 86, 137, 72, 5],
  [93, 124, 120, 144, 147, 124, 6],
  [78, 196, 120, 220, 162, 196, 8],
  [50, 240, 120, 262, 190, 240, 10],
];
const pointsDe = ([x0, y0, cx, cy, x1, y1, n]: (typeof GUIRLANDES)[number]) =>
  Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n;
    return [(1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y1];
  });

/** L'étoile : cinq branches au trait, rayons vers le centre. */
function Etoile({ x, y, r }: { x: number; y: number; r: number }) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.42 : r;
    return [x + rr * Math.cos(a), y + rr * Math.sin(a)];
  });
  return (
    <g className="sapin-etoile" style={{ transformOrigin: `${x}px ${y}px` }}>
      <path d={`M${pts.map((p) => p.map((v) => v.toFixed(1)).join(" ")).join(" L")} Z`} fill={OR} fillOpacity=".18" />
      {pts.filter((_, i) => i % 2 === 0).map(([px, py], i) => <line key={i} x1={x} y1={y} x2={px} y2={py} />)}
      <circle cx={x} cy={y} r="2.2" fill={OR_CLAIR} stroke="none" />
    </g>
  );
}

export function Arbre({ icone = false }: { icone?: boolean }) {
  /* Un identifiant par sapin : le dégradé d'un sapin masqué (display:none) ne se peint pas ailleurs. */
  const id = `sapin-${useId().replace(/:/g, "")}`;
  const trait = `url(#${id})`;
  return (
    <svg viewBox="0 0 240 300" className="h-full w-full overflow-visible" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor={OR_CLAIR} />
          <stop offset=".55" stopColor={OR} />
          <stop offset="1" stopColor={OR_FONCE} />
        </linearGradient>
      </defs>
      <g fill="none" stroke={trait} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke">
        <path d={CONTOUR} strokeWidth={icone ? 1.4 : 1.5} vectorEffect="non-scaling-stroke" />
        {!icone && FACETTES.map((d) => <path key={d} d={d} strokeWidth="0.9" opacity=".75" vectorEffect="non-scaling-stroke" />)}
        <path d="M110 262 L110 284 L130 284 L130 262" strokeWidth={icone ? 1.4 : 1.3} vectorEffect="non-scaling-stroke" />
        <g strokeWidth={icone ? 1.4 : 1.1}><Etoile x={120} y={20} r={icone ? 20 : 15} /></g>
      </g>
      {!icone && (
        <>
          <g className="sapin-noeuds">
            {NOEUDS.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3" fill={OR} style={{ animationDelay: `${(i * 0.73) % 5}s` }} />)}
          </g>
          <g className="sapin-guirlande">
            {GUIRLANDES.flatMap((g, k) => pointsDe(g).map(([x, y], i) => (
              <circle key={`${k}-${i}`} cx={x} cy={y} r="1.6" fill={i % 3 === 1 ? "#fff6dc" : OR_CLAIR} style={{ animationDelay: `${((k * 7 + i) * 0.41) % 3.2}s` }} />
            )))}
          </g>
        </>
      )}
    </svg>
  );
}

/** Un cadeau, bleu nuit ou crème, ruban d'or. `passee` = déjà tiré : le couvercle est posé à côté. */
export function Cadeau({ c, taille }: { c: Case; taille?: number }) {
  const nuit = c.rang % 2 === 0;
  const corps = nuit ? NUIT : CREME;
  const chiffre = nuit ? "#f6ecd2" : NUIT;
  const bord = nuit ? "none" : "#d9ccb0";
  const dims = taille ? { width: taille, height: taille * 1.1 } : { className: "h-auto w-full" };
  return (
    <svg viewBox="0 0 40 44" {...dims} aria-hidden className={`${c.etat === "du_jour" ? "cadeau-jour" : ""} ${"className" in dims ? dims.className : ""} overflow-visible`}>
      {c.etat === "passee" ? (
        <g opacity=".5">
          <rect x="6" y="22" width="28" height="19" rx="2" fill={corps} stroke={bord} strokeWidth=".8" />
          <rect x="18" y="22" width="4" height="19" fill={OR} />
          <g transform="rotate(26 30 14)">
            <rect x="22" y="11" width="17" height="6" rx="1.5" fill={corps} stroke={bord} strokeWidth=".8" />
            <rect x="28.5" y="11" width="4" height="6" fill={OR} />
          </g>
        </g>
      ) : (
        <>
          <path d="M20 14 C14.5 4 6.5 7 9.5 12.5 C11.5 15.5 17 15 20 14 C23 15 28.5 15.5 30.5 12.5 C33.5 7 25.5 4 20 14Z" fill="none" stroke={OR} strokeWidth="1.6" />
          <rect x="4" y="14" width="32" height="8" rx="1.5" fill={corps} stroke={bord} strokeWidth=".8" />
          <rect x="6" y="22" width="28" height="19" rx="2" fill={corps} stroke={bord} strokeWidth=".8" />
          <rect x="18" y="14" width="4" height="27" fill={OR} />
          {c.jour && <text x="12" y="35.5" textAnchor="middle" fontSize="8.5" fontFamily="Georgia, serif" fill={chiffre}>{jourChiffre(c.jour)}</text>}
          {c.etat === "du_jour" && <path className="cadeau-scintille" d="M33 4 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2Z" fill={OR_CLAIR} style={{ transformOrigin: "33px 8px" }} />}
        </>
      )}
    </svg>
  );
}

function PiedDuSapin({ noel, taille, colonnes, langue = "fr" }: { noel: Noel; taille?: number; colonnes?: number; langue?: "fr" | "en" }) {
  /* En mode décor, douze paquets fermés, sans date, que rien n'ouvre. */
  const lesCases = noel.etat?.cases ?? CASES_DECOR;
  const grille = colonnes ? { display: "grid", gridTemplateColumns: `repeat(${colonnes}, minmax(0, 1fr))` } : undefined;
  return (
    <div className={colonnes ? "gap-x-[6%] gap-y-1.5" : "flex flex-wrap justify-center gap-x-1 gap-y-0.5"} style={grille}>
      {lesCases.map((c) => c.etat === "du_jour" && noel.actif ? (
        <button key={c.jour} type="button" onClick={noel.ouvrir} aria-label={langue === "en" ? `Open the gift for ${jourLong(c.jour, "en")}` : `Ouvrir le cadeau du ${jourLong(c.jour)}`}
          className="relative rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[#b5934f]">
          <span aria-hidden className="cadeau-halo" />
          <span className="relative block"><Cadeau c={c} taille={taille && taille + 6} /></span>
        </button>
      ) : (
        <span key={c.rang} className={`block ${noel.actif ? "" : "cadeau-decor"}`} title={!c.jour ? undefined : c.etat === "passee" ? (langue === "en" ? "Santa has been" : "Le père Noël est passé") : jourLong(c.jour, langue)}>
          <Cadeau c={c} taille={taille} />
        </span>
      ))}
    </div>
  );
}

/** Grand écran : dans le blanc à droite, centré entre le bord de la barre de réservation (768 px au centre) et le bord
 *  de la page. Sa largeur suit ce blanc : il ne chevauche ni le titre, ni la barre, ni les cartes des hôtels. */
export function SapinHero({ noel, langue = "fr" }: { noel: Noel; langue?: "fr" | "en" }) {
  if (!noel.visible) return null;
  return (
    <>
      <div className="noel-entree pointer-events-none absolute top-[92px] z-10 hidden -translate-x-1/2 xl:block"
        style={{ left: "calc(75% + 192px)", width: "min(280px, calc(50% - 424px))" }}>
        <div className="pointer-events-auto relative">
          <div className="relative mx-auto aspect-[4/5] w-full">
            <Arbre />
            <Lutin className="absolute bottom-[4%] left-[6%]" cote="gauche" />
          </div>
          <div className="mx-auto -mt-1 w-[86%]"><PiedDuSapin noel={noel} colonnes={4} langue={langue} /></div>
        </div>
      </div>
      {/* Le contrepoids à gauche : trois flocons gravés, le même fil d'or. */}
      <div aria-hidden className="noel-entree pointer-events-none absolute top-[150px] z-10 hidden -translate-x-1/2 xl:block"
        style={{ left: "calc(25% - 192px)", width: "min(150px, calc(25% - 212px))" }}>
        <svg viewBox="0 0 150 190" className="h-auto w-full overflow-visible">
          <Flocon x={46} y={40} r={30} delai={0} />
          <Flocon x={112} y={98} r={18} delai={1.6} />
          <Flocon x={56} y={158} r={13} delai={3.1} />
        </svg>
      </div>
    </>
  );
}

function Flocon({ x, y, r, delai }: { x: number; y: number; r: number; delai: number }) {
  return (
    <g className="flocon-grave" style={{ transformOrigin: `${x}px ${y}px`, animationDelay: `${delai}s` }} fill="none" stroke={OR} strokeLinecap="round">
      {Array.from({ length: 6 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 60} ${x} ${y})`} strokeWidth="1.1" vectorEffect="non-scaling-stroke">
          <line x1={x} y1={y} x2={x} y2={y - r} vectorEffect="non-scaling-stroke" />
          <path d={`M${x - r * 0.22} ${y - r * 0.72} L${x} ${y - r * 0.5} L${x + r * 0.22} ${y - r * 0.72}`} vectorEffect="non-scaling-stroke" />
          <circle cx={x} cy={y - r} r="1.8" fill={OR} stroke="none" />
        </g>
      ))}
      <polygon points={Array.from({ length: 6 }, (_, i) => { const a = (i * Math.PI) / 3; return `${(x + r * 0.28 * Math.sin(a)).toFixed(1)},${(y - r * 0.28 * Math.cos(a)).toFixed(1)}`; }).join(" ")} strokeWidth="1" vectorEffect="non-scaling-stroke" />
    </g>
  );
}

/** Téléphone et tablette : une fine pastille sous la barre de réservation (Martin, 10/12/2026 : pas de grand sapin
 *  dans la page). Touchée, elle se déplie en douceur sur le sapin compact et ses douze cadeaux ; elle se replie de
 *  même. Elle arrive APRÈS la barre : la barre reste dans le premier écran. */
export function SapinBande({ noel, langue = "fr" }: { noel: Noel; langue?: "fr" | "en" }) {
  if (!noel.actif) return null;
  const { deplie, basculer } = noel;
  const e = noel.etat!;
  return (
    <div className="noel-entree mx-auto mt-4 w-full max-w-md px-1 text-left xl:hidden">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white/90 shadow-sm">
        <button type="button" onClick={basculer} aria-expanded={deplie}
          className="flex w-full items-center gap-3 px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-[#b5934f]">
          <span className="relative h-8 w-7 shrink-0"><Arbre icone /></span>
          <span className="flex-1 font-serif text-[15px] text-slate-900">{langue === "en" ? "The Advent calendar" : "Le calendrier de l’Avent"}</span>
          {noel.duJour && <span className="relative"><span aria-hidden className="cadeau-halo" /><span className="relative block"><Cadeau c={noel.duJour} taille={24} /></span></span>}
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden className={`text-slate-400 transition-transform duration-300 ${deplie ? "rotate-180" : ""}`}>
            <path d="M2 4 L6 8 L10 4" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          </svg>
        </button>
        <div className="grid transition-[grid-template-rows] duration-500 ease-out" style={{ gridTemplateRows: deplie ? "1fr" : "0fr" }}>
          <div className="min-h-0 overflow-hidden">
            <div className="flex items-end gap-3 border-t border-slate-100 px-3 pb-3 pt-3">
              <div className="relative h-[118px] w-[94px] shrink-0">
                <Arbre />
                <Lutin className="absolute -right-3 bottom-0" cote="droite" petit />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs text-slate-500">{langue === "en" ? `Until ${jourLong(e.fin, "en")}, a gift to open every day.` : `Jusqu’au ${jourLong(e.fin)}, un cadeau à ouvrir chaque jour.`}</div>
                <div className="mt-2"><PiedDuSapin noel={noel} colonnes={6} langue={langue} /></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
