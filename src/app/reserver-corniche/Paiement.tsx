"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { telInternational } from "./telephone";
import { VignettePetitDej } from "./VideoPetitDej";
import {
  chargerConfigPaiement, autoriserCarte, infosNavigateur, lien3DSecure, distributorMews, type Langue,
} from "@/lib/moteurNwh/mews";
import type { ConfigMoteur } from "@/lib/moteurNwh/mews";
import { poserVente } from "@/lib/moteurNwh/reprise3ds";
import { jalon } from "@/lib/moteurNwh/mesure";
import { lireRefus } from "@/lib/refusVente";
import { totalSejour, type CompteSejour } from "@/lib/totalSejour";
import { garderVente, nouvelleCleEcran, venteGardee } from "@/lib/moteurNwh/venteEnCours";

/* L'écran de règlement — DEUX CHEMINS, un par tarif.
 *
 * ⚠️ CE N'EST PAS UNE HÉSITATION D'ARCHITECTURE, C'EST UNE LIMITE DE MEWS.
 * Mews Payments Checkout ne sait pas conclure une préautorisation. Mesuré le
 * 27/08/2026 sur `paymentRequests/getAll` : des 28 demandes de type
 * `Preauthorization` créées par le tunnel le 26/08, AUCUNE n'est passée
 * `Completed`. La seule demande de type `Payment` de la journée est
 * `Completed`, débitée puis remboursée en quatre-vingt-onze secondes. Le bouton
 * du checkout ne soumettait rien parce qu'il ne savait pas quoi faire d'une
 * préautorisation, et sa documentation le confirme en creux : trois événements
 * de succès, aucun pour la préautorisation.
 *
 *  · FLEXIBLE — préautorisation de 1 %. Champs sécurisés PciProxy, ici même,
 *    en UN écran. Le numéro et le cryptogramme sont saisis dans deux iframes
 *    servies par PciProxy : ni cette page, ni notre serveur, ni nos journaux ne
 *    les voient jamais. Ce qui part vers Mews est un `transactionId` — un jeton
 *    inutilisable ailleurs, valable trente minutes. Mews préautorise ensuite
 *    lui-même, à la confirmation.
 *
 *  · PRÉPAYÉ — débit de 100 %. Mews Payments Checkout, en DEUX temps, parce que
 *    la demande de paiement a besoin d'un client et d'une réservation pour
 *    exister. Le 3-D Secure vient avec, et Apple Pay et Google Pay aussi, sans
 *    rien coder. C'est ce qu'il faut sur le tarif où l'argent part vraiment.
 *
 * Le client, lui, n'en voit qu'un : un tarif ne peut pas être les deux.
 *
 * Le jour où Mews ouvrira `paymentMethodRequests/add` — 401 « No permission »
 * au 27/08/2026, donc l'opération existe et c'est un droit qui manque — le
 * checkout saura faire les deux et PciProxy pourra partir d'ici.
 */

const SCRIPT_CHECKOUT = "https://cdn.mews.com/payments/checkout-embed.js";

/** Le numéro au format E.164 (`+33612345678`), ou `null` s'il n'y a rien de
 *  sûr à en tirer.
 *
 *  ⚠️ ON PRÉFÈRE NE RIEN ENVOYER À ENVOYER DU DOUTEUX : le checkout refuse la
 *  configuration entière sur un numéro qui lui déplaît (voir plus bas), et le
 *  client se retrouve devant un cadre vide. Les formats français usuels —
 *  « 06 12 34 56 78 », « 06.12.34.56.78 », « 0033612345678 » — sont donc
 *  ramenés à la forme internationale ; tout le reste est simplement omis. */
function telephoneE164(brut: string): string | null {
  const t = (brut || "").replace(/[\s.\-()/]/g, "");
  if (!t) return null;
  if (/^\+[1-9]\d{7,14}$/.test(t)) return t;              // déjà international
  if (/^00[1-9]\d{7,14}$/.test(t)) return `+${t.slice(2)}`; // 0033… → +33…
  if (/^0\d{9}$/.test(t)) return `+33${t.slice(1)}`;        // 06… → +336…
  return null;
}
const SCRIPT_PCIPROXY = "https://pay.datatrans.com/upp/payment/js/secure-fields-2.0.0.js";

type Checkout = {
  load: (c: Record<string, unknown>) => void;
  destroy?: () => void;
};
type ChampSecurise = string | {
  placeholderElementId: string;
  /** « tel » ouvre le pave numerique sur telephone. */
  inputType?: "tel" | "number" | "text";
  placeholder?: string;
};
type SecureFieldsApi = {
  initTokenize: (
    marchand: string,
    champs: Record<string, ChampSecurise>,
    options?: { styles?: Record<string, string>; focus?: string; paymentMethods?: string[] },
  ) => void;
  submit: (donnees: { expm: number; expy: number }) => void;
  on: (evenement: string, rappel: (donnees: Record<string, unknown>) => void) => void;
  destroy?: () => void;
};
declare global {
  interface Window {
    Mews?: { PaymentCheckout?: Checkout };
    SecureFields?: new () => SecureFieldsApi;
  }
}

/* ⚠️ LE NUMÉRO N'EST PLUS ÉCRIT ICI. Il l'était dans quinze chaînes — dont le
 * BOUTON de l'échec 3-D Secure, où il n'est pas un texte mais la seule action
 * offerte : un client de l'hôtel B dont le paiement échouait appelait Les
 * Voiles, qui n'ont ni sa réservation ni le moyen de la retrouver.
 *
 * Les textes sont une fonction du numéro de l'établissement ; les usages
 * (`T.quelqueChose`) ne changent pas. */
const TEXTES = (tel: string, telEn: string) => ({
  fr: {
    titre: "Vos coordonnées",
    sousTitreCarte: "Puis votre carte, pour garantir la chambre.",
    sousTitrePaiement: "Puis le règlement, chez notre prestataire.",
    /* Le troisième chemin : l'établissement ne prend pas d'argent en ligne. On
       le dit AVANT le bouton, pas après — un client qui s'attend à payer et ne
       voit pas de champ de carte croit que la page est cassée. */
    sousTitreSurPlace: "Rien à régler maintenant : votre séjour se paie à l’hôtel.",
    surPlace: "Cette chambre se règle à votre arrivée. Nous ne demandons ni carte ni acompte en ligne, et vous recevez votre confirmation par email.",
    reserverSurPlace: "Réserver — règlement à l’hôtel",
    stripeFlex: "Pour confirmer, vous enregistrez une carte en garantie sur la page sécurisée de notre banque : rien n’est débité, votre banque vous demande de valider (3-D Secure). Vous réglez à l’hôtel.",
    stripePrepaye: "Le séjour se règle maintenant, sur la page sécurisée de notre banque (3-D Secure).",
    boutonFlex: "Enregistrer ma carte en garantie",
    boutonPrepaye: (m: string) => `Payer ${m}`,
    pdj: (prix: string) => `Ajouter le petit-déjeuner (${prix} par personne et par nuit)`,
    pdjLegende: "Le petit-déjeuner, ce matin au lever du soleil",
    prenom: "Prénom", nom: "Nom", email: "Email", telephone: "Téléphone",
    telephoneAide: "Pour vous joindre le jour de votre arrivée.",
    mot: "Un mot pour l'hôtel (facultatif)",
    motAide: "Heure d'arrivée prévue, occasion particulière…",
    continuer: "Continuer vers le paiement",
    prepare: "On prépare votre réservation…",
    titrePaiement: "Votre règlement",
    carte: "Votre carte",
    porteur: "Nom sur la carte",
    numero: "Numéro de carte",
    expiration: "Expiration",
    crypto: "Cryptogramme",
    chargement: "On prépare le formulaire sécurisé…",
    garantir: (m: string) => `Réserver — empreinte de ${m}`,
    envoi: "On enregistre votre réservation…",
    fermer: "Fermer", retour: "Retour",
    surCarte: "Votre numéro de carte est saisi dans un cadre sécurisé de notre prestataire bancaire : il ne transite jamais par ce site.",
    surCheckout: "Le paiement est traité par Mews, notre prestataire : vos données bancaires ne transitent pas par ce site.",
    retractation:
      "Conformément à l'article L221-28 du code de la consommation, une réservation d'hébergement à date déterminée ne donne pas de droit de rétractation. Les conditions d'annulation de votre tarif s'appliquent.",
    champsManquants: "Il manque vos coordonnées : prénom, nom et email.",
    emailInvalide: "Cette adresse email ne semble pas valide.",
    requis: "À remplir",
    emailFaux: "Adresse à vérifier",
    /* La vente n'est pas faite parce que la chambre ou le prix a bougé : la page montre aussitôt ce qui reste. */
    partie: "Cette chambre vient d'être prise : rien n'a été réservé ni débité. Voici ce qui reste.",
    prixChange: "Le prix vient de changer : rien n'a été réservé ni débité. Voici les prix à jour.",
    expInvalide: "La date d'expiration doit s'écrire MM/AA.",
    carteRefusee: "Votre carte n'a pas été acceptée. Vérifiez le numéro, la date et le cryptogramme.",
    plusDispo: "Cette chambre vient d'être prise. Revenez en arrière pour en choisir une autre.",
    echec: `La réservation n'a pas abouti. Rien n'a été débité — appelez-nous au ${tel} et nous la prenons avec vous.`,
    echecPaiement: `Le paiement n'est pas passé. Vous pouvez réessayer ci-dessus, ou nous appeler au ${tel}.`,
    tenue: "Votre chambre est tenue 20 minutes, le temps du règlement.",
    auth3ds: "On vérifie votre carte auprès de votre banque…",
    redirige: "Votre banque demande une confirmation. On vous y emmène…",
    refusee3ds: `Votre banque a refusé l'authentification de cette carte. Essayez-en une autre, ou appelez-nous au ${tel}.`,
  },
  en: {
    titre: "Your details",
    sousTitreCarte: "Then your card, to secure the room.",
    sousTitrePaiement: "Then payment, with our provider.",
    sousTitreSurPlace: "Nothing to pay now: you settle your stay at the hotel.",
    surPlace: "This room is paid on arrival. We ask for no card and no deposit online, and your confirmation arrives by email.",
    reserverSurPlace: "Book — pay at the hotel",
    stripeFlex: "To confirm, register a card as a guarantee on our bank's secure page: nothing is charged, your bank asks you to approve (3-D Secure). You pay at the hotel.",
    stripePrepaye: "Your stay is paid now, on our bank's secure page (3-D Secure).",
    boutonFlex: "Register my card as a guarantee",
    boutonPrepaye: (m: string) => `Pay ${m}`,
    pdj: (prix: string) => `Add breakfast (${prix} per person per night)`,
    pdjLegende: "Breakfast this morning, at sunrise",
    prenom: "First name", nom: "Last name", email: "Email", telephone: "Phone",
    telephoneAide: "So we can reach you on the day you arrive.",
    mot: "A word for the hotel (optional)",
    motAide: "Expected arrival time, a special occasion…",
    continuer: "Continue to payment",
    prepare: "Preparing your booking…",
    titrePaiement: "Your payment",
    carte: "Your card",
    porteur: "Name on card",
    numero: "Card number",
    expiration: "Expiry",
    crypto: "Security code",
    chargement: "Preparing the secure form…",
    garantir: (m: string) => `Book — ${m} hold`,
    envoi: "Saving your booking…",
    fermer: "Close", retour: "Back",
    surCarte: "Your card number is typed into a secure frame hosted by our payment provider — it never passes through this site.",
    surCheckout: "Payment is handled by Mews, our provider — your card details never pass through this site.",
    retractation:
      "Under French consumer law (art. L221-28), accommodation booked for a set date carries no right of withdrawal. Your rate's cancellation terms apply.",
    champsManquants: "Your details are incomplete: first name, last name and email.",
    emailInvalide: "That email address doesn't look valid.",
    requis: "Required",
    emailFaux: "Please check this address",
    partie: "That room has just been taken: nothing was booked or charged. Here is what is left.",
    prixChange: "The price has just changed: nothing was booked or charged. Here are the current prices.",
    expInvalide: "The expiry date should read MM/YY.",
    carteRefusee: "Your card wasn't accepted. Check the number, the expiry date and the security code.",
    plusDispo: "That room has just been taken. Go back to choose another one.",
    echec: `The booking didn't go through. Nothing was charged — call us on ${telEn} and we'll take it with you.`,
    echecPaiement: `The payment didn't go through. You can try again above, or call us on ${telEn}.`,
    tenue: "Your room is held for 20 minutes while you pay.",
    auth3ds: "Checking your card with your bank…",
    redirige: "Your bank needs to confirm. Taking you there…",
    refusee3ds: `Your bank declined the authentication for this card. Try another one, or call us on ${telEn}.`,
  },
}) as const;

/** Une chambre du panier. Plusieurs sont possibles, mais toutes du MÊME groupe
 *  tarifaire : c'est la contrainte qui garde un seul moteur de paiement. */
export type LigneChoisie = { categorieId: string; tarifId: string; adultes: number };

export type SejourAPayer = {
  /** ⚠️ Une ou PLUSIEURS chambres, dans l'ordre où le client les a composées.
   *  Cet ordre est significatif : Mews rend ses réservations dans le même, et
   *  c'est ce qui permet de poser la bonne note de réception sur chacune. */
  lignes: LigneChoisie[];
  arrivee: string;
  depart: string;
  /** Ce que le client va lire : nom de la chambre, tarif, nuits. */
  resume: string;
  /** Les chambres seules (« Classique », « Confort ×2 ») : le bandeau d'une vente en attente les nomme. */
  chambres?: string;
  /** Le total, formaté dans la langue de la page. */
  totalFormate: string;
  /** De quoi refaire le total quand le client coche le petit-déjeuner (`totalSejour`). */
  compte: CompteSejour;
  /** Ce qui va arriver à la carte, en une phrase — calculé depuis le groupe
   *  tarifaire Mews, jamais écrit en dur. Vide si Mews ne dit rien. */
  reglement: string;
  /** ⚠️ C'EST LUI QUI CHOISIT LE MOTEUR DE PAIEMENT.
   *  `true` : le tarif débite (prépayé) → Mews Payments Checkout.
   *  `false` : le tarif prend une empreinte (flexible) → champs PciProxy.
   *  Lu de `SettlementAction` sur le groupe tarifaire, jamais écrit en dur. */
  debite: boolean;
  /** Le montant réellement porté à la carte, formaté. */
  reglementFormate: string;
};

type Client = { prenom: string; nom: string; email: string; telephone: string };
/** Ce que le client a déjà tapé : rendu à l'écran suivant quand la vente est à refaire. */
export type Saisie = Client & { mot: string };
type Ouverte = { groupeId: string; numeros: string[]; reservationIds: string[]; demandeId: string };

export default function Paiement({
  sejour, langue, cfg, hotel, maison, telHotel, onFermer, onReserve, saisie = null, onPerdue,
}: {
  sejour: SejourAPayer;
  langue: Langue;
  /* La configuration du moteur, et le slug de l'hôtel que les routes du tunnel
   * exigent pour savoir chez qui elles réservent. */
  cfg: ConfigMoteur;
  hotel: string;
  /* La ligne de l'entonnoir (`moteur_evenements.hotel`) : les jalons `carte` et `3ds` se posent ici. */
  maison: string;
  /* ⚠️ `telHotel`, pas `telephone` : ce dernier est celui du CLIENT, saisi
   * dans le formulaire. Deux numéros dans le même composant. */
  telHotel: string;
  onFermer: () => void;
  onReserve: (resa: { groupeId: string; numeros: string[]; client: Client }) => void;
  saisie?: Saisie | null;
  /** La chambre est partie, ou son prix a bougé : la page le dit et relance la recherche. */
  onPerdue: (mot: string, saisie: Saisie) => void;
}) {
  const T = TEXTES(telHotel, telInternational(telHotel))[langue];
  /* Cet écran-ci : la vente qu'il a lui-même ouverte n'est pas « la précédente » (voir `venteEnCours.ts`). */
  const cleEcran = useRef(nouvelleCleEcran());

  /* 🔑 LES CHAMPS DE CARTE DE MEWS (PciProxy, Mews Payments Checkout) N'EXISTENT QUE CHEZ MEWS. Quand le moteur
   * est servi par notre propre Distributor (HotSoft, lessclic, démonstration), il n'y a rien à tokeniser ici :
   * l'écran prend les coordonnées, et la carte ou l'argent se donnent sur la page Stripe (`parStripe`) — ou nulle
   * part, quand l'établissement ne prend rien en ligne. Afficher le formulaire de carte reviendrait à demander un
   * numéro pour ne rien en faire. */
  const horsMews = !distributorMews(cfg);
  /* HotSoft, et lessclic au compte Stripe relié (10/11/2026) : la vente part chez Stripe (garantie ou paiement).
   * HotSoft seul a le petit-déjeuner en option (`pdjPrix`). */
  const parStripe = !!cfg.venteStripe;
  const [petitDej, setPetitDej] = useState(false);
  const nuitsSejour = Math.max(1, Math.round((Date.parse(sejour.depart) - Date.parse(sejour.arrivee)) / 86_400_000));
  const personnesSejour = sejour.lignes.reduce((s, l) => s + l.adultes, 0);
  const montantPdj = (cfg.pdjPrix ?? 0) * personnesSejour * nuitsSejour;

  const [prenom, setPrenom] = useState(saisie?.prenom ?? "");
  const [nom, setNom] = useState(saisie?.nom ?? "");
  const [email, setEmail] = useState(saisie?.email ?? "");
  const [telephone, setTelephone] = useState(saisie?.telephone ?? "");
  const [motHotel, setMotHotel] = useState(saisie?.mot ?? "");
  /* Le client a touché le bouton : à partir de là, chaque champ dit ce qui lui manque. */
  const [verifie, setVerifie] = useState(false);
  const [porteur, setPorteur] = useState("");
  const [exp, setExp] = useState("");

  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [pret, setPret] = useState(false);
  const [ouverte, setOuverte] = useState<Ouverte | null>(null);
  const [envoi, setEnvoi] = useState(false);
  /* Ce qui se passe en ce moment, en une phrase. Le 3-D Secure ajoute plusieurs
     secondes d'attente muette entre le clic et la banque : sans ce mot, le
     client croit que rien ne part et reclique. */
  const [etape, setEtape] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const sf = useRef<SecureFieldsApi | null>(null);
  const boite = useRef<HTMLDivElement | null>(null);
  // Les rappels de PciProxy et du checkout vivent hors de React : ils liraient
  // des valeurs figées au montage. On leur donne une référence toujours à jour.
  const enCours = useRef(false);

  const emailOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
  const moisAn = exp.match(/^(\d{2})\s*\/?\s*(\d{2})$/);
  const expOk = !!moisAn && Number(moisAn[1]) >= 1 && Number(moisAn[1]) <= 12;
  const coordonneesOk = !!(prenom.trim() && nom.trim() && emailOk);
  const client = (): Client => ({
    prenom: prenom.trim(), nom: nom.trim(), email: email.trim(), telephone: telephone.trim(),
  });

  const faute = {
    prenom: verifie && !prenom.trim() ? T.requis : null,
    nom: verifie && !nom.trim() ? T.requis : null,
    email: !verifie || emailOk ? null : email.trim() ? T.emailFaux : T.requis,
  };
  /** Le bouton reste actif : s'il manque quelque chose, on le montre et on y va. */
  const coordonneesPretes = () => {
    if (coordonneesOk) return true;
    setVerifie(true);
    const premier = !prenom.trim() ? "prenom" : !nom.trim() ? "nom" : "email";
    boite.current?.querySelector<HTMLInputElement>(`input[name="${premier}"]`)?.focus();
    return false;
  };

  /* 🔑 LE MONTANT AFFICHÉ, AU CENTIME CELUI QUI SERA DÉBITÉ : il part avec la réservation, et NWH ne vend pas à un autre. */
  const total = totalSejour({ ...sejour.compte, petitDejeuner: parStripe && petitDej ? cfg.pdjPrix ?? 0 : 0 });
  const totalFormate = total.toLocaleString(langue === "fr" ? "fr-FR" : "en-GB", { style: "currency", currency: "EUR" });

  const relacher = () => { setEnvoi(false); setEtape(null); enCours.current = false; };

  /* ══════════════════ Chemin FLEXIBLE — champs sécurisés PciProxy ═══════════
   *
   * La clé marchande se lit chez Mews : la coder en dur ici la figerait le jour
   * où l'hôtel change de contrat, et les deux iframes ne monteraient plus sans
   * que rien ne le dise. */
  useEffect(() => {
    /* ⛔ ET PAS QUAND L'ÉTABLISSEMENT N'ENCAISSE PAS EN LIGNE.
     * `hotels/getPaymentConfiguration` n'existe que chez Mews : sur notre
     * Distributor il tombe en 501, l'appel lève, et le `catch` ci-dessous
     * affichait « échec » AU CHARGEMENT de l'écran — avant que le client ait
     * touché quoi que ce soit. Une page de réservation parfaitement
     * fonctionnelle s'ouvrait sur un message d'erreur. */
    if (sejour.debite || horsMews) return;
    let annule = false;
    chargerConfigPaiement(cfg, langue)
      .then((c) => { if (!annule) setPublicKey(c.publicKey); })
      .catch(() => { if (!annule) setErreur(T.echec); });
    return () => { annule = true; };
  }, [sejour.debite, horsMews, langue, T]);

  /* L'envoi final, une fois la carte tokenisée par PciProxy.
   *
   * ⚠️ TROIS TEMPS, ET L'ORDRE EST LA CORRECTION DU 27/08/2026 :
   *   1. poser la réservation avec la carte — elle sort `Optional` ;
   *   2. AUTHENTIFIER la carte (3-D Secure) ;
   *   3. seulement ensuite, confirmer — c'est la confirmation qui déclenche la
   *      préautorisation chez Mews, et elle échoue en silence sur une carte
   *      non authentifiée. Constaté sur la résa 29841, `Confirmed` avec sa
   *      carte et sans le moindre euro préautorisé.
   *
   * Beaucoup de cartes passent « sans friction » : `autoriserCarte` répond
   * `Authorized` du premier coup et le client ne voit aucune redirection. */
  const finaliserCarte = useCallback(async (jeton: string) => {
    if (!moisAn) return;
    const donneesSejour = {
      lignes: sejour.lignes, arrivee: sejour.arrivee, depart: sejour.depart,
    };
    try {
      // ── Temps 1 : la réservation, avec la carte ────────────────────────────
      const r = await fetch("/api/corniche/reserver", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotel,
          langue,
          client: client(),
          sejour: { ...donneesSejour, notes: motHotel.trim() || undefined },
          carte: {
            jeton,
            // Mews attend 'AAAA-MM' quand PciProxy raisonne en MM/AA.
            expiration: `20${moisAn[2]}-${moisAn[1]}`,
            porteur: porteur.trim(),
          },
        }),
      });
      const j = await r.json().catch(() => null);
      if (r.status === 409) { setErreur(T.plusDispo); relacher(); return; }
      if (!r.ok || !j?.carteId || !j?.reservationIds?.length) {
        setErreur(T.echec); relacher(); return;
      }

      /* La carte est saisie et la chambre posée : la marche `carte`, comme aux Voiles. */
      jalon(maison, "carte");

      // ── Temps 2 : l'authentification de la carte ───────────────────────────
      setEtape(T.auth3ds);
      let etat: string | null = null;
      try {
        etat = await autoriserCarte(cfg, {
          carteId: j.carteId, navigateur: infosNavigateur(), langue,
        });
      } catch {
        // Mews n'a pas répondu. On ne confirme pas : la chambre se relâchera
        // toute seule, et mieux vaut un client au téléphone qu'une réservation
        // que personne ne garantit.
        setErreur(T.echec); relacher(); return;
      }

      if (etat === "Declined") { setErreur(T.refusee3ds); relacher(); return; }

      if (etat !== "Authorized") {
        /* La banque veut voir le client. On dépose de quoi reprendre le fil au
         * retour — sans rien de bancaire — et on l'emmène. */
        setEtape(T.redirige);
        poserVente({
        hotel,
          carteId: j.carteId,
          groupeId: j.groupeId,
          numeros: j.numeros ?? [],
          reservationIds: j.reservationIds,
          sejour: donneesSejour,
          client: client(),
          langue,
        });
        jalon(maison, "3ds");
        const retour = `${window.location.origin}${window.location.pathname}?apres3ds=1`;
        window.location.href = lien3DSecure(j.carteId, retour);
        return;
      }

      // ── Temps 3 : la vente se ferme ────────────────────────────────────────
      await conclureCarte({
        carteId: j.carteId, reservationIds: j.reservationIds,
        groupeId: j.groupeId, numeros: j.numeros ?? [], sejour: donneesSejour,
      });
    } catch {
      setErreur(T.echec);
      relacher();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moisAn, langue, prenom, nom, email, telephone, motHotel, porteur, sejour, onReserve, T]);

  /* La confirmation du flexible. Le serveur revérifie l'autorisation chez Mews
   * avant de confirmer : ce que dit le navigateur ne fait pas foi. */
  const conclureCarte = async (
    { carteId, reservationIds, groupeId, numeros, sejour: s3 }:
    {
      carteId: string; reservationIds: string[]; groupeId: string; numeros: string[];
      sejour: { lignes: LigneChoisie[]; arrivee: string; depart: string };
    },
  ) => {
    const r = await fetch("/api/reserver/carte", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hotel, langue, carteId, reservationIds, sejour: s3 }),
    });
    if (!r.ok) { setErreur(T.echec); relacher(); return; }
    onReserve({ groupeId, numeros, client: client() });
  };

  const finaliserCarteRef = useRef(finaliserCarte);
  useEffect(() => { finaliserCarteRef.current = finaliserCarte; }, [finaliserCarte]);

  // Le chargement de PciProxy et le montage des deux iframes.
  useEffect(() => {
    if (sejour.debite || horsMews || !publicKey) return;
    let annule = false;

    const monter = () => {
      if (annule || !window.SecureFields) return;
      const api = new window.SecureFields();
      sf.current = api;
      /* ⚠️ LA FORME OBJET, PAS LA CHAÎNE NUE — et pour deux raisons.
       *
       * `inputType: "tel"` fait ouvrir le pavé numérique sur téléphone. Sans
       * lui, PciProxy sert un champ texte et le client se retrouve devant un
       * clavier alphabétique pour taper seize chiffres. C'est le genre de
       * friction qui se paie à l'endroit exact où l'on demande une carte.
       *
       * Et c'est la forme documentée (`docs.datatrans.ch/docs/secure-fields-
       * options`) : la chaîne nue marche, mais ne laisse rien régler. Le doute
       * noté le 25/08 sur `placeholderElementId` se tranche ici, dans le bon
       * sens.
       *
       * Les styles s'appliquent DEDANS l'iframe : notre CSS ne l'atteint pas,
       * et sans eux la saisie du client n'a ni la taille ni la police du reste
       * du formulaire. */
      api.initTokenize(
        publicKey,
        {
          cardNumber: {
            placeholderElementId: "pciproxy-numero",
            inputType: "tel",
            placeholder: "1234 5678 9012 3456",
          },
          cvv: {
            placeholderElementId: "pciproxy-crypto",
            inputType: "tel",
            placeholder: "123",
          },
        },
        {
          styles: {
            "*": "font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;"
              + "font-size: 15px; color: #20323d; border: 0; outline: 0;"
              + "width: 100%; height: 100%; background: transparent;",
            "*::placeholder": "color: #b0b6ba;",
          },
        },
      );
      api.on("ready", () => { if (!annule) setPret(true); });
      api.on("success", (d) => {
        const jeton = typeof d.transactionId === "string" ? d.transactionId : null;
        if (!jeton) { setErreur(T.carteRefusee); relacher(); return; }
        void finaliserCarteRef.current(jeton);
      });
      api.on("error", () => {
        if (annule) return;
        setErreur(T.carteRefusee);
        relacher();
      });
    };

    if (window.SecureFields) { monter(); return () => { annule = true; }; }

    const balise = document.createElement("script");
    balise.src = SCRIPT_PCIPROXY;
    balise.async = true;
    balise.onload = monter;
    balise.onerror = () => { if (!annule) setErreur(T.echec); };
    document.head.appendChild(balise);

    return () => {
      annule = true;
      try { sf.current?.destroy?.(); } catch { /* PciProxy n'expose pas toujours destroy */ }
    };
  }, [sejour.debite, horsMews, publicKey, T]);

  const envoyerCarte = () => {
    if (enCours.current) return;
    setErreur(null);
    if (!coordonneesOk) { setErreur(prenom.trim() && nom.trim() ? T.emailInvalide : T.champsManquants); return; }
    if (!moisAn) { setErreur(T.expInvalide); return; }
    enCours.current = true;
    setEnvoi(true);
    // À partir d'ici la main passe à PciProxy : la suite arrive dans `success`.
    sf.current?.submit({ expm: Number(moisAn[1]), expy: Number(moisAn[2]) });
  };

  /* ══════════════════ RÉSERVER SANS RIEN PAYER ═══════════════════════════════
   *
   * UN SEUL TEMPS, et c'est tout l'écart avec Mews : `/api/reserver` crée une
   * réservation FERME chez lessclic et rend `termine: true`. Pas d'option à
   * confirmer, pas de carte à authentifier, pas de checkout à consommer — donc
   * aucun des trois endroits où le tunnel de Mews peut se perdre.
   *
   * ⚠️ Un tarif prépayé n'arrive jamais ici : le serveur le refuse en 501 avec
   * sa raison, qu'on affiche telle quelle plutôt que « échec ». Le client doit
   * comprendre qu'il lui faut choisir un autre tarif, pas croire à une panne. */
  const reserverSurPlace = async () => {
    if (enCours.current) return;
    setErreur(null);
    if (!coordonneesPretes()) return;
    enCours.current = true;
    setEnvoi(true);
    jalon(maison, "reserver");
    const precedente = venteGardee(hotel);
    try {
      const r = await fetch("/api/corniche/reserver", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotel, langue, client: client(),
          /* La vente en attente de ce navigateur : NWH l'annule avant de poser les nouvelles options, pour que sa
           * propre option ne cache plus la chambre au client. Pas celle de CET écran : c'est un second clic. */
          ...(precedente && precedente.cle !== cleEcran.current ? { venteEnCours: precedente.jeton } : {}),
          sejour: {
            lignes: sejour.lignes, arrivee: sejour.arrivee, depart: sejour.depart,
            notes: motHotel.trim() || undefined,
            ...(parStripe ? { petitDejeuner: petitDej, totalAffiche: total } : {}),
          },
          /* Site vitrine : Stripe revient sur cette page (le serveur borne le chemin). */
          pageRetour: window.location.pathname,
        }),
      });
      const j = await r.json().catch(() => null);
      const refuse = () => {
        const refus = lireRefus(r.status, j);
        jalon(maison, "vente_echec", { raison: refus.perdue === "prix" ? "prix_change" : refus.perdue ?? (j?.erreur === "refus" ? "refus" : "panne") });
        relacher();
        if (refus.perdue) onPerdue(refus.perdue === "prix" ? T.prixChange : T.partie, { ...client(), mot: motHotel });
        else setErreur(refus.message ?? T.echec);
      };
      if (r.status === 409) { refuse(); return; }
      /* HotSoft : la chambre est tenue, la suite se passe chez Stripe — on y part, et le retour
       * revient sur cette page avec `?vente=`, que le moteur relit. */
      /* 🔴 LE JALON `carte` MANQUAIT ICI, et c'est le chemin de TOUTES les ventes de la Corniche : le
       * tunnel passait de 22 « paiement » à 0 « carte » puis 5 « confirmée ». Même règle qu'aux Voiles
       * (`src/app/reserver/Paiement.tsx`) : coordonnées valides, chambre tenue, départ vers la page
       * Stripe où la carte se tape. Ce qui s'y passe ensuite se lit au retour (`?vente=`) : confirmée,
       * refusée (`3ds_echec`), ou abandon. Rien du client dans le jalon. */
      if (r.ok && typeof j?.redirection === "string") {
        jalon(maison, "carte");
        /* Le navigateur garde la vente : s'il perd la page Stripe, il la retrouve en revenant (reprendre / annuler). */
        if (typeof j?.jeton === "string") {
          garderVente(hotel, {
            hotel, jeton: j.jeton, cle: cleEcran.current, chambres: sejour.chambres ?? sejour.resume,
            arrivee: sejour.arrivee, depart: sejour.depart,
          });
        }
        window.location.href = j.redirection;
        return;
      }
      if (!r.ok || !j?.termine) {
        refuse();
        return;
      }
      onReserve({ groupeId: String(j.groupeId ?? ""), numeros: (j.numeros ?? []) as string[], client: client() });
    } catch {
      jalon(maison, "vente_echec", { raison: "panne" });
      setErreur(T.echec);
      relacher();
    }
  };

  /* ══════════════════ Chemin PRÉPAYÉ — Mews Payments Checkout ═══════════════
   * Temps 1 : poser l'option, et récupérer la demande de paiement que Mews a
   * fabriquée lui-même en créant la réservation. */
  const ouvrir = async () => {
    if (enCours.current) return;
    setErreur(null);
    if (!coordonneesOk) { setErreur(prenom.trim() && nom.trim() ? T.emailInvalide : T.champsManquants); return; }
    enCours.current = true;
    setEnvoi(true);
    try {
      const r = await fetch("/api/corniche/reserver", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotel,
          langue,
          client: client(),
          sejour: {
            lignes: sejour.lignes, arrivee: sejour.arrivee, depart: sejour.depart,
            notes: motHotel.trim() || undefined,
          },
        }),
      });
      const j = await r.json().catch(() => null);
      if (r.status === 409) { setErreur(T.plusDispo); relacher(); return; }
      if (!r.ok || !j?.demandeId) { setErreur(T.echec); relacher(); return; }
      setOuverte(j as Ouverte);
      relacher();
    } catch {
      setErreur(T.echec);
      relacher();
    }
  };

  /* Temps 2 : la vente ne se ferme QUE quand le paiement a abouti. */
  const finaliserPaiement = useCallback(async () => {
    if (!ouverte) return;
    /* Le checkout de Mews vient d'aboutir : la carte est saisie ET acceptée. */
    jalon(maison, "carte");
    try {
      const r = await fetch("/api/reserver/confirmer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hotel,
          langue,
          reservationIds: ouverte.reservationIds,
          demandeId: ouverte.demandeId,
          sejour: { lignes: sejour.lignes, arrivee: sejour.arrivee, depart: sejour.depart },
        }),
      });
      if (!r.ok) { setErreur(T.echec); return; }
      onReserve({ groupeId: ouverte.groupeId, numeros: ouverte.numeros, client: client() });
    } catch {
      setErreur(T.echec);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouverte, langue, sejour, onReserve, prenom, nom, email, telephone, T]);

  const finaliserPaiementRef = useRef(finaliserPaiement);
  useEffect(() => { finaliserPaiementRef.current = finaliserPaiement; }, [finaliserPaiement]);

  /* Le checkout de Mews, injecté dans notre page.
   *
   * ⚠️ PAS DE `dataBaseUrl` ICI. Ce paramètre pointe le checkout sur
   * l'environnement de démonstration : laissé en production, le trafic réel y
   * partirait en silence et aucun paiement ne serait encaissé. */
  useEffect(() => {
    if (!ouverte) return;
    let annule = false;

    const monter = () => {
      const api = window.Mews?.PaymentCheckout;
      if (annule || !api) return;
      api.load({
        containerId: "mews-checkout",
        requestId: ouverte.demandeId,
        languageCode: langue === "fr" ? "fr-FR" : "en-GB",
        /* ⚠️ ON NE REDEMANDE PAS CE QU'ON A DÉJÀ.
         * Sans cet objet, le checkout affiche son propre formulaire de
         * coordonnées de facturation — le client vient de saisir son nom, son
         * email et son téléphone à l'écran précédent, et on les lui
         * redemanderait à l'instant où il sort sa carte. `details` fourni, le
         * formulaire disparaît entièrement (`prefillDetails` le montrerait
         * pré-rempli, ce qui laisse encore un mur de champs à traverser). */
        payer: {
          details: {
            firstName: prenom.trim(),
            lastName: nom.trim(),
            email: email.trim(),
            /* ⚠️ UN CHAMP FACULTATIF NE DOIT JAMAIS EMPÊCHER D'ENCAISSER, et
             * c'est exactement ce qui arrivait. Mews valide `telephone` et
             * REJETTE TOUTE LA CONFIGURATION s'il ne lui plaît pas :
             *
             *   Uncaught Error: Invalid payment checkout configuration:
             *   payer.details.telephone: Invalid input
             *
             * Le cadre de paiement ne se montait alors pas du tout — pas de
             * message, pas d'erreur visible pour le client, juste un blanc à
             * l'endroit où il sort sa carte. Constaté en PRODUCTION le
             * 31/08/2026 : tout client tapant son numéro autrement qu'en E.164
             * ne pouvait pas payer, en silence.
             *
             * On envoie donc le numéro seulement s'il est normalisable, et on
             * l'omet sinon : Mews n'en a pas besoin pour débiter une carte, et
             * une vente vaut mieux qu'un champ de plus. */
            ...(telephoneE164(telephone) ? { telephone: telephoneE164(telephone)! } : {}),
          },
        },
        /* Le résumé de surcharge n'a rien à dire ici : l'hôtel n'en applique
         * pas, et un bandeau vide au-dessus du montant fait douter. */
        layout: { hidden: { surchargeSummary: true } },
        onSuccess: () => { if (!annule) void finaliserPaiementRef.current(); },
        /* Mews donne la raison dans `event.error` — un texte lisible, pas un
         * code stable. On la journalise telle quelle : sans elle, un refus
         * ressemble à une panne et on cherche du mauvais côté. Le client, lui,
         * ne voit que la phrase utile et le téléphone. */
        onFailure: (e?: { type?: string; error?: string }) => {
          console.error("Mews checkout —", e?.type, e?.error);
          if (!annule) setErreur(T.echecPaiement);
        },
        // Aux couleurs de la maison. Mews ne laisse pas régler la typographie,
        // mais les couleurs et le rayon suffisent à ce que le cadre n'ait pas
        // l'air d'appartenir à quelqu'un d'autre au moment de payer.
        styles: {
          global: {
            textColorPrimary: "#20323d",
            textColorSecondary: "#6b7a82",
            backgroundColor: "#ffffff",
            borderRadius: 12,
          },
          button: {
            backgroundColor: "#c6a972",
            textColor: "#00263a",
            hover: { backgroundColor: "#d4bb8c" },
          },
          input: { borderColor: "#e3e0d9", focus: { borderColor: "#c6a972" } },
          spinner: { primaryColor: "var(--brand)", secondaryColor: "#c6a972", tertiaryColor: "#e3e0d9" },
        },
      });
    };

    if (window.Mews?.PaymentCheckout) { monter(); }
    else {
      const balise = document.createElement("script");
      balise.src = SCRIPT_CHECKOUT;
      balise.async = true;
      balise.onload = monter;
      balise.onerror = () => { if (!annule) setErreur(T.echec); };
      document.head.appendChild(balise);
    }

    return () => {
      annule = true;
      try { window.Mews?.PaymentCheckout?.destroy?.(); } catch { /* déjà parti */ }
    };
  }, [ouverte, langue, T, prenom, nom, email, telephone]);

  /* Fermer avant d'avoir payé : on renonce à la demande. L'option, elle,
   * s'éteint toute seule au bout de vingt minutes. */
  const fermer = () => {
    if (ouverte) {
      void fetch(`/api/reserver/confirmer?hotel=${hotel}&demande=${ouverte.demandeId}`, { method: "DELETE" }).catch(() => {});
    }
    onFermer();
  };

  // Échap ferme, et le focus ne quitte pas la surcouche.
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !envoi) { e.preventDefault(); fermer(); }
      if (e.key === "Tab" && boite.current) {
        const cibles = boite.current.querySelectorAll<HTMLElement>(
          "button:not([disabled]), input, textarea, a[href]",
        );
        if (!cibles.length) return;
        const premier = cibles[0], dernier = cibles[cibles.length - 1];
        if (e.shiftKey && document.activeElement === premier) { e.preventDefault(); dernier.focus(); }
        else if (!e.shiftKey && document.activeElement === dernier) { e.preventDefault(); premier.focus(); }
      }
    };
    document.addEventListener("keydown", touche);
    return () => document.removeEventListener("keydown", touche);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [envoi, ouverte]);

  const champ = "w-full scroll-mt-10 rounded-xl border border-[#e3e0d9] bg-white px-3.5 py-2.5 text-[16px] text-navy outline-none sm:text-[15px] transition-colors placeholder:text-[#b0b6ba] focus:border-gold";
  const etiquette = "block text-[12px] font-semibold uppercase tracking-[0.08em] text-[#8a9299]";

  /* Ce qui manque se dit sur la ligne du nom du champ : rien ne descend quand le message paraît. */
  const nomDuChamp = (texte: string, manque: string | null) => (
    <span className="flex items-baseline justify-between gap-2">
      <span className={etiquette}>{texte}</span>
      {manque && <span role="alert" className="text-[12px] font-semibold leading-none text-[#a8571f]">{manque}</span>}
    </span>
  );
  const bord = (manque: string | null) => (manque ? { "aria-invalid": true, style: { borderColor: "#a8571f" } } : {});

  // Les coordonnées : les mêmes des deux côtés, elles ne se dupliquent pas.
  const coordonnees = (
    <div className="mt-5 grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1.5">
        {nomDuChamp(T.prenom, faute.prenom)}
        <input name="prenom" {...bord(faute.prenom)} className={champ} value={prenom} onChange={(e) => setPrenom(e.target.value)} autoComplete="given-name" />
      </label>
      <label className="grid gap-1.5">
        {nomDuChamp(T.nom, faute.nom)}
        <input name="nom" {...bord(faute.nom)} className={champ} value={nom} onChange={(e) => setNom(e.target.value)} autoComplete="family-name" />
      </label>
      <label className="grid gap-1.5 sm:col-span-2">
        {nomDuChamp(T.email, faute.email)}
        <input name="email" {...bord(faute.email)} className={champ} type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
      </label>
      <label className="grid gap-1.5 sm:col-span-2">
        <span className={etiquette}>{T.telephone}</span>
        <input className={champ} type="tel" inputMode="tel" value={telephone} onChange={(e) => setTelephone(e.target.value)} autoComplete="tel" />
        <span className="text-[12px] text-[#8a9299]">{T.telephoneAide}</span>
      </label>
      <label className="grid gap-1.5 sm:col-span-2">
        <span className={etiquette}>{T.mot}</span>
        <textarea className={`${champ} min-h-[64px] resize-y`} value={motHotel} onChange={(e) => setMotHotel(e.target.value)} maxLength={500} />
        <span className="text-[12px] text-[#8a9299]">{T.motAide}</span>
      </label>
    </div>
  );

  const bandeauReglement = sejour.reglement ? (
    <p className="mt-4 flex items-start gap-2 rounded-xl border border-[#e3e0d9] bg-[#faf7f1] px-3.5 py-3 text-[13px] leading-snug text-[#3c4a52]">
      <svg aria-hidden viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0 text-gold-ink" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="10.5" width="16" height="10" rx="2" />
        <path d="M8 10.5V7.2a4 4 0 0 1 8 0v3.3" />
      </svg>
      {sejour.reglement}
    </p>
  ) : null;

  const messageErreur = erreur ? (
    <p role="alert" className="mt-4 rounded-xl border border-[#e8c7b0] bg-[#fdf6f1] px-4 py-3 text-[13.5px] leading-relaxed text-[#a8571f]">
      {erreur}
    </p>
  ) : null;

  return (
    <div
      role="dialog" aria-modal="true" aria-label={T.titre}
      className="fixed inset-0 z-50 overflow-y-auto bg-navy-deep/92 p-3 sm:p-6"
      onClick={(e) => { if (e.target === e.currentTarget && !envoi) fermer(); }}
    >
      <div ref={boite} className="mx-auto w-full max-w-[560px] rounded-2xl bg-white p-5 shadow-[0_20px_60px_rgba(0,0,0,0.35)] sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-serif text-2xl leading-tight text-navy">
              {ouverte ? T.titrePaiement : T.titre}
            </h2>
            <p className="mt-1 text-[13.5px] text-[#6b7a82]">
              {ouverte ? T.tenue
                : horsMews && !parStripe ? T.sousTitreSurPlace
                : sejour.debite ? T.sousTitrePaiement : T.sousTitreCarte}
            </p>
          </div>
          <button
            type="button" onClick={fermer} disabled={envoi} aria-label={T.fermer}
            className="shrink-0 rounded-full border border-[#e3e0d9] px-3 py-1.5 text-[13px] font-semibold text-[#6b7a82] transition-colors hover:border-gold disabled:opacity-40"
          >
            {T.retour}
          </button>
        </div>

        {/* Ce qu'on achète, rappelé sous les yeux : on ne demande ni carte ni
            argent sans redire pourquoi, ni combien. */}
        <div className="mt-4 flex items-baseline justify-between gap-3 rounded-xl bg-[#faf7f1] px-4 py-3">
          <span className="text-[13.5px] leading-snug text-[#3c4a52]">{sejour.resume}</span>
          <span className="shrink-0 text-[20px] font-bold tabular-nums text-navy">{totalFormate}</span>
        </div>

        {horsMews ? (
          /* ── SANS PAIEMENT EN LIGNE : les coordonnées, et c'est tout ──────
               Pas de champ de carte, parce qu'il n'y a rien à en faire. La
               phrase dit ce qui se passera, et le bouton dit ce qu'il fait. */
          <>
            {coordonnees}
            {parStripe && (cfg.pdjPrix ?? 0) > 0 && (
              /* La vignette tourne à côté de la case : le client qui hésite voit ce qu'il coche (30/10/2026). */
              <label className="mt-5 flex cursor-pointer items-center gap-3 rounded-xl bg-[#faf7f1] px-3 py-2.5 text-[13.5px] leading-snug text-[#3c4a52]">
                <VignettePetitDej legende={T.pdjLegende} />
                <input type="checkbox" checked={petitDej} onChange={(e) => setPetitDej(e.target.checked)} className="h-4 w-4 shrink-0 accent-navy" />
                <span className="flex-1">{T.pdj((cfg.pdjPrix ?? 0).toLocaleString(langue === "fr" ? "fr-FR" : "en-GB", { style: "currency", currency: "EUR" }))}</span>
                <span className="shrink-0 font-semibold tabular-nums text-navy">+{montantPdj.toLocaleString(langue === "fr" ? "fr-FR" : "en-GB", { style: "currency", currency: "EUR" })}</span>
              </label>
            )}
            <p className="mt-5 rounded-xl bg-[#faf7f1] px-4 py-3 text-[13px] leading-relaxed text-[#3c4a52]">
              {parStripe ? (sejour.debite ? T.stripePrepaye : T.stripeFlex) : T.surPlace}
            </p>
            {messageErreur}
            <button
              type="button" onClick={reserverSurPlace} disabled={envoi}
              className="mt-4 w-full rounded-full bg-gold px-6 py-3.5 text-[16px] font-bold text-navy-deep transition hover:brightness-105 disabled:cursor-not-allowed disabled:bg-[#ddd8ce] disabled:text-[#9a9a95]"
            >
              {envoi ? (etape ?? T.envoi) : parStripe ? (sejour.debite ? T.boutonPrepaye(totalFormate) : T.boutonFlex) : T.reserverSurPlace}
            </button>
          </>
        ) : !sejour.debite ? (
          /* ── FLEXIBLE : coordonnées et carte, en un seul écran ───────────── */
          <>
            {coordonnees}

            <h3 className="mt-6 font-serif text-xl text-navy">{T.carte}</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1.5 sm:col-span-2">
                <span className={etiquette}>{T.porteur}</span>
                <input className={champ} value={porteur} onChange={(e) => setPorteur(e.target.value)} autoComplete="cc-name" />
              </label>
              <div className="grid gap-1.5 sm:col-span-2">
                <span className={etiquette}>{T.numero}</span>
                {/* PciProxy injecte son iframe ICI. Le conteneur porte la
                    hauteur : l'iframe arrive sans dimensions et s'écraserait
                    à zéro. */}
                <div id="pciproxy-numero" className={`${champ} h-[44px] py-0`} />
              </div>
              <label className="grid gap-1.5">
                <span className={etiquette}>{T.expiration}</span>
                <input
                  className={champ} value={exp} placeholder="MM/AA" inputMode="numeric" autoComplete="cc-exp"
                  onChange={(e) => {
                    // On formate en saisissant : MMAA devient MM/AA sans que le
                    // client ait à chercher la barre oblique sur un clavier mobile.
                    const n = e.target.value.replace(/\D/g, "").slice(0, 4);
                    setExp(n.length > 2 ? `${n.slice(0, 2)}/${n.slice(2)}` : n);
                  }}
                />
              </label>
              <div className="grid gap-1.5">
                <span className={etiquette}>{T.crypto}</span>
                <div id="pciproxy-crypto" className={`${champ} h-[44px] py-0`} />
              </div>
            </div>

            {bandeauReglement}
            <p className="mt-3 text-[12px] leading-relaxed text-[#6b7a82]">{T.surCarte}</p>
            {messageErreur}

            <button
              type="button" onClick={envoyerCarte}
              disabled={!coordonneesOk || !expOk || !porteur.trim() || !pret || envoi}
              className="mt-5 w-full rounded-full bg-gold px-6 py-3.5 text-[16px] font-bold text-navy-deep transition hover:brightness-105 disabled:cursor-not-allowed disabled:bg-[#ddd8ce] disabled:text-[#9a9a95]"
            >
              {envoi ? (etape ?? T.envoi) : pret ? T.garantir(sejour.reglementFormate) : T.chargement}
            </button>
          </>
        ) : !ouverte ? (
          /* ── PRÉPAYÉ, temps 1 : les coordonnées ──────────────────────────── */
          <>
            {coordonnees}
            {bandeauReglement}
            {messageErreur}
            <button
              type="button" onClick={ouvrir} disabled={!coordonneesOk || envoi}
              className="mt-4 w-full rounded-full bg-gold px-6 py-3.5 text-[16px] font-bold text-navy-deep transition hover:brightness-105 disabled:cursor-not-allowed disabled:bg-[#ddd8ce] disabled:text-[#9a9a95]"
            >
              {envoi ? T.prepare : T.continuer}
            </button>
            <p className="mt-4 text-[12px] leading-relaxed text-[#8a9299]">{T.surCheckout}</p>
          </>
        ) : (
          /* ── PRÉPAYÉ, temps 2 : le checkout de Mews ──────────────────────── */
          <>
            {/* Mews injecte son iframe ICI. Le conteneur porte une hauteur
                minimale : l'application arrive sans dimensions et le cadre
                sauterait au montage. */}
            <div id="mews-checkout" className="mt-5 min-h-[560px]" />
            {messageErreur}
            <p className="mt-4 text-[12px] leading-relaxed text-[#8a9299]">{T.surCheckout}</p>
          </>
        )}

        <p className="mt-2 text-[11.5px] leading-relaxed text-[#a0a8ad]">{T.retractation}</p>
      </div>
    </div>
  );
}
