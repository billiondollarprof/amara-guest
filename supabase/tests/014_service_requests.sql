-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 014_service_requests.sql: admin access asks StellaXafe for a service;
-- front desk cannot; another venue cannot see it; a double tap is refused.
-- Made up hotels only; rolled back at the end.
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
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select set_config('test.b', public.create_venue('Hotel B')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.a')::uuid, '00000000-0000-0000-0000-0000000000a2', 'front_desk');

-- ===== 1. The owner asks; the note is tidied; it is logged ====================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
insert into public.service_requests (venue_id, service, note)
values (current_setting('test.a')::uuid, 'booking_website', '  We want   rooms online ');
reset role;
do $$
begin
  if (select note from public.service_requests where venue_id in (select id from public.venues where created_at = now()) and venue_id = current_setting('test.a')::uuid)
     is distinct from 'We want rooms online' then
    raise exception 'FAIL 1: the note was not tidied';
  end if;
  if (select asked_by from public.service_requests where venue_id in (select id from public.venues where created_at = now()) and venue_id = current_setting('test.a')::uuid)
     is distinct from '00000000-0000-0000-0000-0000000000a1'::uuid then
    raise exception 'FAIL 1: who asked was not kept';
  end if;
  if not exists (select 1 from public.activity_log where venue_id in (select id from public.venues where created_at = now()) and action = 'service_asked'
                 and venue_id = current_setting('test.a')::uuid) then
    raise exception 'FAIL 1: asking was not logged';
  end if;
end $$;
\echo 'PASS 1: the owner asks; the note is tidied; it is logged'

-- ===== 2. A double tap within a minute is refused ==============================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
begin
  begin
    insert into public.service_requests (venue_id, service)
    values (current_setting('test.a')::uuid, 'booking_website');
    raise exception 'FAIL 2: a double tap was taken';
  exception when unique_violation then null;
  end;
end $$;
reset role;
\echo 'PASS 2: a double tap within a minute is refused'

-- ===== 3. Front desk cannot ask, and cannot fake who asked ====================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
do $$
begin
  begin
    insert into public.service_requests (venue_id, service)
    values (current_setting('test.a')::uuid, 'hotel_website');
    raise exception 'FAIL 3: front desk asked for a paid service';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.service_requests (venue_id, service, asked_by)
    values (current_setting('test.a')::uuid, 'hotel_website', '00000000-0000-0000-0000-0000000000a1');
    raise exception 'FAIL 3: who asked could be set by hand';
  exception when insufficient_privilege then null;
  end;
  -- Front desk can see what was asked at their own venue.
  if (select count(*) from public.service_requests where venue_id in (select id from public.venues where created_at = now())) is distinct from 1::bigint then
    raise exception 'FAIL 3: front desk cannot see their venue''s request';
  end if;
end $$;
reset role;
\echo 'PASS 3: front desk cannot ask, or set who asked'

-- ===== 4. Another venue sees nothing, and cannot ask for this one =============
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
do $$
begin
  if (select count(*) from public.service_requests where venue_id in (select id from public.venues where created_at = now())) is distinct from 0::bigint then
    raise exception 'FAIL 4: hotel B saw hotel A''s request';
  end if;
  begin
    insert into public.service_requests (venue_id, service)
    values (current_setting('test.a')::uuid, 'hotel_website');
    raise exception 'FAIL 4: hotel B asked in hotel A''s name';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.service_requests set note = 'changed';
    delete from public.service_requests where venue_id in (select id from public.venues where created_at = now());
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$
begin
  if (select note from public.service_requests where venue_id in (select id from public.venues where created_at = now())) is distinct from 'We want rooms online' then
    raise exception 'FAIL 4: a request was changed or deleted';
  end if;
end $$;
\echo 'PASS 4: another venue sees nothing and cannot ask, change or delete'

rollback;
