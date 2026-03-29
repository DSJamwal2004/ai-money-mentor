# 🏗️ Architecture Document — AI Money Mentor

**ET AI Hackathon 2026 | Problem Statement 9**

---

## System Overview

AI Money Mentor uses a **Supervisor Pattern multi-agent architecture**. A central Supervisor Agent receives user requests, routes them to specialized sub-agents, and returns consolidated responses to the UI.

---

## 🔁 Autonomous Execution

All agents operate independently once triggered by the Supervisor Agent.
No manual intervention is required — each agent computes, validates, and returns results automatically, simulating real-world agentic AI workflows.

---

## Agent Roles

| Agent                        | Responsibility                                            | Key Functions                                    |
| ---------------------------- | --------------------------------------------------------- | ------------------------------------------------ |
| **Supervisor Agent**         | Orchestrates all tasks; single entry point from UI        | `dispatch(task, payload)`                        |
| **Financial Planning Agent** | Computes health scores and FIRE projections               | `computeMoneyHealthScore()`, `computeFIREPlan()` |
| **Tax Agent**                | Handles FY 2025-26 regime comparison & deduction logic    | `computeComparison()`, `calculateTax()`          |
| **Data Parsing Agent**       | Parses CAMS / KFintech CAS JSON statements                | `parseCASData()`, `getMockCASData()`             |
| **Compliance Agent**         | Validates outputs against risk rules; appends disclaimers | `validate()`                                     |

---

## 🧠 Why Multi-Agent Architecture?

* Separation of concerns (each agent handles a specific domain)
* Improved reliability via Compliance Agent guardrails
* Easy extensibility — new agents can be added without modifying core logic
* Enables future parallel execution (Antigravity-style orchestration)

---

## Architecture Diagram (Mermaid)

```mermaid
flowchart TD
    UI[React Frontend]
    UI -->|user input| SA[Supervisor Agent]

    SA -->|money_health| FPA[Financial Planning Agent]
    SA -->|fire_plan| FPA
    SA -->|tax_comparison| TA[Tax Agent]
    SA -->|parse_portfolio| DPA[Data Parsing Agent]
    SA -->|compliance_check| CA[Compliance Agent]

    FPA -->|health score + suggestions| SA
    TA -->|tax diff + suggestions| SA
    DPA -->|parsed holdings + XIRR| SA
    CA -->|warnings + disclaimer| SA

    SA -->|final result| UI

    style SA fill:#D97706,color:#fff
    style FPA fill:#10B981,color:#fff
    style TA fill:#3B82F6,color:#fff
    style DPA fill:#8B5CF6,color:#fff
    style CA fill:#EF4444,color:#fff
```

---

## Data Flow

```mermaid
sequenceDiagram
    participant User
    participant UI as React UI
    participant Sup as Supervisor Agent
    participant FPA as Financial Planning Agent
    participant CA as Compliance Agent

    User->>UI: Submits financial form
    UI->>Sup: dispatch("money_health", payload)
    Sup->>FPA: computeMoneyHealthScore(payload)
    FPA-->>Sup: { scores, overall, suggestions }
    Sup->>CA: validate({ equity_pct, emergency_months })
    CA-->>Sup: { approved, warnings }
    Sup-->>UI: Combined result
    UI->>User: Score ring + suggestions + disclaimer
```

---

## 🔄 Example User Flow

1. User enters financial data in UI
2. Supervisor Agent interprets request
3. Financial Planning Agent computes results
4. Compliance Agent validates outputs
5. Final response is rendered instantly in UI

👉 End-to-end execution completes in under 2 seconds

---

## Feature-to-Agent Mapping

```
Money Health Score
└── Supervisor → Financial Planning Agent → Compliance Agent

FIRE Planner
└── Supervisor → Financial Planning Agent

Tax Wizard
└── Supervisor → Tax Agent

Portfolio X-Ray
└── Supervisor → Data Parsing Agent → Compliance Agent
```

---

## Data Schemas

### CAS Statement (casparser standard)

```json
{
  "investor": { "name": "...", "pan": "...", "email": "..." },
  "folios": [
    {
      "amc": "Mirae Asset",
      "schemes": [
        {
          "scheme": "Mirae Asset Large Cap Fund - Direct Growth",
          "category": "Large Cap",
          "units": 340.5,
          "nav": 98.45,
          "transactions": [
            { "type": "sip", "amount": 5000, "date": "2022-01-10" }
          ]
        }
      ]
    }
  ]
}
```

### Health Score Payload

```json
{
  "income": 80000,
  "expenses": 40000,
  "emi": 10000,
  "savings": 200000,
  "investments": 300000,
  "emergencyFund": 150000,
  "insuranceCover": 5000000
}
```

### Tax Comparison Payload

```json
{
  "grossSalary": 1200000,
  "investments": {
    "sec80C": 100000,
    "sec80D": 15000,
    "hra": 120000,
    "nps": 30000
  }
}
```

---

## Health Score Dimensions & Weights

| Dimension      | Weight | Benchmark             |
| -------------- | ------ | --------------------- |
| Emergency Fund | 20%    | 6× monthly expenses   |
| Insurance      | 15%    | 10× annual income     |
| Investments    | 20%    | 2× annual income      |
| Debt Health    | 20%    | EMI < 30% of income   |
| Savings Rate   | 20%    | ≥ 20% of income       |
| Tax Efficiency | 5%     | Optimal regime chosen |

---

## FIRE Calculation Logic

```
FIRE Number = (Monthly Expenses × inflation^years) × 12 × 25
Monthly SIP = [FIRE Number - existing corpus × (1+r)^years] × r / [(1+r)^n - 1]

Where:
  r = 12% annual return
  n = years × 12 months
  Inflation = 6% p.a.
```

---

## Tax Slab Logic (FY 2025-26)

### New Regime (Default)

| Income Range       | Rate                  |
| ------------------ | --------------------- |
| 0 – ₹4L            | 0%                    |
| ₹4L – ₹8L          | 5%                    |
| ₹8L – ₹12L         | 10%                   |
| ₹12L – ₹16L        | 15%                   |
| ₹16L – ₹20L        | 20%                   |
| ₹20L – ₹24L        | 25%                   |
| Above ₹24L         | 30%                   |
| Section 87A        | Income ≤ ₹12L → 0 tax |
| Standard Deduction | ₹75,000               |

### Old Regime

| Income Range | Rate |
| ------------ | ---- |
| 0 – ₹2.5L    | 0%   |
| ₹2.5L – ₹5L  | 5%   |
| ₹5L – ₹10L   | 20%  |
| Above ₹10L   | 30%  |

---

## Error Handling

* Compliance Agent validates all outputs
* Safe fallback for invalid inputs
* JSON parsing errors handled gracefully
* UI includes loading states for async simulation

---

## 📈 Scalability

* Stateless agents enable horizontal scaling
* API-based execution supports parallel processing
* Ready for LLM integration (Claude, Gemini)

---

## 🔮 Future Extensions

* Real-time market data integration
* Bank account aggregation (AA framework)
* Claude API for conversational finance
* Voice-based assistant

---

## Technology Choices

| Layer       | Choice                    | Reason                  |
| ----------- | ------------------------- | ----------------------- |
| Frontend    | React + Vite              | Fast development        |
| Styling     | Tailwind CSS              | Rapid UI building       |
| Charts      | Recharts                  | Financial visualization |
| Routing     | React Router              | SPA navigation          |
| Agent Logic | Modular JavaScript agents | Lightweight, extensible |
| Deployment  | Vercel                    | Instant deployment      |

