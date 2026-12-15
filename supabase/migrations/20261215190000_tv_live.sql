-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261215190000_tv_live.sql: which hotel a live line belongs to (BUILD 3.3).
--
--   tv_live_venue(TV key fingerprint)            the venue of a paired TV
--   tv_nudge_venue(person, venue)                true if the person works there
--   hook_live_venue(booking key fingerprint)     the venue of a working key
--
-- Why: each venue's TVs keep one open line to the venue's Durable Object
-- on Cloudflare. When a guest is checked in or out, the line says "look
-- again" and the TV redraws in under a second (PLAN.md section 6). The
-- Worker asks these three questions before it opens a line or sends a
-- nudge, so a line only ever joins the TV's own venue, and only someone
-- who works there, or that venue's booking system, can nudge it.
--
-- Never: return anything but a venue's id or a yes; let anybody but the
-- Worker (service_role) ask.
-- =============================================================================

create function private.tv_live_venue(p_token_hash text) returns uuid
language sql stable security definer set search_path = ''
as $$
  select d.venue_id from private.tv_devices d
  where d.token_hash = p_token_hash and d.room_id is not null
$$;

create function private.tv_nudge_venue(p_user uuid, p_venue uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.venue_members m
    where m.user_id = p_user and m.venue_id = p_venue and m.removed_at is null
  )
$$;

create function private.hook_live_venue(p_key_hash text) returns uuid
language sql stable security definer set search_path = ''
as $$
  select k.venue_id from public.venue_hook_keys k
  where k.key_hash = p_key_hash and k.stopped_at is null
$$;

create function public.tv_live_venue(p_token_hash text) returns uuid
language sql stable security invoker set search_path = ''
as $$ select private.tv_live_venue(p_token_hash) $$;
create function public.tv_nudge_venue(p_user uuid, p_venue uuid) returns boolean
language sql stable security invoker set search_path = ''
as $$ select private.tv_nudge_venue(p_user, p_venue) $$;
create function public.hook_live_venue(p_key_hash text) returns uuid
language sql stable security invoker set search_path = ''
as $$ select private.hook_live_venue(p_key_hash) $$;

revoke all on function private.tv_live_venue(text), public.tv_live_venue(text),
  private.tv_nudge_venue(uuid, uuid), public.tv_nudge_venue(uuid, uuid),
  private.hook_live_venue(text), public.hook_live_venue(text)
  from public, anon, authenticated;
grant execute on function private.tv_live_venue(text), public.tv_live_venue(text),
  private.tv_nudge_venue(uuid, uuid), public.tv_nudge_venue(uuid, uuid),
  private.hook_live_venue(text), public.hook_live_venue(text)
  to service_role;
