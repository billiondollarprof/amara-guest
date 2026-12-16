-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 031_takings.sql: the shift takings (20261216090000_takings).
-- Front desk sees only their own money, whatever they ask for; admin access
-- sees everybody or one person; removed payments do not count; the kitchen
-- and another hotel see nothing. Made up people; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'owner-t@test.amara'),
  ('00000000-0000-0000-0000-0000000000a2', 'desk1-t@test.amara'),
  ('00000000-0000-0000-0000-0000000000a3', 'desk2-t@test.amara'),
  ('00000000-0000-0000-0000-0000000000a4', 'kitchen-t@test.amara'),
  ('00000000-0000-0000-0000-0000000000a9', 'owner-u@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select set_config('test.v', public.create_venue('Hotel T')::text, true);
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a9"}';
select set_config('test.u', public.create_venue('Hotel U')::text, true);
reset role;
insert into public.venue_members (venue_id, user_id, role, full_name) values
  (current_setting('test.v')::uuid, '00000000-0000-0000-0000-0000000000a2', 'front_desk', 'Desk One'),
  (current_setting('test.v')::uuid, '00000000-0000-0000-0000-0000000000a3', 'front_desk', 'Desk Two'),
  (current_setting('test.v')::uuid, '00000000-0000-0000-0000-0000000000a4', 'kitchen', 'Cook');
insert into public.rooms (venue_id, number) values (current_setting('test.v')::uuid, '801');
insert into public.guests (venue_id, name) values (current_setting('test.v')::uuid, 'Ada Takings');
insert into public.stays (venue_id, guest_id, room_id, visit_number)
select current_setting('test.v')::uuid, g.id, r.id, 1
from public.guests g, public.rooms r
where g.venue_id = current_setting('test.v')::uuid and r.venue_id = g.venue_id;
-- Desk One: 30,000 cash and 20,000 POS. Desk Two: 50,000 transfer, and a
-- 99,000 that was removed.
insert into public.payments (venue_id, stay_id, amount_minor, method, purpose, taken_by, archived_at)
select current_setting('test.v')::uuid, s.id, x.amount, x.method, x.purpose, x.who::uuid, x.gone
from public.stays s, (values
  (3000000, 'cash', 'room', '00000000-0000-0000-0000-0000000000a2', null::timestamptz),
  (2000000, 'pos', 'extra', '00000000-0000-0000-0000-0000000000a2', null),
  (5000000, 'transfer', 'room', '00000000-0000-0000-0000-0000000000a3', null),
  (9900000, 'cash', 'room', '00000000-0000-0000-0000-0000000000a3', now())
) as x(amount, method, purpose, who, gone)
where s.venue_id = current_setting('test.v')::uuid;

-- ===== 1. Front desk sees their own, even when asking for somebody else ======
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
do $$
declare t jsonb;
begin
  t := public.takings(current_setting('test.v')::uuid, now() - interval '1 hour', now() + interval '1 minute',
                      '00000000-0000-0000-0000-0000000000a3');
  if (t ->> 'total')::bigint <> 5000000 or (t ->> 'count')::int <> 2 then
    raise exception 'FAIL 1: front desk saw % not their own 5000000', t ->> 'total';
  end if;
  if (select (b ->> 'amount')::bigint from jsonb_array_elements(t -> 'by_method') b
      where b ->> 'key' = 'cash') <> 3000000 then
    raise exception 'FAIL 1: the cash to count is wrong';
  end if;
  if t -> 'payments' -> 0 ->> 'room' <> '801' then
    raise exception 'FAIL 1: a payment does not say its room';
  end if;
  begin
    perform public.takings_people(current_setting('test.v')::uuid);
    raise exception 'FAIL 1: front desk listed everybody who takes money';
  exception when insufficient_privilege then null;
  end;
end $$;
\echo 'PASS 1: front desk sees only their own takings, cash to count included'

-- ===== 2. Admin sees everybody, or one person; removed money does not count ===
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
do $$
declare t jsonb;
begin
  t := public.takings(current_setting('test.v')::uuid, now() - interval '1 hour', now() + interval '1 minute');
  if (t ->> 'total')::bigint <> 10000000 then
    raise exception 'FAIL 2: everybody came to % not 10000000 (removed money counted?)', t ->> 'total';
  end if;
  t := public.takings(current_setting('test.v')::uuid, now() - interval '1 hour', now() + interval '1 minute',
                      '00000000-0000-0000-0000-0000000000a3');
  if (t ->> 'total')::bigint <> 5000000 or t -> 'payments' -> 0 ->> 'taken_by' <> 'Desk Two' then
    raise exception 'FAIL 2: one person''s takings are wrong';
  end if;
  if (select count(*) from public.takings_people(current_setting('test.v')::uuid)) <> 3 then
    raise exception 'FAIL 2: the people who take money are not the owner and the two desks';
  end if;
  -- Before the payments, nothing.
  t := public.takings(current_setting('test.v')::uuid, now() - interval '3 hours', now() - interval '2 hours');
  if (t ->> 'total')::bigint <> 0 or jsonb_array_length(t -> 'payments') <> 0 then
    raise exception 'FAIL 2: an earlier period shows money';
  end if;
  begin
    perform public.takings(current_setting('test.v')::uuid, now(), now() - interval '1 hour');
    raise exception 'FAIL 2: a period that ends before it starts was answered';
  exception when invalid_parameter_value then null;
  end;
end $$;
\echo 'PASS 2: admin sees everybody or one person, and removed money does not count'

-- ===== 3. The kitchen and another hotel see nothing ===========================
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a4"}';
do $$
begin
  begin
    perform public.takings(current_setting('test.v')::uuid, now() - interval '1 hour', now());
    raise exception 'FAIL 3: the kitchen read the takings';
  exception when insufficient_privilege then null;
  end;
end $$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a9"}';
do $$
begin
  begin
    perform public.takings(current_setting('test.v')::uuid, now() - interval '1 hour', now());
    raise exception 'FAIL 3: another hotel read the takings';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.takings_people(current_setting('test.v')::uuid);
    raise exception 'FAIL 3: another hotel listed who takes money';
  exception when insufficient_privilege then null;
  end;
end $$;
\echo 'PASS 3: the kitchen and another hotel see no takings'

rollback;
