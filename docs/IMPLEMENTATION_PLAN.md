# Implementation plan

## Product

One loop: **record → understand → plan → ask.** A feature is included only if it feeds that loop.

| Included | Why |
|---|---|
| Transactions, CSV import, quick-add in plain English | Everything else depends on real records |
| Monthly budgets with pace projection | Warns before the limit is crossed, not after |
| Recurring payments | Rent, SIPs and EMIs make the month forecastable |
| Goals and emergency fund | Turns the surplus into a plan |
| Debts, EMI, prepayment, SIP, retirement, tax and what-if tools | The four hackathon topics, done properly |
| Mentor | Answers questions from the user's own records, with checked figures |

| Left out | Why |
|---|---|
| Bank connection | Needs a licensed Account Aggregator integration |
| Investment or product recommendations | Requires SEBI registration |
| Portfolio X-ray | See the audit |
| Email flows (verification, reset) | Needs a mail provider; listed as a known limitation |

## Decisions

| Decision | Choice | Reason |
|---|---|---|
| Application | Next.js (App Router), TypeScript, one deployable | Same Vercel hosting as today; UI and API share types and validation |
| Database | PostgreSQL + Drizzle, SQL migrations | Relational data, aggregates in SQL, constraints as a second line of defence |
| Money | Integer paise in `bigint` | No floating-point drift |
| Auth | Email + password, argon2id, opaque server-side sessions | Revocable, no third-party account needed |
| AI | Tool-calling loop over read-only, user-scoped functions; providers: Anthropic, any OpenAI-compatible API, built-in engine | Model never does arithmetic or sees another user; the app still works with no key |
| AI trust | Every figure in an answer is checked against tool output | Prevents invented numbers from reaching the user silently |
| Charts | Recharts, palette checked for colour-blind separation | |
| Tests | Vitest (unit, integration on real Postgres), Playwright | |

## Sequence

1. Finance engine with reference tests
2. Schema, migrations, auth, API
3. Mentor: tools, grounding, providers
4. Interface
5. Integration and browser tests, CI
6. Documentation and deployment preparation
