/** Kept out of the client modules so that server components can call it. */
export const look = {
  primary: "bg-brand text-on-brand hover:bg-brand-hover",
  quiet: "border border-line bg-surface text-ink hover:border-muted",
  plain: "text-brand hover:bg-tint",
  danger: "bg-bad text-surface hover:opacity-90",
  marigold: "bg-marigold text-[#0f2a30] hover:brightness-105",
} as const;
export const buttonClass = (kind: keyof typeof look = "primary", extra = "") =>
  `inline-flex shrink-0 whitespace-nowrap min-h-11 items-center justify-center gap-2 rounded-[10px] px-4 py-2 font-semibold transition-colors disabled:opacity-60 ${look[kind]} ${extra}`;
