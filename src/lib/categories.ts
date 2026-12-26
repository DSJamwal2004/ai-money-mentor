export type Kind = "income" | "expense";
/** need / want feed spending; saving is money set aside (SIPs, deposits) and is not counted as spending. */
export type Group = "income" | "need" | "want" | "saving";

export interface DefaultCategory {
  name: string;
  kind: Kind;
  group: Group;
  icon: string;
  /** Lower-case words that identify a merchant or purpose, used when the user has no history for it. */
  match: string[];
}

export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  { name: "Rent and housing", kind: "expense", group: "need", icon: "home", match: ["rent", "maintenance", "society", "landlord", "plumber", "electrician"] },
  { name: "Groceries", kind: "expense", group: "need", icon: "basket", match: ["grocery", "groceries", "bigbasket", "blinkit", "zepto", "instamart", "dmart", "reliance fresh", "vegetables", "milk", "kirana", "more supermarket", "jiomart"] },
  { name: "Eating out", kind: "expense", group: "want", icon: "food", match: ["swiggy", "zomato", "restaurant", "cafe", "coffee", "starbucks", "chai", "dinner", "lunch", "breakfast", "pizza", "domino", "mcdonald", "kfc", "biryani", "food"] },
  { name: "Transport and fuel", kind: "expense", group: "need", icon: "car", match: ["uber", "ola", "rapido", "metro", "petrol", "diesel", "fuel", "indian oil", "hpcl", "bpcl", "auto", "cab", "bus", "fastag", "parking", "toll", "namma yatri"] },
  { name: "Bills and phone", kind: "expense", group: "need", icon: "bolt", match: ["electricity", "airtel", "jio", "vodafone", "bsnl", "broadband", "wifi", "recharge", "gas", "water bill", "bescom", "tata power", "adani electricity", "act fibernet", "lpg", "phone bill"] },
  { name: "Household help", kind: "expense", group: "need", icon: "hands", match: ["maid", "cook", "driver", "househelp", "urban company", "laundry", "nanny"] },
  { name: "Health", kind: "expense", group: "need", icon: "heart", match: ["pharmacy", "medicine", "doctor", "hospital", "apollo", "1mg", "pharmeasy", "clinic", "dentist", "lab test", "practo", "medical"] },
  { name: "Education", kind: "expense", group: "need", icon: "book", match: ["school", "college", "tuition", "course", "udemy", "coursera", "books", "exam", "fees"] },
  { name: "Loan payments", kind: "expense", group: "need", icon: "bank", match: ["emi", "loan", "bajaj finance", "home credit"] },
  { name: "Insurance", kind: "expense", group: "need", icon: "shield", match: ["insurance", "premium", "lic", "star health", "hdfc ergo", "acko", "policybazaar"] },
  { name: "Shopping", kind: "expense", group: "want", icon: "bag", match: ["amazon", "flipkart", "myntra", "ajio", "nykaa", "meesho", "clothes", "shoes", "croma", "decathlon", "ikea", "lifestyle", "zara", "shopping"] },
  { name: "Entertainment", kind: "expense", group: "want", icon: "ticket", match: ["netflix", "hotstar", "spotify", "prime", "youtube", "bookmyshow", "movie", "pvr", "inox", "game", "sonyliv", "concert"] },
  { name: "Travel", kind: "expense", group: "want", icon: "plane", match: ["flight", "indigo", "irctc", "train", "hotel", "oyo", "makemytrip", "goibibo", "airbnb", "trip", "air india", "redbus", "cleartrip"] },
  { name: "Family and gifts", kind: "expense", group: "want", icon: "gift", match: ["gift", "parents", "donation", "wedding", "birthday", "temple", "charity"] },
  { name: "Savings and investments", kind: "expense", group: "saving", icon: "sprout", match: ["sip", "mutual fund", "ppf", "nps", "zerodha", "groww", "fixed deposit", "recurring deposit", "kuvera", "epf", "stocks", "gold"] },
  { name: "Other spending", kind: "expense", group: "want", icon: "dots", match: [] },
  { name: "Salary", kind: "income", group: "income", icon: "wallet", match: ["salary", "payroll", "stipend", "bonus", "wages"] },
  { name: "Freelance and business", kind: "income", group: "income", icon: "briefcase", match: ["freelance", "client", "invoice", "consulting", "project payment"] },
  { name: "Interest and dividends", kind: "income", group: "income", icon: "percent", match: ["interest", "dividend", "int.pd", "int pd"] },
  { name: "Other income", kind: "income", group: "income", icon: "plus", match: ["refund", "cashback", "reimbursement", "sold", "rent received", "reversal"] },
];

export const FALLBACK: Record<Kind, string> = { expense: "Other spending", income: "Other income" };

/** "UPI-SWIGGY LIMITED-swiggy@ybl-HDFC0001-12345" and "Swiggy" share a key, so past choices carry over. */
export function merchantKey(description: string) {
  return description
    .toLowerCase()
    .replace(/\S+@\S+/g, " ")
    .replace(/\b(upi|neft|imps|rtgs|pos|ach|nach|ecs|atm|txn|ref|no|pvt|ltd|limited|private|india|payment|paid|to|from|by|via|the)\b/g, " ")
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 2)
    .join(" ");
}

const MATCHERS = DEFAULT_CATEGORIES.flatMap((c) =>
  c.match.map((word) => ({ word, name: c.name, kind: c.kind, re: new RegExp(`(^|[^a-z])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`) })),
).sort((a, b) => b.word.length - a.word.length);

/** Longest matching keyword wins, so "rent received" is income while "rent" is housing. */
export function guessCategoryName(description: string, kind: Kind): string {
  const text = description.toLowerCase();
  return MATCHERS.find((m) => m.kind === kind && m.re.test(text))?.name ?? FALLBACK[kind];
}
export function guessKind(description: string): Kind {
  const text = description.toLowerCase();
  return MATCHERS.find((m) => m.re.test(text))?.kind ?? "expense";
}
