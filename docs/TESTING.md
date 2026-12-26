# Testing

| Suite | Command | Covers | Needs |
|---|---|---|---|
| Unit | `npm run test:unit` | Finance maths, tax, dates, money, CSV, quick entry, figure checks | Nothing |
| Integration | `npm run test:integration` | API, isolation, sessions, concurrency, analytics, mentor, provider adapters | PostgreSQL, database `amm_test` |
| Browser | `npm run test:e2e` | User journeys, phone layout, automated WCAG 2.2 AA scan of every page in both themes, security headers | `npm run build` first, database `amm_e2e`, Chromium |

`npm test` runs the first two. `docker compose up -d` creates all the databases. The integration setup **wipes** its database, and refuses to run on one whose name does not end in `_test`.

## Where expected values come from

- **EMI:** published reducing-balance values, for example ₹10 lakh, 10%, 10 years: ₹13,215.07. Schedules must repay exactly the principal.
- **Growth and retirement:** closed-form results checked against month-by-month simulation.
- **Tax:** hand-worked cases for each regime, including the marginal relief boundary: ₹12.75 lakh salary gives ₹0 and ₹12.76 lakh gives ₹1,040. The original version said ₹62,556.
- **Mentor:** answers are compared with direct database totals.

## Do the tests notice mistakes?

Fourteen bugs were introduced one at a time (a wrong monthly rate, no marginal relief, a missing user filter, and so on). Eleven were caught at first. The three that were missed included bills not being subtracted from "left to spend"; tests were added for all three.

## Not covered

Live language model calls, load testing, and browsers other than Chromium.
