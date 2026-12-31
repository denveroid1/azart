# CHANGELOG — AZart

Version history. Newest entries are first; older entries follow. Each entry summarizes the changes introduced in that version.

## 14.13.3 — Full-width work modal header, zoom & Inter price

- **Unified work modal header (`WorkDetailModal.tsx`, `WorkDetailModal.css`):** moved the `Фото | В интерьере` switch (left), zoom button (right, hidden in room mode), and close button (far right) into a single sticky white full-width `.workDetailHeader` with a crisp bottom divider. Both columns now start flush on the same horizontal line with no step or corner notch, the zoom icon never overlaps artwork corners or jumps between works with/without room preview, and `.workDetailTitle` no longer needs extra right padding for the close button.
- **Consistent price typography (`WorkDetailModal.css`):** switched `.workDetailPrice` from `Playfair Display 24px / 500` to inherited `Inter 21px / 600` (`tabular-nums`, `-0.015em`) to match catalog cards, similar works, and the admin list.

## 14.13.2 — Dedicated top bar for photo/room switcher in work modal

- **Photo/room mode bar (`WorkDetailModal.tsx`, `WorkDetailModal.css`, `i18n.ts`):** replaced the single floating corner pill (which read like a label for the _opposite_ mode and flipped `aria-pressed` on a changing label) with a two-option segmented switch (`Фото | В интерьере` / `Photo | In room`) placed in a dedicated bar (`.workDetailViewBar`) above `.workDetailMedia` on both desktop and mobile. The desktop bar stays slim (~49 px) without shrinking `.workDetailMedia` height (and trims excess photo padding to `14px 20px 18px`), while mobile/tablet (`<=900px`) keeps a comfortable 36 px touch switcher aligned on the same top line as the close button. Each segment keeps its own constant `aria-label` and `aria-pressed` state.

## 14.13.1 — Pin admin bulk action dock & sync selection with filters

- **Admin bulk dock pinning (`src/features/admin/styles/login.css`, `src/features/admin/styles/works-list.css`):** switched `.modalBox.adminWide` to a column flex container (`> * { flex-shrink: 0; }`, `.modalBox.adminWide > .btnDark { align-self: flex-start; }`) and let `.modalBox.adminWide > .adminListFull` grow (`flex: 1 0 auto;`), so the sticky navy `.adminBulkDock` stays anchored flush at the bottom of the modal on both **Works** and **Orders** tabs even when only a few rows are shown (while keeping sticky scrolling behavior for long lists and leaving **Settings** unchanged).
- **Selection synced with visible list (`WorksTab.tsx`, `OrdersTab.tsx`):** pruned `selectedIds` / `selectedOrderIds` to the currently visible filtered list (`adminList` / `orderList`) instead of all loaded items, so switching category/status/search/unread filters no longer leaves hidden selections counted in the header or bulk dock (and still removes deleted items automatically).
- **Spacing consistency:** dropped redundant `margin-bottom: 4px` on `.adminFilterRow` and `.adminSelectAll` so vertical rhythm matches the previous block-layout collapsed margins.

## 14.13.0 — Rename category `various` to `art-objects`

- **Database migration (`supabase/migrations/20261230_rename_various_to_art_objects.sql`, `supabase.sql`):** atomically drops the old `category` check constraint (by standard name or definition lookup), updates existing rows from `'various'` to `'art-objects'`, and recreates `gallery_category_check`. **Apply this migration before deploying the new frontend and `describe-artwork`.**
- **Category & URL rename (`types.ts`, `config.ts`, `i18n.ts`, `App.tsx`, `router.ts`, `worker.ts`, `workerSeo.ts`, `wrangler.jsonc`, `describe-artwork/index.ts`, `README.md`):** renamed `'various'` to `'art-objects'` across the app, SEO metadata, sitemap (bumped cache key to `v2`), and Edge Function.
- **Backward-compatible redirects:** added HTTP `301` redirects in `src/worker.ts` (and kept `/various*` in `wrangler.jsonc`) plus SPA route aliases in `router.ts` so existing `/various` and `/various/<slug>` links continue to resolve cleanly to `/art-objects`.

## 14.12.0 — Unread orders toggle & calmer admin row spacing

- **Unread orders quick toggle (`OrdersTab.tsx`, `i18n.ts`, `orders.css`, `admin/styles/responsive.css`):** added a compact `40px / 12px` "Unread / Непрочитанные" toggle button (with live count when > 0) beside the status select so unread (`!is_read`) stays separate from workflow status (`status = 'new'`). Active state uses `--ink` fill matching other buttons; stacks full-width on mobile.
- **Calmer admin list rhythm (`src/features/admin/styles/works-list.css`):** increased `.adminRow` vertical padding (`10px` → `13px`) and `.adminListPanel` gap (`8px` → `10px`).

## 14.11.5 — Warm sand direct-contact banner & ink button hover

- **Direct-contact banner (`src/styles/parts/order.css`):** switched `.orderDirect` from `--white` to `--sand` with a `--sand-border` outline so it stands apart gently from the white order card, and updated `.orderDirectBtns .btnLight:hover` and `.orderIconBtn:hover` and `.orderIconBtn` color to `--ink` (white text/icons on hover) matching other public buttons.

## 14.11.4 — Consistent --ink color for public subheadings

- **Unified heading color (`src/styles/parts/order-faq-privacy.css`, `src/styles/parts/order.css`):** switched `.privacySection h2`, `.orderFaqTrigger`, and `.orderSteps h4` from `--navy` to `--ink` so all public headings and subheadings share the same color token.

## 14.11.3 — Calmer Order page hint & light direct-contact banner

- **Custom order hint (`src/styles/parts/order-picker.css`):** removed the rounded `--sand` box around `.orderCustomHint` so it no longer looks like a disabled input, keeping a quiet text note with a `2px` left `--brand` rule.
- **Light direct-contact banner (`src/styles/parts/order.css`):** switched `.orderDirect` from loud bright red with yellow caps to a calm white card with `--line` border, `--brand-text` eyebrow, `--ink` heading, `--text-soft` copy, crisp `--ink` email button, and `--sand-border` / `--navy` social icon buttons matching the rest of the gallery.

## 14.11.2 — Balanced hero card proportions

- **Hero card balance (`src/styles/parts/home.css`, `src/styles/parts/responsive.css`):** capped the desktop hero card at `max-width: 530px` aligned to the right edge, switched the image frame from `4/4.2` to `1 / 1` (no side cropping on square canvases), softened the shadow to `0 14px 36px var(--black-alpha-08)`, and centered `.heroDemo` vertically so the card aligns calmly with the headline and stats column. Centered on tablets (`<= 900px`) and full width on mobile (`<= 640px`).

## 14.11.1 — Unified select styling across the app

- **Single shared `<select>` style (`src/styles/parts/base.css`, `order.css`, `works-list.css`, `orders.css`, `settings.css`, `work-form.css`):** moved the custom SVG chevron (`--select-chevron`), `40px` height, `12px` radius, `--line` border, `14px/500` typography, hover/focus ring, and disabled state into one global `select` rule in `base.css`, replacing the remaining native browser dropdowns in Studio Settings (`SettingsTab`) and the artwork editor (`WorkFormModal`, `AttributesSection`, `PublishSection`) and removing duplicated chevron CSS.
- **Aligned order reply toolbar (`src/features/admin/styles/orders.css`):** matched `.orderDetailReplyLang` and `.btnCopyReply` to `40px` height, `12px` radius, and `--line` border so they stay aligned with the unified reply-template select.

## 14.11.0 — Tablet header fix, 2-column mobile catalog & clean dimensions

- **Header breakpoint & compact desktop range (`src/styles/parts/base.css`, `src/styles/parts/responsive.css`):** moved the burger menu breakpoint from `900px` to `1023px` (eliminating the wrapping gap below `1024px`), added `white-space: nowrap` on nav buttons and `flex-shrink: 0` on logo/right controls, and tightened desktop header spacing between `1024px` and `1220px` so both EN and RU navigation stay on one row on iPad landscape and smaller laptops.
- **2-column mobile catalog & home grid (`src/styles/parts/responsive.css`, `GalleryPage.tsx`, `HomePage.tsx`):** switched `.gridCats` and `.grid` to two columns at `<= 640px` with compact card radii, padding, title size, price/status typography, and stacked metadata (hiding the `·` separator on mobile so it never hangs at line end).
- **Dimensions format (`dims.ts`, `DimsLine.tsx`, `dims.test.ts`, `workMetaLine.test.ts`, `WorkDetailModal.tsx`, `src/styles/parts/order-faq-privacy.css`):** replaced arrow glyphs (`↔ 60 ↕ 40 ↗ 2 см`) with `60 × 40 × 2 см` to match the Certificate of Authenticity, keeping the axis order hint in `title` and `aria-label`. Removed unused `.dimGlyph` styles.
- **Mobile CTAs & search bar (`src/styles/parts/responsive.css`, `src/styles/parts/catalog.css`):** stretched `.heroBtns` and `.aboutCtas` buttons to full width at `<= 640px`, nudged desktop `.catSearch input` to `220px`, and tightened mobile search/filter toggle padding so the Russian placeholder fits without clipping.

## 14.10.3 — Retry failed Supabase chunk load & clear stale idle timestamp on login

- **Dynamic import retry (`src/data/supabase/publicClient.ts`):** reset `loadPromise` on rejection in `loadFullSupabase()` so a transient network failure does not permanently block opening Studio until a full page reload.
- **Idle timeout login race (`src/features/admin/auth/useAuth.ts`):** call `clearLastActivity()` before `signInWithPassword()` so an expired timestamp left in `localStorage` cannot trigger an immediate sign-out if `onAuthStateChange` fires before login resolves.

## 14.10.2 — Simplified Certificate button & unified admin filter selects

- **Simplified certificate entry point (`WorksTab.tsx`, `WorkFormModal.tsx`, `src/features/admin/styles/certificate.css`):** removed the certificate icon button and modal from the works list rows (freeing horizontal space on mobile) and removed the footer button in `WorkFormModal`. Left a single calm rounded pill button (`.workFormCoaPill`) centered right below the "Generate title and description" button in the left studio column for saved works.
- **Unified admin status selects (`src/features/admin/styles/works-list.css`, `orders.css`):** fixed `.adminFilterRow select` using the `background:` shorthand (which erased the custom chevron SVG on the Orders tab) and unified both Works and Orders status dropdowns to identical `40px` height, `12px` radius, `--line` border, custom SVG chevron, and soft `--navy` hover/focus ring. Matched `.adminSearchWrap input` height to `40px`.

## 14.10.1 — Persist admin idle timeout across browser restarts

- **Persisted idle timeout (`src/shared/core/config.ts`, `src/features/admin/auth/idleSession.ts`, `idleSession.test.ts`, `useAuth.ts`):** stored `lastActivity` in `localStorage` (`azart-admin-last-activity`) instead of tab-only memory so the configured inactivity timeout still triggers after closing the browser or restarting the device, even while Supabase keeps a `refresh_token` stored. Added immediate expiration check on session restore, throttled writes (5s), cross-tab sync via the `storage` event, reset on login/logout, and 4 new unit tests.

## 14.10.0 — Printable Certificate of Authenticity (admin)

- **Certificate modal & A4 print layout (`src/features/admin/works/CertificateModal.tsx`, `certificate.ts`, `certificate.test.ts`, `src/features/admin/styles/certificate.css`):** added a printable Certificate of Authenticity ("Сертификат подлинности") with EN/RU language toggle, optional collector name, medium/materials, year, issue date, artwork photo, dimensions, canonical `annazubar.com` link, certificate code (`AZ-...`), and signature lines. Prints cleanly on a single A4 page via `window.print()` and `@media print` with zero external dependencies or CSP changes.
- **Quick access buttons (`WorksTab.tsx`, `WorkFormModal.tsx`, `AdminPanel.tsx`, `App.tsx`, `icons.tsx`):** added an `IcoCertificate` action button in each works list row and a "Certificate / Сертификат" button in the edit form footer (for saved works), with `Escape` key priority closing the certificate modal first.
- **Localization (`src/shared/i18n/i18n.ts`):** added matching RU/EN `coa*` strings.

## 14.9.4 — Order inline validation, font cleanup & modular CSS

- **Inline order-form validation (`src/features/orders/OrderPage.tsx`, `src/shared/i18n/i18n.ts`, `src/styles/parts/order.css`):** replaced native HTML5 `required` bubbles with `noValidate`, localized RU/EN inline error messages (`orderNameRequired`, `orderContactRequired`), `aria-required`/`aria-invalid`/`aria-describedby` attributes, focus management to the first empty field, and soft error styling (`.orderFieldInvalid`, `.orderFieldError`).
- **Font cleanup (`src/main.tsx`, `src/styles/parts/order.css`):** removed 4 unused Playfair Display italic imports (`cyrillic-500-italic`, `cyrillic-700-italic`, `latin-500-italic`, `latin-700-italic`) while keeping the actively used `600-italic` weights, and removed synthetic `font-style: italic` from Inter placeholders in the order form.
- **Modular CSS (`src/styles/global.css`, `src/styles/parts/*.css`, `src/features/admin/AdminPanel.css`, `src/features/admin/styles/*.css`, `src/styles/layout.test.ts`):** split both large stylesheets into cohesive section partials imported in exact original cascade order via `@import`, with no visual or rule-order changes. Updated `layout.test.ts` to expand `@import` entries when reading `global.css`.
- **Production headers check:** verified live responses for `/`, `/paintings/`, and SSR `/paintings/fragile-breath-of-night` preserve `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`.

## 14.9.3 — Hardening, tests, LCP polish & in-app toast notifications

- **Public client tests & hardening (`src/data/supabase/publicClient.ts`, `publicClient.test.ts`):** exported testable factories (`createPublicGallery`, `invokePublicFunctionWith`), added a 15s `AbortSignal.timeout`, switched read-only `update`/`delete` stubs to return explicit `'Admin client required'` errors, and added unit tests covering PostgREST query building, `maybeSingle`, error handling, write guards, and Edge Function invocations.
- **Edge Functions resilience (`describe-artwork/index.ts`, `send-order-email/index.ts`):** validated `image` before RAG/vocabulary database queries, added `AbortSignal.timeout` on Gemini (25s), Turnstile (10s), and Resend (10s) calls (returning `504` on Gemini timeout), switched Resend failure logs to `console.error`, and logged a warning when `ADMIN_EMAIL` falls back to default.
- **In-app toasts (`src/shared/core/errors.ts`, `src/shared/ui/ToastHost.tsx`, `src/App.tsx`, `src/styles/global.css`):** replaced blocking `window.alert()` popups with non-blocking accessible toast notifications when `ToastHost` is mounted (retaining safe no-op behavior in Node tests).
- **LCP & UI polish (`src/shared/ui/LoadImg.tsx`, `src/shared/ui/icons.tsx`, `src/features/orders/OrderPage.tsx`, `src/styles/global.css`):** rendered `priority` hero images immediately without hiding them behind a spinner, replaced the `🖼️` fallback emoji with a stroke `IcoImageOff` SVG icon, added `autoComplete`/`enterKeyHint` to order-form inputs, and softened inactive `.orderTypePills button` borders to `--sand-border`.

## 14.9.2 — Split supabase-js out of main bundle, CORS allowlist & describe-artwork HTTP codes

- **Lazy Supabase client (`src/data/supabase/publicClient.ts`, `src/App.tsx`, `useWorks.ts`, `useSiteSettings.ts`, `useVocabulary.ts`, `useOrderForm.ts`, `useWorkEditor.ts`, `useAuth.ts`):** added a lightweight native-`fetch` public PostgREST read adapter and `invokePublicFunction` helper with zero new dependencies. `@supabase/supabase-js` is now dynamically imported only when `/admin` opens or an existing `sb-*-auth-token` session is present in `localStorage`, removing it from the main public bundle. When `auth.isAdminUser` becomes true, `App.tsx` reloads works through the authenticated client.
- **CORS allowlist (`supabase/functions/_shared/cors.ts`, `cors.test.ts`, all 3 Edge Functions):** replaced wildcard `Access-Control-Allow-Origin: *` with per-request origin allowlisting (`ALLOWED_ORIGINS` secret override, defaulting to `annazubar.com`, `www.annazubar.com`, and `localhost:5173`/`127.0.0.1:5173`) plus `Vary: Origin`.
- **`describe-artwork` HTTP status codes (`supabase/functions/describe-artwork/index.ts`, `src/features/admin/works/describeArtwork.ts`, `describeArtwork.test.ts`):** returned proper status codes (`401`, `403`, `500`, `413`, `400`, `429`, `502`) instead of HTTP `200` on errors, and updated `requestDescription` to parse JSON bodies from `error.context` (`Response`) so the admin UI keeps showing localized error messages.

## 14.9.1 — Balanced catalog toolbar borders & clickable selected-work card

- **Catalog toolbar borders (`src/styles/global.css`):** switched both `.catSearch` and `.catFilterToggle` from `--line` to `--sand-border` so the search input and Filters button share the same soft visual weight on the cream background while keeping the native subtle `--navy` focus shadow on `.catSearch:focus-within`.
- **Selected-work card (`src/features/orders/OrderPage.tsx`, `src/styles/global.css`):** applied `--input-border` to `.orderSelectedWork` to match the other order-form fields and converted the whole card into a single semantic `<button type="button">` (replacing the inner `<button className="orderChangeWork">` with a `<span>`, plus `<span>` wrappers for phrasing content) with soft `:hover` and `:focus-visible` states.

## 14.9.0 — Self-hosted fonts & accessible order-form input borders

- **Self-hosted fonts (`package.json`, `package-lock.json`, `src/main.tsx`, `index.html`, `public/_headers`):** bundled `@fontsource/inter` (400–700) and `@fontsource/playfair-display` (500–700 normal & italic) for `cyrillic` and `latin` subsets only. Removed Google Fonts links and tightened CSP (`style-src 'self' 'unsafe-inline'`, `font-src 'self'`) so visitor IPs are no longer sent to Google.
- **Input border contrast (`src/styles/global.css`):** added `--input-border: #948776` (3.51:1 vs white, 3.26:1 vs cream — passes WCAG 1.4.11) and applied it to order-form inputs/selects/textareas with a clear `--navy` `:focus-visible` ring.

## 14.8.2 — Worker SEO replacement fix, auto-reply spam hardening & headers

- **Worker SEO (`workerSeo.ts`, `worker.test.ts`):** switched `String.prototype.replace` calls in `setMeta`, `setTitleAndCanonical`, and `setJsonLd` to callback replacers `() => ...` so `$&`, `$'`, `$\``, and `$$` in artwork titles/descriptions never corrupt HTML tags or JSON-LD. Added regression test.
- **Auto-reply anti-spam (`client-email.ts`, `client-email.test.ts`):** omitted free-text `message` and raw `contact` from buyer confirmation emails so the verified sender domain cannot be abused to relay arbitrary text to third parties (Anna still receives the full details).
- **Security headers & cleanup (`public/_headers`, `global.css`, `package.json`):** added `Permissions-Policy: camera=(), microphone=(), geolocation=()`, removed unused `.orderSentNote` CSS rule, and synced `package.json` version to `14.8.2`.

## 14.8.1 — Mobile Orders filter layout & signature spelling

- **Mobile Orders filter (`AdminPanel.css`):** reset `.adminOrderFilterRow .adminSearchWrap` to `flex: 0 0 auto; width: 100%` inside the mobile media query (fixing the 260px vertical gap caused by `flex-basis` becoming height in column layout) and matched `.adminOrderFilterRow .orderStatusSelect` specificity so the custom chevron and height stay consistent.
- **Signature spelling (`orderReplies.ts`, `orderReplies.test.ts`):** corrected Russian sign-off to **«Анна Зубарь, AZart»**.

## 14.8.0 — Order statuses & RU/EN reply templates

- **Order statuses (`types.ts`, `useAuth.ts`, `OrdersTab.tsx`, `OrderDetailModal.tsx`):** wired up the existing `order_requests.status` column (`new` / `replied` / `done`) with a status badge, status filter in the Orders tab, and a status selector in the order detail modal — no SQL migration required.
- **Reply templates (`orderReplies.ts`, `orderReplies.test.ts`, `OrderDetailModal.tsx`, `i18n.ts`):** added 5 editable RU/EN reply templates (_received_, _available_, _sold → similar/repeat_, _custom commission_, _ready/shipped_) auto-selecting language from `order.lang`, with client name/artwork insertion, copy-text button for messengers, and automatic `new` → `replied` transition when clicking Reply.

## 14.7.2 — Consistent manual & idle sign-out error handling

- **Manual logout (`useAuth.ts`, `i18n.ts`):** extracted shared `signOutSafely` helper so both `adminLogout` and the inactivity timer check `client.auth.signOut()` errors and catch thrown exceptions consistently. On failure, Studio still closes and warns the user that the server session may remain active.
- **Storage retry test (`files.test.ts`):** extended the thrown `remove()` test to cover the full recovery cycle: exception → queued → retry fails → retry succeeds → file removed and queue cleared.

## 14.7.1 — Resilient loading, Storage cleanup & idle sign-out handling

- **Catalog loading (`load.ts`, `useWorks.ts`):** wrapped `loadWorkImages`, `site_settings` (`loadSiteSettings`), and `useWorks.load` in `try/catch` so unexpected exceptions never reject `Promise.all` or leave loading unhandled (while keeping `worksLoaded` false on gallery failure so saved favorites are not pruned). Caught background rejections from `flushPendingStorageCleanup`.
- **Deletion & Storage cleanup (`files.ts`, `useWorks.ts`):** wrapped `storage.remove()` calls in `removePaintingFiles` and `flushPendingStorageCleanup` in `try/catch` so thrown Storage errors queue files for retry instead of turning a completed DB deletion into a failure. Wrapped `deleteWork` / `deleteWorks` calls in `useWorks` in `try/catch`.
- **Honest idle sign-out (`useAuth.ts`, `i18n.ts`):** checked the result of `client.auth.signOut()` (and caught throws) when the inactivity timer fires, logging warnings and showing a clear failure message if the server session could not be terminated while still closing Studio. Clarified in `README.md` that RLS remains the security boundary.
- **Tests (`fakeClient.ts`, `load.test.ts`, `files.test.ts`, `mutations.test.ts`):** added tests for thrown `work_images`/`site_settings` queries and thrown `storage.remove()` during file cleanup and work deletion.

## 14.7.0 — Configurable Studio auto sign-out (inactivity timeout)

- **Settings (`settings.ts`, `SettingsTab.tsx`, `i18n.ts`, `settings.test.ts`):** added `session_idle_timeout_minutes` (`0` / `15` / `30` / `60` / `120`, default `30` min) stored in `site_settings` — no SQL migration required.
- **Client-side inactivity timer (`useAuth.ts`, `App.tsx`):** monitors pointer, keyboard, scroll, touch, and tab visibility while signed in, signs out automatically when idle (works on the Supabase free plan), closes Studio with a localized notice if it was open, and updated `README.md` to clarify client-side vs Pro-only server timeouts.

## 14.6.3 — Home "Latest works" follows global catalog order

- **Latest works ordering (`src/App.tsx`):** switched `latestWorks` from sorting by `created_at` to using the global `sortedByOrder` catalog order (memoizing `sortedPublic`). Newly added works still appear at the top automatically (`max sort_order + step`), while reordering in the admin panel now updates Home, Catalog, and Categories consistently. Sold works remain included.
- **README refresh (`README.md`):** documented all current routes (including `/privacy`), `favorites`/`vocabulary` data modules, `supabase/migrations/`, room-preview assets, global drag-and-drop ordering, the **Studio** / «Мастерская» entry point, **Mark as read (N)**, and moved `describe-artwork` diagnostics out of Orders into Studio.

## 14.6.2 — Editorial price typography & compact filter panel

- **Price typography (`global.css`, `WorkDetailModal.css`):** softened catalog card prices to `Inter` `600` with `tabular-nums`, and styled modal prices in `Playfair Display` `24px` / `500` with `lining-nums tabular-nums` so digits sit on a clean gallery baseline.
- **Compact filter panel (`global.css`):** tightened filter panel padding, grid/section gaps, footer offset, and pill sizing (`4px 11px`, `13px`) on both desktop and mobile to reduce height before the first row of artworks.

## 14.6.1 — Gallery card rhythm, quieter accents & filter pill clarity

- **Card copy rhythm & modal spacing (`global.css`, `WorkDetailModal.css`, `GalleryPage.tsx`, `HomePage.tsx`):** removed reserved empty height under single-line titles (`min-height`) and in `homeLatestBody`, tightened title-to-meta spacing (`gap: 4px`, `13.5px` meta), omitted empty meta rows, and replaced `margin-top: auto` on `.workDetailActionsBlock` with a tight `8px` offset so the CTA sits directly beneath the description.
- **Quieter gallery hierarchy (`global.css`, `WorkDetailModal.css`):** muted category counters (`.catCount`) from terracotta to `var(--text-soft)`, switched modal prices (`.workDetailPrice`) from bright red to calm `var(--ink)` (`22px`, `600`), and matched card/hero media container backgrounds (`.heroCardMedia`, `.catImg`, `.cardMedia`, `.homeLatestMedia`) to `var(--white)`.
- **Filter pill clarity (`GalleryPage.tsx`, `global.css`):** styled unselected "All" pills with a soft sand highlight (`.isDefaultActive`) so only real active filters use the solid dark `.active` state.

## 14.6.0 — Per-photo room-preview visibility

- **Database migration (`supabase/migrations/20261224_work_images_show_in_room.sql`, `supabase.sql`):** added `show_in_room boolean not null default true` to `work_images` and updated `save_work_with_images` (same signature) to persist `coalesce((x->>'show_in_room')::boolean, true)` for each photo. Run the migration SQL in Supabase before deploying the frontend.
- **Data layer (`types.ts`, `load.ts`, `mutations.ts`, `photoDraft.ts`, `workUpload.ts`, `useWorkEditor.ts`):** loaded and saved `show_in_room` per photo, defaulted new uploads and legacy rows to `true`, and tracked per-photo toggle changes in form dirty detection (`hasWorkFormChanges`).
- **Studio per-photo toggle (`WorkFormModal.tsx`, `PhotosSection.tsx`, `AdminPanel.css`, `i18n.ts`):** added a compact "In room" / «Интерьер» toggle pill on each photo slot for paintings (reusing `IcoRoom`, hidden for non-painting categories).
- **Gallery detail modal (`WorkDetailModal.tsx`):** hid the room-preview button when the active photo has `show_in_room === false`, cleared `roomView` when navigating to such a photo (arrows, thumbnails, or swipe), split button icons (`IcoRoom` for "In room" vs `IcoImage` for "Artwork photo"), and memoized `photos` to satisfy `react-hooks/exhaustive-deps`.

## 14.5.13 — Three square 1:1 interiors with swatch switcher

- **Square room previews (`public/room-wall-light.jpg`, `room-wall-navy.jpg`, `room-wall-console.jpg`):** replaced the landscape `1376×768` room photo (`435 KB`) with three distinct `1024×1024` progressive JPEGs (`95 KB`, `125 KB`, `73 KB` — `293 KB` total): light Scandinavian cream living room (`230 cm` sofa), deep slate-navy living room (`230 cm` cognac leather sofa), and warm blush plaster wall with walnut sideboard (`180 cm` console).
- **Per-room scale geometry (`src/features/gallery/roomScale.ts`, `roomScale.test.ts`):** calibrated `ROOM_PRESETS` against each interior’s measured furniture width and top height, centering paintings at gallery eye level (`targetCenterPct`) so small works hang naturally above the sofa and sideboard vase while tall works still keep generous headroom and exact real-world ratios.
- **Interior switcher (`WorkRoomPreview.tsx`, `WorkDetailModal.tsx`, `WorkDetailModal.css`, `i18n.ts`):** changed `.roomStage` to full-width `1:1` anchored at the bottom (eliminating side cream bars while preserving exact scale and keeping the sofa/rug intact), fixed the mobile `<= 900px` media rule from `1376 / 768` to `1 / 1`, anchored the scale badge bottom-left inside the room frame, added a compact 3-thumbnail switcher bottom-right (localized RU/EN), and enabled horizontal swipe/drag (ignoring vertical scroll gestures) to cycle between the three interiors.

## 14.5.12 — Catalog footer alignment, cleaner About links & Order nav copy

- **Catalog card footer (`src/styles/global.css`):** left-aligned the `• Продана` status badge (matching the Work Picker and Favorites modals), removed `margin-left: auto`, and hid empty `.catCardPriceSlot` containers so sold works without a price sit flush left.
- **Catalog filtered counter (`src/shared/i18n/i18n.ts`):** changed the filtered count wording from `8 из 21 работы` / `8 of 21 works` to `Показано 8 из 21` / `Showing 8 of 21`, and removed the unused `ruWorkGenitive` helper.
- **Header navigation label (`src/shared/i18n/i18n.ts`):** renamed the `/order` nav item from `Контакты` / `Contacts` to `Заказать` / `Order` so it matches the page heading, tab title, and CTAs.
- **About page YouTube links (`src/features/gallery/AboutPage.tsx`, `src/shared/i18n/i18n.ts`, `src/styles/global.css`):** removed the redundant standalone `YouTube-канал →` line and the duplicate `@AnnaZubarart` handle from the bio, keeping one clickable `@AnnaZubarart` link inside the video block with matching bottom spacing (`28px`).
- **Custom order placeholder (`src/shared/i18n/i18n.ts`):** replaced the repetitive `wishesPh` prompt with a concrete example while keeping the beige hint strip to preserve two-column height balance on desktop.
- **Stable background behind artwork modal (`src/useDeepLink.ts`, `src/App.tsx`):** preserved the originating page behind the detail modal when opening a work from inside the app (matching `pageBeforeAdmin`), preventing the background jump to the category gallery and keeping scroll/filters intact on Home, Catalog, and other pages; direct deep links still render the category behind the card, and clicking a style/tag chip from non-gallery pages routes to the work’s category.

## 14.5.11 — Compact mobile Styles & Tags rows & lighter artwork OG previews

- **Vocabulary rows on mobile (`AdminPanel.css`):** switched `.vocabularyRow` under `<= 900px` from a 3-row stacked flex column (where the bulk-select checkbox sat alone above the label) to a compact 2-row CSS Grid placing the checkbox inline with the label on row 1 and the move/edit/delete buttons on row 2. Preserved stacked flex layout for edit/confirm forms and aligned `.vocabularySelectAll` padding/checkbox margin with the row column.
- **Artwork Open Graph previews (`src/workerSeo.ts`, `src/worker.ts`, `src/worker.test.ts`):** switched `og:image` / `twitter:image` on artwork pages to prefer `thumb_url` (~800px, ~76–216 KB) instead of full 1600px JPEGs (670–875 KB), which exceeded WhatsApp’s ~600 KB preview limit and fell back to the favicon. Kept full `image_url` inside Schema.org `VisualArtwork` JSON-LD and bumped the Worker HTML cache key to `v5`.

## 14.5.10 — Crisp AZ. favicon, gallery OG card & social metadata

- **Favicon & Apple touch icon (`public/favicon.svg`, `favicon.ico`, `favicon.png`, `apple-touch-icon.png`):** replaced the colliding stacked `AZ`/`art.` mark with a clean, breathable `AZ.` monogram on `#faf6ef` so it stays crisp down to 16×16 in browser tabs and WhatsApp link previews.
- **Default Open Graph card (`public/og.jpg`):** upgraded the shared 1200×630 preview for Home, Catalog, and section pages from a plain wordmark to an editorial lockup featuring `AZart.`, darker `Art works` contrast (`#5b5750`), and the framed painting _Sunset Over Raging Elements_.
- **Social metadata & cache (`index.html`, `src/workerSeo.ts`, `src/worker.ts`, `src/worker.test.ts`):** added `og:site_name="AZart"`, `og:image:alt`, and `twitter:image:alt` on static/artwork HTML, fixed `favicon.ico` `sizes="16x16 32x32 48x48"`, and bumped the Worker edge HTML cache key to `v4`.

## 14.5.9 — Move mobile "All works" CTA below Latest works

- **Mobile Home “Latest works” (`HomePage.tsx`, `global.css`):** on screens `<= 640px`, hid the header-row “All works →” button (which wrapped between the heading and its red rule) and placed it full-width beneath the 8-work grid with `24px` top spacing.

## 14.5.8 — Unified card hover, warmer secondary text & contextual order hint

- **Unified card lift & subtle image zoom (`global.css`):** brought `.card` (Home “Latest works”) in line with Gallery and category cards (`translateY(-3px)` + soft shadow over `0.2s`), and added a delicate `scale(1.035)` hover zoom on artwork/category photos (guarded by `hover: hover` and `prefers-reduced-motion: no-preference`).
- **Warmer secondary text (`global.css`):** shifted `--text-soft` from neutral `#666666` (`5.33:1`) to warm graphite `#5b5750` (`6.67:1` on the cream canvas).
- **Contextual order wishes placeholder (`OrderPage.tsx`, `i18n.ts`):** switches between shipping/packaging questions when ordering an existing work and size/palette/deadline prompts for custom commissions.

## 14.5.7 — Full-bleed mobile room preview & even thumbnail spacing

- **No bands around mobile room preview (`WorkDetailModal.css`):** switched mobile `.workDetailMedia.workDetailMediaRoom` from a fixed `clamp(230px, 60vw, 360px)` box to exact `aspect-ratio: 1376 / 768` with `height: auto; min-height: 0` (and `container-type: normal` on `.roomPreview`) so the room wall fills edge-to-edge without cream strips or sofa cropping.
- **Symmetric thumbnail spacing (`WorkDetailModal.css`):** removed bottom padding from `.workDetailMedia` whenever `.photoThumbs` follows (`:has(+ .photoThumbs)`) and gave `.photoThumbs` even vertical padding (`16px` on desktop, `12px` on mobile) in both regular photo and room-preview modes.

## 14.5.6 — Prevent Studio reset on browser tab switch

- **Keep Studio mounted across tab refocus & token refresh (`useAuth.ts`):** keyed the `admins` membership check on `sessionUserId` (`session?.user?.id ?? null`) instead of the `Session` object reference, and skipped redundant `setSession` updates when the user ID and access token are unchanged. Switching browser tabs no longer closes open orders, clears checkboxes, or discards unsaved Settings/vocabulary edits.

## 14.5.5 — Studio stability, 12px toolbar controls & bulk vocabulary delete

- **Stable Studio window height (`AdminPanel.css`):** gave `.modalBox.adminWide` a fixed `92vh` / `92dvh` height so switching tabs or filtering categories with fewer works never jumps the modal vertically.
- **12px Studio toolbar controls (`AdminPanel.css`):** updated `.adminSearchWrap input` and `.adminFilterRow select` from `999px` capsules to `12px` radius to match the public catalog search and filter controls.
- **No-jump add form for styles & tags (`VocabularySection.tsx`, `AdminPanel.css`):** moved the inline add form directly beneath the section header (above the list), styled it as a bordered `14px` row (`.vocabularyRowAdd`), autofocused the Russian label field, and added `Enter` to save and `Escape` to cancel.
- **Bulk delete for styles & tags (`useVocabulary.ts`, `VocabularySection.tsx`, `AdminPanel.css`):** added row checkboxes, per-group select-all header row inside each list (keeping the Add button close to the table and checkboxes aligned), and the shared sticky navy bulk-action bar with inline confirmation. Deletes strip keys from every work via `strip_work_attribute` before removing rows, then reload once.

## 14.5.4 — Open catalog filter panel & cleaner count copy

- **Open filter panel (`global.css`):** removed the white rounded box, shadow, and redundant inner divider around `.catFilterPanel`, framing it directly on the cream canvas with thin top/bottom hairline rules (and flush horizontal padding on mobile).
- **Lighter filter controls (`global.css`):** made resting filter and active-filter chips transparent with `--sand-border` outlines so they sit softly on the cream background while keeping `999px` pills for selection chips, and unified `.catSearch` and `.catFilterToggle` to `12px` radius.
- **Cleaner filtered count copy (`i18n.ts`):** shortened `15 работ из 21 работы` / `15 works of 21 works` to `15 из 21 работы` / `15 of 21 works`.

## 14.5.3 — Open editorial About page & clickable YouTube handle

- **Open About biography & process steps (`global.css`):** kept the framed portrait card, removed the white box around `.aboutHeroText` (widened gap to `44px`, tightened reading measure to `62ch`, zeroed mobile padding), and opened the three `How a work is born` columns directly on the cream canvas with a top hairline rule and terracotta serif numerals.
- **Clickable `@AnnaZubarart` links (`AboutPage.tsx`, `global.css`):** linked `@AnnaZubarart` in both the biography and video description directly to the YouTube channel with a subtle editorial `.inlineLink` underline.

## 14.5.2 — Refined mobile footer layout

- **Two-tier mobile footer (`global.css`):** on viewports `<= 640px`, aligned `AZart.` and `Art works` on one baseline, turned social/contact links into a balanced 2×2 grid (eliminating the lone `Write to Anna` wrap), and separated the legal/admin row with a subtle top hairline border (`© 2026 AZart` paired with `Studio`, `Privacy Policy` tucked neatly below at `13px`).

## 14.5.1 — Editorial typography polish & open hero copy

- **Open hero lead & kicker (`global.css`):** turned `.heroBadge` from a bordered pill into a quiet tracked uppercase kicker and removed the redundant white card box around `.heroIntroCard` so the intro copy breathes directly on the warm cream canvas.
- **Refined typography hierarchy (`global.css`, `WorkDetailModal.css`):** switched `.heroStats` labels and `.catCount` to tracked uppercase captions, tightened display tracking on `Playfair Display` headings (`-0.02em` / `-0.025em`), and gave artwork titles slightly stronger presence (`20px` on catalog cards, `22px` on hero card, `32px` in detail view with `-0.015em` tracking).

## 14.5.0 — 12px CTA buttons (site & Studio) & editorial language switcher

- **12px button radius (`global.css`, `FavoritesModal.css`, `AdminPanel.css`):** updated primary/secondary CTA buttons (`.btnDark`, `.btnLight`, `.emptyActions button`, `.orderChooseWork`, favorites modal actions, and Studio action buttons) from `999px` pills to `12px`. Badges, chips, search inputs, segmented tabs, and circular icon buttons stay unchanged.
- **Editorial `EN | RU` switcher (`global.css`):** removed the outer pill capsule from `.langSwitch`, added a subtle `|` divider, and highlighted the active language with brand text color and a `2px` underline matching the active navigation link.

## 14.4.1 — Fix mobile artwork modal top/bottom clipping

- **Dynamic viewport height (`global.css`, `WorkDetailModal.css`):** added `dvh` `max-height` rules alongside `vh` fallbacks so Android Chrome's address bar and navigation bar never push the top or bottom edges of tall modals off-screen.
- **Prevent vertical flex crushing (`WorkDetailModal.css`):** set `flex: 0 0 auto` on `.workDetailGrid`, `.workDetailFooter`, and mobile `.workDetailMedia` so works with longer descriptions or similar-work sections scroll cleanly instead of clipping the artwork and top buttons.

## 14.4.0 — Configurable gallery “Load more” pagination

- **Site setting (`settings.ts`, `settings.test.ts`, `SettingsTab.tsx`, `i18n.ts`):** added `gallery_page_size` to **General settings** with presets `12` / `24` / `36` / `48` / `Show all` (default `24`). No database migration required.
- **Gallery “Load more” (`GalleryPage.tsx`, `App.tsx`, `global.css`):** slices ordered catalog/category results to the configured step, shows a quiet **Showing X of Y** counter with a **Load more (N)** button when more works remain, and resets cleanly when switching categories or filters. Previous/next navigation inside the artwork modal continues to browse all public works.

## 14.3.0 — Smart similarity ranking for sold artwork alternatives

- **Similarity scoring (`similarWorks.ts`, `similarWorks.test.ts`):** replaced plain gallery-order alternatives for sold works with a deterministic score inside the same category: `+3` per shared tag (case-insensitive, deduplicated), `+2` for matching style, and `+1` for comparable surface area (within `1.8×`), keeping gallery order as a stable tie-breaker and fallback. Added unit tests covering ranking, deduplication, and empty-attribute fallback.
- **Honest heading (`WorkDetailModal.tsx`, `i18n.ts`):** shows **"Similar available works"** / **"Похожие работы в наличии"** when recommendations match by style or tag, and keeps **"Available in this category"** / **"В наличии в этой категории"** on fallback.

## 14.2.3 — Mobile Studio edge-to-edge bars & order row fix

- **Mobile Studio full-width bars (`AdminPanel.css`):** aligned `.modalBox.adminWide` mobile padding (`16px 16px 20px`) with the negative margins of `.adminSectionTabs` and `.adminBulkDock`, so both navy bars sit flush edge-to-edge instead of leaving cream side gutters. Added matching `border-radius: 0 0 20px 20px` to `.adminBulkDock`.
- **Mobile order row divider (`AdminPanel.css`):** removed the inherited `border-top` and `padding-top` from `.adminRow.adminOrderRow .adminRowBtns` so no stray line appears above the trash icon.

## 14.2.2 — Remove unused galleryApi & dead i18n keys

- **Removed legacy `galleryApi.ts` and `galleryApi.test.ts`:** superseded earlier by `src/data/works/api/` (`client.ts`, `load.ts`, `mutations.ts`, `files.ts`).
- **Removed 33 unused i18n keys in both RU and EN (`src/shared/i18n/i18n.ts`):** cleaned up dead strings with zero references across `src/`, `scripts/`, and `supabase/` (keeping RU and EN strictly in sync).

## 14.2.1 — Unified breakpoints & normalized integer type scale

- **Breakpoints unified to 3 tiers (`global.css`, `WorkDetailModal.css`, `FavoritesModal.css`, `AdminPanel.css`):** collapsed `420px`, `480px`, `600px`, `720px`, and `760px` into `640px` (leaving `640px` / `900px` / `1024px`). Replaced the `420px` `.orderRight` padding rule with fluid `clamp(12px, 4vw, 24px)`. Moving `.aboutHero` from `760px` to `640px` also keeps the two-column layout on ~760px tablets instead of stretching the portrait full-width.
- **Type scale cleanup (all 4 CSS files):** eliminated every fractional `.5px` size (`11.5`, `12.5`, `13.5`, `14.5`, `15.5`, `17.5`) and folded stray near-duplicate sizes (`19/21 -> 20`, `34 -> 36`, `40 -> 38`, `42 -> 44`, `46 -> 48`). True micro-badges and uppercase labels stay at `12px`; readable body, hints, buttons, and metadata move up to `13–14px`.

## 14.2.0 — Integer artwork price & site-wide currency setting

- **Integer price storage (`supabase.sql`, `src/shared/core/types.ts`, `src/shared/lib/price.ts`):** changed `gallery.price` from `text` to `integer` (`NULL` = Price on request, `check (price is null or price > 0)`), updated `save_work_with_images` RPC signature to `p_price integer`, and added `parsePrice` / `formatPrice` helpers using `Intl.NumberFormat`.
- **Site currency & unified Settings card (`src/data/settings/settings.ts`, `SettingsTab.tsx`, `AdminPanel.css`, `i18n.ts`):** added a site-wide `currency` setting (`USD` / `EUR` / `ILS`, defaulting to `USD`) with a compact select, grouped About video + currency into a single **General settings** card with one Save button, and replaced the floating status text with an inline auto-clearing badge beside the button.
- **UI & form integration (`PublishSection.tsx`, `WorksTab.tsx`, `GalleryPage.tsx`, `WorkDetailModal.tsx`, `FavoritesModal.tsx`, `OrderPage.tsx`, `useOrderForm.ts`, `favorites.ts`):** switched the admin price input to a positive integer field labeled with the active currency symbol and formatted prices across catalog, detail, similar works, favorites, order picker, and inquiry messages.
- **Worker SEO (`workerSeo.ts`, `worker.ts`):** replaced text `parsePriceOffer` with `buildPriceOffer(price, currency)`, loaded `currency` from `site_settings` (cached), and bumped OG cache keys to `v3`.

## 14.1.3 — Card keyboard guard, shared Back/Forward, honest email copy & URL search

- **Card keyboard navigation (`HomePage.tsx`, `GalleryPage.tsx`):** ignored bubbled `Enter`/`Space` events from nested interactive controls (`e.target !== e.currentTarget`), so keyboard activation of the favorite button no longer opens the artwork modal or blocks button clicks.
- **Shared favorites Back/Forward (`favorites.ts`, `useFavorites.ts`, `favorites.test.ts`):** extracted `resolveSharedFavPopstate` and updated `popstate` handling so navigating Back to a URL without `?fav=` clears shared mode and closes the shared modal, while navigating Forward restores it. Added unit tests covering Back, Forward, and personal favorites.
- **Honest email copy (`useOrderForm.ts`, `OrderPage.tsx`, `PrivacyPage.tsx`):** only show the copied confirmation after `navigator.clipboard.writeText` resolves; on failure or unavailable Clipboard API, reveal the email address directly on the button so visitors can copy it manually.
- **Search query in URL (`galleryFilters.ts`, `GalleryPage.tsx`, `galleryFilters.test.ts`):** synced the trimmed gallery search query with `?q=` via `replaceState`, reload, and `popstate`, with round-trip unit tests.

## 14.1.2 — Optical top spacing & uniform footer gap on all pages

- **Optical top balance on Home (`global.css`):** compensated the internal Playfair Display ascender space above `52px`/`38px` section headings (`padding-top: 62px` on desktop, `41px` on mobile in `.homeGalleryBand` and `.homeLatestSection`), so the visual gap above **Gallery** and **Latest works** matches the `72px`/`48px` gap below their cards.
- **Uniform footer distance on every page (`global.css`):** removed trailing bottom margins from the last element on Catalog (`.grid`, `.emptyState`), Order (`.orderDirect`), and About (`.aboutVideo`), making `.siteFooter` (`72px` desktop / `48px` mobile) the single source of truth across Home, Catalog, About, Order, and Privacy.

## 14.1.1 — Uniform Home page section spacing

- **Home vertical rhythm (`global.css`):** unified every gap between Home page sections and borders to `72px` on desktop (`48px` on mobile): `.heroDemo` bottom (`40+44px -> 72px`), `.homeGalleryBand` top/bottom (`72/80px -> 72px`), `.homeLatestSection` top (`68px -> 72px`), and `.homeLatestGrid` → `.siteFooter` (`24+72px -> 72px`).
- **Header nav focus polish (`global.css`):** added slight rounding and offset to `nav button:focus-visible` so the keyboard ring sits cleanly around the label and underline.

## 14.1.0 — Contrast, keyboard focus, heading typography & CSS cleanup

Accessibility, typography, and CSS housekeeping pass after the 14.0.0 redesign:

- **AA contrast & readability (`global.css`, `AdminPanel.css`, `WorkDetailModal.css`, `FavoritesModal.css`):** introduced `--brand-text: #c9261a` (5.18:1 on `--bg`) for normal-size red text while keeping `--brand: #e62e1b` for fills, borders, and large display marks; darkened `--terracotta` to `#a44d2e` (5.32:1); consolidated low-contrast secondary text tokens (`--muted`, `--muted-2`, `--gray`, `--gray-light`, `--brown-muted`, `--sand-text`) into `--text-soft: #666666` (5.33:1); fixed faint order-form placeholders (`opacity: 0.5` -> `1`); bumped remaining `10.5–11px` labels up to `11.5–12px`.
- **Keyboard focus (`global.css`, `AdminPanel.css`):** added a global `:focus-visible` outline (`2px solid var(--navy)`) across the site and crisp focus rings on `.catSearch`, login, work form, and settings inputs.
- **Heading typography (`global.css`, `i18n.ts`):** added `text-wrap: balance` on `h1, h2, h3` and non-breaking spaces (`\u00a0`) after short Russian prepositions in `heroTitleA`, `orderTitle`, and `featuredSub`.
- **CSS token & dead-code cleanup:** reduced `:root` from `81` variables down to `38` semantic tokens (`0` unused, `0` raw hex colors outside `:root`, fixed `3` pre-existing undefined variable references `--text` and `--font-head`), removed `17` unused CSS classes (`.ytBtn`, `.navYt`, `.cardArrow`, `.cardPrice`, `.cardStatusBottom`, `.cardDimsNote`, `.catTitleRow`, `.featuredSubRow`, `.orderSticker`, `.orderPickerSold`, `.orderPickerFav*`, `.btnDanger`, `.adminFlags`, `.adminFlag.noDims`, `.statusSold`), and merged duplicate selectors across all stylesheets (`6,206 -> 5,929` lines).

## 14.0.0 — Complete site & Workshop redesign (Settings & Orders)

Marks the completion of the full visual redesign across the public site and every screen of the Workshop admin panel.

- **Settings & Vocabulary (`SettingsTab.tsx`, `VocabularySection.tsx`, `AdminPanel.css`):** moved the compact `38px` **Save** button directly inside the video URL card (replacing the giant full-width red bar between cards), disabled it when unchanged, removed the noisy repeated **Active** pill (showing only muted `inactive` when off), replaced all emojis and text arrows with linear SVG icons (`IcoArrowUp`, `IcoArrowDown`, `IcoEdit`, `IcoTrash`, `IcoPlus`), unified **Add style / Add tag** and inline edit controls to crisp `36–38px` heights, and wrapped vocabulary items in a clean bordered list with hairline dividers.
- **Orders list & bulk dock (`OrdersTab.tsx`, `OrderBulkBar.tsx`, `AdminPanel.css`):** added the search icon, replaced the repeated **Read** badge with a quiet unread-only `● New` indicator, showed the short request date inline, replaced the text **Delete** button with a circular `IcoTrash` icon, fixed the mobile orders grid (removing the empty thumbnail gap), and moved bulk order actions into the same `var(--navy)` sticky bottom dock used in **Works** (shown only when orders are selected).
- **Order detail modal (`OrderDetailModal.tsx`, `AdminPanel.css`):** fixed the stretched grey status bar in the header into a compact inline badge beside the sender name, removed the duplicate **Status** metadata row, unified the header (`--bg`), bordered message card, and `var(--navy)` footer with `38px` action buttons and `IcoTrash`, and removed the inline budget color style.
- **Polish & Order confirmation (`AdminPanel.css`, `OrderPage.tsx`, `global.css`, `i18n.ts`):** locked desktop admin tab bar height (`60px`) so switching to **Settings** never jumps, cleaned default browser focus outlines on tabs in favor of subtle `:focus-visible` rings, and refreshed the order-sent banner (rounded `20px` card, SVG check icon, compact `40px` **New request** button, and accurate copy with no future tense or "Price on request").
- No database schema changes or SQL migration required.

## 13.19.0 — Add/Edit work modal redesign

- **Unified modal geometry & footer (`WorkFormModal.tsx`, `AdminPanel.css`):** aligned the Add/Edit work modal with the main admin panel (`1240px` width, `max-height: 92vh`, `var(--bg)` shell, clean header with bordered `×` inside the header row, and full-width `var(--navy)` sticky footer with matching `38px` pill actions and a quiet disabled state when there are no unsaved changes).
- **Visual studio column on the left (`PreviewColumn.tsx`, `PhotosSection.tsx`, `icons.tsx`):** moved photo upload, the 3-slot reorder grid, and AI generation directly into the left column beneath the uncropped `object-fit: contain` preview (turning the empty state into a single clickable drag-and-drop zone so users no longer scroll past the entire form to upload a photo), replaced all emojis with monochrome SVG icons (`IcoImage`, `IcoUpload`, `IcoSparkles`, `IcoArrowLeft`, `IcoArrowRight`, `IcoTrash`), switched photo controls to compact icon buttons, and styled **Generate title and description** as a calm secondary `--navy` action so it never competes with **Save**.
- **Tighter, calmer form (`WorkFormModal.tsx`, `AttributesSection.tsx`, `PublishSection.tsx`, `i18n.ts`):** consolidated 7 sections into 3 (**Main**, **Descriptions**, **Publishing & dimensions**), paired **Style** beside **Category**, switched active tag chips to `--ink`, placed **Width / Height / Depth** in one 3-column row, softened the description textareas, and removed the sparkle emoji from `describeAi`.
- No database schema changes or SQL migration required.

## 13.18.0 — Admin header & Works tab redesign

- **Compact full-width admin header & monochrome SVG icons (`AdminPanel.tsx`, `AdminPanel.css`, `icons.tsx`):** widened the admin modal to match the site's `1240px` container, moved the signed-in email/avatar + logout into the center of the top row between **Workshop / Мастерская** (with version underneath) and `×` to cut header height on desktop (wrapping neatly to 2 rows on mobile), sized **Add work** to match the compact `38px` pill height of **Clear selection**, and replaced system emojis across tabs, actions, and empty state with crisp linear SVG icons (`IcoImage`, `IcoMail`, `IcoSettings`, `IcoPlus`, `IcoEdit`, `IcoTrash`, `IcoArrowUp`, `IcoArrowDown`, `IcoPalette`).
- **Compact, scannable Works list (`WorksTab.tsx`, `AdminPanel.css`):** removed the noisy **No dimensions** label from the list rows, merged category, status, and price into one calm meta line aligned with the public site (bold `--ink` price, calm `text-soft` "Price on request", `● Sold` with optional strikethrough price and no "Price on request"), made the whole row clickable to edit, and calmed delete actions to subtle circular trash icons that tint red on hover.
- **Better mobile Works cards (`WorksTab.tsx`, `AdminPanel.css`):** switched to a clean 2-row grid (checkbox + `56px` thumbnail + full-width wrapping title/meta on top, single balanced `↑ ↓` / **Edit** / trash bar below) and hid the drag handle on touch-width screens.
- **Navy sticky bottom bulk action bar (`WorksTab.tsx`, `AdminPanel.css`):** showed **Delete selected (N)** and **Clear selection** in a high-contrast `var(--navy)` sticky bottom dock matching the header bar only when at least one work is selected.
- No database schema changes or SQL migration required.

## 13.17.1 — Mobile fixes, Turnstile language & seamless navigation

- **Seamless keyboard & swipe navigation (`WorkDetailModal.tsx`):** plain `← / →` keys and horizontal swipes now walk through all photos inside a work and seamlessly cross into the **next work** (at its first photo) or **previous work** (at its last photo) at the edges, instead of looping forever inside a multi-photo work. `Shift + ←/→`, in-image arrows, and fullscreen zoom stay inside the current work.
- **Mobile menu divider (`global.css`):** removed the stray bottom border beneath the **EN / RU** language switcher inside the mobile navigation drawer.
- **Turnstile language & narrow mobile width (`global.css`, `useTurnstile.ts`, `useOrderForm.ts`):** kept Turnstile free of any extra wrapper box so it stays clean and flush, eased `.orderRight` side padding on very narrow phones (`≤420px`), and passed `language: lang` so EN pages render English text instead of wrapping Russian links inside `65px`.
- **Direct-contact banner on mobile (`global.css`):** made **Copy email / Скопировать email** full width on `≤640px` so all three social icon buttons sit cleanly together in a row underneath.
- **Privacy Policy heading on mobile (`global.css`):** scaled `.privacyPage .catTitle` fluidly with `clamp(23px, 6.8vw, 38px)` and `overflow-wrap: anywhere` so **Политика конфиденциальности** fits cleanly on narrow screens.
- No database schema changes or SQL migration required.

## 13.17.0 — About page refinement, portrait card & first-person bio

- **Portrait card & warmer first-person bio (`AboutPage.tsx`, `global.css`, `i18n.ts`, `public/about-anna.jpg`):** replaced the circular portrait with a bright border with a clean rounded gallery card (`276px`, soft white frame + shadow, square `800×800` cropped portrait with zero contour or corner artifacts, and **Анна Зубарь / цвет, поток и настроение** · **Anna Zubar / colour, flow & mood** caption), rewrote the three bio paragraphs in warm first person (RU & EN), balanced the bio card reading measure (`max-width: 72ch`), and removed the redundant beige uniqueness quote box that repeated the bio and step 3.
- **Editorial section rhythm (`AboutPage.tsx`, `global.css`):** added consistent short brand rules under **How a work is born** and **The process on video** matching the rest of the site, and toned down the step numbers (`1 / 2 / 3`) to calm `--muted-2`.
- **Two-column video & CTA layout (`AboutPage.tsx`, `global.css`, `i18n.ts`):** paired the YouTube embed (`1.45fr`) beside a calm description column (`1fr`) on desktop (stacking cleanly on mobile/tablet) so the player no longer dominates the full viewport, fixed the stray underline on `.btnLight` links (including **YouTube channel →**), and replaced the casual secondary CTA label with **Заказать работу / Commission a work** (`aboutOrderCta`).
- No database schema changes or SQL migration required.

## 13.16.0 — Order page, work picker & FAQ cleanup

- **Calmer order form (`OrderPage.tsx`, `global.css`, `i18n.ts`):** removed the technical "request will go to email / price on request" line beneath **Submit** (keeping the privacy notice), replaced the red **No obligation** sticker with a quiet subtitle under the form heading, switched active order-type pills to calm `--ink` so **Submit** is the sole bright accent button, tightened the **Wishes** textarea height (`192px → 112px`), and removed the redundant outer box around the Turnstile widget.
- **Unified work picker & selected-work card (`OrderPage.tsx`, `global.css`):** dropped the redundant eyebrow and duplicate **From your favorites** strip (favorite works already appear first with hearts in the grid), switched active category pills to calm `--ink`, and aligned status/price styling with the rest of the site (no redundant "Available" label; bold dark price, calm `text-soft` "Price on request", or `● Sold` with muted strikethrough price when set).
- **FAQ & direct-contact banner (`OrderPage.tsx`, `i18n.ts`):** removed the redundant red **FAQ** eyebrow above **Frequently asked questions** and shortened the banner CTA button to **Copy email / Скопировать email**.
- No database schema changes or SQL migration required.

## 13.15.0 — Two-column artwork popup & unified sold-only status

- **Larger two-column desktop artwork popup (`WorkDetailModal.tsx`, `WorkDetailModal.css`):** aligned the popup to the `1240px` site container (`1.4fr / 0.85fr`) with a soft gallery matte and subtle artwork shadow (no harsh side stripes), uncropped **View in room** sofa scaling (`min(...)` fit preserving true artwork-to-sofa proportions), and clean responsive stacking on mobile.
- **Cleaner media controls, specs & action hierarchy (`WorkDetailModal.tsx`, `WorkDetailModal.css`):** removed the redundant `1 / 3` counter overlay and dots row, added comfortable bottom padding to thumbnails with warm brand active highlight (`--brand`, dimmed inactive), separated **Size / Style / Tags** into aligned editorial rows between hairline dividers, accented real prices (`26px` brand bold), and placed circular **Favorite**, **Share**, and **YouTube** icon buttons together right next to the primary CTA.
- **Unified status & price language everywhere (`GalleryPage.tsx`, `WorkDetailModal.tsx`, `WorkDetailModal.css`):** removed the redundant **Available** indicator from catalog cards so only **Sold** shows a status marker (subtle red dot + calm `text-soft` label, plus muted strikethrough price when present). Standardized real prices to bold dark `--ink` and "Price on request" to calm `text-soft` across catalog cards, the artwork popup header, and the "Available in this category" strip.
- **Mobile popup & Favorites cleanup (`WorkDetailModal.css`, `FavoritesModal.tsx`, `FavoritesModal.css`):** stacked the primary CTA full-width above the centered icon buttons on small phones (no wrapped two-line button), hid photo carousel arrows on mobile (swipe + thumbnails remain) and shrunk corner controls to reduce canvas clutter. Removed the redundant **AZart** eyebrow in **Favorites**, fixed sold rows so they show `● Sold` (and muted strikethrough price if set) instead of "Price on request", dropped redundant "Available" labels, softened row remove buttons, and made **Clear** a quiet underlined link.
- No database schema changes or SQL migration required.

## 13.14.0 — Clean gallery filters & unified catalog cards

- **Calm single-row toolbar & collapsible filter panel (`GalleryPage.tsx`, `icons.tsx`, `global.css`, `i18n.ts`):** replaced the 17 always-visible pills and three orange "All" buttons with a single toolbar row (work count left, search input with icon + **Filters** toggle button with active count badge right), an expandable white filter panel with neutral ink active states, and removable active filter chips shown beneath the toolbar when the panel is closed (avoiding duplication while editing).
- **Unified 4-column gallery cards with prices (`GalleryPage.tsx`, `global.css`):** aligned Catalog and category grids with the Home page (4 columns desktop, square `object-fit: cover` media, hover-only heart on desktop / always visible on mobile, no corner arrow badge, title + `style · tags · dimensions` via shared `DimsLine` with lighter/smaller secondary arrows and hover tooltips, no truncated 3-line descriptions). Split the bottom card row cleanly between price (left: bold dark price, calm `text-soft` "Price on request", or muted strikethrough price when sold) and availability status (right: gallery-style status dot — green for **Available**, red dot with calm `text-soft` label for **Sold**).
- **Russian pluralization fix (`i18n.ts`):** fixed `worksCount` / `worksCountFiltered` so numbers like 21 and 22 render correctly (`21 работа`, `22 работы`, `5 работ из 21 работы`).
- No database schema changes or SQL migration required.

## 13.13.0 — Home page & navigation redesign

- **Header labels & layout stability (`i18n.ts`, `Header.tsx`, `global.css`):** renamed **Каталог / Catalog** to **Все работы / All works** and **Разное / Various** to **Арт-объекты / Art objects** (including the admin sorting hint). Always reserves space for the favorites heart button so the header never shifts when items are saved.
- **Hero copy, stats & clean card (`HomePage.tsx`, `i18n.ts`, `workMetaLine.ts`):** updated EN headline (_has a life of its own_), both RU/EN intro paragraphs, and stats (`publicWorks.length` in gallery with a one-time-per-session smooth count-up respecting `prefers-reduced-motion`, `3` directions, `0` repeats). Removed quotes, description, price, and Sold from the hero card; added a single optional `style · tags · dimensions` line and hover-only arrow/heart on desktop (heart always visible on mobile).
- **Full-bleed Gallery band (`App.tsx`, `HomePage.tsx`, `global.css`):** placed the Gallery section on an edge-to-edge white band with a larger serif heading, orange rule, extra breathing room, compact category cards without trailing whitespace, and muted work counts placed under each category title.
- **8 Latest works without hero duplicate (`config.ts`, `App.tsx`, `HomePage.tsx`, `global.css`):** expanded Latest works to 8 newest items excluding the hero work, using square `object-fit: contain` thumbnails (full artwork visible without cropping), uniform caption heights with title + `style · tags · dimensions` only (no descriptions, prices, Sold, or "Size not specified"), and the same hover/mobile heart behavior. Pointed the **All works →** button to `/catalog`.
- **Header/footer cleanup (`Header.tsx`, `App.tsx`, `i18n.ts`):** removed the YouTube button from the header, simplified the footer link to `YouTube` (no handle), and renamed the footer admin link to **Мастерская / Studio** even when signed out (showing `(v<version>)` when signed in).
- **Home visual polish (`HomePage.tsx`, `global.css`):** added comfortable top spacing above the hero, filled Latest works square cards edge-to-edge (`object-fit: cover`), aligned Latest works heading/rule/subtitle styling identically to Gallery, allowed the `style · tags · dimensions` caption to wrap cleanly onto two lines so dimensions are never truncated, removed arrow badges from hero and Latest works cards, aligned the **All works →** button with the **Latest works** heading row so spacing above and below the subtitle matches **Gallery** identically, standardized simple body/meta/subtitle/stats copy to `--text-soft`, tightened Latest works captions to a compact equal-height block (`min-height: 100px`, no extra gap between 1-line titles and dimensions, 1 reserved meta line), and added shared `DimsLine` with spaced `↔ 30 ↕ 30 ↗ 2 см` formatting, lighter/smaller secondary arrows, and hover tooltips directly above every arrow.
- **Tests (`workMetaLine.test.ts`, `pageTitle.test.ts`):** added unit tests for the metadata line helper and updated localized catalog title assertions.
- No database schema changes or SQL migration required.

## 13.12.0 — Bilingual Privacy Policy (/privacy)

- **Privacy Policy page (`PrivacyPage.tsx`, `router.ts`, `pageTitle.ts`, `i18n.ts`):** added a full-width RU/EN `/privacy` page explaining order inquiry data, processing services (Supabase, Resend, Cloudflare Turnstile), local-only browser storage (`azart-lang`, `azart_favorites_v1`, `youtube-nocookie.com`, no tracking cookies or cookie banner), and data deletion requests via the order form, Telegram, or an obfuscated copy-email button (no plaintext email exposed to bots).
- **Editorial text cards (`HomePage.tsx`, `global.css`):** styled the homepage intro copy (`.heroIntroCard`) and About bio block (`.aboutHeroText`) as clean white rounded cards matching the rest of the gallery.
- **Compact footer & order form notice (`App.tsx`, `OrderPage.tsx`, `global.css`):** added a `/privacy` link in a compact footer and a clickable privacy notice directly beneath the order submit button.
- **SEO & tests (`wrangler.jsonc`, `workerSeo.ts`, `router.test.ts`, `pageTitle.test.ts`, `worker.test.ts`):** registered `/privacy` in Worker routing, canonical/Schema.org metadata, sitemap entries, and unit tests.
- No database schema changes or SQL migration required.

## 13.11.0 — Reorderable work photos & dirty-state Save button in Admin

- **Photo reordering (`photoDraft.ts`, `PhotosSection.tsx`, `workUpload.ts`):** existing and newly added photos in `WorkFormModal` share a single ordered list with drag-and-drop and `←` / `→` buttons. Slot #1 is marked **Cover** and updates the live sticky preview, AI description source, and saved gallery cover (`save_work_with_images`) in one transaction.
- **Dirty-state Save button (`useWorkEditor.ts`, `WorkFormModal.tsx`):** when editing an existing work, the **Save** button is enabled only when form fields, style/tags, photo list, or photo order actually differ from the initial state (returning a changed field or photo order back disables **Save** again).
- **Tests (`photoDraft.test.ts`, `workUpload.test.ts`):** added unit tests for draft photo ordering, interleaved cover uploads, and dirty-state detection.
- No database schema changes or SQL migration required.

## 13.10.0 — Order page step refinement and shipping/care FAQ

- **Order steps (`i18n.ts`, `OrderPage.tsx`):** replaced step 3 ("fluid art cannot be repeated exactly") with the natural final step covering creation, finished artwork photos, and protective delivery.
- **Shipping, packaging & care FAQ (`OrderPage.tsx`, `global.css`, `i18n.ts`):** added a localized RU/EN 5-item FAQ accordion below the order section covering custom lead/drying times, international shipping, packaging for canvases and stones, artwork care, and repeating sold fluid-art pieces.
- No database schema changes or SQL migration required.

## 13.9.0 — Buyer favorites (♡), shareable selections, and order integration

- **Favorites storage & sharing (`favorites.ts`, `useFavorites.ts`):** visitors can save up to 24 works locally in `localStorage` (`azart_favorites_v1`), automatically pruning deleted or hidden items once the catalog loads.
- **Heart toggles & header badge (`Header.tsx`, `HomePage.tsx`, `GalleryPage.tsx`, `WorkDetailModal.tsx`):** adds heart buttons on home/category cards and inside the work detail modal, plus a `♡ N` button in the header whenever at least one artwork is saved.
- **Favorites modal & shared `?fav=` links (`FavoritesModal.tsx`):** lists saved works with thumbnails, availability, price, removal, and a **Share selection** button generating `/catalog?fav=...`. Opening a shared link previews the shared selection without overwriting the visitor's own saved items and lets them save it with one click.
- **Order form integration (`useOrderForm.ts`, `OrderPage.tsx`):** clicking **Inquire about selected** opens `/order` (selecting a single available work directly, triggering the similar-work flow if a single sold work is selected, or prefilling a formatted selection list in custom-order mode for multiple works). The order artwork picker also surfaces saved favorites at the top.
- **Tests (`favorites.test.ts`):** added unit tests for storage caps/pruning, `?fav=` URL parsing/building, and localized order message generation.
- No database schema changes or SQL migration required.

## 13.8.0 — Search engine SEO: sitemap.xml, robots.txt, and Schema.org JSON-LD

- **`public/robots.txt`:** allows crawling public gallery routes, disallows `/admin`, and points crawlers to `https://annazubar.com/sitemap.xml`.
- **Dynamic `/sitemap.xml` (`worker.ts`, `workerSeo.ts`):** serves an edge-cached XML sitemap containing all static pages (`/`, `/catalog`, `/paintings`, `/stones`, `/various`, `/about`, `/order`) plus all non-hidden artworks using canonical slug/ID resolution, `<lastmod>`, and `<image:image>` tags. Falls back to static routes if Supabase is unavailable.
- **Schema.org JSON-LD & per-page canonicals (`workerSeo.ts`, `wrangler.jsonc`):** artwork detail pages embed `VisualArtwork` (with dimensions, availability `InStock`/`SoldOut`, and parsed price when formatted with currency) plus `BreadcrumbList`; public static routes receive per-page `<title>`, `description`, `og:*`, `<link rel="canonical">`, and `ArtGallery` / `CollectionPage` / `ProfilePage` / `ContactPage` structured data. `run_worker_first` in `wrangler.jsonc` covers public HTML routes and `/sitemap.xml` while keeping `/admin` and static assets directly on Static Assets.
- **Tests (`worker.test.ts`):** expanded Worker SEO unit tests covering JSON-LD, price parsing, XSS escaping, static route metadata, and sitemap XML generation.
- No database schema changes or SQL migration required.

## 13.7.0 — Client email confirmation auto-reply on order submission

- **Buyer confirmation email (`send-order-email`):** when the `contact` field contains a valid email address, the Edge Function now sends a clean RU/EN confirmation email ("Заявка принята" / "Request received") with the request summary (artwork, budget if provided, contact, message), `reply_to` pointed at `ADMIN_EMAIL`, and HTML-escaped fields. **Redeploy the function:** `supabase functions deploy send-order-email`.
- **Verified sender support (`RESEND_FROM`):** reads an optional `RESEND_FROM` secret (defaulting to `AZart <onboarding@resend.dev>`). Because Resend restricts `onboarding@resend.dev` to the account owner address, external buyer auto-replies activate automatically once `RESEND_FROM` is set to a verified domain sender; until then, external auto-replies are skipped without errors while Anna's email and order persistence continue normally. Sets `reply_to` on Anna's notification email too when the buyer supplied an email.
- **Email helpers & tests (`client-email.ts`):** extracts and validates email addresses from free-text contacts (ignoring phone numbers and `@telegram` handles), escapes HTML, builds localized text + HTML templates, and checks sender readiness. Added 5 Deno tests in `client-email.test.ts` (46 total Deno tests).
- No database schema changes or SQL migration required.

## 13.6.5 — Vocabulary rows match the Works list

- **Settings → Styles and tags:** style and tag rows now use the same controls
  as the Works list — pill buttons for move up/down, edit (✏️) and delete
  (🗑️, danger), instead of the small plain buttons. The section title order
  is now "Styles and tags", matching the lists below it.
- **Drag-and-drop reorder:** vocabulary rows can be dragged by the ⋮⋮ handle
  onto another row of the same list, swapping their order, exactly like
  works. The arrows keep working.
- **Active badge:** the "Active" label now uses the same badge shape as
  "New" in Orders, in green; "Inactive" uses the muted "Read" style.
- **Bug fix:** deactivating (or renaming/reordering) a style/tag in Settings
  now updates the gallery filters immediately; the public vocabulary was
  loaded only once at startup and stayed stale until a page reload.
- **Settings:** the divider line above the general settings Save button is
  removed. Add/Save/Cancel vocabulary buttons match the general Save height.
- No database schema changes or SQL migration required.

## 13.6.4 — AI description picks the style and tags

- **`describe-artwork`:** the prompt now asks Gemini for `style_key` and
  `tag_keys` from the vocabulary, in addition to the title and descriptions;
  the model must pick them from the vocabulary the function sends, never
  invent keys. **Redeploy the function:**
  `supabase functions deploy describe-artwork`.
- **Prompt hardening:** the model must describe only what is actually visible —
  no invented objects, no generic gardens, no abstract endings ("atmosphere",
  "solitude", "fairytale coziness"); ambiguous small details are described by
  shape and color ("yellow dots") instead of being named petals, stars or snow.
- **Work form:** the generated style and tags are now inserted into the form
  (style dropdown, tag chips) together with the title and descriptions; an
  empty answer keeps the form's existing style and tags.
- **Tests:** `describeArtwork.test.ts` covers the new fields, including an
  answer without style/tags keeping the form's values.
- No database schema changes or SQL migration required.

## 13.6.3 — Clickable style and tags in the work detail card

- Work detail card: the work's style and tags now show as one compact
  line of links to the right of the dimensions, right-aligned;
  clicking a link closes the card
  and applies only that filter in the gallery (status, size and search
  reset).
- From the home page, clicking a link goes to the work's category with
  the filter applied; on a category page the filter applies in place.
- The filter also lands in the URL as `?style=...` / `?tag=...`, so a
  copied or reloaded link reopens the same filter, and Back returns to
  the page the card was opened from instead of to the card.
- The request and the query-string mapping are pure helpers in
  `galleryFilters.ts`, covered by unit tests.

## 13.6.2 — Gallery filters by style and tags

- Category pages: new style filter (one style) and tag filter (several tags,
  a work matches if it has any of them); works without a style appear only
  with the "All" style filter.
- The name search also matches style and tag labels in both languages, so a
  visitor can find works by tag ("sea", "море") as well as by title.
- Filter groups show only active vocabulary entries; the vocabulary is
  loaded on public gallery pages (read-only).

## 13.6.1 — Style and tags picker in the work form

- Work form: a style dropdown (one style) and tag chips (several tags) from the
  vocabulary; saving stores style_key / tag_keys on the work.
- Deleting a vocabulary entry first strips its key from every work
  (strip_work_attribute), so no work keeps a reference to a deleted entry.
- The vocabulary is loaded once in App when the admin area opens and shared by
  the Settings tab and the work form.

## 13.6.0 — Tags and styles vocabulary (admin dictionary)

- New `work_attributes` table: the editable dictionary of styles and tags
  (kind, immutable key, Russian/English labels, sort order, is_active).
- Admin → Settings → Vocabulary: add, edit, deactivate, and delete styles
  and tags; labels are editable, keys are immutable.
- RLS: vocabulary readable by everyone, writable only by admins.
- Seed vocabulary: 5 styles (Abstract, Fluid art, Landscape, Still life,
  Portrait) and 5 tags (Flowers, Tree, Cat, Sea, Mountains).
- Fix: vocabulary upsert uses the composite conflict target `(kind, key)` —
  the same slug may exist once as a style and once as a tag.

## 13.5.0 — Visual artwork picker and clearer order form

- **Visual artwork selection:** replaces the plain work dropdown in the order form with an image-based picker, including search and category filters. The selected artwork is shown with its image, title, availability status, and price.
- **Ready work vs. custom commission:** the form keeps the custom-order option separate. The budget field is shown only for custom commissions; it is hidden for selected existing artworks, whose listed price (or price-on-request status) is displayed instead.
- **Order submission:** the budget value is sent only for custom orders, so a previously entered budget cannot accidentally accompany a request for an existing artwork.
- **Translations and tests:** adds matching Russian and English picker text and coverage for budget handling in ready-work and custom-order requests.
- No database schema changes or SQL migration required.

## 13.4.0 — Sold-work order flow and available category suggestions

- **Sold-work order CTA (`WorkDetailModal`):** when a work has status `sold`, the action button now reads "Order similar" / "Заказать похожую" instead of hiding. Clicking it opens `/order` with the custom-work option selected and prefills the wishes textarea ("Понравилась работа «…», хочу похожую" / "I liked "…", I would like a similar artwork") while preserving any user-edited text and clearing the auto-note if the visitor switches to an available work.
- **Available alternatives (`similarWorks.ts`):** sold works display up to 3 available works from the same category below the CTA so visitors can jump directly into an available piece without losing context; switching cards scrolls the modal back to the top.
- **Tests:** 175 (was 171): added unit tests in `similarWorks.test.ts` and `orderSubmit.test.ts` (`buildSimilarOrderMessage`).
- No database schema changes or SQL migration required.

## 13.3.0 — In-room scale preview for paintings

- **In-room painting preview (`WorkRoomPreview`):** adds an "In room" / "В интерьере" toggle button in `WorkDetailModal` for paintings (`category === 'paintings'`) with valid dimensions, rendering the artwork proportionally over `public/room-wall.jpg` with depth-based shadow and a scale badge referencing the 230 cm sofa. Switching works resets to the photo view; carousel controls and zoom are hidden while the room preview is active.
- **Scale math (`roomScale.ts`):** computes percentage width, height, and vertical offset relative to the room wall (`272 × 152 cm`, `230 cm` sofa), lowering tall paintings slightly above the sofa and scaling oversized paintings uniformly so aspect ratio is always preserved. Works in `stones` and `various`, as well as works without dimensions, are unchanged.
- **Full-bleed room layout:** uses container-query `cover` sizing in `WorkDetailModal.css` with top-aligned room framing and mobile-tuned height so `public/room-wall.jpg` fills the media area without top or bottom bars.
- **i18n & icons:** adds RU/EN strings (`viewInRoom`, `viewPhoto`, `roomSofaRef`) in `i18n.ts` and `IcoRoom` in `icons.tsx`.
- **Tests:** 171 (was 168): added unit tests in `roomScale.test.ts` covering category filtering, aspect ratio preservation, tall/oversized clamping, and depth shadow mapping.
- No database schema changes or SQL migration required.

## 13.2.0 — Fullscreen photo zoom lightbox and mobile share button

- **Photo zoom lightbox (`WorkLightbox`):** clicking a photo or the zoom button in `WorkDetailModal` opens a fullscreen viewer with zoom controls (`−`, percentage reset, `+`, `✕`), scroll-wheel zoom, click-to-toggle `1x ↔ 2.2x`, mouse/touch pan clamped to image bounds, two-finger pinch-to-zoom, swipe between photos at `1x`, and keyboard shortcuts (`+` / `=`, `-`, `0`, `←` / `→`). Pressing `Escape` closes the zoom viewer first without dismissing the work card.
- **Mobile share button:** adds a Share chip in `WorkDetailModal` on mobile and touch viewports (`max-width: 900px` or `hover: none` / `pointer: coarse`) using the canonical artwork URL (`buildWorkShareUrl`) so shared links use the Cloudflare Worker's per-work Open Graph previews. Uses `navigator.share` with fallback to clipboard / legacy copy and localized RU/EN feedback ("Ссылка скопирована" / "Link copied"). Hidden on desktop (`display: none`, collapsing its empty container when no video link is present).
- **Constants & i18n:** zoom bounds and reset delay live in `config.ts`; RU/EN strings live in `i18n.ts`; share, check, and zoom icons live in `icons.tsx`.
- **Tests:** 168 (was 159): added unit tests for `photoZoom.ts` (`clampScale`, `clampOffset`, `touchDistance`) and `shareWork.ts` (`buildWorkShareUrl`, `shareWorkLink`).
- No database schema changes or SQL migration required.

## 13.1.3 — Admin tabs as a stable segmented control on mobile; home cards one per row; home header rule fixed

- **Mobile admin tabs:** on narrow screens the Works / Orders / Settings tabs no longer stack into a tall column — they become a one-row segmented control with three equal columns (`minmax(0, 1fr)`, buttons with `min-width: 0`, so no tab can push "Settings" off the edge), the active tab is a small white pill, the tab icons are hidden, the "Add work" button moves to its own full-width row, and the works-count badge is hidden on mobile (it duplicates the "All (21)" filter; the unread-orders badge stays).
- **No more jumping:** tab buttons get a fixed 40px height, the action button a fixed 48px height, and the tab bar reserves 112px — switching to Settings, where there is no action button, no longer shifts the content below.
- **Version label:** on mobile the version label moves to its own line under the title instead of overlapping the long word "Управление"; the title is 26px.
- **Home on mobile:** one card per row, like the category pages — the two-column home grid squeezed cards so much that the price row broke; with a full-width card the "Size not specified" note sits inline with the price again. On 641–760px (category two-column cards) the note takes its own row so the price is never clipped ("100...", "Solc").
- **Home header rule:** the 13.1 mobile block reset a bare `.catRule { margin: 0 }`, which also hit the home "Галерея" header (no flex gap there) and glued the orange rule to the title. The reset is now scoped to `.catHead .catRule`; the home header keeps its base 18px/14px margins.
- **Desktop unchanged:** the folder-style tabs and the card grids stay exactly as they are above 900 px.
- No database schema changes or SQL migration required.

## 13.1.2 — Works without dimensions stay visible

- **Size filter:** `filterWorks` no longer drops works with no dimensions — a `null` size bucket passes any size filter, so a work with unfilled dimensions no longer silently disappears when a visitor filters by size. Works with dimensions are filtered as before.
- **Visitor cards:** the home and category cards show "Size not specified" / "Размер не указан" next to the price when a work has no dimensions, so it is clear why the work appears under a size filter.
- **Work detail modal:** the dimensions line is no longer hidden when there are no dimensions — it shows "Size not specified" / "Размер не указан" in place of the "↔ … × ↕ … cm" line.
- **Admin:** a work without dimensions gets a "No dimensions" / "Без размеров" flag in the same `.adminFlags` row as the other flags (category-main, main-page), so it sits next to them instead of stretching across the row.
- **Tests:** 146 (was 145): a work without dimensions stays in the small, medium and large buckets.
- No database schema changes or SQL migration required.

## 13.1.1 — Quieter tests, no error leaks, shared slug rule, smaller modules

- **Test runner:** `npm test` registers the alias loader with `node --import ./scripts/register-alias.mjs` (`module.register()`) instead of the deprecated `--experimental-loader`, which printed an ExperimentalWarning for every test file and may be removed from Node. The same loader and tests, no warnings.
- **`send-order-email`:** an unexpected error is logged with `console.error` (visible in the Supabase function logs) and the client gets a generic `{ error: 'internal error' }` instead of `String(e)`, so database or runtime error text no longer reaches the order form. The deliberate 400/403/413/503 responses are unchanged. **Redeploy the function:** `supabase functions deploy send-order-email`.
- **Docs:** the README describes `TURNSTILE_ALLOWED_HOSTNAMES` (default, and the 403 `turnstile failed` for an unlisted hostname such as a new domain or a `*.workers.dev` preview); the "Version history" sentence of this file moved back under the title and is no longer duplicated.
- **Shared slug rule:** `slugifyTitle` existed in two copies (the SPA router and the Worker), and a work URL only resolves if both agree. Both now import the dependency-free `shared/lib/slug.ts`. The copies were compared on 3,121 inputs with no difference, and `wrangler deploy --dry-run` bundles the Worker with the `@/` alias. **Redeploy the Worker:** `npm run build`, then `npx wrangler deploy`.
- **Smaller modules (no behavior change):**
  - `galleryApi.ts` (413 lines) is now `data/works/api/`: `client.ts` (structural client type), `load.ts`, `mutations.ts`, `files.ts`; its fake client moved to `api/fakeClient.ts` and its tests to one file per module.
  - `storagePaths.ts` is split into `storagePaths.ts` (pure paths) and `storageCleanup.ts` (deferred cleanup queue, removal checks, `probeFilesExist`).
  - YouTube link parsing moved from `settings.ts` to `shared/lib/youtube.ts`.
  - `layout.test.ts` moved next to `styles/global.css`.
- **Tests:** 145 (was 142): new tests for `slug.ts`; the storage, settings, YouTube and api tests moved with their modules.
- No database schema changes or SQL migration required.

## 13.1.0 — Gallery filters, search, and mobile header fixes

- **Filters on category pages:** status (All / Available / Sold) and size (All / Small / Medium / Large) buttons on the right of the count row; the works count is on the left of the same row.
- **Search:** a wider search field in the title row, on the right of the title. It searches by name in BOTH languages (title_ru and title_en) regardless of the site language, and combines with the status/size filters. It resets together with the filters on category switch.
- **Count follows the filters:** the count shows the filtered count when any filter is active ("3 of 15 works" / "3 из 15 работ") and the category total otherwise.
- **No reset link in the header:** each filter group has its own "All" button and the search has its own clear button, so the header reset was redundant. Reset stays only in the "nothing found" empty state, where it is the way back.
- **Empty category:** when a category has no works at all, the search and the filters row are hidden entirely.
- **Size thresholds depend on the category:** paintings use small < 20 cm, medium 20–30 cm, large > 30 cm; stones use small < 5 cm, medium 5–10 cm, large > 10 cm; various use small < 15 cm, medium 15–20 cm, large > 20 cm. Size is the work's largest side (max of width_cm, height_cm, depth_cm).
- **Size thresholds live in config.ts:** every category has an explicit entry — no implicit `default` fallback. Adding a new category fails typecheck until its thresholds are chosen.
- **Mobile:** the order is title → rule → count → search → filters, so the count stays attached to the title under the orange rule; the filter groups align left (wrapped lines no longer drift right), the divider between the groups is hidden, and the gap between the header rows is even (16px).
- **Typography:** the header control zone uses one size (14px) for the count, filter labels, buttons and search; hierarchy comes from weight and color, not size — labels are semibold muted, buttons are regular ink, the count is regular muted.
- **Tests:** added unit tests for the filter logic. The size-bucket tests read the thresholds from config.ts and check only the boundaries (below small, at small, at medium, above medium), so changing the thresholds in config no longer breaks the tests.
- No database schema changes or SQL migration required.

## 13.0.0 — Security, dependency updates, and codebase maintenance

- **Codebase restructuring:** reorganized the application into clear `shared`, `data`, and `features` layers. Shared infrastructure, Supabase/data access, gallery, orders, and admin modules now live in dedicated areas; admin code is further grouped by authentication, works, orders, and settings. Updated imports and TypeScript configuration, and added an automated architecture-boundary check to prevent dependencies from crossing layers in the wrong direction.
- **Configurable Turnstile hostnames:** the `send-order-email` Edge Function reads the allowed hostname list from `TURNSTILE_ALLOWED_HOSTNAMES`, with `annazubar.com` and `www.annazubar.com` as secure defaults. The expected `order` action and hostname validation remain enforced.
- **Dependency security:** updated Vite and esbuild, added ESLint's JavaScript config as a direct development dependency, and synchronized the Deno lockfile. `npm audit` reports no vulnerabilities.
- **Codebase audit:** reviewed dependencies, unused exports and architecture boundaries; removed unused export modifiers and added the Knip configuration for the JSR dependency. Kept the Cloudflare Worker entry-point export and the distinct pagination constants.
- **Quality checks:** formatting, type checking, lint, tests, build and GitHub Actions CI passed.
- No database schema changes or SQL migration required.

## 12.11.7 — WorkFormModal refactor

- **AI description:** the request logic moved out of `WorkFormModal` into `describeArtwork.ts` (pure, with injected dependencies, 11 node tests) and the `useDescribeArtwork` hook; `blobToBase64Scaled` moved to `image.ts`. The old and the new logic were compared on 768 combinations (7 photo sources × 16 server answers × 2 forms × download/scaling failures) with identical messages, resulting forms, downloaded URLs and request bodies.
- **Two small fixes in the same code:** the generated text is merged into the form as it is when the answer arrives, not as it was at the click (text typed while the request was running used to be overwritten); non-string values in the answer are treated as empty instead of being put into the form.
- **Form structure:** the preview column, the "Publishing" section and the "Photo" section moved to `src/admin/workForm/` (`PreviewColumn`, `PublishSection`, `PhotosSection`) and the object-URL lifecycle to `useObjectUrls`; `WorkFormModal` goes from 366 to 226 lines. Rendering the form with `react-dom/server` before and after the move gives identical HTML in 9 scenarios in Russian and English (the comparison is not committed, to avoid adding a DOM test dependency).
- No behavior changes apart from the merge fix above; no database changes.

## 12.11.6 — Stricter order Turnstile validation

- The order form now requests Turnstile tokens with the `order` action.
- The `send-order-email` Edge Function now requires Siteverify to confirm success, the expected action, and an allowed AZart hostname (`annazubar.com` or `www.annazubar.com`).
- Added focused tests for the server-side Turnstile response validation.
- No database schema changes or SQL migration required.

## 12.11.5 — Dynamic artwork social previews on Cloudflare Workers

- **Per-artwork OG/Twitter metadata:** artwork detail URLs now return server-rendered Open Graph and Twitter Card tags using the work title, description and cover image. ID links and English/Russian slug aliases resolve using the same canonical URL rules as the SPA; hidden works are never exposed.
- **Cloudflare Worker entry point:** added a Worker in front of Static Assets for artwork detail routes only. All other requests continue through the existing asset handler and SPA fallback. Supabase lookup failures fall back to the regular app HTML.
- **Caching and domain:** gallery metadata and rendered previews are edge-cached; generic metadata now uses `https://annazubar.com` instead of the old workers.dev hostname. No Supabase schema changes.
- Added unit tests for slug resolution, hidden works, duplicate slugs, metadata escaping and canonical URLs.

## 12.11.4 — Auth reliability, safe image uploads, and complete pagination

- **Authentication:** session restoration and admin membership checks now handle rejected requests as well as Supabase-returned errors. Loading flags always settle, stale async results are ignored, and any failed admin check remains fail-closed. Login network exceptions are shown in the login form.
- **Image uploads:** only JPEG, PNG and WebP are accepted. Compression failures no longer silently return the original file, preventing non-JPEG data from being stored with a `.jpg` extension. All selected photos are compressed and validated before the first Storage upload; failures and oversized compressed results stop the save cleanly.
- **Pagination:** gallery works and admin orders are fetched in 1,000-row pages with deterministic ordering, avoiding the PostgREST default row cap. A failed page discards the partial result rather than presenting an incomplete list.
- Added regression tests for pagination, unsupported image types, and compression failures. No database schema changes or SQL migration required.

## 12.11.3 — Page titles, lazy admin, shared Logo, new icons, CSS cleanup

- **Page title and language:** `<html lang>` and `document.title` now follow the interface language, the current page and the open work (`Paintings — AZart`, `<work title> — AZart`; the home page keeps the full site title, English text unchanged). The logic is the pure `pageTitle()` in `pageTitle.ts`, covered by `pageTitle.test.ts`; new i18n keys `siteTitle` and `adminLoadFailed`.
- **Lazy admin:** `AdminPanel` and `WorkFormModal` (with their CSS) are loaded when `/admin` is first opened instead of being part of the main bundle: about 6 kB gzip less JS and about 3 kB gzip less CSS for public visitors. After the first open the panel stays mounted, so its selected tab survives closing and reopening. A new `ChunkErrorBoundary` shows a message instead of a blank page when the lazy chunk cannot be loaded (for example a tab kept open across a deploy).
- **Shared `Logo` component:** the site header, the footer and the admin login use one `Logo` component (`full` and `compact` variants) and shared logo styles; the localized brand tagline is used in the site and admin logo.
- **CSS cleanup:** removed 34 unused classes (337 lines) from `styles.css`, `AdminPanel.css` and `WorkDetailModal.css`. Checked by comparing the classes of the built CSS before and after: only the unused ones disappeared, and every class used in JSX kept its styles.
- **Icons and OG image:** new `favicon.svg`, `favicon.ico` (16/32/48), `favicon.png` (192 px, 79 kB → 13 kB) and `apple-touch-icon.png` with the stacked AZart logo, and a new `og.jpg` in the style of the site header logo. `index.html` links the icons.
- **Photo limit:** `WorkFormModal` uses `MAX_PHOTOS_PER_WORK` instead of the literal `3`.
- **Tests and CI:** `npm test` runs `src/**/*.test.ts` (tests in subfolders were silently skipped before); CI also runs on pushes to `ai-dev`.
- No database changes.

## 12.11.2 — useTurnstile and cleanup of stale references

- **`useTurnstile`:** the Turnstile widget lifecycle (effect, container ref, token, "script unavailable" flag, reset) moved out of `useOrderForm` into `useTurnstile(active)`, which returns `{ token, failed, boxRef, reset }`. `useOrderForm` keeps its public API, so `OrderPage` and `App` are unchanged; the hook goes from 216 to 160 lines. Behavior is unchanged: a jsdom characterization test of nine scenarios gives identical output before and after the move (it is not committed, to avoid adding `jsdom` to the dev dependencies).
- **Stale references removed:** `supabase.sql` and the README no longer describe the retired `save_work` / `save_work_images` RPCs (they are not defined in the file and no longer exist in the production database). The executable SQL is unchanged, so there is nothing to re-run in Supabase.
- **`check-release`:** the required `supabase.sql` marker is now `save_work_with_images`; the old marker `save_work` also matched the removed comments, so it did not prove that the current function exists. Fixed a comment in `cleanup-storage-orphans` that still named `save_work`.
- No frontend behavior changes and no database changes.

## 12.11.1 — Admin failure handling, reorder rollback fix, CI, and remaining translation

- **Admin actions keep their state when they fail:** `handleDelete`, `handleBulkDelete` and the order delete handlers now return a boolean. Confirmation dialogs, the selection, and the open order details are closed or cleared only after the action succeeds (previously they were closed and cleared even when the database call had failed, so the failed action looked as if it had worked).
- **Order read state:** opening an order marks it read only after the database confirms the update, and shows an error otherwise.
- **Reorder rollback:** a failed reorder request left the new, unsaved order on screen while the database kept the old one. The rollback rebuilt the list in the confirmed order, but `renumberOrder` re-sorted it by the unconfirmed `sort_order` values it still carried. The new pure helper `restoreOrder(works, ids)` renumbers by position in the confirmed list; covered by tests, including the regression and works missing from the list.
- **`describe-artwork`:** the request body limit is enforced while streaming (shared `readJsonBody`), so it also applies to chunked requests without `Content-Length`; valid JSON that is not an object returns `bad_image` instead of failing with a 500. Added a malformed-JSON test for `readJsonBody`.
- **CI:** installs with `npm ci` and the npm cache (the lockfile is committed) and runs `format:check`.
- **Dimension unit in the work card:** `WorkDetailModal` showed a hardcoded " см" even in the English interface; it now uses the new `unitCm` i18n key ("см" / "cm"). Added `i18n.test.ts` (RU and EN define the same keys, types and non-empty values) and an ESLint rule that rejects Cyrillic text written directly in JSX, so the same mistake fails the lint step.
- **`index.html`:** removed the duplicate `<meta name="description">` (the second one carried an invalid `lang` attribute); the page keeps the English description that matches `<html lang="en">` and the English `og:` tags.
- **Translation:** the remaining Russian developer-facing text is now English — messages of `check-release`, `check-csp-host` and `release.sh`, CSS, test and config comments, and log/diagnostic strings in `workUpload` and `describe-artwork`. Product text is unchanged: the Russian/English interface, emails to the artist, the customer reply template, the Gemini prompt, demo data, and test data.
- **Housekeeping:** corrected the keyboard-navigation comments in `WorkDetailModal`; added `.clineignore`.
- No database or SQL changes are required.

## 12.11.0 — Reliability, formatting, and technical improvements

- **Consistent formatting:** Applied Prettier formatting across the project and added the `format:check` verification script.
- **Technical documentation:** Developer comments and technical descriptions are now in English. User-facing copy and the Russian/English interface remain unchanged.
- **Edge Function CORS:** Added shared CORS headers in `_shared/cors.ts`; explicitly allowed the required methods and the `x-cron-secret` header.
- **Supabase Storage:** Orphan cleanup now removes files in batches of up to 1,000 paths per request and stops if a batch fails.
- **Cloudflare Turnstile:** A failed script load no longer leaves a rejected Promise cached, so a later retry can succeed.
- **Order replies:** The `mailto:` recipient is validated as a single email address. CRLF characters and attempts to inject extra recipients or headers are rejected.
- Added tests for CORS, batched Storage cleanup, Turnstile retries, and `mailto:` validation.
- No UI behavior or database schema changes; no SQL migration required.

## 12.10.3 — Order submission extraction, CI, and safer uploads

- Extracted order submission from `useOrderForm` into the testable `submitOrderRequest` function in `orderSubmit.ts`. It handles validation, CAPTCHA, idempotency keys, the Edge Function call, and response parsing. Added 15 tests covering retries, key reuse and renewal, CAPTCHA and HTTP errors, missing success flags, invocation failures, and the no-Supabase mode.
- Improved `workUpload.ts`: generated file stamps now include a random suffix when `crypto.randomUUID` is unavailable; cleanup after a successful RPC can no longer turn a saved work into a reported save failure; rollback failures preserve the original error.
- Added GitHub Actions CI for type checking, ESLint, Node tests, build, release checks, and a separate Deno test job. Validated the workflow with `actionlint`. Formatting checks were deferred.
- Added the new order submission files and CI workflow to the required release files.
- No intended site behavior changes beyond the upload safety fixes; no SQL required. Node test count increased from 81 to 99.

## 12.10.2 — Upload rollback bug fix and test corrections

- Fixed a real orphan-file bug: when thumbnail upload failed, the already-uploaded full-size image was not registered for rollback. Uploaded paths are now recorded before checking the error, so the file is removed immediately instead of waiting for the cleanup cron.
- Corrected upload tests to validate public image URLs and compressed filenames separately.
- Fixed edit-flow test fixtures to use Storage URLs in the same format as production.
- No other site behavior changes; no SQL required.

## 12.10.1 — Type-check fix

- Restored the `workPath` import in `useDeepLink.ts`; `openWork` still uses it to build canonical paths.
- Completed the fake Supabase query builder in `workUpload.test.ts` so it matches the production interface.
- No behavior changes; no SQL required.

## 12.10.0 — Admin order tabs split and upload/deep-link logic tested

- Split `OrdersTab.tsx` into the order list, `OrderDetailModal.tsx`, and `OrderBulkBar.tsx`. Each component now owns its related UI state and cleanup while preserving the existing behavior.
- Extracted upload processing from `useWorkEditor` into the testable `workUpload.uploadWorkPhotos` function.
- Extracted deep-link decisions into framework-independent helpers in `deepLinkLogic`; the hook now handles React state, effects, and browser navigation.
- Added tests for upload success and rollback scenarios, file limits, editing, canonical deep links, hidden works, and browser-history behavior.
- Added the new modules and tests to the release checklist.

## 12.9.8 — Clearer release-check error for local .env files

- Updated `check-release` to explain that a local `.env` file is expected for development but must not be included in a release.
- The message now explains how to check a release directory or ZIP archive. The recommended `release.sh` → `git archive` → `check-release --zip` flow excludes `.env` through `.gitignore`.

## 12.9.7 — Complete thumbnail-upload test coverage

- Completed the missing `uploadErrorThumb` test flag, fake upload behavior, and regression test for a thumbnail upload failure.
- Release-script replacements now assert that the expected source text was actually changed; the final ZIP is reopened and checked against all modified files.

## 12.9.6 — Upload helper import and test mock fix

- Added the missing `uploadWorkImagePair` import to `useWorkEditor.ts` and updated its stale upload comment.
- Extended the fake Storage bucket with the `upload` method required by the current interface.
- Added tests for successful image-pair uploads and upload failures.

## 12.9.5 — Release checks, Storage constants, and pre-upload validation

- Restored release configuration files missing from the previous archive and removed duplicate `*_1.*` files.
- Removed `package-lock.json` from the required release-file list because it was not tracked in the repository at the time.
- Preserved useful upload-error logging while removing a redundant duplicate hook file.
- Centralized Storage bucket usage and extracted full-size/thumbnail uploads into `galleryApi.uploadWorkImagePair`.
- File-size validation now runs before any upload starts, preventing earlier files from being left in Storage when a later file exceeds the limit.

## 12.9.4 — Work hooks split by responsibility

- Split `useWorks` into three focused hooks: `useWorks` for the work list and ordering, `useWorkEditor` for the editing form and uploads, and `useSiteSettings` for site settings.
- Updated `App` and admin tabs to pass the relevant API groups instead of one large object.
- Kept settings loading within the existing request; no additional request was introduced.
- Restored version metadata in `README` and `VERSION`, and added `VERSION` to release validation.

## 12.9.3 — Code quality cleanup

- Removed the client-side `ORPHAN_MIN_AGE_HOURS` constant, which is used only by the Edge Function.
- Added explanations to intentionally empty `catch` blocks.
- Applied consistent formatting to part of the codebase.

## 12.9.2 — Admin panel split into tabs

- Reduced `AdminPanel.tsx` to the shared modal, header, tab bar, access/loading states, and Escape handling.
- Moved work, order, settings, and login sections into `WorksTab`, `OrdersTab`, `SettingsTab`, and `LoginForm`.
- Grouped hook return values into `auth` and `worksApi` props, reducing the panel's prop count while preserving behavior.

## 12.9.1 — Reproducible releases and restored files

- Restored `.env.example`, `.gitignore`, Prettier configuration files, and the current `supabase.sql` file to the release contents.
- Added `scripts/check-release.mjs` to validate required files, duplicate files, secrets, version consistency, and SQL markers in a directory or ZIP.
- Added `scripts/release.sh` as the single supported archive-building path, using `git archive` from a clean commit followed by release validation.

## 12.9.0 — Centralized configuration, errors, casts, and imports

- Centralized application constants and local-storage keys in `src/config.ts`.
- Added `src/storage.ts` as the only module that accesses localStorage directly, with safe read/write/remove helpers.
- Added shared error utilities in `src/errors.ts` for logging, user notifications, and extracting error messages and HTTP status codes.
- Consolidated unsafe type assertions behind `unsafeCast<T>` in `src/cast.ts`; rewrote settings parsing without a cast.
- Standardized TypeScript import extensions and removed the old `.js` aliases from `src`.
- Kept the orphan-cleanup age constant synchronized with the separately deployed Edge Function.

## 12.8.3 — Rebuilt archive with the 12.8.1 fixes

- Reapplied and verified the `OrderPage` type fix, the `useDeepLink` effect dependency, and the `import.meta.env` guards in the generated archive itself.

## 12.8.2 — Node test compatibility for import.meta.env

- Guarded access to `import.meta.env` in `turnstile.ts` and `supabaseClient.ts`, preventing Node-based tests from failing outside Vite.
- Added a regression test confirming that importing Turnstile under Node succeeds.

## 12.8.1 — Type-check/lint fixes and flat release archive

- Fixed the `OrderPage` ref type and the missing `setMenuOpen` effect dependency.
- Flattened the ZIP structure so project files are at the archive root rather than inside an extra directory.

## 12.8 — Hooks and page components extracted from App

- Moved work management, authentication, deep-link navigation, and order-form logic into dedicated hooks.
- Extracted the home, gallery, about, order, and header components from `App.tsx`.
- Kept `App.tsx` as the composition layer for language, navigation, derived data, and rendering.
- No intended behavior changes; this was a structural refactor.

## 12.6.3 — Final type-check and lint fixes

- Fixed `WorkDetailModal.goPhoto` to use `useCallback` with the correct dependency and updated the keyboard effect.
- Replaced an ineffective line-level ESLint suppression around the route effect with a scoped block directive.
- `typecheck` and `lint` pass cleanly.

## 12.6.2 — Keyboard effect declaration order

- Moved the card-history callbacks above the keyboard effect so `closeSelected` is declared before use.
- No behavior changes.

## 12.6.1 — ESLint cleanup

- Resolved all lint warnings, including hook dependencies, Node globals in scripts, `prefer-const`, unused variables, and intentionally empty catch blocks.

## 12.6 — Formatting and lint tooling

- Added Prettier, React Hooks ESLint rules, configuration files, and the `format`, `format:check`, and `lint` scripts.
- Removed version-specific notes from code comments; version history now lives in this changelog.
- Moved release history out of the README, leaving it focused on setup, configuration, and deployment.

## Earlier releases — v12.5.0 to v11.15.x

The entries below condense the older maintenance history while retaining the major changes and release references.

- **v12.5.1–v12.5.0:** Fixed missing icon exports and moved shared social/contact icons from `App.tsx` into `src/icons.tsx`.
- **v12.4.13:** Hardened YouTube links against XSS by validating video IDs and allowed hosts before rendering links.
- **v12.4.12–v12.4.9:** Improved browser-history behavior for work detail deep links, hardened Storage URL parsing and existence checks, fixed slug collisions, corrected deployment documentation, and fixed a TypeScript syntax error.
- **v12.4.8–v12.4.6:** Removed legacy save RPCs with an explicit database migration and deployment order; updated CSP for Turnstile; surfaced settings-load failures; expanded Node and Deno test coverage. The RPC removal was deliberately rolled back in v12.4.7 and reintroduced in v12.4.8 after the deployment plan was clarified.
- **v12.4.5–v12.4:** Removed persistent order-form drafts and fixed Cloudflare SPA deployment configuration. Added reliable Storage existence checks and canonical work deep links with browser-history support.
- **v12.3.3–v12.3:** Made Storage cleanup fail-safe, improved CSP host validation, and introduced the transactional `save_work_with_images` flow. Added server-side image-count validation, stricter CSP, preconnect/font loading improvements, and clearer admin handling when image metadata fails to load.
- **v12.2:** Made image updates transactional, paginated Storage metadata loading, documented SQL/frontend deployment order, set English as the default page language with Russian alternate metadata, optimized the about image, and added security headers/CSP.
- **v11.15.98–v11.15.90:** Refined language defaults and social links; redesigned the admin login and order/work modals; improved admin status controls; added safer upload handling, image compression, bulk deletion, persistence-race protection, and broader tests.
- **v11.15.89–v11.15.80:** Added Storage cleanup integration tests and stronger deletion confirmation; improved orphan cleanup safeguards, pagination, upload-age protection, image loading states, and admin form/modal layout.
- **v11.15.79–v11.15.73:** Fixed image sizing and previews; added gallery loading indicators; improved AI artwork-description generation with Gemini, including category-aware prompts and examples from recent works; updated the Gemini model and fixed mobile order-page layout.
- **v11.15.72–v11.15.55:** Improved order reply/copy behavior, redesigned admin modals and tabs, fixed responsive layout and browser caching issues, refined deep-link and admin navigation, reset Turnstile tokens after failed submissions, made Storage deletion verification stricter, and added idempotency checks before CAPTCHA validation.
