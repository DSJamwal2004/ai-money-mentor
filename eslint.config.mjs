import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

const config = [{ ignores: [".next/**", "drizzle/**", "next-env.d.ts", "playwright-report/**", "test-results/**"] }, ...next, ...ts, {
  rules: {
    // Sign-in, sign-out and expiry use a full page load on purpose, so no data from the previous account stays in memory.
    "@next/next/no-location-assign-relative-destination": "off",
    "@typescript-eslint/no-unused-vars": ["error", { varsIgnorePattern: "^_", argsIgnorePattern: "^_" }],
  },
}];
export default config;
