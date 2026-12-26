# Architecture

One Next.js application serves the pages, the JSON API and the mentor. PostgreSQL is the only other required service.

```mermaid
flowchart TB
  subgraph Browser
    UI[React components]
  end
  subgraph Next.js server
    Pages[Server-rendered pages]
    API["/api/v1 routes via route()"]
    Mentor[Mentor: tools, grounding, providers]
    Core["Analytics and recurring (src/server)"]
    Fin["Finance library (src/lib/finance)"]
  end
  DB[(PostgreSQL)]
  LLM[Language model, optional]
  UI --> API
  Pages --> Core
  API --> Core
  API --> Mentor
  Mentor --> Core
  Mentor --> Fin
  UI --> Fin
  Core --> Fin
  Core --> DB
  Mentor -.-> LLM
```

| Path | Holds |
|---|---|
| `src/lib` | Pure code with no I/O: money, dates, CSV, quick entry, finance maths, figure checking, shared Zod schemas |
| `src/db` | Drizzle schema and connection |
| `src/server` | Everything that touches the database or secrets; marked `server-only` |
| `src/app/api/v1` | Thin route handlers |
| `src/app/(app)`, `src/components` | Pages and interface |

## Decisions that shape the code

**Money is integer paise.** Rupees exist only in forms, display and mentor tools. Dates are `YYYY-MM-DD` strings, and "today" is the date in India, whatever the server's time zone.

**One place for each number.** The overview, the API and the mentor call the same functions in `src/server/analytics.ts`, so they cannot disagree.

**Money set aside is not spending.** Categories belong to needs, wants or "set aside" (SIPs, deposits). The last group reduces what is left to spend but is not counted as spending.

**Left to spend** = income received and due − spending − money set aside − scheduled payments still to come. With no income this month, the average of recent months is used and labelled.

**Recurring payments post when the app is opened,** not by a scheduler. A row lock and a unique index on (rule, date) make concurrent posting safe.

**Budgets are "from this month on".** Changing a limit leaves earlier months as they were.

## Security

| Concern | Measure |
|---|---|
| Passwords | argon2id (19 MiB, 2 passes); login does equal work for unknown accounts |
| Sessions | Random 256-bit token, stored only as a SHA-256 hash; HttpOnly, SameSite=Lax, Secure on HTTPS; 30 days sliding; password change ends other sessions |
| Isolation | Every query filters on the session's user; foreign keys on `(user_id, category_id, kind)` reject cross-user references in the database itself |
| Cross-site requests | SameSite cookie, `Origin` and `Sec-Fetch-Site` checks on every write |
| Scripts | Content Security Policy with a nonce per page, no `unsafe-inline` or `unsafe-eval` for scripts |
| Input | Zod validation, body size limits, parameterised SQL |
| Files | CSV only, 1 MB and 5,000 rows, parsed as text and never stored; exports neutralise spreadsheet formulas |
| Abuse | Rate limits stored in PostgreSQL, so they hold across server instances |
| Logs | Structured, without amounts, descriptions, questions or credentials |
| Data rights | Full JSON and CSV export; account deletion cascades to every table |

Rate limits identify signed-out visitors by the first `X-Forwarded-For` address. Vercel sets this header itself. Behind another proxy, make sure clients cannot set it.

## Known limits

- No email verification or password reset, because that needs a mail provider.
- One currency (INR) and one user per account.
- CSV import only; PDF and Excel statements must be converted first.
- Duplicate detection compares date, amount and merchant, so the same payment described differently by two sources is not recognised.
- Expired demo accounts are removed the next time someone signs in or opens a demo.
