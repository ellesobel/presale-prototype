/**
 * Every knob for the prototype lives here.
 *
 * This file is deliberately the only thing you should need to open to re-run a
 * study with different timings, a different event, or different notice copy.
 * Nothing in here imports from the components, so changing a number can never
 * break a layout.
 */

export type StageId = "waiting" | "queue" | "tickets";

/**
 * Note on fidelity: the screens below are modelled directly on the reference
 * screenshots. Where something is not visible in a reference it is not added —
 * no extra badges, captions, subtitles or explanatory lists.
 */

/* ------------------------------------------------------------------ *
 * TIMING
 * ------------------------------------------------------------------ *
 * Durations are in seconds of *simulated* time. The speed multiplier in the
 * researcher panel divides these at runtime, so you can leave the realistic
 * numbers here and still run a 30-second pilot.
 */
export const timing = {
  /**
   * Time until the queue opens. The participant lands in the waiting room as
   * soon as the page loads, and the clock starts then.
   */
  waitingRoomSeconds: 60,

  /** How long the participant spends in the queue before seats open. */
  queueSeconds: 60,

  /**
   * Default speed multiplier. 1 = the durations above, 4 = four times faster.
   * The researcher panel overrides this live without a reload.
   */
  speedMultiplier: 1,

  /**
   * Internal tick rate in milliseconds. The display only ever changes once per
   * whole second — this finer tick just keeps the countdown from drifting and
   * makes the hand-off at zero land on time.
   */
  tickMs: 250,

  /** With sound alerts on, beep this many seconds before the queue ends. */
  alertEndingSeconds: 10,
} as const;

/* ------------------------------------------------------------------ *
 * QUEUE SIMULATION
 * ------------------------------------------------------------------ *
 * The queue is simulated as individual people reaching the front and buying
 * tickets, not as three numbers sliding toward three end values. Tickets
 * remaining falls because people bought them; the time estimate moves because
 * the line sped up or slowed down. Both are consequences of the same schedule.
 *
 * It is random but seeded, so it is realistic *and* identical in every session —
 * two participants can be compared frame by frame.
 */
export const queueSim = {
  /**
   * People ahead of the participant when they join. Sized for a stadium
   * presale: ~28,000 people buying ~2.7 tickets each take ~76,000 tickets,
   * close to what MetLife Stadium holds for a concert.
   */
  peopleAheadStart: 28450,

  /*
   * There is no inventory setting here. "Tickets remaining" is derived: the
   * seats on sale in the arena when the participant reaches the front, plus
   * everything the people ahead buy on the way. Change the arena's soldShare /
   * heldShare under `ticketing` to change it.
   */

  /**
   * How many tickets each person buys when they reach the front. Most take a
   * pair; some take the four-ticket presale limit; a few reach the front and
   * buy nothing at all. Shares must add up to 1.
   */
  purchaseMix: [
    { tickets: 0, share: 0.06 },
    { tickets: 1, share: 0.12 },
    { tickets: 2, share: 0.45 },
    { tickets: 3, share: 0.17 },
    { tickets: 4, share: 0.2 },
  ],

  /**
   * How much the line's speed wanders, per person served. 0 is a metronome;
   * 0.018 gives the queue noticeable fast and slow stretches without it ever
   * stalling outright. It is per person, so scale it by roughly
   * sqrt(old / new) when `peopleAheadStart` changes, or the line's moods get
   * shorter and twitchier as more people pass through each second.
   */
  paceDrift: 0.018,

  /**
   * A stretch in the middle of the line where groups buy bigger orders: each
   * person's chance of taking one extra ticket rises to this at the midpoint
   * and falls away either side. It is what makes the odds dip and then recover
   * — the estimate sees the bigger orders and projects them onto everyone
   * still ahead. 0 turns it off.
   */
  demandSurge: 0.8,

  /**
   * Both estimates on the card — time left and chance of getting tickets —
   * read the same thing: how the people served in the last
   * `estimateWindowSeconds` behaved (how long each took, how many tickets each
   * bought). Until the window has filled, the configured averages stand in,
   * weighted as though `priorPeople` had already been watched. Keep
   * `priorPeople` at roughly 6% of `peopleAheadStart`.
   */
  estimateWindowSeconds: 8,
  priorPeople: 1700,
  /** Keeps a stalled line from showing an absurd figure. */
  maxEstimateSeconds: 600,

  /**
   * Time left. The clock counts down one second per second and is steered
   * toward the fresh estimate, but never faster than `timerMaxNudge` seconds
   * per second — so it can run a little slow, a little fast, or briefly hold,
   * but never jumps. `timerSmoothingSeconds` is how quickly it closes the gap.
   * In the last `timerConvergeSeconds` it blends onto the true time, so it
   * reads 0:00 exactly as the queue hands over.
   */
  timerSmoothingSeconds: 4,
  timerMaxNudge: 0.5,
  timerConvergeSeconds: 8,

  /**
   * Chance of getting tickets: the likelihood that, once everyone ahead has
   * bought, at least `ticketing.defaultQuantity` tickets are left. Demand is
   * projected from recent order sizes; `chanceUncertainty` is how unsure the
   * projection is, as a share of that demand — higher reads more pessimistic
   * early on and swings more. The shown figure follows the raw one with a lag
   * of `chanceSmoothingSeconds` and moves at most `chanceMaxRate` percentage
   * points per second, so it drifts rather than jumps.
   */
  chanceUncertainty: 0.16,
  /**
   * How much each ticket past the first lowers the odds: the group's odds are
   * the single-ticket odds to the power 1 + this × (tickets − 1). 0 makes
   * quantity irrelevant; 1 treats every ticket as a separate gamble.
   */
  groupOddsExponent: 0.4,
  chanceSmoothingSeconds: 5,
  chanceMaxRate: 2.5,
  /**
   * Shown in steps of `chanceStep` — 85%, 60% — which read at a glance where
   * 83% or 61% invite scrutiny. It only moves to a new step once the estimate
   * is well past the halfway mark, so it never flickers between two.
   */
  chanceStep: 5,
  /** The figure never claims certainty either way. */
  chanceFloor: 5,
  chanceCeiling: 95,

  /** Changing this reshuffles the whole simulation; keep it fixed for a study. */
  seed: 20240815,

  /** A fixed queue ID so screen recordings from different sessions match. */
  queueId: "F1BFBAB0-FA55-4DFA-3D5C-A147CDBB2C9F",
} as const;

/* ------------------------------------------------------------------ *
 * EVENT CONTENT
 * ------------------------------------------------------------------ */
export const event = {
  title: "Noah Kahan: The Last Of The Bugs World Tour",
  date: "Fri • Jun 18, 2027 • 6:30 PM",
  venue: "MetLife Stadium • East Rutherford, NJ",

  /** The venue line under the shop header. Placeholder copy — edit freely. */
  importantInfo:
    "METLIFE STADIUM CLEAR BAG POLICY: ONLY CLEAR BAGS NO LARGER THAN 12\" x 6\" x 12\" ARE PERMITTED.",
  /** Shown when "More Info" is opened in the shop header. Placeholder copy. */
  moreInfo:
    "Doors open at 5:00 pm. Tickets are mobile only and will be in your account after purchase. Limit of 4 tickets per person for this presale.",

  /**
   * The tour photo in the top-right. Swap the file at public/images/noah.png
   * to change it; "" falls back to the stylised stage-light panel.
   */
  heroImage: "/images/noah.png",

  /** Letter in the signed-in account circle, top right of the header. */
  accountInitial: "E",
} as const;

/* ------------------------------------------------------------------ *
 * SIGNED-IN ACCOUNT
 * ------------------------------------------------------------------ *
 * The simulated participant's saved details. Nothing real is collected.
 */
export const account = {
  /** Last four digits of the saved card, shown on the checklist and at checkout. */
  cardLast4: "4545",
} as const;

/* ------------------------------------------------------------------ *
 * PRESALE CHECKLIST
 * ------------------------------------------------------------------ *
 * Left of the card in the waiting room. Every item is shown already
 * ticked: the prototype has no sign-in, presale registration or payment setup,
 * so it assumes the participant has done all three.
 */
export const checklist = {
  title: "Presale Checklist",
  items: [
    { id: "logged-in", label: "Logged In", detail: "" },
    // Checked against the signed-in account, so the participant doesn't have
    // to wonder whether they registered with this account or another one.
    { id: "presale", label: "Artist Presale Registered", detail: "" },
    { id: "payment", label: "Payment Method Ready", detail: `*${account.cardLast4}` },
  ],
  /** Shown, muted, under the list. */
  readyText: "You're all set for checkout.",
};

/* ------------------------------------------------------------------ *
 * STAGES
 * ------------------------------------------------------------------ *
 * The stepper always shows all three labels so the participant can see the whole
 * journey, including the part they have already finished. The session opens
 * straight in the waiting room, with the countdown to the queue running.
 */
export const stages: { id: StageId; label: string }[] = [
  { id: "waiting", label: "Waiting Room" },
  { id: "queue", label: "Queue" },
  { id: "tickets", label: "Pick Your Seats" },
];

/* ------------------------------------------------------------------ *
 * WHAT TO EXPECT
 * ------------------------------------------------------------------ *
 * The dialog behind the card's "?" button, transcribed from the live queue page.
 */
export const whatToExpect: { title: string; body: string }[] = [
  {
    title: "Waiting Room",
    body:
      "Find out more information about the event before the sale begins, and make sure you're signed in to your account and your payment information is up to date. When the sale begins, your screen will automatically refresh and you will be moved into the Queue. Due to demand, your place in the Queue may not be assigned right away.",
  },
  {
    title: "Queue",
    body:
      "The Queue introduces a virtual line that manages traffic flow to allow each person more time to shop, so you may experience an extended wait time. If you haven’t received a place in the Queue, we encourage you to actively watch your screen, as your status can change quickly.",
  },
  {
    title: "Pick Your Seats",
    body:
      "When it’s your turn, your screen will automatically refresh and you may shop for tickets and pick the exact seats you want to buy.",
  },
];

/**
 * Under the stages in "What to Expect": what the queue card's "Your Ticket
 * Odds" figure means. Matches lib/queueModel's estimate — tickets remaining
 * against what the people ahead are likely to buy, from recent order sizes.
 */
export const ticketOddsExplainer = {
  title: "Your Ticket Odds",
  body: [
    "In the Queue, Your Ticket Odds estimates how likely it is that tickets will still be available when it’s your turn. It compares the tickets remaining with the number of people ahead of you and how many tickets each person has recently been buying.",
    "Your odds update as the line moves, so they can rise or fall. Hover over Your Ticket Odds to see the tickets remaining and people ahead. It’s an estimate, not a guarantee.",
    "Your odds also depend on how many tickets you want: a bigger group needs more seats to still be left, so asking for more tickets lowers your odds.",
  ],
};

/* ------------------------------------------------------------------ *
 * SALE TIPS
 * ------------------------------------------------------------------ *
 * The nine tips from the real presale page, transcribed from screenshots of a
 * live sale, in the order the carousel shows them: two pages of three. Line
 * breaks in the originals are soft wraps, so each body is a single string.
 */
export type NoticeIconName =
  | "account"
  | "phone"
  | "checkout"
  | "device"
  | "tabs"
  | "bot"
  | "spot"
  | "dates"
  | "browse";

export interface Notice {
  id: string;
  title: string;
  body: string;
  icon: NoticeIconName;
}

/** Tips shown side by side on one page of the carousel. */
export const NOTICES_PER_PAGE = 3;

export const notices: Notice[] = [
  // Page 1 — before the sale
  {
    id: "check-account",
    title: "Check Your Account",
    body:
      "Create or sign in to your account and check that your email, phone and payment details are up to date.",
    icon: "account",
  },
  {
    id: "phone-close",
    title: "Keep Your Phone Close",
    body: "You may be asked to enter a sign-in verification code, which will be sent by text.",
    icon: "phone",
  },
  {
    id: "prepare-checkout",
    title: "Prepare For Checkout",
    body:
      "Notify your bank for any required purchase authorizations or to check spending limits.",
    icon: "checkout",
  },

  // Page 2 — rules of the queue
  {
    id: "one-device",
    title: "One Device, One Tab",
    body:
      "Join the queue from one browser tab on one device. Extra tabs or devices could cost you your place in line.",
    icon: "device",
  },
  {
    id: "bot-detection",
    title: "Bot Detection Is Live",
    body: "Disable any browser extensions that may cause you to be flagged as a bot.",
    icon: "bot",
  },
  {
    id: "other-dates",
    title: "Interested in Other Dates?",
    body:
      "If available, you can join queues for multiple event dates from your account, but you can only join each queue once.",
    icon: "dates",
  },
];

/* ------------------------------------------------------------------ *
 * STAGE 3 — TICKET PURCHASING
 * ------------------------------------------------------------------ */
export const ticketing = {
  /**
   * Seconds to finish checkout once seats are in your cart. The clock starts
   * when you add seats, not when you arrive — browsing the map is untimed on
   * purpose, so the pressure lands on the decision you have already made
   * rather than on the one you are still making.
   */
  checkoutSeconds: 300,

  quantityOptions: [1, 2, 3, 4],
  defaultQuantity: 2,

  /**
   * Step of the price slider. Its ends come from the arena itself — the
   * cheapest and dearest seat on the map — so the figure shown above the
   * slider is always a real price.
   */
  priceStep: 5,

  /**
   * Ticket types, grouped as on the real filter. Standard Admission is the
   * default for every seat; the others are assigned to the front rows listed
   * in `seatMapModel.ticketTypeFor`, at the price multiple given here.
   * Names and descriptions are placeholders — edit freely.
   */
  ticketTypes: [
    {
      id: "standard",
      group: "standard",
      name: "Standard Admission",
      short: "Standard",
      multiple: 1,
      info: "A regular ticket at its face value.",
    },
    {
      id: "platinum",
      group: "standard",
      name: "Official Platinum",
      short: "Platinum",
      multiple: 1.7,
      info: "Premium seats priced by demand, sold by Ticketmaster on behalf of the artist.",
    },
    {
      id: "vip-pit",
      group: "vip",
      name: "PIT PARTY VIP PACKAGE",
      short: "Pit VIP",
      multiple: 2.4,
      info: "GA standing beside the Front Porch (GA Right or GA Left) plus early entry, a merchandise bundle and a commemorative laminate.",
    },
    {
      id: "vip-floor",
      group: "vip",
      name: "FRONT FLOOR VIP PACKAGE",
      short: "Floor VIP",
      multiple: 2,
      info: "A seat in floor section 1 or 2, beside the stage, plus pre-show lounge access and a tour poster.",
    },
  ],

  /**
   * Share of seats already gone, and share sitting in someone else's cart
   * un-purchased. The held ones are the addition to the usual model: seats
   * that may or may not come back, shown as striped rather than simply absent.
   * These describe the arena when the participant reaches the front: 0.70
   * leaves ~1,000 seats on the map for them, which `market` below sells out
   * in about 2½ minutes.
   */
  soldShare: 0.7,
  heldShare: 0.14,

  /**
   * All-in pricing. Listed prices already include fees, and the breakdown is
   * shown at checkout rather than the total jumping at the last step. Set to
   * false to show the pre-fee price in listings and add fees at checkout —
   * the conventional model, and a useful A/B for the study.
   */
  allInPricing: true,
  /** Share of the all-in price that is fees, for the checkout breakdown. */
  feeRate: 0.27,
  /**
   * Sales tax, applied to the ticket and fees. With all-in pricing it is part
   * of the listed price too, so the figure on the map is exactly what is paid —
   * nothing is added at the last step.
   */
  taxRate: 0.07,

  /**
   * The live market: other buyers acting while the participant browses.
   * Every `tickSeconds` a batch of seats changes hands —
   *   available -> held       someone added it to their cart
   *   held      -> sold       they bought it
   *   held      -> available  they gave up, or their hold expired
   *
   * `selectedRisk` is the chance per tick that a seat the participant has
   * picked but not yet added to their cart is taken by someone else. Seats in
   * their own cart are never touched — that is what the hold is for.
   */
  market: {
    tickSeconds: 2,
    /**
     * Changes per tick across the whole arena. With the shares below, the
     * ~1,000 seats left when the participant arrives sell out in about 2½
     * minutes ("Almost Sold Out" at about 2¼) — a fast stadium sale, with the
     * hold protecting whatever they get into their cart. Most carts complete:
     * abandoned carts put seats back on sale and drag out the end.
     */
    eventsPerTick: 44,
    /** Extra changes per tick in the section being viewed, so activity is visible. */
    focusEventsPerTick: 3,
    toHeld: 0.4,
    heldToSold: 0.52,
    heldToAvailable: 0.08,
    selectedRisk: 0.05,
  },

  /**
   * Sale notifications on the seat map. "Almost sold out" appears once this
   * few seats are left; "Sold out" when the last one goes, at which point
   * everything in other buyers' carts is bought too. Seats in the
   * participant's own cart stay theirs until the hold ends.
   */
  almostSoldOutSeats: 40,

  /** Changing this reshuffles every seat in the arena. */
  seed: 815,
} as const;

/* ------------------------------------------------------------------ *
 * RESEARCHER PANEL
 * ------------------------------------------------------------------ */
export const researcher = {
  /** Keyboard shortcut to open the panel mid-session: Ctrl + Shift + D. */
  shortcutHint: "Ctrl + Shift + D",

  /** Speed presets offered as buttons in the panel. */
  speedPresets: [
    { label: "Real time", value: 1 },
    { label: "2×", value: 2 },
    { label: "5×", value: 5 },
    { label: "15× (pilot)", value: 15 },
  ],
} as const;
