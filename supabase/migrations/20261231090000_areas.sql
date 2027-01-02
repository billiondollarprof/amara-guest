-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- 20261231090000_areas.sql
-- What: a hotel's areas (restaurant, bar, gym, cinema, lobby, advert TVs, or one
-- it names) take TVs as rooms do; the guest side never treats one as a room.
-- Why: Anthony, 2026-12-30: "There should be section that says rooms on its own,
-- and there should be section that shows areas". One place to upload, nothing
-- uploaded twice, the TVs draw from there (PAIRING-SALES-SETUP.md section 5).
-- Never: let a guest be checked in or booked into an area; show a guest's name,
-- Wi-Fi of a stay or a stay's code on an area's TV.

-- ===== 1. An area is a row in rooms, made only by tv_area ======================
-- No right to write this column is given: a room never becomes an area.
alter table public.rooms add column area text
  constraint rooms_area_check check (area in
    ('restaurant', 'bar', 'gym', 'cinema', 'lobby', 'adverts', 'other')),
  add constraint rooms_area_plain check (area is null or (floor is null and room_type_id is null));

create function private.no_area()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.rooms where id = new.room_id and area is not null) then
    raise exception 'That room is not available' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function private.no_area() from public, anon, authenticated;
create trigger stays_no_area before insert or update of room_id on public.stays
  for each row execute function private.no_area();
create trigger bookings_no_area before insert or update of room_id on public.bookings
  for each row execute function private.no_area();

-- The area's row, made the first time it is wanted. The six usual ones are for
-- anybody who may pair a TV; one with its own name needs admin access.
create function private.tv_area(p_venue_id uuid, p_area text, p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := private.tidy_title(p_name);
  v_usual text := case p_area
    when 'restaurant' then 'Restaurant' when 'bar' then 'Bar' when 'gym' then 'Gym'
    when 'cinema' then 'Cinema' when 'lobby' then 'Lobby' when 'adverts' then 'Adverts' end;
  v_there public.rooms%rowtype;
  v_id uuid;
begin
  if not private.may_pair(p_venue_id) or (v_name is not null and not private.is_admin(p_venue_id)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- One at a time for a venue, so two people make one Restaurant.
  perform 1 from public.venues where id = p_venue_id and kind = 'hotel' for update;
  if not found or (v_usual is null and p_area is distinct from 'other')
     or (v_name is null and v_usual is null) or char_length(v_name) > 40 then
    raise exception 'bad_area' using errcode = '22023';
  end if;
  select * into v_there from public.rooms
  where venue_id = p_venue_id and archived_at is null
    and lower(btrim(number)) = lower(coalesce(v_name, v_usual));
  if v_there.id is not null then
    -- The usual one is there already. A name typed again is a mistake to show.
    if v_name is null and v_there.area = p_area then return v_there.id; end if;
    raise exception 'name_taken' using errcode = '23505';
  end if;
  if (select count(*) from public.rooms
      where venue_id = p_venue_id and area is not null and archived_at is null) >= 40 then
    raise exception 'too_many_areas' using errcode = '23514';
  end if;
  insert into public.rooms (venue_id, number, area)
  values (p_venue_id, coalesce(v_name, v_usual), p_area) returning id into v_id;
  return v_id;
end;
$$;
create function public.tv_area(p_venue_id uuid, p_area text, p_name text default null) returns uuid
language sql security invoker set search_path = ''
as $$ select private.tv_area(p_venue_id, p_area, p_name); $$;
revoke all on function private.tv_area(uuid, text, text), public.tv_area(uuid, text, text)
  from public, anon;
grant execute on function private.tv_area(uuid, text, text), public.tv_area(uuid, text, text)
  to authenticated;

-- ===== 2. Nothing that serves a guest's room takes an area ====================
CREATE OR REPLACE FUNCTION private.opinion_where(p_code text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(
    (select jsonb_build_object('venue', ve.name, 'kind', ve.kind,
              'already', exists (select 1 from public.opinions o where o.stay_id = s.id))
     from public.stays s
     join public.venues ve on ve.id = s.venue_id
     where s.opinion_code = p_code and ve.kind = 'hotel'
       and (s.checked_out_at is null or s.checked_out_at > now() - interval '7 days')),
    (select jsonb_build_object('venue', ve.name, 'kind', 'restaurant', 'already', false,
              'asksRoom', r.area is not null)
     from public.rooms r
     join public.venues ve on ve.id = r.venue_id
     where r.opinion_code = p_code and (ve.kind = 'restaurant' or r.area is not null) and r.archived_at is null)
  )
$function$;

-- In an area nobody knows who is scanning, so the phone may ask "your room
-- number, if you are staying here" (Anthony, 2026-12-30: "easy for our system to
-- track when they drop their opinion, so we don't send them a message"). It is
-- what they typed, not proof. So it is kept as words beside the opinion, and it
-- only stops the TV from asking that room again: it never uses up the stay's own
-- opinion, and the phone is never told whether the room is taken.
alter table public.opinions add column said_room text
  constraint opinions_said_room_check check (char_length(said_room) between 1 and 20);
alter table public.stays add column opinion_said_at timestamptz;

drop function public.opinion_drop(text, integer, text);
drop function private.opinion_drop(text, integer, text);
CREATE FUNCTION private.opinion_drop(p_code text, p_mood integer, p_note text, p_room text default null)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  stay  public.stays%rowtype;
  room  public.rooms%rowtype;
  v_note text;
  v_said text;
  made  uuid;
begin
  if p_mood is null or p_mood not between 1 and 5 then return 'bad'; end if;
  -- One line of plain text, at most 1000 characters; empty is no note.
  v_note := nullif(left(btrim(regexp_replace(coalesce(p_note, ''), '[[:space:][:cntrl:]]+', ' ', 'g')), 1000), '');
  v_note := nullif(btrim(v_note), '');

  -- A hotel stay: lock it, so two taps at once cannot both get in.
  select s.* into stay from public.stays s
  join public.venues ve on ve.id = s.venue_id
  where s.opinion_code = p_code and ve.kind = 'hotel'
    and (s.checked_out_at is null or s.checked_out_at > now() - interval '7 days')
  for update of s;
  if found then
    if exists (select 1 from public.opinions where stay_id = stay.id) then return 'already'; end if;
    insert into public.opinions (venue_id, room_id, stay_id, mood, note)
    values (stay.venue_id, stay.room_id, stay.id, p_mood, v_note) returning id into made;
    insert into public.activity_log (venue_id, action, record_table, record_id)
    values (stay.venue_id, 'opinion_dropped', 'opinions', made::text);
    return 'ok';
  end if;

  -- A restaurant's screen, or a hotel's area: many diners, but not a flood.
  select r.* into room from public.rooms r
  join public.venues ve on ve.id = r.venue_id
  where r.opinion_code = p_code and (ve.kind = 'restaurant' or r.area is not null) and r.archived_at is null
  for update of r;
  if not found then return 'unknown'; end if;
  if (select count(*) from public.opinions
      where room_id = room.id and created_at > now() - interval '1 hour') >= 30 then
    return 'busy';
  end if;
  if room.area is not null then
    v_said := nullif(left(btrim(regexp_replace(coalesce(p_room, ''), '[[:space:][:cntrl:]]+', ' ', 'g')), 20), '');
    v_said := nullif(btrim(regexp_replace(v_said, '^room ', '', 'i')), '');
  end if;
  insert into public.opinions (venue_id, room_id, mood, note, said_room)
  values (room.venue_id, room.id, p_mood, v_note, v_said) returning id into made;
  if v_said is not null then
    update public.stays s set opinion_said_at = now()
    from public.rooms r
    where r.id = s.room_id and r.venue_id = room.venue_id and r.area is null and r.archived_at is null
      and lower(r.number) = lower(v_said) and s.venue_id = room.venue_id and s.checked_out_at is null;
  end if;
  insert into public.activity_log (venue_id, action, record_table, record_id)
  values (room.venue_id, 'opinion_dropped', 'opinions', made::text);
  return 'ok';
end;
$function$;

create function public.opinion_drop(p_code text, p_mood int, p_note text, p_room text default null)
returns text
language sql security invoker set search_path = ''
as $$ select private.opinion_drop(p_code, p_mood, p_note, p_room); $$;
revoke all on function private.opinion_drop(text, int, text, text), public.opinion_drop(text, int, text, text)
  from public, anon, authenticated;
grant execute on function private.opinion_drop(text, int, text, text), public.opinion_drop(text, int, text, text)
  to service_role;

CREATE OR REPLACE FUNCTION private.rooms_free(p_venue_id uuid, p_arrives date, p_leaves date)
 RETURNS TABLE(room_id uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.is_member(p_venue_id) then
    raise exception 'Not a member of this venue' using errcode = '42501';
  end if;
  if p_arrives is null or p_leaves is null or p_leaves <= p_arrives then
    raise exception 'booking_days' using errcode = '22023';
  end if;
  return query
    select r.id from public.rooms r
    where r.venue_id = p_venue_id and r.archived_at is null and r.area is null
      and private.room_clash(r.id, p_arrives, p_leaves) is null
    order by r.number;
end;
$function$;

CREATE OR REPLACE FUNCTION private.hook_event(p_key_hash text, p_body jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  k        public.venue_hook_keys%rowtype;
  v_event  text := lower(btrim(coalesce(p_body ->> 'event', '')));
  v_ref    text := btrim(coalesce(p_body ->> 'id', ''));
  v_room   text := btrim(coalesce(p_body ->> 'room', ''));
  v_name   text := p_body ->> 'name';
  v_phone  text := p_body ->> 'phone';
  v_type   text := regexp_replace(btrim(coalesce(p_body ->> 'room_type', '')), '\s+', ' ', 'g');
  v_type_id uuid;
  v_paid_text text := btrim(coalesce(p_body ->> 'paid', ''));
  v_paid   bigint;
  v_had    bigint;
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
  if v_paid_text <> '' then
    -- The amount paid, in the hotel's own money ("120000" or "120000.50"),
    -- kept in the smallest unit.
    if v_paid_text !~ '^[0-9]{1,12}(\.[0-9]{1,2})?$' then
      v_result := 'bad_paid';
    else
      v_paid := round(v_paid_text::numeric * 100);
    end if;
  end if;
  if v_result is not null then
    null;
  elsif v_event not in ('booking', 'cancel', 'check_in', 'check_out') then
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
    where venue_id = k.venue_id and archived_at is null and area is null and lower(number) = lower(v_room);
    -- Room and type both sent: they must agree, or nothing is booked.
    if v_room_id is not null and v_type <> '' and not exists (
         select 1 from public.rooms r join public.room_types t on t.id = r.room_type_id
         where r.id = v_room_id and lower(t.name) = lower(v_type)) then
      perform set_config('amara.hook_venue', '', true);
      insert into public.hook_events (venue_id, event, external_ref, result)
      values (k.venue_id, v_event, v_ref, 'room_type_mismatch');
      return jsonb_build_object('result', 'room_type_mismatch');
    end if;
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
      -- What the guest paid the booking site: only the part not yet kept,
      -- so the same message sent again adds nothing.
      if v_paid is not null and v_result in ('ok', 'same') then
        select coalesce(sum(p.amount_minor), 0) into v_had from public.payments p
        where p.booking_id = b.id and p.source = 'booking' and p.archived_at is null;
        if v_paid > v_had then
          perform private.booking_pay(b.id, v_paid - v_had, 'online');
          v_result := 'ok';
        end if;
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
$function$;

-- A room may have 6 TVs, an area 20: a hall has many screens.
CREATE OR REPLACE FUNCTION private.tv_pair_room(p_venue_id uuid, p_room_id uuid, p_code text, p_name text DEFAULT NULL::text, p_replace uuid DEFAULT NULL::uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z]', '', 'g'));
  v_name text := private.tidy_tv_name(p_name);
  v_tries private.tv_pair_tries;
  v_device uuid;
begin
  if v_user is null or not private.may_pair(p_venue_id) then
    raise exception 'This person may not pair a TV' using errcode = '42501';
  end if;
  if char_length(v_name) > 30 then
    raise exception 'tv_name' using errcode = '23514';
  end if;
  -- One at a time per room, so two people cannot pass the limit together.
  perform 1 from public.rooms
  where id = p_room_id and venue_id = p_venue_id and archived_at is null
  for update;
  if not found then
    raise exception 'That room is not available' using errcode = '22023';
  end if;

  -- Wrong codes are counted per person: 10 in 15 minutes, then a wait.
  insert into private.tv_pair_tries (user_id) values (v_user) on conflict (user_id) do nothing;
  select * into v_tries from private.tv_pair_tries where user_id = v_user for update;
  if v_tries.window_start < now() - interval '15 minutes' then
    update private.tv_pair_tries set failures = 0, window_start = now() where user_id = v_user;
    v_tries.failures := 0;
  end if;
  if v_tries.failures >= 10 then
    return 'too_many_tries';
  end if;

  if p_replace is not null then
    if not exists (select 1 from private.tv_devices where id = p_replace and room_id = p_room_id) then
      return 'tv_gone';
    end if;
  elsif (select count(*) from private.tv_devices where room_id = p_room_id)
      >= (select case when area is null then 6 else 20 end from public.rooms where id = p_room_id) then
    return 'room_full';
  end if;

  select id into v_device from private.tv_devices
  where pair_code = v_code and code_expires_at > now() and room_id is null
  for update;
  if v_device is null then
    update private.tv_pair_tries set failures = failures + 1 where user_id = v_user;
    return 'wrong_code';
  end if;

  if p_replace is not null then
    -- The new TV stands where the old one stood, so it keeps the name.
    v_name := coalesce(v_name, (select name from private.tv_devices where id = p_replace));
    perform private.free_tv(p_replace);
  end if;
  update private.tv_devices
  set venue_id = p_venue_id, room_id = p_room_id, paired_at = now(), paired_by = v_user,
      pair_code = null, code_expires_at = null, name = v_name
  where id = v_device;
  update private.tv_pair_tries set failures = 0, window_start = now() where user_id = v_user;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, v_user, case when p_replace is null then 'tv_paired' else 'tv_replaced' end,
          'rooms', p_room_id::text);
  return 'ok';
end;
$function$;
