-- AZart — Supabase SQL. The ONLY canonical SQL file in the project.
-- Run the entire file in Supabase -> SQL Editor -> Run. Safe to run repeatedly (idempotent).
-- Project: https://giepcxbhvbeeksaclgbd.supabase.co
--
-- SETUP ORDER:
-- 1. Supabase -> Authentication -> Sign-in / Providers -> Email: turn off "Allow new users to sign up".
-- Otherwise, anyone can register and see the login form (they still cannot write anything; see step 3).
-- 2. Create an admin: Authentication -> Add user -> email + a strong password.
-- Copy this user's UUID (the UID column in the user list).
-- 3. Insert the UUID into INSERT INTO admins at the bottom of this file (uncomment the line) and run the entire SQL.
-- 4. Reload the site and open Site Management with this email and password.
--
-- SECURITY: ONLY users in the admins table can write to the gallery and Storage or read orders
-- . An authenticated user is NOT automatically an admin.
-- The order form submits only through the Edge Function + Turnstile (public INSERT into orders is blocked; see section 2).
-- Email to Anna is sent by the supabase/functions/send-order-email Edge Function (see README).

-- ============ 0. ADMINS ============
-- This table alone determines who is an admin. Admins can only be added/removed
-- through SQL Editor (service role): there are no INSERT/UPDATE/DELETE policies here.
create table if not exists admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table admins enable row level security;
drop policy if exists "admins_select_own" on admins;
create policy "admins_select_own" on admins for select using (auth.uid() = user_id);
-- INSERT THE ADMIN UUID HERE (copy it from Authentication -> Users -> UID) and uncomment:
-- insert into admins (user_id) values ('<admin UUID>');
-- Remove an admin: delete from admins where user_id = '<UUID>';

-- ============ 1. GALLERY ============
create table if not exists gallery (
  id uuid primary key default gen_random_uuid(),
  title_ru text not null,
  title_en text,
  category text not null check (category in ('paintings','stones','art-objects')),
  -- paintings = Paintings, stones = Painted stones, art-objects = Art objects (vases, bottles)
  description_ru text,
  description_en text,
  price integer check (price is null or price > 0), -- optional whole amount in site currency; NULL means Price on request
  status text not null default 'available'
    check (status in ('available','sold','hidden')),
  -- available = Available
  -- sold = Sold
  -- hidden = Hidden, not deleted, and not displayed to visitors
  youtube_url text, -- optional; Anna adds the video URL herself
  image_url text not null, -- full, 1600px
  thumb_url text, -- thumbnail, 800px, for the gallery grid
  sort_order int not null default 0, -- order WITHIN the category; higher values appear first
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
-- Read access: everyone can read non-hidden rows. Only admins can see hidden rows.
create policy "gallery_select_public" on gallery for select
  using (status is distinct from 'hidden' or exists (select 1 from admins where user_id = auth.uid()));
-- Write access: ONLY admins listed in the admins table.
create policy "gallery_insert_admin" on gallery for insert
  with check (exists (select 1 from admins where user_id = auth.uid()));
create policy "gallery_update_admin" on gallery for update
  using (exists (select 1 from admins where user_id = auth.uid()))
  with check (exists (select 1 from admins where user_id = auth.uid()));
create policy "gallery_delete_admin" on gallery for delete
  using (exists (select 1 from admins where user_id = auth.uid()));
-- Indexes: one global order shared by the catalog and category views.
create index if not exists gallery_sort_idx
  on gallery (sort_order desc, created_at desc, id);
create index if not exists gallery_status_idx on gallery (status);

-- ============ 1b. ORDERING (ATOMIC) ============
-- sort_order is the single global order shared by the catalog and category pages.
-- persistOrder saves the full order with one RPC call: either all rows are updated or none.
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

-- ============ 1c. WORK PHOTOS + DIMENSIONS ============
-- Up to 3 photos per work: rows in work_images. The cover (gallery.image_url/thumb_url)
-- remains the first photo; the grid, home page, and order form already use it.
-- Dimensions: width_cm / height_cm / depth_cm (numeric, cm). Depth is optional.
alter table gallery add column if not exists width_cm numeric;
alter table gallery add column if not exists height_cm numeric;
alter table gallery add column if not exists depth_cm numeric;
-- Style and tags: one style key + tag keys from the work_attributes vocabulary.
-- Works store only keys; labels live in work_attributes and are edited there.
alter table gallery add column if not exists style_key text;
alter table gallery add column if not exists tag_keys text[] not null default '{}';
create index if not exists gallery_style_idx on gallery (style_key);
create table if not exists work_images (
  id uuid primary key default gen_random_uuid(),
  work_id uuid not null references gallery(id) on delete cascade,
  image_url text not null, -- full, 1600px
  thumb_url text, -- thumbnail, 800px
  sort_order int not null default 0, -- photo order within a work; higher values come first
  show_in_room boolean not null default true, -- whether this photo can be shown in room preview
  created_at timestamptz not null default now()
);
alter table work_images add column if not exists show_in_room boolean not null default true;
alter table work_images enable row level security;
drop policy if exists "work_images_select_public" on work_images;
drop policy if exists "work_images_insert_admin" on work_images;
drop policy if exists "work_images_update_admin" on work_images;
drop policy if exists "work_images_delete_admin" on work_images;
-- Read access: photos of non-hidden works are public; photos of hidden works are admin-only.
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

-- ============ 1d. WORK PHOTOS: BACKFILL ===========
-- DEPLOYMENT ORDER: run this SQL FIRST, then deploy the frontend (see README).
-- (Saving the photo list is done by save_work_with_images in 1e, in one transaction.)

-- Backfill (idempotent): existing works receive their single existing photo
-- in work_images; otherwise, it would disappear from the detail card after the update.
insert into work_images (work_id, image_url, thumb_url, sort_order)
select id, image_url, thumb_url, 0 from gallery g
where image_url is not null
  and not exists (select 1 from work_images wi where wi.work_id = g.id);


-- ============ 1e. SAVE WORK: ONE TRANSACTION ===========
-- save_work_with_images: gallery + flag resets + photos + cover in a single RPC.
-- Previously there were two transactions (save_work, then save_work_images): if the second
-- failed, the cover was new while the photo list remained old, and catch attempted to roll back
-- the gallery with a separate request that could also fail. Now, on an RPC error,
-- nothing in the database changes, so catch does not need a rollback.
-- The cover (gallery.image_url/thumb_url) is taken from the first photo in p_images —
-- the frontend no longer calculates it, so the cover and photo list cannot diverge.

-- The signature changed (p_style_key / p_tag_keys added): in Postgres,
-- create or replace with different arguments creates a SECOND function,
-- so drop the old signature first.
drop function if exists save_work_with_images(uuid, text, text, text, text, text, text, text, text, int, numeric, numeric, numeric, boolean, boolean, jsonb);
drop function if exists save_work_with_images(uuid, text, text, text, text, text, text, text, text, int, numeric, numeric, numeric, boolean, boolean, text, text[], jsonb);
create or replace function save_work_with_images(
  p_id uuid,
  p_title_ru text, p_title_en text, p_category text,
  p_description_ru text, p_description_en text, p_price integer,
  p_status text, p_youtube_url text,
  p_sort_order int,
  p_width_cm numeric, p_height_cm numeric, p_depth_cm numeric,
  p_is_category_main boolean, p_is_on_main_page boolean,
  p_style_key text, p_tag_keys text[],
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
    insert into gallery (title_ru, title_en, category, description_ru, description_en, price, status, youtube_url, image_url, thumb_url, sort_order, width_cm, height_cm, depth_cm, is_category_main, is_on_main_page, style_key, tag_keys)
    values (p_title_ru, p_title_en, p_category, p_description_ru, p_description_en, p_price, p_status, p_youtube_url, v_cover_url, v_cover_thumb, p_sort_order, p_width_cm, p_height_cm, p_depth_cm, p_is_category_main, p_is_on_main_page, p_style_key, coalesce(p_tag_keys, '{}'))
    returning id into v_id;
  else
    update gallery set
      title_ru = p_title_ru, title_en = p_title_en, category = p_category,
      description_ru = p_description_ru, description_en = p_description_en,
      price = p_price, status = p_status, youtube_url = p_youtube_url,
      image_url = v_cover_url, thumb_url = v_cover_thumb, sort_order = p_sort_order,
      width_cm = p_width_cm, height_cm = p_height_cm, depth_cm = p_depth_cm,
      is_category_main = p_is_category_main, is_on_main_page = p_is_on_main_page,
      style_key = p_style_key, tag_keys = coalesce(p_tag_keys, '{}')
    where id = p_id returning id into v_id;
    if v_id is null then raise exception 'work not found'; end if;
  end if;
  delete from work_images where work_id = v_id;
  insert into work_images (work_id, image_url, thumb_url, sort_order, show_in_room)
  select
    v_id,
    (x->>'image_url')::text,
    nullif(x->>'thumb_url', ''),
    (ord - 1) * 10,
    coalesce((x->>'show_in_room')::boolean, true)
  from jsonb_array_elements(p_images) with ordinality as t(x, ord);
  return v_id;
end; $$;
revoke execute on function save_work_with_images(uuid, text, text, text, text, text, integer, text, text, int, numeric, numeric, numeric, boolean, boolean, text, text[], jsonb) from public;
grant execute on function save_work_with_images(uuid, text, text, text, text, text, integer, text, text, int, numeric, numeric, numeric, boolean, boolean, text, text[], jsonb) to authenticated;

-- ============ 1c. SITE SETTINGS ============
-- Key-value storage: one row = one setting. New settings (About text, etc.)
-- are added as new keys without changing the schema.
-- Read access: everyone. Write access: ONLY admins listed in the admins table.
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

-- ============ 2. ORDERS ============
-- The "I want this work" / "I want a custom work" form writes HERE (table: order_requests).
-- Note: the old orders table is not used by the code; if it is empty,
-- it can be dropped manually: drop table orders;
-- Email to Anna is sent through the Edge Function; a copy of each request is stored here for history.
create table if not exists order_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact text not null, -- email / phone / Telegram; the address is NOT displayed publicly on the site
  work_id uuid references gallery(id) on delete set null,
  work_title text, -- the work the customer is interested in; may be empty for a custom order
  message text,
  budget text,
  lang text not null default 'ru' check (lang in ('ru','en')),
  status text not null default 'new'
    check (status in ('new','replied','done')),
  created_at timestamptz not null default now()
);
-- Read/unread for orders (opening the detail window = read).
alter table order_requests add column if not exists is_read boolean not null default false;
-- Order idempotency key (client + Edge Function): resubmitting
-- the same form does not create a second request. Partial index: NULL values are ignored.
alter table order_requests add column if not exists idempotency_key text;
create unique index if not exists order_requests_idempotency_key on order_requests (idempotency_key) where idempotency_key is not null;
-- Main works.
-- is_category_main = this work represents its category on the home page (category card).
-- is_on_main_page = featured work on the home page (large card on the right).
alter table gallery add column if not exists is_category_main boolean not null default false;
alter table gallery add column if not exists is_on_main_page boolean not null default false;
-- Uniqueness: at most one featured work per category and one featured work on the entire site.
-- Partial unique index: applies only to rows with true; all other rows are unaffected.
-- Before creating the unique index, remove duplicate featured works within categories
-- (as with the is_on_main_page cleanup below): keep the newest work in each category.
update gallery set is_category_main = false
where is_category_main
  and id not in (select distinct on (category) id from gallery where is_category_main order by category, created_at desc, id desc);
create unique index if not exists gallery_one_category_main on gallery (category) where is_category_main;
-- The "one featured work on the site" index used (id), which is already unique,
-- so the index guaranteed nothing. The correct approach is a unique constant key.
-- Drop the old index (IF NOT EXISTS would otherwise leave it in place),
-- and remove duplicates accumulated due to the bug, keeping the newest featured work.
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
-- ONLY the Edge Function can create an order (service_role bypasses RLS).
-- Public INSERT is blocked: otherwise, a bot could POST directly using the anon key,
-- and a frontend fallback insert could create duplicates. The form calls only the Edge Function.
-- (The order_requests_insert_public policy was removed; the DROP statement above removes it from existing databases.)
-- Only admins can read/update/delete orders. The admin panel has an Orders section.
create policy "order_requests_select_admin" on order_requests for select
  using (exists (select 1 from admins where user_id = auth.uid()));
create policy "order_requests_update_admin" on order_requests for update
  using (exists (select 1 from admins where user_id = auth.uid()))
  with check (exists (select 1 from admins where user_id = auth.uid()));
create policy "order_requests_delete_admin" on order_requests for delete
  using (exists (select 1 from admins where user_id = auth.uid()));

-- ============ 2b. TAGS AND STYLES VOCABULARY ============
-- work_attributes: the tag/style vocabulary for gallery filters.
-- Works and filters reference the immutable key; labels are editable from
-- the admin Settings tab (renaming changes labels only, never the key).
-- is_active = false hides the entry from filters without deleting it.
create table if not exists work_attributes (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('style','tag')),
  key text not null,
  label_ru text not null,
  label_en text not null,
  sort_order int not null default 0, -- order within the kind; lower values come first
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
-- One key per kind: the same slug may exist once as a style and once as a tag.
create unique index if not exists work_attributes_kind_key on work_attributes (kind, key);
create index if not exists work_attributes_kind_sort_idx on work_attributes (kind, sort_order);
alter table work_attributes enable row level security;
drop policy if exists "work_attributes_select_public" on work_attributes;
drop policy if exists "work_attributes_insert_admin" on work_attributes;
drop policy if exists "work_attributes_update_admin" on work_attributes;
drop policy if exists "work_attributes_delete_admin" on work_attributes;
-- Read access: everyone (visitors need labels for filters).
create policy "work_attributes_select_public" on work_attributes for select using (true);
-- Write access: ONLY admins listed in the admins table.
create policy "work_attributes_insert_admin" on work_attributes for insert
  with check (exists (select 1 from admins where user_id = auth.uid()));
create policy "work_attributes_update_admin" on work_attributes for update
  using (exists (select 1 from admins where user_id = auth.uid()))
  with check (exists (select 1 from admins where user_id = auth.uid()));
create policy "work_attributes_delete_admin" on work_attributes for delete
  using (exists (select 1 from admins where user_id = auth.uid()));
-- Starter vocabulary: inserted once (on conflict do nothing).
insert into work_attributes (kind, key, label_ru, label_en, sort_order, is_active) values
  ('style', 'abstract', 'Абстракция', 'Abstract', 10, true),
  ('style', 'fluid-art', 'Флюид-арт', 'Fluid art', 20, true),
  ('style', 'landscape', 'Пейзаж', 'Landscape', 30, true),
  ('style', 'still-life', 'Натюрморт', 'Still life', 40, true),
  ('style', 'portrait', 'Портрет', 'Portrait', 50, true),
  ('tag', 'flowers', 'Цветы', 'Flowers', 10, true),
  ('tag', 'tree', 'Дерево', 'Tree', 20, true),
  ('tag', 'cat', 'Кот', 'Cat', 30, true),
  ('tag', 'sea', 'Море', 'Sea', 40, true),
  ('tag', 'mountains', 'Горы', 'Mountains', 50, true)
on conflict (kind, key) do nothing;

-- strip_work_attribute: deleting a vocabulary entry removes its key from
-- every work first (called by the app before deleting the entry row):
-- a style key is cleared, a tag key is removed from the array.
-- Without it, works would keep references to deleted keys.
create or replace function strip_work_attribute(p_kind text, p_key text)
returns void
language plpgsql
as $$
begin
  if not exists (select 1 from admins where user_id = auth.uid()) then
    raise exception 'not admin';
  end if;
  if p_kind = 'style' then
    update gallery set style_key = null where style_key = p_key;
  elsif p_kind = 'tag' then
    update gallery set tag_keys = array_remove(tag_keys, p_key) where p_key = any(tag_keys);
  end if;
end;
$$;
revoke execute on function strip_work_attribute(text, text) from public;
grant execute on function strip_work_attribute(text, text) to authenticated;

-- ============ 3. STORAGE ============
-- Bucket: Dashboard -> Storage -> New bucket, Name: paintings, Public = ON.
-- This statement also creates it through SQL (safe to run repeatedly).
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
-- Listing bucket files (Storage list) is admin-only. Otherwise, anyone with the anon key
-- (which is included in the site bundle) could list every file, including photos of hidden works.
-- Public file URLs work without this policy (the bucket is public),
-- so site images and admin uploads/deletions are unaffected.
create policy "paintings_select_admin" on storage.objects for select
  using (bucket_id = 'paintings' and exists (select 1 from admins where user_id = auth.uid()));
-- Only admins can upload, update, or delete.
create policy "paintings_insert_admin" on storage.objects for insert
  with check (bucket_id = 'paintings' and exists (select 1 from admins where user_id = auth.uid()));
create policy "paintings_update_admin" on storage.objects for update
  using (bucket_id = 'paintings' and exists (select 1 from admins where user_id = auth.uid()))
  with check (bucket_id = 'paintings' and exists (select 1 from admins where user_id = auth.uid()));
create policy "paintings_delete_admin" on storage.objects for delete
  using (bucket_id = 'paintings' and exists (select 1 from admins where user_id = auth.uid()));

-- ============ 4. EXAMPLES ============
-- How to add a work manually (files are stored at the BUCKET ROOT, without a paintings/paintings/ prefix):
-- insert into gallery (title_ru, title_en, category, description_ru, image_url, thumb_url, sort_order)
-- values (
-- 'Night Flowers', 'Night Flowers', 'paintings',
-- 'Fluid art, bright petals on a black background',
-- 'https://giepcxbhvbeeksaclgbd.supabase.co/storage/v1/object/public/paintings/full_xxx.jpg',
-- 'https://giepcxbhvbeeksaclgbd.supabase.co/storage/v1/object/public/paintings/thumb_xxx.jpg',
-- 100
-- );
-- How to change the global catalog order (example: move a work up):
-- update gallery set sort_order = 200 where id = '...';
-- Site sorting: ORDER BY sort_order DESC, created_at DESC, id
-- How to hide a work without deleting it:
-- update gallery set status = 'hidden' where id = '...';
