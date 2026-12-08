// La réservation en attente de paiement de ce navigateur (incident du 08/12/2026) : la lire, la reprendre ou
// l'annuler, avec le jeton signé que NWH a rendu en ouvrant la vente. Relayée telle quelle chez NWH
// (`/api/reserver/en-cours`), qui seul vérifie le jeton. Aucune logique de ce côté.
import { relayerVersNwh } from "@/lib/relaisNwh";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return (await relayerVersNwh(req, "/api/reserver/en-cours"))
    ?? NextResponse.json({ erreur: "relais NWH éteint" }, { status: 503 });
}
