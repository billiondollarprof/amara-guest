-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261231110000_restaurant_asks_no_room.sql: the code on a restaurant's or a
-- bar's TV no longer asks for a room number with a Private Opinion.
--
-- Why: Anthony, 2026-12-30: "they may not even need to enter the room number
-- anymore ... because it's a restaurant so it just takes their opinion." An
-- order there will go by the table's number. The other areas (gym, cinema,
-- lobby, adverts, its own) still ask, and it may still be left empty.
--
-- Never: change what a room's own code does. It knows its stay and asks nothing.
-- Undo: supabase/rollbacks/20261231110000_restaurant_asks_no_room.down.sql
-- =============================================================================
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
              'asksRoom', coalesce(r.area not in ('restaurant', 'bar'), false))
     from public.rooms r
     join public.venues ve on ve.id = r.venue_id
     where r.opinion_code = p_code and (ve.kind = 'restaurant' or r.area is not null) and r.archived_at is null)
  )
$function$;
