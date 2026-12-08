# AZart (v12.10.3)

Anna Zubar's gallery: fluid art and acrylic — paintings, painted stones, and commissioned works. RU/EN.

## Project contents

- `src/App.tsx` — application composition (~130 lines): language, menu, derived lists, rendering
- `src/hooks/` — state: `useWorks` (list/deletion/order), `useWorkEditor` (work form, thin wrapper around `workUpload`), `useSiteSettings` (settings), `useAuth` (session/orders), `useDeepLink` (URL ↔ card, thin wrapper around `deepLinkLogic`), `useOrderForm` (order + Turnstile)
- `src/admin/` — admin tabs: `WorksTab`, `OrdersTab` (search/list/selection) + `OrderDetailModal` (order details) + `OrderBulkBar` (bulk actions), `SettingsTab`, `LoginForm`
- `src/workUpload.ts` — saving a work with photos (limits, upload, transaction, rollback); `src/deepLinkLogic.ts` — pure deep-link decisions (no window/React)
- `src/orderSubmit.ts` — order submission as a pure function (validation, idempotency key, Edge Function call, response parsing); `src/hooks/useOrderForm.ts` applies its result to state
- `.github/workflows/ci.yml` — GitHub Actions CI (see "Code quality")
- `src/components/` — pages: `Header`, `HomePage`, `GalleryPage`, `AboutPage`, `OrderPage`
- `src/galleryApi.ts` — Supabase access layer for works (loading, transactional save, deletion, Storage)
- `src/config.ts` — all magic numbers and localStorage keys (limits, photo dimensions, timers)
- `src/errors.ts` — unified error reporting (`reportError`/`reportWarning`/`notifyUser`/`errorMessage`/`httpStatusOf`)
- `src/cast.ts` — the only location with an unsafe cast (Supabase boundary)
- `src/storage.ts` — the only module that accesses localStorage directly (`safeGetItem`/`safeSetItem`/`safeRemoveItem`)
- `src/form.ts`, `src/turnstile.ts`, `src/image.ts` — work form, Turnstile, photo compression
- `src/i18n.ts` — ALL RU/EN strings. Translations are edited here only
- `src/sort.ts` — pure sorting logic (`swapOrder`/`moveItem`/`sortedByOrder`/`renumberOrder`/`buildOrderUpdates`)
- `src/storage.ts` — Storage file paths (`storagePathFromUrl`/`storagePathsForWork`)
- `src/sort.test.ts`, `src/router.test.ts`, `src/storage.test.ts`, `src/galleryApi.test.ts`, `src/form.test.ts`, `src/turnstile.test.ts`, `src/workUpload.test.ts`, `src/deepLinkLogic.test.ts` — unit tests: `npm test`
- `src/styles.css`, `src/admin/AdminPanel.css` — styles
- `src/icons.tsx` — SVG icons (pure SVG, no logic)
- `.prettierrc`, `eslint.config.js` — formatting and linting (see "Code quality")
- `CHANGELOG.md` — version history
- `supabase.sql` — the ONLY SQL file: gallery, order_requests, admins tables + Storage + RLS
- `supabase/functions/send-order-email/index.ts` — Edge Function: order request → email to Anna (Resend)
- `public/og.jpg` — social sharing preview image (OG)
- `wrangler.jsonc` — Cloudflare Workers deployment config (assets: `dist`, SPA fallback — see "Deployment")
- `.env.example` — `.env` template (no secrets); `.gitignore` — node_modules/dist/.env/.wrangler/archives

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
  `supabase functions deploy send-order-email`, then `supabase secrets set RESEND_API_KEY=... ADMIN_EMAIL=azartannazubar@gmail.com TURNSTILE_SECRET=... TURNSTILE_REQUIRED=true`.
- The function is the ONLY order submission path: direct INSERT into `order_requests` is blocked by RLS; there is no frontend fallback insert (which would create duplicates).
- If the function is not deployed, the form displays an error — requests are not silently lost or discarded. Deployment is required (see the function header).
- Spam protection: Cloudflare Turnstile. Site key → `.env` (`VITE_TURNSTILE_SITE_KEY`); secret → `supabase secrets set TURNSTILE_SECRET=...`.
  - `TURNSTILE_REQUIRED=true` — fail-closed: without the secret, the function rejects every request (503), so a forgotten secret cannot leave the form open to bots.
  - Without `TURNSTILE_REQUIRED` (or with `=false`) and without a secret, verification is skipped — setup mode, for debugging only.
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
Orders: opening a card marks the request as read; **Mark selected as read (N)** marks selected unread requests without opening each one. The unread count appears on the **Orders (N)** tab.
All admin actions (add, delete, mark as read) display a progress bar.

## Tests

Node tests (sorting, router, Storage, CSS layout): `npm test`.
Deno Edge Function tests (send-order-email/idempotency, describe-artwork/extractJson, cleanup-storage-orphans/pathFromUrl): `npm run test:deno` — Deno is already in devDependencies; no global CLI is needed. Direct command: `deno test supabase/functions/send-order-email/`.
Run everything: `npm run test:all` (Node first, then Deno).
Note: `layout.test.ts` reads only `styles.css`. It does not parse `App.tsx` as a string — that test broke whenever JSX was reformatted.

## Code quality

- Formatting — Prettier (`.prettierrc`): `npm run format` (rewrite files), `npm run format:check` (check only).
- Linting — ESLint + react-hooks (`eslint.config.js`): `npm run lint`.
- CI (`.github/workflows/ci.yml`) runs on every push to `main` and every pull request: types, ESLint, Node tests, build, `check-release`; a separate job runs Deno Edge Function tests (with the real `jsr:@std/assert`); `npm audit` is non-blocking. For the prebuild CSP-host check to be effective, set the repository variable `VITE_SUPABASE_URL` (Settings → Secrets and variables → Actions → Variables); without it, the check is skipped with a warning. Formatting checks are not included in CI.
- Formatting is committed separately as a formatting-only commit so subsequent diffs remain readable. Comments do not contain version annotations — history belongs in [CHANGELOG.md](CHANGELOG.md) and Git.

## Deployment order (frontend → SQL)

The frontend calls only the `save_work_with_images` RPC — it must exist in the database BEFORE the frontend is deployed. The old `save_work` / `save_work_images` RPCs have been REMOVED from the schema: there is no backward compatibility. Order:

1. `npm run build` → `npx wrangler deploy` (current frontend).
2. Check: save a work from the admin panel — it must go through `save_work_with_images`.
3. Supabase → SQL Editor → run the entire `supabase.sql` file (idempotent, can be run again) — section 5 removes the old RPCs. Check with `select proname from pg_proc where proname in ('save_work', 'save_work_images', 'save_work_with_images');`: exactly one row should be returned, `save_work_with_images`.

Rollback: simply redeploying the old frontend will NOT work — the old RPCs have been removed, so saving from the old frontend will fail. To roll back, first restore the old RPCs from an archived copy of `supabase.sql`, then redeploy the old frontend. Deploying the frontend before the SQL will break work saving (RPC not found) — do not deploy the frontend first.

After deployment, verify:

- `curl -I https://azart.denveroid.workers.dev/` — CSP and X-Frame-Options headers should be present (the # comments in `_headers` are outside the `/*` block; otherwise the Cloudflare parser might not understand them).
- Open the site and check the browser console: Turnstile on `/order` and admin login should work; `script-src` no longer uses `'unsafe-inline'`.
- Rename check (once, on a test work): change `title_en` — the old slug should lead to the category page, while the ID link should open the work and canonicalize to the new slug.

## Deployment (Cloudflare Workers)

The site is static content from `dist`, deployed with Wrangler, not Pages. Config: `wrangler.jsonc` in the archive:

```
npm run build
npx wrangler deploy
```

Local check before deployment: `npm run dev` (port 5173).
Important: `assets.not_found_handling: "single-page-application"` is required. Without it, refreshing `/paintings`, `/order`, or `/admin` returns 404 because Workers return 404 by default for paths that do not exist as files, while these are SPA routes. If you already have a local `wrangler.jsonc`, do not overwrite it with the archive; copy the `not_found_handling` setting into it.
The domain is hardcoded: `og:url` and `og:image` in `index.html` point to `azart.denveroid.workers.dev` — update them there if the domain changes.

## Release

The archive must be built only with `git archive` from a clean HEAD — manual ZIP creation is prohibited: in 12.8.3 it included old code, and in 12.9.0 it lost `supabase.sql`.

- `npm run release` — `scripts/release.sh`: verify clean working tree → `git archive` → `check-release --zip`.
- `npm run check-release` — `scripts/check-release.mjs`: required files, no `*_N` duplicates, no ZIP/`.env` in the tree, version consistency (`src/version.ts` / CHANGELOG / README), `.env.example` contains no secrets, `supabase.sql` has canonical markers. Works on both a directory and a ZIP (`--zip <file>`).
- Before a release: update the version only in `src/version.ts` (+ README heading), and add the new CHANGELOG entry at the top.
