import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { supabaseServer } from "@/lib/supabase-server";
import { teamEmailForHotel } from "@/lib/hotel-email";
import { jourParis } from "@/lib/jourParis";
import { commandeOuverte, HEURES_REPAS, HOTEL_CORNICHE, manque, MENU_ESSAI, nombre, prixRepas, REPAS_MAX, type Categorie, type Repas } from "@/lib/menuCorniche";

/* La commande du menu du jour : un mail à la réception de la Corniche.
 *
 * ⚠️ RIEN N'EST GARDÉ EN BASE : le mail EST la commande. On attend donc qu'il soit accepté avant de dire « envoyée »,
 * et un refus se dit au client, qui appelle. Les plats, la chambre, l'heure et le prix sont relus ici.
 */
export const dynamic = "force-dynamic";

const refus = (erreur: string, status = 400) => NextResponse.json({ erreur }, { status });
const texte = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const html = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const court = (numero: string) => numero.split(" ")[0].replace(/^0+/, "");

/* Tous les clients sortent par la même adresse (le wifi) : la limite se compte par chambre. */
const passages = new Map<string, number[]>();
function tropDeCommandes(chambre: string): boolean {
  const depuis = Date.now() - 3_600_000;
  const l = (passages.get(chambre) ?? []).filter((x) => x > depuis);
  if (l.length >= 5) return true;
  passages.set(chambre, [...l, Date.now()]);
  return false;
}

export async function POST(req: NextRequest) {
  let c: Record<string, unknown>;
  try { c = await req.json(); } catch { return refus("illisible"); }
  if (!c || typeof c !== "object") return refus("illisible");
  if (c.site) return NextResponse.json({ ok: true }); // le champ caché : un robot l'a rempli

  const jour = jourParis();
  if (c.jour !== jour) return refus("jour", 409);
  if (!commandeOuverte()) return refus("heure", 409);

  const nom = texte(c.nom, 80), chambre = court(texte(c.chambre, 6)), note = texte(c.note, 300);
  const heure = HEURES_REPAS.find((h) => h === c.heure);
  const id = texte(c.id, 60);
  const repas = Array.isArray(c.repas) ? (c.repas as Repas[]) : [];
  if (!nom) return refus("nom");
  if (!heure) return refus("horaire");
  if (!/^[\w-]{8,60}$/.test(id) || repas.length < 1 || repas.length > REPAS_MAX) return refus("illisible");

  const [menu, tuile, chambres] = await Promise.all([
    supabaseServer.from("wifi_menu").select("id, categorie, nom").eq("hotel_id", HOTEL_CORNICHE).eq("actif", true),
    supabaseServer.from("wifi_tiles").select("config").eq("hotel_id", HOTEL_CORNICHE).eq("slug", "menu").maybeSingle(),
    supabaseServer.from("room_units").select("numero").eq("hotel_id", HOTEL_CORNICHE),
  ]);
  if (menu.error || tuile.error || chambres.error) return refus("panne", 503);
  if (!chambres.data.some((x) => court(String(x.numero)) === chambre)) return refus("chambre");

  const plats = menu.data as { id: string; categorie: Categorie; nom: string }[];
  const ilYA = { base: false, garniture: false, dessert: false };
  for (const p of plats) ilYA[p.categorie] = true;
  const k = tuile.data?.config ?? {};
  const tarifs = { plat: nombre(k.prix_plat), dessert: nombre(k.prix_dessert), menu: nombre(k.prix_menu) };

  const lignes: { quoi: string[]; prix: number | null }[] = [];
  for (const r of repas) {
    const quoi: string[] = [];
    for (const cat of ["base", "garniture", "dessert"] as const) {
      if (!r?.[cat]) continue;
      const p = plats.find((x) => x.id === r[cat] && x.categorie === cat);
      if (!p) return refus("plat", 409); // retiré de la carte entre-temps
      quoi.push(p.nom);
    }
    if (!r || manque(r, ilYA)) return refus("illisible");
    lignes.push({ quoi, prix: prixRepas(r, tarifs) });
  }
  const total = lignes.every((l) => l.prix !== null) ? lignes.reduce((s, l) => s + l.prix!, 0) : null;
  const euros = (n: number) => `${n.toLocaleString("fr-FR", { minimumFractionDigits: n % 1 ? 2 : 0 })} €`;
  const h = heure.replace(":", " h ").replace(" h 00", " h");

  if (tropDeCommandes(chambre)) return refus("trop", 429);
  const date = new Date().toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" });
  const corps = `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#1e293b">
<p style="font-size:22px;font-weight:700;margin:0 0 4px;color:#013a5c">Chambre ${html(chambre)}, pour ${h}</p>
<p style="margin:0 0 20px;color:#475569">${html(nom)}, ${date}</p>
${lignes.map((l) => `<p style="margin:0;padding:12px 0;border-top:1px solid #e2e8f0;font-size:16px">${html(l.quoi.join(" + "))}${l.prix !== null ? `<br><span style="color:#475569;font-size:14px">${euros(l.prix)}</span>` : ""}</p>`).join("")}
${note ? `<p style="margin:0;padding:12px 0;border-top:1px solid #e2e8f0;font-size:16px;font-weight:700">${html(note)}</p>` : ""}
${total !== null ? `<p style="margin:0;padding:12px 0;border-top:1px solid #e2e8f0;font-size:18px;font-weight:700">Total ${euros(total)}</p>` : ""}
</div>`;
  if (MENU_ESSAI) return NextResponse.json({ ok: true, essai: true, total, corps });

  const to = await teamEmailForHotel(HOTEL_CORNICHE).catch(() => process.env.ALERT_EMAIL || null);
  if (!to || !process.env.RESEND_API_KEY) return refus("panne", 503);
  try {
    const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
      from: "BW+ La Corniche <demandes@send.hotel-corniche.com>",
      to,
      subject: `Menu du jour, chambre ${chambre}, ${h} : ${lignes.length} repas`,
      html: corps,
    }, { idempotencyKey: `menu-${id}` }); // un double appui n'envoie qu'un mail
    if (error) { console.error("Menu du jour, commande non envoyée :", error); return refus("panne", 502); }
  } catch (e) {
    console.error("Menu du jour, commande non envoyée :", e);
    return refus("panne", 502);
  }
  return NextResponse.json({ ok: true });
}
