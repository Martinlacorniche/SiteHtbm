// UCP — LODGING BOOKING : notre moteur, parlé par une machine.
//
// 🔑 POURQUOI. Martin, 28/09/2026 : « moi je veux bien être 1er, aujourd'hui on
// sait prendre une résa en MCP, manque que le paiement agentique ». Le 24/09, la
// capacité `dev.ucp.lodging.booking` a été fusionnée dans le Universal Commerce
// Protocol — la première verticale hors shopping, co-écrite par Amadeus,
// Booking.com, Expedia, Hilton, Marriott et Trip.com. C'est le langage dans
// lequel un agent demandera bientôt « une chambre à Toulon du 12 au 14 ».
//
// ⚠️ ET UNE NUIT N'EST PAS UN ARTICLE DE CATALOGUE. C'est ce qui rendait ACP
// (OpenAI/Stripe) inutilisable ici : il ne connaît que des biens, des
// abonnements et du numérique. UCP, lui, modélise exactement ce qu'on vend —
// une unité réservable est la composition d'un TYPE DE CHAMBRE, d'un PLAN
// TARIFAIRE, de DATES et d'une OCCUPATION. Quatre choses, pas un SKU.
//
// 🔑 ET ON PEUT ÊTRE RÉSERVABLE SANS ATTENDRE LE PAIEMENT DÉLÉGUÉ. La
// spécification prévoit deux portes de sortie, et elles suffisent :
//   · `payment: {}` vide est VALIDE quand aucun instrument n'est exigé — une
//     réservation sans garantie se complète donc de bout en bout ;
//   · `continue_url` rend la main à notre propre tunnel quand une carte est
//     nécessaire, sous le statut `requires_escalation`.
// L'agent prépare, le client finit chez nous. Rien à attendre de personne.

import {
  estPrepaye, urlPhoto,
  HOTEL_ID, type CategorieChambre,
} from '@/lib/mewsBooking';
import { categoriesVoiles, disponibiliteVoiles, moteurVoilesServeur } from '@/lib/moteurVoilesServeur';
import { alerterArgentSansResa } from '@/lib/alerteArgentSansResa';
import {
  lireJeton, verifierJeton, debiter, rembourser, ErreurPaiement,
  lienDePaiement, paiementDuLien, TENUE_MINUTES, LIEN_MINUTES,
} from '@/lib/ucp/paiement';
import {
  poserReservation, confirmerReservation, etatReservation, folioDe, consignerPaiement,
  annulerReservation, type ClientAgent,
} from '@/lib/ucp/reservationMews';
import { ajouterNote, noteDeControle } from '@/lib/mewsConnector';
import { ouvrirAcces } from '@/lib/ucp/acces';
import { conditions } from '@/lib/ucp/conditions';
import { randomBytes } from 'node:crypto';
import { SITE_URL } from '@/lib/site';
import { taxeSejour } from '@/lib/taxeSejour';
import { supabaseServer } from '@/lib/supabase-server';
import { HOTEL_CORNICHE } from '@/lib/moteurNwh/pageCorniche';

/** La version de protocole qu'on annonce, et la seule qu'on sait parler.
 *
 * ⚠️ ELLE SE LIT DANS LA SPÉCIFICATION, ELLE NE S'INVENTE PAS. On annonçait
 * `2026-01-01`, une date qui ne correspondait à rien : les quatre URL de
 * spécification que le profil publiait rendaient toutes 404, vérifié le
 * 28/09/2026. Un agent qui suit nos liens pour savoir comment nous parler
 * tombait dans le vide, et rien ne le disait.
 *
 * La vraie version est celle de `info.version` du descripteur OpenRPC du
 * service Lodging. Et la capacité vit sous `/draft/` : elle est encore un
 * brouillon — `/latest/` ne la connaît pas. */
export const UCP_VERSION = '2026-09-25';

/** Le canal de publication de la spécification. Le lodging n'est pas stabilisé ;
 *  le jour où il l'est, cette constante devient `latest` et rien d'autre ne
 *  bouge. */
export const UCP_CANAL = 'draft';

export type DemandeSejour = {
  accommodationTypeId?: string;
  ratePlanId?: string;
  adultes: number;
  arrivee: string;
  depart: string;
  client?: ClientAgent;
};

/* ⚠️ LES MONTANTS D'UCP SONT EN PLUS PETITE UNITÉ. Le barème du protocole suit
 * la convention des processeurs de paiement : 116,00 € s'écrit 11600. Rendre
 * des euros ferait une réservation à 116 centimes, et personne ne s'en
 * apercevrait avant la facture. */
const centimes = (euros: number) => Math.round(euros * 100);

/** L'établissement, tel qu'UCP le décrit. Les valeurs sont celles déjà
 *  publiées sur le site : deux fiches qui se contredisent valent moins qu'une. */
export const PROPRIETE = {
  id: HOTEL_ID,
  name: 'Hôtel-Rooftop Les Voiles',
  address: {
    street_address: '124 rue Gubler',
    address_locality: 'Toulon',
    address_country: 'FR',
    postal_code: '83000',
  },
} as const;

export type Session = {
  id: string;
  cree: number;
  demande: DemandeSejour;
  booking: Record<string, unknown>;
  /** De quoi poser la réservation sans réinterroger la disponibilité.
   *
   * 🔑 `hotel` DIT QUELLE MAISON VEND. Absent = Les Voiles (Mews), comme toutes les sessions ouvertes
   * avant que La Corniche (HotSoft, vendue par NWH) n'arrive sur le même endpoint : une session déjà en
   * base se relit donc à l'identique. `mode` n'existe que pour La Corniche, où une session peut être
   * ouverte sur un flexible pour le DIRE — elle ne se complète alors pas, elle renvoie au tunnel. */
  choix: {
    categorieId: string; tarifId: string; centimes: number; taxe: number; chambre: string;
    hotel?: 'corniche'; mode?: 'prepaye' | 'flexible';
  };
  /** Qui réserve. Donné à la création ou par `update`, jamais à la complétion. */
  client?: ClientAgent;
  /** Ce qui a été fait, pour ne pas le refaire sur une reprise. */
  fait?: { reservationId: string; customerId: string; numero: string | null; paiement: string };
  /** Une chambre tenue, et un paiement qu'on attend. Vidé dès qu'il arrive. */
  attente?: {
    checkout: string; reservationId: string; customerId: string;
    numero: string | null; centimes: number; expire: string;
  };
};

/* 🔴 LES SESSIONS VIVENT EN BASE, ET IL A FALLU UNE MESURE POUR L'ADMETTRE.
 *
 * Elles tenaient dans une `Map` en mémoire, ce qui était assumé : « une
 * session dure quelques minutes, la perdre au redéploiement fait retomber
 * l'agent sur une erreur claire ». Le raisonnement supposait UN processus.
 *
 * Il n'y en a pas un. Le site est servi par des fonctions, plusieurs instances
 * répondent en parallèle, et celle qui reçoit la complétion n'est pas celle
 * qui a ouvert la session. Mesuré en production le 28/09/2026 : sur douze
 * lectures SIMULTANÉES d'une session qui venait d'être créée, DEUX ne l'ont
 * pas trouvée. Un agent se serait vu refuser la vente après avoir transmis le
 * jeton de paiement de son client — et l'erreur aurait été mise sur le compte
 * d'un caprice, parce qu'elle ne se reproduit pas à la main.
 *
 * ⚠️ C'EST UN CACHE, PAS UNE ARCHIVE (migration 348). Ce qui doit survivre —
 * la vente, son canal, la clé du séjour — vit ailleurs. */
export const DUREE_SESSION_MS = 30 * 60_000;

/** Relit une session ouverte, ou `null` si elle n'existe plus. */
export async function lireSession(id: string): Promise<Session | null> {
  if (!id) return null;
  const { data } = await supabaseServer.from('ucp_session')
    .select('id, demande, choix, client, booking, fait, attente, cree_le, expire_le')
    .eq('id', id).maybeSingle();
  if (!data) return null;
  if (Date.parse(String(data.expire_le)) < Date.now()) return null;
  return {
    id: String(data.id),
    cree: Date.parse(String(data.cree_le)),
    demande: data.demande as DemandeSejour,
    choix: data.choix as Session['choix'],
    client: (data.client ?? undefined) as ClientAgent | undefined,
    booking: data.booking as Record<string, unknown>,
    fait: (data.fait ?? undefined) as Session['fait'],
    attente: (data.attente ?? undefined) as Session['attente'],
  };
}

/** Écrit ou réécrit une session. */
export async function ranger(s: Session): Promise<void> {
  const { error } = await supabaseServer.from('ucp_session').upsert({
    id: s.id, hotel_id: s.choix.hotel === 'corniche' ? HOTEL_CORNICHE : HOTEL_NWH,
    demande: s.demande, choix: s.choix, client: s.client ?? null,
    booking: s.booking, fait: s.fait ?? null, attente: s.attente ?? null,
    /* ⚠️ UNE SESSION QUI ATTEND UN PAIEMENT NE DOIT PAS EXPIRER AVANT LUI.
     * Trente minutes suffisent d'ordinaire ; mais si une chambre est tenue et
     * un lien ouvert, la session doit vivre au moins aussi longtemps, sinon on
     * perdrait la trace de ce qu'on tient. */
    expire_le: new Date(Math.max(
      s.cree + DUREE_SESSION_MS,
      s.attente ? Date.parse(s.attente.expire) + 5 * 60_000 : 0,
    )).toISOString(),
  });
  if (error) throw new ErreurUcp(`Session non enregistrée : ${error.message}`, 'unavailable');

  /* Ménage opportuniste : sans lui, la table ne fait que grandir. Il ne bloque
     jamais la réponse — une purge ratée se rattrape au passage suivant. */
  void supabaseServer.from('ucp_session')
    .delete().lt('expire_le', new Date(Date.now() - 86_400_000).toISOString())
    .then(undefined, () => {});
}


/** Un libellé Mews, qui arrive parfois en chaîne et parfois par langue. */
function aplatir(v: unknown): string {
  if (typeof v === 'string') return v.trim();
  if (v && typeof v === 'object') {
    const m = v as Record<string, unknown>;
    for (const cle of ['fr-FR', 'fr', 'en-US', 'en']) {
      if (typeof m[cle] === 'string') return String(m[cle]).trim();
    }
    const premier = Object.values(m).find((x) => typeof x === 'string');
    if (premier) return String(premier).trim();
  }
  return '';
}

/* ⚠️ LES EMOJIS DU MOTEUR NE SONT PAS POUR UNE MACHINE. L'hôtel nomme ses
 * tarifs « ✅ 🥐 Flexible, petit-déjeuner inclus » — la coche et le croissant
 * aident l'œil d'un client dans une liste déroulante. Recopiés par un agent
 * dans une réponse écrite, ils font désordre. On retire la décoration de tête
 * et on garde le nom. */
const sansDecor = (t: string) => t.replace(/^[^\p{L}\p{N}]+/u, '').trim();

/* 🔴 `Math.random()` NE FAIT PAS UN IDENTIFIANT. C'est le xorshift128+ de V8 :
 * chaque `create_booking_session` en rendait DEUX tirages consécutifs (celui
 * du séjour et celui de la session), et l'endpoint est ouvert — de quoi
 * moissonner ce qu'il faut pour reconstituer l'état du générateur. Le
 * timestamp ne compense rien, il est connu à la seconde près.
 *
 * La remarque valait déjà pour la clé du séjour (`acces.ts`) ; elle vaut ici
 * pour la même raison, puisque cet identifiant DONNE accès à la session. */
export const identifiant = (prefixe: string) =>
  `${prefixe}_${randomBytes(12).toString('base64url')}`;

export class ErreurUcp extends Error {
  constructor(message: string, readonly code = 'invalid_request') { super(message); }
}

const ESTDATE = /^\d{4}-\d{2}-\d{2}$/;

/* ⚠️ LA TAXE DE SÉJOUR N'EST PAS DANS LE PRIX DU MOTEUR, ET ELLE EST AU FOLIO.
 * `hotels/getAvailability` détaille la TVA (`TaxValues`, code `FR-R`) mais
 * ignore la taxe municipale, qui se facture par personne et par nuit — 3,72 €
 * par nuit pour deux, relevé sur le folio. L'annoncer est la seule façon que
 * le prix donné à l'agent soit celui qui sera débité.
 *
 * ⚠️ ET ELLE SE LIT, ELLE NE SE CODE PAS EN DUR : c'est une décision
 * municipale, elle change. Sans elle, on n'annonce pas de prix du tout —
 * mieux vaut refuser de vendre que vendre au mauvais prix. */
async function taxeSejourParNuitee(): Promise<number> {
  const v = await taxeSejour(HOTEL_NWH);
  if (v === null) throw new ErreurUcp('Le tarif ne peut pas être établi : taxe de séjour indisponible.', 'unavailable');
  return v;
}

/** Les Voiles, tel que NWH.os le nomme (l'identifiant Mews est `HOTEL_ID`). */
const HOTEL_NWH = 'ded6e6fb-ff3c-4fa8-ad07-403ee316be53';

/** Construit une session de réservation à partir de la VRAIE disponibilité. */
export async function creerSession(d: DemandeSejour): Promise<Session> {
  if (!ESTDATE.test(d.arrivee) || !ESTDATE.test(d.depart) || d.depart <= d.arrivee) {
    throw new ErreurUcp('Dates de séjour invalides (AAAA-MM-JJ, départ après arrivée).');
  }
  if (!Number.isInteger(d.adultes) || d.adultes < 1 || d.adultes > 4) {
    throw new ErreurUcp('Occupation invalide : de 1 à 4 adultes.');
  }

  /* 🔑 LES VOILES SUR LESSCLIC : L'AGENT DONNE LE VRAI PRIX, LE CLIENT PAIE SUR LE SITE (24/12/2026). Du 10/11 au 24/12
   * cette session était refusée, et un assistant à qui l'on demandait un prix aux Voiles n'en avait aucun. La vente par
   * jeton, elle, reste coupée : elle passait par Mews de bout en bout et n'a pas son chemin chez NWH. La session est
   * donc un devis, sans moyen de paiement, avec le lien du tunnel. Rien n'est tenu, et ça se dit. */
  const surLeSite = (await moteurVoilesServeur()).mode !== 'mews';

  const [dispo, categories] = await Promise.all([
    disponibiliteVoiles({ arrivee: d.arrivee, depart: d.depart, adultes: d.adultes, langue: 'fr' }),
    categoriesVoiles('fr').catch(() => new Map()),
  ]);

  /* ⚠️ AUCUNE OFFRE N'EST UNE RÉPONSE, PAS UNE PANNE. L'hôtel se loue aussi
   * entière : « complet » et « fermé » se disent tous deux par
   * une absence d'offre, et un agent doit pouvoir le rapporter sans croire que
   * notre serveur est cassé. */
  const retenues = dispo.offres
    .filter((o) => !d.accommodationTypeId || o.categorieId === d.accommodationTypeId)
    .filter((o) => o.prix.length > 0)
    /* 🔴 L'OCCUPATION D'ABORD, LE PRIX ENSUITE. Interrogé pour deux adultes,
     * Mews répond AUSSI avec la Chambre Individuelle tarifée pour UNE
     * personne. Retenir la moins chère sans regarder `pourPersonnes`, c'est
     * annoncer à l'agent le prix d'un petit-déjeuner pour un quand le folio en
     * facturera deux : 262,00 € annoncés contre 297,44 € dus, mesuré le
     * 28/09/2026 sur un séjour de deux nuits. L'écart n'apparaît qu'au moment
     * de débiter — c'est-à-dire trop tard. */
    .filter((o) => o.pourPersonnes === d.adultes);
  if (!retenues.length) {
    throw new ErreurUcp('Aucune disponibilité pour ces dates et cette occupation.', 'unavailable');
  }

  /* 🔴 UN AGENT N'ACHÈTE QUE DU PRÉPAYÉ. Martin, 28/09/2026 : « agent =
   * prépayé, ne pas lui ouvrir le flex ». Ce n'est pas une préférence
   * commerciale, c'est ce que le paiement délégué permet — mesuré le même
   * jour sur les jetons partagés Stripe :
   *   · un jeton d'agent est à USAGE UNIQUE — il se désactive au premier
   *     paiement, donc pas de second débit en cas de no-show ;
   *   · `setup_future_usage` est refusé avec un jeton partagé — donc aucune
   *     carte conservée, rechargeable au comptoir comme le fait Mews ;
   *   · une empreinte carte tombe au bout de sept jours, quand une résa
   *     flexible se prend couramment à J-30.
   * Vendre un flexible à un agent, c'est donc vendre une chambre sans
   * garantie. Le prépayé, lui, est payé le jour même : pas de paiement, pas de
   * chambre.
   *
   * ⚠️ ET LA QUESTION SE POSE AU GROUPE TARIFAIRE, PAS AU LIBELLÉ. `estPrepaye`
   * lit `SettlementAction: ChargeCreditCard` ; un tarif renommé un jour chez
   * Mews ne doit pas rouvrir le flexible par la bande. */
  const prepaye = (tarifId: string) =>
    estPrepaye(dispo.tarifs.find((t) => t.Id === tarifId), dispo.groupes);

  if (d.ratePlanId && !prepaye(d.ratePlanId)) {
    throw new ErreurUcp('Ce plan tarifaire ne se vend pas par agent — seuls les tarifs prépayés le sont.');
  }

  /* Le moins cher qui corresponde, parmi les prépayés : c'est ce qu'un agent
     compare. Un plan tarifaire nommé par la demande l'emporte sur le prix. */
  let choisi: { categorieId: string; tarifId: string; total: number; parNuit: number } | null = null;
  for (const o of retenues) {
    for (const p of o.prix) {
      if (d.ratePlanId && p.tarifId !== d.ratePlanId) continue;
      if (!prepaye(p.tarifId)) continue;
      if (!choisi || p.total < choisi.total) {
        choisi = { categorieId: o.categorieId, tarifId: p.tarifId, total: p.total, parNuit: p.parNuit };
      }
    }
  }
  if (!choisi) {
    throw new ErreurUcp(
      'Aucun tarif prépayé disponible pour ces dates — la réservation par agent ne se fait qu\'en prépaiement.',
      'unavailable',
    );
  }

  const cat = (categories as Map<string, CategorieChambre>).get(choisi.categorieId);
  /* ⚠️ MEWS REND UN NOM MULTILINGUE, PAS UNE CHAÎNE. `Name` vaut
   * `{ "fr-FR": "Tarif Prépayé, petit déjeuner inclus" }` : le passer tel quel
   * à un agent lui ferait lire « [object Object] », ou pire, recopier
   * l'accolade dans une réponse au client. On aplatit, français d'abord. */
  const tarif = (dispo.tarifs as { Id?: string; Name?: unknown }[]).find((t) => t.Id === choisi!.tarifId);
  const nomTarif = sansDecor(aplatir(tarif?.Name)) || 'Tarif direct';

  const nuits = Math.round(
    (Date.parse(`${d.depart}T00:00:00Z`) - Date.parse(`${d.arrivee}T00:00:00Z`)) / 86_400_000,
  );
  const taxe = Math.round(await taxeSejourParNuitee() * nuits * d.adultes * 100) / 100;
  const aPayer = choisi.total + taxe;

  /* 🔑 UN AGENT NE PEUT DIRE QUE CE QU'ON LUI DONNE. On ne lui envoyait qu'un
   * titre et une capacité : il pouvait vendre une chambre sans jamais savoir
   * ce qu'elle contient, ni la montrer. Mews porte déjà la description et les
   * photos — 3 à 5 par catégorie, tenues à jour par l'hôtel dans son
   * back-office, et les seules sans le bandeau que les OTA incrustent.
   *
   * ⚠️ ON N'INVENTE RIEN ET ON NE RECOPIE RIEN : le jour où l'hôtel corrige
   * une description ou change une photo, ce que lisent les agents suit. Une
   * fiche recopiée dans le dépôt aurait divergé au premier changement. */
  const media = (cat?.images ?? []).slice(0, 5).map((id) => ({
    type: 'image',
    url: urlPhoto(id, 1600),
    alt_text: `${cat?.nom || 'Chambre'} — ${PROPRIETE.name}`,
  }));

  const stay = {
    id: identifiant('ss'),
    accommodation_type: {
      id: choisi.categorieId,
      title: cat?.nom || 'Chambre',
      ...(cat?.description ? { description: cat.description } : {}),
      ...(media.length ? { media } : {}),
      /* ⚠️ LA CAPACITÉ NE PEUT PAS ÊTRE INFÉRIEURE À L'OCCUPATION VENDUE.
       * La configuration donne « Chambre Individuelle : 1 couchage » alors que
       * Mews la propose — et la facture — pour deux adultes. Annoncer une
       * capacité de 1 sur un séjour à 2 personnes fait une fiche qui se
       * contredit elle-même, et un agent averti l'écarterait à juste titre.
       * On rend donc ce que la chambre accueille RÉELLEMENT : le plus grand
       * des deux. */
      capacity: {
        adults: Math.max(cat?.couchages ?? 0, d.adultes),
        total: Math.max(cat?.couchages ?? 0, d.adultes),
      },
    },
    rate_plan: { id: choisi.tarifId, title: nomTarif },
    occupancy: { adults: d.adultes, total: d.adultes },
    stay_dates: { start_date: d.arrivee, end_date: d.depart },
    totals: [
      { type: 'subtotal', amount: centimes(choisi.total) },
      { type: 'tax', amount: centimes(taxe) },
      { type: 'total', amount: centimes(aPayer) },
    ],
  };

  const id = identifiant('bk');
  const booking = {
    ucp: {
      version: UCP_VERSION,
      status: 'success',
      capabilities: { 'dev.ucp.lodging.booking': [{ version: UCP_VERSION }] },
      /* Le même handler que le profil, répété ici : la spécification permet à
         l'agent de le lire sur la session sans relire `/.well-known/ucp`.
         Jamais sur une session qui renvoie au tunnel. */
      ...(surLeSite ? {} : { payment_handlers: { [HANDLER_ID]: [HANDLER] } }),
    },
    id,
    /* 🔑 LE STATUT DIT CE QU'IL MANQUE, ET RIEN D'AUTRE.
     *
     * Il a longtemps valu `requires_escalation` en toutes circonstances : on
     * ne savait pas encaisser depuis un agent, et la réservation repartait
     * dans notre tunnel. Ce n'est plus vrai — un jeton de paiement partagé EST
     * une carte, donc la règle de la maison (« résa sans garantie c'est non »)
     * est tenue sans passer la main.
     *
     * ⚠️ ET `continue_url` RESTE, TOUJOURS. C'est la porte de sortie quand la
     * banque du client réclame une authentification que l'agent ne peut pas
     * lever : mesuré le 28/09, une carte soumise au 3-D Secure sort en
     * `requires_action`, et rien n'est alors ni débité ni réservé. Sans cette
     * URL, ces clients-là seraient perdus en silence. */
    status: surLeSite ? 'requires_escalation' : d.client?.nom ? 'ready_for_complete' : 'incomplete',
    property: PROPRIETE,
    stays: [stay],
    currency: 'EUR',
    totals: [
      { type: 'subtotal', amount: centimes(choisi.total) },
      /* La taxe de séjour, nommée : un agent qui la voit peut l'annoncer au
         client, et le total est alors exactement ce qui sera débité. */
      { type: 'tax', amount: centimes(taxe) },
      { type: 'total', amount: centimes(aPayer) },
    ],
    /* 🔑 LES CONDITIONS VOYAGENT AVEC L'OFFRE, pas derrière un lien. Un agent
     * ne suit pas les liens ; il répète ce qu'on lui donne. La première dit
     * que le séjour n'est ni annulable ni modifiable — c'est celle qu'un
     * client doit entendre avant de payer, pas après. */
    policies: conditions(SITE_URL, await taxeSejourParNuitee(), surLeSite),
    links: [
      { type: 'terms_of_service', url: `${SITE_URL}/cgv` },
      /* Le lien était mort — `/confidentialite` n'avait jamais été écrite, et
         partait pourtant à chaque session. La page existe désormais, et elle
         décrit ce que le code fait réellement. */
      { type: 'privacy_policy', url: `${SITE_URL}/confidentialite` },
    ],
    continue_url: `${SITE_URL}/reserver?arrivee=${d.arrivee}&depart=${d.depart}&adultes=${d.adultes}&ucp=${id}`,
    expires_at: new Date(Date.now() + DUREE_SESSION_MS).toISOString(),
    ...(surLeSite ? { messages: [{ type: 'info', content: { plain:
      'La réservation se termine sur le site de l’hôtel : `continue_url` y ouvre la même recherche. '
      + 'Aucune chambre n’est tenue d’ici là. Un tarif flexible, annulable, y est aussi proposé.' } }] } : {}),
  };

  const session: Session = {
    id, cree: Date.now(), demande: d, booking,
    choix: {
      categorieId: choisi.categorieId, tarifId: choisi.tarifId,
      centimes: centimes(aPayer), taxe, chambre: cat?.nom || 'Chambre',
    },
    ...(d.client ? { client: d.client } : {}),
  };
  await ranger(session);
  return session;
}

/* ═══════════════════════════ CONCLURE UNE RÉSERVATION ═══════════════════════
 *
 * 🔑 L'ORDRE DES GESTES EST TOUT. Il est dicté par deux faits mesurés :
 *   · un jeton d'agent est à USAGE UNIQUE — on ne débite qu'une fois, donc au
 *     bon montant du premier coup ;
 *   · LE MONTANT VIENT DU FOLIO, pas de la disponibilité (résa 29931).
 * Et le folio n'existe qu'une fois la réservation posée. D'où la séquence :
 * vérifier le jeton → poser la réservation → lire le folio → débiter → 
 * consigner. Si le débit échoue, la réservation est défaite ; si la
 * consignation échoue, on ne défait RIEN — l'argent est pris et la chambre est
 * acquise, c'est au comptoir de rattraper une écriture, pas au client de
 * perdre sa chambre.
 */

/** Complète la session : le client doit être connu, le paiement présent. */
export async function completerSession(
  { id, instruments, cleIdempotence }:
  { id: string; instruments: Record<string, unknown>[]; cleIdempotence?: string },
): Promise<Record<string, unknown>> {
  const session = await lireSession(id);
  if (!session) throw new ErreurUcp('Session inconnue ou expirée — ouvrez-en une nouvelle.', 'unavailable');

  /* ⚠️ UNE SESSION DE LA CORNICHE NE SE CONCLUT PAS ICI : la vente est faite par NWH (HotSoft, compte
     Stripe de La Corniche). Import dynamique : `corniche.ts` dépend de ce fichier. */
  if (session.choix.hotel === 'corniche') {
    const { completerCorniche } = await import('@/lib/ucp/corniche');
    return completerCorniche(session, { instruments, cleIdempotence });
  }

  /* Reprise : si tout était déjà fait, on rend le même résultat plutôt que de
     reposer une seconde chambre. */
  if (session.fait) return session.booking;
  /* ⛔ Une session ouverte sur Mews juste avant la bascule des Voiles ne se conclut pas sur Mews après : l'hôtel n'y
     vend plus. Rien n'a été tenu ni débité. */
  if ((await moteurVoilesServeur()).mode !== 'mews') {
    throw new ErreurUcp(
      `La réservation des Voiles se termine sur le site de l’hôtel : rien n'a été réservé ni débité. Le client réserve sur ${SITE_URL}/reserver?arrivee=${session.demande.arrivee}&depart=${session.demande.depart}&adultes=${session.demande.adultes}`,
      'unavailable',
    );
  }
  /* Une chambre déjà tenue, et un lien déjà envoyé : on ne recommence pas, on
     redonne le lien. Deux liens pour un séjour, c'est un double débit. */
  if (session.attente) return session.booking;

  const client = session.client;
  if (!client?.nom?.trim()) {
    throw new ErreurUcp(
      'Le nom du client est nécessaire avant de conclure — donnez `booker` à la création ou par `update_booking_session`.',
    );
  }

  const spt = jetonDe(instruments);
  const jeton = await lireJeton(spt);
  verifierJeton(jeton, session.choix.centimes, session.demande.arrivee);

  /* ── 1. TENIR la chambre, sans la vendre ────────────────────────────────
   * Elle est posée `Optional` avec une échéance : Mews la relâche tout seul au
   * bout d'un quart d'heure, même si notre code ne repasse jamais. Aucune
   * chambre n'est donc jamais confirmée sans avoir été payée. */
  const tenirJusqua = new Date(Date.now() + TENUE_MINUTES * 60_000).toISOString();
  const posee = await poserReservation({
    client,
    categorieId: session.choix.categorieId,
    tarifId: session.choix.tarifId,
    arrivee: session.demande.arrivee,
    depart: session.demande.depart,
    adultes: session.demande.adultes,
    tenirJusqua,
  });

  /* ── 2. ce qu'elle coûte vraiment ──────────────────────────────────────── */
  let centimesDus: number;
  try {
    const total = await folioDe(posee.reservationId);
    centimesDus = Math.round(total * 100);
    if (centimesDus <= 0) throw new Error('folio vide');
    /* ⚠️ ON NE DÉBITE JAMAIS PLUS QUE LE PRIX ANNONCÉ À L'AGENT. Le client a
     * accepté un montant ; si le folio en dit un plus élevé, c'est un écart
     * qu'on ne peut pas lui imposer par surprise. */
    if (centimesDus > session.choix.centimes) {
      throw new ErreurUcp(
        `Le prix a changé depuis l'ouverture de la session (${(centimesDus / 100).toFixed(2)} € `
        + `au lieu de ${(session.choix.centimes / 100).toFixed(2)} €) — rouvrez une session.`,
        'unavailable',
      );
    }
  } catch (e) {
    await annulerReservation(posee.reservationId, 'Agent : folio illisible ou prix changé').catch(() => {});
    throw e;
  }

  /* ── 3. l'argent ───────────────────────────────────────────────────────── */
  let paiement: string;
  try {
    const d = await debiter({
      spt, centimes: centimesDus, cleIdempotence,
      description: `${PROPRIETE.name} — ${session.demande.arrivee} → ${session.demande.depart}`
        + `${posee.numero ? ` (résa ${posee.numero})` : ''}`,
    });
    paiement = d.id;
  } catch (e) {
    /* 🔑 LA BANQUE RÉCLAME UNE AUTHENTIFICATION : CE N'EST PAS UN ÉCHEC.
     *
     * Martin, 28/09/2026 : « s'il peut pas payer avec agent on peut lui envoyer
     * un lien de paiement valable 15 mn (réservation valable 15 mn aussi du
     * coup) ». L'agent ne peut pas lever un 3-D Secure — mais le client, lui,
     * le peut en trente secondes. On lui donne donc UN lien pour payer
     * exactement ce qui a été convenu, plutôt que de le renvoyer refaire sa
     * recherche dans notre tunnel.
     *
     * La chambre reste tenue pendant ces quinze minutes, ni plus ni moins :
     * les deux horloges — celle de Mews et celle de Stripe — disent la même
     * heure, sinon on encaisserait une nuit déjà revendue. */
    if (e instanceof ErreurPaiement && e.code === 'requires_action') {
      const lien = await lienDePaiement({
        centimes: centimesDus,
        description: `${PROPRIETE.name} — ${session.demande.arrivee} → ${session.demande.depart}`,
        email: client.email,
        retour: `${SITE_URL}/ucp/retour?s=${session.id}`,
        marque: { ucp_session: session.id },
      });
      session.attente = {
        checkout: lien.checkout, reservationId: posee.reservationId, customerId: posee.customerId,
        numero: posee.numero, centimes: centimesDus, expire: lien.expire,
      };
      session.booking = {
        ...session.booking,
        status: 'requires_escalation',
        continue_url: lien.url,
        expires_at: lien.expire,
        totals: [
          { type: 'subtotal', amount: centimesDus },
          { type: 'total', amount: centimesDus },
        ],
        messages: [{
          type: 'info',
          content: {
            plain: 'La banque du client demande une authentification. La chambre est tenue '
              + `${LIEN_MINUTES} minutes : transmettez-lui ce lien pour qu'il règle `
              + `${(centimesDus / 100).toFixed(2)} €. Passé ce délai, la chambre est relâchée `
              + 'et rien n\'est débité.',
          },
        }],
      };
      await ranger(session);
      return session.booking;
    }
    /* Tout autre refus : la chambre ne reste pas tenue pour rien. */
    await annulerReservation(posee.reservationId, 'Agent : paiement refusé').catch(() => {});
    throw e;
  }

  return finaliser(session, {
    reservationId: posee.reservationId, customerId: posee.customerId,
    numero: posee.numero, paiement, centimes: centimesDus,
    carte: jeton.carte,
  });
}

/**
 * 🔴 UN SEUL APPELANT CONCLUT UNE VENTE.
 *
 * Le client revient de Stripe et son agent relit la session au même instant :
 * les deux voient la même attente, lisent le MÊME paiement, et concluent en
 * parallèle. Résultat sans ce verrou — deux règlements posés au folio (le
 * client apparaît créditeur), deux clés valides pour une réservation, et la
 * statistique comptée double.
 *
 * ⚠️ LA CONDITION ET L'ÉCRITURE SONT LA MÊME INSTRUCTION (migration 357) :
 * c'est Postgres qui tranche, pas une lecture suivie d'une écriture — il y a
 * toujours une fenêtre entre les deux, et c'est là que ça se joue.
 *
 * ⚠️ Le verrou expire tout seul au bout de deux minutes : un processus qui
 * meurt en cours ne doit pas bloquer à jamais une vente déjà payée.
 */
export async function prendreLaMain(id: string): Promise<boolean> {
  const { data, error } = await supabaseServer.rpc('ucp_verrouiller', { p_id: id });
  /* Une RPC qui ne répond pas ne doit pas bloquer une vente : on laisse
     passer, le risque de double est plus faible que celui de ne pas conclure. */
  if (error) return true;
  return data !== false;
}

/**
 * Ce qui se fait une fois l'argent encaissé, et seulement là.
 *
 * Appelée par la vente directe comme par le retour d'un lien de paiement : les
 * deux chemins doivent produire exactement le même séjour, sinon l'un des deux
 * finira par oublier la note, la clé ou la statistique.
 */
async function finaliser(
  session: Session,
  { reservationId, customerId, numero, paiement, centimes, carte }:
  { reservationId: string; customerId: string; numero: string | null;
    paiement: string; centimes: number; carte?: string | null },
): Promise<Record<string, unknown>> {
  if (!await prendreLaMain(session.id)) {
    /* Quelqu'un d'autre conclut cette vente à l'instant. On ne fait rien, et
       on rend ce qu'on sait — l'autre écrira la version définitive. */
    const relue = await lireSession(session.id);
    return relue?.booking ?? session.booking;
  }

  /* ── 4. la chambre est vendue ──────────────────────────────────────────── */
  await confirmerReservation(reservationId);

  /* ── 5. le dire au PMS ─────────────────────────────────────────────────── */
  try {
    await consignerPaiement({
      accountId: customerId, reservationId, montant: centimes / 100, reference: paiement,
    });
  } catch (e) {
    /* ⚠️ ON NE DÉFAIT RIEN ICI, ET SURTOUT PAS LA CHAMBRE. L'argent est pris,
     * le client a sa réservation : une écriture manquante se rattrape au
     * comptoir, une chambre annulée ne se rattrape pas. */
    console.error('[ucp] REGLEMENT NON CONSIGNE DANS MEWS — a rattraper au comptoir.',
      { reservation: numero, paymentIntent: paiement, montant: centimes / 100 },
      e instanceof Error ? e.message : e);
  }

  /* ── 6. ce que lira la réception ───────────────────────────────────────── */
  try {
    await ajouterNote(reservationId, noteDeControle({
      chambre: session.choix.chambre, prepaye: true,
      total: centimes / 100, taxe: session.choix.taxe, source: 'AGENT IA',
    }));
  } catch (e) {
    console.error('[ucp] note de reception non posee', numero, e instanceof Error ? e.message : e);
  }

  /* ── 7. de quoi la compter dans Distribution ───────────────────────────── */
  try {
    const { error } = await supabaseServer.from('resa_agent').insert({
      hotel_id: HOTEL_NWH, mews_reservation_id: reservationId, mews_numero: numero,
      session_ucp: session.id, montant: centimes / 100, paiement_ref: paiement,
    });
    if (error) throw new Error(error.message);
  } catch (e) {
    console.error('[ucp] VENTE AGENT NON TRACEE — elle sera comptee en Groupes & mariages.',
      { reservation: numero }, e instanceof Error ? e.message : e);
  }

  /* ── 8. la clé du séjour ───────────────────────────────────────────────── */
  let acces;
  try {
    acces = await ouvrirAcces({
      hotelId: HOTEL_NWH, reservationId, depart: session.demande.depart,
    });
  } catch (e) {
    /* ⚠️ SEULE ÉTAPE QUI DÉFAIT TOUT. Une réservation sans clé est un séjour
     * que plus personne ne peut rouvrir alors que l'argent est pris. */
    await rembourser(paiement).catch(() => {});
    await annulerReservation(reservationId, 'Agent : accès au séjour impossible à ouvrir').catch(() => {});
    throw e;
  }

  session.fait = { reservationId, customerId, numero, paiement };
  session.attente = undefined;
  session.booking = {
    ...session.booking,
    status: 'completed',
    totals: [
      { type: 'subtotal', amount: centimes },
      { type: 'total', amount: centimes },
    ],
    confirmation: {
      id: numero ?? reservationId,
      label: `Réservation ${numero ?? ''}`.trim(),
      /* 🔑 LA CLÉ DU SÉJOUR PART ICI, et le protocole a prévu la place. C'est
         par cette URL que le client — ou son agent — retrouvera sa note, son
         heure d'arrivée et, le jour venu, son code de porte. */
      permalink_url: acces.url,
      pincode: acces.code,
    },
    payment: {
      instruments: [{
        id: paiement, handler_id: HANDLER_ID, type: 'tokenized_card', selected: true,
        ...(carte ? { display: { label: carte } } : {}),
      }],
    },
    continue_url: undefined,
  };
  /* ⚠️ ENREGISTRÉE AVANT DE RÉPONDRE : c'est `fait` qui rend la complétion
   * idempotente, et un agent dont la réponse se perd doit retrouver SA
   * réservation, pas en poser une seconde, déjà payée.
   *
   * 🔴 MAIS LA CLÉ NE SE RANGE PAS AVEC. `get_booking_session` n'exige aucune
   * preuve — c'est normal, une session n'est qu'un devis. Si la confirmation
   * rangée en base contenait `permalink_url` et `pincode`, il suffirait de
   * connaître l'identifiant de session pour obtenir la clé du séjour, donc les
   * codes d'entrée. Or cet identifiant voyage dans des URL : `continue_url`
   * ouverte dans le navigateur, `success_url` gardée par Stripe et affichée
   * dans la barre d'adresse.
   *
   * La clé est donc rendue UNE SEULE FOIS, à celui qui vient de payer, et la
   * version rangée n'en garde pas la trace. */
  const pourLAppelant = session.booking;
  session.booking = {
    ...session.booking,
    confirmation: { id: numero ?? reservationId, label: `Réservation ${numero ?? ''}`.trim() },
  };
  await ranger(session);
  return pourLAppelant;
}

/**
 * Le lien de paiement a-t-il été réglé ? Si oui, la vente se termine ici.
 *
 * 🔑 APPELÉE PAR LES DEUX BOUTS, et c'est voulu : par la page de retour quand
 * le client revient de Stripe, et par toute relecture de la session. Sans
 * webhook, c'est ce qui garantit qu'un paiement fini n'attende pas un geste
 * précis pour devenir une réservation. L'opération est idempotente : elle ne
 * fait rien si la vente est déjà conclue, ou si rien n'a été payé.
 */
export async function finaliserSiPaye(id: string): Promise<Record<string, unknown> | null> {
  const session = await lireSession(id);
  if (!session) return null;
  if (session.fait) return session.booking;
  if (!session.attente) return session.booking;

  const paiement = await paiementDuLien(session.attente.checkout);
  if (!paiement) return session.booking;

  /* ⛔ LES VOILES ONT QUITTÉ MEWS (10/11/2026). Un lien payé après la bascule, pour une chambre tenue chez Mews avant
   * elle : on ne confirme plus rien chez Mews — l'argent est pris et AUCUNE réservation ne sera créée. On rend l'argent
   * (comme pour une chambre relâchée, juste en dessous) et on le DIT à l'hôtel : mail, consigne, journal. */
  if (session.choix.hotel !== 'corniche' && (await moteurVoilesServeur()).mode !== 'mews') {
    let rendu = true;
    await rembourser(paiement).catch((e) => {
      rendu = false;
      console.error('[ucp] remboursement ÉCHOUÉ après bascule', paiement, e instanceof Error ? e.message : e);
    });
    await annulerReservation(session.attente.reservationId, 'Agent : Voiles passées sur LessClic').catch(() => {});
    await alerterArgentSansResa({
      origine: 'vente par agent (UCP), lien de paiement',
      montant: session.attente.centimes / 100,
      reference: paiement,
      detail: `session ${id} · ${session.demande.arrivee} → ${session.demande.depart} · ${session.client?.nom ?? 'client sans nom'}`
        + `${session.client?.email ? ` · ${session.client.email}` : ''}`,
      sortDeLArgent: rendu ? 'remboursé automatiquement' : 'remboursement ÉCHOUÉ — à rembourser à la main dans Stripe',
    });
    session.attente = undefined;
    session.booking = {
      ...session.booking,
      status: 'canceled',
      messages: [{
        type: 'error',
        content: {
          plain: rendu
            ? 'La réservation par agent des Voiles est suspendue : aucune réservation n’a été prise et le montant a été intégralement remboursé.'
            : 'La réservation par agent des Voiles est suspendue : aucune réservation n’a été prise. L’hôtel est prévenu et rembourse le montant.',
        },
      }],
    };
    await ranger(session);
    return session.booking;
  }

  /* ⚠️ LA CHAMBRE EST-ELLE ENCORE À NOUS ? Le lien meurt cinq minutes avant
   * elle, donc le cas est rare — mais rare n'est pas jamais, et un paiement
   * encaissé sur une nuit déjà revendue est le pire résultat possible. On
   * vérifie, et on rend l'argent plutôt que de vendre deux fois. */
  const etat = await etatReservation(session.attente.reservationId).catch(() => null);
  if (etat && etat !== 'Optional' && etat !== 'Confirmed') {
    await rembourser(paiement).catch(() => {});
    session.attente = undefined;
    session.booking = {
      ...session.booking,
      status: 'canceled',
      messages: [{
        type: 'error',
        content: {
          plain: 'La chambre a été relâchée avant que le paiement n’aboutisse. '
            + 'Le montant a été intégralement remboursé ; aucune réservation n’a été prise.',
        },
      }],
    };
    await ranger(session);
    return session.booking;
  }

  return finaliser(session, {
    reservationId: session.attente.reservationId,
    customerId: session.attente.customerId,
    numero: session.attente.numero,
    paiement,
    centimes: session.attente.centimes,
  });
}

/** Complète la session avec ce que l'agent apprend en chemin (le client). */
export async function majSession(id: string, client?: ClientAgent): Promise<Record<string, unknown>> {
  const session = await lireSession(id);
  if (!session) throw new ErreurUcp('Session inconnue ou expirée — ouvrez-en une nouvelle.', 'unavailable');
  if (client?.nom?.trim()) session.client = client;
  /* ⚠️ UNE SESSION QUI RENVOIE AU TUNNEL Y RESTE. Donner le nom du client ne rend pas vendable par agent
     un flexible de La Corniche : son statut ne bouge pas. */
  const escalade = session.booking.status === 'requires_escalation' && session.choix.hotel === 'corniche';
  session.booking = {
    ...session.booking,
    /* Le statut dit à l'agent ce qui manque encore. C'est la seule chose qui
       le renseigne : la spécification n'a pas de champ « il manque ceci ».
       La Corniche exige aussi l'e-mail : sa confirmation part par mail (HotSoft n'en envoie aucune). */
    status: escalade ? 'requires_escalation' : clientComplet(session) ? 'ready_for_complete' : 'incomplete',
    ...(session.client
      ? { booker: {
        first_name: session.client.prenom, last_name: session.client.nom,
        ...(session.client.email ? { email: session.client.email } : {}),
        ...(session.client.telephone ? { phone_number: session.client.telephone } : {}),
      } }
      : {}),
  };
  await ranger(session);
  return session.booking;
}

/** Le client suffit-il pour conclure ? Le nom partout ; l'e-mail en plus à La Corniche. */
export const clientComplet = (s: { client?: ClientAgent; choix: Session['choix'] }) =>
  !!s.client?.nom?.trim() && (s.choix.hotel !== 'corniche' || !!s.client?.email?.trim());

/** L'identifiant de notre handler de paiement, tel que le profil l'annonce. */
export const HANDLER_ID = 'stripe_spt';

/* 🔑 LE PROFIL STRIPE EST L'ADRESSE. Un agent n'accorde pas un jeton « à
 * l'hôtel » : il l'accorde à un profil Stripe nommé, et c'est ce profil que
 * Stripe reconnaît quand nous débitons. Sans le publier, un agent ne peut
 * physiquement pas frapper de jeton pour nous. */
export const PROFIL_STRIPE = 'profile_61VU2xMKFf2D0J1qLA6VU2xMRlDPtzH80SX0leXxoG1A';

/** Ce qu'un agent doit savoir pour nous payer. */
export const HANDLER = {
  version: UCP_VERSION,
  id: HANDLER_ID,
  provider: 'stripe',
  /* La forme attendue, puisque personne ne l'a normalisée — voir `jetonDe`. */
  available_instruments: [{
    type: 'tokenized_card',
    credential: { type: 'stripe_shared_payment_token' },
    /* Le jeton se frappe vers CE profil, et sa limite doit couvrir le total
       annoncé sur la session. */
    network_business_profile: PROFIL_STRIPE,
    currency: 'EUR',
  }],
  note: 'Jeton de paiement partagé Stripe, accordé au profil ci-dessus. '
    + 'Le séjour est débité en totalité à la réservation (tarif prépayé, non remboursable).',
} as const;

/* ⚠️ LA FORME DU CREDENTIAL N'EST PAS NORMALISÉE, ET C'EST ASSUMÉ. UCP laisse
 * chaque fournisseur de paiement définir son instrument : le schéma de base
 * n'impose qu'un `type`, et ouvre le reste (`additionalProperties: true`).
 * Stripe n'a pas publié le sien au 28/09/2026. On publie donc le nôtre dans
 * `/.well-known/ucp` — c'est exactement là que la spécification dit de le
 * chercher — et on accepte ici les quelques écritures qu'un agent raisonnable
 * pourrait produire, plutôt que d'échouer sur une clé nommée autrement. Le
 * jour où Stripe publie sa forme, elle s'ajoute à cette liste. */
export function jetonDe(instruments: Record<string, unknown>[]): string {
  for (const i of instruments ?? []) {
    const cred = (i.credential ?? {}) as Record<string, unknown>;
    for (const v of [
      cred.shared_payment_granted_token, cred.token, cred.id, cred.value,
      (i as Record<string, unknown>).shared_payment_granted_token, (i as Record<string, unknown>).token,
    ]) {
      if (typeof v === 'string' && v.startsWith('spt_')) return v;
    }
  }
  throw new ErreurUcp(
    'Aucun jeton de paiement dans `payment.instruments`. '
    + 'Cet hôtel n’accepte que des jetons de paiement partagés Stripe (`spt_…`), '
    + 'accordés au profil indiqué dans /.well-known/ucp.',
  );
}

export { ErreurPaiement, rembourser };
