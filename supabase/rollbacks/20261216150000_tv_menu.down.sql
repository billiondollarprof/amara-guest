-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261216150000_tv_menu.sql: the TV no longer shows the menu or takes
-- an order. Orders already sent lose their dishes; the requests stay.

drop function public.tv_order(text, jsonb);
drop function private.tv_order(text, jsonb);
alter table public.concierge_requests drop column items;
drop function private.order_items_ok(jsonb);

create or replace function private.tv_concierge(p_token_hash text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'kind', ve.kind,
    'off', to_jsonb(ve.concierge_off),
    'guest', s.id is not null,
    'asks', coalesce((
      select jsonb_agg(jsonb_build_object(
               'kind', q.kind, 'choice', q.choice,
               'askedAt', q.asked_at, 'doneAt', q.done_at)
             order by q.asked_at desc)
      from (select * from public.concierge_requests q
            where q.stay_id = s.id order by q.asked_at desc limit 20) q
    ), '[]'::jsonb)
  )
  from private.tv_devices t
  join public.venues ve on ve.id = t.venue_id
  left join public.stays s
    on s.room_id = t.room_id and s.venue_id = t.venue_id and s.checked_out_at is null
  where t.token_hash = p_token_hash and t.room_id is not null
$$;
