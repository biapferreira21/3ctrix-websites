export type PlatformEnv = {
  EVENTS_CATALOGUE_STORAGE?: string;
  SUPABASE_SUBSCRIPTIONS_GATEWAY?: string;
  SUPABASE_SUBSCRIPTIONS_TOKEN?: string;
  EVENT_RATINGS_SECRET?: string;
  RESEND_API_KEY?: string;
  CONTACT_FROM_EMAIL?: string;
  ASSETS?: { fetch(request: Request): Promise<Response> };
  EVENTS_STORE?: {
    get(key: string): Promise<string | null>;
    put(
      key: string,
      value: string,
      options: { expirationTtl: number },
    ): Promise<void>;
  };
};
export class PlatformError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}
export async function platformDB(
  env: PlatformEnv,
  resource: string,
  method = "GET",
  query: Record<string, string> = {},
  body?: unknown,
) {
  if (!env.SUPABASE_SUBSCRIPTIONS_GATEWAY || !env.SUPABASE_SUBSCRIPTIONS_TOKEN)
    throw new PlatformError(503, "unavailable");
  const url = new URL(
    env.SUPABASE_SUBSCRIPTIONS_GATEWAY.replace(/\/$/, "") + "/" + resource,
  );
  if (url.protocol !== "https:" || url.username || url.password)
    throw new PlatformError(503, "unavailable");
  Object.entries(query).forEach(([k, v]) => url.searchParams.set(k, v));
  const r = await fetch(url, {
    method,
    headers: {
      "x-trix-subscription-key": env.SUPABASE_SUBSCRIPTIONS_TOKEN,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) {
    let code = "unavailable";
    if (resource.startsWith("auth/") || resource.startsWith("catalogue"))
      try {
        code = ((await r.json()) as { error?: string }).error || code;
      } catch {}
    throw new PlatformError(r.status, code);
  }
  return r.status === 204 ? [] : await r.json();
}
export const platformReply = (
  data: unknown,
  status = 200,
  headers?: HeadersInit,
) => {
  const h = new Headers(headers);
  h.set("Cache-Control", "no-store");
  return Response.json(data, { status, headers: h });
};
export const sameOrigin = (r: Request) =>
  r.headers.get("Origin") === new URL(r.url).origin &&
  r.headers.get("Sec-Fetch-Site") !== "cross-site";
export async function readPlatformBody(request: Request, limit = 10000) {
  if (!request.headers.get("Content-Type")?.includes("application/json"))
    throw new PlatformError(415, "Use the form on this website.");
  const reader = request.body?.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  if (reader)
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        throw new PlatformError(413, "Request is too large.");
      }
      chunks.push(value);
    }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.length;
  }
  try {
    const data = JSON.parse(new TextDecoder().decode(bytes));
    if (!data || typeof data !== "object" || Array.isArray(data)) throw Error();
    return data as Record<string, unknown>;
  } catch {
    throw new PlatformError(400, "Please check the form.");
  }
}
export async function protectedHash(secret: string, value: string) {
  const k = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return Array.from(
    new Uint8Array(
      await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(value)),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
}
export async function requestLimit(
  request: Request,
  env: PlatformEnv,
  topic: string,
  max: number,
) {
  if (!env.EVENTS_STORE || !env.EVENT_RATINGS_SECRET)
    throw new PlatformError(503, "unavailable");
  const key =
    topic +
    ":" +
    new Date().toISOString().slice(0, 10) +
    ":" +
    (await protectedHash(
      env.EVENT_RATINGS_SECRET,
      request.headers.get("CF-Connecting-IP") || "local",
    ));
  const count = Number((await env.EVENTS_STORE.get(key)) || 0);
  if (count >= max)
    throw new PlatformError(429, "Too many requests. Please try again later.");
  await env.EVENTS_STORE.put(key, String(count + 1), { expirationTtl: 86400 });
}
const catalogueCache = new WeakMap<object, Promise<unknown[]>>();
export async function platformCatalogue<T>(env: PlatformEnv): Promise<T[]> {
  if (env.EVENTS_CATALOGUE_STORAGE === "supabase") {
    const { liveCatalogue } = await import("./event-catalogue-live.server.ts");
    return (await liveCatalogue(env)).events as T[];
  }
  if (!env.ASSETS) throw new PlatformError(503, "unavailable");
  const a = env.ASSETS;
  let value = catalogueCache.get(a);
  if (!value) {
    value = a
      .fetch(new Request("https://3ctrix.com/events/catalogue.json"))
      .then(async (r) => {
        if (!r.ok) throw Error();
        return (await r.json()) as unknown[];
      });
    catalogueCache.set(a, value);
    value.catch(() => catalogueCache.delete(a));
  }
  return value as Promise<T[]>;
}
