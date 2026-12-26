export type Proposal =
  | { type: "budget"; categoryId: string; category: string; limit: number; current: number | null; reason: string }
  | { type: "goal"; name: string; target: number; targetDate: string | null; reason: string };

export interface Source {
  tool: string;
  label: string;
}

/** Stored with every answer so that its origin can be shown and its figures reused in follow-ups. */
export interface MessageMeta {
  engine: "built-in" | "claude" | "openai-compatible";
  model?: string;
  fellBack?: boolean;
  sources: Source[];
  check: { figures: number; unverified: string[] };
  proposals: Proposal[];
  facts: number[];
  topic?: Topic;
  suggestions?: string[];
}
/** What the last answer was about; lets "and last month?" work without a language model. */
export interface Topic {
  intent: string;
  category?: string;
  merchant?: string;
  from?: string;
  to?: string;
}
export type MentorEvent =
  | { type: "step"; label: string }
  | { type: "answer"; conversationId: string; message: { id: string; content: string; meta: MessageMeta } }
  | { type: "error"; message: string };
