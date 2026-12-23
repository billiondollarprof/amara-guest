-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- testing-demo.sql: made up demo data for the TESTING site, the Rhema way
-- (Anthony, 2026-12-16, OPEN 57: "the testing site is usually being populated
-- with data, demo data, just like in RHEMA").
--
-- What it adds to every venue on testing that does not have it yet:
--   - five made up staff who can never sign in (front desk, supervisor,
--     kitchen, bar, housekeeping);
--   - a hotel: three room types, twelve rooms (101 to 106, 201 to 206) where
--     those numbers are free, ten guests, six in house with part payments
--     and extras on the bill, past visits (three guests on the Gold List),
--     four bookings to come, Private Opinions, Concierge requests and a menu;
--   - a restaurant: eight tables, ten guests with past visits, opinions and
--     a menu.
--
-- Once only, per venue: a venue that already has the demo guest +2348035550801
-- is left alone, so a second run changes nothing. Part 11, the full menus,
-- adds only the dishes a testing hotel does not have. Nothing is deleted, and a
-- room number already in use is skipped.
--
-- Never: run on the live project (scripts/testing-seed.mjs refuses), or use a
-- real person's details. Every name is made up; every phone is +234 803 555
-- 08xx, a block kept for demos.
-- =============================================================================

-- ===== 1. Five made up staff, shared by every testing venue ===================
-- They have no sign in: no password, and an address that cannot get mail.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000ade01', 'demo-desk@test.amaraguest'),
  ('00000000-0000-0000-0000-0000000ade02', 'demo-supervisor@test.amaraguest'),
  ('00000000-0000-0000-0000-0000000ade03', 'demo-kitchen@test.amaraguest'),
  ('00000000-0000-0000-0000-0000000ade04', 'demo-bar@test.amaraguest'),
  ('00000000-0000-0000-0000-0000000ade05', 'demo-housekeeping@test.amaraguest')
on conflict (id) do nothing;

do $$
declare
  v      record;
  desk   constant uuid := '00000000-0000-0000-0000-0000000ade01';
  hotel  boolean;
  today  date;
  done   int := 0;
begin
  for v in select * from public.venues order by created_at loop
    -- ===== 2. Once only, per venue ==========================================
    if exists (select 1 from public.guests
               where venue_id = v.id and phone = '+2348035550801') then
      continue;
    end if;
    hotel := v.kind = 'hotel';
    today := (now() at time zone v.timezone)::date;

    -- ===== 3. The staff ======================================================
    insert into public.venue_members (venue_id, user_id, role, full_name)
    select v.id, s.id::uuid, s.role, s.name
    from (values
      ('00000000-0000-0000-0000-0000000ade01', 'front_desk',   'Demo Ngozi Front Desk'),
      ('00000000-0000-0000-0000-0000000ade02', 'supervisor',   'Demo Tunde Supervisor'),
      ('00000000-0000-0000-0000-0000000ade03', 'kitchen',      'Demo Ese Kitchen'),
      ('00000000-0000-0000-0000-0000000ade04', 'bar',          'Demo Femi Bar'),
      ('00000000-0000-0000-0000-0000000ade05', 'housekeeping', 'Demo Joy Housekeeping')
    ) as s(id, role, name)
    where hotel or s.role in ('front_desk', 'supervisor', 'kitchen', 'bar')
    on conflict do nothing;

    -- ===== 4. Room types and rooms (tables, for a restaurant) =================
    if hotel then
      insert into public.room_types (venue_id, name, price_minor, sort_order)
      values (v.id, 'Standard', 4500000, 1),
             (v.id, 'Deluxe', 6500000, 2),
             (v.id, 'Executive Suite', 12000000, 3)
      on conflict do nothing;

      insert into public.rooms (venue_id, number, floor, room_type_id, sort_order)
      select v.id, r.number, r.floor,
             (select t.id from public.room_types t
              where t.venue_id = v.id and t.name = r.kind and t.archived_at is null limit 1),
             r.n
      from (values
        ('101', '1', 'Standard', 101), ('102', '1', 'Standard', 102), ('103', '1', 'Deluxe', 103),
        ('104', '1', 'Deluxe', 104), ('105', '1', 'Standard', 105), ('106', '1', 'Deluxe', 106),
        ('201', '2', 'Deluxe', 201), ('202', '2', 'Executive Suite', 202), ('203', '2', 'Standard', 203),
        ('204', '2', 'Standard', 204), ('205', '2', 'Deluxe', 205), ('206', '2', 'Executive Suite', 206)
      ) as r(number, floor, kind, n)
      on conflict do nothing;
    else
      insert into public.rooms (venue_id, number, sort_order)
      select v.id, n::text, n from generate_series(1, 8) as n
      on conflict do nothing;
    end if;

    -- ===== 5. Ten made up guests ==============================================
    insert into public.guests (venue_id, name, phone)
    select v.id, g.name, g.phone
    from (values
      ('Chinedu Okafor',    '+2348035550801'), ('Blessing Edewor',   '+2348035550802'),
      ('Funmilayo Adebayo', '+2348035550803'), ('Ibrahim Musa',      '+2348035550804'),
      ('Grace Ighodaro',    '+2348035550805'), ('Emeka Nwankwo',     '+2348035550806'),
      ('Yetunde Bakare',    '+2348035550807'), ('Godwin Akpobire',   '+2348035550808'),
      ('Amaka Eze',         '+2348035550809'), ('Peter Oghenero',    '+2348035550810')
    ) as g(name, phone)
    on conflict do nothing;

    -- ===== 6. Past visits (some guests come back; three or more is Gold) ======
    -- A guest's past visits sit in a room that has no demo guest in house.
    insert into public.stays (venue_id, guest_id, room_id, visit_number, checked_in_at,
                              checked_out_at, expected_checkout, created_by)
    select v.id, g.id, r.id, p.visit,
           now() - make_interval(days => p.ago),
           now() - make_interval(days => p.ago - p.nights),
           (today - (p.ago - p.nights)),
           desk
    from (values
      ('+2348035550801', 1, 90, 2, case when hotel then '104' else '5' end),
      ('+2348035550801', 2, 45, 3, case when hotel then '105' else '6' end),
      ('+2348035550803', 1, 120, 2, case when hotel then '106' else '7' end),
      ('+2348035550803', 2, 60, 1, case when hotel then '204' else '8' end),
      ('+2348035550803', 3, 20, 2, case when hotel then '205' else '5' end),
      ('+2348035550806', 1, 75, 4, case when hotel then '206' else '6' end),
      ('+2348035550806', 2, 30, 2, case when hotel then '104' else '7' end),
      ('+2348035550807', 1, 14, 3, case when hotel then '105' else '8' end),
      ('+2348035550809', 1, 9, 2, case when hotel then '106' else '5' end),
      ('+2348035550810', 1, 5, 1, case when hotel then '204' else '6' end)
    ) as p(phone, visit, ago, nights, room)
    join public.guests g on g.venue_id = v.id and g.phone = p.phone
    join public.rooms r on r.venue_id = v.id and r.number = p.room and r.archived_at is null;

    -- ===== 7. Guests in house now (hotels only) ================================
    if hotel then
      insert into public.stays (venue_id, guest_id, room_id, visit_number, checked_in_at,
                                expected_checkout, created_by)
      select v.id, g.id, r.id,
             1 + (select count(*) from public.stays s where s.guest_id = g.id),
             now() - make_interval(days => i.came, hours => 3),
             today + i.leaves,
             desk
      from (values
        ('+2348035550801', '101', 2, 1), ('+2348035550802', '102', 1, 2),
        ('+2348035550803', '201', 3, 0), ('+2348035550804', '103', 0, 3),
        ('+2348035550805', '202', 1, 1), ('+2348035550806', '203', 2, 2)
      ) as i(phone, room, came, leaves)
      join public.guests g on g.venue_id = v.id and g.phone = i.phone
      join public.rooms r on r.venue_id = v.id and r.number = i.room and r.archived_at is null
      where not exists (select 1 from public.stays o
                        where o.room_id = r.id and o.checked_out_at is null);

      -- Part payments on the room, so the bills show money paid and money owed.
      insert into public.payments (venue_id, stay_id, amount_minor, method, purpose, taken_by, taken_at)
      select v.id, s.id, p.amount, p.method, 'room', desk, s.checked_in_at + interval '20 minutes'
      from (values
        ('+2348035550801', 4500000, 'transfer'), ('+2348035550802', 6500000, 'pos'),
        ('+2348035550803', 12000000, 'transfer'), ('+2348035550805', 5000000, 'cash')
      ) as p(phone, amount, method)
      join public.guests g on g.venue_id = v.id and g.phone = p.phone
      join public.stays s on s.guest_id = g.id and s.checked_out_at is null;

      -- Extras on the bill from the kitchen, the bar and the laundry.
      insert into public.stay_charges (venue_id, stay_id, what, area, amount_minor, added_by, added_at)
      select v.id, s.id, c.what, c.area, c.amount, c.who::uuid, now() - interval '5 hours'
      from (values
        ('+2348035550801', 'Jollof rice and chicken', 'kitchen', 850000, '00000000-0000-0000-0000-0000000ade03'),
        ('+2348035550801', 'Chapman', 'bar', 300000, '00000000-0000-0000-0000-0000000ade04'),
        ('+2348035550803', 'Pepper soup', 'kitchen', 650000, '00000000-0000-0000-0000-0000000ade03'),
        ('+2348035550803', 'Wash and iron, 5 pieces', 'laundry', 500000, '00000000-0000-0000-0000-0000000ade05'),
        ('+2348035550806', 'Club sandwich', 'kitchen', 550000, '00000000-0000-0000-0000-0000000ade03')
      ) as c(phone, what, area, amount, who)
      join public.guests g on g.venue_id = v.id and g.phone = c.phone
      join public.stays s on s.guest_id = g.id and s.checked_out_at is null;

      -- Bookings to come, in rooms with nobody in them.
      insert into public.bookings (venue_id, room_id, guest_name, guest_phone, arrives_on,
                                   leaves_on, source, created_by)
      select v.id, r.id, b.name, b.phone, today + b.arrives, today + b.arrives + b.nights,
             b.source, desk
      from (values
        ('Oluwaseun Adeyemi', '+2348035550811', '104', 0, 2, 'front_desk'),
        ('Halima Bello',      '+2348035550812', '105', 1, 3, 'website'),
        ('Kelechi Obi',       '+2348035550813', '205', 3, 1, 'front_desk'),
        ('Ruth Etim',         '+2348035550814', '206', 6, 4, 'website')
      ) as b(name, phone, room, arrives, nights, source)
      join public.rooms r on r.venue_id = v.id and r.number = b.room and r.archived_at is null;

      -- Concierge requests from the TVs: three waiting, one done.
      insert into public.concierge_requests (venue_id, room_id, stay_id, kind, choice, asked_at,
                                             done_at, done_by)
      select v.id, s.room_id, s.id, q.kind, q.choice, now() - make_interval(mins => q.ago),
             case when q.done then now() - make_interval(mins => q.ago - 10) end,
             case when q.done then '00000000-0000-0000-0000-0000000ade05'::uuid end
      from (values
        ('+2348035550801', 'towels', null, 12, false),
        ('+2348035550803', 'room_service', null, 25, false),
        ('+2348035550805', 'wake_up', '06:30', 40, false),
        ('+2348035550802', 'pillows', null, 95, true)
      ) as q(phone, kind, choice, ago, done)
      join public.guests g on g.venue_id = v.id and g.phone = q.phone
      join public.stays s on s.guest_id = g.id and s.checked_out_at is null;
    end if;

    -- ===== 8. Visit counts, last visit and the Gold List ======================
    update public.guests g
    set visit_count = c.n,
        last_stay_at = c.last,
        gold_since = case when c.n >= 3 then coalesce(g.gold_since, c.last) else g.gold_since end
    from (select guest_id, count(*)::int as n, max(checked_in_at) as last
          from public.stays where venue_id = v.id group by guest_id) as c
    where g.id = c.guest_id and g.venue_id = v.id
      and g.phone like '+23480355508%';

    -- ===== 9. Private Opinions, one per past visit ============================
    insert into public.opinions (venue_id, room_id, stay_id, mood, note, created_at)
    select v.id, s.room_id, s.id, o.mood, o.note, s.checked_out_at + interval '2 hours'
    from (values
      ('+2348035550801', 1, 5, 'Lovely stay. The front desk remembered my name.'),
      ('+2348035550803', 3, 4, 'Room was clean. Breakfast could be hotter.'),
      ('+2348035550806', 2, 2, 'The air conditioner was noisy all night.'),
      ('+2348035550807', 1, 5, null),
      ('+2348035550809', 1, 3, 'Fine, but the WiFi kept dropping.'),
      ('+2348035550810', 1, 4, 'Good food. I will come back.')
    ) as o(phone, visit, mood, note)
    join public.guests g on g.venue_id = v.id and g.phone = o.phone
    join public.stays s on s.guest_id = g.id and s.visit_number = o.visit
                       and s.checked_out_at is not null
    on conflict do nothing;

    -- ===== 10. The menu ========================================================
    insert into public.dishes (venue_id, section, name, price_minor, note, sold_out, sort_order)
    select v.id, d.section, d.name, d.price, d.note, d.sold_out, d.n
    from (values
      ('Breakfast', 'English breakfast', 750000, 'Eggs, sausage, beans, toast', false, 1),
      ('Breakfast', 'Yam and egg sauce', 550000, null, false, 2),
      ('Mains', 'Jollof rice and chicken', 850000, 'Party style, with plantain', false, 3),
      ('Mains', 'Pounded yam and egusi', 950000, 'With goat meat', false, 4),
      ('Mains', 'Grilled tilapia', 1400000, 'With chips or yam', false, 5),
      ('Mains', 'Club sandwich', 550000, null, false, 6),
      ('Soups', 'Goat meat pepper soup', 650000, null, false, 7),
      ('Drinks', 'Chapman', 300000, null, false, 8),
      ('Drinks', 'Fresh orange juice', 250000, null, true, 9),
      ('Drinks', 'Palm wine', 200000, null, false, 10)
    ) as d(section, name, price, note, sold_out, n);

    done := done + 1;
  end loop;
  raise notice 'Demo data added to % venue(s).', done;
end
$$;

-- ===== 11. A full kitchen and a full bar, at every testing hotel ===============
-- Anthony, 2026-12-23: more samples, and the bar with its own, never under
-- the kitchen. This part also fills hotels that got the demo data before it
-- was written, so it stands apart from "once only": each dish is added only
-- where the hotel has none of that name, on the menu or taken off it.
do $$
declare
  v record;
begin
  for v in select * from public.venues
           where kind = 'hotel'
             and exists (select 1 from public.guests g
                         where g.venue_id = venues.id and g.phone = '+2348035550801')
           order by created_at loop
    -- The first demo drinks went to the kitchen by mistake.
    update public.dishes
    set department = 'bar'
    where venue_id = v.id and department = 'kitchen' and section = 'Drinks'
      and name in ('Chapman', 'Fresh orange juice', 'Palm wine');

    insert into public.dishes (venue_id, department, section, name, price_minor, note, sort_order)
    select v.id, d.department, d.section, d.name, d.price, d.note, d.n
    from (values
      ('kitchen', 'Breakfast', 'Akara and pap', 300000, 'Hot from the pan', 21),
      ('kitchen', 'Breakfast', 'Pancakes and honey', 450000, null, 22),
      ('kitchen', 'Breakfast', 'Fried plantain and eggs', 450000, null, 23),
      ('kitchen', 'Breakfast', 'Oats and fresh fruit', 350000, null, 24),
      ('kitchen', 'Breakfast', 'Moi moi and custard', 400000, null, 25),
      ('kitchen', 'Starters', 'Beef suya', 600000, 'With onions and yaji', 26),
      ('kitchen', 'Starters', 'Spring rolls and samosa', 400000, 'Six pieces', 27),
      ('kitchen', 'Starters', 'Peppered snails', 900000, null, 28),
      ('kitchen', 'Starters', 'Chicken wings', 650000, 'Peppered or barbecue', 29),
      ('kitchen', 'Starters', 'Garden salad', 400000, null, 30),
      ('kitchen', 'Mains', 'Fried rice and turkey', 950000, null, 31),
      ('kitchen', 'Mains', 'Ofada rice and ayamase', 850000, 'With assorted meat', 32),
      ('kitchen', 'Mains', 'Amala and ewedu', 750000, 'With gbegiri and beef', 33),
      ('kitchen', 'Mains', 'Spaghetti bolognese', 800000, null, 34),
      ('kitchen', 'Mains', 'Beef burger and chips', 850000, null, 35),
      ('kitchen', 'Mains', 'Grilled chicken and chips', 900000, null, 36),
      ('kitchen', 'Mains', 'Yam porridge', 600000, null, 37),
      ('kitchen', 'Mains', 'Seafood okra and eba', 1200000, null, 38),
      ('kitchen', 'Mains', 'Vegetable stir fry and rice', 700000, 'No meat', 39),
      ('kitchen', 'Soups', 'Catfish pepper soup', 800000, null, 40),
      ('kitchen', 'Soups', 'Chicken pepper soup', 650000, null, 41),
      ('kitchen', 'Soups', 'Banga soup and starch', 950000, null, 42),
      ('kitchen', 'Desserts', 'Fresh fruit platter', 400000, null, 43),
      ('kitchen', 'Desserts', 'Chocolate cake', 350000, 'One slice', 44),
      ('kitchen', 'Desserts', 'Ice cream', 300000, 'Vanilla, chocolate or strawberry', 45),
      ('bar', 'Soft drinks', 'Bottled water', 50000, '75cl', 46),
      ('bar', 'Soft drinks', 'Coca-Cola', 80000, null, 47),
      ('bar', 'Soft drinks', 'Malt drink', 100000, null, 48),
      ('bar', 'Soft drinks', 'Tonic water', 100000, null, 49),
      ('bar', 'Juices and mocktails', 'Zobo', 150000, 'Chilled', 50),
      ('bar', 'Juices and mocktails', 'Watermelon juice', 250000, null, 51),
      ('bar', 'Juices and mocktails', 'Pineapple and ginger', 250000, null, 52),
      ('bar', 'Juices and mocktails', 'Virgin mojito', 350000, null, 53),
      ('bar', 'Hot drinks', 'Tea', 150000, 'With milk or lemon', 54),
      ('bar', 'Hot drinks', 'Coffee', 200000, null, 55),
      ('bar', 'Hot drinks', 'Hot chocolate', 250000, null, 56),
      ('bar', 'Beer and cider', 'Lager beer', 200000, '60cl', 57),
      ('bar', 'Beer and cider', 'Stout', 250000, '60cl', 58),
      ('bar', 'Beer and cider', 'Apple cider', 250000, null, 59),
      ('bar', 'Wine', 'Red wine, glass', 500000, null, 60),
      ('bar', 'Wine', 'White wine, glass', 500000, null, 61),
      ('bar', 'Wine', 'Red wine, bottle', 2500000, null, 62),
      ('bar', 'Wine', 'Sparkling wine, bottle', 4000000, null, 63),
      ('bar', 'Spirits and cocktails', 'Whisky, single', 400000, null, 64),
      ('bar', 'Spirits and cocktails', 'Gin and tonic', 450000, null, 65),
      ('bar', 'Spirits and cocktails', 'Long Island iced tea', 700000, null, 66),
      ('bar', 'Spirits and cocktails', 'Brandy, single', 450000, null, 67)
    ) as d(department, section, name, price, note, n)
    where not exists (select 1 from public.dishes o
                      where o.venue_id = v.id and lower(o.name) = lower(d.name));

    -- The demo guest's order holds what they ordered, as a real one does.
    update public.concierge_requests q
    set items = (select jsonb_agg(jsonb_build_object('dish', d.id, 'qty', w.qty, 'name', d.name)
                                  order by w.n)
                 from (values ('English breakfast', 2, 1), ('Akara and pap', 1, 2)) as w(name, qty, n)
                 join public.dishes d on d.venue_id = v.id and d.name = w.name
                                     and d.department = 'kitchen' and d.archived_at is null)
    from public.stays s join public.guests g on g.id = s.guest_id
    where q.stay_id = s.id and q.venue_id = v.id and g.phone = '+2348035550803'
      and q.kind = 'room_service' and q.items is null and q.done_at is null;
  end loop;
end
$$;

-- What each venue now holds, for the run's log. Counts only, never names.
select v.kind,
       (select count(*) from public.rooms r where r.venue_id = v.id and r.archived_at is null) as rooms,
       (select count(*) from public.guests g where g.venue_id = v.id) as guests,
       (select count(*) from public.stays s where s.venue_id = v.id and s.checked_out_at is null) as in_house,
       (select count(*) from public.bookings b where b.venue_id = v.id and b.status = 'booked') as bookings,
       (select count(*) from public.opinions o where o.venue_id = v.id) as opinions,
       (select count(*) from public.dishes d where d.venue_id = v.id and d.department = 'kitchen') as dishes,
       (select count(*) from public.dishes d where d.venue_id = v.id and d.department = 'bar') as drinks
from public.venues v
order by v.created_at;
