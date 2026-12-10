export interface EventKV {
  get(key: string): Promise<string | null>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number },
  ): Promise<void>;
  delete(key: string): Promise<void>;
  list(options: { prefix: string; cursor?: string; limit?: number }): Promise<{
    keys: { name: string; expiration?: number }[];
    list_complete: boolean;
    cursor?: string;
  }>;
}
export type Subscription = {
  id: string;
  email: string;
  eventId: string;
  name: string;
  status: "pending" | "active" | "notified";
  createdAt: string;
  unsubscribe: string;
  index: string;
  confirmKey: string;
  confirmedAt?: string;
  notifiedAt?: string;
  expiresAt?: string;
};
export type SubscriptionEnv = {
  EVENTS_STORE?: EventKV;
  SUBSCRIPTIONS_STORAGE?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SUPABASE_SUBSCRIPTIONS_GATEWAY?: string;
  SUPABASE_SUBSCRIPTIONS_TOKEN?: string;
};
export interface SubscriptionStore {
  get(id: string): Promise<Subscription | null>;
  findToken(
    action: "confirm" | "unsubscribe",
    hash: string,
  ): Promise<Subscription | null>;
  findIndex(index: string): Promise<Subscription | null>;
  create(record: Subscription, ttl: number): Promise<boolean>;
  confirm(record: Subscription, ttl: number): Promise<boolean>;
  notified(record: Subscription, ttl: number): Promise<void>;
  remove(record: Subscription): Promise<void>;
  active(
    cursor?: string,
  ): Promise<{ records: Subscription[]; cursor?: string }>;
  prune(): Promise<void>;
}
const digest = async (value: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  )
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
const expiry = (ttl: number) => new Date(Date.now() + ttl * 1000).toISOString();
function kvStore(kv: EventKV): SubscriptionStore {
  const get = async (id: string) => {
    const raw = await kv.get("alert:" + id);
    return raw ? (JSON.parse(raw) as Subscription) : null;
  };
  const write = async (r: Subscription, ttl: number) => {
    await kv.put("alert:" + r.id, JSON.stringify(r), { expirationTtl: ttl });
    await kv.put(r.index, r.id, { expirationTtl: ttl });
    await kv.put("unsubscribe:" + (await digest(r.unsubscribe)), r.id, {
      expirationTtl: ttl,
    });
  };
  return {
    get,
    async findToken(action, hash) {
      const id = await kv.get(
        (action === "confirm" ? "confirm:" : "unsubscribe:") + hash,
      );
      return id ? get(id) : null;
    },
    async findIndex(index) {
      const id = await kv.get(index);
      return id ? get(id) : null;
    },
    async create(r, ttl) {
      if (await kv.get(r.index)) {
        const previous = await this.findIndex(r.index);
        if (previous) return false;
      }
      await write(r, ttl);
      await kv.put(r.confirmKey, r.id, { expirationTtl: ttl });
      return true;
    },
    async confirm(r, ttl) {
      const current = await get(r.id);
      if (!current || current.status !== "pending") return false;
      await write(
        { ...r, status: "active", confirmedAt: new Date().toISOString() },
        ttl,
      );
      return true;
    },
    async notified(r, ttl) {
      if (await get(r.id))
        await write(
          { ...r, status: "notified", notifiedAt: new Date().toISOString() },
          ttl,
        );
    },
    async remove(r) {
      await Promise.all(
        [
          "alert:" + r.id,
          r.index,
          r.confirmKey,
          "unsubscribe:" + (await digest(r.unsubscribe)),
        ].map((k) => kv.delete(k)),
      );
    },
    async active(cursor) {
      const page = await kv.list({ prefix: "alert:", cursor, limit: 100 });
      const records = (
        await Promise.all(page.keys.map((k) => get(k.name.slice(6))))
      ).filter((r): r is Subscription => !!r && r.status === "active");
      return { records, cursor: page.list_complete ? undefined : page.cursor };
    },
    async prune() {},
  };
}
type DatabaseRow = {
  id: string;
  email: string;
  event_id: string;
  event_name: string;
  status: Subscription["status"];
  created_at: string;
  confirmed_at: string | null;
  notified_at: string | null;
  expires_at: string;
  confirmation_hash: string;
  confirmation_expires_at: string;
  unsubscribe_hash: string;
  unsubscribe_token: string;
  email_event_hash: string;
  source?: string;
  consent_version?: string;
};
export async function subscriptionRow(
  r: Subscription,
  expiresAt: string,
): Promise<DatabaseRow> {
  return {
    id: r.id,
    email: r.email,
    event_id: r.eventId,
    event_name: r.name,
    status: r.status,
    created_at: r.createdAt,
    confirmed_at: r.confirmedAt || null,
    notified_at: r.notifiedAt || null,
    expires_at: expiresAt,
    confirmation_hash: r.confirmKey.replace(/^confirm:/, ""),
    confirmation_expires_at: new Date(
      new Date(r.createdAt).getTime() + 14 * 86400_000,
    ).toISOString(),
    unsubscribe_hash: await digest(r.unsubscribe),
    unsubscribe_token: r.unsubscribe,
    email_event_hash: r.index.replace(/^email-event:/, ""),
    source: "website",
    consent_version: "events-v1",
  };
}
function fromRow(r: DatabaseRow): Subscription {
  return {
    id: r.id,
    email: r.email,
    eventId: r.event_id,
    name: r.event_name,
    status: r.status,
    createdAt: r.created_at,
    unsubscribe: r.unsubscribe_token,
    index: "email-event:" + r.email_event_hash,
    confirmKey: "confirm:" + r.confirmation_hash,
    ...(r.confirmed_at ? { confirmedAt: r.confirmed_at } : {}),
    ...(r.notified_at ? { notifiedAt: r.notified_at } : {}),
    expiresAt: r.expires_at,
  };
}
export function supabaseSubscriptionStore(
  url: string,
  key: string,
  transport: typeof fetch = fetch,
  gateway = false,
): SubscriptionStore {
  const base = new URL(url);
  if (
    base.protocol !== "https:" ||
    base.username ||
    base.password ||
    key.startsWith("sb_publishable_") ||
    !key
  )
    throw Error("subscription-store-configuration");
  const headers: Record<string, string> = {
    [gateway ? "x-trix-subscription-key" : "apikey"]: key,
    "Content-Type": "application/json",
  };
  if (!gateway && key.split(".").length === 3)
    headers.Authorization = "Bearer " + key;
  async function request(
    method: string,
    filters: Record<string, string>,
    body?: unknown,
    prefer = "return=representation",
  ) {
    const target = gateway
      ? new URL(base.href.replace(/\/$/, "") + "/trix_event_subscriptions")
      : new URL("/rest/v1/trix_event_subscriptions", base);
    for (const [k, v] of Object.entries(filters)) target.searchParams.set(k, v);
    const response = await transport(target, {
      method,
      headers: { ...headers, Prefer: prefer },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw Error("subscription-store-unavailable");
    return response.status === 204
      ? []
      : ((await response.json()) as DatabaseRow[]);
  }
  const find = async (filters: Record<string, string>) => {
    const rows = await request("GET", {
      ...filters,
      expires_at: "gt." + new Date().toISOString(),
      limit: "1",
    });
    return rows[0] ? fromRow(rows[0]) : null;
  };
  return {
    get: (id) => find({ id: "eq." + id }),
    findToken: (action, hash) =>
      find(
        action === "confirm"
          ? {
              confirmation_hash: "eq." + hash,
              confirmation_expires_at: "gt." + new Date().toISOString(),
            }
          : { unsubscribe_hash: "eq." + hash },
      ),
    findIndex: (index) =>
      find({ email_event_hash: "eq." + index.replace(/^email-event:/, "") }),
    async create(r, ttl) {
      await request(
        "DELETE",
        {
          email_event_hash: "eq." + r.index.replace(/^email-event:/, ""),
          expires_at: "lte." + new Date().toISOString(),
        },
        undefined,
        "return=minimal",
      );
      const rows = await request(
        "POST",
        { on_conflict: "email_event_hash", select: "id" },
        await subscriptionRow(r, expiry(ttl)),
        "resolution=ignore-duplicates,return=representation",
      );
      return rows.length === 1;
    },
    async confirm(r, ttl) {
      const rows = await request(
        "PATCH",
        {
          id: "eq." + r.id,
          status: "eq.pending",
          expires_at: "gt." + new Date().toISOString(),
          select: "id",
        },
        {
          status: "active",
          confirmed_at: new Date().toISOString(),
          expires_at: expiry(ttl),
        },
      );
      return rows.length === 1;
    },
    async notified(r, ttl) {
      await request(
        "PATCH",
        { id: "eq." + r.id, status: "eq.active" },
        {
          status: "notified",
          notified_at: new Date().toISOString(),
          expires_at: expiry(ttl),
        },
        "return=minimal",
      );
    },
    async remove(r) {
      await request(
        "DELETE",
        { id: "eq." + r.id },
        undefined,
        "return=minimal",
      );
    },
    async active(cursor) {
      const rows = await request("GET", {
        status: "eq.active",
        expires_at: "gt." + new Date().toISOString(),
        order: "id.asc",
        limit: "100",
        ...(cursor ? { id: "gt." + cursor } : {}),
      });
      return {
        records: rows.map(fromRow),
        cursor: rows.length === 100 ? rows.at(-1)!.id : undefined,
      };
    },
    async prune() {
      await request(
        "DELETE",
        { expires_at: "lte." + new Date().toISOString() },
        undefined,
        "return=minimal",
      );
    },
  };
}
export function subscriptionStore(
  env: SubscriptionEnv,
): SubscriptionStore | null {
  if (env.SUBSCRIPTIONS_STORAGE === "maintenance") return null;
  if (env.SUBSCRIPTIONS_STORAGE === "supabase") {
    if (env.SUPABASE_SUBSCRIPTIONS_GATEWAY || env.SUPABASE_SUBSCRIPTIONS_TOKEN)
      return env.SUPABASE_SUBSCRIPTIONS_GATEWAY &&
        env.SUPABASE_SUBSCRIPTIONS_TOKEN
        ? supabaseSubscriptionStore(
            env.SUPABASE_SUBSCRIPTIONS_GATEWAY,
            env.SUPABASE_SUBSCRIPTIONS_TOKEN,
            fetch,
            true,
          )
        : null;
    return env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY
      ? supabaseSubscriptionStore(
          env.SUPABASE_URL,
          env.SUPABASE_SERVICE_ROLE_KEY,
        )
      : null;
  }
  if (env.SUBSCRIPTIONS_STORAGE && env.SUBSCRIPTIONS_STORAGE !== "kv")
    return null;
  return env.EVENTS_STORE ? kvStore(env.EVENTS_STORE) : null;
}
