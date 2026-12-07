# Site HTBM (Hôtels Toulon Bord de Mer) — agent brief

Public website + booking engines for two hotels in Toulon: Best Western Plus **La Corniche** and Hôtel
**Les Voiles** (+ Villa Les Voiles, rooftop). Next.js App Router, TypeScript, Tailwind. Owner: Martin (French
speaker; UI strings, comments and commit messages are in French — keep them French). Live site with real
customers and real payments: be careful.

## Versions (do not trust your memory, trust package.json / node_modules)
- Next.js **16.1.1** (`next ^16.1.1`), React **19.2.3**, TypeScript 5.9, Tailwind CSS **4** (`@tailwindcss/postcss`).
- Node **22.23.4** pinned in `.nvmrc` (security fix, also used by Netlify).
- Other deps: `@supabase/supabase-js`, `stripe`, `resend` (emails), `framer-motion`, `lucide-react`, `@anthropic-ai/sdk`.
- `../NOTES.md` says "Next.js 15" — outdated. `eslint-config-next` is still 15.4.6 (mismatch, known).

## Map
- `src/app/` — App Router. `page.tsx` + `HomeClient.tsx` = home page. One folder per route.
  - Booking: `reserver/` (Les Voiles; `ReserverClient.tsx` is ~3 300 lines, the biggest and most fragile),
    `reserver-corniche/` (La Corniche: `Moteur.tsx`, `Paiement.tsx`), `paiement/`, `groupe/[code]`, `sejour/[jeton]`.
  - SEO pages: `hotel-les-voiles-toulon/`, `hotel-plage-mourillon/`, `hotel-bord-de-mer-toulon/`, `ou-dormir-a-toulon/`,
    … plus translated copies under `en/`, `de/`, `es/`, `it/`. `sitemap.ts`, `robots.ts`.
  - Wi-Fi captive-portal pages: `wifi/`, `wifiv/`. Journal (blog): `journal/[slug]`.
  - Agent/AI endpoints: `mcp/route.ts`, `ucp/`, `.well-known/ucp`.
  - `api/` — server routes: `reserver`, `paiement`, `groupe`, `moteur-voiles`, `moteur-hotsoft`, `moteur-lessclic`,
    `corniche`, `villa`, `meteo`, `seminaire`, `rooftop-reservation`, `tarif-public`, `dispo-accueil`, …
- `src/lib/` — logic without UI: `stripe.ts`, `supabase.ts` / `supabase-server.ts`, `mewsConnector.ts`,
  `mewsBooking.ts`, `moteurVoiles.ts` / `moteurVoilesServeur.ts`, `relaisNwh.ts` (group bookings are relayed to NWH),
  `moteurNwh/` (Corniche engine helpers), `ucp/`, `villa*.ts`, `site.ts`.
- `src/components/` — shared UI (`PiedDePage.tsx` footer, `ReserverEnDirect.tsx`, `portail/`, `ui/`). `src/hooks/useModale.ts`.
- `next.config.ts` — security headers. The `Permissions-Policy` `payment=` list MUST keep the Mews/Stripe domains
  (see comment there: without them the Mews payment iframe silently does nothing).
- `public/` — static assets; most `public/media/*.mp4` are gitignored on purpose (only a few are whitelisted).
- `docs/` — business notes (UCP, Mews, booking engine concept). Not code.

## Commands (run from this folder)
- Typecheck (fast, ~5 s, ALWAYS run after a change): `nice -n 19 npx tsc --noEmit` — currently clean, must print nothing.
- Lint: `npm run lint` is **BROKEN** (`next lint` was removed in Next 16). Use
  `nice -n 19 npx eslint <files you changed>`. The whole `src/` already has ~52 errors / 27 warnings: do not
  try to fix them all, only make sure you did not add new ones in your files.
- Build (slow, heavy, only if asked): `nice -n 19 npm run build`. Not run when writing this brief.
- No test suite. Never start `npm run dev` unless Martin asks (the machine is a shared home server).

## How it ships (never do it yourself)
- Netlify, connected to GitHub (`origin` = SiteHtbm repo, branch `main`). No `netlify.toml`; build settings live
  in Netlify. A push to `main` builds and deploys **unless** the commit message contains `[skip netlify]`.
- Convention in the git log: feature commits end with `[skip netlify]`; Martin then makes a
  "Déploiement du JJ/MM/AAAA — …" commit to actually ship. You do neither: no commit, no push.
- Environment variables (Stripe, Supabase service role, Mews, Resend, NWH relay secret…) are set in Netlify and
  locally in `.env.local`. Read variable NAMES in code if needed, never values.

## Known traps (real bugs we already hit)
- A `z-index` never escapes its parent's stacking context. A `z-50` inside a `z-10` container loses to a `z-20`
  sibling. Do not "fix" overlap bugs by raising numbers; find the stacking context.
- Payment iframe (Mews / Stripe) blocked silently if `Permissions-Policy` in `next.config.ts` loses a domain.
- Group bookings: routes relay to NWH (`relaisNwh.ts`, env `GROUPE_RELAIS_NWH` / `GROUPE_RELAIS_SECRET`); NWH
  applies the rules. Do not re-add booking rules locally — two copies diverged before (2-night stay on a 3-night group).
- Les Voiles moved from Mews to lessclic via NWH (`/api/moteur-voiles` says who sells). Do not add new Mews
  fallbacks for Les Voiles.
- Corniche search can get a 502 on first call (PMS HotSoft cold); the engine retries once on purpose.
- Calendars must open on the arrival month, not the current month.
- `resend` / API clients must be created inside the request handler, not at module top level (Netlify build fails
  when env vars are missing at build time).
- A stray `package.json` lives in the parent folder `../` — never run `npm install` there; `next.config.ts`
  pins `turbopack.root` to this folder because of it.
- Translated pages (`en/`, `de/`, `es/`, `it/`) are separate files: a fix on a French page may be needed there too.
- `next-env.d.ts` is rewritten by Next itself; it is often shown as modified. Ignore it.

## Never
- Never print, copy or commit secrets: `.env.local`, `.netlify/`, `.claude/settings.local.json`, API keys, tokens.
- Never write to production data: Supabase (service role key = prod DB, shared with NWH), Stripe, Mews, NWH, lessclic.
  Do not call payment/booking APIs "to test".
- Never deploy, never push, never commit, never run `netlify` commands, never touch Netlify settings.
- Never discard uncommitted work: no `git checkout -- .`, `git reset --hard`, `git stash`, `git clean`.
- Never install or upgrade packages without asking. Do not reformat whole files; smallest change that fixes the bug.
- Do not change URLs/slugs of public pages (SEO) or the `Permissions-Policy` / security headers without being asked.

## Done means
1. You found the root cause and can explain it in 2–3 sentences (in French for Martin).
2. `npx tsc --noEmit` is clean, and `npx eslint <changed files>` adds no new error.
3. You list the files changed (uncommitted) and what Martin should check in the browser (page + steps).
