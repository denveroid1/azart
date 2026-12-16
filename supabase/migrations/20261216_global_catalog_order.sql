-- AZart global catalog ordering.
-- Preserve the existing order inside each category, then place categories in a
-- predictable initial sequence. The admin can subsequently interleave works
-- across categories; sort_order is now the single global order.
with ranked as (
  select
    id,
    row_number() over (
      order by
        case category
          when 'paintings' then 1
          when 'stones' then 2
          when 'various' then 3
          else 4
        end,
        sort_order desc,
        created_at desc,
        id
    ) as position,
    count(*) over () as total
  from public.gallery
)
update public.gallery as g
set sort_order = (ranked.total - ranked.position + 1) * 10
from ranked
where ranked.id = g.id;

drop index if exists public.gallery_category_sort_idx;
create index if not exists gallery_sort_idx
  on public.gallery (sort_order desc, created_at desc, id);
