# The hotel's Home screen (Anthony, 2026-12-18)

**Changed since (2026-12-27):** the numbers are four raised cards at the top of
the Arrivals panel, and all of it shows without scrolling (REVIEW section 12), the greeting is a slim band under the top bar and changes by how
long somebody was away (REVIEW-2026-12-23.md, step 3). What follows is the
first plan.

Recorded from Anthony's words for next week's work. Built on testing
2026-12-19 (OPEN 66); how it was built is at the end.

## The order, top to bottom

1. **The greeting**, personal (below).
2. **The 4 quick buttons**, as they are.
3. **The numbers**, exactly below the quick buttons (guests in house, rooms
   free and the rest), because they matter most.
4. **A chart**: how the hotel is doing, by day, week, month or year. A
   high quality area chart (volume over time), like Rhema's, showing the
   people who came today, this week, this month and this year, as a trend.
   - It is also the data the AI will read to analyse the hotel later.
   - Until the AI exists, a short note sits beneath the chart, written by
     code, that reads as if an analyst wrote it ("Up 12 per cent on last
     week, busiest on Friday"). It must be true to the numbers.
5. **Requests for you**, below the chart.
6. **In house**: three guests at most, with See all opening its own
   screen. Anthony's first words were that in house need not be on Home
   at all because it has a quick button; he then gave the three guest
   limit and See all. To settle next week: three and See all, or none.

**Off the Home screen:** the Gold List. It has its own quick button, and
Gold List guests are not the people in the hotel now.

## Requests for you: seen even when not looked for

- A line at the top: "You have 3 requests waiting for your action."
- A **banner** that opens when requests are waiting, and sits above any
  other banner, because it needs action now.
- The notification bell carries them as well.

## The greeting is personal

- Calls the person who signed in by name: "Good morning, Amarachi".
- Changes with the hour, and varies each time they sign in: "Welcome back",
  "Nice to see you today", "Nice to meet you" for a first sign in.
- Working at night: a friendly night line, such as "Night owl, Amarachi".
- It must feel personal, never repeated word for word twice running.

## Rules that apply

Rhema's Home chart is the model to study first (rule 3A). Skills beauty,
ux and align; screenshots looked at; every button clicked.

## As built (2026-12-19)

- **Greeting**: `shared/src/staff-greeting.ts`, by first name from the team
  list (`venue_members.full_name`). Kept for the tab, changed at the next
  sign in or part of the day; the last words stay on the device so they
  are never repeated. No name: the line without one.
- **Arrivals chart**: the database counts (`guest_arrivals`, migration
  `20261219090000_arrivals.sql`, test 039), on the venue's own clock: today
  by hour, 7 and 30 days by day, 12 months by month, each with the period
  before as a dashed line. Drawn at the card's real width with a smooth
  line that never dips below nought (`shared/src/curve.ts`); touch, hover
  or the arrow keys read one slot. The note is `shared/src/trend.ts`: a
  per cent only when the period before had 10 or more, a busiest slot only
  when one stands alone, today set against yesterday by the same hour.
- **Requests**: one ask every 15 seconds feeds the bell (every screen), the
  banner (Home only, above every other banner), Requests for you and the
  chime (`web/lib/requests/waiting.tsx`).
- **In house**: three guests and See all (`home/InHouse.tsx`). The Gold
  List card is gone; its quick button stays.
