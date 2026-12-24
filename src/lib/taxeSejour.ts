// LA TAXE DE SÉJOUR, LUE ET JAMAIS CODÉE EN DUR : c'est une décision municipale, elle change.
// Les moteurs (lessclic comme HotSoft) rendent des prix SANS elle ; elle se facture par adulte et par nuit.
// Illisible → `null` : à l'appelant de ne pas annoncer de prix, plutôt que d'en annoncer un faux.

import { supabaseServer } from "@/lib/supabase-server";

const memoire = new Map<string, { quand: number; valeur: number }>();

export async function taxeSejour(hotelId: string): Promise<number | null> {
  const connue = memoire.get(hotelId);
  if (connue && Date.now() - connue.quand < 600_000) return connue.valeur;
  const { data, error } = await supabaseServer.from("hotels").select("taxe_sejour").eq("id", hotelId).maybeSingle();
  const v = data?.taxe_sejour == null ? NaN : Number(data.taxe_sejour);
  if (error || !Number.isFinite(v)) return null;
  memoire.set(hotelId, { quand: Date.now(), valeur: v });
  return v;
}
