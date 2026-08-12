"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { getClientGeocodingProvider } from "@/lib/providers/navigation/geocoding/clientGeocodingProvider";
import type { Place } from "@/types/place";

export type PlaceSearchStatus = "idle" | "loading" | "success" | "empty" | "error";

const MIN_QUERY_LENGTH = 2;
/** Delay after typing pauses before searching — not per-keystroke autocomplete. */
export const PLACE_SEARCH_DEBOUNCE_MS = 700;

type SetQueryOptions = {
  /** When false, updates the input without scheduling a search. */
  search?: boolean;
};

type UsePlaceSearchResult = {
  query: string;
  setQuery: (value: string, options?: SetQueryOptions) => void;
  results: Place[];
  status: PlaceSearchStatus;
  errorMessage: string | null;
  searchNow: () => void;
  clearResults: () => void;
};

/**
 * Place search controller with debounce, abort of stale requests, and status UX.
 *
 * Nominatim forbids high-volume autocomplete. We only request after the user
 * pauses typing (debounce) or explicitly submits — never on every keystroke.
 */
export function usePlaceSearch(): UsePlaceSearchResult {
  const [query, setQueryState] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [status, setStatus] = useState<PlaceSearchStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const searchGenerationRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const skipDebouncedSearchRef = useRef(false);
  const provider = useMemo(() => getClientGeocodingProvider(), []);

  const runSearch = useCallback(
    async (rawQuery: string) => {
      const normalized = rawQuery.trim();
      if (normalized.length < MIN_QUERY_LENGTH) {
        abortRef.current?.abort();
        setResults([]);
        setStatus("idle");
        setErrorMessage(null);
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const requestId = ++requestIdRef.current;

      setStatus("loading");
      setErrorMessage(null);

      try {
        const places = await provider.searchPlaces(normalized, {
          limit: 5,
          signal: controller.signal,
        });

        if (requestId !== requestIdRef.current) {
          return;
        }

        setResults(places);
        setStatus(places.length === 0 ? "empty" : "success");
      } catch (error) {
        if (controller.signal.aborted || requestId !== requestIdRef.current) {
          return;
        }
        setResults([]);
        setStatus("error");
        setErrorMessage(error instanceof Error ? error.message : "Search failed");
      }
    },
    [provider],
  );

  useEffect(() => {
    if (skipDebouncedSearchRef.current) {
      skipDebouncedSearchRef.current = false;
      return;
    }

    const generation = ++searchGenerationRef.current;
    const timer = setTimeout(() => {
      if (generation !== searchGenerationRef.current) {
        return;
      }
      void runSearch(query);
    }, PLACE_SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [query, runSearch]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const setQuery = useCallback((value: string, options?: SetQueryOptions) => {
    if (options?.search === false) {
      skipDebouncedSearchRef.current = true;
      searchGenerationRef.current += 1;
    }
    setQueryState(value);
  }, []);

  const searchNow = useCallback(() => {
    // Invalidate any pending debounced timer callback.
    searchGenerationRef.current += 1;
    skipDebouncedSearchRef.current = true;
    void runSearch(query);
  }, [query, runSearch]);

  const clearResults = useCallback(() => {
    searchGenerationRef.current += 1;
    abortRef.current?.abort();
    requestIdRef.current += 1;
    setResults([]);
    setStatus("idle");
    setErrorMessage(null);
  }, []);

  return {
    query,
    setQuery,
    results,
    status,
    errorMessage,
    searchNow,
    clearResults,
  };
}
