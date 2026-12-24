-- AZart per-photo room-preview visibility (v14.6.0).
-- DEPLOYMENT ORDER: run this SQL FIRST in Supabase, then deploy the frontend
-- (loadWorkImages selects work_images.show_in_room).
--
-- Keeps the existing save_work_with_images signature unchanged; each object in
-- p_images may now include an optional boolean show_in_room (defaults to true).

alter table public.work_images
  add column if not exists show_in_room boolean not null default true;

create or replace function public.save_work_with_images(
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
