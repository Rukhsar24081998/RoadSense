/**
 * Serializes outbound Nominatim calls so we stay under ~1 request/second.
 */

export class RequestRateLimiter {
  private chain: Promise<void> = Promise.resolve();
  private lastStartedAt = 0;

  constructor(private readonly minIntervalMs: number) {}

  async schedule<T>(task: () => Promise<T>): Promise<T> {
    const run = this.chain.then(async () => {
      const waitMs = Math.max(0, this.minIntervalMs - (Date.now() - this.lastStartedAt));
      if (waitMs > 0) {
        await delay(waitMs);
      }
      this.lastStartedAt = Date.now();
      return task();
    });

    // Keep the chain alive even if a task fails.
    this.chain = run.then(
      () => undefined,
      () => undefined,
    );

    return run;
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
