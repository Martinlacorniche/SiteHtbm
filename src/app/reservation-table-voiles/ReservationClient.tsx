"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Minus, Plus, Check, Phone, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { motion } from "framer-motion";
import { supabase } from "@/lib/supabase";

const VOILES_ID = "ded6e6fb-ff3c-4fa8-ad07-403ee316be53";
const VOILES_PHONE = "04 94 41 36 23";

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const daysInMonth = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
const firstWeekdayMon = (y: number, m: number) => (new Date(y, m, 1).getDay() + 6) % 7; // 0 = lundi
const WEEKDAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

// Créneaux d'arrivée au choix du client : 17h00 → 21h30 (fermeture 22h).
/* Combien de minutes depuis minuit, à Paris — pas dans le fuseau du visiteur.
 * Quelqu'un qui réserve depuis Londres ou Montréal ne doit pas voir des
 * créneaux d'un autre pays. */
function minutesParis(): number {
  const p = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date());
  const h = Number(p.find((x) => x.type === 'hour')?.value ?? 0);
  const m = Number(p.find((x) => x.type === 'minute')?.value ?? 0);
  return h * 60 + m;
}
function jourParis(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
}
const enMinutes = (slot: string) => {
  const [h, m] = slot.split('h');
  return Number(h) * 60 + Number(m || 0);
};
/* On arrête de proposer un créneau une demi-heure avant : le temps d'arriver,
 * et le temps que la salle s'organise. */
const PREAVIS = 30;

const SLOTS = (() => {
  const o: string[] = [];
  for (let h = 17; h <= 21; h++) { o.push(`${h}h00`); o.push(`${h}h30`); }
  return o;
})();

export default function ReservationClient() {
  const now = useMemo(() => new Date(), []);
  const today = useMemo(() => ymd(now.getFullYear(), now.getMonth(), now.getDate()), [now]);

  // Étape 1 — couverts
  const [pax, setPax] = useState(2);

  // Étape 2 — calendrier
  const [viewY, setViewY] = useState(now.getFullYear());
  const [viewM, setViewM] = useState(now.getMonth());
  const [avail, setAvail] = useState<Record<string, boolean>>({});
  const [loadingCal, setLoadingCal] = useState(true);
  // Si la disponibilite ne repond pas, tous les jours retombent "ni libre ni
  // complet" — donc grises, sans un mot. Le client croyait le rooftop plein.
  const [calErr, setCalErr] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  /* Un jour indisponible l'est pour deux raisons tres differentes : COMPLET
   * (toutes les tables prises) ou FERME (rooftop_closures). La fonction de
   * dispo repond `false` dans les deux cas. Sans la nuance, la fermeture
   * d'hiver — 213 jours, du 01/10 au 01/05 — s'affiche comme sept mois
   * « complets » : le client avance de mois en mois sans jamais comprendre
   * que le rooftop est simplement ferme pour la saison. */
  const [closures, setClosures] = useState<{ debut: string; fin: string }[]>([]);

  // Étape 3 — contact
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [heure, setHeure] = useState("19h00");

  /* Les créneaux encore ouverts pour la date choisie. Un autre jour : tous.
   * Aujourd'hui : seulement ceux qui restent, préavis compris — proposer
   * 19h00 à 22h48 ferait réserver une table pour un service terminé, et
   * l'équipe la découvrirait le lendemain. */
  const creneauxDuJour = useMemo(() => {
    if (!selectedDate || selectedDate !== jourParis()) return SLOTS;
    const limite = minutesParis() + PREAVIS;
    return SLOTS.filter((sl) => enMinutes(sl) >= limite);
  }, [selectedDate]);

  /* Si l'heure retenue n'est plus proposée (on passe à aujourd'hui, ou le
   * temps a tourné pendant que la page était ouverte), on retombe sur la
   * première encore possible plutôt que d'envoyer une heure impossible. */
  useEffect(() => {
    if (creneauxDuJour.length && !creneauxDuJour.includes(heure)) setHeure(creneauxDuJour[0]);
  }, [creneauxDuJour, heure]);
  const [nom, setNom] = useState("");
  const [telephone, setTelephone] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");

  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [bookedTable, setBookedTable] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Disponibilité du mois affiché (selon le nombre de couverts)
  useEffect(() => {
    const start = ymd(viewY, viewM, 1);
    const end = ymd(viewY, viewM, daysInMonth(viewY, viewM));
    setLoadingCal(true);
    let annule = false;
    (async () => {
      try {
        const { data, error: rpcErr } = await supabase.rpc("rooftop_day_availability",
          { p_hotel: VOILES_ID, p_pax: pax, p_start: start, p_end: end });
        if (rpcErr) throw rpcErr;
        if (annule) return;
        const map: Record<string, boolean> = {};
        ((data as { day: string; available: boolean }[]) || []).forEach(r => { map[r.day] = r.available; });
        setAvail(map);
        setCalErr(false);
      } catch (e) {
        if (annule) return;
        console.error("rooftop_day_availability", e instanceof Error ? e.message : e);
        setAvail({});
        setCalErr(true);
      } finally {
        if (!annule) setLoadingCal(false);
      }
    })();
    return () => { annule = true; };
  }, [viewY, viewM, pax, reloadKey]);

  useEffect(() => {
    let annule = false;
    (async () => {
      const { data } = await supabase.from("rooftop_closures")
        .select("date_debut,date_fin").eq("hotel_id", VOILES_ID);
      if (!annule && data) setClosures(data.map(c => ({ debut: String(c.date_debut), fin: String(c.date_fin) })));
    })();
    return () => { annule = true; };
  }, []);

  const estFerme = useCallback(
    (jour: string) => closures.some(c => jour >= c.debut && jour <= c.fin), [closures]);

  /* Le mois entier est ferme : on annonce la reouverture au lieu d'afficher
   * trente cases barrees. La date de reprise est le lendemain de la fermeture
   * en cours — c'est la seule chose que le client veut savoir. */
  const moisFerme = useMemo(() => {
    const total = daysInMonth(viewY, viewM);
    let dernier = "";
    for (let i = 1; i <= total; i++) {
      const j = ymd(viewY, viewM, i);
      if (j < today) continue;
      if (!estFerme(j)) return null;
      dernier = j;
    }
    if (!dernier) return null;
    const c = closures.find(x => dernier >= x.debut && dernier <= x.fin);
    if (!c) return null;
    const d = new Date(`${c.fin}T00:00:00`); d.setDate(d.getDate() + 1);
    return { reprise: ymd(d.getFullYear(), d.getMonth(), d.getDate()) };
  }, [viewY, viewM, today, estFerme, closures]);

  const curY = now.getFullYear();
  const curM = now.getMonth();
  const canPrev = viewY > curY || (viewY === curY && viewM > curM);
  const monthLabel = new Date(viewY, viewM, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

  const goPrev = () => {
    if (!canPrev) return;
    if (viewM === 0) { setViewY(y => y - 1); setViewM(11); } else setViewM(m => m - 1);
  };
  const goNext = () => {
    if (viewM === 11) { setViewY(y => y + 1); setViewM(0); } else setViewM(m => m + 1);
  };

  const prettyDate = (s: string) =>
    new Date(`${s}T00:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });


  const book = async () => {
    if (!selectedDate || !nom.trim() || sending) return;
    setSending(true);
    setError(null);
    const { data, error: rpcErr } = await supabase.rpc("rooftop_book", {
      p_hotel: VOILES_ID, p_date: selectedDate, p_heure: heure, p_pax: pax,
      p_nom: nom.trim(), p_tel: telephone.trim(), p_email: email.trim(), p_message: message.trim(),
    });
    if (rpcErr) {
      setError(`Une erreur est survenue. Réessayez, ou appelez-nous au ${VOILES_PHONE}.`);
      setSending(false);
      return;
    }
    const status = (data as { status?: string; table?: string })?.status;
    if (status === "blacklisted") { setRefused(true); setSending(false); return; }
    if (status === "closed") {
      setError("Le rooftop est fermé ce jour-là — choisissez une autre date.");
      setSelectedDate(null); setReloadKey(k => k + 1); setSending(false); return;
    }
    if (status === "full") {
      setError("Oups, ce jour vient d'être complet — choisissez-en un autre.");
      setSelectedDate(null); setReloadKey(k => k + 1); setSending(false); return;
    }
    if (status === "rate_limited") {
      /* Le garde posé dans `rooftop_book` (migration 355) : il vaut pour tous
         les chemins, y compris cette page. */
      setError("Trop de réservations viennent d'être prises. Réessayez dans quelques minutes, "
        + `ou appelez-nous au ${VOILES_PHONE}.`);
      setSending(false); return;
    }
    if (status === "ok") {
      const tbl = (data as { table?: string })?.table ?? null;
      const resaId = (data as { id?: string })?.id ?? null;
      setBookedTable(tbl);
      setSent(true);
      setSending(false);
      // Notifie l'équipe + confirmation client (sans bloquer l'écran de succès).
      fetch("/api/rooftop-reservation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: resaId }),
      }).catch(() => {});
      return;
    }
    setError("Réservation impossible pour le moment. Réessayez plus tard.");
    setSending(false);
  };

  return (
    <main className="relative isolate min-h-screen text-slate-900">
      <div aria-hidden className="fixed inset-0 -z-10 bg-cover bg-center"
        style={{ backgroundImage: "linear-gradient(rgba(255,255,255,.18), rgba(255,255,255,.18)), url('/images/pagewifi.jpg')" }} />

      <header className="mx-auto max-w-xl px-4 pb-7 pt-8 text-center">
        <Link href="/" aria-label="Hôtels Toulon Bord de Mer" className="inline-flex">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/cigale-or-512.png" alt="Hôtels Toulon Bord de Mer" className="h-11 w-auto" />
        </Link>
        <p className="mt-3 text-[17px] font-semibold text-slate-700">Rooftop Les Voiles</p>
        <h1 className="mt-1 text-[40px] font-bold leading-[1.05] tracking-[-0.03em] sm:text-[52px]">Réserver une table</h1>
      </header>

      <div className="mx-auto max-w-xl px-3 pb-16 sm:px-4">
        {refused ? (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={`${VERRE} px-6 py-10 text-center`}>
            <h2 className="text-[28px] font-bold leading-tight tracking-[-0.025em]">On préfère vous parler de vive voix</h2>
            <p className="mx-auto mt-3 max-w-sm text-[17px] leading-relaxed text-slate-700">
              La réservation en ligne n’est pas disponible pour cette demande. Un petit coup de fil et on s’occupe de vous.
            </p>
            <a href={`tel:${VOILES_PHONE.replace(/\s/g, "")}`} className={`${BOUTON} mt-7`}>
              <Phone size={19} /> {VOILES_PHONE}
            </a>
          </motion.div>
        ) : sent ? (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            className="relative isolate overflow-hidden rounded-[28px] bg-[#8fe3b8] px-6 pb-7 pt-10 text-center">
            <Bulles />
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white">
              <Check size={30} strokeWidth={3} />
            </span>
            <h2 className="mt-5 text-[34px] font-bold leading-tight tracking-[-0.03em]">Table réservée&nbsp;!</h2>
            <p className="mt-3 text-[20px] font-semibold first-letter:uppercase">{selectedDate ? prettyDate(selectedDate) : ""}</p>
            <p className="mt-1 text-[17px]">
              {heure}, {pax} personne{pax > 1 ? "s" : ""}{bookedTable ? `, table ${bookedTable}` : ""}
            </p>
            <Link href="/rooftop-les-voiles" className={`${BOUTON} mt-8`}>Revoir la carte</Link>
          </motion.div>
        ) : selectedDate ? (
          /* ---------- ÉTAPE 3 : CONTACT ---------- */
          <div className="space-y-3">
            <button onClick={() => { setSelectedDate(null); setError(null); }}
              className="relative isolate flex w-full items-center justify-between gap-4 overflow-hidden rounded-[28px] bg-[#ffb58f] p-6 text-left transition active:scale-[.98]">
              <Bulles />
              <span>
                <span className="block text-[24px] font-bold leading-tight tracking-[-0.025em] first-letter:uppercase">{prettyDate(selectedDate)}</span>
                <span className="mt-1 block text-[17px]">{pax} personne{pax > 1 ? "s" : ""}</span>
              </span>
              <span className="shrink-0 rounded-full bg-white px-4 py-2.5 text-[15px] font-semibold">Modifier</span>
            </button>

            <div className={`${VERRE} space-y-6 p-5 sm:p-7`}>
              <fieldset>
                <legend className="mb-2.5 text-[17px] font-semibold">À quelle heure ?</legend>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                  {creneauxDuJour.map(s => (
                    <button key={s} type="button" aria-pressed={heure === s} onClick={() => setHeure(s)}
                      className={`h-12 rounded-2xl text-[16px] font-semibold tabular-nums transition active:scale-95 ${heure === s ? "bg-[#004e7c] text-white" : "bg-[#cdbcff] text-slate-900"}`}>{s}</button>
                  ))}
                </div>
                <p className="mt-2.5 text-[15px] text-slate-600">Service jusqu’à 22h</p>
              </fieldset>

              <Field label="Votre nom">
                <input type="text" required autoComplete="name" value={nom} onChange={e => setNom(e.target.value)} className={inputCls} />
              </Field>
              <div className="grid gap-6 sm:grid-cols-2 sm:gap-4">
                <Field label="Téléphone">
                  <input type="tel" autoComplete="tel" value={telephone} onChange={e => setTelephone(e.target.value)} className={inputCls} />
                </Field>
                <Field label="Email">
                  <input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} className={inputCls} />
                </Field>
              </div>
              <Field label="Un petit mot ? (facultatif)">
                <textarea value={message} onChange={e => setMessage(e.target.value)} rows={3}
                  placeholder="Un anniversaire, une allergie…" className={`${inputCls} resize-none py-3.5`} />
              </Field>

              {error && <p role="alert" className="text-[16px] font-medium text-red-700">{error}</p>}

              <button onClick={book} disabled={!nom.trim() || sending} className={BOUTON}>
                {sending && <Loader2 size={19} className="animate-spin" />}
                {sending ? "Réservation…" : "Réserver ma table"}
              </button>
            </div>
          </div>
        ) : (
          /* ---------- ÉTAPES 1 & 2 : COUVERTS + CALENDRIER ---------- */
          <div className="space-y-3">
            <div className="relative isolate flex items-center justify-between gap-4 overflow-hidden rounded-[28px] bg-[#ffb58f] p-5 sm:p-7">
              <Bulles />
              <p className="text-[22px] font-bold leading-tight tracking-[-0.025em] sm:text-[26px]">Combien de personnes&nbsp;?</p>
              <div className="flex shrink-0 items-center gap-1">
                <button type="button" aria-label="Une personne de moins" disabled={pax <= 1} onClick={() => setPax(c => Math.max(1, c - 1))} className={ROND}>
                  <Minus size={20} strokeWidth={2.5} />
                </button>
                <span aria-live="polite" className="w-12 text-center text-[32px] font-bold tabular-nums tracking-[-0.03em]">{pax}</span>
                <button type="button" aria-label="Une personne de plus" disabled={pax >= 12} onClick={() => setPax(c => Math.min(12, c + 1))} className={ROND}>
                  <Plus size={20} strokeWidth={2.5} />
                </button>
              </div>
            </div>

            <div className={`${VERRE} p-4 sm:p-7`}>
              <div className="mb-4 flex items-center justify-between">
                <button aria-label="Mois précédent" onClick={goPrev} disabled={!canPrev} className={ROND}><ChevronLeft size={22} /></button>
                <p className="inline-flex items-center gap-2 text-[22px] font-bold tracking-[-0.025em]">
                  <span className="first-letter:uppercase">{monthLabel}</span>
                  {loadingCal && <Loader2 size={17} className="animate-spin text-slate-500" />}
                </p>
                <button aria-label="Mois suivant" onClick={goNext} className={ROND}><ChevronRight size={22} /></button>
              </div>

              <div className="mb-1 grid grid-cols-7 gap-1.5">
                {WEEKDAYS.map(w => <div key={w} className="py-1 text-center text-[13px] font-semibold text-slate-600">{w}</div>)}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: firstWeekdayMon(viewY, viewM) }).map((_, i) => <div key={`b${i}`} />)}
                {Array.from({ length: daysInMonth(viewY, viewM) }).map((_, i) => {
                  const d = i + 1;
                  const dateStr = ymd(viewY, viewM, d);
                  const isPast = dateStr < today;
                  /* Aujourd'hui ne vaut que s'il reste un créneau à venir :
                     à 22h48, la dernière arrivée de 21h30 est passée. */
                  const resteCeJour = dateStr !== jourParis() || SLOTS.some((sl) => enMinutes(sl) >= minutesParis() + PREAVIS);
                  const isAvailable = !isPast && avail[dateStr] === true && resteCeJour;
                  const isFerme = !isPast && !isAvailable && estFerme(dateStr);
                  const isComplet = !isPast && !isAvailable && !isFerme && avail[dateStr] === false;
                  return (
                    <button
                      key={dateStr}
                      disabled={!isAvailable}
                      aria-label={`${prettyDate(dateStr)}${isAvailable ? ", libre" : isComplet ? ", complet" : isFerme ? ", fermé" : ""}`}
                      onClick={() => { setSelectedDate(dateStr); setError(null); }}
                      className={[
                        "flex aspect-square items-center justify-center rounded-2xl text-[17px] tabular-nums transition",
                        isAvailable
                          ? "bg-[#8fe3b8] font-bold text-slate-900 hover:brightness-95 active:scale-95"
                          : isComplet
                            ? "bg-[#e6e9ee] text-slate-500 line-through"
                            : "text-slate-400",
                      ].join(" ")}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>

              {/* Fermé pour la saison : on annonce la réouverture, et on y emmène. */}
              {moisFerme && !calErr && (
                <button type="button"
                  onClick={() => { const d = new Date(`${moisFerme.reprise}T00:00:00`); setViewY(d.getFullYear()); setViewM(d.getMonth()); }}
                  className="mt-4 flex w-full items-center justify-between gap-3 rounded-[20px] bg-[#ffe066] px-5 py-4 text-left transition active:scale-[.98]">
                  <span>
                    <span className="block text-[17px] font-bold">Fermé tout le mois</span>
                    <span className="block text-[16px]">Réouverture le {new Date(`${moisFerme.reprise}T00:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</span>
                  </span>
                  <ChevronRight size={22} className="shrink-0" />
                </button>
              )}

              {/* La disponibilité n'a pas répondu : on le dit, avec la sortie de secours. */}
              {calErr && (
                <p role="alert" className="mt-4 rounded-[20px] bg-[#ffe066] px-5 py-4 text-[16px] leading-relaxed">
                  Le calendrier ne répond pas pour le moment. Appelez-nous au{" "}
                  <a href={`tel:${VOILES_PHONE.replace(/\s/g, "")}`} className="font-bold underline">{VOILES_PHONE}</a>, on vous place.
                </p>
              )}

              {!moisFerme && !calErr && (
                <div className="mt-5 flex items-center justify-center gap-6 text-[15px] font-medium text-slate-700">
                  <span className="inline-flex items-center gap-2"><span className="h-4 w-4 rounded-md bg-[#8fe3b8]" /> Libre</span>
                  <span className="inline-flex items-center gap-2"><span className="h-4 w-4 rounded-md bg-[#d5dae1]" /> Complet</span>
                </div>
              )}

              {error && <p role="alert" className="mt-4 text-center text-[16px] font-medium text-red-700">{error}</p>}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

const VERRE = "rounded-[28px] bg-white/85 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_20px_50px_rgba(0,20,50,.12)]";
const BOUTON = "flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-full bg-[#004e7c] px-6 text-[17px] font-semibold text-white transition active:scale-[.97] disabled:opacity-45";
const ROND = "flex h-12 w-12 items-center justify-center rounded-full bg-white text-slate-900 transition active:scale-90 disabled:opacity-40";
const inputCls =
  "w-full min-h-[54px] rounded-2xl border border-slate-300 bg-white px-4 text-[17px] text-slate-900 placeholder:text-slate-500 focus:border-[#004e7c] focus:outline-none focus:ring-2 focus:ring-[#004e7c]/25 transition";

function Bulles() {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 -z-10">
      <i className="absolute -bottom-14 right-20 h-32 w-32 rounded-full bg-white/35" />
      <i className="absolute -right-8 -top-6 h-24 w-24 rounded-full bg-white/35" />
    </span>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-2 block text-[17px] font-semibold">{label}</span>
      {children}
    </label>
  );
}
