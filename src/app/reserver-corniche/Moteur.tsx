"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
/* La personnalisation bornée de NWH, réduite à ce que la page du site vitrine utilise. */
const styleMarque = (m: { couleur: string; accent: string; policeTitre?: string | null }) => ({ '--marque-couleur': m.couleur, '--marque-accent': m.accent, '--titre': `${m.policeTitre ? `'${m.policeTitre}'` : 'var(--font-serif, Georgia)'}, Georgia, serif` }) as React.CSSProperties;
import { telInternational, telCompose } from "./telephone";
import Link from "next/link";
import CalendrierSejour from "./CalendrierSejour";
import Image from "next/image";
import Paiement, { type Saisie, type SejourAPayer } from "./Paiement";
import { jourApres, jourParis, sejourAVenir } from "@/lib/jourParis";
import { totalSejour } from "@/lib/totalSejour";
import { VoirPetitDej } from "./VideoPetitDej";
import { jalon } from "@/lib/moteurNwh/mesure";
import { reprendreVente } from "@/lib/moteurNwh/reprise3ds";
import { demanderEnCours, oublierVenteGardee, venteGardee } from "@/lib/moteurNwh/venteEnCours";
import { lireRecherche } from "@/lib/moteurNwh/lienReserver";
import {
  PanneauRooftop, TableConfirmee, useSoirsRooftop, prendreTable, heureLisible,
  type TablePrise, type ChoixTable,
} from "./TableRooftop";
import {
  chercherDisponibilite, chargerCategories, reglementDe, urlPhoto, t,
  type CategorieChambre, type Disponibilite, type GroupeTarifaire, type Langue,
  type Offre, type Tarif,
} from "@/lib/moteurNwh/mews";
import type { ConfigMoteur } from "@/lib/moteurNwh/mews";
/* ⚠️ `privileges` et `RECIT.voiles[langue]` étaient lus dans un
 * fichier du site : l'argumentaire d'un seul hôtel, en dur. Ils arrivent
 * maintenant en props, lus par la page serveur dans `moteur_contenu`. */
export type Privilege = { texte: string; exclusif?: boolean };

/* Le contenu de vente d'une catégorie de chambre : descriptions rédigées,
 * photos choisies par l'hôtel, images du PMS à écarter.
 *
 * ⚠️ Six tables de correspondance vivaient dans ce fichier, indexées par les
 * identifiants de catégorie d'UN hôtel. Deux conséquences : un futur client
 * voyait les descriptions des Voiles sur ses chambres, et les photos pointaient
 * vers `/images/chambres/...` — des fichiers qui n'existent pas dans ce dépôt,
 * donc des vignettes cassées pour l'hôtel de référence lui-même. */
export type ContenuCategorie = {
  description: string | null;
  nomEn: string | null;
  /** Le nom public en français saisi dans l'admin du moteur NWH (15/12/2026) : il passe devant le nom HotSoft. */
  nomFr?: string | null;
  photos: string[];
  photoTete: string | null;
  couverture: string | null;
  photosEcartees: string[];
};
export type Recit = {
  titre: string; photo: string; alt: string; lignes: string[];
  /** Comment on arrive : la contrainte d'effectif de l'hôtel, dite avant
   *  qu'elle ne se découvre sur place. */
  arrivee: { titre: string; lignes: string[] };
  /** Ce que le séjour comprend. `absent` marque ce que l'hôtel n'a PAS : le
   *  dire ici vaut mieux que le laisser découvrir. */
  compris: { titre: string; items: { texte: string; absent?: boolean }[] };
  /** Les communs, en galerie. Une image du dépôt comme une image du PMS. */
  communs: { src: string; alt: string }[];
  /** La visite en vidéo (room tour), verticale. Elle ne se charge qu'au clic :
   *  le moteur ne paie rien tant qu'on ne la demande pas. */
  video?: { src: string; poster: string } | null;
  /** La ligne d’arrivée et de départ du récapitulatif. Absente : la phrase par défaut
   *  (« arrivée autonome à partir de 15 h »), qui serait fausse ailleurs. */
  checkin?: string;
};

/* ─────────────────────────────────────────────────────────────────────────────
 * Écran 1 du tunnel : quand, et combien de personnes.
 *
 * Deux partis pris, tous deux fondés sur ce qu'on a mesuré :
 *
 *  1. « Vous voyagez… » remplace le compteur bloqué sur 2. Un compteur par
 *     défaut à 2 masque les chambres individuelles à ceux qui voyagent seuls —
 *     c'est ce qui les fait si peu vendre aujourd'hui. Ici, la question est
 *     posée, et « seul » est aussi visible que « à deux ».
 *
 *  2. Le prix affiché est le prix complet, taxe de séjour annoncée à côté. Les
 *     frais découverts à la fin sont la première cause d'abandon.
 * ────────────────────────────────────────────────────────────────────────── */

/* Deux reponses, pas trois. « En famille » a ete retire le 25/08 : chaque
 * chambre accueille au plus deux personnes, ni lit bebe ni lit d'appoint. Le
 * bouton promettait donc un sejour que l'hotel ne vend pas. */
type Voyage = "seul" | "deux" | "trois" | "quatre";
const VOYAGES_TOUS: Voyage[] = ["seul", "deux", "trois", "quatre"];
const adultesDe = (v: Voyage) => VOYAGES_TOUS.indexOf(v) + 1;

/** Ce que le client a retenu : de quoi remplir le récapitulatif sans re-chercher. */
type Choix = {
  categorieId: string;
  tarifId: string;
  total: number;
  parNuit: number;
  pourPersonnes: number;
};

/* ⚠️ LE NUMÉRO N'EST PLUS ÉCRIT ICI. Il l'était dans quinze chaînes — dont le
 * BOUTON de l'échec 3-D Secure, où il n'est pas un texte mais la seule action
 * offerte : un client de l'hôtel B dont le paiement échouait appelait Les
 * Voiles, qui n'ont ni sa réservation ni le moyen de la retrouver.
 *
 * Les textes sont une fonction du numéro de l'établissement ; les usages
 * (`T.quelqueChose`) ne changent pas. */
const TEXTES = (tel: string, telEn: string) => ({
  fr: {
    chapo: "Prix tout compris, aucune surprise à l'arrivée.",
    arrivee: "Arrivée", depart: "Départ",
    choisirDates: "Choisissez votre arrivée",
    puisDepart: "· puis votre départ",
    voyageLabel: "Vous voyagez",
    seul: "Seul", deux: "À deux", trois: "À trois", quatre: "À quatre",
    chercher: "Voir les chambres", recherche: "Recherche…",
    choisir: "Dites-nous qui voyage",
    nuits: (n: number) => `${n} nuit${n > 1 ? "s" : ""}`,
    pour1: "Pour une personne",
    aucune: "Aucune chambre disponible sur ces dates.",
    /* ⚠️ UN SÉJOUR REFUSÉ POUR SA LONGUEUR N'EST PAS UNE MAISON PLEINE.
       Depuis qu'un séjour maximum est posé dans Mews (9 nuits), une recherche
       plus longue ne rend rien — et l'écran répondait « aucune chambre
       disponible sur ces dates, essayez des dates voisines ». C'est faux deux
       fois : il reste des chambres, et les dates voisines échoueront
       exactement pareil. On envoyait le client faire le tour du calendrier
       pour rien. */
    tropLong: "Séjour trop long pour une réservation en ligne.",
    tropLongAide: (n: number) =>
      `Il reste de la place sur ces dates, mais pas pour ${n} nuits d'affilée. Raccourcissez le séjour, ou appelez-nous au ${tel} : au-delà, on s'en occupe à la main.`,
    aucuneAide: `Essayez des dates voisines, ou appelez-nous au ${tel} — il reste parfois de la place.`,
    parNuit: "la nuit",
    seulAussi: "Vous voyagez seul ?",
    seulAussiAction: "Voir le prix pour une personne",
    erreur: "La recherche n'a pas abouti.",
    erreurAide: `Réessayez dans un instant, ou appelez-nous au ${tel}.`,
    checkin: "Arrivée autonome à partir de 15 h · départ jusqu'à 12 h en direct",
    colDates: "Vos dates", colOffres: "Nos chambres", colRecap: "Votre séjour",
    attenteOffres: "Choisissez vos dates et dites-nous qui voyage : les chambres disponibles s'afficheront ici.",
    recapVide: "Choisissez une chambre pour voir le total.",
    tarifFlexible: "Tarif flexible", tarifPrepaye: "Prépayé, non remboursable",
    totalSejour: "Total du séjour",
    payer: "Réserver et payer",
    reserverSansDebit: "Réserver",
    /* L'ecran de confirmation. Il ne promet QUE ce qu'on a verifie : la
     * reservation est enregistree, et voici son numero. Pas de « vous allez
     * recevoir un email » tant que le premier test n'aura pas montre que Mews
     * en envoie un — une promesse d'email qui n'arrive jamais coute plus cher
     * qu'un silence. */
    confirmeTitre: "C'est réservé.",
    pdjCompris: "petit-déjeuner compris",
    confirmeSous: "Votre séjour est enregistré à l'hôtel.",
    confirmeNumero: "Votre numéro de confirmation",
    confirmeNumeroAide: "À citer si vous nous appelez. Notez-le quelque part.",
    confirmeQuestion: "Une question sur votre séjour ?",
    confirmeChambre: "Votre chambre",
    confirmeMail: "Un email de confirmation vient de vous être envoyé par l'hôtel.",
    agenda: "Ajouter à mon agenda",
    confirmeRetour: "Revenir à l'accueil",
    economisez: (m: string) => `Économisez ${m}`,
    annulableJusque: (d: string, h: number) => `Annulable sans frais jusqu'au ${d}, ${h} h`,
    modifier: "Modifier",
    voirRecap: "Voir le récapitulatif",
    exclusif: "Exclu direct",
    majPrix: "Mettre à jour les prix",
    // L'etat de repos du bouton de recherche. Il ne dit pas ce qu'on peut
    // faire — il dit qu'il n'y a rien a faire, et c'est justement pour ca
    // qu'il reste a l'ecran : un bouton qui disparait emporte sa ligne avec
    // lui, et tout ce qui est en dessous remonte d'un cran.
    aJour: "Prix à jour",
    /* Les deux reperes de confiance. Ils ne se placent pas au meme endroit
     * parce qu'ils ne repondent pas a la meme question, ni au meme moment :
     * « ou suis-je » se demande en arrivant, « a qui je donne ma carte » se
     * demande au dernier clic. */
    siteOfficiel: "Site officiel",
    /* La phrase se découpe pour que la marque et le montant soient des
     * éléments à part : « Booking » se cite en toutes lettres — l'usage
     * nominatif d'une marque pour comparer des prix est licite, son logo et
     * son identité visuelle ne le sont pas — et le montant se barre. */
    surBooking: ["Sur ", ", ce séjour est à ", "."] as const,
    /* ⚠️ « rooftop » EST LE NOM D'UN LIEU AUX VOILES, pas un type de produit.
     * Chez un autre client c'est le restaurant, le bar, la terrasse — et le
     * module porte déjà son nom (`hotel_modules.config.nom`). Ces libellés
     * l'attendent donc, et se replient sur un mot neutre. */
    rooftopAjouter: (lieu: string) => (lieu ? `Ajouter une table · ${lieu}` : "Ajouter une table"),
    rooftopChoisie: (h: string, lieu: string) => (lieu ? `${lieu} · ${h}` : `Table · ${h}`),
    gainDirect: (m: string) => `Vous gagnez ${m}`,
    ecartIci: "Ici",
    garantieSeule: "Carte en garantie · annulation gratuite jusqu’au jour d’arrivée 18 h",
    /* Ce qui arrive a la carte. Court sur la carte de tarif — il y a deux
     * cartes cote a cote et la place est comptee — entier sur l'ecran de
     * paiement, ou le client a la sienne en main. Les montants sont calcules
     * depuis le groupe tarifaire Mews, jamais ecrits ici. */
    empreinteCourt: (m: string) => `Carte en garantie · ${m} préautorisés`,
    debitCourt: (m: string) => `Débit immédiat · ${m}`,
    empreinteLong: (m: string, pc: string) =>
      `Votre carte n'est pas débitée. Une préautorisation de ${m} (${pc} du séjour) garantit la chambre ; le séjour se règle à l'hôtel.`,
    debitLong: (m: string) =>
      `Votre carte est débitée de ${m} dès la confirmation, soit la totalité du séjour. Ce tarif n'est pas remboursable.`,
    debitLongPartiel: (m: string, pc: string) =>
      `Votre carte est débitée de ${m} (${pc} du séjour) dès la confirmation. Le solde se règle à l'hôtel.`,
    paiementSecurise: "Paiement sécurisé",
    garantieSecurisee: "Rien n’est débité · carte en garantie",
    pasDeMelange: "Une même réservation ne mélange pas les deux tarifs. Retirez vos chambres pour changer.",
    chambreEnPlus: "Ajouter une chambre identique",
    ajouterChambre: "Ajouter une autre chambre",
    ajoutArme: "Choisissez la chambre à ajouter dans la liste",
    chambreEnMoins: "Retirer une chambre",
    retirerLigne: "Retirer",
    plusDeChambres: "Plus de chambre disponible dans cette catégorie",
    xFois: (n: number) => `× ${n}`,
    totalChambres: (n: number) => (n > 1 ? `${n} chambres` : "1 chambre"),
    repriseEnCours: "On finalise votre réservation…",
    repriseEchecTitre: "Un dernier pas nous manque",
    repriseEchec: `Votre banque a bien confirmé, mais nous n'avons pas pu terminer la réservation ici. Appelez-nous au ${tel} : nous la bouclons en deux minutes, rien n'a été débité.`,
    repriseFermer: "Fermer",
    enAttente: (ch: string, du: string, au: string) => `Votre réservation ${ch}, du ${du} au ${au}, est en attente de paiement.`,
    enAttenteReprendre: "Reprendre",
    enAttenteAnnuler: "Annuler",
    enAttenteExpiree: "Cette réservation n’a pas été payée à temps : elle est annulée.",
    enAttenteAnnulee: "Réservation annulée.",
    paiementSecuriseAide:
      "Votre carte est saisie chez notre prestataire de paiement : elle ne transite pas par ce site.",
    couchages: (n: number) => (n <= 1 ? "1 personne" : `${n} personnes`),
    surface: (n: number) => `${n} m²`,
    lit: (cm: number) => `lit ${cm} cm`,
    galerieOuvrir: (n: number) => `Voir les ${n} photos`,
    pdjVoir: "Voir le petit-déjeuner en vidéo", pdjLegende: "Le petit-déjeuner, ce matin au lever du soleil",
    galerieCompteur: (i: number, n: number) => `Photo ${i} sur ${n}`,
    galerieFermer: "Fermer",
    video: "Visite en vidéo",
    galeriePrec: "Photo précédente",
    galerieSuiv: "Photo suivante",
    aideAvant: "Une question avant de réserver ?",
    dontTaxe: (m: string) => `dont ${m} de taxe de séjour`,
    voirDetails: "Détails",
    retour: "Retour",
    remiseDirecte: (pc: number) => `−${pc} % en direct`,
  },
  en: {
    chapo: "All-inclusive prices, no surprises on arrival.",
    arrivee: "Check-in", depart: "Check-out",
    choisirDates: "Choose your arrival",
    puisDepart: "· then your departure",
    voyageLabel: "You are travelling",
    seul: "Alone", deux: "As a couple", trois: "Three of us", quatre: "Four of us",
    chercher: "See the rooms", recherche: "Searching…",
    choisir: "Tell us who is travelling",
    nuits: (n: number) => `${n} night${n > 1 ? "s" : ""}`,
    pour1: "For one person",
    aucune: "No rooms available on these dates.",
    tropLong: "Stay too long to book online.",
    tropLongAide: (n: number) =>
      `We still have rooms on those dates, but not for ${n} nights in a row. Shorten your stay, or call us on ${telEn} — we handle longer stays by hand.`,
    aucuneAide: `Try nearby dates, or call us on ${telEn} — we sometimes have space left.`,
    parNuit: "per night",
    seulAussi: "Travelling alone?",
    seulAussiAction: "See the price for one person",
    erreur: "The search did not go through.",
    erreurAide: `Try again in a moment, or call us on ${telEn}.`,
    checkin: "Self check-in from 3 pm · check-out until noon when booking direct",
    colDates: "Your dates", colOffres: "Our rooms", colRecap: "Your stay",
    attenteOffres: "Choose your dates and tell us who is travelling: available rooms will appear here.",
    recapVide: "Choose a room to see the total.",
    tarifFlexible: "Flexible rate", tarifPrepaye: "Prepaid, non-refundable",
    totalSejour: "Stay total",
    payer: "Book and pay",
    reserverSansDebit: "Book",
    confirmeTitre: "You're booked.",
    pdjCompris: "breakfast included",
    confirmeSous: "Your stay is registered with the hotel.",
    confirmeNumero: "Your confirmation number",
    confirmeNumeroAide: "Quote it if you call us. Write it down somewhere.",
    confirmeQuestion: "A question about your stay?",
    confirmeChambre: "Your room",
    confirmeMail: "A confirmation email has just been sent to you by the hotel.",
    agenda: "Add to my calendar",
    confirmeRetour: "Back to the home page",
    economisez: (m: string) => `Save ${m}`,
    // Mews ne decrit ses tarifs qu'en francais : l'heure arrive en 24 h, il
    // faut la rendre en 12 h ici, sinon on affiche « 18 pm ».
    annulableJusque: (d: string, h: number) =>
      `Free cancellation until ${d}, ${h > 12 ? h - 12 : h === 0 ? 12 : h} ${h >= 12 ? "pm" : "am"}`,
    modifier: "Change",
    voirRecap: "See the summary",
    exclusif: "Direct only",
    majPrix: "Update prices",
    aJour: "Prices up to date",
    siteOfficiel: "Official website",
    surBooking: ["On ", ", this stay is ", "."] as const,
    rooftopAjouter: (lieu: string) => (lieu ? `Add a table · ${lieu}` : "Add a table"),
    rooftopChoisie: (h: string, lieu: string) => (lieu ? `${lieu} · ${h}` : `Table · ${h}`),
    gainDirect: (m: string) => `You win ${m}`,
    ecartIci: "Here",
    garantieSeule: "Card as guarantee · free cancellation until 6 pm on arrival day",
    empreinteCourt: (m: string) => `Card as guarantee · ${m} held`,
    debitCourt: (m: string) => `Charged now · ${m}`,
    empreinteLong: (m: string, pc: string) =>
      `Your card is not charged. A ${m} hold (${pc} of the stay) secures the room; you settle at the hotel.`,
    debitLong: (m: string) =>
      `Your card is charged ${m} on confirmation — the full stay. This rate is non-refundable.`,
    debitLongPartiel: (m: string, pc: string) =>
      `Your card is charged ${m} (${pc} of the stay) on confirmation. The balance is settled at the hotel.`,
    paiementSecurise: "Secure payment",
    garantieSecurisee: "Nothing charged · card guarantee",
    pasDeMelange: "A single booking can't mix the two rates. Remove your rooms to switch.",
    chambreEnPlus: "Add another identical room",
    ajouterChambre: "Add another room",
    ajoutArme: "Pick the room to add from the list",
    chambreEnMoins: "Remove one room",
    retirerLigne: "Remove",
    plusDeChambres: "No more rooms available in this category",
    xFois: (n: number) => `× ${n}`,
    totalChambres: (n: number) => (n > 1 ? `${n} rooms` : "1 room"),
    repriseEnCours: "Finalising your booking…",
    repriseEchecTitre: "One last step is missing",
    repriseEchec: `Your bank confirmed, but we couldn't complete the booking here. Call us on ${telEn} and we'll finish it in two minutes — nothing has been charged.`,
    repriseFermer: "Close",
    enAttente: (ch: string, du: string, au: string) => `Your booking ${ch}, ${du} to ${au}, is awaiting payment.`,
    enAttenteReprendre: "Resume",
    enAttenteAnnuler: "Cancel",
    enAttenteExpiree: "This booking was not paid in time: it has been cancelled.",
    enAttenteAnnulee: "Booking cancelled.",
    paiementSecuriseAide:
      "Your card is entered directly with our payment provider — it never passes through this site.",
    couchages: (n: number) => (n <= 1 ? "1 guest" : `${n} guests`),
    surface: (n: number) => `${n} m²`,
    lit: (cm: number) => `${cm} cm bed`,
    galerieOuvrir: (n: number) => `See all ${n} photos`,
    pdjVoir: "Watch breakfast", pdjLegende: "Breakfast this morning, at sunrise",
    galerieCompteur: (i: number, n: number) => `Photo ${i} of ${n}`,
    galerieFermer: "Close",
    video: "Video tour",
    galeriePrec: "Previous photo",
    galerieSuiv: "Next photo",
    aideAvant: "A question before booking?",
    dontTaxe: (m: string) => `including ${m} city tax`,
    voirDetails: "Details",
    retour: "Back",
    remiseDirecte: (pc: number) => `−${pc}% direct`,
  },
}) as const;

/* Les montants se formatent selon la langue, pas selon la France.
 *
 * « 119,00 € » a la francaise a cote de « Save €10 » a l'anglaise : la page
 * anglaise melangeait deux conventions dans la meme carte. `Intl` sait ou va le
 * symbole et quel separateur decimal employer — fr-FR « 119,00 € », en-GB
 * « €119.00 ». `montant` pour un prix, `montantCourt` pour un appoint — une
 * economie, une taxe — qui n'affiche ses centimes que s'il en a. */
const LOCALE: Record<Langue, string> = { fr: "fr-FR", en: "en-GB" };

const montant = (n: number, langue: Langue) =>
  new Intl.NumberFormat(LOCALE[langue], {
    style: "currency", currency: "EUR",
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(n);

/** « 1 % » — `Intl` sait ou va l'espace insecable, elle n'y est pas en anglais. */
const pourcent = (part: number, langue: Langue) =>
  new Intl.NumberFormat(LOCALE[langue], { style: "percent", maximumFractionDigits: 0 }).format(part);

const montantCourt = (n: number, langue: Langue) =>
  new Intl.NumberFormat(LOCALE[langue], {
    style: "currency", currency: "EUR",
    minimumFractionDigits: 0, maximumFractionDigits: Number.isInteger(n) ? 0 : 2,
  }).format(n);

/* Une pulsation tres breve quand on retient une chambre.
 *
 * Dix millisecondes : la duree d'un declic, pas d'une alerte. Le geste qui
 * engage de l'argent gagne a se sentir sous le doigt, comme un interrupteur.
 *
 * ⚠️ Android seulement. Safari sur iPhone n'implemente pas `vibrate` — la
 * moitie des clients n'aura rien, et c'est pour ca que ca ne porte AUCUNE
 * information : c'est un supplement, jamais le signal que la chambre est
 * retenue. Ce signal-la, c'est la carte qui passe en bleu.
 *
 * Le systeme peut aussi demander moins d'animations : on se tait alors. */
const pulse = () => {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  navigator.vibrate(10);
};

/* Le total roule au lieu de sauter.
 *
 * Le prix est le heros de la page : changer de chambre, de tarif ou de dates le
 * remplacait d'un coup, et rien ne disait que le chiffre venait de bouger. Il
 * court maintenant d'une valeur a l'autre en un tiers de seconde.
 *
 * `tabular-nums` est deja pose sur les deux emplacements — sans lui, les
 * chiffres n'ont pas la meme largeur et le montant tremblerait pendant la
 * course. La duree est courte a dessein : au-dela, on attend un prix.
 *
 * ⚠️ Un lecteur d'ecran ne doit pas entendre les valeurs intermediaires — il
 * annoncerait vingt montants faux. Le vrai total est pose en `aria-label` sur
 * l'element, et la course est masquee (`aria-hidden`). */
function TotalRoulant({ valeur, langue, court = false }: { valeur: number; langue: Langue; court?: boolean }) {
  const format = court ? montantCourt : montant;
  const [affiche, setAffiche] = useState(valeur);
  const depuis = useRef(valeur);
  const image = useRef<number | null>(null);

  useEffect(() => {
    /* Rien d'infini n'entre ici, et surtout rien ne s'y installe.
     *
     * Une valeur non finie traversait l'animation sans encombre — `NaN === 0`
     * est faux, donc la course partait — et la ligne `depuis.current = valeur`
     * la gravait dans la reference. Tout ecart calcule ensuite valait NaN :
     * le montant restait « NaN € » indefiniment, y compris apres le retour de
     * donnees parfaitement valides.
     * On garde le dernier montant connu. Un prix perime se corrige au rendu
     * suivant ; « NaN € » sous les yeux de quelqu'un qui sort sa carte, non. */
    if (!Number.isFinite(valeur)) return;
    const depart = depuis.current;
    const ecart = valeur - depart;
    if (ecart === 0) return;

    // Le systeme peut demander moins d'animations : on saute a la valeur.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      depuis.current = valeur;
      setAffiche(valeur);
      return;
    }

    const t0 = performance.now();
    const DUREE = 340;
    const avance = (t: number) => {
      const p = Math.min(1, (t - t0) / DUREE);
      // Sortie en douceur : le montant freine sur sa valeur au lieu de s'y cogner.
      const e = 1 - Math.pow(1 - p, 3);
      setAffiche(depart + ecart * e);
      if (p < 1) image.current = requestAnimationFrame(avance);
      else depuis.current = valeur;
    };
    image.current = requestAnimationFrame(avance);
    return () => { if (image.current) cancelAnimationFrame(image.current); };
  }, [valeur]);

  // Meme garde a l'affichage : `aria-label` lit `valeur` directement, il
  // annoncerait « NaN euros » a un lecteur d'ecran.
  const sur = Number.isFinite(valeur) ? valeur : affiche;
  return (
    <span aria-label={format(sur, langue)}>
      <span aria-hidden>{format(affiche, langue)}</span>
    </span>
  );
}

/** Le jour de l'hôtel, à l'heure de Paris : celui du téléphone peut être encore la veille (voir `jourParis.ts`). */
const dansNJours = (n: number) => jourApres(jourParis(), n);

/* Un lien « ajouter à mon agenda », sans dépendance ni service tiers.
 *
 * ⚠️ AVEC DES HEURES, PAS EN JOURNÉE ENTIÈRE. La première version passait
 * `AAAAMMJJ/AAAAMMJJ`, que Google rend en événement « toute la journée » : le
 * séjour s'affichait comme un bandeau en haut de l'agenda, sans dire quand
 * arriver ni quand partir — or c'est exactement ce qu'on veut y retrouver.
 * On pose donc l'heure d'arrivée (15 h) et l'heure de départ (12 h), celles
 * que la page annonce partout ailleurs.
 *
 * Le format `AAAAMMJJTHHMMSS` sans `Z` est lu dans le fuseau de l'agenda du
 * client. C'est volontaire : quelqu'un qui note un voyage veut lire « 15 h »,
 * l'heure de l'hôtel, pas l'heure de chez lui convertie. */
const lienAgenda = (
  { titre, lieu, arrivee, depart, details }:
  { titre: string; lieu: string; arrivee: string; depart: string; details: string },
) => {
  const instant = (iso: string, heure: string) => `${iso.replace(/-/g, "")}T${heure}00`;
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: titre,
    dates: `${instant(arrivee, "1500")}/${instant(depart, "1200")}`,
    details,
    location: lieu,
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
};

/** « 12 sept. » — court, parce qu'il partage la ligne avec le nombre de nuits. */
const joli = (iso: string, langue: Langue) => {
  if (!iso) return "";
  const [a, m, j] = iso.split("-").map(Number);
  // Meme fenetre que `nuitsEntre` : entre les deux clics du calendrier, une
  // date peut arriver tronquee. `new Date(NaN, …)` se rend en « Invalid Date »,
  // en toutes lettres, au milieu du recapitulatif.
  if (!Number.isFinite(a) || !Number.isFinite(m) || !Number.isFinite(j)) return "";
  return new Date(a, m - 1, j).toLocaleDateString(langue === "fr" ? "fr-FR" : "en-GB", {
    day: "numeric", month: "short",
  });
};

/* ⚠️ `Math.max(0, NaN)` vaut NaN — il ne protege de rien.
 *
 * Entre les deux clics du calendrier, le sejour est a moitie choisi : l'arrivee
 * est posee, le depart vaut '' (voir `CalendrierSejour` → `onChange(jour, null)`).
 * `Date.parse('')` rend NaN, la soustraction aussi, et le garde-fou le laissait
 * passer. La taxe de sejour devenait NaN, le total avec — et `TotalRoulant`
 * memorisait ce NaN, donc le total restait mort meme une fois les dates
 * redevenues bonnes.
 * Un sejour incomplet, c'est zero nuit. Pas « pas un nombre ». */
/** Une date civile décalée de N jours. Passe par midi UTC pour n'être jamais
 *  mordu par un changement d'heure. */
const ajouterJours = (d: string, n: number) =>
  new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const nuitsEntre = (a: string, b: string) => {
  const jours = (Date.parse(b) - Date.parse(a)) / 86_400_000;
  return Number.isFinite(jours) ? Math.max(0, Math.round(jours)) : 0;
};

// La taxe de séjour entre dans le total et son montant est DIT : annoncée
// d'avance, jamais découverte à la fin.
//
// ⚠️ SON MONTANT VIENT DE LA BASE (`hotels.taxe_sejour`), PAS D'ICI. Ce
// commentaire annonçait « Toulon, 3 étoiles : 1,86 € » comme si la valeur était
// écrite dans le code — elle ne l'est plus depuis la migration 232, et laisser
// le commentaire faisait croire le contraire à qui vient dupliquer le moteur
// pour un autre hôtel. Un commentaire périmé coûte plus cher qu'aucun.

/* La reception de l'hotel. En direct, le telephone est l'autre chemin sans
 * commission : il a sa place au pied du paiement, pas ailleurs.
 *
 * ⚠️ Un visiteur anglophone appelle depuis l'etranger : il lui faut
 * l'indicatif. On le derive du numero national plutot que d'en stocker deux —
 * la marque n'en porte qu'un, et deux champs a tenir a jour finissent par
 * diverger. */
function telephoneAffiche(numero: string, langue: Langue): string {
  if (langue !== "en") return numero;
  const chiffres = numero.replace(/[^\d+]/g, "");
  if (chiffres.startsWith("+")) return numero;
  if (chiffres.startsWith("0")) return `+33 ${numero.slice(1).trim()}`;
  return numero;
}

/* Deux libellés, pas deux paragraphes.
 *
 * Mews décrit ses tarifs en trois lignes de conditions (« Annulable sans frais
 * jusqu'au jour d'arrivée 18h », « Prépaiement à la réservation de 100 % des
 * nuitées, hors extras »…). Le client, lui, arbitre entre DEUX choses : je garde
 * la main, ou je paie moins cher tout de suite. Le reste appartient aux CGV.
 *
 * La distinction est structurelle, pas textuelle : le groupe tarifaire dit si la
 * carte est débitée (`ChargeCreditCard` = prépayé) ou seulement préautorisée
 * (`CreatePreauthorization` = flexible). On ne retombe sur le texte que si le
 * groupe manque — un libellé faux sur une condition d'annulation se paierait au
 * comptoir. */
const libelleTarif = (
  tarif: Tarif | undefined,
  groupes: GroupeTarifaire[],
  langue: Langue,
  T: ReturnType<typeof TEXTES>[Langue],
): string => {
  const groupe = groupes.find((g) => g.Id === tarif?.RateGroupId);
  if (groupe?.SettlementAction === "ChargeCreditCard") return T.tarifPrepaye;
  if (groupe?.SettlementAction === "CreatePreauthorization") return T.tarifFlexible;
  const texte = `${t(tarif?.Name, langue)} ${t(tarif?.Description, langue)}`.toLowerCase();
  return /non[\s-]*remboursable|non[\s-]*refundable|prépaiement|prepay/.test(texte)
    ? T.tarifPrepaye
    : T.tarifFlexible;
};

/** Le tarif debite la carte a la reservation (prepaye) ou la preautorise (flexible) ? */
const estPrepaye = (tarif: Tarif | undefined, groupes: GroupeTarifaire[]): boolean => {
  const groupe = groupes.find((g) => g.Id === tarif?.RateGroupId);
  if (groupe?.SettlementAction === "ChargeCreditCard") return true;
  if (groupe?.SettlementAction === "CreatePreauthorization") return false;
  return /non[\s-]*remboursable|non[\s-]*refundable|prépaiement|prepay/.test(
    `${String(tarif?.Name ?? "")} ${String(tarif?.Description ?? "")}`.toLowerCase(),
  );
};

/* La date reelle d'annulation gratuite.
 *
 * Mews ne la donne nulle part en clair : la seule trace est la phrase du tarif
 * (« Annulable sans frais jusqu'au jour d'arrivee 18h »). On ne la reformule
 * que si elle dit bien « jour d'arrivee » — sinon on se tait plutot que de
 * promettre une date fausse, qui se paierait au comptoir. */
const heureLimite = (tarif: Tarif | undefined, langue: Langue): number | null => {
  const texte = `${t(tarif?.Description, langue)}`.toLowerCase();
  if (!/jour d'arriv|day of arrival/.test(texte)) return null;
  const h = texte.match(/(\d{1,2})\s*h/) ?? texte.match(/(\d{1,2})\s*(?:pm|:00)/);
  const heure = h ? Number(h[1]) : NaN;
  return Number.isInteger(heure) && heure >= 1 && heure <= 23 ? heure : null;
};

/* La photo qui represente le mieux chaque chambre.
 *
 * Mews en heberge trois a cinq par categorie, mais la premiere de la liste est
 * une salle de bain sur deux categories sur trois. On designe donc la bonne par
 * son identifiant (stable : reordonner les photos dans Mews ne le change pas),
 * et on retombe sur la premiere si l'identifiant disparait. */


/* Ce qu'on ne voit pas sur la photo.
 *
 * Une photo montre un lit ; elle ne dit pas s'il y a un balcon, ni si la rue
 * est calme. Ces phrases viennent du descriptif
 * chambres de l'hotel (surfaces, balcons, specificites relevees chambre par
 * chambre) et de la description Mews de la categorie — pas d'un argumentaire.
 * Une phrase par categorie, jamais deux : c'est un tunnel, pas une brochure.
 *
 * Cle = identifiant de categorie Mews, stable. Une categorie inconnue n'affiche
 * rien plutot qu'une phrase generique.
 *
 * Le descriptif recense des lits bebe et des lits d'appoint dans plusieurs
 * chambres : l'hotel ne les propose PAS (tranche le 25/08/2026). Ces colonnes
 * du descriptif ne remontent donc jamais a l'ecran. Les lits jumeaux non plus
 * (retire le 03/09/2026) : on ne les annonce plus sur la superieure.
 */


/* Les noms de chambres en anglais.
 *
 * Mews ne porte les noms de categories qu'en `fr-FR` : la page anglaise
 * affichait « Chambre supérieure - vue mer » a un visiteur qui lit « Flexible
 * rate » deux lignes plus bas.
 *
 * Ce repli ne s'applique QUE si Mews n'a pas de traduction — on le sait en
 * comparant le nom rendu au nom francais. Le jour ou l'hotel saisit les noms
 * anglais dans son back-office, ils passent devant et cette table cesse de
 * servir sans qu'on y touche.
 */


const nomChambre = (
  contenu: Record<string, ContenuCategorie>,
  categorieId: string,
  cat: CategorieChambre | undefined,
  langue: Langue,
): string => {
  if (!cat) return "—";
  // Le nom public saisi dans l'admin du moteur NWH passe devant celui du PMS (15/12/2026).
  if (langue === "fr" && contenu[categorieId]?.nomFr) return contenu[categorieId].nomFr!;
  if (langue === "en" && contenu[categorieId]?.nomFr && contenu[categorieId]?.nomEn) return contenu[categorieId].nomEn!;
  const traduitParMews = langue === "fr" || cat.nom !== cat.nomFr;
  return traduitParMews ? cat.nom : (contenu[categorieId]?.nomEn ?? cat.nom);
};

/* Tarif public et tarif direct, cote a cote sans rien inventer.
 *
 * Le plan : creer dans Mews deux tarifs derives a -10 %, actives sur la seule
 * configuration du moteur direct et NON mappes dans D-EDGE. Les OTA ne les
 * voient donc jamais.
 *
 * Si l'hotel laisse aussi les tarifs publics actives sur cette configuration,
 * Mews renvoie DEUX prix pour un meme mode d'encaissement : le public et le
 * direct. On affiche alors le public barre, le direct en grand, et le
 * pourcentage CALCULE sur les deux montants — jamais une remise ecrite ici, qui
 * mentirait le jour ou l'hotel change la derivation.
 *
 * Si seuls les tarifs directs sont actives, il n'y a qu'un prix par mode : la
 * carte s'affiche comme avant, sans barre ni pastille. Les deux configurations
 * marchent, aucune n'exige de toucher au code.
 */
type Prix = { tarifId: string; total: number; parNuit: number };
type Carte = { prepaye: boolean; direct: Prix; public: Prix | null };

const cartesDe = (
  prix: Prix[],
  tarifs: Tarif[],
  groupes: GroupeTarifaire[],
  /* ⚠️ Le prepaye ne se vend pas pour une arrivee du jour.
   *
   * Le flexible est annulable sans frais jusqu'a 18 h le jour d'arrivee. Passe
   * ce cap — et pour une arrivee du jour on y est ou presque — les deux tarifs
   * sont exactement le meme produit : une nuit qu'on ne peut plus annuler. Le
   * prepaye ne rachetait alors plus aucun risque, il offrait simplement 10 € de
   * moins pour une contrainte que le client subissait deja.
   * Tranche par Martin le 25/08/2026. Seul le flexible reste affiche. */
  sansPrepaye = false,
): Carte[] => {
  const par = new Map<boolean, Prix[]>();
  for (const p of prix) {
    const cle = estPrepaye(tarifs.find((r) => r.Id === p.tarifId), groupes);
    par.set(cle, [...(par.get(cle) ?? []), p]);
  }
  const cartes: Carte[] = [];
  // Flexible d'abord : c'est celui qui rassure, et le prepaye se lit ensuite
  // comme une economie consentie contre un engagement.
  for (const prepaye of [false, true]) {
    if (prepaye && sansPrepaye) continue;
    const lot = par.get(prepaye);
    if (!lot?.length) continue;
    const tries = [...lot].sort((a, b) => a.total - b.total);
    cartes.push({
      prepaye,
      direct: tries[0],
      public: tries.length > 1 && tries[tries.length - 1].total > tries[0].total
        ? tries[tries.length - 1]
        : null,
    });
  }
  return cartes;
};

/* ⚠️ LA LARGEUR DU LIT NE SE DÉDUIT PLUS DU NOMBRE DE COUCHAGES.
 * Elle valait « 140 si une personne, 160 sinon » — l'inventaire d'UN hôtel,
 * affiché au client comme un fait de sa chambre. Un établissement avec un
 * 90 cm en simple ou un 180 en suite annonçait donc faux sur son propre
 * moteur. Faute d'une source fiable (le PMS ne rend pas la largeur), on ne
 * dit plus rien : mieux vaut taire une caractéristique que l'inventer. */
const litDe = (): number | null => null;

/* Les photos du depot, en plus de celles de Mews.
 *
 * ⚠️ Les huit fichiers de `public/images/chambres/` portent le bandeau
 * « PETIT-DEJEUNER INCLUS / BREAKFAST INCLUDED » incruste en diagonale : ce sont
 * des exports OTA. Elles viennent donc APRES les photos Mews, qui sont les
 * seules propres — la vignette de la carte et la premiere image de la galerie
 * restent sans filigrane. A remplacer par les originaux quand l'hotel les aura.
 */


/* ─────────────────────────── La galerie d'une chambre ───────────────────────
 * « On voit une photo, mais on a rien de plus. » Mews héberge trois à cinq
 * photos par catégorie : les montrer coûte un clic, et c'est exactement ce que
 * le client va chercher ailleurs quand la page ne le lui donne pas.
 *
 * Surcouche plutôt que carrousel dans la carte : le carrousel vole la place des
 * prix, la surcouche ne coûte rien tant qu'on ne l'ouvre pas. Au clavier :
 * Échap ferme, les flèches défilent, le focus part sur le bouton de fermeture
 * et n'en sort pas.
 */
type Photo = { src: string; alt?: string };

/* La visite en vidéo, plein écran. Même cadre que la galerie des photos
 * (fond plein, titre à gauche, fermeture à droite, l'image arrondie au
 * centre) : trois visionneuses de trois styles, c'était une de trop
 * (Martin, 01/12/2026). Verticale, elle tient dans la hauteur ; le fichier
 * ne se charge qu'à l'ouverture, et le son part avec — un clic voulu. */
function Visite({ video, titre, T, onFermer }: {
  video: { src: string; poster: string };
  titre: string;
  T: ReturnType<typeof TEXTES>[Langue];
  onFermer: () => void;
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onFermer(); };
    window.addEventListener("keydown", k);
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = avant; };
  }, [onFermer]);
  return (
    <div
      role="dialog" aria-modal="true" aria-label={T.video}
      className="fixed inset-0 z-[70] flex flex-col bg-[#0c1419] text-white"
      style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-auto flex h-full w-full max-w-5xl flex-col">
        <div className="flex shrink-0 items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-serif text-[18px] leading-tight sm:text-xl">{T.video}</p>
            <p className="truncate text-[12px] text-white/60">{titre}</p>
          </div>
          <button
            type="button" onClick={onFermer} aria-label={T.galerieFermer}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="relative min-h-0 flex-1">
          <div className="absolute inset-0 flex items-center justify-center px-3 pb-4 pt-2 sm:px-16">
            <video
              src={video.src} poster={video.poster} controls autoPlay playsInline preload="none"
              className="aspect-[9/16] max-h-full max-w-full rounded-2xl bg-black shadow-[0_18px_50px_rgba(0,0,0,0.55)] ring-1 ring-white/10"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function Galerie({
  images, titre, debut, T, onFermer,
}: {
  /** Des sources completes : les chambres viennent du CDN Mews, les communs du
   *  depot. La galerie ne sait pas d'ou elles sortent, et n'a pas a le savoir. */
  images: Photo[];
  titre: string;
  /** La photo par laquelle ouvrir : celle de la carte, pour que le clic ne
   *  change pas d'image sous le doigt du client. */
  debut: number;
  T: ReturnType<typeof TEXTES>[Langue];
  onFermer: () => void;
}) {
  const [index, setIndex] = useState(debut);
  const boite = useRef<HTMLDivElement | null>(null);
  const fermeture = useRef<HTMLButtonElement | null>(null);
  // Abscisse du doigt au poser : de quoi distinguer un glisse d'une tape.
  const depart = useRef<number | null>(null);

  const suivante = useCallback(() => setIndex((i) => (i + 1) % images.length), [images.length]);
  const precedente = useCallback(() => setIndex((i) => (i - 1 + images.length) % images.length), [images.length]);

  useEffect(() => { fermeture.current?.focus(); }, []);

  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onFermer(); return; }
      if (e.key === "ArrowRight") suivante();
      if (e.key === "ArrowLeft") precedente();
      // Le focus ne quitte pas la surcouche : sans cela, la tabulation part
      // choisir une chambre derriere une image plein ecran.
      if (e.key === "Tab" && boite.current) {
        const cibles = boite.current.querySelectorAll<HTMLElement>("button");
        if (!cibles.length) return;
        const premier = cibles[0], dernier = cibles[cibles.length - 1];
        if (e.shiftKey && document.activeElement === premier) { e.preventDefault(); dernier.focus(); }
        else if (!e.shiftKey && document.activeElement === dernier) { e.preventDefault(); premier.focus(); }
      }
    };
    document.addEventListener("keydown", touche);
    return () => document.removeEventListener("keydown", touche);
  }, [onFermer, suivante, precedente]);

  const plusieurs = images.length > 1;

  /* La page ne défile plus derrière la galerie : sur téléphone, le doigt qui glisse une photo faisait
     aussi bouger la page dessous. */
  useEffect(() => {
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = avant; };
  }, []);

  /* Fond PLEIN, presque noir : la page ne se lit plus au travers (le voile translucide laissait voir
     les cartes et les prix derrière la photo — « pas ouf », Martin 29/10/2026). */
  return (
    <div
      role="dialog" aria-modal="true" aria-label={titre}
      className="fixed inset-0 z-[70] flex flex-col bg-[#0c1419] text-white"
      style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div ref={boite} className="mx-auto flex h-full w-full max-w-5xl flex-col">
        {/* L'en-tête : le titre et le compteur à gauche, la fermeture à droite — jamais l'un sur l'autre. */}
        <div className="flex shrink-0 items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-serif text-[18px] leading-tight sm:text-xl">{titre}</p>
            {plusieurs && <p className="text-[12px] tabular-nums text-white/60">{index + 1} / {images.length}</p>}
          </div>
          <button
            ref={fermeture} type="button" onClick={onFermer} aria-label={T.galerieFermer}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {/* La photo, entière (`contain`), sur toute la place restante ; le doigt la fait glisser. */}
        <div
          className="relative min-h-0 flex-1"
          onTouchStart={(e) => { depart.current = e.touches[0]?.clientX ?? null; }}
          onTouchEnd={(e) => {
            const x0 = depart.current;
            depart.current = null;
            if (x0 === null || !plusieurs) return;
            const ecart = (e.changedTouches[0]?.clientX ?? x0) - x0;
            if (ecart <= -40) suivante();
            else if (ecart >= 40) precedente();
          }}
        >
          {/* La photo à sa taille, centrée, coins arrondis et ombre douce : l'arrondi épouse la PHOTO, pas
              le cadre (avec `fill` + `contain`, il arrondissait le vide autour). */}
          <div className="absolute inset-0 flex items-center justify-center px-3 py-2 sm:px-16">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={images[index].src}
              src={images[index].src}
              alt={images[index].alt ?? `${titre} — ${T.galerieCompteur(index + 1, images.length)}`}
              className="max-h-full max-w-full rounded-2xl object-contain shadow-[0_18px_50px_rgba(0,0,0,0.55)] ring-1 ring-white/10"
              style={{ animation: "galerie-apparait 220ms ease-out" }}
            />
          </div>
          <style>{`@keyframes galerie-apparait { from { opacity: 0; transform: scale(0.985); } to { opacity: 1; transform: none; } }`}</style>
          {plusieurs && (
            <>
              <button
                type="button" aria-label={T.galeriePrec} onClick={precedente}
                className="absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 backdrop-blur-sm transition hover:bg-black/65 active:scale-95 sm:left-4 sm:h-12 sm:w-12"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
              </button>
              <button
                type="button" aria-label={T.galerieSuiv} onClick={suivante}
                className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 backdrop-blur-sm transition hover:bg-black/65 active:scale-95 sm:right-4 sm:h-12 sm:w-12"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 5l7 7-7 7" /></svg>
              </button>
            </>
          )}
        </div>

        {/* Les miniatures : on voit tout ce qu'il y a, et on va droit à celle qu'on veut. */}
        {plusieurs && (
          <div className="flex shrink-0 justify-center gap-2 overflow-x-auto px-4 py-3">
            {images.map((im, i) => (
              <button
                key={im.src} type="button" onClick={() => setIndex(i)}
                aria-label={T.galerieCompteur(i + 1, images.length)} aria-current={i === index}
                className={`relative h-14 w-20 shrink-0 overflow-hidden rounded-xl transition ${i === index ? "ring-2 ring-white ring-offset-2 ring-offset-[#0c1419]" : "opacity-50 hover:opacity-90"}`}
              >
                <Image src={im.src} alt="" fill sizes="80px" className="object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* Le recit de la maison.
 *
 * Sur PC il vit au bas de la colonne des dates, ou il occupe la place que le
 * calendrier a liberee. Sur telephone les colonnes s'empilent : mis au meme
 * endroit, il repousserait les chambres d'un ecran entier. Il passe donc APRES
 * elles — meme bloc, deux emplacements, un seul jeu de textes. */
function Maison({
  recit, T, variante, onGalerie, onVideo,
}: {
  recit: Recit | null;
  T: ReturnType<typeof TEXTES>[Langue];
  variante: "colonne" | "suite";
  onGalerie: () => void;
  onVideo: () => void;
}) {
  // Le dos de la carte. Sur PC, la colonne ne defile pas : elle se retourne.
  const [dos, setDos] = useState(false);
  if (!recit) return null;
  const surPC = variante === "colonne";

  const bouton = (ouvrir: boolean) => (
    <button
      type="button"
      onClick={() => setDos(ouvrir)}
      aria-expanded={dos}
      className="flex w-full shrink-0 items-center justify-between gap-3 rounded-xl border border-[#e3e0d9] px-4 py-3 text-left text-[14px] font-semibold text-navy transition-colors hover:border-gold hover:bg-[#faf7f1]"
    >
      {ouvrir ? recit.compris.titre : recit.compris.titre}
      <svg
        aria-hidden viewBox="0 0 24 24"
        className={["h-4 w-4 shrink-0 text-gold-ink transition-transform", ouvrir ? "" : "rotate-180"].join(" ")}
        fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
      >
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>
  );

  const retour = (
    <button
      type="button"
      onClick={() => setDos(false)}
      className="flex w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-[#e3e0d9] px-4 py-2.5 text-[14px] font-semibold text-navy transition-colors hover:border-gold hover:bg-[#faf7f1]"
    >
      <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4 text-gold-ink" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M15 5l-7 7 7 7" />
      </svg>
      {T.retour}
    </button>
  );

  /* Le seul bloc élastique de la colonne 1. Tout le reste — dates, voyageurs,
     bouton, photo (qui a déjà son plancher à 110 px) — refuse de rétrécir : si
     ce texte ne pliait pas non plus, la colonne dépasserait par le bas dès
     qu'une ligne s'ajoute au récit, et le `overflow-hidden` de la page la
     couperait en silence. Il ne défile que là où l'écran ne suffit pas ; à la
     hauteur pour laquelle la page est dessinée, aucune barre n'apparaît. */
  const arrivee = (
    <div className="min-h-0 overflow-y-auto">
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8a9299]">
        {recit.arrivee.titre}
      </h2>
      <div className="mt-2 space-y-1.5 text-[13px] leading-relaxed text-[#4a5a63]">
        {recit.arrivee.lignes.map((l) => <p key={l}>{l}</p>)}
      </div>
    </div>
  );

  /* La photo des communs, porte d'entree de la galerie.
   *
   * Sur PC elle prend la place qui reste au bas de la colonne (`flex-1`) ; sur
   * telephone la colonne n'a pas de hauteur a distribuer, et un `flex-1` dans
   * un flux normal se resout a la hauteur minimale — la photo tombait a 110 px
   * de haut. On lui donne donc un rapport de 16/9 sous `lg`, et la place
   * restante au-dela. */
  /* La visite en vidéo se pose sur la même photo, à droite du compteur : un
   * second bouton, frère du premier (deux boutons ne s'imbriquent pas). */
  const photo = (enColonne: boolean) => recit.communs.length > 0 && (
    <div
      className={[
        "relative mt-4 w-full overflow-hidden rounded-xl bg-[#f0ece4]",
        enColonne ? "min-h-[110px] flex-1" : "aspect-[16/9]",
      ].join(" ")}
    >
      <button
        type="button"
        onClick={onGalerie}
        aria-label={T.galerieOuvrir(recit.communs.length)}
        className="group absolute inset-0"
      >
        <Image
          src={recit.communs[0].src} alt={recit.communs[0].alt} fill sizes="(min-width: 1024px) 340px, 100vw"
          className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        />
        <span className="absolute bottom-2 left-2 rounded-full bg-navy-deep/80 px-2.5 py-1 text-[11px] font-semibold text-cream backdrop-blur-sm">
          {T.galerieOuvrir(recit.communs.length)}
        </span>
      </button>
      {recit.video && (
        <button
          type="button"
          onClick={onVideo}
          className="absolute bottom-2 right-2 inline-flex items-center gap-1.5 rounded-full bg-navy-deep/80 py-1 pl-2 pr-2.5 text-[11px] font-semibold text-cream backdrop-blur-sm transition-colors hover:bg-navy-deep"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="h-3 w-3" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
          {T.video}
        </button>
      )}
    </div>
  );

  /* Les trois phrases de la maison, et la liste de ce que le sejour comprend.
   * Deux choses distinctes : sur PC elles partagent le dos de la carte, faute
   * de place ailleurs ; sur telephone le recit se lit a decouvert et seule la
   * liste se replie — elle etait cachee derriere un bouton « Ce qui est
   * compris » qui n'annoncait pas l'histoire qu'il contenait. */
  const histoire = (
    <div className="shrink-0 space-y-1.5 text-[12.5px] leading-relaxed text-[#4a5a63]">
      {recit.lignes.map((l) => <p key={l}>{l}</p>)}
    </div>
  );

  /* Deux colonnes : onze lignes empilees ne tenaient pas dans la face, et
     on avait retire le defilement precisement pour ca. */
  const inclus = (
    <ul className="grid shrink-0 grid-cols-2 gap-x-3 gap-y-1 text-[12.5px] leading-snug text-[#4a5a63]">
      {recit.compris.items.map((i) => (
        <li key={i.texte} className="flex items-start gap-1.5">
          <span aria-hidden className={i.absent ? "text-[#b0b6ba]" : "text-gold-ink"}>
            {i.absent ? "—" : "✓"}
          </span>
          <span className={i.absent ? "text-[#8a9299]" : ""}>
            {i.texte}
            {/* La ligne du petit-déjeuner se voit, en cinq secondes de vidéo. */}
            {!i.absent && /petit-d[ée]j|breakfast/i.test(i.texte) && <VoirPetitDej libelle={T.pdjVoir} legende={T.pdjLegende} />}
          </span>
        </li>
      ))}
    </ul>
  );

  const compris = (
    <>
      {histoire}
      <div className="mt-2.5 border-t border-[#f0ece4] pt-2.5">{inclus}</div>
    </>
  );

  /* ── Telephone : la meme carte, qui se retourne elle aussi ─────────────────
   *
   * Ce bloc ne portait que l'arrivee et un bouton « Ce qui est compris ». Le
   * reste de la maison — la photo du rooftop, les trois phrases, la galerie des
   * communs — n'existait que sur PC : sur telephone, l'ecran ne decrivait
   * jamais l'hotel, et la seule porte vers les photos des communs etait dans la
   * colonne masquee. Or c'est le telephone qui reserve.
   *
   * Le depliage en accordeon a laisse la place a la bascule du PC : c'est le
   * meme carton, il se retourne pareil sur les deux ecrans. Devant, ce qu'on
   * achete (le nom, la photo, l'histoire) puis comment on y entre ; derriere,
   * le detail de ce qui est compris.
   *
   * Les faces se superposent en GRILLE, pas en `absolute` comme sur PC : ici la
   * colonne n'a pas de hauteur a distribuer, et `absolute inset-0` dans un flux
   * normal se resout a zero — la carte disparaissait. Meme cellule de grille
   * pour les deux faces : la boite prend la hauteur de la plus haute, et rien
   * ne saute quand on la retourne. */
  if (!surPC) {
    return (
      <div className="mt-6 border-t border-[#f0ece4] pt-5 lg:hidden">
        {/* La photo et le titre ne tournent pas : ce sont eux, la carte. Faire
            pivoter le bloc entier laissait le dos — huit lignes — sous une face
            haute d'une photo et de trois paragraphes, donc un trou de deux cent
            cinquante pixels sous la liste. Seul le texte se retourne, et le
            rooftop reste a l'ecran des deux cotes. */}
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8a9299]">
          {recit.titre}
        </h2>
        {photo(false)}

        {/* ⚠️ La bascule ne repose PAS sur `backface-visibility` seule.
            Sur le telephone de Martin (Android, 25/08/2026) elle n'etait pas
            honoree : les deux faces s'affichaient l'une sur l'autre et le
            devant apparaissait en miroir — la carte etait aplatie avant d'etre
            tournee. Chrome headless, lui, l'honorait : aucune capture ne
            montrait le defaut.
            Chaque face bascule donc aussi en `visibility`, commutee a 350 ms —
            la moitie des 700 ms de rotation, l'instant ou la carte est sur la
            tranche et ou l'on ne voit rien. L'echange est invisible la ou la
            propriete marche, et il sauve l'effet la ou elle ne marche pas.
            `visibility` et non `hidden` : une face retiree du flux ferait
            retomber la hauteur de la grille au milieu du mouvement. */}
        <div className="mt-3 [perspective:1200px]">
          <div
            className={[
              "grid transition-transform duration-700 ease-in-out [transform-style:preserve-3d]",
              dos ? "[transform:rotateY(180deg)]" : "",
            ].join(" ")}
          >
            <div
              inert={dos}
              className={[
                "col-start-1 row-start-1 flex flex-col [backface-visibility:hidden] [-webkit-backface-visibility:hidden]",
                "[transition:visibility_0s_linear_350ms]",
                dos ? "invisible" : "",
              ].join(" ")}
            >
              {histoire}
              <div className="mt-5">{arrivee}</div>
            </div>

            <div
              inert={!dos}
              className={[
                "col-start-1 row-start-1 flex flex-col [backface-visibility:hidden] [-webkit-backface-visibility:hidden] [transform:rotateY(180deg)]",
                "[transition:visibility_0s_linear_350ms]",
                dos ? "" : "invisible",
              ].join(" ")}
            >
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8a9299]">
                {recit.compris.titre}
              </h2>
              <div className="mt-3">{inclus}</div>
            </div>
          </div>
        </div>

        {/* Un seul bouton, toujours au meme endroit : il ouvre, puis il ferme.
            Deux boutons — un par face — auraient chacun bouge avec la hauteur
            de leur face, et la commande aurait saute d'un cote a l'autre. */}
        <div className="mt-4">{dos ? retour : bouton(true)}</div>
      </div>
    );
  }

  /* ── PC : la carte se retourne ─────────────────────────────────────────────
   * La colonne ne defile plus. Le bas de la carte porte deux faces de meme
   * taille — l'arrivee et la photo devant, ce qui est compris derriere — et le
   * bouton fait pivoter l'ensemble. On voit le carton tourner : le client sait
   * qu'il a retourne quelque chose, pas qu'il a change de page.
   *
   * `backface-visibility` en propriete arbitraire plutot qu'en utilitaire : la
   * regle est la meme depuis dix ans, l'utilitaire a change de nom deux fois. */
  return (
    <div className="mt-6 hidden min-h-0 flex-1 flex-col border-t border-[#f0ece4] pt-5 [perspective:1400px] lg:flex">
      <div
        className={[
          "relative min-h-0 flex-1 transition-transform duration-700 ease-in-out [transform-style:preserve-3d]",
          dos ? "[transform:rotateY(180deg)]" : "",
        ].join(" ")}
      >
        <div
          inert={dos}
          className={[
            "absolute inset-0 flex flex-col [backface-visibility:hidden] [-webkit-backface-visibility:hidden]",
            "[transition:visibility_0s_linear_350ms]",
            dos ? "invisible" : "",
          ].join(" ")}
        >
          {arrivee}
          {photo(true)}
          <div className="mt-4">{bouton(true)}</div>
        </div>

        <div
          inert={!dos}
          className={[
            "absolute inset-0 flex flex-col [backface-visibility:hidden] [-webkit-backface-visibility:hidden] [transform:rotateY(180deg)]",
            "[transition:visibility_0s_linear_350ms]",
            dos ? "" : "invisible",
          ].join(" ")}
        >
          <h2 className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8a9299]">
            {recit.compris.titre}
          </h2>
          <div className="mt-2 flex min-h-0 flex-1 flex-col overflow-y-auto">{compris}</div>
          <div className="mt-3">{retour}</div>
        </div>
      </div>
    </div>
  );
}

/* Les photos qu'on ne montre pas.
 *
 * Trois images Mews sont des salles de bain pures — cuvette, lavabo, cabine.
 * Elles se defendent sur un comparateur, ou l'on verifie qu'il y a bien une
 * douche ; sur la page qui doit donner envie, elles font l'inverse. Ecartees par
 * identifiant, jamais par position : reordonner les photos dans Mews ne doit pas
 * ramener une cuvette en vitrine.
 */


/* La photo de couverture, designee par l'hotel.
 *
 * Martin a choisi ces trois-la a l'ecran le 25/08/2026 : c'est le cadrage qui
 * decide, pas l'ordre de la configuration Mews ni le hasard du premier fichier.
 * Elle prime sur tout le reste, `PHOTO_DE_TETE` compris.
 *
 * ⚠️ Les trois viennent du depot, donc portent le bandeau OTA
 * « PETIT-DEJEUNER INCLUS » incruste en diagonale : il s'affiche desormais sur
 * la vignette de chaque chambre, ce qu'on evitait jusqu'ici en ne servant que
 * des photos Mews en couverture. Retirer une entree d'ici suffit a revenir a la
 * photo Mews, sans rien toucher d'autre.
 *
 * ⚠️ `superieur/3.jpg` est en portrait (512 x 768) quand la vignette est un
 * bandeau : le recadrage ne garde qu'une bande verticale centrale — la porte-
 * fenetre, le palmier et la mer. Verifie a l'ecran, mais c'est le fichier qu'il
 * faudra reprendre le jour ou l'hotel fournira ses originaux.
 */


/** L'image de la carte, prete a poser dans `src` : chemin du depot ou URL Mews. */
const couvertureDe = (
  contenu: Record<string, ContenuCategorie>,
  categorieId: string,
  cat: CategorieChambre | undefined,
  largeur: number,
): string | null => {
  const choisie = contenu[categorieId]?.couverture;
  if (choisie) return choisie;
  const voulue = contenu[categorieId]?.photoTete;
  if (voulue && cat?.images.includes(voulue)) return urlPhoto(voulue, largeur);
  const ecartees = new Set(contenu[categorieId]?.photosEcartees ?? []);
  const repli = cat?.images.find((id) => !ecartees.has(id));
  return repli ? urlPhoto(repli, largeur) : null;
};

/** Toutes les photos d'une chambre : Mews d'abord, le depot ensuite — mais la
 *  couverture en tete, d'ou qu'elle vienne, pour que la galerie s'ouvre sur
 *  l'image qu'on vient de toucher et non sur une autre. */
const photosDe = (
  contenu: Record<string, ContenuCategorie>,
  categorieId: string, cat: CategorieChambre | undefined, nom: string,
): Photo[] => {
  const couverture = couvertureDe(contenu, categorieId, cat, 1400);
  const toutes = [
    ...(cat?.images ?? []).filter((id) => !new Set(contenu[categorieId]?.photosEcartees ?? []).has(id)).map((id) => urlPhoto(id, 1400)),
    ...(contenu[categorieId]?.photos ?? []),
  ];
  const ordonnees = couverture
    ? [couverture, ...toutes.filter((src) => src !== couverture)]
    : toutes;
  return ordonnees.map((src) => ({ src, alt: nom }));
};

export default function ReserverClient(
  { langue, hotel, hotelId, nom, adresse, maison, carteRooftop, nomBar, cfg, contenu, privileges, recit: recitHotel, telephone, taxeSejour, parcours, couleur, accent, logo, policeTitre }: {
    langue: Langue; hotel: string; nom: string; adresse: string; maison: string;
    /* L'hôtel en base, et la carte de son rooftop — le panneau « table au
     * rooftop » ne s'affiche que si l'établissement en a un. */
    hotelId: string; carteRooftop: string;
    /* ⚠️ Publique, et c'est voulu : le navigateur l'envoie déjà à Mews à chaque
     * requête. Elle vient quand même de la BASE — la page serveur la lit et la
     * passe — pour qu'aucun identifiant d'hôtel ne soit écrit dans le code. */
    /** Le nom que l'hôtel donne à son bar-restaurant (« La Terrasse »,
     *  « Rooftop Les Voiles »…). Vide si le module n'est pas nommé. */
    nomBar: string;
    cfg: ConfigMoteur;
    /** Le parcours réglé pour CETTE page — voir `data-parcours` plus bas. */
    parcours: 'a' | 'b' | 'c';
    /** Les couleurs de la marque de l'hôtel. Elles ne dépendent PAS du
     *  parcours : c'est l'ambiance du client, la même sur les trois. */
    couleur: string; accent: string;
    /* ⚠️ LE LOGO N'ARRIVAIT PAS JUSQU'ICI. Le tunnel est la page la plus
     * commerciale du produit, et c'était la seule page publique à n'afficher
     * aucun logo : son en-tête ne rendait que « ← nom » en texte. */
    logo?: string; policeTitre?: string;
    /** Le contenu de vente par catégorie, lu dans `moteur_categories`. */
    contenu: Record<string, ContenuCategorie>;
    privileges: Privilege[]; recit: Recit | null; telephone: string; taxeSejour: number;
  },
) {
  const T = TEXTES(telephone, telInternational(telephone))[langue];
  const recit = recitHotel;

  // La nuit du jour, proposée d'emblée : c'est la demande la plus fréquente en
  // direct, et le calendrier étant posé dans la page, la changer coûte une tape
  // — pas besoin d'effacer quoi que ce soit d'abord.
  const [arrivee, setArrivee] = useState(() => dansNJours(0));
  const [depart, setDepart] = useState(() => dansNJours(1));
  const [voyage, setVoyage] = useState<Voyage | null>(null);
  const [dispo, setDispo] = useState<Disponibilite | null>(null);
  const [categories, setCategories] = useState<Map<string, CategorieChambre>>(new Map());
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState(false);
  /** `true` quand le vide vient de la LONGUEUR du séjour, pas des dates. */
  const [tropLong, setTropLong] = useState(false);
  // La chambre retenue, qui alimente la colonne de droite.
  /* ⚠️ PLUSIEURS CHAMBRES, MAIS UN SEUL GROUPE TARIFAIRE.
   *
   * Contrainte posee par Martin le 27/08/2026, et c'est elle qui rend le
   * multi-chambres SOBRE : on ne melange pas flexible et prepaye dans une meme
   * reservation. Consequence directe — une seule regle d'encaissement, donc un
   * seul moteur de paiement, une seule carte, un seul ecran, une seule
   * confirmation. Tout ce qui a ete ecrit pour une chambre reste vrai.
   *
   * `chambres[0]` fait foi pour tout ce qui decrit LE sejour au singulier : le
   * tarif, l'heure limite d'annulation, la comparaison avec Booking. Les
   * totaux, eux, s'additionnent. */
  const [chambres, setChambres] = useState<Choix[]>([]);
  const dejaLance = useRef(false);
  const zoneOffres = useRef<HTMLElement | null>(null);
  const zoneRecap = useRef<HTMLElement | null>(null);
  const defilerApres = useRef(false);
  // La barre collante du telephone se tait quand le recapitulatif est a l'ecran.
  const [recapVisible, setRecapVisible] = useState(false);
  // Le calendrier ne s'ouvre qu'a la demande, sur telephone comme sur PC. Pose
  // dans la page, il mangeait 700 px de la colonne de gauche pour une date deja
  // choisie — de la place prise a ce que le client est venu voir.
  const [calendrierOuvert, setCalendrierOuvert] = useState(false);
  // La categorie dont on regarde les photos, s'il y en a une.
  const [galerie, setGalerie] = useState<string | null>(null);
  // La chambre dont on a demande les details. Une seule a la fois : la liste
  // reste courte, et c'est bien la longueur qui etait le reproche.
  const [detaille, setDetaille] = useState<string | null>(null);
  // Les criteres de la derniere recherche aboutie. Tant qu'ils correspondent a
  // l'ecran, le bouton or n'a rien a faire la : il pointerait vers une action
  // deja faite, alors que le seul bouton or de la page doit designer l'achat.
  const [cherche, setCherche] = useState<{ a: string; d: string; pax: number } | null>(null);
  /* Compte les recherches abouties. Sert d'unique declencheur a l'animation
   * d'entree des montants : le changer remonte les cartes de tarif, donc
   * rejoue leur animation. On ne peut pas s'appuyer sur le prix lui-meme —
   * passer de « seul » a « a deux » ne change pas seulement les montants,
   * il change les chambres proposees, et faire courir un chiffre d'une
   * chambre a l'autre annoncerait une hausse qui n'existe pas. */
  const [tour, setTour] = useState(0);

  /* Ce que le meme sejour coute sur Booking, par categorie.
   * Les tarifs OTA vivent dans le meme Mews mais ne sont pas publies sur la
   * configuration du moteur — et ne doivent pas l'etre, ils deviendraient
   * reservables en direct. Seul le Connector les lit, donc ca passe par notre
   * serveur, qui les garde quinze minutes en cache. */
  const [tarifPublic, setTarifPublic] = useState<Record<string, { flexible?: number; prepaye?: number }> | null>(null);

  /* La table du rooftop, choisie AVEC la chambre. `tablePrise` n'existe
   * qu'apres la reservation : une table tenue pour un paiement qui echoue est
   * une table perdue et une promesse en l'air. */
  const [tableChoix, setTableChoix] = useState<ChoixTable | null>(null);
  const [tablePrise, setTablePrise] = useState<TablePrise>(null);
  const [dosRooftop, setDosRooftop] = useState(false);

  /* Le reglement. Plus de cle marchande ni de jeton : depuis Mews Payments
   * Checkout, la carte est collectee par un iframe de Mews et le paiement se
   * joue entierement chez eux. L'ecran n'a plus qu'a s'ouvrir. */
  const [paiementOuvert, setPaiementOuvert] = useState(false);

  /* ── LES DEUX JALONS QUI NE TIENNENT PAS DANS UN GESTE ────────────────────
   * Les quatre autres se posent au moment où le visiteur fait quelque chose ;
   * ceux-ci décrivent un ÉTAT de l'écran, d'où les effets. Voir
   * `src/lib/mesure.ts` pour ce qui est mesuré — et ce qui ne l'est pas. */
  useEffect(() => { jalon(maison, "ouverture"); }, []);
  /* La chambre proposee par defaut se paie sans clic de choix : sans ce rattrapage, l'etape
   * « choix » manquait et l'entonnoir sautait une marche (vu le 29/10, 1 paiement pour 0 choix). */
  useEffect(() => {
    if (!paiementOuvert) return;
    /* Le total du panier et la durée : les mêmes que les Voiles (`src/app/reserver`). */
    const contexte = { montant: totalChambres, nuits: cherche ? nuitsEntre(cherche.a, cherche.d) : undefined };
    jalon(maison, "choix", contexte);
    jalon(maison, "paiement", contexte);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paiementOuvert]);
  const [reserve, setReserve] = useState<{
    groupeId: string; numeros: string[];
    client: { prenom: string; nom: string; email: string; telephone: string };
  } | null>(null);
  /* La reprise au retour du 3-D Secure : « en-cours » pendant qu'on confirme,
     « echec » si on n'a pas pu. Un retour de banque qui n'aboutit a rien
     visible est la pire seconde du tunnel. */
  const [reprise, setReprise] = useState<"en-cours" | "echec" | null>(null);
  /* HotSoft : ce que dit le retour de Stripe quand la réservation n'est pas faite (abandon, refus 3-D
     Secure, confirmation qui tarde). Sans lui, l'écran d'échec parlerait d'une banque qui a confirmé. */
  /* Le séjour redit par la confirmation au retour de la page Stripe, quand l'état de l'écran est reparti à zéro. */
  const [recapRetour, setRecapRetour] = useState<{ arrivee: string; depart: string; resume: string; totalFormate: string } | null>(null);
  const [motVente, setMotVente] = useState<{ titre: string; texte: string } | null>(null);
  /* LA VENTE EN ATTENTE DE CE NAVIGATEUR (incident du 08/12/2026) : le client a perdu la page Stripe, son option
     tient la chambre. Le bandeau lui propose de reprendre ou d'annuler ; une nouvelle recherche l'annule d'abord. */
  const [enAttente, setEnAttente] = useState<
    { chambres: string; arrivee: string; depart: string; etat: "ouvert" | "envoi" | "expiree" | "annulee" } | null
  >(null);

  const nuits = nuitsEntre(arrivee, depart);
  const adultes = voyage ? adultesDe(voyage) : 2;

  /* La chambre qui parle pour les autres, et les totaux qui les additionnent.
     Derives : jamais stockes, donc jamais desynchronises de `chambres`. */
  const choix = chambres[0] ?? null;
  const totalChambres = chambres.reduce((t, c) => t + c.total, 0);
  const personnesRetenues = chambres.reduce((t, c) => t + c.pourPersonnes, 0);

  const aJour = !!cherche && cherche.a === arrivee && cherche.d === depart && cherche.pax === adultes;

  // Le cœur de la recherche prend ses dates en argument : au montage, l'état
  // React n'est pas encore à jour quand on relit l'URL.
  const lancer = useCallback(async (
    { adultes: pax, ...dates }: { arrivee: string; depart: string; adultes: number },
  ) => {
    /* Un onglet rouvert après minuit cherchait la veille : on repart de ce soir, et l'écran le montre. */
    const { arrivee: a, depart: d } = sejourAVenir(dates.arrivee, dates.depart);
    if (a !== dates.arrivee) { setArrivee(a); setDepart(d); }
    setChargement(true);
    setErreur(false);
    // Jalon 2 : le visiteur a validé des dates. Voir `src/lib/mesure.ts`.
    jalon(maison, "recherche", { arrivee: a, nuits: nuitsEntre(a, d), personnes: pax });
    try {
      /* 🔴 UNE SECONDE CHANCE AVANT « LA RECHERCHE N'A PAS ABOUTI ». Vu le 19/11/2026 sur le site en
         ligne : au premier chargement, `configuration/get` répond 502 chez NWH (HotSoft froid) et la
         page affiche l'erreur à la place des chambres ; la même requête, rejouée, passe. 105 des 274
         visiteurs du tunnel depuis le 29/10 n'avaient jamais vu une chambre. On rejoue une fois, après
         une courte pause, avant de dire à quelqu'un que ça n'a pas marché. */
      const charger = () => Promise.all([
        chercherDisponibilite(cfg, { arrivee: a, depart: d, adultes: pax, langue }),
        chargerCategories(cfg, langue),
      ]);
      const [dispos, cats] = await charger().catch(async () => {
        await new Promise((ok) => setTimeout(ok, 1200));
        return charger();
      });
      setDispo(dispos);
      setCategories(cats);
      /* Jalon 3 : on lui a montré quelque chose. ⚠️ SEULEMENT S'IL Y A DES
         OFFRES — une liste vide est précisément la marche où l'on perd les
         gens, et la compter comme franchie effacerait l'information. */
      /* Le montant : le séjour le moins cher qu'on lui a montré — celui qu'on confronte à Booking
         quand il repart sans rien choisir. */
      if (dispos?.offres?.length) {
        const moinsCher = Math.min(...dispos.offres.flatMap((o) => o.prix.map((x) => x.total)));
        jalon(maison, "offres", { arrivee: a, nuits: nuitsEntre(a, d), personnes: pax, montant: moinsCher });
      }
      /* ⚠️ POURQUOI IL N'Y A RIEN : la maison est pleine, ou le séjour est trop
         long ? La Booking Engine ne le dit pas — elle rend une liste vide dans
         les deux cas. On le DÉDUIT d'un second appel : les mêmes dates, deux
         nuits seulement. S'il rend des chambres, ce ne sont pas les dates qui
         coincent, c'est la longueur. Une requête de plus, et seulement quand il
         n'y a rien à montrer.
         ⚠️ ON NE RECOPIE PAS « 9 » ICI : la borne vit dans Mews et peut bouger
         demain. Une constante en dur ferait mentir la page ce jour-là. */
      let trop = false;
      if (!dispos.offres.length && nuitsEntre(a, d) > 2) {
        try {
          const court = await chercherDisponibilite(cfg, {
            arrivee: a, depart: ajouterJours(a, 2), adultes: pax, langue,
          });
          trop = court.offres.length > 0;
        } catch { /* on ne conclut rien d'un appel raté */ }
      }
      setTropLong(trop);
      /* SORTIE : il a cherché, on n'avait rien (complet, ou séjour trop long). Manquait ici : les
         recherches sans chambre de la Corniche se confondaient avec celles qui partaient devant les prix. */
      if (!dispos.offres.length) {
        jalon(maison, "aucune_offre", {
          arrivee: a, nuits: nuitsEntre(a, d), personnes: pax, raison: trop ? "trop_long" : "complet",
        });
      }
      setChambres([]); // les prix changent avec les dates : on ne garde pas l'ancien choix
      setCherche({ a, d, pax });
      setTour((t) => t + 1);
      const url = new URL(window.location.href);
      url.searchParams.set("arrivee", a);
      url.searchParams.set("depart", d);
      url.searchParams.set("voyage", VOYAGES_TOUS[Math.min(4, Math.max(1, pax)) - 1]);
      window.history.replaceState(null, "", url);
    } catch {
      setErreur(true);
      /* La sortie `panne` (migration 450 chez NWH) : sans elle, une recherche restée sans réponse du PMS
         se lisait dans l'entonnoir comme un visiteur parti sans rien voir. */
      jalon(maison, "panne");
      setDispo(null);
      setTropLong(false);
    } finally {
      setChargement(false);
    }
  }, [langue, voyage]);

  /* Annule la vente en attente de ce navigateur, s'il en a une : sa propre option ne doit pas lui cacher la chambre.
     Attendu AVANT de chercher — la dispo se calcule chambre rendue. Un échec ne bloque pas la recherche. */
  const libererEnAttente = useCallback(async () => {
    const g = venteGardee(hotel);
    if (!g) return;
    oublierVenteGardee(hotel);
    await demanderEnCours(g, "annuler");
  }, [hotel]);

  /* Une recherche voulue par le client (bouton, occupation) : la vente en attente s'annule d'abord. */
  const relancer = useCallback(async (q: { arrivee: string; depart: string; adultes: number }) => {
    if (venteGardee(hotel)) { setChargement(true); await libererEnAttente(); }
    setEnAttente((e) => (e?.etat === "ouvert" || e?.etat === "envoi" ? null : e));
    return lancer(q);
  }, [hotel, lancer, libererEnAttente]);

  /* La chambre partie, ou son prix changé, au moment de réserver : on le dit au-dessus des chambres, à jour. Ce que le
     client a tapé l'attend dans l'écran de paiement. */
  const [motPerdue, setMotPerdue] = useState<string | null>(null);
  const saisie = useRef<Saisie | null>(null);

  const chercher = useCallback((pax: number) => {
    setMotPerdue(null);
    defilerApres.current = true;
    setCalendrierOuvert(false);
    return relancer({ arrivee, depart, adultes: pax });
  }, [relancer, arrivee, depart]);

  const reprendreEnAttente = async () => {
    const g = venteGardee(hotel);
    if (!g || enAttente?.etat === "envoi") return;
    setEnAttente((e) => (e ? { ...e, etat: "envoi" } : e));
    const r = await demanderEnCours(g, "reprendre");
    if (typeof r?.redirection === "string") { window.location.href = r.redirection; return; }
    /* Plus reprenable (payée trop tard, annulée par la veille) : la chambre est rendue, on remet les prix à jour. */
    oublierVenteGardee(hotel);
    setEnAttente((e) => (e ? { ...e, etat: "expiree" } : e));
    if (cherche) void lancer({ arrivee: cherche.a, depart: cherche.d, adultes: cherche.pax });
  };

  const annulerEnAttente = async () => {
    if (enAttente?.etat === "envoi") return;
    setEnAttente((e) => (e ? { ...e, etat: "envoi" } : e));
    await libererEnAttente();
    setEnAttente((e) => (e ? { ...e, etat: "annulee" } : e));
    if (cherche) void lancer({ arrivee: cherche.a, depart: cherche.d, adultes: cherche.pax });
  };

  // Sur mobile les trois colonnes sont empilées : les chambres apparaissent
  // sous le calendrier, hors écran. Sans ce défilement, le client tape « Voir
  // les chambres » et croit qu'il ne s'est rien passé. Sur grand écran les
  // colonnes sont côte à côte — le résultat est déjà visible, on ne bouge pas.
  useEffect(() => {
    if (!defilerApres.current || chargement) return;
    defilerApres.current = false;
    if (window.matchMedia("(min-width: 1024px)").matches) return;
    zoneOffres.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [chargement, dispo, erreur]);

  /* La barre collante annonce le total et propose d'aller le voir. Arrivé au
   * récapitulatif, elle répétait mot pour mot le bloc juste au-dessus d'elle —
   * même nom de chambre, même montant — et son bouton menait à ce qu'on avait
   * déjà sous les yeux. Elle s'efface dès que le récapitulatif entre à l'écran.
   *
   * Le seuil est bas (10 %) : c'est l'entrée du bloc qui compte, pas sa lecture
   * complète — il fait plus d'un écran de haut sur téléphone. */
  useEffect(() => {
    const cible = zoneRecap.current;
    if (!cible) return;
    const oeil = new IntersectionObserver(
      ([e]) => setRecapVisible(e.isIntersecting),
      { threshold: 0.1 },
    );
    oeil.observe(cible);
    return () => oeil.disconnect();
  }, []);

  // Une recherche est partageable : /reserver?arrivee=…&depart=…&voyage=deux
  // renvoie exactement le même écran. Sert aux liens de la page d'accueil, au
  // partage entre deux personnes qui décident ensemble, et au retour arrière du
  // navigateur — trois moments où un tunnel classique perd le client.
  useEffect(() => {
    if (dejaLance.current) return;
    dejaLance.current = true;
    const p = new URLSearchParams(window.location.search);

    /* LE RETOUR DE STRIPE (moteur HotSoft, migration 423). La page revient avec `?vente=` : on relit
       l'état de la vente au serveur — le paramètre ne prouve rien, c'est le webhook qui confirme. Le
       webhook peut avoir quelques secondes de retard : on relit jusqu'à vingt secondes. */
    const venteId = p.get("vente");
    /* La vente gardée par ce navigateur : un retour de Stripe la clôt (payée, abandonnée — la page le dit) ; sinon
       on demande à NWH si elle attend encore son paiement, et le bandeau propose de la reprendre. */
    const gardee = venteGardee(hotel);
    if (gardee && venteId) oublierVenteGardee(hotel);
    else if (gardee) {
      void demanderEnCours(gardee, "lire").then((r) => {
        if (!r) return; /* muet : on ne sait pas, on ne montre rien */
        if (!r.enCours) { oublierVenteGardee(hotel); return; }
        /* Une page morte qui ne se rouvre pas d'ici : la vente s'abandonne, sans rien dire. */
        if (r.reprenable === false) { void libererEnAttente(); return; }
        setEnAttente({
          chambres: gardee.chambres,
          arrivee: typeof r.arrivee === "string" ? r.arrivee : gardee.arrivee,
          depart: typeof r.depart === "string" ? r.depart : gardee.depart,
          etat: "ouvert",
        });
      });
    }
    if (venteId && /^[0-9a-f-]{36}$/i.test(venteId)) {
      const abandon = p.get("abandon") === "1";
      /* 🔑 `?vente=` RESTE DANS L'ADRESSE tant que la vente est faite ou attendue : recharger la page redonne la
         confirmation. Il ne s'efface que d'une vente qui n'a pas eu lieu. */
      const oublierRetour = () => {
        const u = new URL(window.location.href);
        for (const k of ["vente", "retour", "abandon"]) u.searchParams.delete(k);
        window.history.replaceState({}, "", u);
      };
      /* « retour » n'est vrai qu'une fois : relire la confirmation plus tard ne compte pas une seconde réservation. */
      const compter = () => {
        if (!p.has("retour")) return;
        jalon(maison, "confirmee");
        const u = new URL(window.location.href);
        u.searchParams.delete("retour");
        window.history.replaceState({}, "", u);
      };
      const fr = langue === "fr";
      const dire = (titre: string, texte: string) => { setMotVente({ titre, texte }); setReprise("echec"); };
      setReprise("en-cours");
      void (async () => {
        for (let essai = 0; essai < 10; essai++) {
          /* `h` : l'hôtel de la page — chez NWH, une vente lessclic se demande à SON lessclic. */
          const r = await fetch(`/api/corniche/vente?vente=${venteId}&h=${encodeURIComponent(hotel)}`).then((x) => x.json()).catch(() => null);
          if (r?.statut === "confirmee") {
            setReprise(null);
            /* Ce qui est réservé, tel que NWH l'a vendu. Les noms sont ceux de la page ; un NWH qui ne rend pas encore
               les chambres laisse parler ce que ce navigateur a gardé. */
            const noms = ((r.chambres ?? []) as { id: string; nom: string }[])
              .map((c) => (fr ? contenu[c.id]?.nomFr : contenu[c.id]?.nomEn) ?? c.nom);
            const chambresVendues = [...new Set(noms)]
              .map((n) => { const x = noms.filter((y) => y === n).length; return x > 1 ? `${n} ${T.xFois(x)}` : n; })
              .join(" + ") || gardee?.chambres || "";
            if (typeof r.arrivee === "string" && typeof r.depart === "string" && Number(r.total) > 0) {
              setRecapRetour({
                arrivee: r.arrivee, depart: r.depart, totalFormate: montant(Number(r.total), langue),
                resume: [chambresVendues, T.nuits(nuitsEntre(r.arrivee, r.depart)), r.petitDejeuner ? T.pdjCompris : ""].filter(Boolean).join(" · "),
              });
            }
            setReserve({ groupeId: venteId, numeros: r.numeros ?? [], client: { prenom: r.prenom ?? "", nom: "", email: "", telephone: "" } });
            compter();
            return;
          }
          if (r?.statut === "refusee" || r?.statut === "annulee" || abandon) oublierRetour();
          /* La banque a refusé au 3-D Secure, chez Stripe : la sortie `3ds_echec`, comme aux Voiles. */
          if (r?.statut === "refusee") { jalon(maison, "3ds_echec"); return dire(fr ? "Réservation non faite" : "Booking not made", fr
            ? "Votre banque n’a pas confirmé la carte (3-D Secure) : la réservation n’est pas faite et rien n’a été débité. Vous pouvez réessayer avec une autre carte."
            : "Your bank did not confirm the card (3-D Secure): the booking was not made and nothing was charged. You can try again with another card."); }
          if (r?.statut === "annulee" || abandon) return dire(fr ? "Réservation non faite" : "Booking not made", fr
            ? "Aucune carte n’a été enregistrée ni aucun paiement fait : la réservation n’est pas faite. Vous pouvez la reprendre quand vous voulez."
            : "No card was registered and no payment was made: the booking was not made. You can start again whenever you like.");
          await new Promise((ok) => setTimeout(ok, 2000));
        }
        dire(fr ? "Confirmation en attente" : "Confirmation pending", fr
          ? `Votre banque a répondu, mais la confirmation n’est pas encore arrivée chez nous. Vous recevrez un e-mail dans quelques minutes ; sinon, appelez-nous au ${telephone}.`
          : `Your bank answered, but the confirmation has not reached us yet. You will receive an e-mail within minutes; otherwise call us on ${telInternational(telephone)}.`);
      })();
    }

    /* ⚠️ LE RETOUR DE LA BANQUE. Le 3-D Secure fait quitter la page : le client
       revient ici authentifie, et React est remonte de zero. Sans cette
       reprise, sa reservation reste `Optional` et Mews la relache vingt minutes
       plus tard — il croirait avoir reserve et n'aurait rien.
       Le relais ne porte aucune donnee bancaire, et il ne prouve rien : c'est
       `/api/reserver/carte` qui relit l'autorisation CHEZ MEWS avant de
       confirmer. Voir `reprise3ds.ts`. */
    if (p.get("apres3ds")) {
      // On efface le parametre tout de suite : un rechargement ne doit pas
      // rejouer la reprise, et l'URL partagee ne doit pas la porter.
      window.history.replaceState({}, "", window.location.pathname);
      const vente = reprendreVente(hotel);
      if (vente) {
        setReprise("en-cours");
        void fetch("/api/reserver/carte", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hotel,
            langue: vente.langue,
            carteId: vente.carteId,
            reservationIds: vente.reservationIds,
            sejour: vente.sejour,
          }),
        })
          .then((r) => {
            if (!r.ok) { setReprise("echec"); jalon(maison, "3ds_echec"); return; }
            setReprise(null);
            setReserve({
              groupeId: vente.groupeId, numeros: vente.numeros, client: vente.client,
            });
            /* ⚠️ LE MÊME JALON QUE PLUS BAS, ET IL EST INDISPENSABLE ICI. Une
               réservation reprise après un retour de banque est une
               réservation : l'oublier ferait fuir l'entonnoir au dernier
               barreau, exactement là où on veut être sûr de soi. */
            jalon(maison, "confirmee");
          })
          .catch(() => { setReprise("echec"); jalon(maison, "3ds_echec"); });
      } else {
        // Onglet ferme, navigation privee, ou plus de trente minutes : on ne
        // sait plus de quelle vente il s'agit. Le telephone rattrape.
        setReprise("echec");
        jalon(maison, "3ds_echec");
      }
    }

    /* ⚠️ ON NE LIT PLUS L'URL A LA MAIN ICI.
       Ce bloc n'acceptait qu'une seule forme — la notre, et seulement complete
       (les deux dates ET le voyage). Un lien de reservation gratuit de Google
       Hotels n'a aucune de ces trois choses : Google envoie l'arrivee en trois
       morceaux et la duree en nombre de nuits. Il tombait donc dans le cas
       « rien dans l'URL », et le client qui venait de cliquer un prix et des
       dates dans Google atterrissait sur la nuit du jour — un autre prix que
       celui qu'on lui avait promis, ce qui suffit a faire suspendre la fiche.
       `lireRecherche` connait les deux formes et garde la notre prioritaire. */
    const demande = lireRecherche(p, dansNJours(0), cfg.personnesMax ?? 2);
    if (demande) {
      setArrivee(demande.arrivee); setDepart(demande.depart); setVoyage(demande.voyage);
      void lancer({
        arrivee: demande.arrivee, depart: demande.depart, adultes: demande.adultes,
      });
      return;
    }

    // Rien dans l'URL : on cherche quand meme, sur la nuit du jour et pour deux.
    // Le client atterrit sur des chambres et des prix au lieu d'un formulaire
    // vide — c'est le changement qui pese le plus sur la conversion. La chambre
    // individuelle reste proposee juste en dessous (« Vous voyagez seul ? »).
    setVoyage("deux");
    void lancer({ arrivee, depart, adultes: 2 });
    // Volontairement au montage seul : ensuite, c'est l'utilisateur qui pilote.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Les chambres qui logent le nombre de personnes demande, et elles seules.
   *
   * Mews renvoie aussi l'individuelle sur une recherche a deux, avec son prix
   * pour une personne. On l'a affichee un temps, etiquetee « Pour une personne » :
   * « si je suis a deux, pourquoi je vois l'individuelle ? ». La question est
   * juste — une chambre ou l'un des deux ne dort pas n'est pas une offre. Elle
   * reapparait entiere des qu'on repond « Seul ».
   *
   * Trie du moins cher au plus cher, sur le plus bas des tarifs de chaque
   * chambre. Mews les renvoie dans l'ordre de sa configuration ; un client qui
   * compare des prix les lit de bas en haut. */
  const { principales, offresAffichees } = useMemo(() => {
    const p = (dispo?.offres ?? []).filter((o) => o.pourPersonnes >= adultes);
    const bas = (o: Offre) => Math.min(...o.prix.map((x) => x.total));
    /* L'ordre voulu par l'hôtel, quand il en déclare un (ex. la vue mer balcon d’abord) ;
       sinon du moins cher au plus cher. */
    const rang = (o: Offre) => { const i = (cfg.ordre ?? []).indexOf(o.categorieId); return i < 0 ? 999 : i; };
    const tries = [...p].sort((a, b) => (cfg.ordre?.length ? rang(a) - rang(b) : 0) || bas(a) - bas(b));
    return { principales: tries, offresAffichees: tries };
  }, [dispo, adultes, cfg.ordre]);

  // Memorises : sans cela, `?? []` fabrique un tableau neuf a chaque rendu et
  // relance l'effet qui pose le choix par defaut a chaque passage.
  const tarifs = useMemo(() => dispo?.tarifs ?? [], [dispo]);
  const groupes = useMemo(() => dispo?.groupes ?? [], [dispo]);

  /* Le groupe tarifaire retenu, s'il y en a un. Tant que le panier est vide,
     tous les tarifs sont ouverts ; des la premiere chambre, il ferme l'autre. */
  const groupeDe = useCallback(
    (tarifId: string) => tarifs.find((r) => r.Id === tarifId)?.RateGroupId ?? null,
    [tarifs],
  );
  const groupeRetenu = choix ? groupeDe(choix.tarifId) : null;

  /* Deux chambres sont « la meme ligne » si elles ont la meme categorie, le
     meme tarif et la meme occupation. C'est ce qui permet d'afficher « x2 »
     plutot que deux lignes jumelles. */
  const memeLigne = (a: Choix, b: Choix) =>
    a.categorieId === b.categorieId && a.tarifId === b.tarifId
    && a.pourPersonnes === b.pourPersonnes;

  const combienDe = (c: Choix) => chambres.filter((x) => memeLigne(x, c)).length;

  /* ⚠️ UN CLIC CHOISIT. IL N'AJOUTE QUE SI ON LE LUI A DEMANDE.
   *
   * Premiere version : tout clic ajoutait au panier, et la contrainte « pas de
   * melange » mordait des la premiere chambre. Deux degats immediats, tous deux
   * signales par Martin sur son ecran :
   *  · le prepaye s'eteignait TOUT SEUL, parce que la chambre par defaut est
   *    posee au tarif flexible — le client se voyait interdire un tarif qu'il
   *    n'avait jamais ecarte ;
   *  · changer de chambre demandait deux clics, un pour prendre la Confort et
   *    un pour deselectionner la premiere.
   *
   * La chambre par defaut n'est PAS un choix du client : c'est une proposition.
   * Tant qu'il n'y en a qu'une, un clic la remplace, exactement comme avant le
   * multi-chambres. Le panier ne se compose qu'a la demande explicite, par
   * « Ajouter une chambre » — et c'est seulement la que la contrainte a un sens.
   */
  const [ajoutArme, setAjoutArme] = useState(false);

  /** Le mode composition : soit on l'a arme, soit le panier en compte deja
   *  plusieurs et le client est manifestement en train d'en composer un. */
  const enComposition = ajoutArme || chambres.length > 1;

  const basculerChambre = (c: Choix): boolean => {
    const deja = chambres.some((x) => memeLigne(x, c));
    // Jalon 4 : on ne compte que l'AJOUT — retirer une chambre n'est pas un
    // pas de plus dans le tunnel.
    if (!deja) jalon(maison, "choix", { montant: c.total, nuits: cherche ? nuitsEntre(cherche.a, cherche.d) : undefined });

    if (!enComposition) {
      // Un seul choix a la fois : on remplace, ou on retire si c'etait celui-la.
      setChambres(deja ? [] : [c]);
      return true;
    }

    if (deja) {
      setChambres((liste) => {
        const i = liste.findIndex((x) => memeLigne(x, c));
        return liste.filter((_, k) => k !== i);
      });
      return true;
    }

    // On ajoute : c'est ici, et seulement ici, que les deux tarifs ne se
    // melangent pas.
    if (groupeRetenu && groupeDe(c.tarifId) !== groupeRetenu) return false;
    setChambres((liste) => [...liste, c]);
    setAjoutArme(false);
    return true;
  };

  /* Le « + » du recapitulatif : une chambre de plus, identique.
     Borne par la disponibilite reelle — sans ca, on laisse le client en
     composer trois quand Mews n'en a que deux, et le refus tombe a la fin du
     tunnel, carte en main. C'est le pire endroit pour dire non. */
  /* Le panier, replie : une ligne par chambre distincte, avec sa quantite.
     Deux chambres jumelles font « x2 », pas deux lignes identiques a lire. */
  const lignesPanier = useMemo(() => {
    const out: { c: Choix; n: number }[] = [];
    for (const c of chambres) {
      const l = out.find((x) => x.c.categorieId === c.categorieId
        && x.c.tarifId === c.tarifId && x.c.pourPersonnes === c.pourPersonnes);
      if (l) l.n += 1; else out.push({ c, n: 1 });
    }
    return out;
  }, [chambres]);

  const resteDe = (c: Choix) => {
    const offre = (dispo?.offres ?? []).find(
      (o) => o.categorieId === c.categorieId && o.pourPersonnes === c.pourPersonnes,
    );
    return Math.max(0, (offre?.chambresRestantes ?? 0) - combienDe(c));
  };

  // Arrivee du jour : le prepaye n'a plus de contrepartie (voir `cartesDe`).
  const arriveeCeJour = arrivee === dansNJours(0);

  /* ⚠️ PLUS DE CHAMBRE POSÉE D'OFFICE (Martin, 25/11/2026, « pas ouf »). La chambre par défaut était
   * la première de la liste, c'est-à-dire la plus chère tant que l'hôtel les rangeait vue mer d'abord, et
   * la barre du bas annonçait son total avant que le client ait rien choisi. Le récapitulatif vide dit
   * `recapVide`, la barre du bas ne paraît qu'au premier choix. */
  // Annulation gratuite du tarif retenu — nulle si c'est un prepaye.
  /* Les soirs où le rooftop peut recevoir, sur toute la durée du séjour.
   * Vide = le bloc ne s'affiche pas du tout. */
  const soirsRooftop = useSoirsRooftop(hotelId, arrivee, depart, personnesRetenues || adultes);

  const heureChoix = choix ? heureLimite(tarifs.find((r) => r.Id === choix.tarifId), langue) : null;
  /* Un seul nombre, et ce qu'il y a dedans.
   *
   * La taxe de sejour etait annoncee a part (« A regler sur place + 3,72 € »),
   * et une quatrieme ligne rappelait son montant par adulte et par nuit. C'est
   * exactement la mecanique qu'on reproche aux OTA : un prix, puis un autre.
   * Le total affiche est desormais celui qu'on paiera en tout, avec une ligne
   * qui dit ce qu'il contient.
   *
   * ⚠️ La page ne dit plus ou la taxe se regle (tranche le 25/08/2026 : « arrete
   * avec ce regle sur place »). Elle annonce donc un total, point — et c'est ce
   * total qu'il faudra encaisser en ligne, taxe comprise. Si l'encaissement
   * devait finalement laisser la taxe au comptoir, c'est cette ligne-ci qu'il
   * faudrait rouvrir, pas le montant. */
  const taxeDe = (pax: number) => taxeSejour * pax * nuits;

  /* Voir l'écran de confirmation sans passer de carte.
   *
   * Il ne s'atteint autrement qu'au bout d'un vrai paiement — donc on ne peut
   * ni relire son texte, ni régler la table du rooftop, ni vérifier l'anglais
   * sans engager une réservation réelle. `/reserver?apercu=confirmation` le
   * monte avec un jeu de données factices.
   *
   * ⚠️ Coupé en production par `NODE_ENV`, et pas par une condition d'URL :
   * un écran qui annonce « c'est réservé » alors que rien ne l'est doit être
   * INATTEIGNABLE en ligne, pas seulement difficile à trouver. */
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    if (new URLSearchParams(window.location.search).get("apercu") !== "confirmation") return;
    setReserve({
      groupeId: "apercu", numeros: ["29814"],
      client: { prenom: "Aperçu", nom: "Confirmation", email: "apercu@example.invalid", telephone: "0000000000" },
    });
  }, []);

  /* La comparaison suit la recherche, jamais le choix : elle porte sur toutes
   * les chambres d'un coup, et le client change d'avis plus souvent qu'il ne
   * change de dates. Un échec est sans conséquence — la comparaison est un
   * bonus, pas une pièce du tunnel. */
  useEffect(() => {
    if (!cherche) return;
    let annule = false;
    setTarifPublic(null);
    const q = new URLSearchParams({ arrivee: cherche.a, depart: cherche.d, adultes: String(cherche.pax) });
    /* HotSoft (La Corniche) : le prix Booking se calcule chez NWH, sur le RACK, par le relais du moteur. */
    (cfg.venteStripe && cfg.base
      ? fetch(`${cfg.base}/tarifs/public`, {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ HotelId: cfg.hotelId, StartUtc: `${cherche.a}T00:00:00Z`, EndUtc: `${cherche.d}T00:00:00Z`, AdultCount: cherche.pax }),
        })
      : fetch(`/api/tarif-public?${q}`))
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (!annule && j?.prix) setTarifPublic(j.prix); })
      .catch(() => { /* on se tait : le tunnel n'en dépend pas */ });
    return () => { annule = true; };
  }, [cherche]);

  /* Ce que l'ecran de paiement doit redire au client avant de lui demander sa
   * carte. Le total est celui qu'il a sous les yeux depuis le debut — taxe de
   * sejour comprise — et le resume dit ou elle se trouve : afficher un montant
   * different de celui du recapitulatif au moment de payer est la meilleure
   * facon de perdre quelqu'un a la derniere seconde. */
  const sejourAPayer: SejourAPayer | null = useMemo(() => {
    if (!chambres.length) return null;
    const taxe = taxeSejour * personnesRetenues * nuits;
    const compte = { chambres: chambres.map((c) => c.total), personnes: personnesRetenues, nuits, taxe: taxeSejour };
    const total = totalSejour(compte);
    // Toutes les chambres partagent le meme groupe tarifaire — c'est la
    // contrainte — donc un seul tarif suffit a decrire le reglement.
    const tarif = tarifs.find((r) => r.Id === chambres[0].tarifId);

    /* Le resume, tel que le client va le relire carte en main. A plusieurs
       chambres on nomme les chambres, pas la premiere : « Confort x2 » se
       verifie d'un coup d'oeil, « Confort » tout court ferait douter. */
    const nomsChambres = lignesPanier
      .map(({ c, n }) => nomChambre(contenu, c.categorieId, categories.get(c.categorieId), langue)
        + (n > 1 ? ` ${T.xFois(n)}` : ""))
      .join(" + ");

    return {
      lignes: chambres.map((c) => ({
        categorieId: c.categorieId, tarifId: c.tarifId, adultes: c.pourPersonnes,
      })),
      arrivee,
      depart,
      chambres: nomsChambres,
      resume: [
        nomsChambres,
        libelleTarif(tarif, groupes, langue, T),
        T.nuits(nuits),
        /* Rien à dire quand l'hôtel n'a pas de taxe de séjour : « dont 0 € »
         * sur une ligne d'argent inquiète plus qu'il n'informe. */
        taxe > 0 ? T.dontTaxe(montantCourt(taxe, langue)) : null,
      ].filter(Boolean).join(" · "),
      totalFormate: montant(total, langue),
      compte,
      /* ⚠️ C'EST CE BOOLEEN QUI CHOISIT LE MOTEUR DE PAIEMENT dans `Paiement`.
         Il vient de `SettlementAction` sur le groupe tarifaire Mews, jamais
         d'un identifiant de tarif ecrit en dur : le jour ou l'hotel ajoute un
         tarif, il prend le bon chemin sans qu'on touche a ce fichier.
         Un tarif dont Mews ne dit rien retombe sur le checkout, qui est celui
         des deux qui sait refuser proprement. */
      debite: reglementDe(tarif, groupes, total)?.debite ?? true,
      reglementFormate: (() => {
        const reg = reglementDe(tarif, groupes, total);
        return reg ? montant(reg.montant, langue) : montant(total, langue);
      })(),
      reglement: (() => {
        const reg = reglementDe(tarif, groupes, total);
        if (!reg) return "";
        const m = montant(reg.montant, langue);
        if (!reg.debite) return T.empreinteLong(m, reg.part === null ? "" : pourcent(reg.part, langue));
        // 100 % et un acompte ne se disent pas pareil : dans un cas il ne
        // restera rien a payer, dans l'autre si.
        return reg.part !== null && reg.part < 1
          ? T.debitLongPartiel(m, pourcent(reg.part, langue))
          : T.debitLong(m);
      })(),
    };
  }, [chambres, lignesPanier, personnesRetenues,
      categories, tarifs, groupes, arrivee, depart, nuits, langue, T]);
  /* Ce que la confirmation redit : le séjour rapporté de la page Stripe, ou celui à l'écran. */
  const recapConfirme = recapRetour ?? sejourAPayer;

  return (
    /* Sur PC, l'écran EST la page : hauteur fixe, aucune barre de défilement
       générale, chaque colonne défile chez elle. Un tunnel qui oblige à
       remonter pour changer une date perd le client à chaque aller-retour.
       Sous 1024 px on retrouve le flux normal et les colonnes s'empilent.

       ⚠️ `lg:min-h-[930px]` est le PLANCHER, et il n'est pas décoratif. Cette
       mise en page a une hauteur incompressible : l'en-tête (160), les marges
       (40), puis une colonne 1 dont rien ne défile — dates, voyageurs, bouton,
       et la carte qui se retourne dont les deux faces sont en `absolute
       inset-0` et ne savent donc pas rétrécir (~670 au total). Sans plancher,
       `h-screen` + `overflow-hidden` COUPAIT tout ce qui dépassait, et comme
       la page ne défile pas sur PC, le bas devenait INATTEIGNABLE : sur un
       1366×768 (625 px de fenêtre utile) le bouton « Réserver » était hors de
       l'écran et la réservation impossible. Vu par Nina le 01/09/2026.

       Avec le plancher, `main` fait 930 px sur un écran plus court : la mise en
       page reste entière, et c'est le DOCUMENT qui défile — la barre générale
       revient donc là, et seulement là, où l'écran ne suffit pas. Au-dessus de
       930 px le plancher est inerte et rien ne change.

       🔑 La VALEUR se mesure, elle ne se devine pas — et elle se mesure EN
       PROD : en développement les polices de repli sont plus courtes et la page
       tenait dans 880. Mesuré le 01/09/2026 sur le site vitrine, en
       imposant des hauteurs successives à `main` et en relevant les blocs qui
       se mettent à défiler : 880 → le récapitulatif du séjour déborde de 36 px,
       900 → de 16 px, 920 → plus rien, identique en 1024, 1366 et 1920 px de
       large, et 20 px de moins en anglais. 930 laisse la marge, et laisse aussi
       un 1080p maximisé (937 px de fenêtre) sans barre. Un plancher trop court
       ne coupe plus rien depuis la correction de Nina, mais il rend au
       récapitulatif sa petite barre de défilement intérieure — que Martin ne
       veut pas voir sur une réservation d'une chambre (01/09/2026). */
    /* `data-parcours` porte le parcours choisi pour cette page. Toute la
       différence se joue en CSS (globals.css), sur cet attribut et sur les
       `data-zone` : le composant ne sait pas lequel il rend — sans quoi il
       faudrait trois copies de ces 2 700 lignes.
       ⚠️ Les COULEURS ne changent pas d'un parcours à l'autre : elles viennent
       de la marque de l'hôtel. Un parcours, c'est un chemin, pas une peinture. */
    <main
      data-moteur
      data-parcours={parcours}
      style={styleMarque({ couleur, accent, policeTitre }) as React.CSSProperties}
      className="bg-cream text-[#222] lg:flex lg:h-screen lg:min-h-[930px] lg:flex-col lg:overflow-hidden"
    >

      <header data-zone="entete" className="mx-auto w-full max-w-[1600px] shrink-0 px-4 pt-5 lg:px-6 lg:pt-6">
        {/* « Site officiel » partage la ligne du lien de retour, et ne coute
            donc pas un pixel de hauteur — l'en-tete en prenait deja 460 sur
            telephone avant la premiere chambre, c'est la contrainte qui a fait
            disparaitre le chapo en dessous de `sm`.
            Il est ici et pas plus bas parce qu'il repond a « ou suis-je ? »,
            question qu'on se pose en arrivant, pas au moment de payer — et
            parce que c'est la reponse qui separe cette page d'une OTA. En
            navy sourd, jamais en or : l'or de cette page est reserve a ce qui
            se clique et a ce que le direct donne de plus. */}
        {/* UNE SEULE LIGNE D'EN-TÊTE (Martin, 30/10/2026 : « cette zone, elle sert même à rien »). La ligne
            « logo ← La Corniche … Site officiel » au-dessus du titre redisait le nom et prenait 45 px : le
            logo passe devant le titre et ramène à l'accueil, le badge « Site officiel » se range à droite.
            ⚠️ URL BRUTE pour le logo, pas `imageRedimensionnee` : `next.config.ts` n'autorise le domaine
            Supabase que sur `/storage/v1/object/**`. */}
        {/* Sur telephone, le chapo disparait : il redit ce que le total dit ensuite en chiffres. Il reste
            dans le document — donc lu par les moteurs. */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
            <Link href="/" aria-label={`← ${nom}`} className="flex shrink-0 items-center gap-3 text-navy hover:opacity-90">
              {logo ? <img src={logo} alt="" className="h-10 w-10 rounded-xl object-cover shadow-sm" /> : null}
              {/* ⚠️ `font-serif` DE TAILWIND N'EST PAS LORA : `--titre` réunit les titres du produit. */}
              <h1 style={{ fontFamily: 'var(--titre, var(--font-lora), Georgia, serif)' }}
                  className="text-[26px] leading-tight text-navy sm:text-3xl lg:text-[34px]">
                {nom}
              </h1>
            </Link>
            <p className="hidden text-[15px] text-[#4a5a63] sm:block">{T.chapo}</p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-navy/[0.07] px-2.5 py-1 text-[11.5px] font-semibold text-navy">
            <svg aria-hidden viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2.6l7.4 3v5.8c0 4.4-3 8.3-7.4 9.9-4.4-1.6-7.4-5.5-7.4-9.9V5.6z" />
              <path d="M9 12l2.1 2.1L15.3 10" />
            </svg>
            {T.siteOfficiel}
          </span>
        </div>

        {/* Ce que le direct donne de plus, et qui doit se voir de loin.
            Le bandeau etait en or a 12 % sur du creme, en 13 px : il disparaissait
            dans le fond, et repetait le petit-dejeuner deja annonce dans le chapo.
            Il porte maintenant DEUX promesses, en or plein, et dit laquelle des
            deux ne s'obtient qu'ici. Parametre par hotel dans lib/site.ts :
            un privilège n'est vrai que pour l'hôtel qui l'a saisi. */}
        {privileges.length > 0 && (
          // L'etiquette « Exclu direct » ne se repete pas : elle est posee UNE
          // fois, en tete, et couvre les avantages marques `exclusif` qui la
          // suivent. Un separateur la referme, et ce qui vient apres — le
          // petit-dejeuner — se lit comme ce qu'il est : compris partout.
          <div className="mx-auto mt-2.5 flex w-fit max-w-full flex-wrap items-center justify-center gap-x-4 gap-y-1.5 rounded-3xl bg-gold px-4 py-2 text-[12.5px] font-bold text-navy-deep sm:gap-x-5 sm:rounded-full lg:px-6 lg:py-3 lg:text-[15px]">
            <span className="rounded-full bg-navy-deep px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-gold lg:text-[11px]">
              {T.exclusif}
            </span>
            <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 sm:gap-x-5">
              {privileges.filter((p) => p.exclusif).map((p) => (
                <li key={p.texte}>{p.texte}</li>
              ))}
            </ul>
            {privileges.some((p) => !p.exclusif) && (
              <>
                {/* Le trait separe les exclus du reste tant que tout tient sur
                    une ligne. A 390 px le bandeau passe a la ligne de toute
                    facon : le trait se retrouvait alors seul en bout de premiere
                    ligne, a separer du vide. Le retour a la ligne separe deja,
                    et la graisse plus legere du petit-dejeuner acheve de le
                    distinguer — on retire le trait plutot qu'un orphelin. */}
                <span aria-hidden className="hidden h-4 w-px bg-navy-deep/30 sm:block" />
                <ul className="hidden flex-wrap items-center gap-x-4 gap-y-1.5 font-semibold text-navy-deep/75 sm:flex sm:gap-x-5">
                  {privileges.filter((p) => !p.exclusif).map((p) => (
                    <li key={p.texte}>{p.texte}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
        {/* La réservation que ce navigateur a laissée en attente de paiement (08/12/2026). Une ligne, deux gestes. */}
        {enAttente && (
          <div role="status" className="mx-auto mt-2.5 flex w-fit max-w-full flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl bg-white px-4 py-2.5 text-[14px] text-navy shadow-[0_2px_20px_rgba(0,78,124,0.07)]">
            {enAttente.etat === "expiree" || enAttente.etat === "annulee" ? (
              <span>{enAttente.etat === "expiree" ? T.enAttenteExpiree : T.enAttenteAnnulee}</span>
            ) : (
              <>
                <span>{T.enAttente(enAttente.chambres, joli(enAttente.arrivee, langue), joli(enAttente.depart, langue))}</span>
                <span className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void reprendreEnAttente()}
                    disabled={enAttente.etat === "envoi"}
                    className="rounded-full bg-gold px-4 py-1.5 text-[13.5px] font-bold text-navy-deep hover:brightness-105 disabled:opacity-60"
                  >
                    {T.enAttenteReprendre}
                  </button>
                  <button
                    type="button"
                    onClick={() => void annulerEnAttente()}
                    disabled={enAttente.etat === "envoi"}
                    className="text-[13.5px] font-semibold text-navy underline-offset-2 hover:underline disabled:opacity-60"
                  >
                    {T.enAttenteAnnuler}
                  </button>
                </span>
              </>
            )}
          </div>
        )}
      </header>

      <div data-zone="scene" className="mx-auto grid w-full max-w-[1600px] gap-3 px-4 pt-2 pb-3 lg:gap-5 lg:px-6 lg:pt-3 lg:pb-5 lg:min-h-0 lg:flex-1 lg:grid-cols-[340px_minmax(0,1fr)_320px]">

        {/* ── Colonne 1 · Vos dates, et la maison ─────────────────────────── */}
        <section data-zone="recherche" className="relative flex min-h-0 flex-col rounded-2xl bg-white p-4 shadow-[0_2px_20px_rgba(0,78,124,0.07)] lg:p-5">
          {/* Deux intitules en capitales pour deux champs qui se lisent seuls :
              60 px pris a la premiere chambre sur telephone. Ils restent sur
              grand ecran, ou ils titrent la colonne. */}
          <h2 className="hidden text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8a9299] lg:block">
            {T.colDates}
          </h2>

          {/* Une ligne, pas un calendrier. Les dates sont deja remplies sur la
              nuit du jour : les afficher en clair et les rendre modifiables d'une
              tape suffit. Le calendrier s'ouvre par-dessus la colonne, prend la
              hauteur dont il a besoin, et se referme des que le sejour est complet. */}
          <div className="relative lg:mt-3">
          <button
            type="button"
            onClick={() => setCalendrierOuvert((o) => !o)}
            aria-expanded={calendrierOuvert}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#e3e0d9] px-4 py-3.5 text-left transition-colors hover:border-gold"
          >
            <span className="min-w-0 text-[16px] text-[#3c4a52]">
              {arrivee && depart ? (
                <>
                  <span className="font-semibold text-navy">{joli(arrivee, langue)}</span>
                  <span className="mx-2 text-[#b0b6ba]">→</span>
                  <span className="font-semibold text-navy">{joli(depart, langue)}</span>
                  <span className="ml-2 text-[13px] text-[#8a9299]">· {T.nuits(nuits)}</span>
                </>
              ) : arrivee ? (
                <>
                  <span className="font-semibold text-navy">{joli(arrivee, langue)}</span>
                  <span className="ml-2 text-[#8a9299]">{T.puisDepart}</span>
                </>
              ) : (
                <span className="text-[#8a9299]">{T.choisirDates}</span>
              )}
            </span>
            <span className="shrink-0 text-[13px] font-semibold text-gold-ink underline underline-offset-4">
              {T.modifier}
            </span>
          </button>

          {calendrierOuvert && (
            <>
              {/* Un clic a cote referme : sur telephone, un calendrier ouvert qui
                  ne se ferme que par son propre bouton est un cul-de-sac. */}
              <button
                type="button" aria-hidden tabIndex={-1}
                onClick={() => setCalendrierOuvert(false)}
                className="fixed inset-0 z-30 cursor-default bg-navy-deep/20"
              />
              <div className="absolute left-0 right-0 top-full z-40 mt-2 rounded-xl shadow-[0_18px_50px_rgba(0,78,124,0.22)]">
                <CalendrierSejour
                  arrivee={arrivee || null}
                  depart={depart || null}
                  langue={langue}
                  className="max-h-[52vh] lg:max-h-[58vh]"
                  onChange={(a, d) => {
                    setArrivee(a ?? "");
                    setDepart(d ?? "");
                    // Le sejour est complet : le calendrier n'a plus rien a dire.
                    if (d) setCalendrierOuvert(false);
                  }}
                />
              </div>
            </>
          )}
          </div>

          <fieldset className="mt-3 shrink-0 lg:mt-5">
            <legend className="mb-2.5 hidden text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8a9299] lg:block">
              {T.voyageLabel}
            </legend>
            {/* Une ligne sur téléphone : deux rangées de gros boutons poussaient le premier prix sous la
                barre du bas (Martin, 25/11/2026 : « pas ouf » — 87 % repartaient sans choisir). */}
            <div className={["grid gap-2 lg:grid-cols-2", Math.max(2, Math.min(4, cfg.personnesMax ?? 2)) > 2 ? "grid-cols-4" : "grid-cols-2"].join(" ")}>
              {/* 3 et 4 seulement chez un hôtel qui a des chambres pour eux (des suites). */}
              {VOYAGES_TOUS.slice(0, Math.max(2, Math.min(4, cfg.personnesMax ?? 2))).map((v) => (
                <button
                  key={v} type="button"
                  /* Choisir l'occupation RELANCE la recherche.
                     Sans cela, `dispo` restait celui de l'occupation
                     precedente pendant que le filtre `pourPersonnes >= adultes`
                     employait deja la nouvelle : a une personne, toutes les
                     offres portent `pourPersonnes: 1`, le filtre `>= 2` les
                     jetait toutes, et l'ecran annoncait « Aucune chambre
                     disponible a ces dates » — un hotel complet, alors qu'il
                     manquait seulement un clic sur « Mettre a jour les prix ».
                     Un mensonge, et le plus cher qu'une page de reservation
                     puisse dire. */
                  onClick={() => {
                    if (voyage === v) return;
                    pulse();
                    setVoyage(v);
                    void relancer({ arrivee, depart, adultes: adultesDe(v) });
                  }}
                  aria-pressed={voyage === v}
                  className={[
                    "rounded-xl border px-1 py-2 text-[13px] font-semibold transition-colors lg:px-2 lg:py-3 lg:text-[14px]",
                    voyage === v
                      ? "border-navy bg-navy text-white"
                      : "border-[#e3e0d9] bg-white text-[#3c4a52] hover:border-gold",
                  ].join(" ")}
                >
                  {T[v]}
                </button>
              ))}
            </div>
          </fieldset>

          {/* Le bouton ne se demonte plus jamais : il change d'etat.
   *
   * Il n'existait qu'en cas de decalage entre l'ecran et la recherche
   * (`!aJour || chargement`) — pour ne pas laisser un bouton or permanent
   * designer une action deja faite, seul point or de la page, aimant a
   * regard. L'intention etait juste, le moyen coutait cher : choisir
   * l'occupation RELANCE la recherche (voir le `lancer` des pastilles
   * ci-dessus), donc `chargement` passait a vrai, le bouton se montait et
   * poussait la carte de l'hotel vers le bas ; la reponse revenait, il se
   * demontait, tout remontait. Deux sauts de mise en page pour une action
   * que personne n'avait demandee — le bouton servait de temoin de
   * chargement, pas d'appel a l'action.
   *
   * Il porte desormais les deux sens dans sa couleur, jamais dans sa
   * presence : or et actif quand quelque chose attend un clic, sourd et
   * inerte quand les prix sont a jour. L'or ne revient que s'il y a
   * vraiment a faire, donc il garde son role d'unique point or ; et rien
   * ne bouge plus d'un pixel sous lui.
   *
   * Le temoin de chargement, lui, a demenage dans la colonne des chambres :
   * c'est la que le resultat arrive, donc c'est la que l'oeil est deja. */}
          {(() => {
            const aFaire = !aJour && !chargement;
            return (
              <button
                type="button"
                disabled={!aFaire || !voyage || nuits < 1}
                onClick={() => chercher(adultes)}
                className={[
                  "mt-4 w-full shrink-0 rounded-full border px-6 py-3.5 text-[16px] font-bold",
                  // Sur téléphone, sourd et inerte, il prenait 70 px au-dessus des chambres pour ne rien dire.
                  aFaire || chargement || !voyage ? "" : "hidden lg:block",
                  "transition-[background-color,border-color,color] duration-300",
                  aFaire && voyage && nuits >= 1
                    ? "border-gold bg-gold text-navy-deep hover:brightness-105"
                    : "cursor-default border-[#e8e4dc] bg-[#f7f4ee] text-[#9aa2a8]",
                ].join(" ")}
              >
                {/* Le seul endroit de la page ou un lecteur d'ecran apprend
                    qu'une recherche est partie, puis qu'elle est revenue. */}
                <span aria-live="polite" className="inline-flex items-center justify-center gap-2">
                  {chargement ? (
                    <>
                      {/* Le disque tourne pendant que la colonne des chambres
                          se prepare : sans lui, l'etat de repos et l'etat
                          « en cours » se ressemblent trop. */}
                      <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4 animate-spin motion-reduce:animate-none" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
                        <path d="M12 3a9 9 0 0 1 9 9" />
                      </svg>
                      {T.recherche}
                    </>
                  ) : !voyage ? (
                    T.choisir
                  ) : aJour ? (
                    <>
                      <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 12.5l5 5L20 6.5" />
                      </svg>
                      {T.aJour}
                    </>
                  ) : (
                    T.majPrix
                  )}
                </span>
              </button>
            );
          })()}

          <Maison recit={recit} T={T} variante="colonne" onGalerie={() => setGalerie("hotel")} onVideo={() => setGalerie("video")} />
        </section>

        {/* ── Colonne 2 · Nos chambres ────────────────────────────────────── */}
        <section
          data-zone="chambres"
          ref={zoneOffres}
          className="flex min-h-0 scroll-mt-4 flex-col rounded-2xl bg-white p-4 shadow-[0_2px_20px_rgba(0,78,124,0.07)] lg:p-5"
        >
          <h2 className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8a9299]">
            {T.colOffres}
          </h2>

          <div className="mt-3 min-h-0 flex-1 lg:overflow-y-auto">
            {motPerdue && (
              <p role="alert" className="mb-3 rounded-xl bg-[#fdf6f1] px-4 py-3 text-[14.5px] font-semibold leading-snug text-[#a8571f]">{motPerdue}</p>
            )}

            {erreur && (
              <div className="rounded-xl border border-[#e0cfc0] bg-[#fdfaf7] p-5">
                <p className="font-semibold text-[#8a4b2a]">{T.erreur}</p>
                <p className="mt-1 text-[15px] text-[#6b7a82]">{T.erreurAide}</p>
              </div>
            )}

            {!dispo && !erreur && (
              <p className="max-w-sm text-[15px] leading-relaxed text-[#8a9299]">{T.attenteOffres}</p>
            )}

            {dispo && !erreur && !chargement && aJour && offresAffichees.length === 0 && (
              <div>
                <p className="font-serif text-2xl text-navy">{tropLong ? T.tropLong : T.aucune}</p>
                <p className="mt-2 max-w-md text-[15px] leading-relaxed text-[#6b7a82]">
                  {tropLong ? T.tropLongAide(nuits) : T.aucuneAide}
                </p>
              </div>
            )}

            {dispo && !erreur && offresAffichees.length > 0 && (
              /* L'enveloppe du temoin de recherche.
                 Pendant l'appel a Mews, la colonne gardait les anciens prix a
                 pleine opacite et parfaitement cliquables : on pouvait retenir
                 un tarif qui n'existait deja plus. Elle s'estompe maintenant,
                 se fige, et un balayage la traverse. On ne vide pas l'ecran de
                 ce qu'on vient d'y mettre — les prix restent lisibles — mais on
                 voit qu'ils sont en train d'etre remplaces.
                 `aria-busy` le dit aussi a ceux qui ne voient pas le balayage. */
              <div
                aria-busy={chargement || undefined}
                className={[
                  "relative overflow-hidden transition-opacity duration-200",
                  chargement ? "balayage select-none opacity-40 [&_*]:pointer-events-none" : "",
                ].join(" ")}
              >
              {/* Lignes a hauteur libre.
                 Elles partageaient la hauteur de la colonne (`auto-rows-fr`), ce
                 qui etirait les photos pour remplir l'ecran — mais deployer les
                 details d'UNE chambre rallongeait alors les TROIS lignes, et les
                 trois photos grandissaient d'un coup. Chaque ligne fait
                 desormais sa taille, et la photo garde la sienne. */}
              {/* ⚠️ LES CHAMBRES ARRIVAIENT TOUTES À LA FOIS, ET D'UN BLOC. Après
                  l'attente d'une recherche, trois cartes qui apparaissent dans
                  la même image se lisent comme un rechargement de page ; posées
                  l'une après l'autre, elles se lisent comme une réponse.
                  ⚠️ LA CLÉ DE LA LISTE PORTE LES DATES, et c'est elle qui fait
                  tout : sans elle, React garde les mêmes éléments d'une
                  recherche à l'autre — l'animation ne se rejouerait qu'au tout
                  premier affichage, c'est-à-dire la seule fois où personne ne
                  l'attend. (Le vocabulaire est commun aux pages publiques :
                  globals.css, `[data-moteur] [data-anim]`.) */}
              <ul key={`${arrivee}-${depart}`} className="grid gap-5">
                {offresAffichees.map((o, rang) => {
                  const cat = categories.get(o.categorieId);
                  const photo = couvertureDe(contenu, o.categorieId, cat, 480);
                  const nbPhotos = photosDe(contenu, o.categorieId, cat, "").length;

                  return (
                  <li key={`${o.categorieId}-${o.pourPersonnes}`} data-anim
                    style={{ '--i': Math.min(rang, 6) } as React.CSSProperties}
                    className="flex flex-col gap-3 sm:flex-row sm:gap-4">
                    {photo && (
                      /* La photo epouse la hauteur de SA ligne : figee a
                         158 px, elle depassait sous les cartes de tarif. Ce
                         n'est pas le `auto-rows-fr` d'avant — les lignes ont
                         chacune leur taille, donc deployer une chambre
                         n'agrandit que sa photo, pas les trois.
                         Le dimensionnement vit sur cette enveloppe : la photo
                         n'est plus seule dedans, elle a un dos. */
                      <div className="h-[150px] w-full shrink-0 [perspective:900px] sm:h-auto sm:min-h-[130px] sm:w-[164px] sm:self-stretch">
                        {/* La chambre se retourne comme la carte de l'hotel, et
                            SOUS `sm` seulement : au-dela, la photo n'est plus un
                            bandeau mais une bande de 164 px de large, ou deux
                            phrases de detail ne se lisent pas. Le depliage sous
                            le nom reste la reponse du grand ecran.
                            Une seule <Image> : monter la photo deux fois, une
                            par variante, la ferait charger deux fois par chambre. */}
                        <div
                          className={[
                            "grid h-full transition-transform duration-700 ease-in-out [transform-style:preserve-3d]",
                            detaille === o.categorieId ? "max-sm:[transform:rotateY(180deg)]" : "",
                          ].join(" ")}
                        >
                          {/* La photo ouvre les autres. Mews en heberge trois a
                              cinq par categorie : n'en montrer qu'une, c'est
                              envoyer le client les chercher sur Booking. */}
                          <button
                            type="button"
                            onClick={() => setGalerie(o.categorieId)}
                            aria-label={T.galerieOuvrir(nbPhotos)}
                            inert={detaille === o.categorieId ? true : undefined}
                            className={[
                              "group relative col-start-1 row-start-1 h-full w-full overflow-hidden rounded-xl bg-[#f0ece4]",
                              "[backface-visibility:hidden] [-webkit-backface-visibility:hidden]",
                              // Au-dela de `sm` la carte ne tourne jamais : la
                              // photo doit rester visible quoi qu'il arrive.
                              "max-sm:[transition:visibility_0s_linear_350ms] sm:!visible",
                              detaille === o.categorieId ? "max-sm:invisible" : "",
                            ].join(" ")}
                          >
                            <Image
                              src={photo}
                              alt={nomChambre(contenu, o.categorieId, cat, langue)}
                              fill
                              sizes="(max-width: 640px) 100vw, 164px"
                              className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                            />
                            {nbPhotos > 1 && (
                              <span className="absolute bottom-2 left-2 rounded-full bg-navy-deep/80 px-2.5 py-1 text-[11px] font-semibold text-cream backdrop-blur-sm">
                                {T.galerieOuvrir(nbPhotos)}
                              </span>
                            )}
                          </button>

                          {/* Le dos : ce que la photo ne montre pas. Couchage et
                              surface viennent de la configuration Mews, jamais
                              d'ici — l'hotel corrige une surface dans son
                              back-office, l'ecran suit. */}
                          <div
                            inert={detaille === o.categorieId ? undefined : true}
                            className={[
                              "col-start-1 row-start-1 flex h-full flex-col justify-center gap-1.5 rounded-xl bg-navy px-4 py-3 text-cream sm:hidden",
                              "[backface-visibility:hidden] [-webkit-backface-visibility:hidden] [transform:rotateY(180deg)]",
                              "[transition:visibility_0s_linear_350ms]",
                              detaille === o.categorieId ? "" : "invisible",
                            ].join(" ")}
                          >
                            <p className="text-[13px] font-semibold text-gold">
                              {[
                                cat?.couchages ? T.couchages(cat.couchages) : null,
                                litDe() ? T.lit(litDe()!) : null,
                                cat?.surface ? T.surface(cat.surface) : null,
                              ].filter(Boolean).join(" · ")}
                            </p>
                            {contenu[o.categorieId]?.description && (
                              <p className="text-[13.5px] leading-snug text-cream/85">
                                {contenu[o.categorieId]?.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="flex min-w-0 flex-1 flex-col">
                    {/* Deux lignes de tete, toujours les memes, pour que les
                        cartes de tarif se retrouvent a la meme hauteur d'une
                        chambre a l'autre : le nom et le stock, puis ce que
                        vaut la chambre et ce qu'elle coute de plus. */}
                    <div>
                    {/* Le nom ouvre les details.
                        La liste portait quatre petites lignes par chambre —
                        stock, couchage, surface, description — soit douze lignes
                        de 13 px pour trois chambres. Ne reste visible que ce qui
                        sert a choisir : le nom et les tarifs. Le reste attend
                        qu'on le demande. Sont partis avec : le nombre de
                        chambres restantes, et l'ecart a la moins chere
                        (« + 24 € par rapport a la Chambre Individuelle »,
                        retire le 25/08/2026) — les prix sont l'un sous l'autre
                        et se comparent tout seuls. */}
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <h3 className="font-serif text-2xl leading-tight text-navy">
                        {/* Le chevron gris seul ne se voyait pas : « j'ai plus
                            du tout le detail des chambres ». Une commande doit
                            RESSEMBLER a une commande — la pastille or dit qu'il
                            y a quelque chose derriere, et le nom reste cliquable
                            avec elle. */}
                        <button
                          type="button"
                          onClick={() => {
                            pulse();
                            setDetaille((d) => (d === o.categorieId ? null : o.categorieId));
                          }}
                          aria-expanded={detaille === o.categorieId}
                          // Pas d'aria-label : il remplacerait le nom de la
                          // chambre par « Détails », et un lecteur d'écran
                          // annoncerait trois boutons identiques. `aria-expanded`
                          // suffit a dire que le nom ouvre quelque chose.
                          className="group inline-flex items-baseline gap-2.5 text-left transition-colors hover:text-gold-ink"
                        >
                          {nomChambre(contenu, o.categorieId, cat, langue)}
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gold/18 px-2.5 py-1 font-sans text-[11.5px] font-semibold text-gold-ink transition-colors group-hover:bg-gold/30">
                            {T.voirDetails}
                            <svg
                              aria-hidden viewBox="0 0 24 24"
                              className={[
                                "h-3 w-3 transition-transform",
                                detaille === o.categorieId ? "rotate-180" : "",
                              ].join(" ")}
                              fill="none" stroke="currentColor" strokeWidth="2.4"
                              strokeLinecap="round" strokeLinejoin="round"
                            >
                              <path d="M6 9l6 6 6-6" />
                            </svg>
                          </span>
                        </button>
                      </h3>
                    </div>

                    {/* Le depliage sous le nom est la reponse du grand ecran.
                        Sous `sm`, c'est le dos de la photo qui porte ces deux
                        phrases : les montrer aux deux endroits les dirait deux
                        fois. Sauf si la chambre n'a pas de photo — il n'y a
                        alors pas de dos ou les mettre, et le depliage reprend
                        du service a toutes les largeurs. */}
                    {detaille === o.categorieId && (
                      <div className={photo ? "mt-1.5 hidden sm:block" : "mt-1.5"}>
                        {/* Couchage et surface viennent de la configuration Mews,
                            jamais d'ici : l'hotel corrige une surface dans son
                            back-office, l'ecran suit. */}
                        <p className="text-[13px] text-[#8a9299]">
                          {[
                            cat?.couchages ? T.couchages(cat.couchages) : null,
                            litDe() ? T.lit(litDe()!) : null,
                            cat?.surface ? T.surface(cat.surface) : null,
                          ].filter(Boolean).join(" · ")}
                        </p>
                        {contenu[o.categorieId]?.description && (
                          <p className="mt-1 text-[13.5px] leading-snug text-[#5b6a72]">
                            {contenu[o.categorieId]?.description}
                          </p>
                        )}
                      </div>
                    )}
                    </div>

                    {/* Une carte = un tarif, les deux cote a cote. Le prix EST
                        le bouton, et il se lit sous son libelle : en pleine
                        largeur, l'oeil traversait 600 px de vide entre le nom du
                        tarif et son montant, et comparer les deux demandait un
                        saut d'une ligne a l'autre.
                        Deux colonnes SI deux tarifs. Sur une arrivee du jour le
                        prepaye ne s'affiche plus : la carte seule restait plantee
                        a gauche avec la moitie droite vide, alors qu'il n'y a
                        plus rien a comparer. */}
                    {/* `key={tour}` remonte les cartes a chaque recherche
                        aboutie, et c'est tout ce qui rejoue l'animation. On ne
                        peut pas se fier au montant lui-meme : passer de « seul »
                        a « a deux » ne change pas que les prix, il change les
                        chambres, et faire courir un chiffre de l'une a l'autre
                        annoncerait une hausse qui n'a pas eu lieu.
                        L'echelonnement suit l'ordre de lecture : les prix se
                        posent de haut en bas, comme on les parcourt. */}
                    <div
                      key={tour}
                      style={{ animationDelay: `${rang * 45}ms` }}
                      className={[
                        "prix-entre mt-3 grid gap-2",
                        cartesDe(o.prix, tarifs, groupes, arriveeCeJour).length > 1 ? "sm:grid-cols-2" : "",
                      ].join(" ")}
                    >
                      {cartesDe(o.prix, tarifs, groupes, arriveeCeJour).map((carte) => {
                        const p = carte.direct;
                        const cetteChambre = {
                          categorieId: o.categorieId, tarifId: p.tarifId,
                          total: p.total, parNuit: p.parNuit, pourPersonnes: o.pourPersonnes,
                        };
                        const combien = combienDe(cetteChambre);
                        const retenu = combien > 0;
                        /* ⚠️ LA CONTRAINTE, RENDUE VISIBLE PLUTOT QU'OPPOSEE.
                           On ne melange pas flexible et prepaye dans une meme
                           reservation. Plutot que de laisser cliquer et refuser
                           a la fin, le tarif de l'autre groupe s'eteint des la
                           premiere chambre, et une ligne dit pourquoi. Un clic
                           sans effet est pire qu'un bouton eteint. */
                        const ferme = enComposition && !retenu
                          && !!groupeRetenu && groupeDe(p.tarifId) !== groupeRetenu;
                        const tarif = tarifs.find((r) => r.Id === p.tarifId);
                        // Les deux lignes affichaient le meme mot a l'euro pres.
                        // Ce qui se decide ici, c'est : je garde la main, ou je
                        // paie moins cher tout de suite. On chiffre l'ecart.
                        const economie = carte.prepaye
                          ? Math.max(...cartesDe(o.prix, tarifs, groupes, arriveeCeJour).map((c) => c.direct.total)) - p.total
                          : 0;
                        const heure = carte.prepaye ? null : heureLimite(tarif, langue);
                        // Le pourcentage se lit sur les deux montants renvoyes
                        // par Mews, il ne s'ecrit pas ici.
                        const remise = carte.public
                          ? Math.round((1 - p.total / carte.public.total) * 100)
                          : 0;
                        /* Taxe de séjour COMPRISE, comme le total du récapitulatif : la carte disait 157 €
                           et la barre du bas 162,66 €, sous un « prix tout compris ». */
                        const taxeCarte = taxeDe(o.pourPersonnes);
                        return (
                          <button
                            key={p.tarifId}
                            type="button"
                            aria-pressed={retenu}
                            disabled={ferme}
                            title={ferme ? T.pasDeMelange : undefined}
                            onClick={() => {
                              pulse();
                              basculerChambre(cetteChambre);
                            }}
                            className={[
                              "flex w-full flex-col gap-1.5 rounded-xl border px-4 py-3.5 text-left transition-colors",
                              retenu
                                ? "border-navy bg-navy text-white"
                                : ferme
                                  ? "cursor-not-allowed border-[#ece9e2] text-[#b8bec2] opacity-60"
                                  : "border-[#e3e0d9] text-[#3c4a52] hover:border-gold hover:bg-[#faf7f1]",
                            ].join(" ")}
                          >
                            <span className="min-w-0">
                              <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-semibold">
                                {libelleTarif(tarif, groupes, langue, T)}
                                {economie > 0 && (
                                  <span className={[
                                    "rounded-full px-2 py-0.5 text-[12px] font-bold",
                                    retenu ? "bg-white/20 text-white" : "bg-gold/20 text-gold-ink",
                                  ].join(" ")}>
                                    {T.economisez(montantCourt(economie, langue))}
                                  </span>
                                )}
                              </span>
                              {heure !== null && (
                                <span className={[
                                  "mt-0.5 block text-[12px] leading-snug",
                                  retenu ? "text-white/70" : "text-[#8a9299]",
                                ].join(" ")}>
                                  {T.annulableJusque(joli(arrivee, langue), heure)}
                                </span>
                              )}
                            </span>
                            <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              {carte.public && remise > 0 && (
                                <span className={[
                                  "text-[14px] tabular-nums line-through",
                                  retenu ? "text-white/60" : "text-[#a9b1b6]",
                                ].join(" ")}>
                                  {montant(carte.public.total + taxeCarte, langue)}
                                </span>
                              )}
                              <span className="text-[22px] font-bold tabular-nums">
                                {montant(p.total + taxeCarte, langue)}
                              </span>
                              {carte.public && remise > 0 && (
                                <span className={[
                                  "rounded-full px-2 py-0.5 text-[12px] font-bold",
                                  retenu ? "bg-white/20 text-white" : "bg-gold text-navy-deep",
                                ].join(" ")}>
                                  {T.remiseDirecte(remise)}
                                </span>
                              )}
                              {nuits > 1 && (
                                <span className={[
                                  "text-[12px] tabular-nums",
                                  retenu ? "text-white/70" : "text-[#8a9299]",
                                ].join(" ")}>
                                  {montant((p.total + taxeCarte) / nuits, langue)} {T.parNuit}
                                </span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    </div>
                  </li>
                  );
                })}
              </ul>
              </div>
            )}

          </div>

          <Maison recit={recit} T={T} variante="suite" onGalerie={() => setGalerie("hotel")} onVideo={() => setGalerie("video")} />
        </section>

        {/* ── Colonne 3 · Votre séjour ────────────────────────────────────── */}
        <aside
          data-zone="sejour"
          ref={zoneRecap}
          className="flex min-h-0 scroll-mt-4 flex-col rounded-2xl bg-white p-4 shadow-[0_2px_20px_rgba(0,78,124,0.07)] lg:p-5 lg:max-h-full lg:self-start"
        >
          {/* La COLONNE ENTIÈRE se retourne — pas un bloc posé dedans.
              Deux tentatives ont échoué avant : tout ce qu'on ajoute dans le
              flux de cette colonne la fait défiler, parce qu'elle n'a pas de
              place libre. Le blanc qu'on croit voir sous le nom de la chambre
              dépend de la hauteur de fenêtre et disparaît dès que le séjour
              fait deux lignes de plus. Un dos ne coûte rien.
              Les deux faces font `h-full` : à la première tentative le dos
              était court, `backface-visibility` ne suffisait pas, et on lisait
              le récapitulatif en miroir dessous. */}
          <div className="flex min-h-0 flex-1 flex-col [perspective:1600px]">
          {/* Hauteur par le FLEX, pas par un pourcentage, et rangée `1fr`
              bornée à zéro.
              `h-full` ne marchait pas ici : la colonne tient sa hauteur d'un
              `max-height:100%` qui rogne une hauteur automatique (`self-start`),
              et Chrome traite alors la hauteur du parent comme indéfinie — le
              pourcentage retombait sur `auto`, c'est-à-dire sur le contenu.
              La grille faisait donc 676 px dans un parent de 641, sa rangée
              `auto` suivait, les faces aussi, et le `overflow-y-auto` du
              récapitulatif ne voyait jamais de contrainte : il ne défilait pas
              et la colonne débordait par le bas, sans barre. */}
          <div className={[
            "grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] transition-transform duration-700 ease-in-out [transform-style:preserve-3d]",
            dosRooftop ? "[transform:rotateY(180deg)]" : "",
          ].join(" ")}>

          {/* ── Face avant : le séjour ─────────────────────────────────── */}
          <div
            inert={dosRooftop ? true : undefined}
            className={[
              "col-start-1 row-start-1 flex h-full min-h-0 flex-col",
              "[backface-visibility:hidden] [-webkit-backface-visibility:hidden]",
              "[transition:visibility_0s_linear_350ms]",
              dosRooftop ? "invisible" : "",
            ].join(" ")}
          >
          <h2 className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8a9299]">
            {T.colRecap}
          </h2>

          <div className="mt-3 min-h-0 flex-1 lg:overflow-y-auto">
            {/* Serré d'un cran : ces trois lignes se relisent d'un coup d'œil,
                on ne les étudie pas. Les pixels rendus vont au bas de la
                colonne, où le téléphone passait sous la ligne de flottaison. */}
            <dl className="grid gap-1 text-[14px]">
              <div className="flex justify-between gap-3">
                <dt className="text-[#8a9299]">{T.arrivee}</dt>
                <dd className="font-semibold text-[#3c4a52]">{joli(arrivee, langue) || "—"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#8a9299]">{T.depart}</dt>
                <dd className="font-semibold text-[#3c4a52]">{joli(depart, langue) || "—"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#8a9299]">{T.voyageLabel}</dt>
                <dd className="font-semibold text-[#3c4a52]">{voyage ? T[voyage] : "—"}</dd>
              </div>
            </dl>

            {choix ? (
              <div className="mt-4 space-y-3 border-t border-[#f0ece4] pt-4">
                {lignesPanier.map(({ c, n }) => (
                  <div key={`${c.categorieId}|${c.tarifId}|${c.pourPersonnes}`} className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-serif text-[19px] leading-tight text-navy">
                        {nomChambre(contenu, c.categorieId, categories.get(c.categorieId), langue)}
                        {n > 1 && (
                          <span className="ml-1.5 text-[15px] font-bold text-gold-ink">{T.xFois(n)}</span>
                        )}
                      </p>
                      <p className="mt-0.5 text-[13px] text-[#8a9299]">
                        {libelleTarif(tarifs.find((r) => r.Id === c.tarifId), groupes, langue, T)}
                        {" · "}{T.nuits(nuits)}
                      </p>
                    </div>
                    {/* Moins, plus, et retirer. Trois gestes de la taille d'un
                        doigt : la colonne se pilote au pouce sur telephone. */}
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button" aria-label={T.chambreEnMoins}
                        onClick={() => { pulse(); basculerChambre(c); }}
                        className="flex h-7 w-7 items-center justify-center rounded-full border border-[#e3e0d9] text-[15px] font-bold text-[#6b7a82] transition-colors hover:border-gold hover:text-navy"
                      >
                        −
                      </button>
                      <button
                        type="button" aria-label={T.chambreEnPlus}
                        disabled={resteDe(c) < 1}
                        title={resteDe(c) < 1 ? T.plusDeChambres : undefined}
                        onClick={() => { pulse(); setChambres((l) => [...l, c]); }}
                        className="flex h-7 w-7 items-center justify-center rounded-full border border-[#e3e0d9] text-[15px] font-bold text-[#6b7a82] transition-colors hover:border-gold hover:text-navy disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
                {chambres.length > 1 && (
                  <p className="text-[12.5px] font-semibold uppercase tracking-[0.08em] text-[#8a9299]">
                    {T.totalChambres(chambres.length)}
                  </p>
                )}
                {/* Le geste explicite. Sans lui, le multi-chambres serait
                    inatteignable : un clic sur un tarif choisit, il n'ajoute
                    pas. Une fois arme, le prochain clic dans la liste ajoute —
                    et la ligne le dit, sinon le client arme sans le savoir. */}
                <button
                  type="button"
                  onClick={() => { pulse(); setAjoutArme((v) => !v); }}
                  className={[
                    "flex w-full items-center gap-2 py-0.5 text-left text-[13px] font-semibold transition-colors",
                    ajoutArme ? "text-gold-ink" : "text-navy hover:text-gold-ink",
                  ].join(" ")}
                >
                  <span aria-hidden className="text-[15px] leading-none">{ajoutArme ? "↑" : "+"}</span>
                  <span className="min-w-0 flex-1 underline decoration-gold/60 underline-offset-4">
                    {ajoutArme ? T.ajoutArme : T.ajouterChambre}
                  </span>
                </button>
              </div>
            ) : (
              <p className="mt-4 border-t border-[#f0ece4] pt-4 text-[15px] leading-relaxed text-[#8a9299]">
                {T.recapVide}
              </p>
            )}
          </div>

          <div className="mt-3 shrink-0">
            {/* Le total est SORTI de la zone qui defile.
                Sur PC la colonne a une hauteur fixe et son haut defile chez lui.
                Le total y etait le dernier element : sur une fenetre de 900 px,
                256 px de contenu dans 170 px de haut, il tombait sous la ligne
                de flottaison et le prix devenait invisible — alors que les
                garanties et le bouton, eux, restaient a l'ecran. Ce qui peut
                disparaitre, ce sont les dates et le nom de la chambre : on les
                a saisis, on s'en souvient. Pas le montant.
                Il vit desormais avec ce qu'il paie, juste au-dessus du bouton. */}
            {choix && (
              <>
                <div className="flex items-baseline justify-between gap-3 border-t border-[#f0ece4] pt-4">
                  <span className="text-[15px] font-semibold text-[#3c4a52]">{T.totalSejour}</span>
                  <span className="text-[26px] font-bold tabular-nums text-navy">
                    <TotalRoulant valeur={totalChambres + taxeDe(personnesRetenues)} langue={langue} />
                  </span>
                </div>
                {taxeDe(personnesRetenues) > 0 && (
                  <p className="mt-1 text-[13px] text-[#8a9299]">
                    {T.dontTaxe(montantCourt(taxeDe(personnesRetenues), langue))}
                  </p>
                )}
                {/* Ce qu'il aurait payé ailleurs.
                 *
                 * Ici et nulle part ailleurs : dans la liste des chambres, on
                 * compare des chambres entre elles ; c'est en regardant SON
                 * total qu'on se demande si on a bien fait. Le chiffre est lu
                 * chez Mews, dans les tarifs que l'hôtel pousse lui-même sur
                 * les plateformes — il n'est pas fabriqué pour la démonstration.
                 *
                 * La taxe de séjour est ajoutée des deux côtés : elle se paie
                 * aussi quand on réserve sur Booking, et comparer un total taxe
                 * comprise à un total qui ne l'est pas gonflerait l'écart. */}
                {(() => {
                  /* ⚠️ LA COMPARAISON SE TAIT DES QU'IL Y A PLUSIEURS CHAMBRES.
                     `prixPublic()` chiffre UNE chambre a l'occupation cherchee ;
                     multiplier ce chiffre supposerait que l'OTA vend la seconde
                     au meme prix, ce que personne ne garantit. Un ecart invente
                     est pire qu'un ecart taise. */
                  if (chambres.length > 1) return null;
                  const pub = tarifPublic?.[choix.categorieId];
                  // L'écart n'est juste que si la comparaison porte sur la même
                  // occupation que la recherche : le petit-déjeuner du prix
                  // public est compté par personne. Sinon on se tait.
                  if (!pub || !cherche || cherche.pax !== choix.pourPersonnes) return null;
                  const prepaye = estPrepaye(tarifs.find((r) => r.Id === choix.tarifId), groupes);
                  const taxe = taxeDe(choix.pourPersonnes);
                  // Un tarif Booking que HotSoft n'a pas rendu manque : on se tait plutôt que de deviner.
                  const booking = prepaye ? pub.prepaye : pub.flexible;
                  if (booking == null) return null;
                  const ailleurs = booking + taxe;
                  const gain = ailleurs - (choix.total + taxe);
                  // Sous un euro, l'écart ne vaut pas une ligne — et un « vous
                  // économisez 0,40 € » dessert plus qu'il ne sert.
                  if (gain < 1) return null;
                  return (
                    <div key={`${choix.total + taxe}-${ailleurs}`}
                      /* ⛔ PLUS DE SURFACE VERTE. Un pavé vert pâle au milieu
                         d'une page crème, marine et or, c'est une couleur qui
                         n'appartient à aucune des trois — Martin : « le fond
                         vert j'ai comme un doute ». Le vert garde son seul
                         emploi légitime : le montant gagné, en texte. Tout le
                         reste redevient la page. */
                      className="mt-2.5 border-t border-[#f0ece4] pt-2.5 text-[12px] leading-snug">
                      {/* ⚠️ LA RANGÉE DOIT SE REFERMER, PAS SEULEMENT SES
                          PERDANTS. Le VS et la carte de Booking devenaient
                          invisibles mais gardaient leur largeur, et les deux
                          écarts de la rangée restaient : une quarantaine de
                          pixels de vide à droite du gagnant, qui se retrouvait
                          donc centré dans une boîte décalée vers la gauche.
                          Martin : « tu n'arrives pas à centrer le podium dans la
                          largeur de la colonne ». C'est l'ÉCART qui se ferme
                          aussi, sur la rangée elle-même. */}
                      <div className="vs-ring flex items-stretch gap-2">
                        <span className="vs-nous min-w-0 flex-1 rounded-md px-2.5 py-1.5 text-center">
                          <span className="block text-[10px] uppercase tracking-wider opacity-60">{T.ecartIci}</span>
                          <span className="block text-[15px] font-bold tabular-nums">{montant(choix.total + taxe, langue)}</span>
                          {/* ⚠️ LE PODIUM NE S'AJOUTE PAS À LA HAUTEUR, IL PREND
                              CELLE DE LA CARTE. Quand le fond marine s'efface,
                              les marges intérieures du gagnant tombent à zéro et
                              rendent exactement les douze pixels que la marche
                              occupe. La boîte verte ne bouge pas d'un pixel —
                              c'était la condition. */}
                          <svg className="vs-podium mx-auto mt-1 block" viewBox="0 0 72 12" width="72" height="12" aria-hidden>
                            {/* ⚠️ LES DEUX MARCHES LATÉRALES SONT IDENTIQUES. En
                                vrai podium, la deuxième et la troisième place
                                n'ont ni la même hauteur ni le même poids — à
                                douze pixels, cette asymétrie ne se lit pas comme
                                un classement, elle se lit comme un dessin de
                                travers : l'œil place le centre du côté le plus
                                sombre, et le podium paraissait décalé alors que
                                ses coordonnées étaient justes. */}
                            <rect x="4" y="4" width="22" height="8" rx="1.5" fill="currentColor" opacity="0.24" />
                            <rect x="46" y="4" width="22" height="8" rx="1.5" fill="currentColor" opacity="0.24" />
                            <rect x="25" y="0" width="22" height="12" rx="1.5" fill="currentColor" opacity="0.5" />
                          </svg>
                        </span>
                        {/* ⚠️ UN VS SE COUPE EN DIAGONALE. Deux lettres posées
                            côte à côte, c'est une abréviation ; c'est la barre
                            qui traverse qui en fait le signe d'un duel — et
                            c'est à ça qu'on le reconnaît sans le lire. */}
                        <span className="vs-mot self-center" aria-hidden>
                          <span className="vs-v">V</span><span className="vs-s">S</span>
                        </span>
                        <span className="vs-eux min-w-0 flex-1 rounded-md bg-[#dfe5e8] px-2.5 py-1.5 text-center text-[#6b7a82]">
                          <span className="block text-[10px] uppercase tracking-wider">Booking</span>
                          <span className="block text-[15px] font-bold tabular-nums">{montant(ailleurs, langue)}</span>
                        </span>
                      </div>
                      <p className="vs-gain mt-1.5 text-center text-[13px] font-bold text-[#2d6a4f]">
                        {T.gainDirect(montant(gain, langue))}
                      </p>
                    </div>
                  );
                })()}
                <div className="mb-3" />
              </>
            )}
            {/* Le moment ou se gagne ou se perd le dernier clic. Rien qui ne
                soit verifiable : pas de note inventee, pas de fausse rarete. */}
            <ul className="mb-2.5 grid gap-1 border-t border-[#f0ece4] pt-2.5 text-[12px] leading-snug text-[#6b7a82]">
              {/* Contextuel, pas une redite du bandeau : ce qui compte ici, c'est
                  la date d'annulation du tarif que le client vient de choisir. */}
              {heureChoix !== null && (
                <li className="flex items-start gap-1.5">
                  <span aria-hidden className="text-gold-ink">✓</span>
                  {T.annulableJusque(joli(arrivee, langue), heureChoix)}
                </li>
              )}
              {/* Ce qui sera pris sur la carte. Il vivait sur CHAQUE carte de
                  tarif, dans la liste des chambres : un troisieme chiffre a lire
                  par ligne, a un moment ou l'on compare des chambres et des prix,
                  pas des modalites de debit. Il se dit une fois, ici, ou l'on
                  regarde ce qu'on a choisi — puis en entier sur l'ecran de
                  paiement, carte en main.
                  Il prend la place de la ligne qui recopiait le premier avantage
                  du bandeau or de l'en-tete : la colonne vit sous
                  `lg:overflow-y-auto`, et deux lignes de plus la font scroller. */}
              {(() => {
                const reg = reglementDe(
                  tarifs.find((r) => r.Id === choix?.tarifId),
                  groupes,
                  choix ? totalChambres + taxeDe(personnesRetenues) : 0,
                );
                if (!choix || !reg) return null;
                return (
                  <li className="flex items-start gap-1.5">
                    <span aria-hidden className="text-gold-ink">✓</span>
                    {reg.debite
                      ? T.debitCourt(montant(reg.montant, langue))
                      /* Une garantie à 0 € ne s'annonce pas « 0,00 € préautorisés » : on dit ce qu'elle vaut. */
                      : reg.montant > 0 ? T.empreinteCourt(montant(reg.montant, langue)) : T.garantieSeule}
                  </li>
                );
              })()}
              <li className="flex items-start gap-1.5">
                <span aria-hidden className="text-gold-ink">✓</span>
                {recit?.checkin ?? T.checkin}
              </li>
            </ul>
            {/* L'entrée du dos. Une seule ligne, et elle dit son état : sans
                quoi on choisit un créneau, on revient, et on l'oublie.
                Elle n'apparaît que si le rooftop peut recevoir un des soirs du
                séjour — une porte qui mène à un refus vaut moins qu'aucune. */}
            {choix && soirsRooftop.length > 0 && (
              /* Un LIEN, pas un bouton. Encadré et posé juste au-dessus du
                 bouton de paiement, il en avait la taille et la couleur : deux
                 blocs dorés empilés, dont le secondaire pesait autant que le
                 principal. Le seul or de cette colonne appartient au règlement.
                 Sans boîte, la ligne s'efface derrière lui, et le texte peut
                 redevenir explicite — la place ne se paie plus. */
              <button
                type="button"
                onClick={() => { pulse(); setDosRooftop(true); }}
                className="mb-2 flex w-full items-center gap-2 py-0.5 text-left text-[13.5px] font-semibold text-navy transition-colors hover:text-gold-ink"
              >
                <span aria-hidden className="text-[15px] leading-none">🍸</span>
                <span className="min-w-0 flex-1 underline decoration-gold/60 underline-offset-4">
                  {tableChoix ? T.rooftopChoisie(heureLisible(tableChoix.heure, langue), nomBar) : T.rooftopAjouter(nomBar)}
                </span>
                <svg aria-hidden viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-gold-ink" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </button>
            )}

            {/* Le bouton n'existe QUE si un tarif est retenu : un bouton de
                paiement sans rien a payer designe une action impossible, et
                c'est le seul or de cette colonne — il doit dire ou l'on va. */}
            {choix && (
              <>
                <button
                  type="button"
                  onClick={() => { pulse(); setPaiementOuvert(true); }}
                  className="w-full rounded-full bg-gold px-6 py-3.5 text-[16px] font-bold text-navy-deep transition hover:brightness-105"
                >
                  {/* Un tarif flexible ne débite rien : « payer » serait faux. */}
                  {sejourAPayer && !sejourAPayer.debite ? T.reserverSansDebit : T.payer}
                </button>
                {/* Colle au bouton, et a lui seul : c'est la, carte en main,
                    que la question se pose.
                    UNE ligne, et pas la phrase entiere. La colonne vit sous
                    `lg:overflow-y-auto` dans une page en `h-screen` : trois
                    lignes de plus ici, et elle se met a scroller de vingt
                    pixels — une barre de defilement pour rien, qui donne a la
                    colonne l'air cassee. L'explication complete existe deja
                    dans `Paiement.tsx`, au-dessus des iframes PciProxy, la ou
                    le client tape vraiment son numero : c'est le bon endroit
                    pour la phrase longue. Ici, il faut un repere, pas un cours. */}
                <p className="mt-2 flex items-center justify-center gap-1.5 text-[12px] font-semibold text-[#6b7a82]">
                  <svg aria-hidden viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-[#8a9299]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="4" y="10.5" width="16" height="10" rx="2" />
                    <path d="M8 10.5V7.2a4 4 0 0 1 8 0v3.3" />
                  </svg>
                  {sejourAPayer && !sejourAPayer.debite ? T.garantieSecurisee : T.paiementSecurise}
                </p>
              </>
            )}
            <p className="mt-2.5 border-t border-[#f0ece4] pt-2.5 text-[12.5px] text-[#6b7a82]">
              {T.aideAvant}{" "}
              <a href={`tel:${telephone.replace(/\s/g, "")}`} className="whitespace-nowrap font-semibold text-navy underline underline-offset-4 hover:text-gold-ink">
                {telephoneAffiche(telephone, langue)}
              </a>
            </p>
          </div>
          </div>

          {/* ── Dos : la table du rooftop, pleine hauteur ──────────────── */}
          <div
            inert={dosRooftop ? undefined : true}
            className={[
              "col-start-1 row-start-1 h-full min-h-0",
              "[backface-visibility:hidden] [-webkit-backface-visibility:hidden]",
              "[transform:rotateY(180deg)] [transition:visibility_0s_linear_350ms]",
              dosRooftop ? "" : "invisible",
            ].join(" ")}
          >
            <PanneauRooftop
          carteUrl={carteRooftop}
          telHotel={telephone}
              lieu={nomBar}
              soirs={soirsRooftop}
              choix={tableChoix}
              onChoix={setTableChoix}
              onFermer={() => { pulse(); setDosRooftop(false); }}
              nuits={nuits}
              langue={langue}
            />
          </div>

          </div>
          </div>
        </aside>

      </div>

      {/* Les photos de la chambre, en grand, a la demande. */}
      {galerie === "hotel" && recit && recit.communs.length > 0 && (
        <Galerie
          images={recit.communs}
          titre={recit.titre}
          debut={0}
          T={T}
          onFermer={() => setGalerie(null)}
        />
      )}

      {galerie === "video" && recit?.video && (
        <Visite video={recit.video} titre={recit.titre} T={T} onFermer={() => setGalerie(null)} />
      )}

      {galerie && galerie !== "hotel" && galerie !== "video" && photosDe(contenu, galerie, categories.get(galerie), "").length > 0 && (
        <Galerie
          images={photosDe(contenu, galerie, categories.get(galerie), nomChambre(contenu, galerie, categories.get(galerie), langue))}
          titre={nomChambre(contenu, galerie, categories.get(galerie), langue)}
          debut={0}
          T={T}
          onFermer={() => setGalerie(null)}
        />
      )}

      {/* Le retour du 3-D Secure. Il passe DEVANT tout le reste : le client
          revient de sa banque, et la seule chose qui l'interesse est de savoir
          si sa chambre est prise. */}
      {reprise && (
        <div
          role="dialog" aria-modal="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-navy-deep/92 p-4"
        >
          <div className="w-full max-w-[460px] rounded-2xl bg-white p-6 text-center shadow-[0_20px_60px_rgba(0,0,0,0.35)] sm:p-8">
            {reprise === "en-cours" ? (
              <>
                <svg aria-hidden viewBox="0 0 24 24" className="mx-auto h-8 w-8 animate-spin text-gold-ink" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                  <path d="M12 3a9 9 0 1 0 9 9" />
                </svg>
                <p className="mt-4 text-[15px] font-semibold text-navy">{T.repriseEnCours}</p>
              </>
            ) : (
              <>
                <p className="font-serif text-2xl text-navy">{motVente?.titre ?? T.repriseEchecTitre}</p>
                <p className="mt-3 text-[14.5px] leading-relaxed text-[#5b6a72]">{motVente?.texte ?? T.repriseEchec}</p>
                <a
                  href={`tel:${telCompose(telephone)}`}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-gold px-6 py-3.5 text-[17px] font-bold text-navy-deep transition hover:brightness-105"
                >
                  {telInternational(telephone)}
                </a>
                <button
                  type="button" onClick={() => setReprise(null)}
                  className="mt-3 text-[13px] font-semibold text-[#6b7a82] underline underline-offset-4 hover:text-navy"
                >
                  {T.repriseFermer}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Le reglement, en surcouche.
          `Paiement` choisit son moteur tout seul, sur `sejour.debite` : champs
          securises PciProxy pour le flexible (Mews Payments Checkout ne sait
          pas conclure une preautorisation), checkout de Mews pour le prepaye.
          La cle marchande PciProxy n'est plus passee d'ici : l'ecran la lit
          lui-meme chez Mews, et seulement s'il en a besoin.
          La barre collante du bas, elle, se retire pendant ce temps : elle
          traversait deja les galeries pour la meme raison. */}
      {paiementOuvert && sejourAPayer && !reserve && (
        <Paiement
          sejour={sejourAPayer}
          langue={langue}
          cfg={cfg}
          hotel={hotel}
          maison={maison}
          telHotel={telephone}
          onFermer={() => setPaiementOuvert(false)}
          saisie={saisie.current}
          onPerdue={(mot, s) => {
            saisie.current = s;
            setPaiementOuvert(false);
            defilerApres.current = true;
            setMotPerdue(mot);
            void lancer({ arrivee, depart, adultes });
          }}
          onReserve={(r) => {
            setPaiementOuvert(false);
            setReserve(r);
            jalon(maison, "confirmee");   // jalon 6 : la réservation existe dans Mews
            // La chambre est acquise : on peut poser la table. Un échec ici
            // n'annule rien, il s'affiche et donne le téléphone.
            if (tableChoix && choix) {
              void prendreTable({
                    hotelId,
                choix: tableChoix, pax: personnesRetenues, client: r.client, langue,
              }).then(setTablePrise);
            }
          }}
        />
      )}

      {/* La confirmation.
       *
       * Elle ne promet QUE ce qu'on sait : la reservation est ecrite chez Mews,
       * et voici son numero. Pas de « vous allez recevoir un email » — on n'a
       * pas encore verifie que Mews en envoie un sur une creation Booking
       * Engine, et une promesse d'email qui n'arrive pas fait appeler l'hotel
       * le soir meme. La ligne s'ajoutera apres le premier test.
       *
       * Elle ne se ferme pas d'un clic dans le vide, contrairement aux
       * galeries et a l'ecran de paiement : le numero de confirmation est la
       * seule chose que le client aura a citer, et le faire disparaitre par
       * megarde n'a aucun rattrapage. On en sort par le lien, ou pas du tout. */}
      {reserve && (
        <div
          role="dialog" aria-modal="true" aria-label={T.confirmeTitre}
          className="fixed inset-0 z-50 overflow-y-auto bg-navy-deep/92 p-3 sm:p-6"
        >
          <div className="mx-auto w-full max-w-[520px] rounded-2xl bg-white p-6 text-center shadow-[0_20px_60px_rgba(0,0,0,0.35)] sm:p-8">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-gold/20">
              <svg aria-hidden viewBox="0 0 24 24" className="h-7 w-7 text-gold-ink" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 12.5l5 5L20 6.5" />
              </svg>
            </span>
            <h2 className="mt-4 font-serif text-3xl leading-tight text-navy">{T.confirmeTitre}</h2>
            <p className="mt-1.5 text-[15px] text-[#6b7a82]">{T.confirmeSous}</p>

            {/* Le numero avant le detail : c'est ce qu'on vient chercher ici,
                et ce qu'on recopie. En `tabular-nums` et espace, pour qu'il se
                lise a voix haute sans se perdre dans les chiffres. */}
            {reserve.numeros.length > 0 && (
              <div className="mt-5 rounded-xl border border-[#e3e0d9] bg-[#faf7f1] px-4 py-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8a9299]">
                  {T.confirmeNumero}
                </p>
                <p className="mt-1.5 select-all font-mono text-[22px] font-bold tracking-wide text-navy">
                  {reserve.numeros.join(" · ")}
                </p>
                <p className="mt-1.5 text-[12px] text-[#8a9299]">{T.confirmeNumeroAide}</p>
                {/* Vérifié le 26/08/2026 sur la résa 29816 : Mews envoie bien
                    une confirmation au client, environ trois minutes après la
                    création. On peut donc l'annoncer — ce qu'on s'interdisait
                    tant qu'on ne l'avait pas constaté. */}
                <p className="mt-2 border-t border-[#e8e2d6] pt-2 text-[12px] leading-snug text-[#6b7a82]">
                  {T.confirmeMail}
                </p>
              </div>
            )}

            {recapConfirme && (
              <dl className="mt-5 grid gap-2 border-t border-[#f0ece4] pt-4 text-left text-[14px]">
                <div className="flex justify-between gap-3">
                  <dt className="text-[#8a9299]">{T.arrivee}</dt>
                  <dd className="font-semibold text-[#3c4a52]">{joli(recapConfirme.arrivee, langue)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-[#8a9299]">{T.depart}</dt>
                  <dd className="font-semibold text-[#3c4a52]">{joli(recapConfirme.depart, langue)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  {/* `colOffres` titrait la COLONNE des chambres — repris ici,
                      il donnait « Nos chambres » en face de la chambre retenue. */}
                  <dt className="text-[#8a9299]">{T.confirmeChambre}</dt>
                  <dd className="text-right font-semibold text-[#3c4a52]">{recapConfirme.resume}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3 border-t border-[#f0ece4] pt-2">
                  <dt className="font-semibold text-[#3c4a52]">{T.totalSejour}</dt>
                  <dd className="text-[22px] font-bold tabular-nums text-navy">{recapConfirme.totalFormate}</dd>
                </div>
              </dl>
            )}

            {/* Ce qu'il est advenu de la table, si une table a été demandée. */}
            {tableChoix && <TableConfirmee telHotel={telephone} prise={tablePrise} langue={langue} />}

            {/* Le séjour dans l'agenda du client.
                Un événement « journée entière » de l'arrivée au départ : c'est
                ainsi qu'on note un voyage, pas avec une heure de check-in. La
                table du rooftop, si elle a été prise, part dans la description
                — un second événement pour un apéro encombrerait l'agenda plus
                qu'il ne servirait. Nouvel onglet : on ne quitte pas la page qui
                porte le numéro de confirmation. */}
            {recapConfirme && (
              <a
                href={lienAgenda({
                  titre: `${nom} — ${recapConfirme.resume.split(" · ")[0]}`,
                  lieu: adresse ? `${nom}, ${adresse}` : nom,
                  arrivee: recapConfirme.arrivee, depart: recapConfirme.depart,
                  details: [
                    `${T.confirmeNumero} : ${reserve.numeros.join(", ")}`,
                    recapConfirme.resume,
                    `${T.totalSejour} : ${recapConfirme.totalFormate}`,
                    tablePrise ? `🍸 ${heureLisible(tablePrise.heure, langue)}` : null,
                  ].filter(Boolean).join("\n"),
                })}
                target="_blank" rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#e3e0d9] bg-white px-4 py-2 text-[13.5px] font-semibold text-navy transition-colors hover:border-gold hover:text-gold-ink"
              >
                <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4 text-gold-ink" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 11h18" />
                </svg>
                {T.agenda}
              </a>
            )}

            <p className="mt-5 border-t border-[#f0ece4] pt-4 text-[13px] text-[#6b7a82]">
              {T.confirmeQuestion}{" "}
              <a href={`tel:${telephone.replace(/\s/g, "")}`} className="whitespace-nowrap font-semibold text-navy underline underline-offset-4 hover:text-gold-ink">
                {telephoneAffiche(telephone, langue)}
              </a>
            </p>

            <Link
              href="/"
              className="mt-4 inline-block w-full rounded-full bg-navy px-6 py-3 text-[15px] font-bold text-white transition hover:brightness-110"
            >
              {T.confirmeRetour}
            </Link>
          </div>
        </div>
      )}

      {/* Mobile : le total suit le client. Le recapitulatif est la troisieme
          colonne — sur telephone elle arrive apres toute la liste des chambres,
          donc hors de vue au moment ou l'on choisit.

          Elle se retire dans trois cas. Quand le recapitulatif est a l'ecran :
          elle y repetait mot pour mot le bloc juste au-dessus. Quand le
          calendrier est ouvert : il descend jusqu'au bas de l'ecran, la barre
          lui mangeait ses derniers jours, et on choisit des dates a ce
          moment-la — pas un total. Et quand une galerie est ouverte : la
          surcouche ne couvre le fond qu'a 90 %, la barre transparaissait au
          bas d'une photo plein ecran avec un bouton qu'on ne pouvait pas
          atteindre. */}
      {choix && !recapVisible && !calendrierOuvert && !galerie && !paiementOuvert && !reserve && (
        <div className="sticky bottom-0 z-30 border-t border-[#e3e0d9] bg-white/95 px-5 py-3 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-4">
            <span className="min-w-0">
              <span className="block truncate text-[13px] text-[#8a9299]">
                {chambres.length > 1
                  ? T.totalChambres(chambres.length)
                  : nomChambre(contenu, choix.categorieId, categories.get(choix.categorieId), langue)} · {T.nuits(nuits)}
              </span>
              <span className="block text-[20px] font-bold tabular-nums text-navy">
                <TotalRoulant valeur={totalChambres + taxeDe(personnesRetenues)} langue={langue} />
              </span>
            </span>
            <button
              type="button"
              onClick={() => zoneRecap.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
              className="btn btn-or shrink-0 px-5 py-3 text-[14px]"
            >
              {T.voirRecap}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
