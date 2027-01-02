-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- Undo of 20261231110000_restaurant_asks_no_room.sql: every area asks again.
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
              'asksRoom', r.area is not null)
     from public.rooms r
     join public.venues ve on ve.id = r.venue_id
     where r.opinion_code = p_code and (ve.kind = 'restaurant' or r.area is not null) and r.archived_at is null)
  )
$function$;
