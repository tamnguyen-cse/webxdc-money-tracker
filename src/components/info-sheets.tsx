import { Sheet } from "@/components/sheet";
import { BlockTitle, Pill, Row, Rows } from "@/components/ui";
import { STORAGE_KEY, plural } from "@/lib/model";
import { type Ctx, type Nav, useLatest } from "@/lib/nav";
import { fmtSize, storageUse } from "@/lib/storage";
import { inMessenger } from "@/lib/webxdc";
import { GlassDialogClose } from "@/ui";

/* About and Help: read-only panes opened from Settings. Add a CHANGES entry (newest first) for
   every build handed out: the top one is the version shown everywhere. */

const ABOUT = {
  summary: "Track your income, expenses, shared bills and loans across accounts and currencies.",
  features: [
    "Transactions: log expenses, income and transfers — type 12.5+8 and it adds up — with " +
      "categories, accounts and ten currencies.",
    "Splits: share bills with people (even, by shares or exact amounts), see live balances, " +
      "and settle up in the fewest payments; your share lands in Transactions automatically.",
    "Finances: keep what you lent, borrowed or invested outside banks, with interest and " +
      "payment schedules worked out for you.",
    "Summary: monthly income, spending, net and share saved, spending by category, a 12-month " +
      "chart, a calendar of transactions by day, loan payments due soon, and open splits.",
    "Archive transactions, splits, loans and investments you no longer need, and bring them " +
      "back any time.",
    "Settings: pick your main currency, refresh exchange rates, and edit categories and accounts.",
  ],
};

/* Versions were numbered on 2026-11-22, from the milestones in README.local.md's Decisions
   table. */
const CHANGES = [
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
    "Set your currency and accounts",
    "Settings (the gear in the title bar): pick your main currency, then add your accounts " +
      "(names and currencies only — never account numbers) and categories.",
  ],
  [
    "Record a transaction",
    "Transactions → +: choose Expense, Income or Transfer, enter the amount (12.5+8 adds up), " +
      "pick the account and category, then Save. Paid in another currency? Pick it and check " +
      "or type the rate.",
  ],
  [
    "Split a shared bill",
    "Splits → +: add people and the currency, then add expenses (even, by shares or exact). " +
      "Your share lands in Transactions; press Record on a settle-up line once it is paid.",
  ],
  [
    "Keep a loan or investment",
    "Finances → Loans or Investments → +: name the person, the amount and the terms. Open it " +
      "to record each repayment or return; the app works out the interest and what is due.",
  ],
  [
    "Review your month",
    "Summary: income, spending, net and savings rate, category bars, 12 months of spending, " +
      "loan payments due soon, open splits, and a calendar: pick any day for its transactions.",
  ],
  [
    "Archive and back up",
    "A record's ⋯ menu archives it, hiding it without losing it; the filter menu shows the " +
      "archive. Settings → Make a backup saves everything in one file.",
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
          Chat, type the rate.
        </li>
        <li>Settings → Make a backup saves everything in one file you can restore later.</li>
      </ul>
      <BlockTitle>What’s new</BlockTitle>
      <ul className="flex flex-col gap-3">
        {CHANGES.map((c) => (
          <li key={c.v} className="text-sm">
            <span className="flex items-center gap-2">
              <Pill text={c.v} colour="purple" />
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
          {size} · {plural(ctx.data.transactions.length, "transaction")} ·{" "}
          {plural(ctx.data.groups.length, "split")}
        </Row>
        <Row label="Storage key">
          <code className="text-sm">{STORAGE_KEY}</code>
        </Row>
      </Rows>
    </>
  );
}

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
      {touch && (
        <>
          <BlockTitle>On a phone or tablet</BlockTitle>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
            <li>Switch tabs from the glass dock at the bottom.</li>
            <li>The messenger’s Back closes what is open: a menu, a pane, a record’s page.</li>
          </ul>
        </>
      )}
    </>
  );
}

export function InfoSheets({ ctx, nav }: { ctx: Ctx; nav: Nav }) {
  const about = useLatest(nav, (n) => (n?.kind === "about" ? n : null));
  const help = useLatest(nav, (n) => (n?.kind === "help" ? n : null));
  const close = <GlassDialogClose variant="solid">Done</GlassDialogClose>;
  return (
    <>
      <Sheet open={about.open} title="About" onClose={() => ctx.go(null)} footer={close}>
        <AboutBody ctx={ctx} />
      </Sheet>
      <Sheet open={help.open} title="Help" onClose={() => ctx.go(null)} footer={close}>
        <HelpBody />
      </Sheet>
    </>
  );
}
