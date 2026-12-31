-- AZart: rename category 'various' -> 'art-objects'.
-- Apply in Supabase SQL Editor BEFORE deploying the new frontend and describe-artwork function.
begin;

alter table public.gallery
  drop constraint if exists gallery_category_check;

do $$
declare
  c_name text;
begin
  for c_name in
    select conname
    from pg_constraint
    where conrelid = 'public.gallery'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%category%'
      and pg_get_constraintdef(oid) ilike '%various%'
  loop
    execute format('alter table public.gallery drop constraint %I', c_name);
  end loop;
end $$;

update public.gallery
set category = 'art-objects'
where category = 'various';

alter table public.gallery
  add constraint gallery_category_check
  check (category in ('paintings', 'stones', 'art-objects'));

commit;
