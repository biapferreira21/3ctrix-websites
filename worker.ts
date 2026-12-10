import openNextWorker from "./.open-next/worker.js";
import { notifyConfirmedDates, type AlertEnv } from "./src/lib/event-alerts";
export * from "./.open-next/worker.js";
const worker = {
  ...openNextWorker,
  async scheduled(
    _controller: unknown,
    env: AlertEnv,
    ctx: { waitUntil(p: Promise<unknown>): void },
  ) {
    ctx.waitUntil(notifyConfirmedDates(env));
  },
};
export default worker;
