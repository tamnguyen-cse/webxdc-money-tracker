/* Money Tracker seed data — the starting data of a fresh install. The app reads it once,
   when this device has no saved data yet, and never writes it back. Loaded by index.html
   as a plain script so it works from file:// (no fetch/CORS). Never put account numbers,
   IBANs or other identity data here: this file is committed, so everything in it is made up.

   Shape
   -----
   accounts: [{ id, type: "wallet"|"fund"|"loan"|"debt"|"investment"|"asset"
                          |"collection" (a group of assets), name, color,
                currency: EUR|USD|JPY|GBP|CNY|CHF|AUD|CAD|HKD|VND, purpose, updated,
                archived?,
                target?, targetDate?          — a fund's
                person?, start?, terms?,      — a loan's, debt's or investment's
                pawnOf?,                      — a debt's: the asset it was pawned for
                market?: { price, date },     — an asset's latest market price
                collection? }]                — an asset's: the group it is in
     terms: { earn: "none"|"rate"|"fixed"|"total", rate? (% a year), fixed?, total?,
              payback: "period"|"equal"|"due"|"whenever",
              period?: "month"|"quarter"|"half"|"year", term?,
              style?: "flat"|"declining", due?, compound? (a period) }
   moves: [{ id, kind: "spend"|"income"|"move"|"adjust"|"lend"|"repay"|"charge"
                       |"buy"|"sell"|"lose",
             date "YYYY-MM-DD", from?, to? (account ids),
             amount (positive, in the currency of `from`, or of `to` with no `from`),
             toAmount? (what arrives in `to`, or in the asset's or group's currency on its
                        cost, when the currencies differ),
             asset? (the asset a "spend" was upkeep of, or the group that shares the cost),
             category?, name, notes, updated, spread?,
             split?, parts?: [{ category, amount }],   — a completed split's transaction
             repeat? (the repeating item that made it),
             orig?: { cur, amount, rate } (only on moves from before version 3.4), expr? }]
     A movement is listed once. Balances are not stored: a starting balance is an "adjust".
     A loan or investment is `to` when it is lent to and `from` when it pays back; a debt
     is the other way round. An asset is `to` in its "buy" and `from` in its "sell" or "lose",
     whose amount is 0.
   groups: [{ id, name, notes, currency, updated,   — amounts in `currency`
              account? (the wallet or fund that covers it), completed? "YYYY-MM-DD",
              people: [{ id, name }]            — id "me" is you
              expenses: [{ id, title, amount, date, payer, category,
                           mode: "even"|"shares"|"exact", parts: { personId: n }, notes, orig? }]
              payments: [{ id, date, from, to, amount }] }]
   repeats: [{ id, kind: "spend"|"income"|"move", name, notes, from?, to?, amount, toAmount?,
               category?, asset?, every: "week"|"month"|"quarter"|"year",
               start (the date the others are counted from), next (the first not yet handled),
               end?, varies? (its amount is typed each time), paused?, updated }]
   settings: { currency (main), categories?: [{ name, color }] (left out: the defaults),
               defaultAccount? (an account id) }
*/
(() => {
  const account = (id, type, name, color, purpose, updated, more) => ({
    id,
    type,
    name,
    color,
    currency: "EUR",
    purpose,
    updated,
    ...more,
  });
  const move = (id, kind, date, amount, more) => ({
    id,
    kind,
    date,
    amount,
    name: "",
    notes: "",
    updated: date,
    ...more,
  });

  const expense = (id, title, amount, date, payer, category) => ({
    id,
    title,
    amount,
    date,
    payer,
    category,
    mode: "even",
    parts: { me: 1, robin: 1 },
    notes: "",
  });

  window.MT_SEED = {
    accounts: [
      account("sample-main", "wallet", "Main account", "blue", "Daily spending", "2026-10-01"),
      account("sample-cash", "wallet", "Cash", "yellow", "", "2026-10-01"),
      account("sample-savings", "fund", "Savings", "green", "Rainy days", "2026-10-01", {
        target: 8000,
        targetDate: "2027-06-30",
      }),
      account("sample-lent", "loan", "Bike repair loan", "green", "Sample loan", "2026-11-01", {
        person: "Robin",
        start: "2026-10-01",
        terms: { earn: "rate", rate: 12, payback: "period", period: "month" },
      }),
      account("sample-invested", "investment", "Sunny Bakery", "purple", "", "2026-11-10", {
        person: "Sunny Bakery",
        start: "2026-10-10",
        terms: { earn: "fixed", fixed: 45, payback: "period", period: "month" },
      }),
      account("sample-debt", "debt", "Car repair", "orange", "", "2026-11-15", {
        person: "Alex",
        start: "2026-11-15",
        terms: { earn: "none", payback: "whenever" },
      }),
      account("sample-bike", "asset", "City bike", "brown", "Getting around", "2026-12-10", {
        market: { price: 520, date: "2026-12-10" },
      }),
      account("sample-cameras", "collection", "Cameras", "indigo", "Weekend walks", "2026-10-12"),
      account("sample-rangefinder", "asset", "Rangefinder", "indigo", "", "2026-12-10", {
        collection: "sample-cameras",
        market: { price: 560, date: "2026-12-10" },
      }),
      account("sample-compact", "asset", "Compact camera", "gray", "", "2026-12-10", {
        collection: "sample-cameras",
        market: { price: 200, date: "2026-12-10" },
      }),
      account("sample-folding", "asset", "Folding camera", "brown", "", "2026-10-20", {
        collection: "sample-cameras",
      }),
    ],
    moves: [
      move("sample-start-main", "adjust", "2026-10-01", 4000, {
        to: "sample-main",
        name: "Balance set",
      }),
      move("sample-start-cash", "adjust", "2026-10-01", 150, {
        to: "sample-cash",
        name: "Balance set",
      }),
      move("sample-start-savings", "adjust", "2026-10-01", 5000, {
        to: "sample-savings",
        name: "Balance set",
      }),
      move("sample-lent-1", "lend", "2026-10-01", 2000, {
        from: "sample-main",
        to: "sample-lent",
      }),
      move("sample-invested-1", "lend", "2026-10-10", 3000, {
        from: "sample-savings",
        to: "sample-invested",
      }),
      move("buy-sample-bike", "buy", "2026-10-05", 600, {
        from: "sample-main",
        to: "sample-bike",
      }),
      move("sample-lent-2", "repay", "2026-11-01", 520, {
        from: "sample-lent",
        to: "sample-main",
      }),
      move("sample-invested-2", "repay", "2026-11-10", 45, {
        from: "sample-invested",
        to: "sample-savings",
      }),
      move("sample-debt-1", "lend", "2026-11-15", 600, {
        from: "sample-debt",
        to: "sample-main",
      }),
      move("sample-service", "spend", "2026-11-20", 45, {
        from: "sample-main",
        asset: "sample-bike",
        name: "Bike service",
        category: "Maintenance",
      }),
      move("buy-sample-rangefinder", "buy", "2026-10-12", 480, {
        from: "sample-savings",
        to: "sample-rangefinder",
      }),
      move("buy-sample-compact", "buy", "2026-10-15", 220, {
        from: "sample-savings",
        to: "sample-compact",
      }),
      move("buy-sample-folding", "buy", "2026-10-20", 150, {
        from: "sample-savings",
        to: "sample-folding",
      }),
      move("end-sample-folding", "sell", "2026-12-08", 190, {
        from: "sample-folding",
        to: "sample-savings",
      }),
      move("sample-film", "spend", "2026-12-09", 24, {
        from: "sample-main",
        asset: "sample-cameras",
        name: "Film",
        category: "Fun",
      }),
      move("sample-salary", "income", "2026-12-01", 2400, {
        to: "sample-main",
        name: "Salary",
        category: "Salary",
        repeat: "sample-repeat-salary",
      }),
      move("sample-rent", "spend", "2026-12-02", 950, {
        from: "sample-main",
        name: "Rent",
        category: "Housing",
      }),
      move("sample-power", "spend", "2026-11-20", 62, {
        from: "sample-main",
        name: "Electricity",
        category: "Bills",
        repeat: "sample-repeat-power",
      }),
      move("sample-saving", "move", "2026-12-05", 150, {
        from: "sample-main",
        to: "sample-savings",
        repeat: "sample-repeat-saving",
      }),
      move("sample-to-cash", "move", "2026-12-05", 100, {
        from: "sample-main",
        to: "sample-cash",
      }),
      move("sample-market", "spend", "2026-12-12", 54.2, {
        from: "sample-main",
        name: "Weekly market",
        category: "Groceries",
      }),
      move("sample-tram", "spend", "2026-12-15", 29, {
        from: "sample-main",
        name: "Tram pass",
        category: "Transport",
      }),
      move("sample-pizza", "spend", "2026-12-19", 18.5, {
        from: "sample-cash",
        name: "Pizza",
        category: "Eating out",
      }),
    ],
    groups: [
      {
        id: "sample-trip",
        name: "Weekend trip",
        notes: "",
        currency: "EUR",
        account: "sample-main",
        updated: "2026-12-20",
        people: [
          { id: "me", name: "You" },
          { id: "robin", name: "Robin" },
        ],
        expenses: [
          expense("sample-cabin", "Cabin", 180, "2026-12-19", "me", "Fun"),
          expense("sample-train", "Train tickets", 64, "2026-12-20", "robin", "Transport"),
        ],
        payments: [],
      },
    ],
    repeats: [
      {
        id: "sample-repeat-salary",
        kind: "income",
        name: "Salary",
        notes: "",
        to: "sample-main",
        amount: 2400,
        category: "Salary",
        every: "month",
        start: "2026-12-01",
        next: "2027-01-01",
        updated: "2026-12-01",
      },
      {
        id: "sample-repeat-power",
        kind: "spend",
        name: "Electricity",
        notes: "",
        from: "sample-main",
        amount: 62,
        category: "Bills",
        every: "month",
        start: "2026-11-20",
        next: "2026-12-20",
        varies: true,
        updated: "2026-11-20",
      },
      {
        id: "sample-repeat-saving",
        kind: "move",
        name: "",
        notes: "",
        from: "sample-main",
        to: "sample-savings",
        amount: 150,
        every: "month",
        start: "2026-12-05",
        next: "2027-01-05",
        updated: "2026-12-05",
      },
    ],
    settings: { currency: "EUR", defaultAccount: "sample-main" },
  };
})();
