-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 036_hook_paid.sql: a booking from the booking system carries what was paid,
-- and a room and type that agree (20261216170100_hook_paid). The amount is
-- kept as an online payment on the booking; the same message again adds
-- nothing; a higher total adds the difference; an amount that is not one is
-- bad_paid and books nothing; a room of another type than the one sent is
-- room_type_mismatch and books nothing. Made up people; rolled back.
-- =============================================================================
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000036a1', 'owner-w@test.amara');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000036a1"}';
select set_config('test.w', public.create_venue('Hotel W')::text, true);
select set_config('test.key', private.hook_key_new(current_setting('test.w')::uuid), true);
reset role;
with t as (
  insert into public.room_types (venue_id, name, price_minor) values
    (current_setting('test.w')::uuid, 'Deluxe', 6500000),
    (current_setting('test.w')::uuid, 'Standard', 4500000)
  returning id, name
)
insert into public.rooms (venue_id, number, room_type_id)
select current_setting('test.w')::uuid, v.n, t.id from t
join (values ('Deluxe', '401'), ('Standard', '402')) v(tn, n) on v.tn = t.name;
select set_config('test.today', private.venue_today(current_setting('test.w')::uuid)::text, true);
create function pg_temp.send(body jsonb) returns text language sql as $$
  select public.hook_event(encode(sha256(convert_to(current_setting('test.key'), 'UTF8')), 'hex'),
                           jsonb_build_object('event', 'booking', 'name', 'Ada Test',
                             'arrives', (current_setting('test.today')::date + 5)::text,
                             'leaves', (current_setting('test.today')::date + 7)::text) || body)
         ->> 'result' $$;
create function pg_temp.paid(ref text) returns bigint language sql as $$
  select coalesce(sum(p.amount_minor), 0) from public.payments p
  join public.bookings b on b.id = p.booking_id
  where b.external_ref = ref and b.venue_id = current_setting('test.w')::uuid $$;
grant execute on function pg_temp.send(jsonb), pg_temp.paid(text) to service_role;

set local request.jwt.claims to '{}';
set local role service_role;
do $$
declare got text;
begin
  -- ===== 1. What was paid is kept, once ======================================
  got := pg_temp.send('{"id": "RES-1", "room_type": "Deluxe", "paid": "65000"}');
  if got <> 'ok' then raise exception 'FAIL 1: a paid booking answered %', got; end if;
  got := pg_temp.send('{"id": "RES-1", "room_type": "Deluxe", "paid": "65000"}');
  if got <> 'same' then raise exception 'FAIL 1: the same message again answered %', got; end if;
  got := pg_temp.send('{"id": "RES-1", "room_type": "Deluxe", "paid": "130000.50"}');
  if got <> 'ok' then raise exception 'FAIL 1: a higher total answered %', got; end if;
  -- ===== 2. Bad amounts and a room of another type book nothing ==============
  got := pg_temp.send('{"id": "RES-2", "room_type": "Deluxe", "paid": "-5"}');
  if got <> 'bad_paid' then raise exception 'FAIL 2: -5 answered %', got; end if;
  got := pg_temp.send('{"id": "RES-3", "room_type": "Deluxe", "paid": "lots"}');
  if got <> 'bad_paid' then raise exception 'FAIL 2: lots answered %', got; end if;
  got := pg_temp.send('{"id": "RES-4", "room": "402", "room_type": "Deluxe"}');
  if got <> 'room_type_mismatch' then raise exception 'FAIL 2: 402 as Deluxe answered %', got; end if;
  -- Other dates: RES-1 already holds 401, the only Deluxe, on the usual ones.
  got := pg_temp.send(jsonb_build_object('id', 'RES-5', 'room', '401', 'room_type', 'deluxe',
    'arrives', (current_setting('test.today')::date + 10)::text,
    'leaves', (current_setting('test.today')::date + 11)::text));
  if got <> 'ok' then raise exception 'FAIL 2: 401 as deluxe answered %', got; end if;
end $$;
reset role;
do $$ begin
  if pg_temp.paid('RES-1') <> 13000050 then
    raise exception 'FAIL 1: RES-1 has % kept, not 13000050', pg_temp.paid('RES-1');
  end if;
  if (select count(*) from public.payments p join public.bookings b on b.id = p.booking_id
      where b.external_ref = 'RES-1' and p.method = 'online' and p.source = 'booking') <> 2 then
    raise exception 'FAIL 1: the payments are not online, from the booking';
  end if;
  if exists (select 1 from public.bookings where venue_id = current_setting('test.w')::uuid
             and external_ref in ('RES-2', 'RES-3', 'RES-4')) then
    raise exception 'FAIL 2: a refused message booked a room';
  end if;
end $$;
\echo 'PASS 1: what the guest paid the booking site is kept once, and a higher total adds the difference'
\echo 'PASS 2: a bad amount, or a room of another type than the one sent, books nothing'

rollback;
