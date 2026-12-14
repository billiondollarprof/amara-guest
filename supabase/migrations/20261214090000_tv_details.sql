-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261214090000_tv_details.sql: the details a hotel's TV shows under the
-- welcome, in Anthony's TV design (docs/product/TV-APP.md section 6): the
-- Wi-Fi, breakfast, checkout, and the numbers to dial from the room phone.
--
--   venues.dial_numbers   up to 6 of { number, label }, such as
--                         { "number": "0", "label": "Front Desk" }
--   tv_show               (Worker only) now also gives "details"
--
-- Why: his design shows "DIAL FROM YOUR ROOM PHONE: 0 Front Desk, 1 Kitchen
-- and Room Service, 2 Housekeeping" with the Wi-Fi and times, small, at the
-- bottom of the welcome (Anthony, 2026-12-14).
--
-- Never: give a TV another venue's details; take anything but a short
-- list of short numbers and labels.
-- =============================================================================

-- ===== 1. What a dial list may hold ===========================================
-- An array of at most 6 objects, each a number of 1 to 8 dial keys and a
-- label of 1 to 40 characters, and nothing else.
create function private.dial_numbers_ok(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p) = 'array'
     and jsonb_array_length(p) <= 6
     and not exists (
       select 1 from jsonb_array_elements(p) e
       where jsonb_typeof(e) <> 'object'
          or (select count(*) from jsonb_object_keys(e)) <> 2
          or jsonb_typeof(e -> 'number') is distinct from 'string'
          or jsonb_typeof(e -> 'label') is distinct from 'string'
          or (e ->> 'number') !~ '^[0-9*#]{1,8}$'
          or char_length(btrim(e ->> 'label')) not between 1 and 40
     )
$$;

alter table public.venues
  add column dial_numbers jsonb not null default '[]'::jsonb
    check (private.dial_numbers_ok(dial_numbers));

grant update (dial_numbers) on public.venues to authenticated;

-- ===== 2. What a TV is shown, now with the details ============================
create or replace function private.tv_show(p_token_hash text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'kind', ve.kind,
    'thankYouMinutes', ve.thank_you_minutes,
    'currency', ve.currency,
    'details', jsonb_build_object(
      'wifiName', ve.wifi_name,
      'wifiPassword', ve.wifi_password,
      'breakfastFrom', to_char(ve.breakfast_from, 'HH24:MI'),
      'breakfastTo', to_char(ve.breakfast_to, 'HH24:MI'),
      'checkoutTime', to_char(ve.checkout_time, 'HH24:MI'),
      'dial', ve.dial_numbers
    ),
    'dishes', case when ve.kind = 'restaurant' then coalesce((
      select jsonb_agg(jsonb_build_object(
               'section', d.section, 'name', d.name,
               'priceMinor', d.price_minor, 'note', d.note)
             order by d.section, d.sort_order, d.name)
      from public.dishes d
      where d.venue_id = ve.id and d.archived_at is null and not d.sold_out
    ), '[]'::jsonb) else '[]'::jsonb end
  )
  from private.tv_devices t
  join public.venues ve on ve.id = t.venue_id
  where t.token_hash = p_token_hash and t.room_id is not null
$$;

revoke all on function private.tv_show(text) from public, anon, authenticated;
grant execute on function private.tv_show(text) to service_role;
-- The check on venues runs dial_numbers_ok as whoever saves, so signed in
-- staff may run it (it only reads the list it is given). Nobody else.
revoke all on function private.dial_numbers_ok(jsonb) from public, anon;
grant execute on function private.dial_numbers_ok(jsonb) to authenticated, service_role;
