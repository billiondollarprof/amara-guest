-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261223140000_admin_place.sql: the database side of Admin (step 2 of
-- docs/product/REVIEW-2026-12-23.md, sections 10.4 to 10.6).
--
--   venue_members.home_role   the job an admin or manager switched away from
--   private.team_update       your own job switches, your own admin access stays
--   private.is_top            an admin working another job is still an admin
--   activity_log.detail       one coded word more, such as the new job
--   activity_list             the log in Admin: who, what, when, which room
--   log_activity              no longer open to staff
--
-- Why: Anthony, 2026-12-23. Switching your own job is a real change, "once
-- you're an admin, you're an admin. It will only take another admin to remove
-- you as an admin", and the log says who removed whom. Before this, an admin
-- who switched to front desk could not always switch back, because the top
-- person was read from the job alone.
--
-- log_activity let any staff member write any line into the log. Nothing in
-- the app uses it, and a log people can write into proves nothing.
--
-- Never: let a person take off their own admin access; let somebody with
-- admin access but no admin job make themselves manager or admin; put a
-- guest's name in the log or in what activity_list returns; let one venue
-- read another's log.
-- =============================================================================

-- ===== 1. The job a person switched away from ==================================
alter table public.venue_members
  add column home_role text,
  add constraint venue_members_home_role check (
    home_role is null
    or (home_role in ('manager', 'admin') and role not in ('manager', 'admin') and admin_access)
  );

-- The top person: an admin, an admin working another job for now, or whoever
-- set the venue up.
create or replace function private.is_top(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.venue_members m join public.venues v on v.id = m.venue_id
    where m.venue_id = p_venue_id and m.user_id = (select auth.uid())
      and m.removed_at is null
      and (m.role = 'admin' or m.home_role = 'admin' or v.created_by = m.user_id)
  );
$$;

-- A person working another job for now is protected as what they are: only an
-- admin changes or takes off an admin or a manager.
create or replace function private.team_member(p_venue_id uuid, p_user_id uuid)
returns public.venue_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.venue_members%rowtype;
begin
  select * into m from public.venue_members
  where venue_id = p_venue_id and user_id = p_user_id for update;
  if not found or not private.is_member(p_venue_id) then
    raise exception 'not here' using errcode = '22023';
  end if;
  perform private.team_may(p_venue_id, coalesce(m.home_role, m.role));
  return m;
end;
$$;

-- A manager working another job for now keeps their place among the 3.
create or replace function private.manager_room(p_venue_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.venue_members
      where venue_id = p_venue_id and removed_at is null
        and (role = 'manager' or home_role = 'manager'))
   + (select count(*) from public.venue_invites i
      where i.venue_id = p_venue_id and i.role = 'manager' and private.invite_open(i)) >= 3 then
    raise exception 'too_many_managers' using errcode = '23514';
  end if;
end;
$$;

-- ===== 2. The log carries one coded word more ==================================
-- A code such as front_desk, never free words, so no name can reach it.
alter table public.activity_log
  add column detail text check (detail is null or detail ~ '^[a-z_]{1,40}$');
create index activity_log_venue_id_idx on public.activity_log (venue_id, id desc);

-- ===== 3. Change a person, or your own job =====================================
create or replace function private.team_update(
  p_venue_id uuid, p_user_id uuid, p_full_name text, p_role text, p_desk boolean,
  p_guests boolean, p_all boolean, p_admin boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me   uuid := (select auth.uid());
  v_self boolean := p_user_id = v_me;
  m      public.venue_members%rowtype;
  v_home text;
  v_admin boolean;
  v_name text := nullif(btrim(coalesce(p_full_name, '')), '');
begin
  if v_self then
    select * into m from public.venue_members
    where venue_id = p_venue_id and user_id = p_user_id for update;
    if not found or not private.is_member(p_venue_id) then
      raise exception 'not here' using errcode = '22023';
    end if;
    -- Your own job: the one you have, the one you came from, or any that
    -- anybody with admin access may give.
    perform private.team_may(p_venue_id,
      case when p_role in (m.role, coalesce(m.home_role, m.role)) then null else p_role end);
    if not coalesce(p_admin, false) and p_role not in ('manager', 'admin') then
      raise exception 'own_admin' using errcode = '42501';
    end if;
  else
    m := private.team_member(p_venue_id, p_user_id);
    perform private.team_may(p_venue_id, p_role);
  end if;
  if m.removed_at is not null then
    raise exception 'not open' using errcode = '22023';
  end if;
  if v_name is not null and char_length(v_name) not between 2 and 80 then
    raise exception 'full_name' using errcode = '23514';
  end if;
  if p_role = 'manager' and 'manager' not in (m.role, coalesce(m.home_role, m.role)) then
    perform 1 from public.venues where id = p_venue_id for update;
    perform private.manager_room(p_venue_id);
  end if;
  -- Where they came from: kept while they work another job of their own
  -- choosing. Another admin giving them a new job, or taking the admin access
  -- off, ends it.
  v_home := case
    when p_role in ('manager', 'admin') then null
    when v_self and m.role in ('manager', 'admin') then m.role
    when v_self or (p_role = m.role and coalesce(p_admin, false)) then m.home_role
  end;
  update public.venue_members
  set full_name = coalesce(v_name, full_name), role = p_role, home_role = v_home,
      can_desk = coalesce(p_desk, false), can_guests = coalesce(p_guests, false),
      can_all = coalesce(p_all, false), admin_access = coalesce(p_admin, false)
  where venue_id = p_venue_id and user_id = p_user_id
  returning admin_access into v_admin;
  -- (A new manager is given everything by the trigger, venue_members_ticks.)

  -- The log: a new job, admin access given or taken off, or anything else.
  if p_role <> m.role then
    insert into public.activity_log (venue_id, actor_id, action, record_table, record_id, detail)
    values (p_venue_id, v_me, 'job_changed', 'venue_members', p_user_id::text, p_role);
  end if;
  if v_admin <> m.admin_access then
    insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
    values (p_venue_id, v_me, case when v_admin then 'admin_given' else 'admin_taken' end,
            'venue_members', p_user_id::text);
  end if;
  if p_role = m.role and v_admin = m.admin_access then
    insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
    values (p_venue_id, v_me, 'member_changed', 'venue_members', p_user_id::text);
  end if;
end;
$$;

-- Taking someone off ends a job they switched away from: put back, or invited
-- again, they come back as the job on their row and no more.
create or replace function private.team_remove(p_venue_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
  set removed_at = now(), removed_by = (select auth.uid()), home_role = null
  where venue_id = p_venue_id and user_id = p_user_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (p_venue_id, (select auth.uid()), 'member_removed', 'venue_members', p_user_id::text);
end;
$$;

-- ===== 4. The team list says where a person switched from ======================
drop function public.team_list(uuid);
drop function private.team_list(uuid);
create function private.team_list(p_venue_id uuid)
returns table (
  user_id uuid, email text, full_name text, role text, admin_access boolean,
  can_desk boolean, can_guests boolean, can_all boolean,
  joined_at timestamptz, removed_at timestamptz, is_me boolean,
  title text, areas text[], home_role text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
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
$$;
create function public.team_list(p_venue_id uuid)
returns table (
  user_id uuid, email text, full_name text, role text, admin_access boolean,
  can_desk boolean, can_guests boolean, can_all boolean,
  joined_at timestamptz, removed_at timestamptz, is_me boolean,
  title text, areas text[], home_role text
)
language sql security invoker set search_path = ''
as $$ select * from private.team_list(p_venue_id); $$;

-- ===== 5. The Activity tab reads the log =======================================
-- Newest first, 50 at a time. p_before: the last line already shown. room: the
-- room it was about. about: a person on the team, a dish or a room type. Never
-- a guest: a stay, a payment, a booking or a request is named by its room, and
-- a Private Opinion by nothing. own: the line is about the person who did it.
-- amount_minor: a payment or a charge, so the log says how much.
create function private.activity_list(p_venue_id uuid, p_person uuid default null,
                                      p_before bigint default null)
returns table (id bigint, at timestamptz, actor_id uuid, actor text, action text,
               detail text, room text, about text, own boolean,
               amount_minor bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.sees_all(p_venue_id) then
    raise exception 'Only someone who sees everything can see the log' using errcode = '42501';
  end if;
  return query
    with page as (
      select l.*,
             case when l.record_id ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
                  then l.record_id::uuid end as rid
      from public.activity_log l
      where l.venue_id = p_venue_id
        and (p_person is null or l.actor_id = p_person)
        and (p_before is null or l.id < p_before)
      order by l.id desc
      limit 50
    )
    select p.id, p.at, p.actor_id, coalesce(am.full_name, au.email::text), p.action, p.detail,
      (select r.number from public.rooms r where r.venue_id = p_venue_id and r.id = case p.record_table
          when 'rooms' then p.rid
          when 'stays' then (select s.room_id from public.stays s where s.id = p.rid)
          when 'stay_charges' then (select s.room_id from public.stay_charges c
            join public.stays s on s.id = c.stay_id where c.id = p.rid)
          when 'payments' then (select coalesce(s.room_id, b.room_id) from public.payments y
            left join public.stays s on s.id = y.stay_id
            left join public.bookings b on b.id = y.booking_id where y.id = p.rid)
          when 'bookings' then (select b.room_id from public.bookings b where b.id = p.rid)
          when 'concierge_requests' then
            (select q.room_id from public.concierge_requests q where q.id = p.rid)
        end),
      case p.record_table
        when 'venue_members' then (select coalesce(m.full_name, u.email::text)
          from public.venue_members m join auth.users u on u.id = m.user_id
          where m.venue_id = p_venue_id and m.user_id = p.rid)
        when 'venue_invites' then (select coalesce(i.full_name, i.email)
          from public.venue_invites i where i.venue_id = p_venue_id and i.id = p.rid)
        when 'dishes' then (select d.name from public.dishes d
          where d.venue_id = p_venue_id and d.id = p.rid)
        when 'room_types' then (select t.name from public.room_types t
          where t.venue_id = p_venue_id and t.id = p.rid)
        when 'departments' then (select d.name from public.departments d
          where d.venue_id = p_venue_id and d.job = p.record_id)
      end,
      coalesce(p.record_table = 'venue_members' and p.rid = p.actor_id, false),
      coalesce(p.amount_minor, case p.record_table
        when 'payments' then (select y.amount_minor from public.payments y
          where y.venue_id = p_venue_id and y.id = p.rid)
        when 'stay_charges' then (select c.amount_minor from public.stay_charges c
          where c.venue_id = p_venue_id and c.id = p.rid)
      end)
    from page p
    left join public.venue_members am on am.venue_id = p_venue_id and am.user_id = p.actor_id
    left join auth.users au on au.id = p.actor_id
    order by p.id desc;
end;
$$;
create function public.activity_list(p_venue_id uuid, p_person uuid default null,
                                     p_before bigint default null)
returns table (id bigint, at timestamptz, actor_id uuid, actor text, action text,
               detail text, room text, about text, own boolean,
               amount_minor bigint)
language sql security invoker set search_path = ''
as $$ select * from private.activity_list(p_venue_id, p_person, p_before); $$;

-- ===== 6. Rights ===============================================================
revoke all on function
  private.team_list(uuid), public.team_list(uuid),
  private.activity_list(uuid, uuid, bigint), public.activity_list(uuid, uuid, bigint)
  from public, anon, authenticated;
grant execute on function
  private.team_list(uuid), public.team_list(uuid),
  private.activity_list(uuid, uuid, bigint), public.activity_list(uuid, uuid, bigint)
  to authenticated, service_role;

-- Nobody writes a line of their own into the log.
revoke execute on function
  public.log_activity(uuid, text, text, text), private.log_activity(uuid, text, text, text)
  from public, anon, authenticated;
