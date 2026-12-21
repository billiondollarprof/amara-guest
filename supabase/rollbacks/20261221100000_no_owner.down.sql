-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261221100000_no_owner.sql: the guard, the manager limit and the
-- owner rules come back, and the job checks allow owner again. Owners that
-- became admins stay admins: nobody can tell who was one.
drop trigger venue_members_zlast_admin on public.venue_members;
drop function private.keep_an_admin();

alter table public.venue_members drop constraint venue_members_role_check;
alter table public.venue_members
  add constraint venue_members_role_check
  check (role in ('owner', 'manager', 'admin', 'supervisor', 'front_desk',
                  'kitchen', 'bar', 'storekeeper', 'housekeeping'));
alter table public.venue_invites drop constraint venue_invites_role_check;
alter table public.venue_invites
  add constraint venue_invites_role_check
  check (role in ('owner', 'manager', 'admin', 'supervisor', 'front_desk',
                  'kitchen', 'bar', 'storekeeper', 'housekeeping'));

CREATE OR REPLACE FUNCTION private.create_venue(p_name text, p_kind text DEFAULT 'hotel'::text, p_timezone text DEFAULT 'Africa/Lagos'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := (select auth.uid());
  v_id   uuid;
begin
  if v_user is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  -- One person setting up venues by the hundred is a script, not a hotel.
  if (select count(*) from public.venues where created_by = v_user) >= 20 then
    raise exception 'Too many venues for one person' using errcode = '54000';
  end if;
  insert into public.venues (name, kind, timezone, created_by)
  values (btrim(p_name), p_kind, p_timezone, v_user)
  returning id into v_id;
  insert into public.venue_members (venue_id, user_id, role) values (v_id, v_user, 'owner');
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_id, v_user, 'venue_created', 'venues', v_id::text);
  return v_id;
end;
$function$

;
CREATE OR REPLACE FUNCTION private.register_venue(p_name text, p_kind text, p_timezone text, p_role text, p_country text, p_city text, p_address text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user    uuid := (select auth.uid());
  v_id      uuid;
  v_country text := nullif(btrim(coalesce(p_country, '')), '');
  v_city    text := nullif(btrim(coalesce(p_city, '')), '');
  v_address text := nullif(btrim(coalesce(p_address, '')), '');
begin
  if p_role is null or p_role not in ('owner', 'manager', 'admin') then
    raise exception 'role' using errcode = '23514';
  end if;
  if v_country is null or char_length(v_country) not between 2 and 60 then
    raise exception 'country' using errcode = '23514';
  end if;
  if v_city is null or char_length(v_city) > 80 then
    raise exception 'city' using errcode = '23514';
  end if;
  if v_address is not null and char_length(v_address) > 160 then
    raise exception 'address' using errcode = '23514';
  end if;
  -- The venue, with its maker as owner (and its limits), as before.
  v_id := private.create_venue(p_name, p_kind, p_timezone);
  update public.venues set country = v_country, city = v_city, address = v_address
  where id = v_id;
  -- Then the maker's own job. The trigger keeps everything ticked.
  if p_role <> 'owner' then
    update public.venue_members set role = p_role
    where venue_id = v_id and user_id = v_user;
  end if;
  return v_id;
end;
$function$

;
CREATE OR REPLACE FUNCTION private.is_top(p_venue_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.venue_members m join public.venues v on v.id = m.venue_id
    where m.venue_id = p_venue_id and m.user_id = (select auth.uid())
      and m.removed_at is null
      and (m.role = 'owner' or v.created_by = m.user_id)
  );
$function$

;
CREATE OR REPLACE FUNCTION private.team_may(p_venue_id uuid, p_role text)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.is_admin(p_venue_id) then
    raise exception 'Only the owner, a manager or a supervisor with admin access can do this'
      using errcode = '42501';
  end if;
  if p_role = 'owner' then
    raise exception 'Nobody changes the owner' using errcode = '42501';
  end if;
  if p_role in ('manager', 'admin') and not private.is_top(p_venue_id) then
    raise exception 'Only the owner can do this for a manager or an admin' using errcode = '42501';
  end if;
end;
$function$

;
CREATE OR REPLACE FUNCTION private.team_member(p_venue_id uuid, p_user_id uuid)
 RETURNS venue_members
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  m public.venue_members%rowtype;
begin
  select * into m from public.venue_members
  where venue_id = p_venue_id and user_id = p_user_id for update;
  if not found or not private.is_member(p_venue_id) then
    raise exception 'not here' using errcode = '22023';
  end if;
  if p_user_id = (select auth.uid()) then
    raise exception 'Nobody changes their own job or access' using errcode = '42501';
  end if;
  perform private.team_may(p_venue_id, m.role);
  return m;
end;
$function$

;
CREATE OR REPLACE FUNCTION private.team_update(p_venue_id uuid, p_user_id uuid, p_full_name text, p_role text, p_desk boolean, p_guests boolean, p_all boolean, p_admin boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  m      public.venue_members%rowtype;
  v_name text := nullif(btrim(coalesce(p_full_name, '')), '');
begin
  m := private.team_member(p_venue_id, p_user_id);
  perform private.team_may(p_venue_id, p_role);
  if m.removed_at is not null then
    raise exception 'not open' using errcode = '22023';
  end if;
  if v_name is not null and char_length(v_name) not between 2 and 80 then
    raise exception 'full_name' using errcode = '23514';
  end if;
  update public.venue_members
  set full_name = coalesce(v_name, full_name), role = p_role,
      can_desk = coalesce(p_desk, false), can_guests = coalesce(p_guests, false),
      can_all = coalesce(p_all, false), admin_access = coalesce(p_admin, false)
  where venue_id = p_venue_id and user_id = p_user_id;
  -- (A new manager is given everything by the trigger, venue_members_ticks.)
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, (select auth.uid()), 'member_changed', 'venue_members', p_user_id::text);
end;
$function$

;
CREATE OR REPLACE FUNCTION private.team_invite(p_venue_id uuid, p_email text, p_role text, p_admin_access boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id    uuid;
  t       record;
begin
  -- One at a time per venue, so two admins cannot pass the limits together,
  -- nor invite two owners at once.
  perform 1 from public.venues where id = p_venue_id for update;
  if p_role = 'owner' then
    perform private.owner_may(p_venue_id);
  else
    perform private.team_may(p_venue_id, p_role);
  end if;
  if exists (
    select 1 from public.venue_members m join auth.users u on u.id = m.user_id
    where m.venue_id = p_venue_id and m.removed_at is null and lower(u.email) = v_email
  ) then
    raise exception 'already_on_team' using errcode = '23505';
  end if;
  -- An old invite that ran out makes way for the new one.
  update public.venue_invites i set cancelled_at = now(), cancelled_by = (select auth.uid())
  where i.venue_id = p_venue_id and i.email = v_email
    and i.accepted_at is null and i.cancelled_at is null and not private.invite_open(i);
  if (select count(*) from public.venue_invites
      where venue_id = p_venue_id and invited_at > now() - interval '1 hour') >= 30 then
    raise exception 'too_many_invites' using errcode = '23514';
  end if;
  select * into t from private.job_ticks(p_role);
  insert into public.venue_invites (venue_id, email, role, admin_access, invited_by,
                                    can_desk, can_guests, can_all)
  values (p_venue_id, v_email, p_role,
          t.admin or (p_role = 'supervisor' and coalesce(p_admin_access, false)),
          (select auth.uid()), t.desk, t.guests, t.see_all)
  returning id into v_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, (select auth.uid()), 'member_invited', 'venue_invites', v_id::text);
  return v_id;
end;
$function$

;
CREATE OR REPLACE FUNCTION private.team_accept()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user  uuid := (select auth.uid());
  v_email text;
  i       public.venue_invites%rowtype;
  t       record;
  n       int := 0;
begin
  if v_user is null then return 0; end if;
  select lower(email) into v_email from auth.users where id = v_user;
  if v_email is null then return 0; end if;
  for i in
    select * from public.venue_invites v
    where v.email = v_email and private.invite_open(v)
    order by v.invited_at
    for update
  loop
    -- An owner came another way meanwhile: this invite no longer stands.
    if i.role = 'owner' then
      perform 1 from public.venues where id = i.venue_id for update;
      if exists (select 1 from public.venue_members
                 where venue_id = i.venue_id and role = 'owner' and removed_at is null) then
        update public.venue_invites set cancelled_at = now() where id = i.id;
        continue;
      end if;
    end if;
    select * into t from private.job_ticks(i.role);
    insert into public.venue_members (venue_id, user_id, role, admin_access, full_name,
                                      can_desk, can_guests, can_all, title, areas)
    values (i.venue_id, v_user, i.role, i.admin_access, i.full_name,
            coalesce(i.can_desk, t.desk), coalesce(i.can_guests, t.guests),
            coalesce(i.can_all, t.see_all), i.title, i.areas)
    on conflict (venue_id, user_id) do update
      set role = excluded.role, admin_access = excluded.admin_access,
          full_name = coalesce(excluded.full_name, public.venue_members.full_name),
          can_desk = excluded.can_desk, can_guests = excluded.can_guests,
          can_all = excluded.can_all, title = excluded.title, areas = excluded.areas,
          removed_at = null, removed_by = null
      -- Already on the team (the owner, say): nothing changes.
      where public.venue_members.removed_at is not null;
    update public.venue_invites set accepted_at = now(), accepted_by = v_user where id = i.id;
    insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
    values (i.venue_id, v_user, 'member_joined', 'venue_members', v_user::text);
    n := n + 1;
  end loop;
  return n;
end;
$function$

;
CREATE OR REPLACE FUNCTION private.team_cancel_invite(p_invite_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  i public.venue_invites%rowtype;
begin
  select * into i from public.venue_invites where id = p_invite_id for update;
  if not found or not private.is_member(i.venue_id) then
    raise exception 'not here' using errcode = '22023';
  end if;
  if i.role = 'owner' then
    perform private.owner_may(i.venue_id, i.id);
  else
    perform private.team_may(i.venue_id, i.role);
  end if;
  if i.accepted_at is not null or i.cancelled_at is not null then
    raise exception 'not open' using errcode = '22023';
  end if;
  update public.venue_invites
  set cancelled_at = now(), cancelled_by = (select auth.uid())
  where id = p_invite_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (i.venue_id, (select auth.uid()), 'invite_cancelled', 'venue_invites', i.id::text);
end;
$function$

;
CREATE OR REPLACE FUNCTION private.team_update_position(p_venue_id uuid, p_user_id uuid, p_full_name text, p_role text, p_desk boolean, p_guests boolean, p_all boolean, p_admin boolean, p_title text, p_areas text[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- Nobody is made owner here: only by setting a venue up or an invite.
  if p_role = 'owner' then
    raise exception 'Nobody changes the owner' using errcode = '42501';
  end if;
  perform private.team_update(p_venue_id, p_user_id, p_full_name, p_role,
                              p_desk, p_guests, p_all, p_admin);
  -- A new job drops what belonged to the old one, as the trigger does.
  update public.venue_members
  set title = case when p_role = 'manager' then private.tidy_title(p_title) end,
      areas = case when p_role = 'supervisor' then coalesce(p_areas, '{}') else '{}' end
  where venue_id = p_venue_id and user_id = p_user_id;
end;
$function$

;
CREATE FUNCTION private.owner_may(p_venue_id uuid, p_invite_id uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.is_admin(p_venue_id) then
    raise exception 'Only someone with admin access can do this' using errcode = '42501';
  end if;
  if exists (select 1 from public.venue_members
             where venue_id = p_venue_id and role = 'owner' and removed_at is null) then
    raise exception 'has_owner' using errcode = '42501';
  end if;
  if p_invite_id is null and exists (
    select 1 from public.venue_invites i
    where i.venue_id = p_venue_id and i.role = 'owner' and private.invite_open(i)
  ) then
    raise exception 'owner_invited' using errcode = '23505';
  end if;
end;
$function$

;
CREATE OR REPLACE FUNCTION private.team_remove(p_venue_id uuid, p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  m public.venue_members%rowtype;
begin
  m := private.team_member(p_venue_id, p_user_id);
  if m.removed_at is not null then
    raise exception 'not open' using errcode = '22023';
  end if;
  update public.venue_members
  set removed_at = now(), removed_by = (select auth.uid())
  where venue_id = p_venue_id and user_id = p_user_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, (select auth.uid()), 'member_removed', 'venue_members', p_user_id::text);
end;
$function$

;

revoke all on function private.owner_may(uuid, uuid) from public, anon, authenticated;
grant execute on function private.owner_may(uuid, uuid) to authenticated, service_role;
drop function private.manager_room(uuid);
