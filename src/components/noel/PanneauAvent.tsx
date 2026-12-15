"use client";

// LE PANNEAU DU CADEAU DU JOUR (Martin, 10/12/2026) : le paquet s'ouvre (couvercle, étincelles) sur un point
// d'interrogation doré — 🔑 LE CADEAU NE SE RÉVÈLE PAS : ni nom, ni dessin, ni description, ni le jour même, ni après,
// ni au perdant. Seul le gagnant le découvre, dans son mail ou sous le sapin. Puis le client tente sa chance avec son nom et sa chambre — vérifiés chez NWH — et choisit
// d'apprendre le résultat par mail ou sous le sapin. Feuille du bas plein écran sur téléphone, carte centrée
// ailleurs ; Échap, le voile ou la croix la referment. Pas de fenêtre du navigateur.

import { useEffect, useState } from "react";
import { useModale } from "@/hooks/useModale";
import { NUIT, OR, jourChiffre, jourLong, type Noel } from "./useNoel";

function GrandPaquet({ jour, ouvert }: { jour: number; ouvert: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
      <g className={ouvert ? "couvercle-part" : ""} style={{ transformOrigin: "50px 30px" }}>
        <path d="M50 26 C40 8 24 12 30 22 C34 28 44 27 50 26 C56 27 66 28 70 22 C76 12 60 8 50 26Z" fill={OR} className={ouvert ? "" : "noeud"} style={{ transformOrigin: "50px 26px" }} />
        <rect x="14" y="26" width="72" height="16" rx="3" fill="#0b4d74" stroke={OR} strokeWidth=".8" />
        <rect x="45" y="26" width="10" height="16" fill={OR} />
      </g>
      <rect x="18" y="42" width="64" height="48" rx="3" fill="#0b4d74" stroke={OR} strokeWidth=".8" />
      <rect x="45" y="42" width="10" height="48" fill={OR} />
      {!ouvert && <text x="31" y="72" textAnchor="middle" fontSize="16" fontFamily="Georgia, serif" fill="#f3dfae">{jour}</text>}
    </svg>
  );
}

/** Les étincelles de l'ouverture : des petites étoiles d'or qui fusent du paquet et s'éteignent. */
function Etincelles() {
  return (
    <span aria-hidden>
      {Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2 - Math.PI / 2, d = 70 + (i % 3) * 26;
        return (
          <svg key={i} viewBox="0 0 10 10" className="etincelle"
            style={{ ["--x" as string]: `${Math.cos(a) * d}px`, ["--y" as string]: `${Math.sin(a) * d - 20}px`, ["--d" as string]: `${0.3 + (i % 4) * 0.06}s` }}>
            <path d="M5 0 L6.1 3.9 L10 5 L6.1 6.1 L5 10 L3.9 6.1 L0 5 L3.9 3.9Z" fill={i % 2 ? "#fff6dc" : "#dcc07e"} />
          </svg>
        );
      })}
    </span>
  );
}

// La version anglaise (Martin, 15/12/2026 : « le jeu de l'Avent n'a pas de version anglaise ») : le panneau suit le
// sélecteur FR/EN de l'accueil.
const TEXTES = {
  fr: {
    titre: "Le calendrier de l’Avent", fermer: "Fermer",
    gagneTitre: "Le père Noël est passé : c’est vous\u00a0!",
    gagneTexte: (ch: string) => `Votre cadeau vous attend sous le sapin de la réception, dans le paquet marqué ${ch}.`,
    perduTitre: "Le père Noël est passé…", perduTexte: "Ce n’était pas pour vous cette fois.", nouvelleChance: "Nouvelle chance aujourd’hui\u00a0!",
    cadeauOuvert: (j: string) => `Cadeau du ${j} ouvert`, ouvrirCadeau: (j: string) => `Ouvrir le cadeau du ${j}`,
    attend: (j: string) => `Le cadeau du ${j} vous attend.`,
    surprise: "Une surprise\u00a0!", secret: "Le père Noël garde le secret : seul le gagnant découvrira ce que cache ce paquet.",
    fini: "Le père Noël a terminé sa tournée. Joyeuses fêtes\u00a0!",
    note: "C’est noté\u00a0!", ceSoir: "Le père Noël passe ce soir à 23\u00a0h\u00a059. Demain, un nouveau paquet\u00a0: vous pouvez jouer chaque jour.",
    favori: "Petit conseil de lutin\u00a0: mettez le site en favori ⭐ C’est ici, en direct, qu’on est le moins cher\u00a0😉",
    dejaPasse: "Le père Noël est déjà passé ce soir", demain: "Revenez demain pour le prochain cadeau\u00a0: on joue chaque jour\u00a0!",
    tenter: "Tenter ma chance", chaqueJour: "Un paquet par jour\u00a0: vous pouvez jouer chaque jour.",
    nom: "Votre nom", chambre: "Chambre", parMail: "Découvrir la surprise par mail", sousSapin: "Découvrir sous le sapin",
    email: "Votre adresse mail", sapinTexte: "Si c’est vous, un paquet au numéro de votre chambre vous attendra demain matin sous le sapin de la réception.",
    instant: "Un instant…", participe: "Je participe",
    erreurEnvoi: "La participation n’a pas pu être enregistrée.", erreurReseau: "Le calendrier ne répond pas pour l’instant. Réessayez dans un moment.",
    reglement: "Règlement du jeu",
  },
  en: {
    titre: "The Advent calendar", fermer: "Close",
    gagneTitre: "Santa has been: it’s you!",
    gagneTexte: (ch: string) => `Your gift is waiting under the tree at reception, in the parcel marked ${ch}.`,
    perduTitre: "Santa has been…", perduTexte: "Not this time.", nouvelleChance: "New chance today!",
    cadeauOuvert: (j: string) => `Gift for ${j} opened`, ouvrirCadeau: (j: string) => `Open the gift for ${j}`,
    attend: (j: string) => `The gift for ${j} is waiting for you.`,
    surprise: "A surprise!", secret: "Santa keeps the secret: only the winner will find out what’s inside.",
    fini: "Santa has finished his rounds. Happy holidays!",
    note: "You’re in!", ceSoir: "Santa comes by tonight at 11:59 pm. Tomorrow, a new parcel: you can play every day.",
    favori: "A little elf’s tip: bookmark this site ⭐ Booking direct, right here, is always the best price 😉",
    dejaPasse: "Santa has already been tonight", demain: "Come back tomorrow for the next gift: you can play every day!",
    tenter: "Try my luck", chaqueJour: "One parcel a day: you can play every day.",
    nom: "Your name", chambre: "Room", parMail: "Find out by email", sousSapin: "Find out under the tree",
    email: "Your email address", sapinTexte: "If it’s you, a parcel with your room number will be waiting under the tree at reception tomorrow morning.",
    instant: "One moment…", participe: "Count me in",
    erreurEnvoi: "Your entry could not be saved.", erreurReseau: "The calendar isn’t responding right now. Please try again in a moment.",
    reglement: "Game rules",
  },
};

export function PanneauAvent({ noel, langue = "fr" }: { noel: Noel; langue?: "fr" | "en" }) {
  const T = TEXTES[langue];
  const jl = (j: string) => jourLong(j, langue);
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
      if (!r.ok) { setErreur((langue === "fr" && d.error) || T.erreurEnvoi); return; }
      setInscrit(true);
    } catch { setErreur(T.erreurReseau); }
    finally { setEnvoi(false); }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[#00263d]/55 backdrop-blur-[2px] md:items-center md:p-6" onClick={noel.fermer}>
      <style>{CSS_PANNEAU}</style>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={T.titre} tabIndex={-1} onClick={(ev) => ev.stopPropagation()}
        className="panneau-avent relative flex h-[100dvh] w-full flex-col overflow-y-auto text-white outline-none md:h-auto md:max-h-[92vh] md:max-w-lg md:rounded-[28px]"
        style={{ background: `radial-gradient(120% 70% at 50% 0%, #0b5580 0%, ${NUIT} 60%, #00263d 100%)` }}>
        <button type="button" onClick={noel.fermer} aria-label={T.fermer}
          className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20">
          <svg viewBox="0 0 12 12" width="14" height="14"><path d="M2 2 L10 10 M10 2 L2 10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
        </button>

        <div className="px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(2.5rem,env(safe-area-inset-top))]">
          <div className="text-center">
            <div className="text-[11px] uppercase tracking-[0.3em]" style={{ color: OR }}>{e.hotel}</div>
            <h2 className="mt-2 font-serif text-3xl leading-tight">{T.titre}</h2>
          </div>

          {e.dernier?.resultat === "gagne" && (
            <div className="mt-5 rounded-2xl border p-4 text-center" style={{ borderColor: OR, background: "rgba(181,147,79,.14)" }}>
              <div className="font-serif text-xl" style={{ color: "#f3dfae" }}>{T.gagneTitre}</div>
              <p className="mt-1.5 text-sm text-white/85">{T.gagneTexte(String(e.dernier.chambre))}</p>
            </div>
          )}
          {e.dernier?.resultat === "perdu" && (
            <div className="mt-5 rounded-2xl border border-white/15 bg-white/5 p-4 text-center">
              <div className="font-serif text-lg">{T.perduTitre}</div>
              <p className="mt-1 text-sm text-white/75">{T.perduTexte} {duJour ? T.nouvelleChance : ""}</p>
            </div>
          )}

          {duJour ? (
            <div className="mt-6 flex flex-col items-center">
              <button type="button" onClick={() => setPaquetOuvert(true)} disabled={paquetOuvert}
                aria-label={paquetOuvert ? T.cadeauOuvert(jl(duJour.jour)) : T.ouvrirCadeau(jl(duJour.jour))}
                className={`relative mt-10 h-44 w-44 ${paquetOuvert ? "" : "paquet-a-ouvrir cursor-pointer"}`}>
                {/* Ce qui sort du paquet : un point d'interrogation doré, jamais le cadeau. */}
                <div className={`absolute inset-x-0 -top-12 z-0 flex h-[100px] items-end justify-center ${paquetOuvert ? "mystere-sort" : "opacity-0"}`}>
                  <span className="mystere font-serif text-[88px] leading-none" style={{ color: "#f3dfae" }}>?</span>
                </div>
                <div className="relative z-10 h-full w-full"><GrandPaquet jour={jourChiffre(duJour.jour)} ouvert={paquetOuvert} /></div>
                {paquetOuvert && <Etincelles />}
              </button>
              {!paquetOuvert ? (
                <p className="mt-3 text-white/80">{T.attend(jl(duJour.jour))}</p>
              ) : (
                <div className="apparait mt-3 max-w-sm text-center">
                  <div className="font-serif text-2xl" style={{ color: "#f3dfae" }}>{T.surprise}</div>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-white/80">{T.secret}</p>
                </div>
              )}
            </div>
          ) : (
            <p className="mt-8 text-center text-white/80">{T.fini}</p>
          )}

          {duJour && paquetOuvert && (
            <div className="apparait mt-6 rounded-2xl border border-white/15 bg-white/[.07] p-4">
              {dejaJoue ? (
                <div className="text-center">
                  <div className="font-serif text-xl">{T.note}</div>
                  <p className="mt-1 text-white/80">{T.ceSoir}</p>
                  {/* Martin, 15/12/2026 : « un petit mot rigolo, pensez à mettre le site en favori, on est moins cher ici en direct ». */}
                  <p className="mt-3 text-sm text-[#f3dfae]">{T.favori}</p>
                </div>
              ) : e.cloture ? (
                <div className="text-center">
                  <div className="font-serif text-xl">{T.dejaPasse}</div>
                  <p className="mt-1 text-white/80">{T.demain}</p>
                </div>
              ) : (
                <form onSubmit={(ev) => { ev.preventDefault(); void participer(); }} className="space-y-3">
                  <div>
                    <div className="font-serif text-xl">{T.tenter}</div>
                    <p className="mt-0.5 text-sm text-white/70">{T.chaqueJour}</p>
                  </div>
                  <div className="grid grid-cols-[1fr_6.5rem] gap-2">
                    <input value={nom} onChange={(ev) => setNom(ev.target.value)} placeholder={T.nom} autoComplete="family-name"
                      className="h-12 min-w-0 rounded-xl border border-white/20 bg-white/95 px-3 text-base text-slate-900 outline-none focus:border-[#b5934f]" />
                    <input value={chambre} onChange={(ev) => setChambre(ev.target.value)} placeholder={T.chambre} inputMode="numeric"
                      className="h-12 min-w-0 rounded-xl border border-white/20 bg-white/95 px-3 text-base text-slate-900 outline-none focus:border-[#b5934f]" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {([["mail", T.parMail], ["sapin", T.sousSapin]] as const).map(([v, t]) => (
                      <button key={v} type="button" onClick={() => setMode(v)} aria-pressed={mode === v}
                        className={`min-h-12 rounded-xl border px-3 py-2 text-sm font-medium leading-snug transition-colors ${mode === v ? "border-[#b5934f] bg-[#b5934f] text-[#01263d]" : "border-white/25 text-white hover:bg-white/10"}`}>
                        {t}
                      </button>
                    ))}
                  </div>
                  {mode === "mail" && (
                    <input value={email} onChange={(ev) => setEmail(ev.target.value)} placeholder={T.email} type="email" autoComplete="email"
                      className="h-12 w-full rounded-xl border border-white/20 bg-white/95 px-3 text-base text-slate-900 outline-none focus:border-[#b5934f]" />
                  )}
                  {mode === "sapin" && <p className="text-sm text-white/70">{T.sapinTexte}</p>}
                  {erreur && <p className="rounded-lg bg-rose-500/20 px-3 py-2 text-sm text-rose-100">{erreur}</p>}
                  <button type="submit" disabled={!pret || envoi}
                    className="h-12 w-full rounded-xl text-base font-semibold text-[#01263d] transition-opacity disabled:opacity-40" style={{ background: OR }}>
                    {envoi ? T.instant : T.participe}
                  </button>
                </form>
              )}
            </div>
          )}

          <details className="mt-8 text-sm text-white/70">
            <summary className="cursor-pointer text-center underline decoration-white/30 underline-offset-4">{T.reglement}</summary>
            {langue === "en" ? (
            <div className="mt-3 space-y-2 leading-relaxed">
              <p><strong className="text-white/90">Organiser.</strong> {e.hotel}, for its guests.</p>
              <p><strong className="text-white/90">Dates.</strong> From {jl(e.debut)} to {jl(e.fin)}: a gift to open every day.</p>
              <p><strong className="text-white/90">Who can play.</strong> Guests staying at the hotel on the day they enter. Name and room number are checked with reception. One entry per room per day.</p>
              <p><strong className="text-white/90">Prize.</strong> Each day, a different mini-mosaic to assemble yourself. It stays a surprise until the draw: only the winner finds out what it is. It cannot be exchanged or refunded.</p>
              <p><strong className="text-white/90">Draw.</strong> Every evening at 11:59 pm, Paris time, a winner is drawn at random, automatically, from the day’s entries. You can enter until then.</p>
              <p><strong className="text-white/90">Result.</strong> By email if requested, or under the tree at reception, where the prize waits in a parcel marked with the winning room number.</p>
              <p><strong className="text-white/90">Your data.</strong> Name and room are used to check your entry; your email address only to notify the winner. It is deleted when the game ends.</p>
            </div>
            ) : (
            <div className="mt-3 space-y-2 leading-relaxed">
              <p><strong className="text-white/90">Organisateur.</strong> {e.hotel}, pour ses clients.</p>
              <p><strong className="text-white/90">Dates.</strong> Du {jl(e.debut)} au {jl(e.fin)} : un cadeau à ouvrir chaque jour.</p>
              <p><strong className="text-white/90">Qui peut jouer.</strong> Les clients présents à l’hôtel le jour de leur participation. Le nom et le numéro de chambre sont vérifiés auprès de la réception. Une participation par chambre et par jour.</p>
              <p><strong className="text-white/90">Lot.</strong> Chaque jour, une mini-mosaïque différente, à assembler soi-même. Elle reste une surprise jusqu’au tirage : seul le gagnant la découvre. Elle n’est ni échangeable, ni remboursable.</p>
              <p><strong className="text-white/90">Tirage.</strong> Chaque soir à 23&nbsp;h&nbsp;59, heure de Paris, un gagnant est tiré au sort, automatiquement, parmi les participations du jour. On peut participer jusqu’à cette heure-là.</p>
              <p><strong className="text-white/90">Résultat.</strong> Par mail pour qui l’a demandé, ou sous le sapin de la réception, où le lot attend dans un paquet au numéro de la chambre gagnante.</p>
              <p><strong className="text-white/90">Vos données.</strong> Le nom et la chambre servent à vérifier la participation ; l’adresse mail, seulement à prévenir le gagnant. Elle est effacée à la fin du jeu.</p>
            </div>
            )}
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
.mystere-sort{animation:sort .9s .45s cubic-bezier(.2,.8,.2,1.25) both}
@keyframes sort{from{transform:translateY(110px) scale(.6) rotate(-12deg);opacity:0}to{transform:none;opacity:1}}
.mystere{display:inline-block;text-shadow:0 0 18px rgba(243,223,174,.75),0 0 2px #fff;animation:mystere 2.8s 1.4s ease-in-out infinite}
@keyframes mystere{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-6px) rotate(4deg)}}
.etincelle{position:absolute;left:50%;top:30%;width:20px;height:20px;margin:-10px;animation:etincelle 1.3s var(--d) cubic-bezier(.2,.7,.3,1) both}
@keyframes etincelle{0%{transform:translate(0,0) scale(.2);opacity:0}25%{opacity:1}100%{transform:translate(var(--x),var(--y)) scale(1) rotate(160deg);opacity:0}}
.apparait{animation:apparait .6s .7s ease-out both}
@keyframes apparait{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){
  .panneau-avent,.paquet-a-ouvrir .noeud,.couvercle-part,.mystere-sort,.mystere,.apparait{animation:none!important}
  .etincelle{display:none}
  .couvercle-part{opacity:0}
}
`;
