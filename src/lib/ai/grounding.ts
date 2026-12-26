/**
 * Checks the figures in an answer against the numbers the tools returned. This is the guard against invented
 * amounts: it does not judge the reasoning, only whether each ₹ amount and percentage has a source.
 */
export interface Figure {
  text: string;
  value: number;
  tolerance: number;
}

const UNITS: Record<string, number> = { k: 1e3, thousand: 1e3, l: 1e5, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, cr: 1e7, crore: 1e7, crores: 1e7 };
const NUM = String.raw`\d[\d,]*(?:\.\d+)?`;
const UNIT = String.raw`(?:\s*(k|thousand|lakhs?|lacs?|l|crores?|cr)\b)?`;
const MONEY = new RegExp(String.raw`(?:₹|\brs\.?|\binr)\s*(${NUM})${UNIT}|(${NUM})${UNIT}\s*rupees\b`, "gi");
const PERCENT = new RegExp(String.raw`(${NUM})\s*(?:%|percent\b|per cent\b)`, "gi");

function figure(text: string, digits: string, unit = ""): Figure {
  const clean = digits.replace(/,/g, "");
  const scale = UNITS[unit.toLowerCase()] ?? 1;
  const decimals = clean.split(".")[1]?.length ?? 0;
  const value = Number(clean) * scale;
  let tolerance = 0.5 * Math.pow(10, -decimals) * scale;
  // "about ₹82,000" may stand for ₹81,640, but only within 1%.
  if (!decimals && scale === 1) {
    const zeros = /0*$/.exec(clean)![0].length;
    tolerance = Math.max(0.5, Math.min(0.5 * Math.pow(10, zeros), value * 0.01));
  }
  return { text: text.trim(), value, tolerance: tolerance + 1e-9 };
}

export function extractFigures(text: string): Figure[] {
  const out: Figure[] = [];
  for (const m of text.matchAll(MONEY)) out.push(figure(m[0], m[1] ?? m[3], m[2] ?? m[4]));
  for (const m of text.matchAll(PERCENT)) out.push(figure(m[0], m[1]));
  return out;
}

/** Every number in a tool result, including those written inside its text. */
export function collectFacts(value: unknown, into = new Set<number>()): Set<number> {
  if (typeof value === "number" && Number.isFinite(value)) into.add(Math.abs(value));
  else if (typeof value === "string") {
    if (!/^\d{4}-\d{2}(-\d{2})?$/.test(value)) {
      for (const f of extractFigures(value)) into.add(f.value);
      for (const m of value.matchAll(/\d[\d,]*(?:\.\d+)?/g)) into.add(Number(m[0].replace(/,/g, "")));
    }
  } else if (Array.isArray(value)) value.forEach((v) => collectFacts(v, into));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => collectFacts(v, into));
  return into;
}

export function checkFigures(answer: string, facts: Iterable<number>) {
  const known = [...facts];
  const figures = extractFigures(answer);
  const unverified = figures.filter((f) => f.value !== 0 && !known.some((k) => Math.abs(k - f.value) <= f.tolerance));
  return { figures: figures.length, unverified: [...new Set(unverified.map((f) => f.text))] };
}
