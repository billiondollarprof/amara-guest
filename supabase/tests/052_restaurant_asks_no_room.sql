-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 052_restaurant_asks_no_room.sql: which codes ask for a room number. Made up
-- people and places only; rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000052a1', 'a52@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000052a1"}';
select set_config('test.a', public.create_venue('Hotel A')::text, true);
do $$
declare a uuid := current_setting('test.a')::uuid; k text;
begin
  foreach k in array array['restaurant','bar','gym','cinema','lobby','adverts'] loop
    perform public.tv_area(a, k);
  end loop;
  perform public.tv_area(a, 'bar', 'Pool bar');
  perform public.tv_area(a, 'other', 'Spa');
end $$;
reset role;
do $$
declare t record; asks boolean;
begin
  for t in select number, area, opinion_code from public.rooms where venue_id = current_setting('test.a')::uuid loop
    asks := (private.opinion_where(t.opinion_code) ->> 'asksRoom')::boolean;
    if asks is distinct from (t.area not in ('restaurant', 'bar')) then
      raise exception 'FAIL 1: % asks = %', t.number, asks; end if;
  end loop;
  -- A restaurant alone, with no hotel, never asks.
  update public.venues set kind = 'restaurant' where id = current_setting('test.a')::uuid;
  insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, 'Hall screen');
  if (private.opinion_where((select opinion_code from public.rooms where number = 'Hall screen'
      and venue_id = current_setting('test.a')::uuid)) ->> 'asksRoom')::boolean is distinct from false then
    raise exception 'FAIL 1: a restaurant alone asks'; end if;
end $$;
\echo 'PASS 1: a restaurant and a bar ask no room number, the other areas may'
rollback;
