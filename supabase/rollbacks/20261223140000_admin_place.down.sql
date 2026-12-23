-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261223140000_admin_place.sql: every function as it was before, then
-- the two columns go. Somebody working another job for now keeps that job and
-- their admin access; only the note of where they came from is lost.
drop function public.activity_list(uuid, uuid, bigint);
drop function private.activity_list(uuid, uuid, bigint);
drop function public.team_list(uuid);
drop function private.team_list(uuid);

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
      and (m.role = 'admin' or v.created_by = m.user_id)
  );
$function$
;

CREATE OR REPLACE FUNCTION private.manager_room(p_venue_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if (select count(*) from public.venue_members
      where venue_id = p_venue_id and role = 'manager' and removed_at is null)
   + (select count(*) from public.venue_invites i
      where i.venue_id = p_venue_id and i.role = 'manager' and private.invite_open(i)) >= 3 then
    raise exception 'too_many_managers' using errcode = '23514';
  end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION private.team_list(p_venue_id uuid)
 RETURNS TABLE(user_id uuid, email text, full_name text, role text, admin_access boolean, can_desk boolean, can_guests boolean, can_all boolean, joined_at timestamp with time zone, removed_at timestamp with time zone, is_me boolean, title text, areas text[])
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.sees_all(p_venue_id) then
    raise exception 'Only someone who sees everything can see the team'
      using errcode = '42501';
  end if;
  return query
    select m.user_id, u.email::text, m.full_name, m.role, m.admin_access,
           m.can_desk, m.can_guests, m.can_all, m.created_at, m.removed_at,
           m.user_id = (select auth.uid()), m.title, m.areas
    from public.venue_members m join auth.users u on u.id = m.user_id
    where m.venue_id = p_venue_id
    order by m.removed_at is not null, m.created_at;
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
  perform private.team_may(p_venue_id, m.role);
  return m;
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
  if p_user_id = (select auth.uid()) then
    raise exception 'Nobody removes themselves' using errcode = '42501';
  end if;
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
  if p_role = 'manager' and m.role <> 'manager' then
    perform 1 from public.venues where id = p_venue_id for update;
    perform private.manager_room(p_venue_id);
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

CREATE OR REPLACE FUNCTION public.team_list(p_venue_id uuid)
 RETURNS TABLE(user_id uuid, email text, full_name text, role text, admin_access boolean, can_desk boolean, can_guests boolean, can_all boolean, joined_at timestamp with time zone, removed_at timestamp with time zone, is_me boolean, title text, areas text[])
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select * from private.team_list(p_venue_id); $function$
;

revoke all on function private.team_list(uuid), public.team_list(uuid)
  from public, anon, authenticated;
grant execute on function
  private.team_list(uuid), public.team_list(uuid),
  public.log_activity(uuid, text, text, text), private.log_activity(uuid, text, text, text)
  to authenticated, service_role;

drop index public.activity_log_venue_id_idx;
alter table public.activity_log drop column detail;
alter table public.venue_members drop constraint venue_members_home_role, drop column home_role;
