import { z } from "zod";
import { sessionFromToken, readCookie, SESSION_COOKIE, type Session } from "./auth";
import { limit } from "./rate-limit";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public fields?: Record<string, string>, public headers?: Record<string, string>) {
    super(message);
  }
}
export const notFound = (what: string) => new ApiError(404, "not_found", `${what} was not found.`);

export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

/** On Vercel the platform sets this header itself, so a client cannot choose its own address. */
export const clientIp = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";

/** Cookies are SameSite=Lax; this rejects anything a browser marks as coming from another site as well. */
function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host;
  const bad = (origin && (!URL.canParse(origin) || new URL(origin).host !== host)) || req.headers.get("sec-fetch-site") === "cross-site";
  if (bad) throw new ApiError(403, "bad_origin", "This request came from another site.");
}

async function readBody(req: Request, maxBytes: number): Promise<unknown> {
  if (!req.headers.get("content-type")?.startsWith("application/json")) throw new ApiError(415, "unsupported_type", "Send JSON.");
  const tooLarge = new ApiError(413, "too_large", "This request is too large.");
  if (Number(req.headers.get("content-length") ?? 0) > maxBytes) throw tooLarge;
  const text = await req.text();
  if (Buffer.byteLength(text) > maxBytes) throw tooLarge;
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(400, "bad_json", "The request body is not valid JSON.");
  }
}

export function validate<T>(schema: z.ZodType<T>, value: unknown): T {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  const fields: Record<string, string> = {};
  for (const i of r.error.issues) fields[i.path.join(".") || "_"] ??= i.message;
  throw new ApiError(422, "invalid", Object.values(fields)[0] ?? "Check the values and try again.", fields);
}

/** Known constraint violations become clear client errors; the constraint stays the source of truth. */
function fromDatabase(e: unknown): ApiError | null {
  const err = (e as { cause?: unknown })?.cause ?? e;
  const { code, constraint } = (err ?? {}) as { code?: string; constraint?: string };
  if (code === "23505") return new ApiError(409, "conflict", constraint === "users_email_key" ? "An account with this email already exists." : "That name is already in use.");
  if (code === "23503") return new ApiError(422, "invalid_reference", "That category does not exist or does not match the entry type.");
  if (code === "23514" || code === "22003") return new ApiError(422, "invalid", "One of the values is out of range.");
  if (code === "22P02") return new ApiError(404, "not_found", "Nothing was found at this address.");
  return null;
}

type Params = Record<string, string>;
interface Options<B, A extends boolean> {
  auth?: A;
  body?: z.ZodType<B>;
  maxBytes?: number;
  limit?: { name: string; max: number; seconds: number };
}
interface Ctx<B, A extends boolean> {
  req: Request;
  body: B;
  params: Params;
  query: URLSearchParams;
  session: A extends false ? null : Session;
  userId: string;
}

/** Every API handler goes through here: origin, session, rate limit, body size, validation, error mapping, logging. */
export function route<B = undefined, A extends boolean = true>(opts: Options<B, A>, fn: (ctx: Ctx<B, A>) => Promise<Response | unknown>) {
  return async (req: Request, extra?: { params?: Promise<Params> }): Promise<Response> => {
    const requestId = crypto.randomUUID();
    try {
      if (req.method !== "GET") assertSameOrigin(req);
      let session: Session | null = null;
      if (opts.auth !== false) {
        session = await sessionFromToken(readCookie(req.headers.get("cookie"), SESSION_COOKIE));
        if (!session) throw new ApiError(401, "signed_out", "Sign in to continue.");
      }
      // Writes share a general per-user ceiling on top of any limit of their own.
      const rules = [opts.limit, session && req.method !== "GET" ? { name: "write", max: 240, seconds: 60 } : undefined];
      for (const l of rules) {
        if (!l) continue;
        const r = await limit(`${l.name}:${session?.user.id ?? clientIp(req)}`, l.max, l.seconds);
        if (!r.ok) throw new ApiError(429, "slow_down", "Too many attempts. Wait a little and try again.", undefined, { "Retry-After": String(r.retryAfter) });
      }
      const params = (await extra?.params) ?? {};
      for (const [k, v] of Object.entries(params)) if (k === "id" && !z.uuid().safeParse(v).success) throw notFound("That record");
      const body = opts.body ? validate(opts.body, await readBody(req, opts.maxBytes ?? 64_000)) : (undefined as B);
      const out = await fn({ req, body, params, query: new URL(req.url).searchParams, session: session as never, userId: session?.user.id ?? "" });
      return out instanceof Response ? out : json(out ?? { ok: true });
    } catch (e) {
      const known = e instanceof ApiError ? e : fromDatabase(e);
      if (known) return json({ error: { code: known.code, message: known.message, fields: known.fields } }, known.status, known.headers);
      // The message may contain query parameters, so only the type and database code are logged.
      const cause = (e as { cause?: { code?: string; message?: string } })?.cause;
      console.error(JSON.stringify({ level: "error", requestId, method: req.method, path: new URL(req.url).pathname, error: (e as Error)?.name, code: cause?.code, at: (e as Error)?.stack?.split("\n").find((l) => l.includes("/src/"))?.trim() }));
      return json({ error: { code: "server_error", message: "Something went wrong on our side. Try again in a moment.", requestId } }, 500);
    }
  };
}
