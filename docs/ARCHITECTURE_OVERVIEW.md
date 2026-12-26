# Architecture overview: before and after

Written during the audit. The current design is described in [ARCHITECTURE.md](../ARCHITECTURE.md).

## Before (revision `6479303`)

```mermaid
flowchart LR
  B[Browser: React + Vite] --> S["dispatch(): switch statement + 600 ms delay"]
  S --> F[Calculator functions]
  F --> B
```

Everything ran in the browser: no server, storage, accounts or model. The five "agents" were groups of functions.

## After

```mermaid
flowchart LR
  B[Browser] -->|pages, JSON, SSE| N[Next.js on Vercel]
  N -->|SQL| P[(PostgreSQL)]
  N -.->|only with a server key and the user's consent| L[Language model API]
```

| | Before | After |
|---|---|---|
| State | Lost on refresh | PostgreSQL with constraints and migrations |
| Users | None | Accounts, server-side sessions, isolation by user |
| Calculations | Defects C1 to C7 in the audit | One tested library shared by pages, API and mentor |
| "AI" | None | Tool-calling mentor with checked figures and a built-in fallback |
| Tests | None | Unit, integration on PostgreSQL, browser |
