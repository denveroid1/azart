-- AZart — Supabase SQL. ЕДИНСТВЕННЫЙ канонический SQL-файл проекта.
-- Выполнить целиком в Supabase -> SQL Editor -> Run. Можно запускать повторно (idempotent).
-- Проект: https://giepcxbhvbeeksaclgbd.supabase.co
--
-- ПОРЯДОК НАСТРОЙКИ:
-- 1. Supabase -> Authentication -> Sign-in / Providers -> Email: выключи "Allow new users to sign up".
-- Иначе любой сможет зарегистрироваться и увидеть форму входа (писать всё равно не сможет — см. п.3).
-- 2. Создай админа: Authentication -> Add user -> email + надёжный пароль.
-- Скопируй UUID этого пользователя (колонка UID в списке пользователей).
-- 3. Вставь UUID в INSERT INTO admins внизу этого файла (раскомментируй строку) и выполни весь SQL.
-- 4. Перезагрузи сайт, зайди в Управление сайтом с этим email+паролем.
--
-- БЕЗОПАСНОСТЬ: писать в галерею и Storage, читать заявки могут ТОЛЬКО пользователи
-- из таблицы admins. Просто залогиненный (authenticated) пользователь — НЕ админ.
-- Форма заказа ходит только через Edge Function + Turnstile (публичный INSERT в заявки закрыт, см. раздел 2).
-- Email Анне отправляет Edge Function supabase/functions/send-order-email (см. README).

-- ============ 0. АДМИНЫ ============
-- Кто админ — решает только эта таблица. Добавить/убрать админа можно только
-- через SQL Editor (service role): политик на INSERT/UPDATE/DELETE здесь нет.
create table if not exists admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table admins enable row level security;
drop policy if exists "admins_select_own" on admins;
create policy "admins_select_own" on admins for select using (auth.uid() = user_id);
-- ВСТАВЬ СЮДА UUID АДМИНА (скопируй из Authentication -> Users -> UID) и раскомментируй:
-- insert into admins (user_id) values ('<UUID админа>');
-- Убрать админа: delete from admins where user_id = '<UUID>';

-- ============ 1. ГАЛЕРЕЯ ============
create table if not exists gallery (
  id uuid primary key default gen_random_uuid(),
  title_ru text not null,
  title_en text,
  category text not null check (category in ('paintings','stones','various')),
  -- paintings = Картины, stones = Камни, various = Разное (вазы, бутылки)
  description_ru text,
  description_en text,
  price text, -- опционально, пусто = Цена по запросу
  status text not null default 'available'
    check (status in ('available','sold','hidden')),
  -- available = В наличии / Available
  -- sold = Продана / Sold
  -- hidden = Скрыта, не удалена, не показывается посетителям
  youtube_url text, -- опционально, Анна вставляет сама ссылку на ролик
  image_url text not null, -- full, 1600px
  thumb_url text, -- thumbnail, 800px, для сетки галереи
  sort_order int not null default 0, -- порядок ВНУТРИ категории, больше = выше
  created_at timestamptz not null default now()
);
alter table gallery enable row level security;
drop policy if exists "read gallery" on gallery;
drop policy if exists "gallery_select_all" on gallery;
drop policy if exists "gallery_insert_all" on gallery;
drop policy if exists "gallery_update_all" on gallery;
drop policy if exists "gallery_delete_all" on gallery;
drop policy if exists "gallery_select_public" on gallery;
drop policy if exists "gallery_write_auth" on gallery;
drop policy if exists "gallery_update_auth" on gallery;
drop policy if exists "gallery_delete_auth" on gallery;
drop policy if exists "gallery_insert_admin" on gallery;
drop policy if exists "gallery_update_admin" on gallery;
drop policy if exists "gallery_delete_admin" on gallery;
-- Читать: всем — только не hidden. Hidden видит только админ.
create policy "gallery_select_public" on gallery for select
  using (status is distinct from 'hidden' or exists (select 1 from admins where user_id = auth.uid()));
-- Писать: ТОЛЬКО админы из таблицы admins.
create policy "gallery_insert_admin" on gallery for insert
  with check (exists (select 1 from admins where user_id = auth.uid()));
create policy "gallery_update_admin" on gallery for update
  using (exists (select 1 from admins where user_id = auth.uid()))
  with check (exists (select 1 from admins where user_id = auth.uid()));
create policy "gallery_delete_admin" on gallery for delete
  using (exists (select 1 from admins where user_id = auth.uid()));
-- Индексы: выборка по категории + сортировка внутри категории
create index if not exists gallery_category_sort_idx
  on gallery (category, sort_order desc, created_at desc);
create index if not exists gallery_status_idx on gallery (status);

-- ============ 1b. ПОРЯДОК (атомарно) ============
-- persistOrder (App.tsx) сохраняет порядок одним RPC-вызовом: либо весь порядок
-- сохранён, либо ничего. Раньше было N отдельных UPDATE через Promise.all —
-- падение посередине оставляло порядок «поплывшим».
create or replace function reorder_works(ordered_ids uuid[])
returns void
language plpgsql
as $$
declare
  n int := coalesce(array_length(ordered_ids, 1), 0);
begin
  if not exists (select 1 from admins where user_id = auth.uid()) then
    raise exception 'not admin';
  end if;
  update gallery g
  set sort_order = (n - u.ord + 1) * 10
  from unnest(ordered_ids) with ordinality as u(id, ord)
  where g.id = u.id;
end;
$$;
revoke execute on function reorder_works(uuid[]) from public;
grant execute on function reorder_works(uuid[]) to authenticated;

-- Save_work — сохранение работы + сброс флагов «главная» одной транзакцией.
-- Раньше флаги сбрасывались с фронта до сохранения: падение сохранения оставляло
-- прежнюю главную работу без флага, а .neq('id', '') для новой работы падало
-- с ошибкой приведения uuid. Теперь всё внутри одной функции: либо всё, либо ничего.


-- ============ 1c. ФОТО РАБОТ + РАЗМЕРЫ ============
-- До 3 фото на работу: строки в work_images. Обложка (gallery.image_url/thumb_url)
-- остаётся первым фото — сетка, главная и форма заказа её уже используют.
-- Размеры: width_cm / height_cm / depth_cm (числа, см). Глубина необязательна.
alter table gallery add column if not exists width_cm numeric;
alter table gallery add column if not exists height_cm numeric;
alter table gallery add column if not exists depth_cm numeric;
create table if not exists work_images (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references gallery(id) on delete cascade,
  image_url text not null, -- full, 1600px
  thumb_url text, -- thumbnail, 800px
  sort_order int not null default 0, -- порядок фото внутри работы, больше = раньше
  created_at timestamptz not null default now()
);
alter table work_images enable row level security;
drop policy if exists "work_images_select_public" on work_images;
drop policy if exists "work_images_insert_admin" on work_images;
drop policy if exists "work_images_update_admin" on work_images;
drop policy if exists "work_images_delete_admin" on work_images;
-- Читать: фото не-hidden работ — всем; фото hidden — только админам.
create policy "work_images_select_public" on work_images for select
  using (exists (select 1 from gallery g where g.id = work_images.work_id and (g.status is distinct from 'hidden' or exists (select 1 from admins where user_id = auth.uid()))));
create policy "work_images_insert_admin" on work_images for insert
  with check (exists (select 1 from admins where user_id = auth.uid()));
create policy "work_images_update_admin" on work_images for update
  using (exists (select 1 from admins where user_id = auth.uid()))
  with check (exists (select 1 from admins where user_id = auth.uid()));
create policy "work_images_delete_admin" on work_images for delete
  using (exists (select 1 from admins where user_id = auth.uid()));
create index if not exists work_images_work_idx on work_images (work_id, sort_order);

-- ============ 1d. ФОТО РАБОТ: АТОМАРНАЯ ПЕРЕЗАПИСЬ ===========
-- save_work_images: весь итоговый список фото одной транзакцией.
-- Раньше фронт делал delete + insert двумя запросами: падение insert после
-- delete теряло удалённые фото, а sort_order новых фото мог совпасть
-- с sort_order оставшихся. Теперь: либо весь список сохранён, либо старый
-- на месте. sort_order назначает сервер по позиции в массиве: 0, 10, 20
-- (порядок отображения — sort_order ASC, см. load() во фронте).
-- ПОРЯДОК ВЫКАТКИ: этот SQL — ПЕРВЫМ, фронт — вторым (см. README).

-- Backfill (idempotent): существующие работы получают своё единственное фото
-- в work_images, иначе в карточке после обновления оно бы пропало.
insert into work_images (work_id, image_url, thumb_url, sort_order)
select id, image_url, thumb_url, 0 from gallery g
where image_url is not null
  and not exists (select 1 from work_images wi where wi.work_id = g.id);


-- ============ 1e. СОХРАНЕНИЕ РАБОТЫ: ОДНА ТРАНЗАКЦИЯ ===========
-- save_work_with_images: галерея + сброс флагов + фото + обложка — одним RPC.
-- Раньше было две транзакции (save_work, потом save_work_images): падение
-- второй оставляло обложку новой, а список фото старым, а catch откатывал
-- галерею отдельным запросом, который сам мог упасть. Теперь при ошибке
-- RPC в базе не меняется ничего — откат в catch не нужен.
-- Обложка (gallery.image_url/thumb_url) берётся из первого фото p_images —
-- фронт её больше не считает, расхождение обложки и фото невозможно.
-- Старые save_work / save_work_images остаются в базе для отката фронта.

create or replace function save_work_with_images(
  p_id uuid,
  p_title_ru text, p_title_en text, p_category text,
  p_description_ru text, p_description_en text, p_price text,
  p_status text, p_youtube_url text,
  p_sort_order int,
  p_width_cm numeric, p_height_cm numeric, p_depth_cm numeric,
  p_is_category_main boolean, p_is_on_main_page boolean,
  p_images jsonb
) returns uuid language plpgsql as $$ declare v_id uuid; v_cover_url text; v_cover_thumb text;
begin
  if not exists (select 1 from admins where user_id = auth.uid()) then
    raise exception 'not admin';
  end if;
  if p_images is null or jsonb_typeof(p_images) <> 'array' then
    raise exception 'p_images must be a JSON array';
  end if;
  if jsonb_array_length(p_images) not between 1 and 3 then
    raise exception 'p_images must contain 1..3 photos';
  end if;
  v_cover_url := (p_images->0->>'image_url')::text;
  v_cover_thumb := nullif(p_images->0->>'thumb_url', '');
  if v_cover_url is null or v_cover_url = '' then
    raise exception 'first photo has no image_url';
  end if;
  if p_is_category_main then
    update gallery set is_category_main = false
    where category = p_category and is_category_main and (p_id is null or id <> p_id);
  end if;
  if p_is_on_main_page then
    update gallery set is_on_main_page = false
    where is_on_main_page and (p_id is null or id <> p_id);
  end if;
  if p_id is null then
    insert into gallery (title_ru, title_en, category, description_ru, description_en, price, status, youtube_url, image_url, thumb_url, sort_order, width_cm, height_cm, depth_cm, is_category_main, is_on_main_page)
    values (p_title_ru, p_title_en, p_category, p_description_ru, p_description_en, p_price, p_status, p_youtube_url, v_cover_url, v_cover_thumb, p_sort_order, p_width_cm, p_height_cm, p_depth_cm, p_is_category_main, p_is_on_main_page)
    returning id into v_id;
  else
    update gallery set
      title_ru = p_title_ru, title_en = p_title_en, category = p_category,
      description_ru = p_description_ru, description_en = p_description_en,
      price = p_price, status = p_status, youtube_url = p_youtube_url,
      image_url = v_cover_url, thumb_url = v_cover_thumb, sort_order = p_sort_order,
      width_cm = p_width_cm, height_cm = p_height_cm, depth_cm = p_depth_cm,
      is_category_main = p_is_category_main, is_on_main_page = p_is_on_main_page
    where id = p_id returning id into v_id;
    if v_id is null then raise exception 'work not found'; end if;
  end if;
  delete from work_images where work_id = v_id;
  insert into work_images (work_id, image_url, thumb_url, sort_order)
  select v_id, (x->>'image_url')::text, nullif(x->>'thumb_url', ''), (ord - 1) * 10
  from jsonb_array_elements(p_images) with ordinality as t(x, ord);
  return v_id;
end; $$;
revoke execute on function save_work_with_images(uuid, text, text, text, text, text, text, text, text, int, numeric, numeric, numeric, boolean, boolean, jsonb) from public;
grant execute on function save_work_with_images(uuid, text, text, text, text, text, text, text, text, int, numeric, numeric, numeric, boolean, boolean, jsonb) to authenticated;

-- ============ 1c. НАСТРОЙКИ САЙТА ============
-- Ключ-значение: одна строка = одна настройка. Новые настройки (тексты About и т.д.)
-- добавляются новыми ключами без изменения схемы.
-- Читать: всем. Писать: ТОЛЬКО админы из таблицы admins.
create table if not exists site_settings (
  key text primary key,
  value text not null default '',
  updated_at timestamptz not null default now()
);
alter table site_settings enable row level security;
drop policy if exists "site_settings_select_public" on site_settings;
drop policy if exists "site_settings_insert_admin" on site_settings;
drop policy if exists "site_settings_update_admin" on site_settings;
drop policy if exists "site_settings_delete_admin" on site_settings;
create policy "site_settings_select_public" on site_settings for select using (true);
create policy "site_settings_insert_admin" on site_settings for insert
  with check (exists (select 1 from admins where user_id = auth.uid()));
create policy "site_settings_update_admin" on site_settings for update
  using (exists (select 1 from admins where user_id = auth.uid()))
  with check (exists (select 1 from admins where user_id = auth.uid()));
create policy "site_settings_delete_admin" on site_settings for delete
  using (exists (select 1 from admins where user_id = auth.uid()));
insert into site_settings (key, value) values ('about_video_url', '')
  on conflict (key) do nothing;

-- ============ 2. ЗАЯВКИ ============
-- Форма "Хочу эту работу" / "Хочу заказную" пишет СЮДА (код: order_requests).
-- Внимание: старая таблица orders кодом не используется — если она пустая,
-- её можно удалить вручную: drop table orders;
-- Email Анне уходит через Edge Function, копия заявки хранится здесь для истории.
create table if not exists order_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact text not null, -- email / телефон / telegram, адрес НЕ показывается на сайте открыто
  work_id uuid references gallery(id) on delete set null,
  work_title text, -- какая работа интересует, может быть пусто для заказной
  message text,
  budget text,
  lang text not null default 'ru' check (lang in ('ru','en')),
  status text not null default 'new'
    check (status in ('new','replied','done')),
  created_at timestamptz not null default now()
);
-- Read/unread for orders (opening the detail window = read).
alter table order_requests add column if not exists is_read boolean not null default false;
-- Idempotency-ключ заявки (клиент + Edge Function): повторная отправка
-- той же формы не создаёт вторую заявку. Частичный индекс: NULL не трогает.
alter table order_requests add column if not exists idempotency_key text;
create unique index if not exists order_requests_idempotency_key on order_requests (idempotency_key) where idempotency_key is not null;
-- Main works.
-- is_category_main = работа представляет свою категорию на главной (карточка категории).
-- is_on_main_page  = главная работа на главной странице (большая карточка справа).
alter table gallery add column if not exists is_category_main boolean not null default false;
alter table gallery add column if not exists is_on_main_page boolean not null default false;
-- Единственность: не более одной главной в категории и не более одной главной на сайте.
-- Частичный уникальный индекс: действует только на строки с true, остальные не трогает.
-- Перед уникальным индексом чистим дубли главных работ по категориям
-- (аналогично чистке is_on_main_page ниже): в каждой категории остаётся самая свежая.
update gallery set is_category_main = false
where is_category_main
  and id not in (select distinct on (category) id from gallery where is_category_main order by category, created_at desc, id desc);
create unique index if not exists gallery_one_category_main on gallery (category) where is_category_main;
-- Индекс «одна главная на сайте» был на (id) — id и так уникален,
-- поэтому индекс ничего не гарантировал. Правильно: уникальный ключ-константа.
-- Старый индекс сбрасываем (if not exists иначе оставил бы старый),
-- дубли, накопившиеся из-за бага, чистим — оставляем самую свежую главную.
update gallery set is_on_main_page = false
where is_on_main_page
  and id <> (select id from gallery where is_on_main_page order by created_at desc, id desc limit 1);
drop index if exists gallery_one_main_page;
create unique index gallery_one_main_page on gallery ((true)) where is_on_main_page;
alter table order_requests enable row level security;
drop policy if exists "order_requests_insert_all" on order_requests;
drop policy if exists "order_requests_select_all" on order_requests;
drop policy if exists "order_requests_insert_public" on order_requests;
drop policy if exists "order_requests_select_auth" on order_requests;
drop policy if exists "order_requests_update_auth" on order_requests;
drop policy if exists "order_requests_delete_auth" on order_requests;
drop policy if exists "order_requests_select_admin" on order_requests;
drop policy if exists "order_requests_update_admin" on order_requests;
drop policy if exists "order_requests_delete_admin" on order_requests;
-- Создать заявку может ТОЛЬКО Edge Function (service_role, обход RLS).
-- Публичный INSERT закрыт: иначе бот слал бы POST напрямую по anon-ключу,
-- а запасная вставка с фронта давала дубли. Форма ходит только в Edge Function.
-- (Политика order_requests_insert_public удалена; строка drop выше чистит её в существующих БД.)
-- Читать/менять/удалять заявки — только админы. В админке есть раздел «Заявки».
create policy "order_requests_select_admin" on order_requests for select
  using (exists (select 1 from admins where user_id = auth.uid()));
create policy "order_requests_update_admin" on order_requests for update
  using (exists (select 1 from admins where user_id = auth.uid()))
  with check (exists (select 1 from admins where user_id = auth.uid()));
create policy "order_requests_delete_admin" on order_requests for delete
  using (exists (select 1 from admins where user_id = auth.uid()));

-- ============ 3. STORAGE ============
-- Bucket: Dashboard -> Storage -> New bucket, Name: paintings, Public = ON.
-- Эта строка создаёт его же через SQL (безопасно при повторном запуске).
insert into storage.buckets (id, name, public) values ('paintings', 'paintings', true)
  on conflict (id) do update set public = true;
drop policy if exists "read paintings" on storage.objects;
drop policy if exists "paintings_select" on storage.objects;
drop policy if exists "paintings_insert" on storage.objects;
drop policy if exists "paintings_update" on storage.objects;
drop policy if exists "paintings_delete" on storage.objects;
drop policy if exists "paintings_select_public" on storage.objects;
drop policy if exists "paintings_select_admin" on storage.objects;
drop policy if exists "paintings_write_auth" on storage.objects;
drop policy if exists "paintings_update_auth" on storage.objects;
drop policy if exists "paintings_delete_auth" on storage.objects;
drop policy if exists "paintings_insert_admin" on storage.objects;
drop policy if exists "paintings_update_admin" on storage.objects;
drop policy if exists "paintings_delete_admin" on storage.objects;
-- Список файлов бакета (storage list) — ТОЛЬКО админы. Иначе любой с anon-ключом
-- (он есть в бандле сайта) перечислял бы все файлы, включая фото hidden-работ.
-- Публичные ссылки на файлы работают и без этой политики (бакет public),
-- поэтому картинки на сайте и загрузка/удаление админом не пострадают.
create policy "paintings_select_admin" on storage.objects for select
  using (bucket_id = 'paintings' and exists (select 1 from admins where user_id = auth.uid()));
-- Загружать/менять/удалять — только админы.
create policy "paintings_insert_admin" on storage.objects for insert
  with check (bucket_id = 'paintings' and exists (select 1 from admins where user_id = auth.uid()));
create policy "paintings_update_admin" on storage.objects for update
  using (bucket_id = 'paintings' and exists (select 1 from admins where user_id = auth.uid()))
  with check (bucket_id = 'paintings' and exists (select 1 from admins where user_id = auth.uid()));
create policy "paintings_delete_admin" on storage.objects for delete
  using (bucket_id = 'paintings' and exists (select 1 from admins where user_id = auth.uid()));

-- ============ 4. ПРИМЕРЫ ============
-- Как добавить работу вручную (файлы лежат в КОРНЕ бакета, без paintings/paintings/):
-- insert into gallery (title_ru, title_en, category, description_ru, image_url, thumb_url, sort_order)
-- values (
-- 'Цветы ночи', 'Night Flowers', 'paintings',
-- 'Флюид-арт, яркие лепестки на чёрном фоне',
-- 'https://giepcxbhvbeeksaclgbd.supabase.co/storage/v1/object/public/paintings/full_xxx.jpg',
-- 'https://giepcxbhvbeeksaclgbd.supabase.co/storage/v1/object/public/paintings/thumb_xxx.jpg',
-- 100
-- );
-- Как поменять порядок внутри одной категории (пример: поднять картину вверх):
-- update gallery set sort_order = 200 where id = '...';
-- Сортировка на сайте: ORDER BY category, sort_order DESC, created_at DESC
-- Как скрыть работу, не удаляя:
-- update gallery set status = 'hidden' where id = '...';

-- ============ 5. CLEANUP: удалить старые RPC (окончательно) ============
-- Старые RPC больше не нужны: фронт вызывает только save_work_with_images.
-- Порядок: СНАЧАЛА деплой фронта и проверка сохранения работы,
-- ПОТОМ этот блок. Если выполнить DROP раньше деплоя, старый фронт в кеше
-- потеряет сохранение. Повторный запуск безопасен (IF EXISTS).
-- Откат после этого: восстановить старые RPC из архивной копии (его supabase.sql),
-- потом передеплоить старый фронт. Просто передеплоить старый фронт — не хватит.
drop function if exists save_work(uuid, text, text, text, text, text, text, text, text, text, text, int, boolean, boolean);
drop function if exists save_work(uuid, text, text, text, text, text, text, text, text, text, text, int, numeric, numeric, numeric, boolean, boolean);
drop function if exists save_work_images(uuid, jsonb);
