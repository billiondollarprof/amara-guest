-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261216110000_hook_room_type.sql: a booking may name the room type
-- instead of the room (OPEN 62).
--
--   { "event": "booking", "id": "RES-88213", "name": "Ada Okafor",
--     "phone": "08030000001", "room_type": "Deluxe",
--     "arrives": "2026-12-20", "leaves": "2026-12-23" }
--
-- Most booking sites sell a type of room, not a room number (Cloudbeds and
-- Mews map room types to the sites, never single rooms). So with no "room",
-- private.hook_event picks the hotel's own free room of that type for the
-- days, and keeps a booking on its room while it is still free. "room", when
-- sent, still wins. Two new answers:
--   unknown_room_type   the hotel has no type by that name   (404)
--   no_room_free        every room of that type is taken    (409)
--
-- Why: Anthony, 2026-12-16: "when booking comes, booking comes with the
-- room type ... the system with what the booking system sends ... so it
-- syncs."
--
-- Never: choose a room of another hotel; choose a room that is booked or
-- occupied for those days; change anything else hook_event does.
-- =============================================================================

create or replace function private.hook_event(p_key_hash text, p_body jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  k        public.venue_hook_keys%rowtype;
  v_event  text := lower(btrim(coalesce(p_body ->> 'event', '')));
  v_ref    text := btrim(coalesce(p_body ->> 'id', ''));
  v_room   text := btrim(coalesce(p_body ->> 'room', ''));
  v_name   text := p_body ->> 'name';
  v_phone  text := p_body ->> 'phone';
  v_type   text := regexp_replace(btrim(coalesce(p_body ->> 'room_type', '')), '\s+', ' ', 'g');
  v_type_id uuid;
  v_arr    date;
  v_lea    date;
  v_room_id uuid;
  b        public.bookings%rowtype;
  v_today  date;
  v_result text;
begin
  -- ===== 1. The key ==========================================================
  select * into k from public.venue_hook_keys
  where key_hash = p_key_hash and stopped_at is null;
  if k.id is null then
    return jsonb_build_object('result', 'unknown_key');
  end if;
  update public.venue_hook_keys set last_used_at = now() where id = k.id;
  if (select count(*) from public.hook_events
      where venue_id = k.venue_id and at > now() - interval '1 minute') >= 120 then
    return jsonb_build_object('result', 'busy');
  end if;

  -- ===== 2. What was sent ====================================================
  if v_event not in ('booking', 'cancel', 'check_in', 'check_out') then
    v_result := 'bad_event';
  elsif char_length(v_ref) not between 1 and 120 then
    v_result := 'bad_id';
  else
    begin
      v_arr := nullif(p_body ->> 'arrives', '')::date;
      v_lea := nullif(p_body ->> 'leaves', '')::date;
    exception when others then
      v_result := 'bad_days';
    end;
  end if;
  if v_result is not null then
    insert into public.hook_events (venue_id, event, external_ref, result)
    values (k.venue_id,
            case when v_event in ('booking', 'cancel', 'check_in', 'check_out')
                 then v_event else 'unknown' end,
            left(nullif(v_ref, ''), 120), v_result);
    return jsonb_build_object('result', v_result);
  end if;

  -- ===== 3. Act, as the hotel's front desk, for this message only ============
  -- One message at a time for one reference, so a retry that arrives while
  -- the first is still working waits for it.
  perform pg_advisory_xact_lock(hashtext(k.venue_id::text || ':' || v_ref));
  perform set_config('amara.hook_venue', k.venue_id::text, true);
  v_today := private.venue_today(k.venue_id);
  select * into b from public.bookings
  where venue_id = k.venue_id and source = 'webhook' and external_ref = v_ref;
  if v_room <> '' then
    select id into v_room_id from public.rooms
    where venue_id = k.venue_id and archived_at is null and lower(number) = lower(v_room);
  elsif v_type <> '' and v_event in ('booking', 'check_in') then
    -- No room number, only the type, as most booking sites send it: the
    -- hotel's own room of that type is chosen here. A booking already on a
    -- room of that type keeps it while it is free for the new days; else
    -- the first free room of the type, in the hotel's own order.
    select id into v_type_id from public.room_types
    where venue_id = k.venue_id and archived_at is null and lower(name) = lower(v_type);
    if v_type_id is not null then
      select r.id into v_room_id from public.rooms r
      where r.venue_id = k.venue_id and r.archived_at is null and r.room_type_id = v_type_id
        and private.room_clash(r.id,
              case when v_event = 'check_in' then v_today else coalesce(v_arr, v_today) end,
              coalesce(v_lea, v_today + 1), b.id) is null
      order by coalesce(r.id = b.room_id, false) desc, r.sort_order, r.number
      limit 1;
    end if;
  end if;

  begin
    if v_event = 'booking' then
      if v_room_id is null then
        v_result := case
          when v_room <> '' then 'unknown_room'
          when v_type = '' then 'bad_room'
          when v_type_id is null then 'unknown_room_type'
          else 'no_room_free' end;
      elsif b.id is null then
        b.id := private.book(k.venue_id, v_room_id, v_name, v_phone, v_arr, v_lea);
        update public.bookings set source = 'webhook', external_ref = v_ref where id = b.id;
        v_result := 'ok';
      elsif b.status <> 'booked' then
        v_result := 'closed';
      elsif b.room_id = v_room_id and b.arrives_on = v_arr and b.leaves_on = v_lea
            and b.guest_name = regexp_replace(btrim(coalesce(v_name, '')), '\s+', ' ', 'g')
            and b.guest_phone is not distinct from private.clean_phone(v_phone) then
        v_result := 'same';
      else
        perform private.booking_change(b.id, v_room_id, v_name, v_phone, v_arr, v_lea);
        v_result := 'ok';
      end if;

    elsif v_event = 'cancel' then
      if b.id is null then v_result := 'unknown_booking';
      elsif b.status = 'cancelled' then v_result := 'already';
      elsif b.status = 'checked_in' then v_result := 'closed';
      else
        perform private.booking_cancel(b.id);
        v_result := 'ok';
      end if;

    elsif v_event = 'check_in' then
      if b.id is null and v_room_id is not null and v_lea is not null then
        -- A walk-in the booking system made on the day: book, then arrive.
        b.id := private.book(k.venue_id, v_room_id, v_name, v_phone, v_today, v_lea);
        update public.bookings set source = 'webhook', external_ref = v_ref where id = b.id;
        b.status := 'booked';
      end if;
      if b.id is null and v_room_id is null and v_type <> '' and v_lea is not null then
        v_result := case when v_type_id is null then 'unknown_room_type' else 'no_room_free' end;
      elsif b.id is null then v_result := 'unknown_booking';
      elsif b.status = 'checked_in' then v_result := 'already';
      elsif b.status = 'cancelled' then v_result := 'closed';
      else
        perform private.booking_check_in(b.id, '{}'::jsonb);
        v_result := 'ok';
      end if;

    else -- check_out
      if b.id is null or b.status = 'cancelled' then v_result := 'unknown_booking';
      elsif b.status = 'booked' then v_result := 'not_today';
      elsif exists (select 1 from public.stays
                    where id = b.stay_id and checked_out_at is null) then
        perform private.check_out(b.stay_id);
        v_result := 'ok';
      else
        v_result := 'already';
      end if;
    end if;
  exception when others then
    -- The doors refused. Their words become one word for the booking system.
    v_result := case
      when sqlerrm in ('room_booked', 'room_occupied') then sqlerrm
      when sqlerrm = 'guest_name' or sqlerrm like 'The guest needs a name%' then 'bad_name'
      when sqlerrm = 'guest_phone' or sqlerrm like 'That phone number%' then 'bad_phone'
      when sqlerrm = 'booking_days' then 'bad_days'
      when sqlerrm = 'booking_not_today' then 'not_today'
      when sqlerrm = 'just_checked_in' then 'already'
      when sqlerrm like 'That room is not available%' then 'unknown_room'
      else 'refused' end;
  end;
  perform set_config('amara.hook_venue', '', true);

  insert into public.hook_events (venue_id, event, external_ref, result)
  values (k.venue_id, v_event, v_ref, v_result);
  return jsonb_build_object('result', v_result);
end;
$$;

