import { STORAGE_KEY, countsLine } from "@/lib/model";
import { type Ctx, type Nav, useLatest } from "@/lib/nav";
import { fmtSize, storageUse } from "@/lib/storage";
import { inMessenger } from "@/lib/webxdc";
import { BlockTitle, InfoDialog, Pill, Row, Rows } from "@/ui";

/* About and Help: read-only panes opened from Settings. Add a CHANGES entry (newest first) for
   every build handed out: the top one is the version shown everywhere. */

const ABOUT = {
  summary: "Track your accounts, spending, shared bills, loans and assets in ten currencies.",
  features: [
    "Accounts: your wallets (a bank, a card, cash) and funds, each with its own balance and " +
      "page, a purpose in your words and, on a fund, a target.",
    "Daily: your wallets and funds in one list. Add spending, income and moves on an account’s " +
      "page — type 12.5+8 and it adds up — or right from the list for the default account.",
    "Repeating transactions: enter a salary, a bill or a monthly move once, and it is added when " +
      "it is due. One whose amount varies waits for you to enter it.",
    "Splits: share bills with people (even, by shares or exact amounts), see live balances, " +
      "and settle up in the fewest payments. Choose the account that covers one to see about " +
      "what your share will leave there, then Complete it to spend your share in one transaction.",
    "Finances: keep what you lent, borrowed or invested outside banks, with interest and " +
      "payment schedules worked out for you.",
    "Assets: keep what you own, such as a motorbike, gold or land, with its upkeep, sell it or " +
      "mark it lost, and pawn it for a debt that paying off returns it from. Group assets, such as " +
      "a camera collection, to see what the group cost and gained, shared costs included.",
    "Warnings in Finances: debts falling due against the money in your wallets, and too much " +
      "owed to you by one person.",
    "Summary: monthly income, spending, net and share saved, spending by category, a 12-month " +
      "chart, a calendar of transactions by day, loan payments due soon, and open splits. All " +
      "transactions searches every account at once.",
    "Archive accounts, loans, investments, assets and groups you no longer need, and restore them later.",
    "Settings: pick your main currency, refresh exchange rates, and edit categories.",
  ],
};

/* Versions were numbered on 2026-11-22, from the milestones in README.local.md's Decisions
   table. */
const CHANGES = [
  {
    v: "3.4.0",
    date: "2026-12-26",
    what:
      "Every amount is typed in the currency of its account, loan or asset: Paid in and the " +
      "exchange rate are gone from the forms, except on a split’s expense. Between two " +
      "currencies you type both amounts, what left and what arrived. A group of assets has one " +
      "currency, and holds only assets in it. What you entered before stays as it is.",
  },
  {
    v: "3.3.0",
    date: "2026-12-26",
    what:
      "Transactions can repeat: weekly, monthly, quarterly or yearly. Choose Repeat when you add " +
      "or edit one. Those due are added when you open the app, and Daily lists them until you " +
      "press OK. One whose amount varies waits there under Due now. An account’s page lists " +
      "what repeats on it, and Summary → Repeating lists them all.",
  },
  {
    v: "3.2.0",
    date: "2026-12-26",
    what:
      "Daily is now a list of your accounts. Add a transaction on an account’s page, which can " +
      "search and filter its own, or under the default account in the list. Search every " +
      "account at once in Summary → All transactions. Assets have a tab of their own, and can be " +
      "grouped to see what a collection cost, brought back and gained, with costs the group " +
      "shares. Finances lists loans, debts and investments together, with a Kind filter.",
  },
  {
    v: "3.1.0",
    date: "2026-12-25",
    what:
      "Adding and editing an account, transaction, split, loan, investment or asset is now a " +
      "full page, and Save marks every field that needs fixing. Swipe sideways to change tab, " +
      "and down to close a page. Lists grow as you scroll and can be sorted. Delete also offers " +
      "Archive, and expenses, payments and history entries are deleted from their line on the " +
      "page. The tab bar shows names, long choices can be searched, and there are two more " +
      "colors. Keyboard shortcuts are back. Tablets and monitors use the width of the screen: " +
      "loans, investments, assets and splits stand side by side, and Layout in the filter menu " +
      "sets how many.",
  },
  {
    v: "3.0.0",
    date: "2026-12-24",
    what:
      "Accounts have balances and pages of their own, and the Daily tab replaces " +
      "Transactions, with a default account and an alert when one is overspent. Money moved " +
      "between accounts is no longer spending or income, and each loan payment names its " +
      "account. A split can name the account that covers it, which shows about what your share " +
      "will leave there; Complete then spends your share as one transaction by category, in " +
      "place of adding to your transactions as you go and of archiving splits. Finances adds " +
      "assets, which you can keep up, sell, lose or pawn, and warns about debts falling due " +
      "and about depending on one person. Older data and backups are not read.",
  },
  {
    v: "2.2.0",
    date: "2026-12-21",
    what:
      "A new Finances tab for money lent, borrowed and invested: the app works out the " +
      "interest and what is due, records payments into Transactions, and can draft a " +
      "reminder. Summary lists what is due soon, and Settings is now the gear in the title bar.",
  },
  {
    v: "2.1.0",
    date: "2026-12-20",
    what:
      "Transactions and splits open on a page of their own, with Edit and a ⋯ menu for " +
      "Archive and Delete. Each tab opens with its colour band holding its title and what is " +
      "happening now; the dock is a frosted bar of icons; each tab keeps its scroll; panes stay " +
      "clear of the messenger's bar; a category's colour is picked as its own pill; erasing " +
      "asks once more after the slide; and the messenger's Back closes menus and questions too.",
  },
  {
    v: "2.0.0",
    date: "2026-12-09",
    what:
      "A new look: Liquid Glass. Glass tab dock, a colour band with a glass card on each tab, " +
      "search and filters in one glass menu, glass panes for every record, a slide to erase, " +
      "and Settings as a tab. Your data carries over as it is.",
  },
  {
    v: "1.3.0",
    date: "2026-12-05",
    what:
      "Floating Prism top bar and frosted-glass bottom dock on phones and tablets, compact " +
      "scroll-down mode, and Theme (OS / Light / Dark) moved into Settings → Appearance.",
  },
  {
    v: "1.2.0",
    date: "2026-11-22",
    what:
      "Runs as a Delta Chat mini app: data stays on the device, with backup, restore and erase " +
      "in Settings, plus About and Help pages. Paged lists, a Summary calendar of transactions " +
      "by day, swipe-down to close views on phones, and auto-hiding bars on tablets.",
  },
  {
    v: "1.1.0",
    date: "2026-11-21",
    what:
      "Ten currencies (BIS top 9 + VND): per-account and per-split currencies, on-save " +
      "conversion with editable rates kept on the record, 12-hour cached rates, and a currency " +
      "switcher in Summary.",
  },
  {
    v: "1.0.0",
    date: "2026-11-21",
    what:
      "First version: Transactions, Halvsies-style Splits with fewest-payments settle-up, " +
      "Summary, and Settings for categories and accounts.",
  },
];

export const APP_VERSION = CHANGES[0]?.v ?? "";

const HELP: [string, string][] = [
  [
    "Set your currency and categories",
    "Settings (the gear in the title bar): pick your main currency and edit the categories.",
  ],
  [
    "Add your accounts",
    "Daily → +: a Wallet for everyday money or a Fund for one purpose, with its " +
      "currency and balance now (never an account number). Its page’s ⋯ menu sets the balance " +
      "again and picks the default for daily spending.",
  ],
  [
    "Record a transaction",
    "Daily → open an account → Add transaction, or press it right under your default account: " +
      "choose Spending, Income or Move, enter the amount (12.5+8 adds up) and the category, then " +
      "Save. The amount is in the account’s currency: for a card payment abroad, what the bank " +
      "took. Between two currencies you also type what arrived. An overspent " +
      "account’s page offers Add income, Move money and Borrow.",
  ],
  [
    "Repeat a transaction",
    "While adding or editing one, choose Repeat: Weekly, Monthly, Quarterly or Yearly, with an end " +
      "date if you like. It is added on its date, or the next time you open the app after it: the " +
      "app can’t add or notify while it is closed. With Amount varies, it waits in Daily under Due " +
      "now, where you enter the amount or skip it. Change, pause, skip or delete it on its own " +
      "page, from Summary → Repeating or the account’s page; the transactions it made stay.",
  ],
  [
    "Find a transaction",
    "An account’s page searches and filters its own. Summary → All transactions does it over " +
      "every wallet and fund. It lists only money that moved through one: loan entries not from " +
      "an account, assets already owned, charges and losses are on their own pages.",
  ],
  [
    "Split a shared bill",
    "Splits → +: add people and the currency, then add expenses (even, by shares or exact), " +
      "paid in any currency. " +
      "Press Record on a settle-up line once it is paid; that does not change your accounts.",
  ],
  [
    "Cover and complete a split",
    "On the split’s page, choose Covered by. That wallet or fund, on its own page and on its " +
      "row in Daily, then shows about what your share will leave there. When everyone is " +
      "settled up, choose Complete from the ⋯ menu: your share is spent in one transaction, " +
      "by category, and the split can’t be changed or reopened. Deleting it keeps the " +
      "transaction.",
  ],
  [
    "Keep a loan or investment",
    "Finances → +: choose Lent, Borrowed or Invested, name the person, the amount and the terms. Each " +
      "amount names the account it left or entered, or none. Open it to record each " +
      "repayment or return; the app works out the interest and what is due.",
  ],
  [
    "Keep an asset",
    "Assets → +: name it, what you paid, when, and the account that paid, or " +
      "Already owned. On its page, Add upkeep records spending on it, and the ⋯ menu sells it, " +
      "marks it lost or sets a market price for an estimate. Only the gain or loss against what " +
      "you paid counts in your totals.",
  ],
  [
    "Group your assets",
    "In an asset’s editor, choose a Group or press New group. A group holds assets in one " +
      "currency. The group’s page adds up what its " +
      "assets cost and brought back. Its ⋯ menu adds a cost they share, such as film or " +
      "insurance, which is ordinary spending, and chooses assets already recorded. “If all " +
      "sold now” is an estimate from your market prices, on that page only.",
  ],
  [
    "Pawn an asset",
    "On the asset’s page, choose Pawn from the ⋯ menu: say who holds it, the amount, the " +
      "account that received it and the terms. Paying the debt off returns the asset. If you " +
      "won’t redeem it, choose Not redeemed: the asset is lost and nothing more is owed.",
  ],
  [
    "Watch what is due",
    "At the top of Finances: debts overdue or due in the next 30 days against the money in " +
      "your wallets, and a person who owes you something overdue, or at least half of what two " +
      "or more people owe you.",
  ],
  [
    "Review your month",
    "Summary: income, spending, net and savings rate, category bars, 12 months of spending, " +
      "loan payments due soon, open splits, All transactions, Repeating, and a calendar: pick any day for its " +
      "transactions.",
  ],
  [
    "Archive and back up",
    "Delete on an account, loan, investment, asset or group also offers Archive, which hides it without " +
      "losing it (a group once nothing in it is still owned); the filter menu shows the archive. Settings → Make a backup saves everything in one " +
      "file.",
  ],
];

function AboutBody({ ctx }: { ctx: Ctx }) {
  let size = "unavailable";
  try {
    size = fmtSize(storageUse().app);
  } catch (error) {
    console.warn("Storage size unavailable:", error);
  }
  return (
    <>
      <div className="flex flex-col items-center gap-1 text-center">
        <img src="./icon.png" alt="" className="size-16 rounded-2xl" />
        <p className="text-sm opacity-70">
          Version {APP_VERSION} · updated {CHANGES[0]?.date}
        </p>
        <p>{ABOUT.summary}</p>
      </div>
      <BlockTitle>What it does</BlockTitle>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
        {ABOUT.features.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <BlockTitle>Your data</BlockTitle>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
        <li>Stays on this device. Nothing is uploaded; erasing the app’s storage deletes it.</li>
        <li>
          Works offline. In a browser it only fetches public exchange rates when online; in Delta
          Chat, type both amounts, or the rate of a split’s expense.
        </li>
        <li>Settings → Make a backup saves everything in one file you can restore later.</li>
      </ul>
      <BlockTitle>What’s new</BlockTitle>
      <ul className="flex flex-col gap-3">
        {CHANGES.map((c) => (
          <li key={c.v} className="text-sm">
            <span className="flex items-center gap-2">
              <Pill colour="purple">{c.v}</Pill>
              <span className="opacity-60">{c.date}</span>
            </span>
            <span className="mt-1 block">{c.what}</span>
          </li>
        ))}
      </ul>
      <BlockTitle>Details</BlockTitle>
      <Rows>
        <Row label="Version">{APP_VERSION}</Row>
        <Row label="Runs in">{inMessenger() ? "Delta Chat (mini app)" : "Web browser"}</Row>
        <Row label="Saved data">
          {size} · {countsLine(ctx.data)}
        </Row>
        <Row label="Storage key">
          <code className="text-sm">{STORAGE_KEY}</code>
        </Row>
      </Rows>
    </>
  );
}

const KEYS: [string, string][] = [
  ["1–5", "Change tab"],
  [",", "Settings"],
  ["N", "New"],
  ["/", "Search"],
  ["↑ ↓", "Move between rows"],
  ["Enter", "Open, then edit"],
  ["⌘ ⌫", "Delete the open record"],
  ["⌘ Enter", "Save"],
  ["Esc", "Back"],
  ["?", "Help"],
];

function HelpBody() {
  const touch = matchMedia("(hover: none)").matches;
  return (
    <>
      <ol className="flex flex-col gap-3">
        {HELP.map(([title, text], i) => (
          <li key={title} className="flex gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-current/8 text-sm font-semibold">
              {i + 1}
            </span>
            <span>
              <b className="block">{title}</b>
              <span className="text-sm opacity-80">{text}</span>
            </span>
          </li>
        ))}
      </ol>
      {!touch && (
        <>
          <BlockTitle>Keyboard</BlockTitle>
          <Rows>
            {KEYS.map(([key, what]) => (
              <Row key={key} label={what}>
                <kbd className="font-sans font-medium">{key}</kbd>
              </Row>
            ))}
          </Rows>
        </>
      )}
      {touch && (
        <>
          <BlockTitle>On a phone or tablet</BlockTitle>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
            <li>Swipe sideways, or use the bar at the bottom, to change tab.</li>
            <li>Swipe down from the top of a record’s page to close it.</li>
            <li>The messenger’s Back closes what is open: a menu, a form, a record’s page.</li>
          </ul>
        </>
      )}
    </>
  );
}

export function InfoSheets({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const about = useLatest(nav, (n) => (n?.kind === "about" ? n : null));
  const help = useLatest(nav, (n) => (n?.kind === "help" ? n : null));
  return (
    <>
      <InfoDialog open={about.open} title="About" onClose={() => ctx.go(null)}>
        <AboutBody ctx={ctx} />
      </InfoDialog>
      <InfoDialog open={help.open} title="Help" onClose={() => ctx.go(null)}>
        <HelpBody />
      </InfoDialog>
    </>
  );
}
