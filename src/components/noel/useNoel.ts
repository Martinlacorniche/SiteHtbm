"use client";

// NOËL SUR L'ACCUEIL — l'état partagé du sapin, des cadeaux, du décor et du panneau (Martin, 10/12/2026).
//
// 🔑 HORS PÉRIODE, RIEN. Tant que NWH ne dit pas qu'un calendrier court aujourd'hui (avant la date de début, après
// la fin, et au plus tard le 1er janvier), `actif` reste faux et l'accueil est exactement celui de tous les jours :
// rien ne s'affiche, rien ne bouge. La date vient de NWH (réglable par l'équipe), jamais du code.

import { useCallback, useEffect, useState } from "react";

/** Une case ne dit JAMAIS ce qu'elle contient (Martin, 10/12/2026) : seul le gagnant découvre le mini, dans son
 *  mail ou sous le sapin. NWH ne l'envoie d'ailleurs pas. */
export type Case = { rang: number; jour: string; etat: "fermee" | "du_jour" | "passee" };
export type EtatAvent = {
  hotel: string; actif: true; debut: string; fin: string; aujourdhui: string;
  cases: Case[]; aJoueAujourdhui: boolean;
  /** Le père Noël est passé ce soir (23 h 59) : la case du jour ne prend plus de participation. */
  cloture?: boolean;
  dernier: { jour: string; resultat: "gagne" | "perdu" | "en_attente"; chambre: string } | null;
};

export const NUIT = "#013a5c";
export const OR = "#b5934f";
export const CREME = "#f6f1e7";

export const jourLong = (j: string, langue: "fr" | "en" = "fr") => new Date(`${j}T12:00:00Z`).toLocaleDateString(langue === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
export const jourChiffre = (j: string) => Number(j.slice(8, 10));

function jetonDuTelephone(): string {
  try {
    const k = "avent-jeton";
    let j = localStorage.getItem(k);
    if (!j || !/^[a-zA-Z0-9-]{16,64}$/.test(j)) { j = crypto.randomUUID(); localStorage.setItem(k, j); }
    return j;
  } catch { return crypto.randomUUID(); }
}

/** Le jour à Paris (AAAA-MM-JJ), vu du navigateur. */
const jourParis = () => new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

/** 🎄 LE MODE DÉCOR (Martin, 10/12/2026 : la déco en ligne avant la date du calendrier). Du 10 au 31 décembre, heure
 *  de Paris, l'accueil a sa neige, ses lutins, son traîneau et le sapin avec ses cadeaux, sans un mot de calendrier :
 *  cadeaux fermés, rien à cliquer, pas de pastille, pas de panneau. Il s'éteint seul le 1er janvier. Dès que NWH dit
 *  qu'un calendrier court, le même sapin devient le calendrier ; si NWH ne répond pas, on reste en décor, sans erreur. */
export const enDecor = (jour: string) => jour.slice(5) >= "12-10" && jour.slice(5) <= "12-31";

/** Les douze cadeaux du décor : fermés, sans date. */
export const CASES_DECOR: Case[] = Array.from({ length: 12 }, (_, rang) => ({ rang, jour: "", etat: "fermee" }));

/** Le calendrier court-il aujourd'hui ? Entre le début et la fin, et jamais au-delà du 31 décembre. */
const enPeriode = (e: EtatAvent) => e.aujourdhui >= e.debut && e.aujourdhui <= e.fin && e.aujourdhui <= `${e.debut.slice(0, 4)}-12-31`;

export function useNoel() {
  const [slug, setSlug] = useState("corniche");
  const [etat, setEtat] = useState<EtatAvent | null>(null);
  const [jeton, setJeton] = useState("");
  const [panneau, setPanneau] = useState(false);
  /** La pastille du téléphone : repliée, sauf arrivée par le QR code. */
  const [deplie, setDeplie] = useState(false);
  const [decor, setDecor] = useState(false);

  const charger = useCallback(async (s: string, j: string) => {
    try {
      const r = await fetch(`/api/avent?h=${encodeURIComponent(s)}&jeton=${encodeURIComponent(j)}`, { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      setEtat(d?.actif && enPeriode(d) ? (d as EtatAvent) : null);
    } catch { /* NWH muet : l'accueil reste celui de tous les jours. */ }
  }, []);

  useEffect(() => {
    /* Le QR code imprimé : /?noel=corniche ouvre directement le cadeau du jour. */
    const p = new URLSearchParams(window.location.search).get("noel");
    const s = p && /^[a-z0-9-]{2,40}$/.test(p.toLowerCase()) ? p.toLowerCase() : "corniche";
    const j = jetonDuTelephone();
    setSlug(s); setJeton(j); setDecor(enDecor(jourParis()));
    void charger(s, j);
    if (!p) return;
    /* Arrivé par le QR (Martin, 15/12/2026 : « sur tel la pop-up s'ouvre toute seule, on n'a pas le temps de voir le
     * site »). Le lien est retiré de l'adresse tout de suite : un rechargement ou un retour ne rouvre plus rien. Le
     * panneau attend trois secondes que la page se montre, et ne s'impose pas à qui a déjà commencé à la parcourir :
     * la pastille du sapin reste là pour jouer. Une fois par jour et par téléphone. */
    const u = new URL(window.location.href);
    u.searchParams.delete("noel");
    window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
    setDeplie(true);
    const cle = "avent-ouvert-le";
    if (localStorage.getItem(cle) === jourParis()) return;
    let bouge = false;
    const vu = () => { bouge = true; };
    window.addEventListener("scroll", vu, { once: true, passive: true });
    window.addEventListener("pointerdown", vu, { once: true });
    const t = window.setTimeout(() => {
      if (bouge) return;
      localStorage.setItem(cle, jourParis());
      setPanneau(true);
    }, 3000);
    return () => { window.clearTimeout(t); window.removeEventListener("scroll", vu); window.removeEventListener("pointerdown", vu); };
  }, [charger]);

  const recharger = useCallback(() => charger(slug, jeton), [charger, slug, jeton]);
  const duJour = etat?.cases.find((c) => c.etat === "du_jour") ?? null;

  /** `actif` : le calendrier court (jeu, pastille, panneau). `decor` : la saison seule. `visible` : l'un ou l'autre. */
  return { slug, etat, jeton, duJour, actif: !!etat, decor, visible: !!etat || decor, panneau, deplie, basculer: () => setDeplie((d) => !d), ouvrir: () => setPanneau(true), fermer: () => setPanneau(false), recharger };
}

export type Noel = ReturnType<typeof useNoel>;
