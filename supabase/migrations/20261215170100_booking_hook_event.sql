-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261215170100_booking_hook_event.sql: one message from a hotel's booking
-- system (BUILD B.3, part 2 of 2; the keys are in 20261215170000).
--
--   private.hook_event(key fingerprint, message)   run by the Worker only
--
-- The message is JSON. "id" is the booking system's own reference for the
-- booking, the same every time it speaks of that booking:
--
--   { "event": "booking",  "id": "RES-88213", "name": "Ada Okafor",
--     "phone": "08030000001", "room": "204",
--     "arrives": "2026-12-20", "leaves": "2026-12-23" }
--         a new booking, or a change to it if that id was sent before
--   { "event": "cancel",    "id": "RES-88213" }
--   { "event": "check_in",  "id": "RES-88213" }
--         the booked guest arrives; with name, room and leaves it is also a
--         walk-in the booking system made on the day
--   { "event": "check_out", "id": "RES-88213" }
--
-- Every answer is one word, so a repeat is safe and a fault is clear:
--   ok, same, already           done, or nothing to do (200)
--   unknown_key                 no such key, or it was stopped (401)
--   busy                        more than 120 messages a minute (429)
--   bad_event, bad_id, bad_name, bad_phone, bad_days, bad_room   (400)
--   unknown_room, unknown_booking                                (404)
--   room_booked, room_occupied, closed, not_today                (409)
--   refused                     anything else the doors refused  (409)
--
-- Why: Anthony, 2026-12-15, BUILD B.3: "new, changed and cancelled
-- bookings, check in, check out." Amara's checkin-webhook, studied: the
-- booking system retries, so the same message twice must do it once.
--
-- Never: return or log a guest's name or phone; act for any hotel but the
-- key's; leave amara.hook_venue set after the message.
-- =============================================================================

create function private.hook_event(p_key_hash text, p_body jsonb)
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
  end if;

  begin
    if v_event = 'booking' then
      if v_room_id is null then
        v_result := case when v_room = '' then 'bad_room' else 'unknown_room' end;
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
      if b.id is null then v_result := 'unknown_booking';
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

-- Only the Worker, with the secret key, sends a message.
revoke all on function private.hook_event(text, jsonb) from public, anon, authenticated;
grant execute on function private.hook_event(text, jsonb) to service_role;
create function public.hook_event(p_key_hash text, p_body jsonb) returns jsonb
language sql security invoker set search_path = ''
as $$ select private.hook_event(p_key_hash, p_body); $$;
revoke all on function public.hook_event(text, jsonb) from public, anon, authenticated;
grant execute on function public.hook_event(text, jsonb) to service_role;
