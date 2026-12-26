import { hash, verify } from "@node-rs/argon2";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt, ne, sql } from "drizzle-orm";
import { db, type Tx } from "@/db";
import { categories, isDemo, profiles, sessions, users, type User } from "@/db/schema";
import { DEFAULT_CATEGORIES } from "@/lib/categories";

export const SESSION_COOKIE = "amm_session";
const DAYS = 30;
const DEMO_HOURS = 24;

export interface Session {
  id: string;
  user: { id: string; name: string; email: string; demo: boolean };
}

// argon2id with the OWASP baseline: 19 MiB, 2 passes, 1 lane.
const ARGON = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };
export const hashPassword = (p: string) => hash(p, ARGON);
let decoy: Promise<string> | undefined;

/** Does the same work whether or not the account exists, so response time does not reveal it. */
export async function checkPassword(stored: string | null | undefined, password: string) {
  const ok = await verify(stored ?? (await (decoy ??= hashPassword("decoy-password"))), password);
  return Boolean(stored) && ok;
}

const digest = (token: string) => createHash("sha256").update(token).digest("hex");

export function readCookie(header: string | null, name: string) {
  const hit = header?.split(/;\s*/).find((c) => c.startsWith(`${name}=`));
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : undefined;
}
export function sessionCookie(req: Request, token: string | null, maxAge = DAYS * 86_400) {
  const proto = req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "");
  const secure = proto === "https" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${token ?? ""}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? maxAge : 0}${secure}`;
}

/** Only the hash is stored, so a leaked sessions table cannot be used to sign in. */
export async function createSession(user: Pick<User, "id" | "demoExpiresAt">, userAgent: string | null) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = user.demoExpiresAt ?? new Date(Date.now() + DAYS * 864e5);
  await db.insert(sessions).values({ tokenHash: digest(token), userId: user.id, userAgent: userAgent?.slice(0, 200), expiresAt });
  return token;
}

export async function sessionFromToken(token: string | undefined): Promise<Session | null> {
  if (!token || token.length > 100) return null;
  const [row] = await db
    .select({ id: sessions.id, lastUsedAt: sessions.lastUsedAt, user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, digest(token)), gt(sessions.expiresAt, new Date())));
  if (!row) return null;
  // Sliding expiry, written at most once a day.
  if (Date.now() - row.lastUsedAt.getTime() > 864e5 && !isDemo(row.user))
    await db.update(sessions).set({ lastUsedAt: new Date(), expiresAt: new Date(Date.now() + DAYS * 864e5) }).where(eq(sessions.id, row.id));
  return { id: row.id, user: { id: row.user.id, name: row.user.name, email: row.user.email, demo: isDemo(row.user) } };
}

export const endSession = (id: string) => db.delete(sessions).where(eq(sessions.id, id));
export const endOtherSessions = (userId: string, keep: string) => db.delete(sessions).where(and(eq(sessions.userId, userId), ne(sessions.id, keep)));

export const findByEmail = async (email: string) => (await db.select().from(users).where(eq(sql`lower(${users.email})`, email.toLowerCase())))[0];

/** A user always comes with a profile and the default categories, or not at all. */
export async function createUser(tx: Tx, u: { email: string; name: string; passwordHash?: string; demo?: boolean }) {
  const [user] = await tx
    .insert(users)
    .values({ email: u.email, name: u.name, passwordHash: u.passwordHash, demoExpiresAt: u.demo ? new Date(Date.now() + DEMO_HOURS * 36e5) : null })
    .returning();
  await tx.insert(profiles).values({ userId: user.id });
  const cats = await tx.insert(categories).values(DEFAULT_CATEGORIES.map(({ name, kind, group, icon }) => ({ userId: user.id, name, kind, group, icon }))).returning();
  return { user, cats };
}

export async function removeExpired() {
  await db.delete(users).where(lt(users.demoExpiresAt, new Date()));
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
}
