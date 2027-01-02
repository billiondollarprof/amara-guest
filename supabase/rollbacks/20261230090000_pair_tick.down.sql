-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261230090000_pair_tick.sql: only admin access pairs again. The tick
-- each person had is lost.
drop function public.team_list(uuid);
drop function private.team_list(uuid);
drop function public.team_invite_position(uuid, text, text, text, boolean, boolean, boolean, boolean, text, text[], boolean);
drop function private.team_invite_position(uuid, text, text, text, boolean, boolean, boolean, boolean, text, text[], boolean);
drop function public.team_update_position(uuid, uuid, text, text, boolean, boolean, boolean, boolean, text, text[], boolean);
drop function private.team_update_position(uuid, uuid, text, text, boolean, boolean, boolean, boolean, text, text[], boolean);
drop function private.may_pair(uuid);

CREATE OR REPLACE FUNCTION private.member_ticks()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  t record;
begin
  select * into t from private.job_ticks(new.role);
  new.can_desk   := coalesce(new.can_desk, t.desk);
  new.can_guests := coalesce(new.can_guests, t.guests);
  new.can_all    := coalesce(new.can_all, t.see_all);
  new.admin_access := new.admin_access or t.admin;
  -- The owner, managers and admins always have everything.
  if new.role in ('owner', 'manager', 'admin') then
    new.can_desk := true; new.can_guests := true; new.can_all := true; new.admin_access := true;
  end if;
  if new.role <> 'manager' then new.title := null; end if;
  if new.role <> 'supervisor' then new.areas := '{}'; end if;
  return new;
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
      -- Already on the team: nothing changes.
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

CREATE OR REPLACE FUNCTION private.team_invite_position(p_venue_id uuid, p_email text, p_full_name text, p_role text, p_desk boolean, p_guests boolean, p_all boolean, p_admin boolean, p_title text, p_areas text[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid;
begin
  v_id := private.team_invite_person(p_venue_id, p_email, p_full_name, p_role,
                                     p_desk, p_guests, p_all, p_admin);
  -- The rules on the table refuse a title or areas the job does not carry.
  update public.venue_invites
  set title = private.tidy_title(p_title), areas = coalesce(p_areas, '{}')
  where id = v_id;
  return v_id;
end;
$function$

;

CREATE OR REPLACE FUNCTION public.team_invite_position(p_venue_id uuid, p_email text, p_full_name text, p_role text, p_desk boolean, p_guests boolean, p_all boolean, p_admin boolean, p_title text, p_areas text[])
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.team_invite_position(p_venue_id, p_email, p_full_name, p_role,
                                           p_desk, p_guests, p_all, p_admin,
                                           p_title, p_areas); $function$

;

CREATE OR REPLACE FUNCTION private.team_update_position(p_venue_id uuid, p_user_id uuid, p_full_name text, p_role text, p_desk boolean, p_guests boolean, p_all boolean, p_admin boolean, p_title text, p_areas text[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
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

CREATE OR REPLACE FUNCTION public.team_update_position(p_venue_id uuid, p_user_id uuid, p_full_name text, p_role text, p_desk boolean, p_guests boolean, p_all boolean, p_admin boolean, p_title text, p_areas text[])
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.team_update_position(p_venue_id, p_user_id, p_full_name, p_role,
                                           p_desk, p_guests, p_all, p_admin,
                                           p_title, p_areas); $function$

;

CREATE OR REPLACE FUNCTION private.team_list(p_venue_id uuid)
 RETURNS TABLE(user_id uuid, email text, full_name text, role text, admin_access boolean, can_desk boolean, can_guests boolean, can_all boolean, joined_at timestamp with time zone, removed_at timestamp with time zone, is_me boolean, title text, areas text[], home_role text)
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
           m.user_id = (select auth.uid()), m.title, m.areas, m.home_role
    from public.venue_members m join auth.users u on u.id = m.user_id
    where m.venue_id = p_venue_id
    order by m.removed_at is not null, m.created_at;
end;
$function$

;

CREATE OR REPLACE FUNCTION public.team_list(p_venue_id uuid)
 RETURNS TABLE(user_id uuid, email text, full_name text, role text, admin_access boolean, can_desk boolean, can_guests boolean, can_all boolean, joined_at timestamp with time zone, removed_at timestamp with time zone, is_me boolean, title text, areas text[], home_role text)
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select * from private.team_list(p_venue_id); $function$

;

drop function private.job_pairs(text);
alter table public.venue_members drop column can_pair;
alter table public.venue_invites drop column can_pair;

revoke all on function
  private.team_invite_position(uuid,text,text,text,boolean,boolean,boolean,boolean,text,text[]), public.team_invite_position(uuid,text,text,text,boolean,boolean,boolean,boolean,text,text[]),
  private.team_update_position(uuid,uuid,text,text,boolean,boolean,boolean,boolean,text,text[]), public.team_update_position(uuid,uuid,text,text,boolean,boolean,boolean,boolean,text,text[]),
  private.team_list(uuid), public.team_list(uuid)
  from public, anon, authenticated;
grant execute on function
  private.team_invite_position(uuid,text,text,text,boolean,boolean,boolean,boolean,text,text[]), public.team_invite_position(uuid,text,text,text,boolean,boolean,boolean,boolean,text,text[]),
  private.team_update_position(uuid,uuid,text,text,boolean,boolean,boolean,boolean,text,text[]), public.team_update_position(uuid,uuid,text,text,boolean,boolean,boolean,boolean,text,text[]),
  private.team_list(uuid), public.team_list(uuid)
  to authenticated, service_role;
