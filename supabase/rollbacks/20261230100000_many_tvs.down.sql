-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261230100000_many_tvs.sql: one TV to a room again. A room with more
-- keeps the first one paired; the others are freed and show a new code. The
-- names of the TVs are lost.
drop function public.tv_pair_room(uuid, uuid, text, text, uuid);
drop function public.tv_rename(uuid, text);
drop function private.tv_rename(uuid, text);
drop function public.tv_unpair(uuid);
drop function public.room_tvs(uuid);
drop function private.room_tvs(uuid);

update private.tv_devices t
set venue_id = null, room_id = null, paired_at = null, paired_by = null
where t.room_id is not null and exists (
  select 1 from private.tv_devices o
  where o.room_id = t.room_id and (o.paired_at, o.id) < (t.paired_at, t.id));

CREATE OR REPLACE FUNCTION private.pair_tv(p_venue_id uuid, p_room_id uuid, p_code text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z]', '', 'g'));
  v_tries private.tv_pair_tries;
  v_device uuid;
begin
  if v_user is null or not private.is_admin(p_venue_id) then
    raise exception 'Only admin access can pair a TV' using errcode = '42501';
  end if;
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

  select id into v_device from private.tv_devices
  where pair_code = v_code and code_expires_at > now() and room_id is null
  for update;
  if v_device is null then
    update private.tv_pair_tries set failures = failures + 1 where user_id = v_user;
    return 'wrong_code';
  end if;

  -- One TV per room: the TV already there is freed and asks for a new code.
  update private.tv_devices
  set venue_id = null, room_id = null, paired_at = null, paired_by = null
  where room_id = p_room_id;
  update private.tv_devices
  set venue_id = p_venue_id, room_id = p_room_id, paired_at = now(), paired_by = v_user,
      pair_code = null, code_expires_at = null
  where id = v_device;
  update private.tv_pair_tries set failures = 0, window_start = now() where user_id = v_user;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, v_user, 'tv_paired', 'rooms', p_room_id::text);
  return 'ok';
end;
$function$

;

CREATE OR REPLACE FUNCTION private.unpair_tv(p_room_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_venue uuid;
begin
  select venue_id into v_venue from public.rooms where id = p_room_id;
  if v_venue is null or not private.is_admin(v_venue) then
    raise exception 'Only admin access can unpair a TV' using errcode = '42501';
  end if;
  update private.tv_devices
  set venue_id = null, room_id = null, paired_at = null, paired_by = null
  where room_id = p_room_id;
  if found then
    insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
    values (v_venue, auth.uid(), 'tv_unpaired', 'rooms', p_room_id::text);
  end if;
end;
$function$

;

CREATE OR REPLACE FUNCTION private.rooms_free_tv()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.archived_at is not null and old.archived_at is null then
    update private.tv_devices
    set venue_id = null, room_id = null, paired_at = null, paired_by = null
    where room_id = new.id;
  end if;
  return new;
end;
$function$

;

CREATE OR REPLACE FUNCTION private.room_tvs(p_venue_id uuid)
 RETURNS TABLE(room_id uuid, paired_at timestamp with time zone, last_seen_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select d.room_id, d.paired_at, d.last_seen_at
  from private.tv_devices d
  where d.venue_id = p_venue_id and private.is_member(p_venue_id);
$function$

;

CREATE OR REPLACE FUNCTION public.room_tvs(p_venue_id uuid)
 RETURNS TABLE(room_id uuid, paired_at timestamp with time zone, last_seen_at timestamp with time zone)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select * from private.room_tvs(p_venue_id) $function$

;

CREATE OR REPLACE FUNCTION private.tv_now(p_token_hash text)
 RETURNS TABLE(paired boolean, venue_id uuid, venue_name text, room_id uuid, room_number text, room_name text, code text, code_expires_at timestamp with time zone, welcome_stay_id uuid, welcome_name text, welcome_visit integer)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select w.paired, w.venue_id, w.venue_name, w.room_id, w.room_number, w.room_name,
         w.code, w.code_expires_at, s.id, g.name, s.visit_number
  from private.tv_whoami(p_token_hash) w
  left join public.stays s
    on s.room_id = w.room_id
   and s.checked_out_at is null
   and s.welcome_shown_at is null
  left join public.guests g on g.id = s.guest_id
$function$

;

CREATE OR REPLACE FUNCTION private.tv_welcome_seen(p_token_hash text, p_stay_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_room uuid;
begin
  select room_id into v_room from private.tv_devices where token_hash = p_token_hash;
  if v_room is null then
    return false;
  end if;
  update public.stays
     set welcome_shown_at = now()
   where id = p_stay_id
     and room_id = v_room
     and checked_out_at is null
     and welcome_shown_at is null;
  return found;
end;
$function$

;

drop function private.tv_pair_room(uuid, uuid, text, text, uuid);
drop function private.tv_unpair(uuid);
drop function private.free_tv(uuid);
drop function private.tidy_tv_name(text);
drop index private.tv_devices_room_idx;
alter table private.tv_devices drop column welcomed_stay_id, drop column name;
create unique index tv_devices_one_per_room on private.tv_devices (room_id) where room_id is not null;

revoke all on function private.room_tvs(uuid), public.room_tvs(uuid) from public, anon, authenticated;
grant execute on function private.room_tvs(uuid), public.room_tvs(uuid) to authenticated;
