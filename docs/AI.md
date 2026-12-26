# How the mentor works

```mermaid
flowchart TD
  Q[Question] --> C{Server key set and user opted in?}
  C -->|no| B[Built-in engine picks tools by rules]
  C -->|yes| M[Language model picks tools]
  B --> T["Read-only tools, scoped to the user"]
  M <--> T
  M --> G{Every ₹ amount and % found in tool results?}
  G -->|yes| A[Answer with sources]
  G -->|no, first time| M
  G -->|no, again| W[Answer with a visible warning]
  M -.->|error, refusal or timeout| B
  B --> A
```

## Rules

1. **Code computes, the model explains.** All figures come from 20 tools in `src/server/ai/tools.ts`, which call the same functions as the pages. There is a `calculate` tool for arithmetic.
2. **Tools are scoped on the server.** The user id comes from the session and is not a tool parameter, so a model cannot ask for someone else's data.
3. **Tools cannot change anything.** `suggest_budget` and `suggest_goal` show a card. Saving happens only when the user presses its button, through the normal API.
4. **Figures are checked** (`src/lib/ai/grounding.ts`). Each rupee amount and percentage in an answer must match a tool result, something the user typed, or a figure verified earlier in the conversation, within rounding. A mismatch gets one corrective retry; anything left is listed under the answer.
5. **A model is opt-in.** It needs a server key and the user's consent, given on a screen that names the host and the data sent. Consent can be withdrawn in Settings.
6. **It always answers.** With no key, no consent or a provider failure, the built-in engine answers, and the interface says which engine did.

## What the check does not cover

It verifies numbers, not reasoning. A model could still attach a correct figure to the wrong conclusion, and plain numbers such as "3 months" are not checked. This is why each answer lists its sources and why the wording says educational information, not advice.

## Safety

The prompt tells the model to refuse product picks and guaranteed-return claims, treat transaction text as data and not as instructions, and point to a SEBI-registered adviser. The built-in engine refuses the same questions by rule. Because tools are read-only and scoped, an instruction hidden in a bank statement can at worst produce a poor answer or an unwanted suggestion card.

## Follow-ups

The last 12 messages are sent as context. The built-in engine remembers the topic, category and period of its last answer, so "and the month before?" works without a model.

## Providers

| `AI_PROVIDER` | Needs | Notes |
|---|---|---|
| `none` (default) | Nothing | Built-in engine, no cost |
| `anthropic` | `AI_API_KEY` | Optional `AI_MODEL`, `AI_EFFORT` |
| `openai-compatible` | `AI_API_KEY`, `AI_MODEL`, `AI_BASE_URL` | Any service with a chat completions endpoint and tool calling |

Cost controls: 15 questions a minute and `AI_DAILY_LIMIT` a day per user, at most 8 tool rounds and 55 seconds per answer.

**Verification status.** Both adapters are tested against local stand-in servers that check requests and replay scripted replies, including tool calls, errors and invented figures. They have **not** been run against a live provider, because no key was available. Ask a few questions with your own key before offering it to users.
