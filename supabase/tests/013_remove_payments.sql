-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 013_remove_payments.sql: a payment comes off the bill and goes back, by
-- admin access only, never deleted. Made up hotels only; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000a2', 'desk-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000a3', 'super-a@test.amara'),
  ('00000000-0000-0000-0000-0000000000b1', 'owner-b@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.a', public.create_venue('Hotel A')::text, true);
insert into public.rooms (venue_id, number) values (current_setting('test.a')::uuid, '101');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select set_config('test.b', public.create_venue('Hotel B')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a2', 'front_desk'),
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a3', 'supervisor');
-- This supervisor has been given admin access (20261215050000_jobs_access).
update public.venue_members set admin_access = true
where user_id = '00000000-0000-0000-0000-0000000000a3' and venue_id = current_setting('test.a')::uuid;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
select set_config('test.s', (select stay_id from public.check_in(current_setting('test.a')::uuid,
  (select id from public.rooms where venue_id in (select id from public.venues where created_at = now()) and number = '101'), 'Ada Test'))::text, true);
select set_config('test.p', public.record_payment(current_setting('test.s')::uuid, 500000, 'cash')::text, true);
reset role;

-- ===== 1. Front desk and another hotel cannot remove a payment =================
set local role authenticated;
do $$
declare who text;
begin
  foreach who in array array['00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b1'] loop
    perform set_config('request.jwt.claims', json_build_object('sub', who)::text, true);
    begin
      perform private.remove_payment(current_setting('test.p')::uuid);
      raise exception 'FAIL 1: % removed a payment', who;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;
reset role;
do $$
begin
  if (select archived_at from public.payments where venue_id in (select id from public.venues where created_at = now()) and id = current_setting('test.p')::uuid) is not null then
    raise exception 'FAIL 1: the payment was removed';
  end if;
end $$;
\echo 'PASS 1: front desk and another hotel cannot remove a payment'

-- ===== 2. A supervisor removes it: kept, marked, logged ========================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a3"}';
select private.remove_payment(current_setting('test.p')::uuid);
do $$
begin
  begin
    perform private.remove_payment(current_setting('test.p')::uuid);
    raise exception 'FAIL 2: a payment was removed twice';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$
begin
  if (select archived_by from public.payments where venue_id in (select id from public.venues where created_at = now()) and id = current_setting('test.p')::uuid)
     is distinct from '00000000-0000-0000-0000-0000000000a3'::uuid then
    raise exception 'FAIL 2: the payment does not say who removed it';
  end if;
  if (select count(*) from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action = 'payment_removed') is distinct from 1::bigint then
    raise exception 'FAIL 2: the removal was not logged once';
  end if;
end $$;
\echo 'PASS 2: a supervisor removes a payment; it is kept, marked and logged'

-- ===== 3. Put back by admin access only ========================================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
do $$
begin
  begin
    perform public.restore_payment(current_setting('test.p')::uuid);
    raise exception 'FAIL 3: front desk put a payment back';
  exception when insufficient_privilege then null;
  end;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select public.restore_payment(current_setting('test.p')::uuid);
reset role;
do $$
begin
  if (select archived_at from public.payments where venue_id in (select id from public.venues where created_at = now()) and id = current_setting('test.p')::uuid) is not null
     or (select archived_by from public.payments where venue_id in (select id from public.venues where created_at = now()) and id = current_setting('test.p')::uuid) is not null then
    raise exception 'FAIL 3: the payment did not come back whole';
  end if;
  if not exists (select 1 from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action = 'payment_restored') then
    raise exception 'FAIL 3: putting it back was not logged';
  end if;
end $$;
\echo 'PASS 3: only admin access puts a payment back, and it is logged'

rollback;
