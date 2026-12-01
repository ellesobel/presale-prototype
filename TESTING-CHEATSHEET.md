# Usability sessions — cheat sheet

**Run it:** `npm run dev`, then open two windows of the **same browser** (not incognito), side by side or on two screens:
`http://localhost:3000/admin` (you) and `http://localhost:3000/participant` (participant, full screen).
`http://localhost:3000/` is the normal prototype; nothing here changes it.

## Running a session

1. Type the **Participant ID** (e.g. P1).
2. Press **Start 1. Filters**, **2. Seat taken**, **3. Change** or **4. Long queue**. The participant window jumps to that task's scenario with a fresh, identical site.
3. The participant reads the scenario and presses **Start** (the clock starts here), then **I'm done**. In Task 4 the button is **Leave the queue**. **Show scenario** in their bottom bar re-opens the text.
4. Type notes as you watch; **Enter** logs them with a timestamp.
5. Press **Export JSON** / **Export CSV** after each task. Every run is kept under **All sessions on this laptop**.

Ask the Single Ease Question and the stress rating out loud after each task (they aren't in the app).

| Button | What it does |
|---|---|
| Reset this task | Same participant and task, fresh site, back to the scenario screen (new log). |
| End task (abandoned) | Ends the task now and logs it as *abandoned*. |
| Take a seat now (task 2) | Another buyer takes the seats being viewed. If none are selected, it fires 1.5 s after the next pick. |
| End hold early (tasks 2, 3) | The cart's hold runs out now: seats released, "hold expired" screen. |
| Send friend's message (task 3) | Sam's text appears immediately. |
| Trigger checkout error (task 3) | The next Place Order fails once with a payment-verification error. |

## The four tasks

| Task | Flow | What it tests | Default setup |
|---|---|---|---|
| 1. Filters | 1-min waiting room → 30 s queue → seats | Finding seats under constraints ($150, 100s); noticing the checklist | Filters work normally; fees included |
| 2. Seat taken | 30 s queue → seats | Losing the seats you're viewing | Seats taken 20 s after a pick; inline banner; auto-move |
| 3. Change & checkout | 30 s queue → seats | Changing seats from checkout when Sam texts that they broke their leg and need ADA seats | Text on first reaching checkout; change from checkout. Until the text, wheelchair spaces look like ordinary seats, and any picked become ordinary (logged as `adaConcealed`) |
| 4. Long queue | 15-min queue | When they give up, and whether the card told them the truth | Low odds: sells out about ⅔ through |

## Task settings (under "Task settings and scenario text", optional)

Changes apply live unless marked *next start*. **Bold** = the prototype's normal behaviour. Every task's **Scenario text** is editable; its first line is shown as a bold headline.

**1. Filters**
- *Filter behaviour*: **Working normally** · *Slow* (old results stay, with "Updating results…", for *Delay (ms)*) · *Changing one resets the others* (setting price, level, ticket type or ADA clears the other three; quantity and sort are kept) · *One filter is ignored* (looks applied; results ignore it).
- *Fees*: **Included in listed price** · *Added at checkout* (pre-fee prices in listings; fees and tax added at checkout).

**2. Seat taken**
- *Trigger*: *After N seconds* viewing a pick (once) · *On Add To Cart* (once) · *Manual only* · **Random, by other buyers**.
- *Notification*: *Pop-up* · **Inline banner** · *Silent* (the seats just vanish). *Message* is its first sentence.
- *Recovery help*: *Suggest similar seats* (they choose) · **Auto-move** · *None*.
- *Hold timer*: **On, 300 s (5 min)**, or Off (no clock; never expires).

**3. Change & checkout**
- *Friend's message*: **On first reaching checkout** · *Manual only* · *Off*. The sender's name and the text are editable.
- *Changing seats*: **From checkout, tickets stay held** ("Change seats" link) · *Must remove tickets, then re-pick*.
- *Timer on change*: **Off** (a swap keeps the remaining time) · On (a swap restarts the hold).
- *New price*: **Shown quietly** · *Called out* ("Your total changed from $X to $Y").
- *Checkout*: **Standard** · *Extra confirm step* · *One payment error on first try*.

**4. Long queue** (*next start*)
- *Queue length (min)*: default 15.
- *Odds of getting tickets*: *Normal* · *Medium* · **Low** (~30% at the start; sells out about ⅔ through; the default for this task) · *Very low* (~10%; sells out about 60% through).
- *Estimate starts at* / *jumps at*: the time-left figure starts at 8:00 (though the line really takes 15 min), counts down, then at 3 min in jumps up to the real time left (~12:00). Logged as `estimate_jump`. Set the first to 0 for an accurate estimate.
- **Leave the queue** logs `gave_up`, recording what the card showed (`shownSecondsLeft`, `shownOdds`, people ahead, tickets remaining) and what was really true (`trueSecondsLeft`, `wouldHaveGotTickets`). If they stay, the card turns "Tickets Are Sold Out".

**Tasks 2 & 3:** *Queue before task (s)*, default 15 (*next start*).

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
