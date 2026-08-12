import { describe, expect, it, vi } from "vitest";

/**
 * Stale-request guard used by the search controller:
 * only the latest request id may commit results.
 */
function createRequestGate() {
  let latestId = 0;

  return {
    nextId() {
      latestId += 1;
      return latestId;
    },
    isCurrent(id: number) {
      return id === latestId;
    },
  };
}

describe("stale request gate", () => {
  it("ignores older responses after a newer request starts", async () => {
    const gate = createRequestGate();
    const committed: string[] = [];

    const run = async (label: string, delayMs: number) => {
      const id = gate.nextId();
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      if (gate.isCurrent(id)) {
        committed.push(label);
      }
    };

    await Promise.all([run("old", 30), run("new", 5)]);
    expect(committed).toEqual(["new"]);
  });

  it("AbortController aborts mark requests as cancelled", () => {
    const controller = new AbortController();
    const onAbort = vi.fn();
    controller.signal.addEventListener("abort", onAbort);
    controller.abort();
    expect(controller.signal.aborted).toBe(true);
    expect(onAbort).toHaveBeenCalledTimes(1);
  });
});
