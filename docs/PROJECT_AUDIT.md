# Project audit: the original hackathon build

Audited revision: `6479303` (still available in git history). Read-only review of every tracked file, plus
the app built and run locally. Numbers below come from executing the original `src/agents/index.js`.

## What it was

A client-only React 18 + Vite single-page app with four calculators for Indian users: Money Health Score,
FIRE planner, tax regime comparison and a mutual-fund portfolio reader. The idea and the market (India, INR,
salaried earners) are sound. The implementation does not support the claims made about it.

| Area | Finding |
|---|---|
| AI / LLM | None. `SupervisorAgent.dispatch` is a `switch` statement behind a 600 ms `setTimeout` that "mimics real agent latency". No model, prompt or API call exists. |
| Backend / API | None. |
| Database | None. Everything is lost on refresh. |
| Authentication | None. |
| Personal data | Not used. Each page starts from hard-coded example numbers. |
| Tests | None. |
| Deployment | Static Vercel site, no GitHub deployment integration recorded. |

## Calculation defects (reproduced)

| # | Defect | Evidence |
|---|---|---|
| C1 | **Tax cliff.** No marginal relief on the section 87A rebate, so ₹1,000 more salary costs ₹62,556. | Gross ₹12,75,000 → ₹0; gross ₹12,76,000 → ₹62,556. Correct answer: ₹1,040. |
| C2 | **No surcharge** above ₹50 lakh. | Gross ₹60 lakh → ₹14,11,800; the 10% surcharge is missing. |
| C3 | **"XIRR" is not XIRR.** It is `(value / invested)^(1/3) - 1` for every portfolio, whatever the dates. Redemptions are ignored. | Demo portfolio always shows 10.06%. Actual XIRR is 10.76% if valued on 31 Dec 2024 and 7.34% if valued on 31 Mar 2026. |
| C4 | **FIRE maths disagrees with itself.** The required SIP assumes end-of-month deposits, the projection assumes start-of-month; the lump sum compounds yearly at 12% while the SIP compounds at 12.68% effective. | Default inputs: target ₹5,77,28,438 but the projection reaches ₹5,82,57,577. |
| C5 | **Division by zero.** | Retirement age equal to current age → SIP of `Infinity`. Zero income → health score `NaN`. |
| C6 | Health score is partly invented. | "Tax efficiency" is the constant 70. The "savings" input is collected and never used. A 30% EMI ratio, described as healthy, scores 40/100. |
| C7 | HRA is subtracted exactly as typed, with no exemption rule; senior-citizen slabs and 80D limits are missing. | `computeComparison` |

## Product and UI weaknesses

- The "Dashboard" is a landing page: hero, marketing numbers, links. It contains no user data.
- Unsupported claims are presented as fact ("95% of Indians", "₹6,300 Crore unlocked", "world-class guidance").
- "Compliance Agent" is a static disclaimer string; its `validate()` is never called.
- Advice text recommends products ("Invest in ELSS, PPF, or NPS") without any suitability check.
- Direct links such as `/tax` depend on an SPA rewrite rule that the repository does not contain.
- Form labels are not associated with their inputs; low-contrast captions; no error states for bad numbers.
- `public/sample-cas.json` and `public/mock-cas-statement.json` duplicate each other.

## Dependencies

`npm audit` on the original lockfile: 14 advisories (1 critical, 6 high, 6 moderate, 1 low).

## Live site check

Checked on 26 December 2026 at `ai-money-mentor-sooty.vercel.app`, after the rebuild was finished.

- It serves the hackathon version audited here.
- Opening `/tax` directly returns 404; the page works only through links inside the app.
- Defect C1 is reproducible there: ₹12.75 lakh shows ₹0 tax and ₹12.76 lakh shows ₹62,556.

## Verdict: rebuild

There is no server, data model or AI to refactor. What carries over is the product idea, the Indian market focus
and four topics, re-implemented correctly: health score (now computed from real records), tax comparison,
retirement planning and SIP maths. The CAS portfolio reader is dropped: it needs a JSON format that people do not
receive, and portfolio analysis pulls the product towards investment advice.
