-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 027_opinion_attend.sql: marking a Private Opinion handled
-- (20261216010000_opinion_attend, BUILD 4.1b). Front desk and admin access
-- mark their own venue's, once; a double tap keeps the first time; a plain
-- supervisor, kitchen and another hotel cannot; staff never write to an
-- opinion directly; the mark is logged. Made up people; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f1', 'owner-p@test.amara'),
  ('00000000-0000-0000-0000-0000000000f2', 'desk-p@test.amara'),
  ('00000000-0000-0000-0000-0000000000f3', 'super-p@test.amara'),
  ('00000000-0000-0000-0000-0000000000f4', 'kitchen-p@test.amara'),
  ('00000000-0000-0000-0000-0000000000f5', 'owner-q@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
select set_config('test.p', public.create_venue('Hotel P')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f5"}';
select set_config('test.q', public.create_venue('Hotel Q')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role) values
  (current_setting('test.p')::uuid, '00000000-0000-0000-0000-0000000000f2', 'front_desk'),
  (current_setting('test.p')::uuid, '00000000-0000-0000-0000-0000000000f3', 'supervisor'),
  (current_setting('test.p')::uuid, '00000000-0000-0000-0000-0000000000f4', 'kitchen');
insert into public.rooms (venue_id, number) values (current_setting('test.p')::uuid, '401');
insert into public.opinions (venue_id, room_id, mood, note)
select current_setting('test.p')::uuid, id, 1, 'The shower was cold'
from public.rooms where venue_id = current_setting('test.p')::uuid;
select set_config('test.o', (select id::text from public.opinions
  where venue_id = current_setting('test.p')::uuid), true);

-- ===== 1. A plain supervisor, kitchen and another hotel cannot ==============
set local role authenticated;
do $$
declare who text;
begin
  foreach who in array array['00000000-0000-0000-0000-0000000000f3',
    '00000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-0000000000f5'] loop
    perform set_config('request.jwt.claims', json_build_object('sub', who)::text, true);
    begin
      perform public.opinion_attend(current_setting('test.o')::uuid);
      raise exception 'FAIL 1: % marked the opinion', who;
    exception when insufficient_privilege then null;
    end;
  end loop;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f5"}', true);
  begin
    perform public.opinion_attend(gen_random_uuid());
    raise exception 'FAIL 1: an unknown opinion was marked';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$
begin
  if (select attended_at from public.opinions where id = current_setting('test.o')::uuid) is not null then
    raise exception 'FAIL 1: a refused mark still marked it';
  end if;
end $$;
\echo 'PASS 1: a plain supervisor, kitchen and another hotel cannot mark it'

-- ===== 2. Staff never write to an opinion directly ============================
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
do $$
begin
  begin
    update public.opinions set attended_at = now(), mood = 5
    where id = current_setting('test.o')::uuid;
    raise exception 'FAIL 2: the owner wrote to the opinion directly';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
\echo 'PASS 2: nobody writes to an opinion directly'

-- ===== 3. Front desk marks it once; a second tap keeps the first time ========
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f2"}';
select set_config('test.first', public.opinion_attend(current_setting('test.o')::uuid)::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
do $$
begin
  if public.opinion_attend(current_setting('test.o')::uuid) <> current_setting('test.first')::timestamptz then
    raise exception 'FAIL 3: a second mark changed the time';
  end if;
end $$;
reset role;
do $$
declare o record;
begin
  select * into o from public.opinions where id = current_setting('test.o')::uuid;
  if o.attended_by is distinct from '00000000-0000-0000-0000-0000000000f2' or o.mood <> 1
     or o.note <> 'The shower was cold' then
    raise exception 'FAIL 3: the mark is wrong or the opinion changed';
  end if;
  if (select count(*) from public.activity_log where action = 'opinion_attended'
      and record_id = current_setting('test.o')) <> 1 then
    raise exception 'FAIL 3: the mark was not logged exactly once';
  end if;
end $$;
\echo 'PASS 3: front desk marks it once, the first time stands, and it is logged'

rollback;
