# Database

PostgreSQL 16 (any version from 14 should work; only 16 is tested). Schema: `src/db/schema.ts`. Migrations: `drizzle/`.

```mermaid
erDiagram
  users ||--|| profiles : has
  users ||--o{ sessions : has
  users ||--o{ categories : owns
  users ||--o{ transactions : owns
  users ||--o{ recurring_rules : owns
  users ||--o{ budgets : owns
  users ||--o{ goals : owns
  users ||--o{ debts : owns
  users ||--o{ imports : owns
  users ||--o{ conversations : owns
  users ||--o{ audit_log : has
  categories ||--o{ transactions : classifies
  categories ||--o{ budgets : limits
  recurring_rules ||--o{ transactions : posts
  imports ||--o{ transactions : created
  goals ||--o{ goal_contributions : has
  conversations ||--o{ messages : has
```

| Table | Purpose | Worth knowing |
|---|---|---|
| `users` | Sign-in | Email unique ignoring case. Demo users have no password and an expiry |
| `profiles` | Optional facts and preferences | Null means "not told", never zero |
| `sessions` | Signed-in devices | Token hash only |
| `categories` | Per user | Archived, not deleted |
| `transactions` | Income and expenses | `amount_paise > 0`; `kind` gives the direction; `source` is manual, import or recurring |
| `recurring_rules` | Rent, salary, SIPs | `posted` counts occurrences already recorded |
| `budgets` | Limit from a month onwards | Latest row at or before a month applies; 0 ends a budget |
| `goals`, `goal_contributions` | Savings goals | Balance is the sum of contributions |
| `debts` | Loans and cards | Used by the payoff planner and the health score |
| `imports` | Statement imports | Deleting one removes its entries (undo) |
| `conversations`, `messages` | Mentor history | `meta` stores sources, the figure check and proposals |
| `audit_log` | Security events | Actions only, no financial data |
| `rate_limits` | Counters | Short-lived |

Amounts are `bigint` paise. Every user-owned table references `users` with `ON DELETE CASCADE`.

## Changing the schema

```bash
npm run db:generate
```

```bash
npm run db:migrate
```

The first writes a SQL file from `schema.ts`: read it before committing. The second applies pending files under an advisory lock.
