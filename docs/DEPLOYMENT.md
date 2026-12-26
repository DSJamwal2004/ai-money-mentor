# Deployment (Vercel + PostgreSQL)

The old site was static. This version needs a database, so **set `DATABASE_URL` in Vercel before the first production deployment.** Without it the build stops at the migration step, and Vercel keeps serving the previous deployment.

## 1. Create a database

Any PostgreSQL works. Neon has a free plan; check its current limits. Put it in Singapore, because `vercel.json` runs the functions there (`sin1`). To use another region, change both: each page makes several queries, so a distant database makes every page slow. Copy two addresses: pooled and direct.

## 2. Set environment variables in Vercel

| Name | Environment | Value |
|---|---|---|
| `DATABASE_URL` | Production | Pooled address |
| `DATABASE_URL_UNPOOLED` | Production | Direct address, used for migrations |
| `AI_PROVIDER` | Production | `none`, or see [AI.md](AI.md) |

Give Preview its own database, or leave it without one. Never point Preview at the production database. Previews do not run migrations; for a separate preview database run `npm run db:migrate` against it yourself.

## 3. Try it on a preview first

```bash
npx vercel link
```

```bash
npx vercel
```

Open the preview address, then `/api/v1/health`. It should say `"database":"ok"`.

## 4. Go to production

```bash
npx vercel --prod
```

`vercel.json` sets the framework to Next.js (the project was created as Vite) and runs `npm run vercel-build`: migrations, then the build. If the project settings override the output directory, clear that field.

## 5. Check

1. `/api/v1/health` is ok.
2. Open the demo: the overview shows figures and charts.
3. Create an account, add an entry, sign out and in again.
4. Ask the mentor a question.

## Roll back

In Vercel, open the previous deployment and choose Promote (or Instant Rollback). The database is not touched. There is only one migration so far, so no version needs an older schema.

## Look after it

- **Backups:** check the restore window of your database plan. The app also lets each user export their data.
- **Logs:** JSON lines. Search for `"level":"error"`; `ai_provider_failed` means the mentor fell back to its built-in rules.
- **Each year:** add the new financial year to `TAX_YEARS` in `src/lib/finance/tax.ts`, with tests.

## Elsewhere

Any Node 22 host works: `npm ci`, `npm run db:migrate`, `npm run build`, `npm start`, behind HTTPS.
