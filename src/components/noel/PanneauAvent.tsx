"use client";

// LE PANNEAU DU CADEAU DU JOUR (Martin, 10/12/2026) : le paquet s'ouvre (ruban, couvercle, un éclat), la
// mini-mosaïque sort, puis le client tente sa chance avec son nom et sa chambre — vérifiés chez NWH — et choisit
// d'apprendre le résultat par mail ou sous le sapin. Feuille du bas plein écran sur téléphone, carte centrée
// ailleurs ; Échap, le voile ou la croix la referment. Pas de fenêtre du navigateur.

import { useEffect, useState } from "react";
import { useModale } from "@/hooks/useModale";
import { NUIT, OR, jourChiffre, jourLong, type Noel } from "./useNoel";

function MiniSvg({ grille, palette, taille }: { grille: string[]; palette: Record<string, string>; taille: number }) {
  const w = Math.max(...grille.map((r) => r.length)), h = grille.length;
  const c = taille / Math.max(w, h);
  return (
    <svg width={w * c} height={h * c} viewBox={`0 0 ${w} ${h}`} aria-hidden>
      {grille.flatMap((r, y) => [...r].map((k, x) => palette[k]
        ? <rect key={`${x}-${y}`} x={x + 0.06} y={y + 0.06} width={0.88} height={0.88} rx={0.12} fill={palette[k]} />
        : null))}
    </svg>
  );
}

function GrandPaquet({ jour, ouvert }: { jour: number; ouvert: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
      <g className={ouvert ? "couvercle-part" : ""} style={{ transformOrigin: "50px 30px" }}>
        <path d="M50 26 C40 8 24 12 30 22 C34 28 44 27 50 26 C56 27 66 28 70 22 C76 12 60 8 50 26Z" fill={OR} className={ouvert ? "" : "noeud"} style={{ transformOrigin: "50px 26px" }} />
        <rect x="14" y="26" width="72" height="16" rx="3" fill="#b8312a" />
        <rect x="45" y="26" width="10" height="16" fill={OR} />
      </g>
      <rect x="18" y="42" width="64" height="48" rx="3" fill="#b8312a" />
      <rect x="45" y="42" width="10" height="48" fill={OR} />
      {!ouvert && <text x="50" y="74" textAnchor="middle" fontSize="20" fontFamily="Georgia, serif" fill="#fff">{jour}</text>}
    </svg>
  );
}

export function PanneauAvent({ noel }: { noel: Noel }) {
  const ouverte = noel.panneau && noel.actif;
  const ref = useModale<HTMLDivElement>(ouverte, noel.fermer);
  const [paquetOuvert, setPaquetOuvert] = useState(false);
  const [nom, setNom] = useState("");
  const [chambre, setChambre] = useState("");
  const [mode, setMode] = useState<"mail" | "sapin" | null>(null);
  const [email, setEmail] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [inscrit, setInscrit] = useState(false);

  useEffect(() => { if (!ouverte) setPaquetOuvert(false); }, [ouverte]);
  if (!ouverte) return null;

  const e = noel.etat!;
  const duJour = noel.duJour;
  const dejaJoue = inscrit || e.aJoueAujourdhui;
  const pret = nom.trim().length >= 2 && chambre.trim().length >= 1 && !!mode && (mode === "sapin" || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()));

  const participer = async () => {
    if (!mode || envoi) return;
    setEnvoi(true); setErreur(null);
    try {
      const r = await fetch(`/api/avent?h=${encodeURIComponent(noel.slug)}`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ nom, chambre, mode, email: mode === "mail" ? email : null, jeton: noel.jeton }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErreur(d.error || "La participation n’a pas pu être enregistrée."); return; }
      setInscrit(true);
    } catch { setErreur("Le calendrier ne répond pas pour l’instant. Réessayez dans un moment."); }
    finally { setEnvoi(false); }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[#00263d]/55 backdrop-blur-[2px] md:items-center md:p-6" onClick={noel.fermer}>
      <style>{CSS_PANNEAU}</style>
      <div ref={ref} role="dialog" aria-modal="true" aria-label="Le calendrier de l’Avent" tabIndex={-1} onClick={(ev) => ev.stopPropagation()}
        className="panneau-avent relative flex h-[100dvh] w-full flex-col overflow-y-auto text-white outline-none md:h-auto md:max-h-[92vh] md:max-w-lg md:rounded-[28px]"
        style={{ background: `radial-gradient(120% 70% at 50% 0%, #0b5580 0%, ${NUIT} 60%, #00263d 100%)` }}>
        <button type="button" onClick={noel.fermer} aria-label="Fermer"
          className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20">
          <svg viewBox="0 0 12 12" width="14" height="14"><path d="M2 2 L10 10 M10 2 L2 10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
        </button>

        <div className="px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(2.5rem,env(safe-area-inset-top))]">
          <div className="text-center">
            <div className="text-[11px] uppercase tracking-[0.3em]" style={{ color: OR }}>{e.hotel}</div>
            <h2 className="mt-2 font-serif text-3xl leading-tight">Le calendrier de l’Avent</h2>
          </div>

          {e.dernier?.resultat === "gagne" && (
            <div className="mt-5 rounded-2xl border p-4 text-center" style={{ borderColor: OR, background: "rgba(181,147,79,.14)" }}>
              <div className="font-serif text-xl" style={{ color: "#f3dfae" }}>Le père Noël est passé : c’est vous&nbsp;!</div>
              <p className="mt-1.5 text-sm text-white/85">Votre cadeau vous attend sous le sapin de la réception, dans le paquet marqué {e.dernier.chambre}.</p>
            </div>
          )}
          {e.dernier?.resultat === "perdu" && (
            <div className="mt-5 rounded-2xl border border-white/15 bg-white/5 p-4 text-center">
              <div className="font-serif text-lg">Le père Noël est passé…</div>
              <p className="mt-1 text-sm text-white/75">Ce n’était pas pour vous cette fois. {duJour ? "Nouvelle chance aujourd’hui\u00a0!" : ""}</p>
            </div>
          )}

          {duJour ? (
            <div className="mt-6 flex flex-col items-center">
              <button type="button" onClick={() => setPaquetOuvert(true)} disabled={paquetOuvert}
                aria-label={paquetOuvert ? `Cadeau du ${jourLong(duJour.jour)} ouvert` : `Ouvrir le cadeau du ${jourLong(duJour.jour)}`}
                className={`relative mt-10 h-44 w-44 ${paquetOuvert ? "" : "paquet-a-ouvrir cursor-pointer"}`}>
                {/* La mosaïque sort du paquet : derrière la boîte, elle monte au-dessus d'elle. */}
                <div className={`absolute inset-x-0 -top-10 z-0 flex h-[96px] items-end justify-center ${paquetOuvert ? "mini-sort" : "opacity-0"}`}>
                  {duJour.mini && <MiniSvg grille={duJour.mini.grille} palette={e.palette} taille={92} />}
                </div>
                <div className="relative z-10 h-full w-full"><GrandPaquet jour={jourChiffre(duJour.jour)} ouvert={paquetOuvert} /></div>
                {paquetOuvert && <span aria-hidden className="eclat" />}
              </button>
              {!paquetOuvert ? (
                <p className="mt-3 text-white/80">Le cadeau du {jourLong(duJour.jour)} vous attend.</p>
              ) : duJour.mini && (
                <div className="apparait mt-3 max-w-sm text-center">
                  <div className="font-serif text-2xl" style={{ color: "#f3dfae" }}>{duJour.mini.titre}</div>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-white/80">{duJour.mini.description}</p>
                  <p className="mt-2 text-sm text-white/60">Une mini-mosaïque à assembler vous-même, carreau par carreau.</p>
                </div>
              )}
            </div>
          ) : (
            <p className="mt-8 text-center text-white/80">Le père Noël a terminé sa tournée. Joyeuses fêtes&nbsp;!</p>
          )}

          {duJour && paquetOuvert && (
            <div className="apparait mt-6 rounded-2xl border border-white/15 bg-white/[.07] p-4">
              {dejaJoue ? (
                <div className="text-center">
                  <div className="font-serif text-xl">C’est noté&nbsp;!</div>
                  <p className="mt-1 text-white/80">Le père Noël passe à minuit. Revenez demain pour le prochain cadeau.</p>
                </div>
              ) : (
                <form onSubmit={(ev) => { ev.preventDefault(); void participer(); }} className="space-y-3">
                  <div className="font-serif text-xl">Tenter ma chance</div>
                  <div className="grid grid-cols-[1fr_6.5rem] gap-2">
                    <input value={nom} onChange={(ev) => setNom(ev.target.value)} placeholder="Votre nom" autoComplete="family-name"
                      className="h-12 min-w-0 rounded-xl border border-white/20 bg-white/95 px-3 text-base text-slate-900 outline-none focus:border-[#b5934f]" />
                    <input value={chambre} onChange={(ev) => setChambre(ev.target.value)} placeholder="Chambre" inputMode="numeric"
                      className="h-12 min-w-0 rounded-xl border border-white/20 bg-white/95 px-3 text-base text-slate-900 outline-none focus:border-[#b5934f]" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {([["mail", "Découvrir la surprise par mail"], ["sapin", "Découvrir sous le sapin"]] as const).map(([v, t]) => (
                      <button key={v} type="button" onClick={() => setMode(v)} aria-pressed={mode === v}
                        className={`min-h-12 rounded-xl border px-3 py-2 text-sm font-medium leading-snug transition-colors ${mode === v ? "border-[#b5934f] bg-[#b5934f] text-[#01263d]" : "border-white/25 text-white hover:bg-white/10"}`}>
                        {t}
                      </button>
                    ))}
                  </div>
                  {mode === "mail" && (
                    <input value={email} onChange={(ev) => setEmail(ev.target.value)} placeholder="Votre adresse mail" type="email" autoComplete="email"
                      className="h-12 w-full rounded-xl border border-white/20 bg-white/95 px-3 text-base text-slate-900 outline-none focus:border-[#b5934f]" />
                  )}
                  {mode === "sapin" && <p className="text-sm text-white/70">Si c’est vous, un paquet au numéro de votre chambre vous attendra demain matin sous le sapin de la réception.</p>}
                  {erreur && <p className="rounded-lg bg-rose-500/20 px-3 py-2 text-sm text-rose-100">{erreur}</p>}
                  <button type="submit" disabled={!pret || envoi}
                    className="h-12 w-full rounded-xl text-base font-semibold text-[#01263d] transition-opacity disabled:opacity-40" style={{ background: OR }}>
                    {envoi ? "Un instant…" : "Je participe"}
                  </button>
                </form>
              )}
            </div>
          )}

          <details className="mt-8 text-sm text-white/70">
            <summary className="cursor-pointer text-center underline decoration-white/30 underline-offset-4">Règlement du jeu</summary>
            <div className="mt-3 space-y-2 leading-relaxed">
              <p><strong className="text-white/90">Organisateur.</strong> {e.hotel}, pour ses clients.</p>
              <p><strong className="text-white/90">Dates.</strong> Du {jourLong(e.debut)} au {jourLong(e.fin)} : un cadeau à ouvrir chaque jour.</p>
              <p><strong className="text-white/90">Qui peut jouer.</strong> Les clients présents à l’hôtel le jour de leur participation. Le nom et le numéro de chambre sont vérifiés auprès de la réception. Une participation par chambre et par jour.</p>
              <p><strong className="text-white/90">Lot.</strong> Chaque jour, la mini-mosaïque que montre le cadeau du jour, à assembler soi-même. Elle n’est ni échangeable, ni remboursable.</p>
              <p><strong className="text-white/90">Tirage.</strong> Chaque nuit à minuit, un gagnant est tiré au sort, automatiquement, parmi les participations du jour.</p>
              <p><strong className="text-white/90">Résultat.</strong> Par mail pour qui l’a demandé, ou sous le sapin de la réception, où le lot attend dans un paquet au numéro de la chambre gagnante.</p>
              <p><strong className="text-white/90">Vos données.</strong> Le nom et la chambre servent à vérifier la participation ; l’adresse mail, seulement à prévenir le gagnant. Elle est effacée à la fin du jeu.</p>
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}

const CSS_PANNEAU = `
.panneau-avent{animation:panneau-monte .45s cubic-bezier(.2,.8,.2,1) both}
@keyframes panneau-monte{from{transform:translateY(24px);opacity:0}to{transform:none;opacity:1}}
.paquet-a-ouvrir .noeud{animation:noeud 2.6s ease-in-out infinite}
@keyframes noeud{0%,100%{transform:scale(1)}50%{transform:scale(1.08) rotate(-2deg)}}
.couvercle-part{animation:couvercle .9s cubic-bezier(.3,.7,.3,1) forwards}
@keyframes couvercle{0%{transform:none}35%{transform:translateY(-14px) rotate(-4deg)}100%{transform:translate(-34px,-70px) rotate(-38deg);opacity:0}}
.mini-sort{animation:sort .9s .45s cubic-bezier(.2,.8,.2,1.2) both}
@keyframes sort{from{transform:translateY(110px) scale(.7);opacity:0}to{transform:none;opacity:1}}
.eclat{position:absolute;left:50%;top:38%;width:10px;height:10px;margin:-5px;border-radius:9999px;box-shadow:0 -40px 0 -2px #f3dfae,28px -28px 0 -3px #fff,40px 0 0 -2px #f3dfae,28px 28px 0 -3px #fff,-28px 28px 0 -3px #fff,-40px 0 0 -2px #f3dfae,-28px -28px 0 -3px #fff;animation:eclat 1s .3s ease-out both}
@keyframes eclat{from{transform:scale(.2);opacity:1}to{transform:scale(1.8);opacity:0}}
.apparait{animation:apparait .6s .7s ease-out both}
@keyframes apparait{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){
  .panneau-avent,.paquet-a-ouvrir .noeud,.couvercle-part,.mini-sort,.eclat,.apparait{animation:none!important}
  .couvercle-part{opacity:0}
}
`;
