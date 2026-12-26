import { sql } from "drizzle-orm";
import {
  bigint, check, date, foreignKey, index, integer, jsonb, numeric, pgEnum, pgTable, primaryKey, smallint, text,
  timestamp, unique, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import type { MessageMeta } from "@/lib/ai/types";

const id = () => uuid("id").primaryKey().defaultRandom();
const at = (name: string) => timestamp(name, { withTimezone: true });
const created = () => at("created_at").notNull().defaultNow();
const paise = (name: string) => bigint(name, { mode: "number" });
const owner = () => uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" });

export const kindEnum = pgEnum("transaction_kind", ["income", "expense"]);
export const groupEnum = pgEnum("category_group", ["income", "need", "want", "saving"]);
export const methodEnum = pgEnum("payment_method", ["upi", "card", "bank", "cash", "other"]);
export const sourceEnum = pgEnum("transaction_source", ["manual", "import", "recurring"]);
export const frequencyEnum = pgEnum("frequency", ["weekly", "monthly", "quarterly", "yearly"]);
export const goalKindEnum = pgEnum("goal_kind", ["emergency", "purchase", "travel", "education", "home", "other"]);
export const roleEnum = pgEnum("message_role", ["user", "assistant"]);

export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  passwordHash: text("password_hash"), // null only for demo accounts, which cannot sign in
  demoExpiresAt: at("demo_expires_at"),
  createdAt: created(),
}, (t) => [
  uniqueIndex("users_email_key").on(sql`lower(${t.email})`),
  index("users_demo_expiry_idx").on(t.demoExpiresAt).where(sql`${t.demoExpiresAt} is not null`),
  check("users_sign_in_check", sql`${t.passwordHash} is not null or ${t.demoExpiresAt} is not null`),
]);

/** One row per user: the facts and preferences that are not transactions. Null means "not told", never zero. */
export const profiles = pgTable("profiles", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  birthYear: smallint("birth_year"),
  dependents: smallint("dependents"),
  liquidSavingsPaise: paise("liquid_savings_paise"),
  investmentsPaise: paise("investments_paise"),
  termCoverPaise: paise("term_cover_paise"),
  healthCoverPaise: paise("health_cover_paise"),
  emergencyMonths: smallint("emergency_months").notNull().default(6),
  budgetAlertPercent: smallint("budget_alert_percent").notNull().default(80),
  aiConsentAt: at("ai_consent_at"),
  updatedAt: at("updated_at").notNull().defaultNow(),
}, (t) => [
  check("profiles_non_negative_check", sql`coalesce(${t.liquidSavingsPaise}, 0) >= 0 and coalesce(${t.investmentsPaise}, 0) >= 0 and coalesce(${t.termCoverPaise}, 0) >= 0 and coalesce(${t.healthCoverPaise}, 0) >= 0`),
  check("profiles_ranges_check", sql`${t.emergencyMonths} between 1 and 24 and ${t.budgetAlertPercent} between 50 and 100`),
]);

export const sessions = pgTable("sessions", {
  id: id(),
  tokenHash: text("token_hash").notNull().unique(),
  userId: owner(),
  userAgent: text("user_agent"),
  createdAt: created(),
  lastUsedAt: at("last_used_at").notNull().defaultNow(),
  expiresAt: at("expires_at").notNull(),
}, (t) => [index("sessions_user_idx").on(t.userId), index("sessions_expiry_idx").on(t.expiresAt)]);

export const categories = pgTable("categories", {
  id: id(),
  userId: owner(),
  name: text("name").notNull(),
  kind: kindEnum("kind").notNull(),
  group: groupEnum("group").notNull(),
  icon: text("icon").notNull().default("dots"),
  archivedAt: at("archived_at"),
  createdAt: created(),
}, (t) => [
  // Target of the composite foreign keys below: a row can only point at a category of the same user and kind.
  unique("categories_owner_key").on(t.userId, t.id, t.kind),
  uniqueIndex("categories_name_key").on(t.userId, t.kind, sql`lower(${t.name})`),
  check("categories_group_check", sql`(${t.kind} = 'income') = (${t.group} = 'income')`),
]);

export const imports = pgTable("imports", {
  id: id(),
  userId: owner(),
  filename: text("filename").notNull(),
  imported: integer("imported").notNull(),
  skipped: integer("skipped").notNull(),
  createdAt: created(),
}, (t) => [unique("imports_owner_key").on(t.userId, t.id), index("imports_user_idx").on(t.userId, t.createdAt)]);

export const recurring = pgTable("recurring_rules", {
  id: id(),
  userId: owner(),
  categoryId: uuid("category_id").notNull(),
  kind: kindEnum("kind").notNull(),
  amountPaise: paise("amount_paise").notNull(),
  description: text("description").notNull(),
  method: methodEnum("method").notNull().default("bank"),
  frequency: frequencyEnum("frequency").notNull(),
  startsOn: date("starts_on").notNull(),
  endsOn: date("ends_on"),
  /** Occurrences already posted, counted from starts_on. The next date is derived, so day 31 never drifts. */
  posted: integer("posted").notNull().default(0),
  pausedAt: at("paused_at"),
  createdAt: created(),
}, (t) => [
  unique("recurring_owner_key").on(t.userId, t.id),
  foreignKey({ name: "recurring_category_fk", columns: [t.userId, t.categoryId, t.kind], foreignColumns: [categories.userId, categories.id, categories.kind] }),
  check("recurring_amount_check", sql`${t.amountPaise} > 0`),
  check("recurring_dates_check", sql`${t.endsOn} is null or ${t.endsOn} >= ${t.startsOn}`),
]);

export const transactions = pgTable("transactions", {
  id: id(),
  userId: owner(),
  categoryId: uuid("category_id").notNull(),
  kind: kindEnum("kind").notNull(),
  amountPaise: paise("amount_paise").notNull(),
  occurredOn: date("occurred_on").notNull(),
  description: text("description").notNull(),
  merchantKey: text("merchant_key").notNull().default(""),
  note: text("note"),
  method: methodEnum("method").notNull().default("upi"),
  source: sourceEnum("source").notNull().default("manual"),
  recurringId: uuid("recurring_id").references(() => recurring.id, { onDelete: "set null" }),
  importId: uuid("import_id").references(() => imports.id, { onDelete: "cascade" }),
  createdAt: created(),
  updatedAt: at("updated_at").notNull().defaultNow(),
}, (t) => [
  foreignKey({ name: "transactions_category_fk", columns: [t.userId, t.categoryId, t.kind], foreignColumns: [categories.userId, categories.id, categories.kind] }),
  index("transactions_user_date_idx").on(t.userId, t.occurredOn.desc(), t.createdAt.desc()),
  index("transactions_user_category_idx").on(t.userId, t.categoryId, t.occurredOn),
  index("transactions_user_merchant_idx").on(t.userId, t.merchantKey),
  index("transactions_import_idx").on(t.importId),
  // Posting the same occurrence twice is impossible, even from two requests at once.
  uniqueIndex("transactions_occurrence_key").on(t.recurringId, t.occurredOn),
  check("transactions_amount_check", sql`${t.amountPaise} > 0`),
]);

/** A limit applies from its month onwards until a later row replaces it. Zero means the budget was removed. */
export const budgets = pgTable("budgets", {
  userId: owner(),
  categoryId: uuid("category_id").notNull(),
  kind: kindEnum("kind").notNull().default("expense"),
  fromMonth: date("from_month").notNull(),
  limitPaise: paise("limit_paise").notNull(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.categoryId, t.fromMonth] }),
  foreignKey({ name: "budgets_category_fk", columns: [t.userId, t.categoryId, t.kind], foreignColumns: [categories.userId, categories.id, categories.kind] }),
  check("budgets_limit_check", sql`${t.limitPaise} >= 0`),
  check("budgets_kind_check", sql`${t.kind} = 'expense'`),
  check("budgets_month_check", sql`extract(day from ${t.fromMonth}) = 1`),
]);

export const goals = pgTable("goals", {
  id: id(),
  userId: owner(),
  name: text("name").notNull(),
  kind: goalKindEnum("kind").notNull().default("other"),
  targetPaise: paise("target_paise").notNull(),
  targetDate: date("target_date"),
  createdAt: created(),
}, (t) => [index("goals_user_idx").on(t.userId), check("goals_target_check", sql`${t.targetPaise} > 0`)]);

/** Deposits are positive, withdrawals negative. The amount saved is always the sum, never a stored total. */
export const contributions = pgTable("goal_contributions", {
  id: id(),
  goalId: uuid("goal_id").notNull().references(() => goals.id, { onDelete: "cascade" }),
  amountPaise: paise("amount_paise").notNull(),
  contributedOn: date("contributed_on").notNull(),
  createdAt: created(),
}, (t) => [index("contributions_goal_idx").on(t.goalId, t.contributedOn), check("contributions_amount_check", sql`${t.amountPaise} <> 0`)]);

export const debts = pgTable("debts", {
  id: id(),
  userId: owner(),
  name: text("name").notNull(),
  balancePaise: paise("balance_paise").notNull(),
  annualRate: numeric("annual_rate", { precision: 5, scale: 2, mode: "number" }).notNull(),
  minPaymentPaise: paise("min_payment_paise").notNull(),
  createdAt: created(),
}, (t) => [
  index("debts_user_idx").on(t.userId),
  check("debts_values_check", sql`${t.balancePaise} > 0 and ${t.minPaymentPaise} > 0 and ${t.annualRate} between 0 and 100`),
]);

export const conversations = pgTable("conversations", {
  id: id(),
  userId: owner(),
  title: text("title").notNull(),
  createdAt: created(),
  updatedAt: at("updated_at").notNull().defaultNow(),
}, (t) => [index("conversations_user_idx").on(t.userId, t.updatedAt.desc())]);

export const messages = pgTable("messages", {
  id: id(),
  conversationId: uuid("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  role: roleEnum("role").notNull(),
  content: text("content").notNull(),
  meta: jsonb("meta").$type<MessageMeta>(),
  createdAt: created(),
}, (t) => [index("messages_conversation_idx").on(t.conversationId, t.createdAt)]);

/** What happened and when, without amounts or descriptions. */
export const auditLog = pgTable("audit_log", {
  id: id(),
  userId: owner(),
  action: text("action").notNull(),
  entityId: uuid("entity_id"),
  detail: text("detail"),
  createdAt: created(),
}, (t) => [index("audit_user_idx").on(t.userId, t.createdAt.desc())]);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetsAt: at("resets_at").notNull(),
}, (t) => [index("rate_limits_expiry_idx").on(t.resetsAt)]);

export const isDemo = (u: { demoExpiresAt: Date | null }): boolean => u.demoExpiresAt !== null;
export type User = typeof users.$inferSelect;
export type Profile = typeof profiles.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
