-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 029_pin_actions.sql: the PIN before the six hard to undo actions
-- (20261216050000_pin_actions). The old doors are closed to staff; a wrong
-- PIN does nothing and counts; 5 wrong PINs lock, and then even the right
-- one does nothing; the right PIN does the action; the PIN never widens who
-- may act. Made up people; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1', 'owner-e@test.amara'),
  ('00000000-0000-0000-0000-0000000000e2', 'desk-e@test.amara'),
  ('00000000-0000-0000-0000-0000000000e3', 'house-e@test.amara'),
  ('00000000-0000-0000-0000-0000000000e4', 'desk2-e@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e1"}';
select set_config('test.e', public.create_venue('Hotel E')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.e')::uuid, '00000000-0000-0000-0000-0000000000e2', 'front_desk'),
  (current_setting('test.e')::uuid, '00000000-0000-0000-0000-0000000000e3', 'housekeeping'),
  (current_setting('test.e')::uuid, '00000000-0000-0000-0000-0000000000e4', 'front_desk');
insert into public.rooms (venue_id, number) values
  (current_setting('test.e')::uuid, '601'), (current_setting('test.e')::uuid, '602');
-- The owner's PIN is 2580, front desk's 1470; housekeeping has none.
insert into private.user_pins (user_id, pin_hash) values
  ('00000000-0000-0000-0000-0000000000e1', extensions.crypt('2580', extensions.gen_salt('bf'))),
  ('00000000-0000-0000-0000-0000000000e2', extensions.crypt('1470', extensions.gen_salt('bf')));
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e2"}';
select set_config('test.s', (select stay_id from public.check_in(current_setting('test.e')::uuid,
  (select id from public.rooms where venue_id = current_setting('test.e')::uuid and number = '601'),
  'Ada Test'))::text, true);
select set_config('test.p', public.record_payment(current_setting('test.s')::uuid, 500000, 'cash')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e1"}';
select set_config('test.b', public.book(current_setting('test.e')::uuid,
  (select id from public.rooms where venue_id = current_setting('test.e')::uuid and number = '602'),
  'Obi Test', null, current_date + 3, current_date + 4)::text, true);
reset role;

-- ===== 1. The doors without a PIN are closed to staff =========================
do $$
declare f text;
begin
  foreach f in array array['public.check_out(uuid)', 'public.remove_payment(uuid)',
    'public.team_remove(uuid,uuid)', 'public.booking_cancel(uuid)',
    'public.hook_key_new(uuid)', 'public.hook_key_stop(uuid)'] loop
    if has_function_privilege('authenticated', f, 'execute')
       or has_function_privilege('anon', f, 'execute') then
      raise exception 'FAIL 1: staff or the public can still run %', f;
    end if;
  end loop;
  foreach f in array array['public.check_out(uuid,text)', 'public.remove_payment(uuid,text)',
    'public.team_remove(uuid,uuid,text)', 'public.booking_cancel(uuid,text)',
    'public.hook_key_new(uuid,text)', 'public.hook_key_stop(uuid,text)'] loop
    if not has_function_privilege('authenticated', f, 'execute') then
      raise exception 'FAIL 1: staff cannot run %', f;
    end if;
    if has_function_privilege('anon', f, 'execute') then
      raise exception 'FAIL 1: the public can run %', f;
    end if;
  end loop;
end $$;
\echo 'PASS 1: only the doors with a PIN are open, and only to staff'

-- ===== 2. A wrong PIN does nothing, and counts ================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e2"}';
do $$
begin
  if public.check_out(current_setting('test.s')::uuid, '0000') <> 'wrong_pin' then
    raise exception 'FAIL 2: a wrong PIN was not refused';
  end if;
  -- Not 4 digits: refused without spending a try.
  if public.check_out(current_setting('test.s')::uuid, '12a4') <> 'wrong_pin'
     or public.check_out(current_setting('test.s')::uuid, null) <> 'wrong_pin' then
    raise exception 'FAIL 2: a badly typed PIN was not refused';
  end if;
end $$;
reset role;
do $$
begin
  if (select checked_out_at from public.stays where id = current_setting('test.s')::uuid) is not null then
    raise exception 'FAIL 2: a wrong PIN checked the guest out';
  end if;
  if (select failed_attempts from private.user_pins
      where user_id = '00000000-0000-0000-0000-0000000000e2') <> 1 then
    raise exception 'FAIL 2: the wrong tries were not counted as one';
  end if;
end $$;
\echo 'PASS 2: a wrong PIN does nothing, and counts once'

-- ===== 3. The PIN never widens who may act ====================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e2"}';
do $$
begin
  -- Front desk, right PIN, but removing money is admin only.
  begin
    perform public.remove_payment(current_setting('test.p')::uuid, '1470');
    raise exception 'FAIL 3: front desk removed a payment';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.hook_key_new(current_setting('test.e')::uuid, '1470');
    raise exception 'FAIL 3: front desk made a booking system key';
  exception when insufficient_privilege then null;
  end;
end $$;
-- Housekeeping cannot check a guest out, PIN or not, and spends no try.
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e3"}';
do $$
begin
  begin
    perform public.check_out(current_setting('test.s')::uuid, '1234');
    raise exception 'FAIL 3: housekeeping checked a guest out';
  exception when insufficient_privilege then null;
  end;
end $$;
-- A second front desk with no PIN yet: no_pin, nothing happens.
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e4"}';
do $$
begin
  if public.check_out(current_setting('test.s')::uuid, '1234') <> 'no_pin' then
    raise exception 'FAIL 3: someone with no PIN was not told no_pin';
  end if;
end $$;
reset role;
\echo 'PASS 3: the right PIN does not give anyone more than their access'

-- ===== 4. The right PIN acts ==================================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e1"}';
do $$
declare v_key text;
begin
  if public.remove_payment(current_setting('test.p')::uuid, '2580') <> 'done' then
    raise exception 'FAIL 4: remove_payment did not answer done';
  end if;
  if public.booking_cancel(current_setting('test.b')::uuid, '2580') <> 'done' then
    raise exception 'FAIL 4: booking_cancel did not answer done';
  end if;
  v_key := public.hook_key_new(current_setting('test.e')::uuid, '2580');
  if v_key !~ '^agh_[0-9a-f]{64}$' then
    raise exception 'FAIL 4: hook_key_new did not answer a key: %', v_key;
  end if;
  if public.hook_key_stop(current_setting('test.e')::uuid, '2580') <> 'done' then
    raise exception 'FAIL 4: hook_key_stop did not answer done';
  end if;
  if public.team_remove(current_setting('test.e')::uuid,
       '00000000-0000-0000-0000-0000000000e3', '2580') <> 'done' then
    raise exception 'FAIL 4: team_remove did not answer done';
  end if;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e2"}';
do $$
begin
  if public.check_out(current_setting('test.s')::uuid, '1470') <> 'done' then
    raise exception 'FAIL 4: check_out did not answer done';
  end if;
end $$;
reset role;
do $$
begin
  if (select checked_out_at from public.stays where id = current_setting('test.s')::uuid) is null
     or (select archived_at from public.payments where id = current_setting('test.p')::uuid) is null
     or (select status from public.bookings where id = current_setting('test.b')::uuid) <> 'cancelled'
     or exists (select 1 from public.venue_hook_keys
                where venue_id = current_setting('test.e')::uuid and stopped_at is null)
     or exists (select 1 from public.venue_members
                where venue_id = current_setting('test.e')::uuid
                  and user_id = '00000000-0000-0000-0000-0000000000e3' and removed_at is null) then
    raise exception 'FAIL 4: an action answered done but did not happen';
  end if;
  if (select failed_attempts from private.user_pins
      where user_id = '00000000-0000-0000-0000-0000000000e2') <> 0 then
    raise exception 'FAIL 4: the right PIN did not clear the wrong tries';
  end if;
end $$;
\echo 'PASS 4: the right PIN does each of the six actions'

-- ===== 5. Five wrong PINs lock, and then even the right one does nothing ======
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e1"}';
do $$
declare i int;
begin
  for i in 1..4 loop
    if public.hook_key_new(current_setting('test.e')::uuid, '1111') <> 'wrong_pin' then
      raise exception 'FAIL 5: try % was not wrong_pin', i;
    end if;
  end loop;
  if public.hook_key_new(current_setting('test.e')::uuid, '1111') <> 'locked' then
    raise exception 'FAIL 5: the fifth wrong PIN did not lock';
  end if;
  if public.hook_key_new(current_setting('test.e')::uuid, '2580') <> 'locked' then
    raise exception 'FAIL 5: the right PIN worked while locked';
  end if;
end $$;
reset role;
do $$
begin
  if exists (select 1 from public.venue_hook_keys
             where venue_id = current_setting('test.e')::uuid and stopped_at is null) then
    raise exception 'FAIL 5: a key was made with a wrong or locked PIN';
  end if;
end $$;
\echo 'PASS 5: five wrong PINs lock, and a locked PIN does nothing'

rollback;
