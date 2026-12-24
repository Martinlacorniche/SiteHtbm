# Publier les deux hôtels dans ChatGPT

Repris le 24/12/2026, à partir de la documentation d'OpenAI lue ce jour-là
(https://developers.openai.com/plugins/deploy/submission). L'ancienne version de cette note reste dans git.

## L'ordre

| # | Quoi | Qui |
|---|---|---|
| 1 | Vérification d'identité, **entreprise** : https://platform.openai.com/settings/organization/general | Martin |
| 2 | Mise en ligne du site (nouvel outil `check_availability`) | l'assistant, sur accord |
| 3 | Envoyer `docs/annuaire/hotels-bord-de-mer-toulon.zip` sur https://platform.openai.com/plugins | Martin |
| 4 | OpenAI affiche un jeton de domaine : le donner à l'assistant, qui le pose (`OPENAI_APPS_CHALLENGE` sur Netlify, un redéploiement) | les deux |
| 5 | Filmer l'écran du téléphone pendant les cinq questions ci-dessous, et donner le lien de la vidéo | Martin |
| 6 | « Submit for review », puis « Publish plugin » une fois accepté | Martin |

- Le nom affiché dans l'annuaire est celui de l'identité vérifiée : en individuel, ce serait le nom de Martin.
- La documentation ne dit ni les pièces demandées, ni le délai, ni si la France pose problème.
- Il faut être propriétaire de l'organisation OpenAI.

## Le risque de refus

La règle 5.1 limite le commerce aux biens physiques et interdit un lien direct vers un paiement ; la règle 5.3 demande au
contraire de finir l'achat sur son propre site. Rien ne dit où tombe un hôtel. Notre porte `/mcp` n'encaisse rien et
rend un lien vers la page de réservation. En cas de refus, l'appel se fait en répondant à leur mail.

## Les cinq questions de la vidéo

Elles sont dans `paquet/plugin.json` (`review.test_cases`), avec la réponse attendue, et OpenAI les rejoue.
⚠️ Elles portent sur mai 2027 : à redater si la soumission traîne. Aucune ne réserve de table, pour ne pas en bloquer une vraie.

## Le paquet

`paquet/plugin.json`, `paquet/mcp.json`, `paquet/assets/logo-512.png`. Pour refaire l'archive :
`cd docs/annuaire/paquet && zip -r ../hotels-bord-de-mer-toulon.zip .`

`category` vaut `Travel` : la liste admise n'apparaît que dans le tableau de bord, à corriger là si besoin.
