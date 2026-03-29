// ============================================================
// MULTI-AGENT SYSTEM — AI Money Mentor
// Implements: Supervisor, Financial Planning, Tax, Data Parsing, Compliance Agents
// ============================================================

// ── COMPLIANCE GUARDRAIL AGENT ────────────────────────────────
export const ComplianceAgent = {
  name: "Compliance Agent",
  validate(data) {
    const warnings = [];
    if (data.equity_pct > 90) warnings.push("Equity allocation >90% is high-risk. Consider diversifying.");
    if (data.debt_pct > 0 && data.age > 60 && data.equity_pct > 60)
      warnings.push("Equity allocation >60% is not recommended for age 60+.");
    if (data.emergency_months < 3)
      warnings.push("Emergency fund below 3 months is a financial risk.");
    return { approved: warnings.length === 0, warnings };
  },
  disclaimer: "This tool provides educational information only. Consult a SEBI-registered financial advisor before investing.",
};

// ── DATA PARSING AGENT ────────────────────────────────────────
export const DataParsingAgent = {
  name: "Data Parsing Agent",
  parseCASData(jsonData) {
    // Parses CAMS/KFintech CAS JSON (casparser schema)
    try {
      const folios = jsonData.folios || [];
      let totalInvested = 0, totalValue = 0;
      const holdings = [];

      folios.forEach((folio) => {
        (folio.schemes || []).forEach((scheme) => {
          const invested = scheme.transactions
            ? scheme.transactions
                .filter((t) => t.type === "purchase" || t.type === "sip")
                .reduce((sum, t) => sum + Math.abs(t.amount || 0), 0)
            : 0;
          const value = (scheme.units || 0) * (scheme.nav || 0);
          totalInvested += invested;
          totalValue += value;
          holdings.push({
            scheme: scheme.scheme || "Unknown Scheme",
            amc: folio.amc || "Unknown AMC",
            units: scheme.units || 0,
            nav: scheme.nav || 0,
            value,
            invested,
            category: scheme.category || "Equity",
          });
        });
      });

      const xirr = totalInvested > 0
        ? (((totalValue / totalInvested) ** (1 / 3) - 1) * 100).toFixed(2)
        : 0; // Simplified 3-yr XIRR approximation for demo

      return { holdings, totalInvested, totalValue, xirr: parseFloat(xirr), parsed: true };
    } catch (e) {
      return { error: "Could not parse CAS data. Please upload valid JSON.", parsed: false };
    }
  },
  getMockCASData() {
    return {
      investor: { name: "Rahul Sharma", pan: "ABCDE1234F", email: "rahul@example.com" },
      folios: [
        {
          amc: "Mirae Asset",
          schemes: [
            {
              scheme: "Mirae Asset Large Cap Fund - Direct Growth",
              category: "Large Cap",
              units: 340.5,
              nav: 98.45,
              transactions: [
                { type: "sip", amount: 5000, date: "2022-01-10" },
                { type: "sip", amount: 5000, date: "2022-02-10" },
                { type: "sip", amount: 5000, date: "2022-03-10" },
                { type: "sip", amount: 5000, date: "2022-04-10" },
                { type: "sip", amount: 5000, date: "2022-05-10" },
                { type: "sip", amount: 5000, date: "2022-06-10" },
              ],
            },
          ],
        },
        {
          amc: "Parag Parikh",
          schemes: [
            {
              scheme: "Parag Parikh Flexi Cap Fund - Direct Growth",
              category: "Flexi Cap",
              units: 210.2,
              nav: 72.3,
              transactions: [
                { type: "purchase", amount: 10000, date: "2022-01-15" },
                { type: "sip", amount: 3000, date: "2022-02-15" },
                { type: "sip", amount: 3000, date: "2022-03-15" },
              ],
            },
          ],
        },
        {
          amc: "Axis",
          schemes: [
            {
              scheme: "Axis Nifty 50 Index Fund - Direct Growth",
              category: "Index",
              units: 500.0,
              nav: 41.2,
              transactions: [
                { type: "sip", amount: 2000, date: "2022-03-01" },
                { type: "sip", amount: 2000, date: "2022-04-01" },
                { type: "sip", amount: 2000, date: "2022-05-01" },
              ],
            },
          ],
        },
      ],
    };
  },
};

// ── TAX AGENT ────────────────────────────────────────────────
export const TaxAgent = {
  name: "Tax Agent",
  // 2025-26 Indian Tax Slabs
  newRegimeSlabs: [
    { min: 0,       max: 400000,  rate: 0 },
    { min: 400000,  max: 800000,  rate: 0.05 },
    { min: 800000,  max: 1200000, rate: 0.10 },
    { min: 1200000, max: 1600000, rate: 0.15 },
    { min: 1600000, max: 2000000, rate: 0.20 },
    { min: 2000000, max: 2400000, rate: 0.25 },
    { min: 2400000, max: Infinity, rate: 0.30 },
  ],
  oldRegimeSlabs: [
    { min: 0,      max: 250000,  rate: 0 },
    { min: 250000, max: 500000,  rate: 0.05 },
    { min: 500000, max: 1000000, rate: 0.20 },
    { min: 1000000, max: Infinity, rate: 0.30 },
  ],

  calculateTax(income, slabs) {
    let tax = 0;
    for (const slab of slabs) {
      if (income <= slab.min) break;
      const taxable = Math.min(income, slab.max) - slab.min;
      tax += taxable * slab.rate;
    }
    return Math.round(tax);
  },

  computeComparison(grossSalary, investments = {}) {
    const { sec80C = 0, sec80D = 0, hra = 0, nps = 0 } = investments;

    // New Regime
    const newStandardDeduction = 75000;
    const newTaxableIncome = Math.max(0, grossSalary - newStandardDeduction);
    let newTax = this.calculateTax(newTaxableIncome, this.newRegimeSlabs);
    // Section 87A rebate: income up to ₹12L effectively 0 tax
    if (newTaxableIncome <= 1200000) newTax = 0;
    const newCess = Math.round(newTax * 0.04);
    const newTotal = newTax + newCess;

    // Old Regime
    const oldStandardDeduction = 50000;
    const totalDeductions = oldStandardDeduction + Math.min(sec80C, 150000) + Math.min(sec80D, 25000) + hra + Math.min(nps, 50000);
    const oldTaxableIncome = Math.max(0, grossSalary - totalDeductions);
    let oldTax = this.calculateTax(oldTaxableIncome, this.oldRegimeSlabs);
    if (oldTaxableIncome <= 500000) oldTax = 0; // 87A rebate old regime
    const oldCess = Math.round(oldTax * 0.04);
    const oldTotal = oldTax + oldCess;

    const savings = oldTotal - newTotal;
    const recommended = newTotal <= oldTotal ? "new" : "old";

    // Tax saving suggestions
    const suggestions = [];
    if (sec80C < 150000) suggestions.push({ section: "80C", potential: 150000 - sec80C, action: "Invest in ELSS, PPF, or NPS to max out ₹1.5L limit" });
    if (sec80D < 25000) suggestions.push({ section: "80D", potential: 25000 - sec80D, action: "Get health insurance to claim ₹25,000 deduction" });
    if (nps < 50000) suggestions.push({ section: "80CCD(1B)", potential: 50000 - nps, action: "Contribute to NPS for extra ₹50,000 deduction" });

    return {
      newRegime: { taxableIncome: newTaxableIncome, tax: newTax, cess: newCess, total: newTotal },
      oldRegime: { taxableIncome: oldTaxableIncome, tax: oldTax, cess: oldCess, total: oldTotal },
      savings: Math.abs(savings),
      recommended,
      suggestions,
    };
  },
};

// ── FINANCIAL PLANNING AGENT ─────────────────────────────────
export const FinancialPlanningAgent = {
  name: "Financial Planning Agent",

  computeMoneyHealthScore(data) {
    const { income, expenses, savings, emi, insuranceCover, emergencyFund, investments } = data;
    const monthlySavings = income - expenses - emi;
    const savingsRate = income > 0 ? (monthlySavings / income) * 100 : 0;

    const scores = {
      emergency: Math.min(100, (emergencyFund / (expenses * 6)) * 100),
      insurance: Math.min(100, (insuranceCover / (income * 12 * 10)) * 100), // 10x annual income rule
      investment: Math.min(100, (investments / (income * 12)) * 100 * 2), // 2x annual income target
      debtHealth: Math.max(0, 100 - ((emi / income) * 200)), // <30% EMI ratio is healthy
      savingsRate: Math.min(100, savingsRate * 5), // 20% savings = full score
      taxEfficiency: 70, // Default; would be dynamic in prod
    };

    const overall = Math.round(
      scores.emergency * 0.2 +
      scores.insurance * 0.15 +
      scores.investment * 0.2 +
      scores.debtHealth * 0.2 +
      scores.savingsRate * 0.2 +
      scores.taxEfficiency * 0.05
    );

    const suggestions = [];
    if (scores.emergency < 60) suggestions.push("Build emergency fund of 6x monthly expenses (₹" + (expenses * 6).toLocaleString("en-IN") + ")");
    if (scores.insurance < 60) suggestions.push("Increase life insurance cover to 10x annual income");
    if (scores.debtHealth < 60) suggestions.push("EMI is >30% of income — consider prepaying high-interest loans");
    if (scores.savingsRate < 60) suggestions.push("Try to save at least 20% of your income monthly");
    if (scores.investment < 60) suggestions.push("Start SIPs to build long-term wealth — even ₹2,000/month helps");

    return { scores, overall, suggestions, monthlySavings: Math.round(monthlySavings) };
  },

  computeFIREPlan(data) {
    const { age, income, expenses, existingInvestments, targetRetirementAge } = data;
    const monthlyIncome = income;
    const monthlyExpenses = expenses;
    const yearsToRetirement = targetRetirementAge - age;
    const inflationRate = 0.06; // 6% Indian inflation
    const expectedReturn = 0.12; // 12% equity CAGR

    // FIRE Number = 25x annual expenses (4% rule), inflation-adjusted
    const futureMonthlyExpenses = monthlyExpenses * Math.pow(1 + inflationRate, yearsToRetirement);
    const fireNumber = futureMonthlyExpenses * 12 * 25;

    // Current corpus growth
    const currentCorpusAtRetirement = existingInvestments * Math.pow(1 + expectedReturn, yearsToRetirement);
    const corpusGap = Math.max(0, fireNumber - currentCorpusAtRetirement);

    // SIP required using future value formula
    const monthlyRate = expectedReturn / 12;
    const months = yearsToRetirement * 12;
    const sipRequired = corpusGap > 0
      ? Math.round(corpusGap * monthlyRate / (Math.pow(1 + monthlyRate, months) - 1))
      : 0;

    // Timeline breakdown
    const milestones = [];
    for (let y = 5; y <= yearsToRetirement; y += 5) {
      const corpus = existingInvestments * Math.pow(1 + expectedReturn, y) +
        sipRequired * ((Math.pow(1 + monthlyRate, y * 12) - 1) / monthlyRate) * (1 + monthlyRate);
      milestones.push({ year: age + y, corpus: Math.round(corpus), label: `Age ${age + y}` });
    }

    return {
      fireNumber: Math.round(fireNumber),
      sipRequired,
      currentCorpusAtRetirement: Math.round(currentCorpusAtRetirement),
      corpusGap: Math.round(corpusGap),
      yearsToRetirement,
      futureMonthlyExpenses: Math.round(futureMonthlyExpenses),
      milestones,
      isAlreadyFIRE: corpusGap <= 0,
    };
  },
};

// ── SUPERVISOR AGENT ─────────────────────────────────────────
export const SupervisorAgent = {
  name: "Supervisor Agent",

  async dispatch(task, payload) {
    // Simulates async agent dispatch with small delay (mimics real agent latency)
    await new Promise((r) => setTimeout(r, 600));

    switch (task) {
      case "money_health":
        return FinancialPlanningAgent.computeMoneyHealthScore(payload);
      case "fire_plan":
        return FinancialPlanningAgent.computeFIREPlan(payload);
      case "tax_comparison":
        return TaxAgent.computeComparison(payload.grossSalary, payload.investments);
      case "parse_portfolio":
        return DataParsingAgent.parseCASData(payload);
      case "compliance_check":
        return ComplianceAgent.validate(payload);
      default:
        return { error: "Unknown task" };
    }
  },
};
