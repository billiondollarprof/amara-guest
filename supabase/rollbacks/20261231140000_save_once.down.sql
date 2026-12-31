-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261231140000_save_once.sql. The keys of what came in are lost, and the
-- log no longer says what waited.
drop function public.activity_list(uuid, uuid, bigint);
drop function private.activity_list(uuid, uuid, bigint);
drop function public.save_once(uuid, uuid, text, jsonb, integer);
drop function private.save_once(uuid, uuid, text, jsonb, integer);
drop table public.saved_once;
alter table public.activity_log drop column saved_at;
drop function private.saved_at();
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
revoke all on function private.activity_list(uuid, uuid, bigint),
  public.activity_list(uuid, uuid, bigint) from public, anon, authenticated;
grant execute on function private.activity_list(uuid, uuid, bigint),
  public.activity_list(uuid, uuid, bigint) to authenticated, service_role;
