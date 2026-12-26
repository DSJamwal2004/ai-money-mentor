/** Arithmetic for the mentor: + − × ÷ and brackets. A small parser, so no text is ever executed as code. */
export function calculate(expression: string): number {
  const src = expression.replace(/[₹,\s]/g, "").replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-");
  if (!src || src.length > 200) throw new Error("Expression is empty or too long");
  let i = 0;
  const fail = (): never => { throw new Error(`Cannot read the expression near position ${i + 1}`); };
  const sum = (): number => {
    let v = product();
    while (src[i] === "+" || src[i] === "-") v = src[i++] === "+" ? v + product() : v - product();
    return v;
  };
  const product = (): number => {
    let v = unary();
    while (src[i] === "*" || src[i] === "/") {
      const op = src[i++];
      const r = unary();
      if (op === "/" && r === 0) throw new Error("Division by zero");
      v = op === "*" ? v * r : v / r;
    }
    return v;
  };
  const unary = (): number => {
    if (src[i] === "-") { i++; return -unary(); }
    let v: number;
    if (src[i] === "(") { i++; v = sum(); if (src[i++] !== ")") fail(); }
    else {
      const m = /^(\d+(\.\d+)?|\.\d+)/.exec(src.slice(i));
      if (!m) return fail();
      i += m[0].length;
      v = Number(m[0]);
    }
    if (src[i] === "%") { i++; v /= 100; }
    return v;
  };
  const v = sum();
  if (i !== src.length || !Number.isFinite(v)) fail();
  return Math.round(v * 100) / 100;
}
