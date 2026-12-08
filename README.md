# AZart (v12.10.3)

Галерея Анны Зубарь: флюид-арт и акрил — картины, расписные камни, заказные работы. RU/EN.

## Что в архиве
- `src/App.tsx` — сборщик (~130 строк): язык, меню, производные списки, рендер
- `src/hooks/` — состояние: `useWorks` (список/удаление/порядок), `useWorkEditor` (форма работы, тонкая обёртка над `workUpload`), `useSiteSettings` (настройки), `useAuth` (сессия/заявки), `useDeepLink` (URL <-> карточка, тонкая обёртка над `deepLinkLogic`), `useOrderForm` (заказ + Turnstile)
- `src/admin/` — вкладки админки: `WorksTab`, `OrdersTab` (поиск/список/выбор) + `OrderDetailModal` (окно заявки) + `OrderBulkBar` (массовые действия), `SettingsTab`, `LoginForm`
- `src/workUpload.ts` — сохранение работы с фото (лимиты, загрузка, транзакция, откат), `src/deepLinkLogic.ts` — чистые решения диплинка (без window/React)
- `src/orderSubmit.ts` — отправка заявки чистой функцией (проверки, idempotency-ключ, вызов Edge Function, разбор ответа); `src/hooks/useOrderForm.ts` применяет её результат к состоянию
- `.github/workflows/ci.yml` — CI на GitHub Actions (см. «Качество кода»)
- `src/components/` — страницы: `Header`, `HomePage`, `GalleryPage`, `AboutPage`, `OrderPage`
- `src/galleryApi.ts` — слой доступа к Supabase для работ (загрузка, сохранение одной транзакцией, удаление, Storage)
- `src/config.ts` — все магические числа и ключи localStorage (лимиты, размеры фото, таймеры)
- `src/errors.ts` — единый способ сообщать об ошибках (`reportError`/`reportWarning`/`notifyUser`/`errorMessage`/`httpStatusOf`)
- `src/cast.ts` — единственное место с unsafe-кастом (граница Supabase)
- `src/storage.ts` — единственный модуль, трогающий localStorage напрямую (`safeGetItem`/`safeSetItem`/`safeRemoveItem`)
- `src/form.ts`, `src/turnstile.ts`, `src/image.ts` — форма работы, Turnstile, сжатие фото
- `src/i18n.ts` — ВСЕ строки RU/EN. Перевод правится только тут
- `src/sort.ts` — чистая логика сортировки (swapOrder/moveItem/sortedByOrder/renumberOrder/buildOrderUpdates)
- `src/storage.ts` — пути файлов в Storage (storagePathFromUrl/storagePathsForWork)
- `src/sort.test.ts`, `src/router.test.ts`, `src/storage.test.ts`, `src/galleryApi.test.ts`, `src/form.test.ts`, `src/turnstile.test.ts`, `src/workUpload.test.ts`, `src/deepLinkLogic.test.ts` — юнит-тесты: `npm test`
- `src/styles.css`, `src/admin/AdminPanel.css` — стили
- `src/icons.tsx` — SVG-иконки (чистый SVG, без логики)
- `.prettierrc`, `eslint.config.js` — форматирование и линтинг (см. раздел «Качество кода»)
- `CHANGELOG.md` — история версий
- `supabase.sql` — ЕДИНСТВЕННЫЙ SQL: таблицы gallery, order_requests, admins + Storage + RLS
- `supabase/functions/send-order-email/index.ts` — Edge Function: заявка → письмо Анне (Resend)
- `public/og.jpg` — картинка для превью в соцсетях (OG)
- `wrangler.jsonc` — конфиг деплоя на Cloudflare Workers (assets: `dist`, SPA-fallback — см. раздел «Деплой»)
- `.env.example` — шаблон `.env` (без секретов), `.gitignore` — node_modules/dist/.env/.wrangler/архивы

## История версий

См. [CHANGELOG.md](CHANGELOG.md).

## Требования
Node ≥ 22.6 (`npm test` использует `--experimental-strip-types`).

## Настройка Supabase (один раз)
1. `supabase.sql` → выполнить целиком в SQL Editor. Можно повторно (idempotent).
2. Authentication → Sign-in / Providers → Email → выключить **Allow new users to sign up**.
3. Authentication → Add user → email + пароль. Скопировать UID → вставить в `insert into admins` в `supabase.sql` (раскомментировать) → выполнить.
4. Storage → проверить, что бакет `paintings` публичный (SQL его тоже создаёт).
5. `.env` в корне проекта (не в `dist`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_TURNSTILE_SITE_KEY` (см. раздел «Заявки и письма»).

Без п.3 в админку не пустит: писать могут только пользователи из таблицы `admins`.

## Безопасность: таймаут неактивности
Dashboard → Authentication → Sessions / Sign-in → **Session timeout** (inactivity timeout): поставь короткий таймаут (например, 30 минут). Тогда забытая открытая админка сама разлогинится и не останется живой на чужом экране. Делается один раз, на живом проекте.

## Заявки и письма
- Заявки падают в `order_requests` и видны в админке: Управление сайтом → вкладка **Заявки**.
- Письмо Анне отправляет Edge Function (см. шапку `supabase/functions/send-order-email/index.ts`):
  `supabase functions deploy send-order-email`, затем `supabase secrets set RESEND_API_KEY=... ADMIN_EMAIL=azartannazubar@gmail.com TURNSTILE_SECRET=... TURNSTILE_REQUIRED=true`.
- Функция — ЕДИНСТВЕННЫЙ путь заявки: прямой INSERT в `order_requests` закрыт RLS, запасной вставки с фронта нет (иначе дубли).
- Если функция не задеплоена, форма покажет ошибку — заявки не теряются, но и не уходят в никуда молча. Деплой обязателен (см. шапку функции).
- От спама: Cloudflare Turnstile. Site key → `.env` (`VITE_TURNSTILE_SITE_KEY`), секрет → `supabase secrets set TURNSTILE_SECRET=...`.
  - `TURNSTILE_REQUIRED=true` — fail-closed: без секрета функция отклоняет все заявки (503), чтобы забытый секрет не оставил форму открытой для ботов.
  - Без `TURNSTILE_REQUIRED` (или `=false`) и без секрета проверка пропускается — режим настройки, только на время отладки.
  - Продакшен: обязательно `supabase secrets set TURNSTILE_SECRET=... TURNSTILE_REQUIRED=true`. Rate limiting отдельным слоем не ставится: у Edge Function нет общего хранилища счётчиков, Turnstile — антиспам-слой.
  - Повторная отправка той же заявки не дублирует её: клиент шлёт `idempotency_key` (один на неизменённую форму), функция возвращает уже сохранённую заявку. При потере ответа по сети безопасно нажать «отправить» ещё раз.
- Диагностика: describe-artwork возвращает настоящую причину ошибки Google в поле detail, WorkFormModal показывает её под кнопкой вместо общего «Не удалось сгенерировать».
- Порядок выкатки: сначала `supabase.sql` (колонка `idempotency_key` и остальная схема), потом `supabase functions deploy` — функция передаёт `idempotency_key` в INSERT, без колонки все заявки упадут с 500.
- Проверка повторной отправки (вручную, после деплоя функции): отправить заявку → в «Заявках» одна строка → отправить ту же форму ещё раз без правок → вторая отправка вернёт уже сохранённую заявку, строк останется одна.
  - Без site key в `.env` виджет на форме не показывается.
- Список файлов Storage видит только админ (политика `paintings_select_admin`); публичные ссылки на фото работают как раньше.

## Админка
Футер → Управление сайтом → Supabase Auth email+пароль.
Работы: список с фото, поиском, фильтром статуса, перетаскиванием и ↑↓.
Сортировка работает только внутри выбранной категории, в «Все» — перетаскивание выключено.
Порядок сохраняется в базу одним RPC-вызовом reorder_works (одна транзакция, с откатом при ошибке).
Удаление работы удаляет и её файлы из Storage (корень бакета, без `paintings/`-префикса).
Замена фото удаляет старые файлы; неудачная загрузка не оставляет сирот.
Заявки: открытие карточки помечает заявку прочитанной; кнопка «Отметить прочитанными (N)» помечает выбранные непрочитанные без открытия каждой. Счётчик непрочитанных — на вкладке «Заявки (N)».
Все админ-действия (добавление, удаление, пометка прочитанными) показывают прогресс-бар.

## Тесты
Node-тесты (сортировка, роутер, Storage, вёрстка по CSS): `npm test`.
Deno-тесты Edge Functions (send-order-email/idempotency, describe-artwork/extractJson, cleanup-storage-orphans/pathFromUrl): `npm run test:deno` — deno уже в devDependencies, глобальный CLI не нужен; напрямую: `deno test supabase/functions/send-order-email/`.
Всё вместе: `npm run test:all` (сначала node, потом Deno).
Примечание: layout.test.ts читает только styles.css. App.tsx как строку не парсим — такой тест ломался от любого переформатирования JSX.

## Качество кода
- Форматирование — Prettier (`.prettierrc`): `npm run format` (переписать файлы), `npm run format:check` (только проверка).
- Линтинг — ESLint + react-hooks (`eslint.config.js`): `npm run lint`.
- CI (`.github/workflows/ci.yml`) на каждый push в `main` и pull request: типы, ESLint, node-тесты, сборка, `check-release`; отдельный job — Deno-тесты Edge Functions (с настоящим `jsr:@std/assert`); `npm audit` не блокирует. Чтобы prebuild-проверка CSP-хоста была настоящей, задайте переменную репозитория `VITE_SUPABASE_URL` (Settings → Secrets and variables → Actions → Variables); без неё проверка пропускается с предупреждением. Проверка форматирования в CI не включена.
- Форматирование делается отдельным коммитом только форматирования, чтобы диффы дальше были читаемыми. Комментарии не содержат версионных пометок — история в [CHANGELOG.md](CHANGELOG.md) и git.

## Порядок выкатки (фронт → SQL)

Фронт вызывает только RPC `save_work_with_images` — он должен существовать в базе ДО деплоя фронта. Старые save_work / save_work_images УДАЛЕНЫ из схемы: обратной совместимости нет. Порядок:
1. `npm run build` → `npx wrangler deploy` (текущий фронт).
2. Проверка: сохранить работу из админки — должно пройти через `save_work_with_images`.
3. Supabase → SQL Editor → выполнить весь `supabase.sql` (идемпотентен, можно повторно) — раздел 5 снесёт старые RPC. Проверка: `select proname from pg_proc where proname in ('save_work', 'save_work_images', 'save_work_with_images');` — должна вернуться только одна строка: `save_work_with_images`.
Откат: просто передеплоить старый фронт НЕ получится — старые RPC удалены, сохранение на старом фронте сломается. Для отката сначала восстановить старые RPC из архивной копии `supabase.sql`, потом передеплоить старый фронт. Фронт, выкатанный раньше SQL, сломает сохранение работ (RPC не найден) — фронт первым не выкатывать.

После деплоя — проверка:
- `curl -I https://azart.denveroid.workers.dev/` — должны быть CSP и X-Frame-Options (комментарии # в _headers вынесены из блока /*, иначе парсер Cloudflare мог их не понять).
- Открыть сайт, консоль браузера: Turnstile на /order и логин в админке — script-src теперь без 'unsafe-inline'.
- Проверка переименования (один раз, на тестовой работе): поменять title_en — старый слаг должен вести на страницу категории, а ссылка по ID — открывать работу и канонизироваться в новый слаг.

## Деплой (Cloudflare Workers)
Сайт — статика из `dist`, деплоится Wrangler'ом, не Pages. Конфиг — `wrangler.jsonc` в архиве:
```
npm run build
npx wrangler deploy
```
Локальная проверка перед деплоем: `npm run dev` (порт 5173).
Важно: `assets.not_found_handling: "single-page-application"` — без него обновление страницы на `/paintings`, `/order`, `/admin` даёт 404, потому что Workers по умолчанию отвечают 404 на пути, которых нет как файлов, а это маршруты SPA. Если локально уже есть свой `wrangler.jsonc` — не затирай его архивом, перенеси в него строку `not_found_handling`.
Домен захардкожен: `og:url` и `og:image` в `index.html` указывают на `azart.denveroid.workers.dev` — при смене домена поправь их там.

## Релиз

Архив собирается только через `git archive` из чистого HEAD — ручная сборка zip запрещена: в 12.8.3 она подложила в архив старый код, в 12.9.0 потеряла `supabase.sql`.

- `npm run release` — `scripts/release.sh`: проверка чистого дерева → `git archive` → `check-release --zip`.
- `npm run check-release` — `scripts/check-release.mjs`: обязательные файлы, отсутствие дубликатов `*_N`, отсутствие zip/`.env` в дереве, согласованность версии (`src/version.ts` / CHANGELOG / README), `.env.example` без секретов, `supabase.sql` с каноническими маркерами. Работает и на каталоге, и на zip (`--zip <файл>`).
- Перед релизом: версия только в `src/version.ts` (+ заголовок README), CHANGELOG-запись сверху.
