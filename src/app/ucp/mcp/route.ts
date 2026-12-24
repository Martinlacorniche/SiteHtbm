// UCP — LE TRANSPORT MCP. C'est ici qu'un agent réserve.
//
// 🔑 LE MÊME PROTOCOLE QUE CELUI QU'ON PARLE DÉJÀ. NWH.os sert un serveur MCP
// depuis des mois pour l'assistant de Martin ; UCP a choisi MCP comme transport
// de sa capacité hôtelière. On ne découvre donc pas un langage : on l'ouvre à
// d'autres interlocuteurs, sur un endpoint qui ne connaît QUE la réservation.
//
// ⚠️ CET ENDPOINT EST PUBLIC ET NE DOIT RIEN SAVOIR D'AUTRE. Le serveur MCP de
// l'outil de gestion lit des chiffres d'affaires, des plannings et des mails :
// il est derrière une authentification et il y reste. Celui-ci ne sait faire
// qu'une chose — proposer une chambre et préparer une réservation — et c'est
// pour ça qu'il peut être ouvert à tous les vents.
//
// ⚠️ ET IL N'ÉCRIT RIEN DANS LE PMS. Tant que la réservation se termine dans
// notre tunnel (`continue_url`), rien n'est posé chez Mews depuis ici : un
// agent ne peut pas bloquer une chambre en boucle. Le jour où l'on complètera
// les réservations ici, ce sera une décision séparée, avec ses garde-fous.

import { NextResponse } from 'next/server';
import { ETABLISSEMENTS, REOUVERTURE_VOILES, SITE_URL as SITE, type Hotel } from '@/lib/site';
import { disponibilites, verifierSejour, PERSONNES_MAX, type Disponibilites, type Montant } from '@/lib/disponibilites';
import {
  creerSession, lireSession, majSession, completerSession, finaliserSiPaye,
  ErreurUcp, ErreurPaiement, UCP_VERSION, PROPRIETE,
} from '@/lib/ucp/lodging';
import { soirs, reserverTable, creneauxDe, ErreurRooftop, COUVERTS_MAX } from '@/lib/ucp/rooftop';
import { ficheHotel } from '@/lib/ucp/hotel';
import { alternatives } from '@/lib/ucp/alternatives';
import { chercher, lire } from '@/lib/ucp/recherche';
import { appelant, compter, PLAFONDS, TropDAppels } from '@/lib/ucp/debit';
import { journaliser, type Issue } from '@/lib/ucp/journal';
import { reconnaitre } from '@/lib/ucp/acces';
import { arrivee, arriveeLessclic, HEURE_ARRIVEE } from '@/lib/ucp/checkin';
import { lireSejour, noteDuSejour, ouvrirReglement, consignerReglements, VOILES_HORS_MEWS } from '@/lib/ucp/sejour';
import { lireSejourLessclic, lienDeReglement, facturesAReglerEnLigne } from '@/lib/ucp/sejourLessclic';
import { creerSessionCorniche, ficheCorniche, profilCorniche, PROPRIETE_CORNICHE } from '@/lib/ucp/corniche';

/* ══════════════════ DEUX HÔTELS, UN ENDPOINT ═════════════════════════════════
 *
 * 🔑 LA PROPRIÉTÉ SE CHOISIT, ET SON ABSENCE VAUT LES VOILES. Ce serveur n'a
 * longtemps connu qu'un hôtel : tous les agents qui l'appellent aujourd'hui
 * omettent la propriété, et doivent continuer d'obtenir exactement ce qu'ils
 * obtenaient. La Corniche ne s'obtient donc QUE nommée — par `property_id`
 * (forme courte), par `booking.property.id` (forme UCP), ou par son nom.
 *
 * ⚠️ UN NOM INCONNU EST UN REFUS, PAS LES VOILES. Un agent qui demande « Hôtel
 * du Port » et reçoit une chambre des Voiles vendrait le mauvais hôtel. */
type Maison = 'voiles' | 'corniche';
function proprieteDe(...valeurs: unknown[]): Maison {
  for (const brut of valeurs) {
    /* Un agent envoie parfois la propriété entière ({ id, name }) : on lit son identifiant, sinon
       « [object Object] » se faisait refuser comme une propriété inconnue (revue du 30/10/2026). */
    const v = brut && typeof brut === 'object' ? ((brut as { id?: unknown; name?: unknown }).id ?? (brut as { name?: unknown }).name) : brut;
    const t = String(v ?? '').trim().toLowerCase();
    if (!t) continue;
    if (t === PROPRIETE_CORNICHE.id || t.includes('corniche')) return 'corniche';
    if (t === String(PROPRIETE.id).toLowerCase() || t.includes('voiles')) return 'voiles';
    throw new ErreurUcp(
      `Propriété inconnue : « ${String(v).slice(0, 60)} ». Ce serveur vend deux hôtels : `
      + `« ${PROPRIETE.id} » (${PROPRIETE.name}) et « ${PROPRIETE_CORNICHE.id} » (${PROPRIETE_CORNICHE.name}) — voir \`list_properties\`.`,
    );
  }
  return 'voiles';
}

/** Les chambres libres, telles qu'un agent les lit. ⚠️ EN EUROS, et le nom du champ le dit : ailleurs, le protocole UCP
 *  compte en centimes, et un prix cent fois trop haut répété à un client ne se rattrape pas. */
const ETATS = { libre: 'available', complet: 'sold_out', ferme: 'closed', trop: 'too_many_guests', muet: 'no_answer' } as const;
const pourAgent = (d: Disponibilites) => {
  const e = ETABLISSEMENTS.find((x) => x.hotel === d.hotel)!;
  const prix = (m: Montant | null) => (m ? { total_eur: m.total, per_night_eur: m.parNuit } : null);
  return {
    property_id: d.hotel, name: e.nom, star_rating: e.etoiles, phone: e.telephone,
    status: ETATS[d.etat], nights: d.nuits,
    ...(d.rouvre ? { reopens_on: d.rouvre } : {}),
    ...(d.etat === 'trop' ? { max_guests_per_room: PERSONNES_MAX[d.hotel] } : {}),
    ...(d.etat === 'muet' ? { note: 'Le moteur n’a pas répondu : l’hôtel n’est pas forcément complet. Vérifier par le lien.' } : {}),
    breakfast_included: d.hotel === 'voiles',
    rooms: d.chambres.map((c) => ({
      room: c.nom, ...(c.description ? { description: c.description } : {}), ...(c.surface ? { size_m2: c.surface } : {}),
      guests: c.personnes, prepaid: prix(c.prepaye), flexible: prix(c.flexible),
    })),
    booking_url: d.lien,
  };
};

/** Le champ `property_id`, tel que les outils l'annoncent. */
const CHAMP_PROPRIETE = {
  type: 'string',
  description: 'L’hôtel : « corniche » (Best Western Plus La Corniche) ou « voiles » (Hôtel-Rooftop Les Voiles), '
    + 'ou son identifiant (`list_properties`). Absent = Hôtel-Rooftop Les Voiles.',
} as const;

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export function OPTIONS() { return new NextResponse(null, { status: 204, headers: CORS }); }

type Rpc = { jsonrpc?: string; id?: unknown; method?: string; params?: Record<string, unknown> };

const ok = (id: unknown, result: unknown) =>
  NextResponse.json({ jsonrpc: '2.0', id: id ?? null, result }, { headers: CORS });

/* ⚠️ UNE ERREUR SE DIT DANS LE PROTOCOLE, PAS DANS UN CODE HTTP. Un agent qui
 * reçoit un 500 ne sait pas s'il doit réessayer, changer de dates ou renoncer.
 * JSON-RPC a un canal pour ça, et la spécification UCP s'appuie dessus. */
const ko = (id: unknown, code: number, message: string) =>
  NextResponse.json({ jsonrpc: '2.0', id: id ?? null, error: { code, message } }, { headers: CORS });

/** Les outils tels que l'agent les découvre. Les descriptions sont lues par une
 *  machine : elles disent ce que l'outil FAIT, pas ce qu'il est. */
const OUTILS = [
  /* 🔑 LA QUESTION LA PLUS FRÉQUENTE N'AVAIT PAS SON OUTIL (24/12/2026) : « une chambre du 12 au 14, c'est combien ? »
   * passait par une session de réservation, donc par une ÉCRITURE que certains assistants font confirmer au client, et
   * qui ne rendait qu'une chambre. Celui-ci lit, ne laisse rien derrière lui, et rend tout ce qui est libre. */
  {
    name: 'check_availability',
    description:
      'Les chambres libres et leurs prix réels pour des dates données, à l’Hôtel-Rooftop Les Voiles et au '
      + 'Best Western Plus La Corniche (Toulon, Mourillon). Lecture seule : rien n’est réservé ni tenu. '
      + 'Pour chaque chambre : le tarif prépayé (non remboursable) et le tarif flexible (annulable), en euros, taxe de '
      + 'séjour comprise. Rend aussi le lien de réservation de chaque hôtel sur les mêmes dates, et distingue '
      + '« complet », « fermé » et « pas de réponse ».',
    inputSchema: {
      type: 'object',
      properties: {
        check_in: { type: 'string', description: 'Date d’arrivée, AAAA-MM-JJ.' },
        check_out: { type: 'string', description: 'Date de départ, AAAA-MM-JJ.' },
        adults: { type: 'integer', description: 'Nombre d’adultes dans la chambre, 1 à 4. 2 par défaut (2 au plus aux Voiles).' },
        property_id: { type: 'string', description: '« voiles » ou « corniche ». Absent = les deux hôtels.' },
      },
      required: ['check_in', 'check_out'],
    },
  },
  {
    name: 'create_booking_session',
    description:
      'Ouvre une session de réservation à l’Hôtel-Rooftop Les Voiles (Toulon, Mourillon) — '
      + 'ou au Best Western Plus La Corniche avec `property_id: "corniche"` — '
      + 'pour des dates et une occupation données. Le plus simple : `check_in`, `check_out` '
      + '(AAAA-MM-JJ) et `adults`. La forme UCP `booking.stays[]` est acceptée aussi. Rend la chambre et le tarif réellement '
      + 'disponibles, le prix total en centimes d’euro, et une URL pour finaliser. '
      + 'La chambre rendue est la moins chère au tarif PRÉPAYÉ, réglé en totalité à la réservation et non remboursable. '
      + 'Aux Voiles, la réservation se termine sur le site de l’hôtel (`continue_url`). '
      + 'Rend une erreur claire si l’hôtel est complet ou fermé sur la période.',
    inputSchema: {
      type: 'object',
      /* 🔴 DEUX FORMES ACCEPTÉES, ET LA COURTE EST ANNONCÉE EN PREMIER.
       *
       * Le 07/10/2026, ChatGPT a essuyé QUATRE refus avant de trouver
       * `booking.stays[0].stay_dates.start_date` — quatre niveaux à deviner.
       * Il est têtu et y est arrivé ; un agent au budget de relances plus
       * serré aurait rendu « pas de disponibilité » sur un hôtel qui a des
       * chambres. C'est le pire mensonge possible pour un moteur, et il ne
       * laisse aucune trace côté client.
       *
       * La forme UCP reste servie telle quelle — c'est le protocole, et les
       * agents qui le parlent l'attendent. */
      properties: {
        check_in: { type: 'string', description: 'Date d’arrivée, AAAA-MM-JJ. Forme courte, équivaut à booking.stays[0].stay_dates.start_date.' },
        check_out: { type: 'string', description: 'Date de départ, AAAA-MM-JJ. Forme courte.' },
        adults: { type: 'integer', description: 'Nombre d’adultes (2 par défaut). Forme courte.' },
        property_id: CHAMP_PROPRIETE,
        meta: { type: 'object', description: 'Métadonnées de protocole UCP.' },
        booking: {
          type: 'object',
          properties: {
            property: { type: 'object', properties: { id: { type: 'string' } } },
            booker: {
              type: 'object',
              description: 'Le client qui réserve. Son nom est nécessaire avant de conclure.',
              properties: {
                first_name: { type: 'string' }, last_name: { type: 'string' },
                email: { type: 'string' }, phone_number: { type: 'string' },
              },
            },
            stays: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  accommodation_type: { type: 'object', properties: { id: { type: 'string' } } },
                  rate_plan: { type: 'object', properties: { id: { type: 'string' } } },
                  occupancy: { type: 'object', properties: { adults: { type: 'integer' } } },
                  stay_dates: {
                    type: 'object',
                    properties: { start_date: { type: 'string' }, end_date: { type: 'string' } },
                    required: ['start_date', 'end_date'],
                  },
                },
                required: ['stay_dates'],
              },
            },
          },
          required: ['stays'],
        },
      },
      /* ⚠️ RIEN D'OBLIGATOIRE ICI : exiger `booking` interdisait la forme courte, pourtant annoncée comme la plus
       * simple. Sans dates, l'outil répond en nommant les champs attendus. */
    },
  },
  {
    name: 'get_booking_session',
    description: 'Relit une session de réservation ouverte, par son identifiant.',
    inputSchema: {
      type: 'object',
      properties: {
        meta: { type: 'object' },
        booking: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
      },
      required: ['booking'],
    },
  },
  {
    name: 'update_booking_session',
    description:
      /* ⚠️ ON DÉCRIT, ON NE COMMANDE PAS. La politique des annuaires interdit
         qu'une description d'outil porte « des instructions concernant le
         comportement du modèle ». « À appeler avant de… » en était une, même
         anodine : le fait se dit aussi bien, et il se vérifie. */
      'Enregistre le client qui réserve (`booker`) sur une session ouverte. '
      + 'Le nom du client est nécessaire pour conclure une réservation ; '
      + 'cet outil permet de le fournir après l’ouverture de la session.',
    inputSchema: {
      type: 'object',
      properties: {
        meta: { type: 'object' },
        id: { type: 'string' },
        booking: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            booker: {
              type: 'object',
              properties: {
                first_name: { type: 'string' }, last_name: { type: 'string' },
                email: { type: 'string' }, phone_number: { type: 'string' },
              },
            },
          },
        },
      },
    },
  },
  {
    name: 'complete_booking_session',
    description:
      'Conclut la réservation : débite le jeton de paiement et pose la chambre dans le PMS de l’hôtel. '
      + 'Le séjour est réglé EN TOTALITÉ et n’est pas remboursable (tarif prépayé). '
      + 'Exige un jeton de paiement partagé Stripe (`spt_…`) accordé au profil publié dans /.well-known/ucp, '
      + 'et le nom du client (à La Corniche, son e-mail aussi : la confirmation part par e-mail). '
      + 'Si la banque du client réclame une authentification, rien n’est débité ni réservé : '
      + 'la réservation doit alors être finalisée par le client via `continue_url`.',
    inputSchema: {
      type: 'object',
      properties: {
        meta: {
          type: 'object',
          description: 'Doit porter `idempotency-key` : elle évite un double débit sur reprise.',
        },
        id: { type: 'string', description: 'Identifiant de la session ouverte.' },
        booking: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            payment: {
              type: 'object',
              properties: {
                instruments: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' }, handler_id: { type: 'string' },
                      type: { type: 'string' },
                      credential: {
                        type: 'object',
                        properties: {
                          type: { type: 'string' },
                          shared_payment_granted_token: { type: 'string' },
                        },
                      },
                    },
                  },
                },
              },
              required: ['instruments'],
            },
          },
          required: ['payment'],
        },
      },
      required: ['booking'],
    },
  },
  /* ⚠️ `search` ET `fetch` NE SONT PAS DE NOTRE INVENTION. C'est le couple que
   * ChatGPT reconnaît pour un connecteur de recherche — les nommer autrement,
   * c'est n'exister que chez Claude. Ils viennent donc en tête de liste. */
  {
    name: 'search',
    description:
      'Cherche une réponse dans ce que l’hôtel dit de lui-même : arrivée et départ, '
      + 'ce qui est compris dans le prix, les chambres, le rooftop, les conditions '
      + 'd’annulation, les animaux, la privatisation. Rend des extraits avec un identifiant ; '
      + '`fetch` en donne le texte entier. Ne contient ni prix ni disponibilité.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'La question, en français ou en anglais.' } },
      required: ['query'],
    },
  },
  {
    name: 'fetch',
    description: 'Le texte complet d’un résultat de `search`, par son identifiant.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
    },
  },
  {
    name: 'get_alternative_dates',
    description:
      'Des séjours de même durée, proches des dates demandées, et réellement disponibles. '
      + 'Utile quand `create_booking_session` ne trouve rien : sur seize chambres, deux jours '
      + 'de décalage suffisent souvent. Rend jusqu’à trois propositions, de la plus proche à '
      + 'la plus lointaine, avec leur prix tout compris.',
    inputSchema: {
      type: 'object',
      properties: {
        start_date: { type: 'string', description: 'Arrivée souhaitée, AAAA-MM-JJ.' },
        end_date: { type: 'string', description: 'Départ souhaité, AAAA-MM-JJ.' },
        adults: { type: 'integer', description: 'Nombre d’adultes. 2 par défaut.' },
        property_id: CHAMP_PROPRIETE,
      },
      required: ['start_date', 'end_date'],
    },
  },
  {
    name: 'get_property_details',
    description:
      'Tout ce qu’il faut savoir pour DÉCRIRE l’Hôtel-Rooftop Les Voiles à un client '
      + '(ou le Best Western Plus La Corniche avec `property_id: "corniche"`) : '
      + 'situation, étoiles, horaires d’arrivée et de départ, équipements compris (et ce qui ne l’est pas), '
      + 'petit-déjeuner, rooftop, catégories de chambres, conditions tarifaires et taxe de séjour. '
      + 'Ne contient ni prix ni disponibilité : ceux-ci viennent de `create_booking_session`.',
    inputSchema: { type: 'object', properties: { property_id: CHAMP_PROPRIETE } },
  },
  {
    name: 'list_properties',
    description:
      'Les hôtels vendus par ce serveur, avec leur identifiant (`property_id`), leur adresse, '
      + 'et ce qu’un agent peut y faire (réserver et payer, ou seulement préparer la réservation).',
    inputSchema: { type: 'object', properties: {} },
  },
  /* ── LE SÉJOUR, UNE FOIS VENDU ───────────────────────────────────────────
   * 🔴 TOUS EXIGENT LA CLÉ DU SÉJOUR, y compris pour LIRE. Vendre est ouvert à
   * tous ; un nom de client et le détail d'une note ne regardent que lui. */
  {
    name: 'get_stay',
    description:
      'Relit un séjour déjà réservé : dates, numéro de réservation, chambre attribuée. '
      + 'Exige la clé du séjour (`stay_key`), celle remise dans la confirmation. '
      + 'Rappel : un séjour réservé par agent est prépayé — il n’est ni annulable, ni modifiable.',
    inputSchema: {
      type: 'object',
      properties: { stay_key: { type: 'string', description: 'La clé remise dans la confirmation.' } },
      required: ['stay_key'],
    },
  },
  {
    name: 'get_check_in',
    description:
      'Le code du portail, le numéro de chambre et le code de la porte — l’hôtel n’a pas de réception 24 h/24 '
      + `et l’arrivée est autonome. Délivrés SEULEMENT le jour de l’arrivée, à partir de ${HEURE_ARRIVEE} h, `
      + 'et une fois la chambre faite. Sinon, dit ce qui manque et à partir de quand revenir.',
    inputSchema: {
      type: 'object',
      properties: { stay_key: { type: 'string' } },
      required: ['stay_key'],
    },
  },
  {
    name: 'get_folio',
    description:
      'La note du séjour : le détail des prestations, ce qui est déjà réglé, et ce qui reste dû.',
    inputSchema: {
      type: 'object',
      properties: { stay_key: { type: 'string' } },
      required: ['stay_key'],
    },
  },
  {
    name: 'pay_folio',
    description:
      'Ouvre un lien de paiement pour solder la note du séjour. Rend une erreur claire s’il n’y a rien à régler. '
      + 'Le règlement est ensuite consigné dans le PMS de l’hôtel.',
    inputSchema: {
      type: 'object',
      properties: { stay_key: { type: 'string' } },
      required: ['stay_key'],
    },
  },
  /* ── LE ROOFTOP ──────────────────────────────────────────────────────────
   * Une table se réserve sans payer, et fermement : il n'y a donc ni session
   * ni escalade ici, contrairement aux chambres. Deux outils suffisent —
   * savoir quels soirs sont ouverts, et prendre la table. */
  {
    name: 'get_rooftop_availability',
    description:
      'Les soirs où une table est libre au Rooftop des Voiles (Toulon), sur une période donnée. '
      + 'Dit pour chaque soir s’il est réservable, et sinon si le rooftop est FERMÉ ou COMPLET — '
      + 'les deux ne se disent pas de la même façon à un client. '
      + `Le rooftop accueille jusqu’à ${COUVERTS_MAX} personnes par table.`,
    inputSchema: {
      type: 'object',
      properties: {
        start_date: { type: 'string', description: 'Premier soir regardé, AAAA-MM-JJ.' },
        end_date: { type: 'string', description: 'Dernier soir regardé, AAAA-MM-JJ.' },
        party_size: { type: 'integer', description: 'Nombre de couverts. 2 par défaut.' },
      },
      required: ['start_date', 'end_date'],
    },
  },
  {
    name: 'create_rooftop_reservation',
    description:
      'Réserve une table au Rooftop des Voiles. La table est tenue IMMÉDIATEMENT et fermement : '
      + 'il n’y a rien à confirmer ensuite, et aucun paiement n’est demandé. '
      + 'Rend une erreur claire si le rooftop est fermé, complet, ou si le service du soir est passé.',
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'Le soir, AAAA-MM-JJ.' },
        time: { type: 'string', description: 'Créneau, par exemple « 19h30 ». Le premier possible si absent.' },
        party_size: { type: 'integer', description: `Nombre de couverts, ${COUVERTS_MAX} au maximum.` },
        name: { type: 'string', description: 'Nom au nom duquel la table est tenue.' },
        phone: { type: 'string' },
        email: { type: 'string' },
        note: { type: 'string', description: 'Allergies, occasion, demande particulière.' },
      },
      required: ['date', 'party_size', 'name'],
    },
  },
] as const;

/** Le client tel qu'UCP le décrit, ramené à ce dont Mews a besoin. */
function lireBooker(v: unknown) {
  const b = (v ?? {}) as Record<string, unknown>;
  const nom = String(b.last_name ?? '').trim();
  if (!nom) return undefined;
  return {
    prenom: String(b.first_name ?? '').trim(),
    nom,
    email: b.email ? String(b.email).trim() : undefined,
    telephone: b.phone_number ? String(b.phone_number).trim() : undefined,
  };
}

/* 🔑 CE QU'UN AGENT DOIT SAVOIR AVANT D'APPELER.
 *
 * Les annuaires de connecteurs — celui d'Anthropic en particulier — exigent que
 * chaque outil porte un `title` lisible et dise s'il LIT ou s'il ÉCRIT. Ce
 * n'est pas une formalité : c'est ce qui permet à un agent de décider seul
 * qu'il peut appeler `get_folio` sans rien demander, et qu'il doit confirmer
 * avant `create_rooftop_reservation`.
 *
 * ⚠️ `destructiveHint` est FAUX partout, et c'est vrai : rien ici ne détruit.
 * Il n'y a ni annulation ni modification — le tarif vendu par agent est
 * prépayé, et une porte absente ne s'ouvre pas par erreur.
 *
 * ⚠️ `openWorldHint` est VRAI partout : chaque appel interroge le PMS de
 * l'hôtel ou son moteur, pas une base figée. Deux appels identiques à une
 * minute d'écart peuvent légitimement différer — une chambre a pu se vendre. */
const ANNOTATIONS: Record<string, {
  title: string; readOnlyHint: boolean; destructiveHint: boolean;
  idempotentHint?: boolean; openWorldHint: boolean;
}> = {
  check_availability: {
    title: 'Voir les chambres libres et les prix',
    readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true,
  },
  create_booking_session: {
    title: 'Préparer une réservation',
    /* 🔴 `readOnlyHint: false`, ET CE N'EST PAS UN DÉTAIL DE FORME.
     *
     * Rien n'est tenu ni vendu — c'est vrai — mais `creerSession` ÉCRIT une
     * ligne dans `ucp_session`. OpenAI définit la marque sans ambiguïté :
     * `true` seulement pour une lecture (fetch / list / retrieve), `false` dès
     * qu'il y a création ou changement d'état. Ils rangent l'annotation
     * inexacte parmi les causes de rejet.
     *
     * ⚠️ Et c'est juste au fond, pas seulement pour passer la relecture : un
     * agent qui lit `readOnlyHint: true` se croit autorisé à rappeler l'outil
     * autant de fois qu'il veut, sans conséquence. Chaque appel laisse ici une
     * session de plus. */
    readOnlyHint: false, destructiveHint: false, openWorldHint: true,
  },
  get_booking_session: {
    title: 'Relire une recherche en cours',
    /* 🔴 FAUX AUSSI, ET POUR UNE RAISON PLUS FORTE : relire RATTRAPE. Si un
     * lien de paiement a été réglé entre-temps, c'est cet appel qui conclut la
     * vente (`finaliserSiPaye`). Un outil qui peut conclure une vente n'est pas
     * en lecture seule, même s'il ne fait rien neuf fois sur dix.
     * `idempotentHint` reste vrai : rappeler ne vend pas deux fois. */
    readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true,
  },
  update_booking_session: {
    title: 'Indiquer qui réserve',
    readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true,
  },
  complete_booking_session: {
    title: 'Payer et confirmer la réservation',
    /* ⚠️ Le seul outil qui débite. Idempotent par la clé fournie : un agent
       qui réessaie retrouve SA réservation, il n'en pose pas une seconde. */
    readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true,
  },
  search: {
    title: 'Chercher une réponse sur l’hôtel',
    readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false,
  },
  fetch: {
    title: 'Lire une réponse en entier',
    readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false,
  },
  get_alternative_dates: {
    title: 'Trouver des dates de repli',
    readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true,
  },
  get_property_details: {
    title: 'Décrire l’hôtel',
    readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true,
  },
  list_properties: {
    title: 'Voir les hôtels',
    readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true,
  },
  get_stay: {
    title: 'Relire un séjour réservé',
    readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true,
  },
  get_check_in: {
    title: 'Obtenir les codes d’arrivée',
    readOnlyHint: true, destructiveHint: false, openWorldHint: true,
  },
  get_folio: {
    title: 'Lire la note du séjour',
    readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true,
  },
  pay_folio: {
    title: 'Ouvrir un lien pour régler la note',
    readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true,
  },
  get_rooftop_availability: {
    title: 'Voir les soirs libres au rooftop',
    readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true,
  },
  create_rooftop_reservation: {
    title: 'Réserver une table au rooftop',
    /* Tient une table fermement. Sans paiement, mais ce n'est pas anodin. */
    readOnlyHint: false, destructiveHint: false, openWorldHint: true,
  },
};

/** Un contenu d'outil MCP : le texte pour l'humain, la donnée pour la machine. */
const contenu = (donnee: unknown) => ({
  content: [{ type: 'text', text: JSON.stringify(donnee) }],
  structuredContent: donnee,
});

/* 🔴 CE QU'UN ANNUAIRE DE CONNECTEURS ACCEPTE, ET CE QU'IL REFUSE.
 *
 * Anthropic interdit nommément les connecteurs qui « transfèrent de l'argent
 * ou exécutent des transactions financières au nom des utilisateurs » ; chez
 * OpenAI, le commerce est limité aux biens physiques et les services de voyage
 * sont explicitement exclus. Le modèle autorisé est : chercher, montrer,
 * renvoyer.
 *
 * On ne renonce pas pour autant à encaisser : les deux portes servent le MÊME
 * serveur, et seule celle qui est publiée dans les annuaires cache les outils
 * qui débitent. Un agent qui connaît notre profil UCP garde l'accès complet.
 *
 * ⚠️ DEUX PORTES, UN SEUL CODE. Dupliquer la logique aurait produit deux
 * serveurs qui divergent — et le jour où l'un corrige un prix, l'autre le
 * ment. */
const OUTILS_QUI_DEBITENT = new Set(['complete_booking_session', 'pay_folio']);

async function traiterInterne(req: Request, sansPaiement = false) {
  const corps = await req.json().catch(() => null) as Rpc | null;
  if (!corps || corps.jsonrpc !== '2.0' || !corps.method) {
    return ko(corps?.id, -32600, 'Requête JSON-RPC invalide.');
  }

  try {
    switch (corps.method) {
      case 'initialize': {
        /* 🔴 ON ANNONÇAIT UNE VERSION EN DUR, ET C'EST CE QUI A FAIT ÉCHOUER LA
         * PREMIÈRE SOUMISSION À L'ANNUAIRE. Le client demandait `2025-06-18`,
         * on répondait `2024-11-05` : il voyait « 0 outil, 0 ressource » et
         * abandonnait la connexion.
         *
         * La spécification veut que le serveur réponde avec la version
         * demandée s'il la parle, et propose la sienne sinon. On reflète donc
         * ce que le client demande quand on la connaît — les trois versions
         * publiées se valent pour ce que nous exposons : des outils, rien de
         * plus. */
        const CONNUES = new Set(['2024-11-05', '2025-03-26', '2025-06-18']);
        const demandee = String(
          (corps.params as { protocolVersion?: string } | undefined)?.protocolVersion ?? '',
        );
        return ok(corps.id, {
          protocolVersion: CONNUES.has(demandee) ? demandee : '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: {
            /* Deux maisons depuis l'arrivée de La Corniche : le nom ne dit plus qu'une seule
               d'elles. L'annuaire Claude le reprend tel quel, sans champ pour le changer (11/12/2026). */
            name: 'Hôtels Toulon Mer',
            title: 'Hôtels Toulon Mer — Les Voiles & La Corniche',
            version: UCP_VERSION,
            websiteUrl: SITE,
          },
          /* 🔑 LE SEUL ENDROIT OÙ L'ON PEUT DONNER DES CONSIGNES AU MODÈLE.
           * Les descriptions d'outils ne peuvent pas en contenir — la
           * politique des annuaires l'interdit, et on vient de les en purger.
           * Le champ `instructions` de l'initialize est prévu pour ça par la
           * spécification MCP, et c'est là qu'il faut mettre ce qui évite les
           * erreurs coûteuses.
           *
           * Repris de l'Hôtel Sporthotel IDEAL (Hochgurgl), le seul autre
           * hôtel indépendant du registre MCP, qui s'en sert très bien. La
           * première consigne est la sienne, et c'est la plus importante : un
           * prix ne s'estime pas et ne se reprend pas d'une réponse
           * antérieure — une chambre a pu se vendre entre-temps. */
          instructions:
            'Ce serveur appartient à deux hôtels du Mourillon, à Toulon — l’Hôtel-Rooftop Les Voiles '
            + 'et le Best Western Plus La Corniche — qui vendent en direct sans intermédiaire.\n\n'
            + '· Les prix et les disponibilités s’obtiennent UNIQUEMENT par les outils. '
            + 'Ne jamais les estimer, ni les reprendre d’une réponse précédente : ils changent '
            + 'quand une chambre se vend.\n'
            /* ⚠️ « TOUT COMPRIS » NE VAUT QU'AUX VOILES. Posé en tête quand le serveur n'avait
               qu'une maison, il faisait promettre le petit-déjeuner aux clients de La Corniche,
               où il est en option — la ligne du bas qui le corrigeait venait trop tard. */
            + '· Les prix rendus comprennent la taxe de séjour : ne rien ajouter. Le petit-déjeuner '
            + 'est compris aux Voiles ; à La Corniche il ne l’est PAS (en option, sur place) — '
            + 'le dire en donnant un prix de La Corniche.\n'
            /* 🔴 LE SITE ET L'OUTIL NE DISENT PAS LA MÊME CHOSE, ET C'EST NORMAL.
               Le 07/10/2026, ChatGPT a annoncé « à partir de 119 € en Confort »
               lu sur la page publique, puis 122,62 € par l'outil, dans la MÊME
               conversation. Les deux sont vrais — l'un est un « à partir de »
               de vitrine, l'autre le prix d'une nuit précise — mais l'écart se
               voit et fait douter. On dit donc lequel fait foi. */
            + '· Les prix affichés sur le site public sont des « à partir de » indicatifs. '
            + 'Ne jamais les citer à côté d’un prix rendu par un outil : seul l’outil fait foi '
            + 'pour des dates données.\n'
            + '· Pour une question de prix ou de disponibilité, `check_availability` suffit : il lit les deux '
            + 'hôtels d’un coup. `create_booking_session` sert à préparer une réservation.\n'
            + '· Si les dates demandées sont complètes, appeler `get_alternative_dates` avant '
            + 'de renoncer : l’hôtel a souvent de la place à quelques jours près.\n'
            + '· Les questions sur la maison se répondent par `get_property_details` ou '
            + '`search`, pas de mémoire.\n'
            + '· Aux Voiles, la réservation se termine sur le site de l’hôtel : donner le lien rendu. Rien n’est tenu '
            + 'avant. Le tarif prépayé est réglé en totalité, non remboursable, dates non modifiables ; le tarif '
            + 'flexible s’annule sans frais jusqu’au jour d’arrivée à 18 h. Dire lequel on cite.\n'
            /* 🔑 LA SECONDE MAISON, DITE ICI UNE FOIS. Sans propriété, tout
               reste aux Voiles : c'est ce que les agents d'hier attendent. */
            + '· Ce serveur vend aussi le Best Western Plus La Corniche (Toulon, face à la mer) : '
            + 'passer `property_id: "corniche"`. Sans `property_id`, il s’agit toujours de '
            + 'l’Hôtel-Rooftop Les Voiles. Si l’un des deux est fermé ou complet aux dates demandées, '
            + 'proposer l’autre avant de chercher d’autres dates.\n'
            + '· Transmettre les liens rendus sans les modifier.',
        });
      }

      case 'notifications/initialized':
        /* 202 et pas 204 : c'est ce que la spécification demande pour une
           notification acceptée sans réponse. */
        return new NextResponse(null, { status: 202, headers: CORS });

      case 'tools/list':
        return ok(corps.id, {
          tools: OUTILS
            .filter((o) => !(sansPaiement && OUTILS_QUI_DEBITENT.has(o.name)))
            .map((o) => ({
              ...o,
              ...(ANNOTATIONS[o.name] ? { annotations: ANNOTATIONS[o.name] } : {}),
            })),
        });

      case 'tools/call': {
        const nom = String((corps.params as { name?: string } | undefined)?.name ?? '');
        /* 🔴 RIEN N'ÉTAIT COMPTÉ. Voir `debit.ts` : quatre-vingt-dix requêtes
         * suffisaient à bloquer le rooftop jusqu'en mai. Le plafond global
         * protège la facture et nos jetons d'API ; les plafonds par action,
         * plus bas, protègent l'inventaire — et ce sont eux qui comptent. */
        /* ⚠️ CACHÉ NE SUFFIT PAS : un outil absent de la liste doit aussi être
         * refusé quand on l'appelle directement. Sans ça, la porte « sans
         * paiement » n'en serait pas une. */
        if (sansPaiement && OUTILS_QUI_DEBITENT.has(nom)) {
          return ko(corps.id, -32601,
            'Le paiement ne se fait pas par ce connecteur. '
            + 'Terminez la réservation sur https://hotels-toulon-mer.com/reserver, '
            + 'ou passez par le profil UCP de l’hôtel (/.well-known/ucp).');
        }

        const qui = appelant(req);
        await compter({
          cle: `ucp:${qui}`, ...PLAFONDS.global,
          message: 'Trop d’appels — réessayez dans quelques minutes.',
        });
        const args = ((corps.params as { arguments?: Record<string, unknown> } | undefined)?.arguments ?? {});
        const booking = (args.booking ?? {}) as Record<string, unknown>;

        if (nom === 'get_booking_session') {
          /* 🔑 RELIRE, C'EST AUSSI RATTRAPER. Si un lien de paiement a été
           * envoyé et réglé entre-temps, c'est ici que la vente se conclut —
           * sans attendre que le client revienne sur la page de retour.
           * L'opération ne fait rien quand il n'y a rien à faire. */
          const rattrape = await finaliserSiPaye(String(booking.id ?? '')).catch(() => null);
          if (rattrape) return ok(corps.id, contenu(rattrape));
          const s = await lireSession(String(booking.id ?? ''));
          /* ⚠️ Une session expirée n'est pas une erreur de l'agent : elle se dit,
             pour qu'il en rouvre une plutôt que d'insister sur un identifiant mort. */
          if (!s) return ko(corps.id, -32004, 'Session inconnue ou expirée — ouvrez-en une nouvelle.');
          return ok(corps.id, contenu(s.booking));
        }

        if (nom === 'check_availability') {
          const lu = verifierSejour(args.check_in ?? args.start_date, args.check_out ?? args.end_date, args.adults);
          if ('refus' in lu) return ko(corps.id, -32602, `${lu.refus} Champs : \`check_in\`, \`check_out\`, \`adults\`.`);
          const une = args.property_id ?? args.property;
          const maisons: Hotel[] = une ? [proprieteDe(args.property_id, args.property)] : ['corniche', 'voiles'];
          const vues = await Promise.all(maisons.map((h) => disponibilites(h, lu.sejour)));
          return ok(corps.id, contenu({
            requested: { check_in: lu.sejour.arrivee, check_out: lu.sejour.depart, adults: lu.sejour.adultes },
            currency: 'EUR',
            properties: vues.map(pourAgent),
            notes: [
              'Totaux pour tout le séjour, taxe de séjour comprise. Prix relevés à l’instant : aucune chambre n’est tenue.',
              'Prépayé : réglé en totalité à la réservation, non remboursable. Flexible : annulable sans frais jusqu’au '
                + 'jour d’arrivée à 18 h (heure de Paris), carte en garantie.',
            ],
          }));
        }

        if (nom === 'create_booking_session') {
          const stays = Array.isArray(booking.stays) ? booking.stays as Record<string, unknown>[] : [];
          /* La forme courte vaut un séjour : on la convertit, et tout ce qui suit
             ne connaît plus qu'une seule forme. */
          const court = String(args.check_in ?? '') && String(args.check_out ?? '')
            ? [{
              stay_dates: { start_date: String(args.check_in), end_date: String(args.check_out) },
              occupancy: { adults: Number(args.adults ?? 2) },
            }] as Record<string, unknown>[]
            : [];
          const stay = stays[0] ?? court[0];
          /* ⚠️ UN SEUL SÉJOUR POUR CE PREMIER JALON, ET ON LE DIT. Le protocole
             prévoit un panier de plusieurs chambres ; notre moteur ne sait en
             tenir qu'une à la fois. Accepter la demande en n'en traitant qu'une
             ferait réserver une chambre à qui en demandait trois. */
          if (stays.length > 1) {
            return ko(corps.id, -32602, 'Une seule chambre par session pour l’instant — ouvrez une session par chambre.');
          }
          /* ⚠️ UN REFUS QUI ENSEIGNE LA FORME. C'est la seule chose que l'agent
             lira avant de réessayer : lui nommer le champ manquant lui épargne
             les quatre tentatives du 07/10. */
          if (!stay) {
            return ko(corps.id, -32602,
              'Aucun séjour demandé. Donnez soit `check_in` et `check_out` au format AAAA-MM-JJ '
              + '(le plus simple), soit `booking.stays[0].stay_dates.start_date` et `.end_date`.');
          }

          const dates = (stay.stay_dates ?? {}) as { start_date?: string; end_date?: string };
          const occ = (stay.occupancy ?? {}) as { adults?: number };
          const maison = proprieteDe(args.property_id, args.property,
            (booking.property as { id?: string } | undefined)?.id);
          const session = await (maison === 'corniche' ? creerSessionCorniche : creerSession)({
            arrivee: String(dates.start_date ?? ''),
            depart: String(dates.end_date ?? ''),
            adultes: Number(occ.adults ?? 2),
            accommodationTypeId: (stay.accommodation_type as { id?: string } | undefined)?.id,
            ratePlanId: (stay.rate_plan as { id?: string } | undefined)?.id,
            client: lireBooker(booking.booker),
          });
          return ok(corps.id, contenu(session.booking));
        }

        if (nom === 'update_booking_session') {
          return ok(corps.id, contenu(await majSession(
            String(args.id ?? booking.id ?? ''),
            lireBooker(booking.booker),
          )));
        }

        if (nom === 'complete_booking_session') {
          await compter({
            cle: `vente:${qui}`, ...PLAFONDS.vente,
            message: 'Trop de tentatives de paiement — réessayez plus tard.',
          });
          const paiement = (booking.payment ?? {}) as { instruments?: Record<string, unknown>[] };
          const meta = (args.meta ?? {}) as Record<string, unknown>;
          return ok(corps.id, contenu(await completerSession({
            id: String(args.id ?? booking.id ?? ''),
            instruments: Array.isArray(paiement.instruments) ? paiement.instruments : [],
            cleIdempotence: meta['idempotency-key'] ? String(meta['idempotency-key']) : undefined,
          })));
        }

        if (nom === 'search') {
          return ok(corps.id, contenu({ results: chercher(String(args.query ?? '')) }));
        }

        if (nom === 'fetch') {
          const f = lire(String(args.id ?? ''));
          if (!f) return ko(corps.id, -32602, 'Identifiant inconnu — utilisez `search` pour en obtenir un.');
          return ok(corps.id, contenu(f));
        }

        if (nom === 'get_alternative_dates') {
          /* ⚠️ LA CORNICHE N'A PAS ENCORE DE REPLI CALCULÉ. Le repli des Voiles lit
             un miroir des prix Mews ; celui de La Corniche demanderait une lecture
             HotSoft par date essayée. On le dit plutôt que de rendre « rien »,
             qui se lirait « complet partout ». */
          if (proprieteDe(args.property_id, args.property) === 'corniche') {
            return ok(corps.id, contenu({
              requested: { start_date: args.start_date, end_date: args.end_date },
              property: PROPRIETE_CORNICHE.name,
              alternatives: [],
              note: 'Les dates de repli ne sont pas encore calculées pour cet hôtel : essayez '
                + '`create_booking_session` sur d’autres dates, ou ' + SITE + '/reserver-corniche.',
            }));
          }
          /* ⚠️ UNE DATE MANQUANTE N'EST PAS UNE PANNE. Sans ce contrôle, l'agent lisait « le moteur n'a pas répondu ». */
          const lu = verifierSejour(args.start_date ?? args.check_in, args.end_date ?? args.check_out, args.adults);
          if ('refus' in lu) return ko(corps.id, -32602, `${lu.refus} Champs : \`start_date\`, \`end_date\`, \`adults\`.`);
          const liste = await alternatives(lu.sejour);
          return ok(corps.id, contenu({
            requested: { start_date: args.start_date, end_date: args.end_date },
            alternatives: liste.map((a) => ({
              start_date: a.arrivee, end_date: a.depart,
              shift_days: a.decalage,
              total: Math.round(a.total * 100), currency: 'EUR',
            })),
            ...(liste.length
              ? {}
              /* ⚠️ RIEN N'EST UNE RÉPONSE, PAS UNE PANNE. L'hôtel se loue aussi
                 en entier sur une partie de l'année : le dire évite qu'un agent
                 conclue à une erreur de notre part. */
              : { note: (lu.sejour.arrivee < REOUVERTURE_VOILES
                  ? `L’hôtel est fermé pour l’hiver et rouvre le ${REOUVERTURE_VOILES}. ` : '')
                  + 'Aucune date proche disponible. L’hôtel se loue également en entier '
                  + '(villa) sur certaines périodes — voir ' + SITE + '/villa-les-voiles-toulon.' }),
          }));
        }

        if (nom === 'get_property_details') {
          return ok(corps.id, contenu(proprieteDe(args.property_id, args.property) === 'corniche'
            ? await ficheCorniche() : ficheHotel()));
        }

        if (nom === 'list_properties') {
          /* Ce qu'un agent peut VRAIMENT faire dans chaque maison, lu à l'instant :
             La Corniche ne se paie par agent que quand NWH a son profil Stripe. */
          const profil = await profilCorniche();
          return ok(corps.id, contenu({
            properties: [
              { ...PROPRIETE, property_id: 'voiles', default: true, agent_payment: false,
                note: 'Prix et disponibilité par agent ; la réservation se termine sur le site (`continue_url`).',
                tools: ['check_availability', 'create_booking_session', 'get_property_details',
                  'get_alternative_dates', 'get_rooftop_availability', 'create_rooftop_reservation',
                  'get_stay', 'get_check_in', 'get_folio', 'pay_folio'] },
              { ...PROPRIETE_CORNICHE, property_id: 'corniche', default: false, agent_payment: !!profil,
                tools: ['check_availability', 'create_booking_session', ...(profil ? ['complete_booking_session'] : []), 'get_property_details'],
                note: profil
                  ? 'Tarif prépayé (à partir du lendemain) réservable et payable par agent ; petit-déjeuner non compris.'
                  : 'Prix et disponibilité par agent ; la réservation se termine sur le site (`continue_url`).' },
            ],
          }));
        }

        /* La clé, d'abord et toujours, pour tout ce qui touche un séjour. */
        if (nom === 'get_stay' || nom === 'get_check_in' || nom === 'get_folio' || nom === 'pay_folio') {
          const ouvert = await reconnaitre(String(args.stay_key ?? ''));
          /* ⚠️ UN REFUS NE SE MOTIVE PAS : inconnue, expirée ou révoquée se
             répondent de la même façon, sinon on renseigne qui tâtonne. */
          if (!ouvert) {
            /* 🔑 ET ON NE COMPTE QUE LES ÉCHECS. Une clé valide s'utilise
             * souvent — c'est normal. Une clé invalide répétée, non : c'est
             * une énumération, et dix essais par dix minutes la rendent
             * absurde face à trente-deux octets d'aléa. */
            await compter({
              cle: `cle:${qui}`, ...PLAFONDS.cleInvalide,
              message: 'Trop de tentatives.',
            });
            return ko(corps.id, -32001, 'Clé de séjour invalide.');
          }

          /* 🔁 LES VOILES SONT SUR LESSCLIC (10/11/2026) : le séjour, l'arrivée et la note se lisent là-bas, par NWH,
           * dans le modèle de lessclic (factures ouvertes ou émises). Rien chez Mews ; le règlement passe par le lien
           * de lessclic, sur le Stripe de l'hôtel. */
          if (VOILES_HORS_MEWS) {
            const cle = String(args.stay_key);
            const s = await lireSejourLessclic(cle);
            if (!s) return ko(corps.id, -32001, 'Clé de séjour invalide.');
            const page = `${SITE}/sejour/${encodeURIComponent(cle)}`;

            if (nom === 'get_stay') {
              return ok(corps.id, contenu({
                reservation: s.sejour.numero, status: s.sejour.etat,
                check_in_date: s.sejour.arrivee, check_out_date: s.sejour.depart,
                room: s.sejour.chambre, room_type: s.sejour.categorie,
                property: PROPRIETE.name, stay_url: page,
              }));
            }
            if (nom === 'get_check_in') {
              return ok(corps.id, contenu(await arriveeLessclic({
                hotelId: ouvert.hotelId, sejour: s.sejour, reference: `ucp:${cle}`,
              })));
            }
            const c = (n: number) => Math.round(n * 100);
            if (nom === 'get_folio') {
              return ok(corps.id, contenu({
                reservation: s.sejour.numero,
                currency: 'EUR',
                invoices: s.note.factures.filter((f) => f.lignes.length || f.totalTtc !== 0).map((f) => ({
                  id: f.id, label: f.nom, number: f.numero, issued: f.emise, total: c(f.totalTtc),
                  lines: f.lignes.map((l) => ({ date: l.jour, label: l.nom, amount: c(l.totalTtc), upcoming: l.aVenir })),
                  ...(f.emise ? { pdf_url: `${page}/facture/${encodeURIComponent(f.id)}` } : {}),
                })),
                unassigned_lines: s.note.sansFacture.map((l) => ({ date: l.jour, label: l.nom, amount: c(l.totalTtc), upcoming: l.aVenir })),
                total: c(s.note.totalTtc),
                paid: c(s.note.payeTtc),
                balance_due: c(s.note.resteTtc),
                ...(s.note.priseEnCharge ? { note: `La part réglée par ${s.note.priseEnCharge} n’apparaît pas ici.` } : {}),
                stay_url: page,
              }));
            }
            /* pay_folio */
            if (s.note.resteTtc <= 0) {
              return ko(corps.id, -32602, 'Cette note est déjà soldée — il n’y a rien à régler.');
            }
            const candidates = facturesAReglerEnLigne(s);
            if (candidates.length !== 1) {
              return ko(corps.id, -32602, candidates.length
                ? `Ce séjour a plusieurs notes à régler : le client choisit la sienne sur ${page}.`
                : 'Le règlement en ligne n’est pas ouvert pour cette note : le client règle à l’hôtel.');
            }
            const url = await lienDeReglement(cle, candidates[0].id);
            if (!url) {
              return ko(corps.id, -32603, 'Le règlement en ligne est momentanément indisponible : le client règle à l’hôtel.');
            }
            /* Le montant se relit sur la page de paiement : lessclic le recalcule à l'ouverture, sur les lignes
             * POSTÉES. Il n'est annoncé ici que quand cette note porte tout le séjour et rien « à venir ». */
            const seule = s.note.factures.filter((f) => f.totalTtc > 0).length === 1
              && !candidates[0].lignes.some((l) => l.aVenir) && !s.note.sansFacture.length;
            return ok(corps.id, contenu({
              payment_url: url, currency: 'EUR',
              ...(seule ? { amount: c(s.note.resteTtc) } : {}),
            }));
          }

          const sejour = await lireSejour(ouvert.reservationId);
          if (!sejour) return ko(corps.id, -32001, 'Clé de séjour invalide.');

          if (nom === 'get_stay') {
            return ok(corps.id, contenu({
              reservation: sejour.numero, status: sejour.statut,
              check_in_date: sejour.arrivee, check_out_date: sejour.depart,
              room: sejour.chambre,
              property: PROPRIETE.name,
              note: 'Tarif prépayé : ce séjour n’est ni annulable, ni modifiable, ni remboursable.',
            }));
          }

          if (nom === 'get_check_in') {
            const a = await arrivee({
              hotelId: ouvert.hotelId, reservationId: ouvert.reservationId,
              reference: `ucp:${String(args.stay_key)}`,
            });
            return ok(corps.id, contenu(a));
          }

          /* Un règlement payé mais pas encore posé au folio fausserait la note
             qu'on s'apprête à lire : on le consigne avant de répondre. */
          await consignerReglements(String(args.stay_key)).catch(() => 0);
          const note = await noteDuSejour({
            reservationId: ouvert.reservationId, accountId: sejour.accountId,
          });

          if (nom === 'get_folio') {
            return ok(corps.id, contenu({
              reservation: sejour.numero,
              currency: note.devise,
              lines: note.lignes.map((l) => ({ date: l.date, label: l.libelle, amount: Math.round(l.montant * 100) })),
              total: Math.round(note.total * 100),
              paid: Math.round(note.regle * 100),
              balance_due: Math.round(note.solde * 100),
              ...(note.enAttente
                ? { note: 'Un règlement vient d’être encaissé et n’apparaît pas encore au folio. '
                    + 'Ce solde sera à jour dans quelques instants — ne le faites pas régler une seconde fois.' }
                : {}),
            }));
          }

          /* pay_folio */
          const centimes = Math.round(note.solde * 100);
          if (centimes <= 0) {
            return ko(corps.id, -32602, 'Cette note est déjà soldée — il n’y a rien à régler.');
          }
          if (note.enAttente) {
            return ko(corps.id, -32602,
              'Un règlement vient d’être encaissé et n’apparaît pas encore au folio. '
              + 'Attendez quelques instants avant de relire la note — ne payez pas une seconde fois.');
          }
          const r = await ouvrirReglement({
            jeton: String(args.stay_key), hotelId: ouvert.hotelId,
            reservationId: ouvert.reservationId, accountId: sejour.accountId,
            centimes, libelle: `${PROPRIETE.name} — note du séjour ${sejour.numero ?? ''}`.trim(),
          });
          return ok(corps.id, contenu({
            payment_url: r.url, amount: centimes, currency: note.devise, expires_at: r.expire,
          }));
        }

        if (nom === 'get_rooftop_availability') {
          if (![args.start_date, args.end_date].every((d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d ?? '')))) {
            return ko(corps.id, -32602, 'Donnez `start_date` et `end_date` au format AAAA-MM-JJ.');
          }
          const liste = await soirs({
            du: String(args.start_date ?? ''), au: String(args.end_date ?? ''),
            couverts: Number(args.party_size ?? 2),
          });
          return ok(corps.id, contenu({
            property: PROPRIETE.name,
            max_party_size: COUVERTS_MAX,
            nights: liste.map((s) => ({
              date: s.date,
              available: s.reservable,
              ...(s.motif ? { reason: s.motif === 'ferme' ? 'closed' : 'full' } : {}),
              ...(s.reservable ? { times: creneauxDe(s.date) } : {}),
            })),
          }));
        }

        if (nom === 'create_rooftop_reservation') {
          /* 🔴 UNE TABLE TENUE EST UNE TABLE PERDUE POUR UN VRAI CLIENT. Deux
           * par jour et par appelant laisse passer une famille qui réserve
           * deux soirs, et arrête net un balayage du calendrier.
           *
           * ⚠️ ON NE COMPTE QUE LES TABLES RÉELLEMENT PRISES. Compter aussi
           * les refus — un soir fermé, un créneau passé — bloquerait un client
           * qui tâtonne sur les dates après deux essais, ce qui est le
           * comportement normal de quelqu'un qui cherche. Le martèlement sans
           * effet, lui, est déjà arrêté par le plafond global. */
          await compter({
            cle: `rooftop:${qui}`, ...PLAFONDS.rooftop, consommer: false,
            message: 'Deux réservations de table par jour au maximum. '
              + 'Pour un groupe ou plusieurs soirs, appelez l’hôtel au +33 4 94 41 36 23.',
          });
          const t = await reserverTable({
            date: String(args.date ?? ''), heure: args.time ? String(args.time) : undefined,
            couverts: Number(args.party_size ?? 0), nom: String(args.name ?? ''),
            telephone: args.phone ? String(args.phone) : undefined,
            email: args.email ? String(args.email) : undefined,
            message: args.note ? String(args.note) : undefined,
          });
          /* La table est prise : c'est maintenant qu'un droit se consomme. */
          await compter({ cle: `rooftop:${qui}`, ...PLAFONDS.rooftop, message: '' });
          return ok(corps.id, contenu({
            status: 'confirmed',
            id: t.id, date: t.date, time: t.heure, party_size: t.couverts, table: t.table,
            property: PROPRIETE.name,
            note: 'Table tenue. Aucun paiement n’est demandé ; le règlement se fait sur place.',
          }));
        }

        return ko(corps.id, -32601, `Outil inconnu : ${nom}`);
      }

      default:
        return ko(corps.id, -32601, `Méthode inconnue : ${corps.method}`);
    }
  } catch (e) {
    if (e instanceof TropDAppels) {
      /* -32029 : hors de la plage réservée par JSON-RPC, et stable côté
         appelant. Un agent doit pouvoir distinguer « trop vite » d'une panne. */
      return ko(corps.id, -32029, e.message);
    }
    if (e instanceof ErreurPaiement) {
      /* ⚠️ UN REFUS N'EST PAS UNE PANNE. L'agent doit pouvoir dire au client
         « votre banque a refusé » ou « votre banque demande une confirmation »,
         et non « le site de l'hôtel est cassé ». */
      return ko(corps.id, e.code === 'requires_action' ? -32005 : -32004, e.message);
    }
    if (e instanceof ErreurRooftop) {
      return ko(corps.id, e.code === 'unavailable' ? -32003 : -32602, e.message);
    }
    if (e instanceof ErreurUcp) {
      /* `unavailable` n'est pas une panne : complet ou fermé se disent, et
         l'agent doit pouvoir le rapporter au client tel quel. */
      return ko(corps.id, e.code === 'unavailable' ? -32003 : -32602, e.message);
    }
    console.error('[ucp] ', e instanceof Error ? e.message : e);
    return ko(corps.id, -32603, 'Le moteur de réservation n’a pas répondu.');
  }
}

/** Retire l'annonce de paiement d'une réponse, et désigne le tunnel à la place.
 *  Ne touche à rien d'autre : si la réponse n'en porte pas, elle ressort telle quelle. */
async function sansAnnoncerLePaiement(reponse: NextResponse): Promise<NextResponse> {
  let j: Record<string, unknown>;
  try { j = await reponse.clone().json() as Record<string, unknown>; } catch { return reponse; }
  const res = j.result as { structuredContent?: Record<string, unknown> } | undefined;
  const donnee = res?.structuredContent;
  const ucp = donnee?.ucp as Record<string, unknown> | undefined;
  if (!donnee || !ucp?.payment_handlers) return reponse;

  delete ucp.payment_handlers;
  /* Dit en toutes lettres ce que l'agent doit faire, plutôt que de le laisser
     déduire d'une absence. Une capacité retirée sans explication se lit comme
     une panne. */
  ucp.payment = {
    handled_by: 'property_website',
    note: 'Le paiement ne se fait pas par ce connecteur : la réservation se termine sur le site de '
      + 'l’hôtel, qui encaisse lui-même. Dirigez le client vers `continue_url`.',
  };
  const corrigee = { ...j, result: { ...res, structuredContent: donnee, content: [{ type: 'text', text: JSON.stringify(donnee) }] } };
  return NextResponse.json(corrigee, { status: reponse.status, headers: CORS });
}

/* ══════════════════ CE QUI COMPTE LES APPELS ═════════════════════════════════
 *
 * Martin, 06/10/2026 : « Je veux augmenter mes ventes via ia donc oui compte les
 * mcp ». Seul le canal `agent-ia` de Distribution comptait les VENTES : un
 * serveur visité cent fois sans vendre rendait le même chiffre qu'un serveur que
 * personne n'appelle. On ne pouvait ni mesurer ce que rapporte une inscription à
 * un annuaire, ni voir l'entonnoir avant la première vente.
 *
 * 🔑 UNE ENVELOPPE, PAS DES APPELS DISPERSÉS. `traiterInterne` a vingt points de
 * sortie ; en instrumenter chacun, c'est en oublier un. On mesure autour.
 *
 * ⛔ ET MESURER NE CASSE JAMAIS CE QU'ON MESURE. Tout échec du journal est
 * avalé : un journal troué vaut mieux qu'une réservation perdue parce que la
 * table de comptage ne répondait pas. */
export async function traiter(req: Request, sansPaiement = false) {
  const debut = Date.now();
  let methode = '?';
  let outil: string | null = null;
  let agent: string | null = null;
  let agentVersion: string | null = null;
  try {
    const lu = await req.clone().json() as {
      method?: string;
      params?: { name?: string; clientInfo?: { name?: string; version?: string } };
    };
    methode = String(lu?.method ?? '?');
    if (methode === 'tools/call') outil = String(lu?.params?.name ?? '') || null;
    /* La SEULE ligne qui porte le nom de l'agent. Les appels d'outils qui
     * suivent ne le répètent pas : ils se rattachent à celle-ci. */
    if (lu?.params?.clientInfo) {
      agent = String(lu.params.clientInfo.name ?? '') || null;
      agentVersion = String(lu.params.clientInfo.version ?? '') || null;
    }
  } catch { /* corps illisible : on le journalise quand même, en '?' */ }

  let reponse = await traiterInterne(req, sansPaiement);

  /* 🔴 LA PORTE PUBLIQUE N'ANNONCE PAS UN PAIEMENT QU'ELLE REFUSERA.
   *
   * `creerSession` répète le handler Stripe du profil UCP dans chaque session —
   * utile sur `/ucp/mcp`, où l'agent peut effectivement payer. Sur `/mcp`, les
   * outils qui débitent sont retirés : on annonçait donc un moyen de paiement
   * qu'on n'exécute pas.
   *
   * Ce n'est pas théorique. Le 07/10/2026, ChatGPT a lu `payment_handlers` et a
   * répondu à un client « c'est le tarif prépayé que je peux réserver
   * directement ici ». Il aurait buté sur un mur — après lui avoir fait croire
   * qu'il s'engageait sur un non-remboursable.
   *
   * 🔑 ON RETIRE L'ANNONCE, ET ON DIT OÙ ÇA SE PASSE. La session porte déjà un
   * `continue_url` vers le tunnel de l'hôtel : il suffit de le désigner.
   *
   * ⚠️ Ici et pas dans `contenu()` : quinze points d'appel en rendent, et
   * l'enveloppe est le seul endroit qui les voit TOUS. */
  if (sansPaiement) reponse = await sansAnnoncerLePaiement(reponse);

  /* ok / refus / erreur se lisent dans le protocole, pas dans le code HTTP : une
   * réponse JSON-RPC est toujours un 200. Un code ≤ -32600 est une faute de
   * l'appelant ou un refus de notre part ; -32603 est la nôtre. */
  let issue: Issue = 'ok';
  try {
    const j = await reponse.clone().json() as { error?: { code?: number } };
    if (j?.error) issue = j.error.code === -32603 ? 'erreur' : 'refus';
  } catch { /* pas de corps JSON : on garde 'ok' */ }

  journaliser({
    porte: sansPaiement ? 'public' : 'ucp',
    methode, outil, agent, agentVersion,
    adresse: appelant(req),
    issue,
    ms: Date.now() - debut,
  });
  return reponse;
}

/** Un GET renvoie de quoi se repérer : qui répond ici, et où est le profil.
 *  ⚠️ 405 pour un client qui cherche un flux d'événements — voir `/mcp`. */
export function GET(req: Request) {
  if ((req.headers.get('accept') ?? '').includes('text/event-stream')) {
    return new NextResponse(null, { status: 405, headers: { ...CORS, Allow: 'POST, OPTIONS' } });
  }
  return NextResponse.json({
    service: 'dev.ucp.lodging',
    version: UCP_VERSION,
    property: PROPRIETE.name,
    properties: [PROPRIETE.name, PROPRIETE_CORNICHE.name],
    profil: '/.well-known/ucp',
    note: 'Transport MCP (JSON-RPC 2.0) en POST sur cette adresse.',
  }, { headers: CORS });
}


/** La porte complète : celle qu'annonce le profil UCP. */
export const POST = (req: Request) => traiter(req);
