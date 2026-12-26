import Link from "next/link";
import { Logo } from "@/components/bits";
import { DemoButton, TryIt } from "@/components/landing";
import { buttonClass } from "@/components/button-class";
import { today } from "@/lib/dates";
import { currentSession } from "@/server/current-user";

const DOES = [
  ["Import a statement, not a password", "Load a CSV from your bank. You check every row and its category first, and rows you already have are left out. We never ask for a bank login."],
  ["Budgets that warn you in time", "Each budget shows where the month is heading, so you hear about it on the 12th and not on the 30th."],
  ["Bills counted before you spend", "Rent, EMIs, SIPs and subscriptions are set aside from the start, so the amount left is really yours to use."],
  ["Plans with the working shown", "Loan prepayment, savings growth, debt payoff, retirement and both tax regimes, using Indian conventions and stated assumptions."],
];
const PROMISES = [
  ["Your data stays yours", "Download all of it or delete all of it in Settings, at any time."],
  ["AI is your choice", "The mentor works without a language model. If you turn one on, you are told first what is sent and where."],
  ["Education, not advice", "It explains and compares. It does not recommend investments, promise returns or move money."],
];

export default async function Landing() {
  const session = await currentSession();
  return (
    <>
      <div className="on-hero bg-hero text-white">
        <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-5 sm:px-8">
          <Logo light />
          <nav aria-label="Account" className="flex items-center gap-1 whitespace-nowrap">
            {session ? <Link href="/dashboard" className="rounded-[10px] px-3 py-2.5 font-semibold hover:bg-white/10">Open your overview</Link> : <Link href="/login" className="rounded-[10px] px-3 py-2.5 font-semibold hover:bg-white/10">Sign in</Link>}
          </nav>
        </header>
        <main className="mx-auto grid max-w-6xl items-center gap-x-14 gap-y-10 px-5 pb-16 pt-8 sm:px-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:pb-24 lg:pt-14">
          <div>
            <h1 className="max-w-[13ch] !text-[clamp(2.5rem,6.4vw,4.5rem)] !font-bold !leading-[1.02] tracking-tight">Know what’s left before you spend it.</h1>
            <p className="mt-6 max-w-[46ch] text-xl leading-relaxed text-hero-soft">A money tracker for India that sets your bills aside first, then tells you what you can spend. Ask it anything about your own records.</p>
            <div className="mt-8 flex flex-wrap items-start gap-3"><DemoButton /><Link href="/signup" className="inline-flex min-h-12 items-center rounded-[10px] border border-white/40 px-6 font-semibold transition-colors hover:bg-white/10">Create an account</Link></div>
            <p className="mt-4 text-hero-soft">The demo is a private copy with made-up data. No sign-up needed.</p>
          </div>
          <TryIt today={today()} />
        </main>
      </div>

      <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-24">
        <h2 className="max-w-[24ch] !text-3xl sm:!text-4xl">What it does with your month</h2>
        <dl className="mt-10 grid gap-x-14 gap-y-9 md:grid-cols-2">{DOES.map(([t, d]) => <div key={t} className="border-t-2 border-ink pt-4"><dt className="wide text-lg font-semibold">{t}</dt><dd className="mt-1.5 max-w-[54ch] text-muted">{d}</dd></div>)}</dl>
      </section>

      <section className="border-y bg-surface">
        <div className="mx-auto grid max-w-6xl gap-x-14 gap-y-10 px-5 py-16 sm:px-8 lg:grid-cols-2 lg:py-24">
          <div>
            <h2 className="max-w-[20ch] !text-3xl sm:!text-4xl">A mentor that shows its sums</h2>
            <p className="mt-5 max-w-[52ch] text-lg text-muted">Answers are worked out from your entries, budgets and goals by tested code. If a language model writes the answer, every rupee amount in it is compared with your records, and anything that does not match is flagged.</p>
          </div>
          <figure className="space-y-4">
            <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-brand px-4 py-2.5 text-on-brand">How much did I spend on food last month?</p>
            <div className="rounded-2xl border p-5">
              <p>You spent <strong className="font-semibold">₹6,840</strong> on Eating out in 11 entries. That is ₹1,210 more than the month before.</p>
              <p className="mt-3 border-t pt-3 text-sm text-muted">Used: spending on Eating out, last month and the month before</p>
            </div>
            <figcaption className="text-sm text-muted">Example with made-up numbers. Open the demo to ask your own.</figcaption>
          </figure>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-24">
        <dl className="grid gap-10 md:grid-cols-3">{PROMISES.map(([t, d]) => <div key={t}><dt className="wide text-lg font-semibold">{t}</dt><dd className="mt-1.5 text-muted">{d}</dd></div>)}</dl>
        <div className="mt-14 flex flex-wrap items-center justify-between gap-6 border-t pt-8"><p className="wide text-2xl font-bold">See a full month in under a minute.</p><div className="flex flex-wrap gap-3"><DemoButton kind="primary" /><Link href="/signup" className={buttonClass("quiet", "!min-h-12 !px-6")}>Create an account</Link></div></div>
      </section>
      <footer className="border-t"><p className="mx-auto max-w-6xl px-5 py-8 text-sm text-muted sm:px-8">AI Money Mentor gives educational information, not financial, investment or tax advice. It is not a SEBI-registered adviser and does not hold money.</p></footer>
    </>
  );
}
