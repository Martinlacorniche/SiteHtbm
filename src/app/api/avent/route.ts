// LE CALENDRIER DE L'AVENT — relais vers NWH (Martin, 10/12/2026).
//
// La page /noel est servie ici, mais tout se décide chez NWH : les cases du jour, la vérification « client en
// maison » contre le PMS, la participation, le tirage. Ce relais transmet tel quel, de serveur à serveur (pas de
// CORS), en ajoutant l'adresse du joueur pour que la limite d'essais vise la bonne personne.

import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const nwh = () => (process.env.NWH_URL || "https://consigneshtbm.com").replace(/\/$/, "");
/** La maison du QR code : « corniche » par défaut, ou `?h=…`. Un slug, jamais autre chose. */
const slugDe = (req: NextRequest) => {
  const h = (req.nextUrl.searchParams.get("h") || "corniche").toLowerCase();
  return /^[a-z0-9-]{2,40}$/.test(h) ? h : "corniche";
};
const ipDe = (req: NextRequest) =>
  (req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for")?.split(",")[0] || "inconnue").trim();

async function relayer(r: Promise<Response>) {
  try {
    const rep = await r;
    return new NextResponse(await rep.text(), { status: rep.status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Le calendrier ne répond pas pour l’instant. Réessayez dans un moment." }, { status: 502 });
  }
}

export async function GET(req: NextRequest) {
  const jeton = req.nextUrl.searchParams.get("jeton") || "";
  return relayer(fetch(`${nwh()}/api/h/${slugDe(req)}/avent?jeton=${encodeURIComponent(jeton)}`, { cache: "no-store" }));
}

export async function POST(req: NextRequest) {
  return relayer(fetch(`${nwh()}/api/h/${slugDe(req)}/avent`, {
    method: "POST", cache: "no-store",
    headers: { "content-type": "application/json", "x-joueur-ip": ipDe(req) },
    body: await req.text(),
  }));
}
