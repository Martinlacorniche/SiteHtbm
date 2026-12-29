import PortailVoiles from "./PortailVoiles";
import { supabaseServer } from "@/lib/supabase-server";
import { jourApres, jourParis } from "@/lib/jourParis";
import { villaEnCours, type SejourVilla } from "@/lib/villaEnCours";

const VOILES_ID = "ded6e6fb-ff3c-4fa8-ad07-403ee316be53";

// Relue toutes les cinq minutes : la page passe seule en villa, et en revient seule.
export const revalidate = 300;

/** ⛔ Rien du groupe ne sort d'ici : la page reçoit oui ou non. Base muette = la page de l'hôtel, celle de tous les jours. */
async function maisonLouee(): Promise<boolean> {
  try {
    const jour = jourParis();
    const { data, error } = await supabaseServer
      .from("groupes")
      .select("date_arrivee, date_depart, groupe_chambres!inner(hotel_id)")
      .in("villa_formule", ["complete", "demi"])
      .eq("statut", "actif")
      .eq("groupe_chambres.hotel_id", VOILES_ID)
      .lt("date_arrivee", jourApres(jour, 1))
      .gte("date_depart", jour);
    if (error) throw error;
    return villaEnCours((data ?? []) as unknown as SejourVilla[]);
  } catch (e) {
    console.error("Page wifi des Voiles — villa illisible :", e instanceof Error ? e.message : e);
    return false;
  }
}

export default async function WifiVPage() {
  return <PortailVoiles villa={await maisonLouee()} />;
}
