-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261214190000_service_requests.sql: a venue asks StellaXafe for a
-- service (a booking website, a hotel website, a restaurant website with
-- ordering), from Services behind the menu icon.
--
-- Why: Anthony, 2026-12-14 (request 39): "When you click on services, you
-- can contact us, tell us maybe you want to build your booking website.
-- We charge you for it."
--
-- Never: let one venue see another's requests; let anyone without admin
-- access ask (asking starts a paid job); change or delete a request once
-- asked (StellaXafe reads them as they came).
-- =============================================================================

-- ===== 1. The table ===========================================================
create table public.service_requests (
  id         uuid primary key default gen_random_uuid(),
  venue_id   uuid not null references public.venues (id) on delete cascade,
  service    text not null check (service in ('booking_website', 'hotel_website', 'restaurant_website', 'something_else')),
  note       text check (note is null or char_length(note) between 1 and 500),
  asked_by   uuid references auth.users (id) on delete set null default auth.uid(),
  asked_at   timestamptz not null default now()
);
create index service_requests_venue_idx on public.service_requests (venue_id, asked_at desc);

-- ===== 2. Tidy the note, and refuse a repeat within a minute ==================
create function private.service_requests_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.asked_by := (select auth.uid());
  new.asked_at := now();
  new.note := nullif(regexp_replace(btrim(coalesce(new.note, '')), '\s+', ' ', 'g'), '');
  -- The same person asking for the same service twice within a minute is
  -- a double tap.
  if exists (
    select 1 from public.service_requests
    where venue_id = new.venue_id and service = new.service
      and asked_by = new.asked_by and asked_at > now() - interval '1 minute'
  ) then
    raise exception 'just_asked' using errcode = '23505';
  end if;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (new.venue_id, new.asked_by, 'service_asked', 'service_requests', new.id::text);
  return new;
end;
$$;
create trigger service_requests_before_insert
  before insert on public.service_requests
  for each row execute function private.service_requests_before_insert();

-- ===== 3. Who may do what =====================================================
revoke all on public.service_requests from public, anon, authenticated;
revoke all on function private.service_requests_before_insert() from public, anon, authenticated;
alter table public.service_requests enable row level security;
grant select on public.service_requests to authenticated;
grant insert (venue_id, service, note) on public.service_requests to authenticated;
grant select, insert on public.service_requests to service_role;

create policy service_requests_read on public.service_requests
  for select to authenticated
  using ((select private.is_member(venue_id)));
create policy service_requests_ask on public.service_requests
  for insert to authenticated
  with check ((select private.is_admin(venue_id)));
