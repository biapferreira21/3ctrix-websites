import type { OwnRating, RatingSummary } from "./event-ratings.ts";

type RatingsResponse = {
  summary: RatingSummary | null;
  mine: OwnRating | null;
};
type ReadOptions = {
  signal: AbortSignal;
  transport?: typeof fetch;
  timeoutMs?: number;
};
class RatingsReadError extends Error {
  readonly retryable: boolean;
  constructor(retryable: boolean) {
    super("Ratings could not be loaded.");
    this.retryable = retryable;
  }
}
function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
  });
}

// Only reads are retried. Saving and deleting a rating remain explicit actions.
export async function readEventRatings(
  eventId: string,
  { signal, transport = fetch, timeoutMs = 15000 }: ReadOptions,
): Promise<RatingsResponse> {
  for (let attempt = 0; ; attempt++) {
    if (signal.aborted) throw signal.reason;
    const controller = new AbortController();
    const abort = () => controller.abort(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(
      () =>
        controller.abort(new DOMException("Request timed out", "TimeoutError")),
      timeoutMs,
    );
    try {
      const response = await transport(
        "/api/events/ratings?event=" + encodeURIComponent(eventId),
        {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        },
      );
      if (!response.ok)
        throw new RatingsReadError(
          response.status === 408 || response.status >= 500,
        );
      const data: RatingsResponse = await response.json();
      if (signal.aborted) throw signal.reason;
      if (!data || !("summary" in data) || !("mine" in data))
        throw new RatingsReadError(true);
      return data;
    } catch (error) {
      if (
        signal.aborted ||
        attempt >= 2 ||
        (error instanceof RatingsReadError && !error.retryable)
      )
        throw error;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
    }
    await pause(attempt === 0 ? 500 : 1500, signal);
  }
}
