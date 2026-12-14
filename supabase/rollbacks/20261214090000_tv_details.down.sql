-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo for 20261214090000_tv_details.sql: tv_show as it was, and the dial
-- numbers gone. Never on a database with real venues: their dial lists go.
create or replace function private.tv_show(p_token_hash text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'kind', ve.kind,
    'thankYouMinutes', ve.thank_you_minutes,
    'currency', ve.currency,
    'dishes', case when ve.kind = 'restaurant' then coalesce((
      select jsonb_agg(jsonb_build_object(
               'section', d.section, 'name', d.name,
               'priceMinor', d.price_minor, 'note', d.note)
             order by d.section, d.sort_order, d.name)
      from public.dishes d
      where d.venue_id = ve.id and d.archived_at is null and not d.sold_out
    ), '[]'::jsonb) else '[]'::jsonb end
  )
  from private.tv_devices t
  join public.venues ve on ve.id = t.venue_id
  where t.token_hash = p_token_hash and t.room_id is not null
$$;
alter table public.venues drop column if exists dial_numbers;
drop function if exists private.dial_numbers_ok(jsonb);
