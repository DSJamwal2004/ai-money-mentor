export class ApiFailure extends Error {
  constructor(message: string, public status: number, public code: string, public fields: Record<string, string> = {}) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/v1/${path}`, { method, headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiFailure("You seem to be offline. Check your connection and try again.", 0, "offline");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && data?.error?.code === "signed_out") window.location.assign("/login");
    throw new ApiFailure(data?.error?.message ?? "Something went wrong. Try again in a moment.", res.status, data?.error?.code ?? "unknown", data?.error?.fields);
  }
  return data as T;
}
