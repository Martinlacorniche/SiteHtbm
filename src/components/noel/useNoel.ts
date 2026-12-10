"use client";

// NOËL SUR L'ACCUEIL — l'état partagé du sapin, des cadeaux, du décor et du panneau (Martin, 10/12/2026).
//
// 🔑 HORS PÉRIODE, RIEN. Tant que NWH ne dit pas qu'un calendrier court aujourd'hui (avant la date de début, après
// la fin, et au plus tard le 1er janvier), `actif` reste faux et l'accueil est exactement celui de tous les jours :
// rien ne s'affiche, rien ne bouge. La date vient de NWH (réglable par l'équipe), jamais du code.

import { useCallback, useEffect, useState } from "react";

export type Mini = { titre: string; grille: string[]; description: string };
export type Case = { rang: number; jour: string; etat: "fermee" | "du_jour" | "passee"; mini?: Mini };
export type EtatAvent = {
  hotel: string; actif: true; debut: string; fin: string; aujourdhui: string;
  palette: Record<string, string>; cases: Case[]; aJoueAujourdhui: boolean;
  dernier: { jour: string; resultat: "gagne" | "perdu" | "en_attente"; chambre: string } | null;
};

export const NUIT = "#013a5c";
export const OR = "#b5934f";
export const CREME = "#f6f1e7";

export const jourLong = (j: string) => new Date(`${j}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
export const jourChiffre = (j: string) => Number(j.slice(8, 10));

function jetonDuTelephone(): string {
  try {
    const k = "avent-jeton";
    let j = localStorage.getItem(k);
    if (!j || !/^[a-zA-Z0-9-]{16,64}$/.test(j)) { j = crypto.randomUUID(); localStorage.setItem(k, j); }
    return j;
  } catch { return crypto.randomUUID(); }
}

/** Le calendrier court-il aujourd'hui ? Entre le début et la fin, et jamais au-delà du 31 décembre. */
const enPeriode = (e: EtatAvent) => e.aujourdhui >= e.debut && e.aujourdhui <= e.fin && e.aujourdhui <= `${e.debut.slice(0, 4)}-12-31`;

export function useNoel() {
  const [slug, setSlug] = useState("corniche");
  const [etat, setEtat] = useState<EtatAvent | null>(null);
  const [jeton, setJeton] = useState("");
  const [panneau, setPanneau] = useState(false);
  /** La pastille du téléphone : repliée, sauf arrivée par le QR code. */
  const [deplie, setDeplie] = useState(false);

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
    setSlug(s); setJeton(j);
    void charger(s, j);
    if (p) { setPanneau(true); setDeplie(true); }
  }, [charger]);

  const recharger = useCallback(() => charger(slug, jeton), [charger, slug, jeton]);
  const duJour = etat?.cases.find((c) => c.etat === "du_jour") ?? null;

  return { slug, etat, jeton, duJour, actif: !!etat, panneau, deplie, basculer: () => setDeplie((d) => !d), ouvrir: () => setPanneau(true), fermer: () => setPanneau(false), recharger };
}

export type Noel = ReturnType<typeof useNoel>;
