# Presale Prototype

An interactive, coded prototype of a ticket presale — waiting room, queue, seat
selection and checkout — built for usability testing. Everything is simulated:
no account, no real tickets, no payment details.

**Research question:** How might we redesign a high-pressure ticket presale so
users feel more informed, less overwhelmed, and more confident while completing
time-sensitive tasks?

## Running it

```bash
npm install
npm run dev
```

Open the URL printed in the terminal. Use a browser window at least 1280×800;
every stage is sized to fit the window without page scrolling.

## Running a session

| | |
|---|---|
| Moderator controls | `Ctrl + Shift + D` (or load with `?researcher=1`) |
| Reset between participants | Moderator panel → *Reset session*, or *Start Over* at the end |

The moderator panel changes speed live, pauses, skips or jumps between stages,
and resets everything — clock, preferences, alerts, the seat map — so every
participant starts identically.

## The flow

**Waiting room on arrival.** There is no lobby: the session opens straight in
the waiting room with the countdown to the queue (1:00) running, and the sale
tips pop up over it.

**Below the card.** The waiting room and queue scroll, like the live
page, down to a *Seat Map* panel, an FAQ panel (*See FAQ* opens What to
Expect) and the footer. Before the queue the map is a static grey venue plan.
In the queue it is the real map, labelled *View Mode Only* — zoom to individual seats,
nothing selectable — showing the sale live: seats going into carts and selling
as the people ahead buy, ending exactly on the map seat selection opens with.
Once the card scrolls out of view a white bar drops in at the top with the
concert, time left and ticket odds (or the countdown), the queue ID, and a
button back to the top.

**Presale checklist.** Left of the card in the waiting room, plain
text with no panel: *Logged In*, *Artist Presale Registered* and *Payment Method Ready \*4545*. All
are shown already ticked, since the prototype has no sign-in, presale registration or payment setup,
with a muted line saying you're all set. Items and card digits are in `checklist` and `account`
in the config.

**Waiting room and queue.** The card matches the reference screenshots.  On arrival
in the waiting room a pop-up overlays the page with six of the sale tips from the
live presale, three at a time (arrows and dots to page through, X to exit), with the
countdown shown above it. The card's `?` opens *What to Expect*, the live
page's three-step explainer of the waiting room, queue and seat picking. A panel to the left lets the
participant set ticket preferences — quantity, sort, price range, seat level,
ADA — and turn on sound alerts so they can step away. Alerts beep when the queue
opens, ten seconds before it ends, and when seats open, and mark the tab title.

**Queue simulation.** Individual people reach the front and buy 0–4 tickets
(mostly pairs, with a mid-line stretch of bigger orders). The sale is tight:
the people ahead buy most of the inventory, and "tickets remaining" ends at
exactly the number of seats on the map. The card shows time left and, to its
right, **Your Ticket Odds** in steps of 5%; hovering the caption shows tickets
remaining and people ahead. The chance and "time left" are estimates from the same
recent stretch of the line (order sizes and time per person), smoothed and
rate-limited so they drift rather than jump. The chance dips while big orders
come through and recovers as the front nears, and the clock runs a little
slow or fast but never leaps. Both converge on the truth at the hand-off.

**Seat selection.** Modelled on the Ticketmaster shop: event bar, filter pills,
the MetLife Stadium map (end stage with the Front Porch and runway, GA and
floor sections 1–16, then the 100s, 200s and 300s, numbered as on the venue
chart; sections behind the stage are off sale), and the results panel.
Sections are blue in three price shades,
grey when unavailable. Clicking a section zooms the same map in and draws every
seat in place, with a mini-map in the corner. Preferences filter the results
list only; the map always shows every seat. Each listing carries a colour-coded
seat rating. Prices include fees and taxes everywhere.

**Live market.** While the participant browses, other buyers add seats to carts
(striped), buy them (grey) and release them. If the participant's pick is taken,
they are moved to the closest equivalent that still matches their preferences,
and told so. A corner estimate shows roughly how long until the sale sells out.

**Selling out.** The ~1,000 seats left when the participant arrives sell out
in about 2½ minutes. Before seats open, the preferences panel's *Tickets
Available* follows the queue's real ticket total (76,615 at the start of the
queue), scaled to the share of open seats that match the preferences, and
lands on the shop's own count at the hand-off. An amber *Almost Sold Out* banner appears at 40
seats, and a red *Sold Out* overlay covers the page when the last one goes. Both appear on the
map and at checkout, beep and mark the tab title if alerts are on, and tell a
participant with seats held that those seats are still theirs. The moderator
panel's *Sell out now* triggers it on demand.

**Checkout and holds.** Adding to cart holds the seats and starts the checkout
clock. *Change Seats* goes back to the map with the seats still held and the
clock still running — the participant can reconsider without risking what they
have, and only gives the held seats up by swapping to something they prefer.
The sell-out estimate is hidden while seats are held.

## Changing things

Everything tunable lives in `config/prototypeConfig.ts`: stage durations,
queue size and purchase mix, estimate behaviour, checkout hold length, sold and
held shares, the live market's pace, fee and tax rates, price-slider bounds,
event copy, and the three tips. All randomness is seeded, so sessions are
reproducible.

## Structure

```
config/prototypeConfig.ts      all timing, content and simulation knobs
lib/usePresaleMachine.ts       stage clock (waiting → queue → seats)
lib/queueModel.ts              queue schedule, purchases, time estimate
lib/seatMapModel.ts            arena geometry, seats, listings, market, totals
lib/preferences.ts             preference filtering
lib/useCountdown.ts            checkout hold clock
lib/alerts.ts                  synthesised sound alerts, tab-title flag
components/stages/             one view per stage
components/tickets/            map, listings, rating badge, legend, thumbnail
components/                    shell, card, tips overlay, filters, panels
styles/globals.css             one stylesheet, tokens at the top
```
