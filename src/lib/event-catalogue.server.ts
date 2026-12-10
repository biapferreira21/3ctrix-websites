import "server-only";
import { cache } from "react";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { liveCatalogue } from "./event-catalogue-live.server";
import type { PlatformEnv } from "./event-platform.server";
export const readEventSnapshot = cache(async () =>
  liveCatalogue(getCloudflareContext().env as unknown as PlatformEnv),
);
export const readEventCatalogue = async () =>
  (await readEventSnapshot()).events;
