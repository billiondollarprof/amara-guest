-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 005_check_ins.sql: guests, stays, visit counting and the Gold List.
-- Made up guests only; rolled back at the end.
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
insert into public.rooms (venue_id, number)
select current_setting('test.a')::uuid, n::text from generate_series(101, 104) n;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select set_config('test.b', public.create_venue('Hotel B')::text, true);
insert into public.rooms (venue_id, number) values (current_setting('test.b')::uuid, '101');
reset role;
insert into public.venue_members (venue_id, user_id, role)
values (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a2', 'front_desk');

create temporary table r as
  select number, id, venue_id from public.rooms where venue_id in (select id from public.venues where created_at = now());
grant select on r to authenticated;

-- ===== 1. Phones are cleaned to one shape ===================================
do $$
begin
  if private.clean_phone('0803 123 4567') <> '+2348031234567' then raise exception 'FAIL 1: local'; end if;
  if private.clean_phone('+234 (803) 123-4567') <> '+2348031234567' then raise exception 'FAIL 1: +234'; end if;
  if private.clean_phone('00447700900123') <> '+447700900123' then raise exception 'FAIL 1: 00'; end if;
  if private.clean_phone('12345') is not null or private.clean_phone('call me') is not null then
    raise exception 'FAIL 1: junk accepted';
  end if;
end $$;
\echo 'PASS 1: phone numbers are cleaned to one shape, junk refused'

-- ===== 2. Front desk checks a guest in: visit 1 ==============================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
do $$
declare v record;
begin
  select * into v from public.check_in(current_setting('test.a')::uuid,
    (select id from r where number = '101' and venue_id = current_setting('test.a')::uuid),
    '  Ada   Obi ', '0803 123 4567');
  if v.visit_number <> 1 or v.gold then raise exception 'FAIL 2: first visit expected'; end if;
  if (select name from public.guests where venue_id in (select id from public.venues where created_at = now())) <> 'Ada Obi' then raise exception 'FAIL 2: name not tidied'; end if;
  perform set_config('test.stay1', v.stay_id::text, true);
end $$;
reset role;
do $$
begin
  if not exists (select 1 from public.activity_log
                 where venue_id in (select id from public.venues where created_at = now()) and action = 'checked_in' and record_id = current_setting('test.stay1')) then
    raise exception 'FAIL 2: not logged';
  end if;
  -- "Obi" and the phone digits: an id is written in 0-9 and a-f, so it can
  -- never contain them by chance ("ada" can, and did).
  if exists (select 1 from public.activity_log
             where venue_id in (select id from public.venues where created_at = now()) and record_id ilike '%obi%' or action ilike '%obi%'
                or record_id like '%8031234567%') then
    raise exception 'FAIL 2: the log names the guest';
  end if;
end $$;
\echo 'PASS 2: front desk checks in; visit 1; logged without the name'

-- ===== 3. One guest per room; double taps refused ============================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
do $$
begin
  begin perform public.check_in(current_setting('test.a')::uuid,
      (select id from r where number = '101' and venue_id = current_setting('test.a')::uuid), 'Someone Else');
    raise exception 'FAIL 3: a second guest in room 101';
  exception when unique_violation then
    -- The screen turns this word into "That room already has a guest".
    if sqlerrm <> 'room_occupied' then raise exception 'FAIL 3: unclear refusal: %', sqlerrm; end if;
  end;
  begin perform public.check_in(current_setting('test.a')::uuid,
      (select id from r where number = '102' and venue_id = current_setting('test.a')::uuid), 'Ada Obi', '08031234567');
    raise exception 'FAIL 3: the same guest checked in twice within 30 seconds';
  exception when unique_violation then null; end;
end $$;
reset role;
-- The database itself holds the rule too, whoever writes.
do $$
begin
  begin
    insert into public.stays (venue_id, guest_id, room_id, visit_number)
    select venue_id, guest_id, room_id, 1 from public.stays where venue_id in (select id from public.venues where created_at = now()) and checked_out_at is null limit 1;
    raise exception 'FAIL 3: the database allowed two open stays in one room';
  exception when unique_violation then null; end;
end $$;
\echo 'PASS 3: one guest per room, and a double tap is refused'

-- ===== 4. Check out, come back: visit 2, then 3 and the Gold List ============
-- Move the first stay back in time, as if it were last month.
update public.guests set last_stay_at = now() - interval '30 days';
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
do $$
declare v record;
begin
  perform private.check_out((select id from public.stays where venue_id in (select id from public.venues where created_at = now()) and checked_out_at is null));
  if exists (select 1 from public.stays where venue_id in (select id from public.venues where created_at = now()) and checked_out_at is null) then raise exception 'FAIL 4: still open'; end if;
  select * into v from public.check_in(current_setting('test.a')::uuid,
    (select id from r where number = '103' and venue_id = current_setting('test.a')::uuid), 'Ada Obi', '+2348031234567');
  if v.visit_number <> 2 or v.gold then raise exception 'FAIL 4: visit 2 expected'; end if;
end $$;
reset role;
update public.guests set last_stay_at = now() - interval '30 days';
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
do $$
declare v record;
begin
  perform private.check_out((select id from public.stays where venue_id in (select id from public.venues where created_at = now()) and checked_out_at is null));
  select * into v from public.check_in(current_setting('test.a')::uuid,
    (select id from r where number = '101' and venue_id = current_setting('test.a')::uuid), 'Ada Obi', '0803-123-4567');
  if v.visit_number <> 3 or not v.gold then raise exception 'FAIL 4: visit 3 and Gold List expected'; end if;
  if (select count(*) from public.guests where venue_id in (select id from public.venues where created_at = now())) <> 1 then raise exception 'FAIL 4: the same phone made a new guest'; end if;
  begin perform private.check_out((select id from public.stays where venue_id in (select id from public.venues where created_at = now()) and checked_out_at is not null limit 1));
    raise exception 'FAIL 4: checked out twice';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;
\echo 'PASS 4: visits count 1, 2, 3; the third joins the Gold List; one guest per phone'

-- ===== 5. Guests without a phone, bad input ==================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
do $$
declare v record;
begin
  select * into v from public.check_in(current_setting('test.a')::uuid,
    (select id from r where number = '104' and venue_id = current_setting('test.a')::uuid), 'Walk In');
  if v.visit_number <> 1 then raise exception 'FAIL 5: no phone should still check in'; end if;
  begin perform public.check_in(current_setting('test.a')::uuid,
      (select id from r where number = '102' and venue_id = current_setting('test.a')::uuid), '   ');
    raise exception 'FAIL 5: no name accepted';
  exception when invalid_parameter_value then null; end;
  begin perform public.check_in(current_setting('test.a')::uuid,
      (select id from r where number = '102' and venue_id = current_setting('test.a')::uuid), 'Bad Phone', '12');
    raise exception 'FAIL 5: a bad phone accepted';
  exception when invalid_parameter_value then null; end;
  begin insert into public.guests (venue_id, name) values (current_setting('test.a')::uuid, 'Direct');
    raise exception 'FAIL 5: a guest was written directly';
  exception when insufficient_privilege then null; end;
  begin update public.stays set checked_out_at = now();
    raise exception 'FAIL 5: a stay was changed directly';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo 'PASS 5: no phone is fine; no name, a bad phone and direct writes are refused'

-- ===== 6. Hotel A cannot touch hotel B ======================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
begin
  begin perform public.check_in(current_setting('test.b')::uuid,
      (select id from r where venue_id = current_setting('test.b')::uuid), 'Intruder');
    raise exception 'FAIL 6: checked into hotel B';
  exception when insufficient_privilege then null; end;
  -- A room of hotel B used with hotel A's own id.
  begin perform public.check_in(current_setting('test.a')::uuid,
      (select id from r where venue_id = current_setting('test.b')::uuid), 'Sneaky');
    raise exception 'FAIL 6: used hotel B''s room';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;
-- And an open stay at B cannot be checked out by A.
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select public.check_in(current_setting('test.b')::uuid,
  (select id from r where venue_id = current_setting('test.b')::uuid), 'Guest B');
reset role;
select set_config('test.stay_b', (select id::text from public.stays where venue_id in (select id from public.venues where created_at = now()) and venue_id = current_setting('test.b')::uuid), true);
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
begin
  begin perform private.check_out(current_setting('test.stay_b')::uuid);
    raise exception 'FAIL 6: checked out hotel B''s guest';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;
\echo 'PASS 6: hotel A cannot check in to, use rooms of, or check out of hotel B'

-- ===== 7. An archived room takes no guests ===================================
update public.rooms set archived_at = now() where venue_id in (select id from public.venues where created_at = now()) and number = '102' and venue_id = current_setting('test.a')::uuid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
do $$
begin
  begin perform public.check_in(current_setting('test.a')::uuid,
      (select id from r where number = '102' and venue_id = current_setting('test.a')::uuid), 'Late Guest');
    raise exception 'FAIL 7: checked into an archived room';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;
\echo 'PASS 7: an archived room takes no guests'

rollback;
