<!-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved. -->
# Inventory: the search and the plan

Asked for by Anthony, 2026-12-14 (OPEN 36) and 2026-12-29: "do your research
for the best name and the best decisions to make. I need to see samples of the
platforms you searched." **His yes: 2026-12-30.** Built: the look
of the bar's screen and Receive stock (`web/app/(staff)/(app)/inventory/`), and
the database (2026-12-31: `20261231150000_stock`, `160000_stock_moves`,
`170000_stock_sales`, test 053). On the feature branch only. The Count screen
(2026-12-31, `CountPanel.tsx`, shown to Anthony, his word awaited): boxes start
empty, gaps are shown before saving, a drink sold meanwhile is counted again.
An unfinished count is a draft on that device for 24 hours, for that person only
(his words, 2026-12-31: refresh or close, "nothing is lost").
Left for stage 1: the Waste window, giving out in the store, Received at the bar, which
stock a drink on the menu comes from, admin's view of the gaps, the front desk's bill
form sending the dish it picked, and walk-in sales.

## 1. Who was studied (pages opened 2026-12-29)

What a company says on its own pages. None was used from the inside.

| Platform | What it does with stock | Page |
|---|---|---|
| Pegasus (Nigeria) | Main store, kitchen, bar. A bottle sold drops the stock by one. The bar asks, the store issues, the bar confirms; anything short is recorded | https://pegasus.ng/features/ |
| CraneSoft (Nigeria) | A store for each outlet, with transfers and requisitions; sales take stock off | https://cranesoftapp.com/ |
| InkeepX (Nigeria) | Bar and kitchen inventory from N10,000 a month; works offline | https://inkeepx.com/hotel-pos-software-nigeria |
| Biodux (Nigeria) | Stores tied to bar and kitchen: "buys by the bottle and sells by the shot" | https://bioduxhq.com/ |
| Oracle Hospitality | One place asks; the other approves, changes or deletes; stock moves only when the asker accepts | https://docs.oracle.com/en/industries/food-beverage/back-office/20.1/invug/c_requests_issue_request_and_transfer_process.htm |
| Kitchen CUT | Requisition, then Confirm Items, with the numbers adjustable | https://support.kitchencut.com/how-to-transfer-stock-requisitions |
| WISK | Ask, accept or reject, prepare, send, receive; hotels share one item list | https://help.wisk.ai/en/articles/5735102-venue-transfer-requests |
| Toast (xtraCHEF) | Count lists with a par level, and what is needed worked out from it | https://support.toasttab.com/en/article/xtraCHEF-Inventory-Counts |
| MarketMan | Counting on a phone; part counts ("just the bar") | https://www.marketman.com/platform/restaurant-inventory-management-software |
| Lightspeed | Sales take stock off; waste has a reason, and floor staff can record it | https://o-series-support.lightspeedhq.com/hc/en-us/articles/201521214-Tracking-Wastage |
| Cloudbeds | In stock and a reorder number on each item; can stop selling at 0 | https://myfrontdesk.cloudbeds.com/hc/en-us/articles/115000440394 |
| Loyverse | Low stock alerts, transfers, reasons, counts, history | https://loyverse.com/advanced-inventory |
| Zoho Inventory | Material request, confirmed, then issued in full or in part | https://www.zoho.com/en-ng/inventory/help/material-request/material-request.md |

Also read: a hotel bar's written procedure (the usual level, less what is
there, is what to ask for:
https://setupmyhotel.com/hotel-sop-standard-operating-procedures/food-and-beverage-service-sop/sop-bar-lounge-store-requisition-and-inventory)
and our pharmacy app's stock code (receive, count with a reason, a record
nobody can edit). Adaco's page was read but would not open for a picture.

## 2. What they agree on

1. The word is **Inventory**, in nearly every menu.
2. The store and each department hold their own stock.
3. Three taps by two people: ask, give, received. Both are named.
4. A usual level for each item (par), and the system works out what to give.
   This is Anthony's own rule of 2026-12-14: 500 out, 450 sold, give 450.
5. A sale takes the stock off by itself.
6. A count finds the gap, and waste needs a reason.

## 3. The name

**Inventory** on the button and to clients. Buttons in plain words: Receive
stock, Restock, Count, Waste. "Par level" is shown as "Usual level", and
"requisition" as "Restock". His first name for it was Inventory Tracker; the
shorter word fits the bar along the bottom and is the one the others use.

## 4. What our own app changes

Every order in Amara Guest belongs to a hotel guest in house
(`stay_charges.stay_id` is required). A drink sold to somebody who is not
staying is recorded nowhere, and a restaurant takes no orders in the app. So
sales alone cannot give the true number at a bar. Sales to walk-ins come first
(`PAIRING-SALES-SETUP.md` section 2, Anthony, 2026-12-30), then stock can come
off by itself for every sale.

## 5. The plan

**Stage 1, the bar and the main store.**

1. **Items.** The bar's menu is already there: tick what to track, say how many
   are in a crate (asked once), and for spirits how many shots in a bottle.
2. **Receive stock.** The storekeeper: item, crates or bottles, check, Confirm.
3. **Restock.** The bar opens a list already filled: usual level less what is
   there. The storekeeper gives all or part. The bar taps Received, with the
   number that arrived. Short is recorded, with both names.
4. **Sold.** Every sale comes off by itself, to a guest in house or a walk-in.
5. **Count and Waste.** The bar counts; waste has a reason. Admin sees what
   should be there, what is there, and the gap.
6. **Home.** Restock and Count take the repeated buttons of the bar and the
   storekeeper: still 4 big buttons. Admin sees every place from any phone.

**Stage 2, the kitchen.** Given, **sold**, wasted, what should be left, and what
was counted. Sold and wasted are two different lines (Anthony, 2026-12-30: "it
didn't show me what was sold"). Given 50 pieces of chicken, sold 40, wasted 2:
8 should be left; count 6, and the gap is 2. This works for what is counted in
pieces, one to a plate. Rice and oil have no sold line until there are recipes. **Stage 3, housekeeping:** soap, water and tissue, given out and not
sold. Linen is left out, because it comes back.

**Not now:** suppliers and purchase orders, cost prices, recipes, scanning,
selling to stop by itself at 0, expiry dates except where a hotel asks.

## 5A. Bottles, shots, glasses and plates (Anthony, 2026-12-30)

His words: the system asks "how many glass make one bottle", as the pharmacy
app asks how many are in a card, and "can still suggest". Food is "very
nuanced": count that a plate was sold, and estimate the plates in a bag.

**What the others do (pages opened 2026-12-30)**

- Loyverse: one stock for the liquid; each shot or glass sold takes its size off
  it. https://help.loyverse.com/help/how-sell-liquids
- Odoo bar add on: the bottle's size in ml, and shots linked to it; "2 Bottles +
  350ml". https://apps.odoo.com/apps/modules/19.0/cb_bar_liquor_inventory
- Square: one item sold as a bottle, a glass or a serving. A landlord there: 700
  ml is about 23 shots of 30 ml, and 750 ml of wine is 5 glasses of 150 ml.
  https://community.squareup.com/online-store-6/bar-inventory-129641
- UK law: spirits in 25 or 35 ml, wine in 125 or 175 ml.
  https://www.gov.uk/weights-measures-and-packaging-the-law/specified-quantities
- Food: Toast and Restaurant365 use a recipe and a yield (what is left after
  cooking). https://support.toasttab.com/en/article/xtraCHEF-Recipe-Yield-and-Usable-Yield
- Rice, Nigeria: one guide says a 50 kg bag feeds 150 (rice alone) or 300 (with
  sides), another says 500. https://naijatipsland.com/cost-of-jollof-rice-for-party/
  https://www.addme.ng/blogs/news/how-much-rice-per-person-a-party-guide-for-nigerian-events-cups-mudu-and-bags

Not found: the size of a shot in Nigerian bars. Ask the first hotel.

**Drinks (screen built, stage 1).** A new spirit or wine asks the size on the
label and the shot or glass, and suggests how many one bottle gives. The person
can change it. Asked once. Sold by the bottle, the shot or both, from one stock:
a bottle sold takes all its shots.

**Food (stage 2, not built).** No standard number is safe, as the rice shows. So
the kitchen says how many plates it expects from one bag, each plate sold counts
down, and when the bag is finished the kitchen taps Finished. The app then knows
the true number (plates sold from that bag) and offers it for the next one. A bag
that gives far more or far fewer plates than usual is shown for review. Pieces
(chicken, fish, eggs) are counted exactly.

**It learns (Anthony, 2026-12-31: "your suggestion is the best").** Food is
always a rough estimate, and so are poured drinks. The first 2 to 3 bags teach
the app what is usual, and it stays quiet while it learns. After that a big jump
up or a big drop down is noted, and somebody reviews what happened. A small
difference is normal and says nothing. The same goes for other foods. For shots
and glasses, it is the difference growing over time that means an error.

## 6. Rules for the build

- No number changes without a line saying who, when, what it was and why.
  Nobody edits or deletes a line.
- Checked in the database: whose job it is, one save at a time, the same save
  twice refused, and a save refused if the number moved since it was read.
- One venue never sees another's. Staff who do not handle stock do not see it.
- Shown to him one screen first, then built.

## Weak or no network (2026-12-31)

- A save is written on the device first, then sent. With no network it waits,
  and goes in by itself, oldest first. The database does each one once.
- The stock on the screen already has what waits in it.
- A count that waited is judged against the stock at the time it was made. If
  something moved while they were counting, it comes back as a draft: Count again.
- After 7 days a waiting save is refused, and the person is told.
- Two phones both without a network can disagree. The next count puts it right.
- New saves (Waste, giving out, Received) use `saveOrWait` from the start.
