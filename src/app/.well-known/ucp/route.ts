// LE PROFIL UCP — la porte par laquelle un agent découvre qu'on sait lui parler.
//
// 🔑 SANS CE FICHIER, RIEN N'EXISTE. Le Universal Commerce Protocol commence par
// une découverte : un agent lit `/.well-known/ucp`, y trouve les services, les
// capacités et l'adresse où appeler. Un endpoint MCP sans profil est un numéro
// de téléphone que personne n'a.
//
// ⚠️ ON N'ANNONCE QUE CE QU'ON SERT VRAIMENT. Déclarer une capacité qu'on ne
// sait pas tenir est pire que se taire : l'agent appelle, échoue, et l'hôtel
// passe pour cassé dans un classement qu'on ne verra jamais. Ce fichier
// n'annonçait donc aucun `payment_handlers` tant que nous ne savions pas
// encaisser depuis un agent — ce n'est plus le cas depuis le 28/09/2026, et le
// handler publié ci-dessous est réellement servi par `/ucp/mcp`.

import { NextResponse } from 'next/server';
import { SITE_URL } from '@/lib/site';
import { HANDLER, HANDLER_ID, PROPRIETE, UCP_CANAL, UCP_VERSION } from '@/lib/ucp/lodging';
import { moteurVoilesServeur } from '@/lib/moteurVoilesServeur';
import { HANDLER_ID_CORNICHE, handlerCorniche, profilCorniche, PROPRIETE_CORNICHE } from '@/lib/ucp/corniche';

export const dynamic = 'force-dynamic';

export async function GET() {
  /* 🔴 LA CORNICHE N'EST ANNONCÉE PAYABLE QUE SI ELLE L'EST. Son handler porte le profil Stripe de SON
   * compte, que NWH détient (réglage `profilAgent` du connecteur Stripe de l'hôtel). Tant qu'il n'est pas
   * posé — ou si NWH ne répond pas — on n'annonce rien : un agent qui frapperait un jeton vers un profil
   * que personne ne sait débiter échouerait au moment de payer, le pire moment. */
  const profil = await profilCorniche();
  /* Même règle aux Voiles : la vente par jeton passait par Mews, que l'hôtel a quitté le 10/11/2026. */
  const voilesPayables = (await moteurVoilesServeur()).mode === 'mews';
  return NextResponse.json({
    ucp: {
      version: UCP_VERSION,
      services: {
        'dev.ucp.lodging': [
          {
            version: UCP_VERSION,
            spec: `https://ucp.dev/${UCP_CANAL}/specification/overview`,
            transport: 'mcp',
            schema: `https://ucp.dev/${UCP_CANAL}/services/lodging/mcp.openrpc.json`,
            endpoint: `${SITE_URL}/ucp/mcp`,
            /* 🔑 DEUX HÔTELS SUR LE MÊME ENDPOINT. Sans `property_id`, c'est Les Voiles — comme avant. */
            properties: [
              { id: PROPRIETE.id, property_id: 'voiles', name: PROPRIETE.name, default: true,
                ...(voilesPayables
                  ? { payment_handler: HANDLER_ID }
                  : { note: 'Prix et disponibilité par agent ; la réservation se termine sur le site (continue_url).' }) },
              { id: PROPRIETE_CORNICHE.id, property_id: 'corniche', name: PROPRIETE_CORNICHE.name, default: false,
                ...(profil
                  ? { payment_handler: HANDLER_ID_CORNICHE }
                  : { note: 'Prix et disponibilité par agent ; la réservation se termine sur le site (continue_url).' }) },
            ],
          },
        ],
        /* ⚠️ LE ROOFTOP N'EST PAS DU « LODGING », ET ON NE FAIT PAS SEMBLANT.
         * UCP n'a pas encore de verticale restauration — elle est annoncée,
         * pas publiée. Ranger une table sous `dev.ucp.lodging` ferait qu'un
         * agent strict la lirait comme une chambre. On la déclare donc pour ce
         * qu'elle est : un service à nous, sur le même transport MCP, dont les
         * outils se découvrent par `tools/list`. Le jour où la verticale
         * existe, ce bloc devient standard et l'endpoint ne bouge pas. */
        'htbm.rooftop': [
          {
            version: UCP_VERSION,
            transport: 'mcp',
            endpoint: `${SITE_URL}/ucp/mcp`,
            tools: ['get_rooftop_availability', 'create_rooftop_reservation'],
            note: 'Réservation de table au Rooftop des Voiles. Table tenue fermement, sans paiement.',
          },
        ],
        /* 🔑 DE QUOI PARLER DE L'HÔTEL, ET PAS SEULEMENT LE VENDRE. UCP décrit
         * une propriété par son nom, son adresse et ses photos : rien pour les
         * horaires, les équipements ou le petit-déjeuner. Un agent qui ne peut
         * rien raconter ne convainc personne. */
        /* 🔴 CE SERVICE NE S'OUVRE QU'AVEC LA CLÉ DU SÉJOUR, remise dans la
         * confirmation. L'endpoint est public : sans cette clé, un inconnu
         * lirait les notes des clients et, demain, ouvrirait leurs portes. */
        'htbm.stay': [
          {
            version: UCP_VERSION,
            transport: 'mcp',
            endpoint: `${SITE_URL}/ucp/mcp`,
            tools: ['get_stay', 'get_check_in', 'get_folio', 'pay_folio'],
            requires: 'stay_key',
            note: 'Le séjour après la vente : le relire, obtenir les codes d’arrivée, '
              + 'lire et régler sa note. Exige la clé remise dans la confirmation. '
              + 'Ni annulation ni modification : le tarif vendu par agent est prépayé.',
          },
        ],
        'htbm.hotel': [
          {
            version: UCP_VERSION,
            transport: 'mcp',
            endpoint: `${SITE_URL}/ucp/mcp`,
            tools: ['get_property_details', 'list_properties', 'check_availability'],
            note: 'La fiche de l’hôtel : situation, horaires, équipements, conditions. '
              + '`property_id: "corniche"` pour le Best Western Plus La Corniche.',
          },
        ],
      },
      capabilities: {
        'dev.ucp.lodging.booking': [
          {
            version: UCP_VERSION,
            spec: `https://ucp.dev/${UCP_CANAL}/specification/lodging/booking`,
            schema: `https://ucp.dev/${UCP_CANAL}/schemas/lodging/booking.json`,
          },
        ],
      },
      /* 🔑 C'EST ICI QU'UN AGENT APPREND COMMENT NOUS PAYER. La spécification
       * est explicite : « Payment handlers are discovered from the business's
       * UCP profile at /.well-known/ucp ». Elle laisse en revanche chaque
       * fournisseur de paiement définir la forme de son instrument — le schéma
       * commun n'impose qu'un `type` et ouvre le reste. Stripe n'avait pas
       * publié la sienne au 28/09/2026 : on publie donc la nôtre, ici, où il
       * est prévu qu'on la cherche. */
      payment_handlers: {
        ...(voilesPayables ? { [HANDLER_ID]: [HANDLER] } : {}),
        ...(profil ? { [HANDLER_ID_CORNICHE]: [handlerCorniche(profil)] } : {}),
      },
    },
  }, {
    headers: {
      /* Une minute de cache : le profil ne bouge presque jamais, mais il doit
         pouvoir changer le jour où l'on branche un handler de paiement. */
      'Cache-Control': 'public, max-age=60, s-maxage=60',
      'Access-Control-Allow-Origin': '*',
    },
  });
}
