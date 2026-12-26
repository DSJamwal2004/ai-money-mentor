export const TOOLS = [["what-if", "What if"], ["loan", "Loan EMI"], ["savings", "Savings growth"], ["target", "Savings target"], ["debts", "Debt payoff"], ["retirement", "Retirement"], ["tax", "Income tax"]] as const;
export type ToolKey = (typeof TOOLS)[number][0];
