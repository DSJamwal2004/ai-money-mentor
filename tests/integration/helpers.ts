type Handler = (req: Request, extra?: { params?: Promise<Record<string, string>> }) => Promise<Response>;

/** Calls a route handler the way Next.js does, keeping cookies like a browser. */
export class Client {
  cookie = "";
  constructor(private ip = `10.0.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`) {}
  async raw(handler: Handler, o: { method?: string; body?: unknown; id?: string; query?: string; headers?: Record<string, string> } = {}) {
    const method = o.method ?? (o.body === undefined ? "GET" : "POST");
    const req = new Request(`http://localhost/api/v1/test${o.query ?? ""}`, {
      method, body: o.body === undefined ? undefined : typeof o.body === "string" ? o.body : JSON.stringify(o.body),
      headers: { host: "localhost", origin: "http://localhost", "x-forwarded-for": this.ip, "content-type": "application/json", ...(this.cookie ? { cookie: this.cookie } : {}), ...o.headers },
    });
    const res = await handler(req, { params: Promise.resolve(o.id ? { id: o.id } : ({} as Record<string, string>)) });
    const set = res.headers.get("set-cookie");
    if (set) this.cookie = set.split(";")[0];
    return res;
  }
  async call(handler: Handler, o: Parameters<Client["raw"]>[1] = {}) {
    const res = await this.raw(handler, o);
    const text = await res.text();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { status: res.status, headers: res.headers, body: (text ? JSON.parse(text) : null) as any };
  }
}
export const PASSWORD = "correct horse battery";
let n = 0;
export const newEmail = () => `user${++n}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;
export async function signedUp() {
  const { POST } = await import("@/app/api/v1/auth/signup/route");
  const { GET } = await import("@/app/api/v1/categories/route");
  const c = new Client();
  const email = newEmail();
  const r = await c.call(POST, { body: { name: "Asha", email, password: PASSWORD } });
  if (r.status !== 201) throw new Error(JSON.stringify(r.body));
  const cats = (await c.call(GET)).body.items as { id: string; name: string; kind: string }[];
  return { c, email, cat: (name: string) => cats.find((x) => x.name === name)!.id };
}
