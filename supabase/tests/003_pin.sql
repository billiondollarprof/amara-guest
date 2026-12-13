-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 003_pin.sql: the device PIN. Made up people only; rolled back at the end.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'pin-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000b1', 'pin-b@test.amara');

-- A fresh email code sign in: "amr" carries the time it was used.
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-0000000000a1',
  'amr', json_build_array(json_build_object('method', 'otp', 'timestamp', extract(epoch from now())))
)::text, true);

-- ===== 1. No PIN yet, then a PIN ============================================
do $$
begin
  if public.my_pin_state() <> 'none' then raise exception 'FAIL 1: should start with no PIN'; end if;
  if public.check_my_pin('1234') <> 'no_pin' then raise exception 'FAIL 1: no_pin expected'; end if;
  perform public.set_my_pin('2580');
  if public.my_pin_state() <> 'set' then raise exception 'FAIL 1: the PIN was not kept'; end if;
  if public.check_my_pin('2580') <> 'ok' then raise exception 'FAIL 1: the right PIN failed'; end if;
end $$;
\echo 'PASS 1: a PIN can be chosen and then opens'

-- ===== 2. Only 4 digits ======================================================
do $$
declare bad text;
begin
  foreach bad in array array['123', '12345', 'abcd', '12 4', '', '١٢٣٤'] loop
    begin
      perform public.set_my_pin(bad);
      raise exception 'FAIL 2: % was accepted as a PIN', bad;
    exception when invalid_parameter_value then null;
    end;
  end loop;
  begin perform public.set_my_pin(null);
    raise exception 'FAIL 2: an empty PIN was accepted';
  exception when invalid_parameter_value then null; end;
end $$;
\echo 'PASS 2: only 4 plain digits make a PIN'

-- ===== 3. Five wrong tries lock it, even against the right PIN after =========
do $$
begin
  if public.check_my_pin('0000') <> 'wrong' then raise exception 'FAIL 3: try 1'; end if;
  perform public.check_my_pin('0000');
  perform public.check_my_pin('0000');
  -- A right PIN in the middle starts the count again.
  if public.check_my_pin('2580') <> 'ok' then raise exception 'FAIL 3: right PIN refused'; end if;
  for i in 1..4 loop
    if public.check_my_pin('1111') <> 'wrong' then raise exception 'FAIL 3: try %', i; end if;
  end loop;
  if public.check_my_pin('1111') <> 'locked' then raise exception 'FAIL 3: 5th try should lock'; end if;
  if public.check_my_pin('2580') <> 'locked' then raise exception 'FAIL 3: locked PIN opened'; end if;
  if public.my_pin_state() <> 'locked' then raise exception 'FAIL 3: state should be locked'; end if;
end $$;
\echo 'PASS 3: 5 wrong tries lock the PIN, and the right one stays refused'

-- ===== 4. A new PIN needs an email code from the last 15 minutes =============
select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-0000000000a1',
  'amr', json_build_array(json_build_object('method', 'otp', 'timestamp', extract(epoch from now() - interval '16 minutes')))
)::text, true);
do $$
begin
  begin perform public.set_my_pin('1357');
    raise exception 'FAIL 4: replaced a PIN with an old sign in';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-0000000000a1',
  'amr', json_build_array(json_build_object('method', 'otp', 'timestamp', extract(epoch from now() - interval '2 minutes')))
)::text, true);
do $$
begin
  perform public.set_my_pin('1357');
  if public.check_my_pin('1357') <> 'ok' then raise exception 'FAIL 4: new PIN does not open'; end if;
end $$;
\echo 'PASS 4: a fresh email code unlocks a new PIN; an old one does not'

-- ===== 5. One person's PIN is theirs alone ===================================
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1"}', true);
do $$
begin
  if public.my_pin_state() <> 'none' then raise exception 'FAIL 5: B sees A''s PIN'; end if;
  if public.check_my_pin('1357') <> 'no_pin' then raise exception 'FAIL 5: A''s PIN opens for B'; end if;
  begin perform count(*) from private.user_pins;
    raise exception 'FAIL 5: the PIN table can be read';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo 'PASS 5: PINs are per person, and the table cannot be read'

-- ===== 6. The hash is a bcrypt hash, never the PIN ===========================
do $$
begin
  if exists (select 1 from private.user_pins where pin_hash !~ '^\$2[aby]\$' or pin_hash like '%1357%') then
    raise exception 'FAIL 6: a PIN is not stored as a bcrypt hash';
  end if;
end $$;
\echo 'PASS 6: PINs are stored as bcrypt hashes'

-- ===== 7. Nobody signed out can use any of it ================================
set local role anon;
do $$
begin
  begin perform public.check_my_pin('1357');
    raise exception 'FAIL 7: anon checked a PIN';
  exception when insufficient_privilege then null; end;
  begin perform public.set_my_pin('1357');
    raise exception 'FAIL 7: anon set a PIN';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo 'PASS 7: anon can do nothing with PINs'

rollback;
