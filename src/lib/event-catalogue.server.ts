import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { DirectoryEvent } from "./events";
let cached: DirectoryEvent[] | undefined;
export function readEventCatalogue() {
  return (cached ??= JSON.parse(
    readFileSync(
      path.join(process.cwd(), "public/events/catalogue.json"),
      "utf8",
    ),
  ) as DirectoryEvent[]);
}
