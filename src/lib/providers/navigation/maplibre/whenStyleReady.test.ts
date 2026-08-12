import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { whenStyleReady } from "@/lib/providers/navigation/maplibre/whenStyleReady";

type FakeMap = {
  getStyle: () => { layers: unknown[] } | undefined;
  on: (event: string, handler: () => void) => void;
  off: (event: string, handler: () => void) => void;
  emit: (event: string) => void;
  setStylePresent: (value: boolean) => void;
};

function createFakeMap(initialPresent: boolean): FakeMap {
  const handlers = new Map<string, Set<() => void>>();
  let stylePresent = initialPresent;

  return {
    getStyle: () => (stylePresent ? { layers: [{ id: "background" }] } : undefined),
    on(event, handler) {
      const set = handlers.get(event) ?? new Set();
      set.add(handler);
      handlers.set(event, set);
    },
    off(event, handler) {
      handlers.get(event)?.delete(handler);
    },
    emit(event) {
      for (const handler of [...(handlers.get(event) ?? [])]) {
        handler();
      }
    },
    setStylePresent(value) {
      stylePresent = value;
    },
  };
}

describe("whenStyleReady", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs immediately when the style document is already present", () => {
    const map = createFakeMap(true);
    const callback = vi.fn(() => true);

    whenStyleReady(map as never, callback);

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("waits until style becomes mutable via style.load", () => {
    const map = createFakeMap(false);
    const callback = vi.fn(() => true);

    whenStyleReady(map as never, callback);
    expect(callback).not.toHaveBeenCalled();

    map.setStylePresent(true);
    map.emit("style.load");

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("does not rely solely on a missed load event", () => {
    const map = createFakeMap(false);
    const callback = vi.fn(() => true);

    whenStyleReady(map as never, callback);
    map.setStylePresent(true);
    vi.advanceTimersByTime(100);

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("keeps waiting when callback returns false", () => {
    const map = createFakeMap(true);
    const callback = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);

    whenStyleReady(map as never, callback);
    expect(callback).toHaveBeenCalledTimes(1);

    map.emit("styledata");
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it("cancel prevents a late callback", () => {
    const map = createFakeMap(false);
    const callback = vi.fn(() => true);

    const cancel = whenStyleReady(map as never, callback);
    cancel();
    map.setStylePresent(true);
    map.emit("idle");
    vi.advanceTimersByTime(200);

    expect(callback).not.toHaveBeenCalled();
  });
});
