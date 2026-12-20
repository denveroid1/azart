# AZart (v13.19.0)

Anna Zubar's gallery: fluid art and acrylic — paintings, painted stones, and commissioned works. RU/EN.

## Project contents

- `src/App.tsx` — application composition: connects shared state and feature modules, and renders the selected page and overlays.
- `src/shared/` — code reusable across the application:
  - `core/` — shared types, configuration, and error handling.
  - `i18n/` — all RU/EN UI strings. Edit translations here only.
  - `lib/` — general utilities: image helpers, YouTube link parsing, the title slug rule shared with the Worker, and safe localStorage access.
  - `routing/` — route parsing, navigation, and page-title logic.
  - `ui/` — shared React UI components and SVG icons.
- `src/data/` — data access and domain logic:
  - `supabase/` — Supabase client and boundary casts.
  - `works/` — Supabase access in `api/` (`client.ts` structural client type, `load.ts` reading, `mutations.ts` save/reorder/delete, `files.ts` Storage uploads and cleanup), work form and sorting logic, Storage paths (`storagePaths.ts`) and the deferred cleanup queue (`storageCleanup.ts`), and related hooks.
  - `settings/` — site settings access and hook.
- `src/features/` — application features:
  - `gallery/` — public gallery, home and about pages, and artwork detail modal.
  - `orders/` — order page, form submission, and Turnstile integration.
  - `admin/` — admin panel, authentication, works, orders, and settings.
- `src/useDeepLink.ts` and `src/deepLinkLogic.ts` — URL/detail-card synchronization; the latter contains pure decisions covered by unit tests.
- `src/styles/global.css` — global styles; feature-specific styles stay with their feature.
- `src/worker.ts` and `src/workerSeo.ts` — Cloudflare Worker entry point and pure helpers for SEO, per-page/per-artwork Open Graph, Schema.org JSON-LD, and `/sitemap.xml` (using `shared/lib/slug.ts` so slugs match the router).
- `src/version.ts` — application version displayed in the admin panel and used by release checks.
- `scripts/` — release validation, CSP-host validation, architecture-boundary checks, and the Node test alias loader.
- `.github/workflows/ci.yml` — GitHub Actions checks.
- `supabase.sql` — canonical database schema, policies, and SQL functions.
- `supabase/functions/` — Supabase Edge Functions and their tests.
- `public/` — static assets, icons, and social-sharing preview image.
- `wrangler.jsonc` — Cloudflare Workers + Static Assets deployment configuration.

Architecture dependency rules are checked by `npm run check-architecture`: `shared` cannot depend on `data` or `features`; `data` can depend on `shared`, but not `features`; features can use `data` and `shared`, but not other features. `App.tsx` is the composition root.

## Version history

See [CHANGELOG.md](CHANGELOG.md).

## Requirements

Node ≥ 22.6 (`npm test` uses `--experimental-strip-types`).

## Supabase setup (once)

1. Run the entire `supabase.sql` file in SQL Editor. It is idempotent and can be run again.
2. Authentication → Sign-in / Providers → Email → turn off **Allow new users to sign up**.
3. Authentication → Add user → email + password. Copy the UID → paste it into `insert into admins` in `supabase.sql` (uncomment the line) → run it.
4. Storage → make sure the `paintings` bucket is public (the SQL also creates it).
5. Create `.env` in the project root (not in `dist`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_TURNSTILE_SITE_KEY` (see "Orders and email").

Without step 3, admin access is denied: only users listed in the `admins` table can write.

## Security: inactivity timeout

Dashboard → Authentication → Sessions / Sign-in → **Session timeout** (inactivity timeout): set a short timeout (for example, 30 minutes). A forgotten open admin panel will then sign out automatically instead of remaining active on someone else's screen. Configure this once on the live project.

## Orders and email

- Orders are stored in `order_requests` and appear in the admin panel: Site Management → **Orders** tab.
- The Edge Function sends email to Anna (see the header of `supabase/functions/send-order-email/index.ts`):
  `supabase functions deploy send-order-email`, then `supabase secrets set RESEND_API_KEY=... ADMIN_EMAIL=azartannazubar@gmail.com RESEND_FROM="AZart <orders@annazubar.com>" TURNSTILE_SECRET=... TURNSTILE_REQUIRED=true` (when a buyer enters an email in the contact field, they also receive a localized confirmation auto-reply once `RESEND_FROM` uses a verified domain).
- The function is the ONLY order submission path: direct INSERT into `order_requests` is blocked by RLS; there is no frontend fallback insert (which would create duplicates).
- If the function is not deployed, the form displays an error — requests are not silently lost or discarded. Deployment is required (see the function header).
- Spam protection: Cloudflare Turnstile. Site key → `.env` (`VITE_TURNSTILE_SITE_KEY`); secret → `supabase secrets set TURNSTILE_SECRET=...`.
  - `TURNSTILE_REQUIRED=true` — fail-closed: without the secret, the function rejects every request (503), so a forgotten secret cannot leave the form open to bots.
  - Without `TURNSTILE_REQUIRED` (or with `=false`) and without a secret, verification is skipped — setup mode, for debugging only.
  - `TURNSTILE_ALLOWED_HOSTNAMES` — comma-separated hostnames that Cloudflare may report for a token (default: `annazubar.com,www.annazubar.com`). A token issued on any other hostname (a new domain, a `*.workers.dev` preview, `localhost`) is rejected with 403 `turnstile failed`, so set it with `supabase secrets set TURNSTILE_ALLOWED_HOSTNAMES=...` before moving the site to another domain or testing the order form on a preview URL.
  - Production: always run `supabase secrets set TURNSTILE_SECRET=... TURNSTILE_REQUIRED=true`. No separate rate-limiting layer is used: the Edge Function has no shared counter storage; Turnstile is the anti-spam layer.
  - Resubmitting the same request does not create a duplicate: the client sends an `idempotency_key` (one key per unchanged form), and the function returns the already-saved request. If the network response is lost, it is safe to click "Send" again.
- Diagnostics: `describe-artwork` returns Google's actual error reason in the `detail` field; `WorkFormModal` displays it below the button instead of a generic "Generation failed" message.
- Deployment order: run `supabase.sql` first (including the `idempotency_key` column and the rest of the schema), then deploy the function with `supabase functions deploy` — the function includes `idempotency_key` in INSERT, so without the column all requests will fail with 500.
- Manual duplicate-submission check (after function deployment): submit a request → one row appears in "Orders" → submit the same unchanged form again → the second submission returns the already-saved request and the row count remains one.
  - Without a site key in `.env`, the widget is not displayed on the form.
- Only admins can list Storage files (`paintings_select_admin` policy); public photo URLs continue to work as before.

## Admin panel

Footer → Site Management → Supabase Auth email + password.

Works: list with photos, search, status filter, drag-and-drop, and ↑↓.
Sorting works only within the selected category; drag-and-drop is disabled in "All".
Order is saved to the database with one `reorder_works` RPC call (one transaction, rolled back on error).
Deleting a work also deletes its Storage files (bucket root, without the `paintings/` prefix).
Replacing a photo deletes the old files; a failed upload does not leave orphan files.
Photo uploads accept JPEG, PNG and WebP; images are compressed to JPEG before they are stored.
Gallery works and admin orders load in 1,000-row pages; a failed page is reported instead of displaying incomplete data.
This release changes frontend behavior only; no Supabase SQL migration is required.
Orders: opening a card marks the request as read; **Mark selected as read (N)** marks selected unread requests without opening each one. The unread count appears on the **Orders (N)** tab.
All admin actions (add, delete, mark as read) display a progress bar.

## Tests

- Node tests (sorting, routing, Storage, forms, gallery API, CSS layout, and other frontend logic): `npm test`.
- Deno Edge Function tests (send-order-email/idempotency, describe-artwork/extractJson, cleanup-storage-orphans/pathFromUrl): `npm run test:deno` — Deno is already in devDependencies; no global CLI is needed. Direct command: `deno test supabase/functions/`.
- Run everything: `npm run test:all` (Node first, then Deno).
- `layout.test.ts` reads `src/styles/global.css`; it does not parse `App.tsx` as a string.

## Code quality

- Formatting — Prettier (`.prettierrc`): `npm run format` (rewrite files), `npm run format:check` (check only).
- Architecture boundaries — `npm run check-architecture` enforces the dependency rules described above.
- Linting — ESLint + react-hooks (`eslint.config.js`): `npm run lint`.
- CI (`.github/workflows/ci.yml`) runs on pushes to `main` and `ai-dev`, and on every pull request. It checks formatting, architecture boundaries, types, ESLint, Node tests, build, and release files; a separate job runs Deno Edge Function tests (with the real `jsr:@std/assert`); `npm audit` is non-blocking. For the prebuild CSP-host check to be effective, set the repository variable `VITE_SUPABASE_URL` (Settings → Secrets and variables → Actions → Variables); without it, the check is skipped with a warning.
- Formatting is committed separately as a formatting-only commit so subsequent diffs remain readable. Comments do not contain version annotations — history belongs in [CHANGELOG.md](CHANGELOG.md) and Git.

## Deployment order (SQL → frontend)

The current frontend uses `save_work_with_images`. The database function and its supporting schema must be in place BEFORE deploying the frontend.

1. Supabase → SQL Editor → run the entire `supabase.sql` file. It creates/updates the schema and the current `save_work_with_images` RPC.
2. `npm run build` → `npx wrangler deploy`.
3. Check: save a work from the admin panel and verify that it succeeds through `save_work_with_images`.

After deployment, verify:

- `curl -I https://annazubar.com/` — CSP and X-Frame-Options headers should be present (the # comments in `_headers` are outside the `/*` block; otherwise the Cloudflare parser might not understand them).
- Open the site and check the browser console: Turnstile on `/order` and admin login should work; `script-src` no longer uses `'unsafe-inline'`.
- Rename check (once, on a test work): change `title_en` — the old slug should lead to the category page, while the ID link should open the work and canonicalize to the new slug.

## Deployment (Cloudflare Workers)

The site is deployed with Workers + Static Assets, not Pages. `src/worker.ts` handles `/sitemap.xml`, public routes (`/`, `/catalog`, `/paintings`, `/stones`, `/various`, `/about`, `/order`), and artwork pages (`/(paintings|stones|various)/<key>`) to serve dynamic sitemap XML, per-page canonical/Open Graph/Twitter metadata, and Schema.org JSON-LD. `/admin` and static files (`/assets/*`, `/robots.txt`, `/og.jpg`) stay directly on Static Assets.

Build and deploy:

```
npm run build
npx wrangler deploy
```

### Artwork social previews (OG)

The Worker reads public, non-hidden gallery rows from Supabase using the anon key. Configure these values in Cloudflare Dashboard → Workers & Pages → `azart` → Settings → Variables and Secrets:

- `SUPABASE_ANON_KEY` — add the same Supabase anon/public key used by the frontend (Secret type is recommended).
- `SUPABASE_URL` — optional; defaults to the AZart Supabase project URL. Set it only if the project URL changes.

For local `wrangler dev`, copy `.dev.vars.example` to `.dev.vars` and enter the same values. `.dev.vars` is ignored by Git. If the Worker variables are absent or Supabase is unavailable, the request falls back to the normal SPA HTML and the site remains available; only the per-work social preview is unavailable.

The Worker and artwork HTML are cached at the edge for up to five minutes. Social platforms may keep their own preview cache longer; use their preview/debug tools to request a refresh after changing an artwork image or title.

Local check before deployment: `npm run dev` (port 5173).
Important: `assets.not_found_handling: "single-page-application"` is required. Without it, refreshing `/paintings`, `/order`, or `/admin` returns 404 because Workers return 404 by default for paths that do not exist as files, while these are SPA routes. If you already have a local `wrangler.jsonc`, do not overwrite it with the archive; copy the `not_found_handling` setting into it.
The public canonical domain is `https://annazubar.com`; the generic OG metadata in `index.html` uses it. Artwork detail pages receive per-work OG/Twitter metadata from `src/worker.ts`.

## Release

The archive must be built only with `git archive` from a clean HEAD — manual ZIP creation is prohibited: in 12.8.3 it included old code, and in 12.9.0 it lost `supabase.sql`.

- `npm run release` — `scripts/release.sh`: verify clean working tree → `git archive` → `check-release --zip`.
- `npm run check-release` — `scripts/check-release.mjs`: required files (including `package-lock.json`), no `*_N` duplicates, no ZIP/`.env` in the tree, version consistency (`src/version.ts` / `VERSION` / CHANGELOG / README), `.env.example` contains no secrets, `supabase.sql` has canonical markers. Works on both a directory and a ZIP (`--zip <file>`).
- Before a release: update the version in `src/version.ts`, `VERSION`, and the README heading, and add the new CHANGELOG entry at the top.
