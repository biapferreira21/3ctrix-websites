import openNextWorker from "./.open-next/worker.js";
import { notifyConfirmedDates, type AlertEnv } from "./src/lib/event-alerts";
import {
  pruneEventRatings,
  type RatingsEnv,
} from "./src/lib/event-ratings.server";
export * from "./.open-next/worker.js";
const worker = {
  ...openNextWorker,
  async scheduled(
    _controller: unknown,
    env: AlertEnv & RatingsEnv,
    ctx: { waitUntil(p: Promise<unknown>): void },
  ) {
    ctx.waitUntil(notifyConfirmedDates(env));
    ctx.waitUntil(
      pruneEventRatings(env).catch(() => {
        console.error("Rating retention task unavailable.");
      }),
    );
  },
};
export default worker;
