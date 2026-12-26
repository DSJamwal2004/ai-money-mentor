# AI Money Mentor

A budgeting and money-education app for people in India. It sets your bills aside first, tells you what is left to spend, and answers questions from your own records.

![Overview: what is left this month, spending by category and things worth a look](docs/screenshots/overview.png)

**Live site:** https://ai-money-mentor-sooty.vercel.app (shows the original hackathon version until this one is [deployed](docs/DEPLOYMENT.md))

## What it does

| | |
|---|---|
| **Overview** | What is left this month and per day, after every scheduled bill |
| **Entries** | Type `450 swiggy yesterday`, or import a bank CSV with category suggestions, duplicate detection and undo |
| **Budgets** | Monthly limits with a month-end projection, so the warning comes early |
| **Goals and recurring** | Monthly amount needed, pace, emergency fund sizing; rent, salary and SIPs that record themselves |
| **Plan** | What-if, loan EMI and prepayment, savings growth, targets, debt payoff, retirement, old and new tax regimes |
| **Mentor** | Questions in plain English, answered from your data with sources, follow-ups and suggestions you confirm |
| **Your data** | Export everything, delete everything |

<p>
  <img src="docs/screenshots/mentor.png" alt="The mentor answers with figures, sources and a budget suggestion" width="70%">
  <img src="docs/screenshots/phone-dark.png" alt="The overview on a phone in dark mode" width="25%">
</p>

## What makes the mentor different

- **Tested code does the maths.** The mentor calls 20 read-only tools that use the same functions as the pages.
- **Figures are checked.** Every rupee amount and percentage a language model writes is compared with those results. Anything unmatched is sent back once, then flagged to the user.
- **A model is optional.** Without a key or the user's consent, a built-in engine answers. No data leaves the server.

Details and limits: [docs/AI.md](docs/AI.md).

## Run it

You need Node 22 and Docker (or your own PostgreSQL).

```bash
git clone https://github.com/DSJamwal2004/ai-money-mentor.git && cd ai-money-mentor
```

```bash
npm install && cp .env.example .env.local && docker compose up -d --wait
```

```bash
DATABASE_URL=postgres://amm:amm@localhost:5432/amm npm run db:migrate && npm run dev
```

Open http://localhost:3000 and choose **Open the demo** for a private account with made-up data.

## Built with

Next.js 16, React 19, TypeScript, Tailwind CSS 4, PostgreSQL, Drizzle, Zod, Recharts, Vitest and Playwright.

## Documentation

| | |
|---|---|
| [Architecture](ARCHITECTURE.md) | Structure, decisions, security, known limits |
| [Database](docs/DATABASE.md) | Tables, rules, migrations |
| [API](docs/API.md) | Endpoints and errors |
| [Mentor](docs/AI.md) | Tools, figure checks, providers |
| [Testing](docs/TESTING.md) | Suites and where expected values come from |
| [Deployment](docs/DEPLOYMENT.md) | Vercel steps, checks, rollback |
| [Project audit](docs/PROJECT_AUDIT.md), [plan](docs/IMPLEMENTATION_PLAN.md), [risks](docs/RISK_REGISTER.md) | How the rebuild was decided |

## Origin

Started at the ET AI Hackathon 2026 as a set of browser-only calculators ([demo video](https://drive.google.com/file/d/1uDfmjqPjY2qxdXPOcbgdyZA954uN2GAE/view?usp=sharing), code at revision `6479303`). This version is a full rebuild; the audit explains why.

## Please note

Educational information, not financial, investment or tax advice. AI Money Mentor is not a SEBI-registered adviser, does not connect to bank accounts and does not move money. Projections are estimates and returns are never guaranteed.

[MIT licence](LICENSE)
