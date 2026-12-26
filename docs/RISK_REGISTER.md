# Risk register

| # | Risk | Impact | Mitigation | Status |
|---|---|---|---|---|
| R1 | Mentor states an invented figure | High | Tools compute; every ₹ amount and percentage in an answer is matched to tool output; one corrective retry, then a visible warning | Mitigated; the check covers figures, not reasoning |
| R2 | One user reads another's records | High | Every query is scoped to the session's user; composite foreign keys reject cross-user references; isolation tests on each resource | Mitigated |
| R3 | Financial data sent to a model provider without consent | High | Off by default; explicit per-user opt-in; built-in engine runs locally otherwise | Mitigated |
| R4 | Output is read as licensed advice | High | Educational wording, no product recommendations, disclaimer beside the mentor and tax tool | Mitigated |
| R5 | Tax rules change | Medium | Rules are data keyed by financial year, with the year shown in the UI | Needs a yearly update |
| R6 | Prompt injection through transaction descriptions | Medium | Tools are read-only; the mentor can only *propose* a change, which the user must confirm | Mitigated |
| R7 | Credential stuffing | Medium | Per-account and per-address rate limits, constant-work login | Mitigated |
| R8 | No password reset or email verification | Medium | Documented; needs a mail provider | Open |
| R9 | Deploying to production without a database | High | The build stops before publishing if `DATABASE_URL` is missing, so the old site stays up; checklist in `DEPLOYMENT.md` | Mitigated; deployed 26 December 2026 |
| R10 | AI usage cost | Medium | No key by default; daily per-user message cap; bounded tool rounds | Mitigated |
| R11 | Demo accounts pile up | Low | Expire after 24 hours; removed when new demos start | Mitigated |
