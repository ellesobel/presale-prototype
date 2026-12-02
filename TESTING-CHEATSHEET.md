# Usability sessions — cheat sheet

**Run it:** `npm run dev`, then open two windows of the **same browser** (not incognito), side by side or on two screens:
`http://localhost:3000/admin` (you) and `http://localhost:3000/participant` (participant, full screen).
`http://localhost:3000/` is the normal prototype; nothing here changes it.

## Running a session

1. Press **Start 1. Filters**, **2. Seat taken** or **3. Change**. The participant window jumps to that task's scenario with a fresh, identical site. Press the same button again to restart it.
2. The participant reads the scenario and presses **Start** (the clock starts here), then **I'm done**. **Show scenario** in their bottom bar re-opens the text.

Ask the Single Ease Question and the stress rating out loud after each task (they aren't in the app).

The admin page is deliberately just the start buttons. Scenario text, Sam's message and each task's behaviour are set in code, in `lib/harness.ts` (`DEFAULT_HARNESS`). Events are still logged in the background, but there is no export button any more.

## The three tasks

| Task | Flow | What it tests | Setup |
|---|---|---|---|
| 1. Filters | 1-min waiting room → 30 s queue → seats | Finding two seats together under constraints ($150, 100s); noticing the checklist | Filters work normally; fees included |
| 2. Seat taken | 30 s queue → seats | Buying three tickets ($300, close to the stage) when the seats being viewed are taken | Seats taken 20 s after a pick; inline banner; auto-move to similar seats |
| 3. Change & checkout | 30 s queue → seats | Changing seats from checkout when Sam texts that they broke their leg and need ADA seats | Text on first reaching checkout; change from checkout. Until the text, wheelchair spaces look like ordinary seats, and any picked become ordinary (logged as `adaConcealed`) |

Task 4 (the long queue) has been retired: it no longer appears on the admin page.

## Built-in behaviour worth knowing

- **Checkout:** a small "Seats held" timer sits in the card's corner. "Change seats" is a small link with "Your seats stay held while you look" under it.
- **Almost sold out:** shown as a note only when they hover or focus "Change seats".
- **Sold out:** the link is greyed out with "Sold out — no other seats to switch to".
- **Wheelchair spaces:** about 60% are still open when seats open, and other buyers don't take them. This keeps Task 3 possible. "Sold out" refers to general seating.
- **Selling out:** about 1,000 seats are left when the participant reaches seat selection, and they sell out in about 2⅓ minutes.
- **Ticket counts:** the preferences panel shows rough bands ("50k+ tickets left") rather than an exact, fast-moving count.
- **Ticket odds and quantity:** the odds levels are quoted for 2 tickets. Changing the quantity in Preferences moves the odds: 1 ticket reads higher, 3–4 lower (e.g. 90% / 85% / 80% / 75% for 1–4 at the start of a normal queue).
- **Picking seats:** clicking a seat picks a group of the chosen quantity: the seats beside it in the row, then the nearest free seats (the row behind before the row in front, then a neighbouring section). Logged as `seat_group_pick`, with whether the group ended up together.
- **Filters tooltip:** on arrival in the waiting room (after the tips close), a "Set your filters now" tooltip points at the preferences panel. It goes away when they open the panel or click "Got it"; which one is logged as `filter_hint_done`.

## What's logged (and exported)

`task_start`, `task_end` (finished / abandoned / gave_up), `screen`, `checklist_open` / `_close`, `filter_change` (what changed and any filters reset), `seat_select` / `_deselect`, `add_to_cart`, `swap`, `change_seats`, `remove_from_cart`, `seat_taken`, `recovery_auto_move` / `recovery_select`, `notice_dismissed`, `interruption_shown` / `_dismissed`, `checkout_step`, `error`, `checkout_complete` (seats, total, `ada`), `hold_expired`, `gave_up`, `estimate_jump`, `sold_out_while_waiting`, plus your `note`s and `override`s.

**Summary** per run (top of the CSV, `summary` in the JSON): time on task, outcome, seconds before giving up (task 4), filter changes, seat changes, errors.
