-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 018_venue_photos.sql: a venue's own pictures. Only admin access gets a
-- ticket; a ticket works once, for 10 minutes, and only for its own
-- picture; at most 12 a venue; staff never see a ticket; the TV lists
-- ready pictures in order; removed ones go after 30 days, with unfinished
-- uploads, and are logged. Made up venues only; rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000a2', 'desk-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.a', public.create_venue('Hotel A')::text, true);
insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, '101');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select set_config('test.b', public.create_venue('Hotel B')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role)
values (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a2', 'front_desk');

-- ===== 1. Only admin access gets a ticket, for its own venue ==================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
do $$
begin
  begin
    perform public.photo_ticket(current_setting('test.a')::uuid);
    raise exception 'FAIL 1: front desk got a ticket';
  exception when insufficient_privilege then null;
  end;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
do $$
begin
  begin
    perform public.photo_ticket(current_setting('test.a')::uuid);
    raise exception 'FAIL 1: another hotel got a ticket for Hotel A';
  exception when insufficient_privilege then null;
  end;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.t1', public.photo_ticket(current_setting('test.a')::uuid)->>'ticket', true);
select set_config('test.t2', public.photo_ticket(current_setting('test.a')::uuid)->>'ticket', true);
reset role;
do $$
begin
  if current_setting('test.t1') !~ '^[0-9a-f]{64}$' then
    raise exception 'FAIL 1: a ticket is not 64 random hex characters';
  end if;
end $$;
\echo 'PASS 1: only admin access gets a ticket, for its own venue'

-- ===== 2. Staff never see a ticket, and only the Worker can spend one ========
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
begin
  begin
    perform ticket from public.venue_photos where venue_id in (select id from public.venues where created_at = now());
    raise exception 'FAIL 2: the owner read a ticket';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.photo_take(current_setting('test.t1'));
    raise exception 'FAIL 2: the owner spent a ticket';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.venue_photos set state = 'ready';
    raise exception 'FAIL 2: the owner marked a picture ready';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.photo_cleanup_list();
    raise exception 'FAIL 2: the owner ran the clean up';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
\echo 'PASS 2: staff never see a ticket; only the Worker spends one or cleans up'

-- ===== 3. A ticket works once, gives its own key, and goes ready ==============
set local role service_role;
do $$
declare took jsonb;
begin
  took := public.photo_take(current_setting('test.t1'));
  if took->>'key' !~ ('^venues/' || current_setting('test.a') || '/[0-9a-f-]{36}$') then
    raise exception 'FAIL 3: the key is not the venue''s own: %', took;
  end if;
  if public.photo_take(current_setting('test.t1')) is not null then
    raise exception 'FAIL 3: a ticket worked twice';
  end if;
  if public.photo_take('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef') is not null then
    raise exception 'FAIL 3: a made up ticket worked';
  end if;
  if not public.photo_ready(took->>'key') then
    raise exception 'FAIL 3: the picture did not go ready';
  end if;
  if public.photo_ready(took->>'key') then
    raise exception 'FAIL 3: ready twice';
  end if;
  perform set_config('test.k1', took->>'key', true);
end $$;
reset role;
-- A ticket past its 10 minutes does nothing.
update public.venue_photos set ticket_until = now() - interval '1 second'
where ticket = current_setting('test.t2');
set local role service_role;
do $$
begin
  if public.photo_take(current_setting('test.t2')) is not null then
    raise exception 'FAIL 3: a late ticket worked';
  end if;
end $$;
reset role;
do $$
begin
  if (select count(*) from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action = 'photo_added') <> 1 then
    raise exception 'FAIL 3: the picture was not logged once';
  end if;
end $$;
\echo 'PASS 3: a ticket works once, in time, for its own picture, and is logged'

-- ===== 4. At most 12 a venue ==================================================
reset role;
insert into public.venue_photos (venue_id, object_key, state)
select current_setting('test.a')::uuid, 'venues/a/fill-' || i, 'ready' from generate_series(1, 11) i;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
begin
  begin
    perform public.photo_ticket(current_setting('test.a')::uuid);
    raise exception 'FAIL 4: a 13th picture was allowed';
  exception when check_violation then null;
  end;
end $$;
-- Removing one makes room.
update public.venue_photos set archived_at = now() where object_key = 'venues/a/fill-1';
select public.photo_ticket(current_setting('test.a')::uuid);
reset role;
\echo 'PASS 4: at most 12 pictures a venue; removing one makes room'

-- ===== 5. Admin titles and orders; front desk cannot; titles tidied ===========
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
update public.venue_photos set title = E'  The   pool\tat dusk ', sort_order = -1
where object_key = current_setting('test.k1');
do $$
begin
  begin
    update public.venue_photos set title = repeat('x', 41) where object_key = current_setting('test.k1');
    raise exception 'FAIL 5: a 41 character title was taken';
  exception when check_violation then null;
  end;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
update public.venue_photos set title = 'Desk was here';
reset role;
do $$
begin
  if (select title from public.venue_photos where venue_id in (select id from public.venues where created_at = now()) and object_key = current_setting('test.k1')) <> 'The pool at dusk' then
    raise exception 'FAIL 5: the title is %', (select title from public.venue_photos where venue_id in (select id from public.venues where created_at = now()) and object_key = current_setting('test.k1'));
  end if;
end $$;
\echo 'PASS 5: admin titles and orders pictures; front desk changes nothing'

-- ===== 6. The TV lists ready pictures, in order, from its own venue ===========
set local role service_role;
select set_config('test.c', (select code from public.tv_start(repeat('1', 64))), true);
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select public.pair_tv(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '101'), current_setting('test.c'));
reset role;
set local role service_role;
do $$
declare photos jsonb;
begin
  photos := public.tv_show(repeat('1', 64))->'photos';
  if jsonb_array_length(photos) <> 11 then
    raise exception 'FAIL 6: the TV got % pictures, not 11 (10 fill, 1 uploaded)', jsonb_array_length(photos);
  end if;
  if photos->0->>'title' <> 'The pool at dusk' then
    raise exception 'FAIL 6: the order is wrong: %', photos->0;
  end if;
  if photos::text like '%fill-1"%' or photos::text like '%venues/b/%' or photos::text like '%ticket%' then
    raise exception 'FAIL 6: a removed, waiting or other venue''s picture, or a ticket, reached the TV';
  end if;
end $$;
reset role;
\echo 'PASS 6: the TV lists its own venue''s ready pictures, in order'

-- ===== 7. The clean up: removed over 30 days, and unfinished after a day =====
update public.venue_photos set archived_at = now() - interval '31 days' where object_key = 'venues/a/fill-1';
update public.venue_photos set archived_at = now() - interval '2 days' where object_key = 'venues/a/fill-2';
update public.venue_photos set added_at = now() - interval '2 days'
where state = 'waiting' and ticket_until < now();
set local role service_role;
do $$
declare keys text[]; gone int;
begin
  keys := array(select public.photo_cleanup_list());
  if not ('venues/a/fill-1' = any (keys)) or 'venues/a/fill-2' = any (keys)
     or current_setting('test.k1') = any (keys) then
    raise exception 'FAIL 7: the clean up list is wrong: %', keys;
  end if;
  if array_length(keys, 1) <> 2 then
    raise exception 'FAIL 7: % to clean, not 2 (old removed, old unfinished)', array_length(keys, 1);
  end if;
  -- A key it never listed is not deleted, even if asked.
  gone := public.photo_cleanup_done(keys || array['venues/a/fill-2', current_setting('test.k1')]);
  if gone <> 2 then raise exception 'FAIL 7: % deleted, not 2', gone; end if;
  if public.photo_cleanup_done(keys) <> 0 then
    raise exception 'FAIL 7: the clean up ran twice';
  end if;
end $$;
reset role;
do $$
begin
  if (select count(*) from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action = 'photo_deleted') <> 1 then
    raise exception 'FAIL 7: the removed picture was not logged as deleted';
  end if;
  if not exists (select 1 from public.venue_photos where venue_id in (select id from public.venues where created_at = now()) and object_key = 'venues/a/fill-2') then
    raise exception 'FAIL 7: a picture removed 2 days ago was deleted';
  end if;
end $$;
\echo 'PASS 7: the clean up takes only what is old, once, and logs it'

-- ===== 8. Put back within 30 days, not after ==================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
update public.venue_photos set archived_at = null where object_key = 'venues/a/fill-2';
reset role;
update public.venue_photos set archived_at = now() - interval '40 days' where object_key = 'venues/a/fill-3';
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
begin
  if (select archived_at from public.venue_photos where venue_id in (select id from public.venues where created_at = now()) and object_key = 'venues/a/fill-2') is not null then
    raise exception 'FAIL 8: a picture removed 2 days ago could not be put back';
  end if;
  begin
    update public.venue_photos set archived_at = null where object_key = 'venues/a/fill-3';
    raise exception 'FAIL 8: a picture removed 40 days ago was put back';
  exception when object_not_in_prerequisite_state then null;
  end;
end $$;
reset role;
\echo 'PASS 8: Put back works within 30 days and is refused after'

rollback;
