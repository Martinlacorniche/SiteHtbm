import { redirect } from "next/navigation";

// /noel et /noel?h=corniche : un simple renvoi vers l'accueil, où vivent le sapin et le calendrier de l'Avent
// (Martin, 10/12/2026). Le QR code imprimé pointe sur /?noel=corniche, qui ouvre le cadeau du jour.

export default async function Page({ searchParams }: { searchParams: Promise<{ h?: string }> }) {
  const h = (await searchParams).h;
  const slug = h && /^[a-z0-9-]{2,40}$/i.test(h) ? h.toLowerCase() : "corniche";
  redirect(`/?noel=${slug}`);
}
