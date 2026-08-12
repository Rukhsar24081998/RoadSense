import { afterEach, describe, expect, it, vi } from "vitest";

import { debounce } from "@/lib/search/debounce";

describe("debounce", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not invoke immediately", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const debounced = debounce(fn, 500);

    debounced("a");
    expect(fn).not.toHaveBeenCalled();
  });

  it("invokes once after the wait with the latest args", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const debounced = debounce(fn, 500);

    debounced("a");
    debounced("ab");
    debounced("abc");
    vi.advanceTimersByTime(500);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith("abc");
  });

  it("cancel prevents a pending invocation", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const debounced = debounce(fn, 500);

    debounced("a");
    debounced.cancel();
    vi.advanceTimersByTime(500);

    expect(fn).not.toHaveBeenCalled();
  });
});
