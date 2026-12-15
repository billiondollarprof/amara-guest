-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo 20261215030000_venue_photos.sql: the picture rows go (the files in
-- R2 stay until removed by hand). Never on a database with real venues
-- without Anthony's yes.

-- tv_show as 20261215010000_opinions.sql left it.
create or replace function private.tv_show(p_token_hash text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'kind', ve.kind,
    'thankYouMinutes', ve.thank_you_minutes,
    'currency', ve.currency,
    -- BUILD 3.4: a hotel guest who has been in the room 24 hours or more is
    -- asked "How is your stay so far?" on the TV. Only a yes or no leaves
    -- here: never the guest's name, and never when the stay began.
    'opinionsDue', coalesce(ve.kind = 'hotel' and s.checked_in_at <= now() - interval '24 hours'
      and not exists (select 1 from public.opinions o where o.stay_id = s.id), false),
    -- What the QR code carries: the stay's own code in a hotel (only while
    -- the card is due), the screen's code in a restaurant.
    'opinionsCode', case
      when ve.kind = 'restaurant' then r.opinion_code
      when s.checked_in_at <= now() - interval '24 hours'
        and not exists (select 1 from public.opinions o where o.stay_id = s.id)
        then s.opinion_code
    end,
    'details', jsonb_build_object(
      'wifiName', ve.wifi_name,
      'wifiPassword', ve.wifi_password,
      'breakfastFrom', coalesce(to_char(ve.breakfast_from, 'HH24:MI'), s.meal_times #>> '{breakfast,from}'),
      'breakfastTo', coalesce(to_char(ve.breakfast_to, 'HH24:MI'), s.meal_times #>> '{breakfast,to}'),
      'lunchFrom', coalesce(to_char(ve.lunch_from, 'HH24:MI'), s.meal_times #>> '{lunch,from}'),
      'lunchTo', coalesce(to_char(ve.lunch_to, 'HH24:MI'), s.meal_times #>> '{lunch,to}'),
      'dinnerFrom', coalesce(to_char(ve.dinner_from, 'HH24:MI'), s.meal_times #>> '{dinner,from}'),
      'dinnerTo', coalesce(to_char(ve.dinner_to, 'HH24:MI'), s.meal_times #>> '{dinner,to}'),
      'checkoutTime', to_char(ve.checkout_time, 'HH24:MI'),
      'dial', ve.dial_numbers
    ),
    'dishes', case when ve.kind = 'restaurant' then coalesce((
      select jsonb_agg(jsonb_build_object(
               'section', d.section, 'name', d.name,
               'priceMinor', d.price_minor, 'note', d.note)
             order by d.section, d.sort_order, d.name)
      from public.dishes d
      where d.venue_id = ve.id and d.archived_at is null and not d.sold_out
    ), '[]'::jsonb) else '[]'::jsonb end
  )
  from private.tv_devices t
  join public.venues ve on ve.id = t.venue_id
  join public.rooms r on r.id = t.room_id
  left join public.stays s
    on s.room_id = t.room_id and s.venue_id = t.venue_id and s.checked_out_at is null
  where t.token_hash = p_token_hash and t.room_id is not null
$$;

revoke all on function private.tv_show(text) from public, anon, authenticated;
grant execute on function private.tv_show(text) to service_role;

drop function public.photo_cleanup_done(text[]);
drop function private.photo_cleanup_done(text[]);
drop function public.photo_cleanup_list();
drop function private.photo_cleanup_list();
drop function public.photo_ready(text);
drop function private.photo_ready(text);
drop function public.photo_take(text);
drop function private.photo_take(text);
drop function public.photo_ticket(uuid);
drop function private.photo_ticket(uuid);
drop table public.venue_photos;
drop function private.venue_photos_tidy();
