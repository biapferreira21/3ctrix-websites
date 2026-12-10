import {
  platformDB,
  PlatformError,
  type PlatformEnv,
} from "./event-platform.server.ts";
import type { DirectoryEvent } from "./events.ts";
export type CatalogueSnapshot = {
  events: DirectoryEvent[];
  metadata: {
    snapshotAt: string;
    updatedAt: string;
    total: number;
    sourceRecords: number;
    origins: Record<string, number>;
    measured: number;
    sha256: string;
    revision?: number;
  };
};
const cache = new Map<
  string,
  { expires: number; value: Promise<CatalogueSnapshot> }
>();
export function clearLiveCatalogue() {
  cache.clear();
}
export function liveCatalogue(env: PlatformEnv): Promise<CatalogueSnapshot> {
  const key = env.SUPABASE_SUBSCRIPTIONS_GATEWAY || "";
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;
  const value = platformDB(env, "catalogue").then((data) => {
    if (!Array.isArray(data.events) || !data.metadata)
      throw new PlatformError(503, "unavailable");
    return data as CatalogueSnapshot;
  });
  cache.set(key, { expires: Date.now() + 15000, value });
  void value.catch(() => {
    if (cache.get(key)?.value === value) cache.delete(key);
  });
  return value;
}
