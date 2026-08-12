"use client";

import { usePlaceSearch } from "@/lib/search/usePlaceSearch";
import type { Place } from "@/types/place";

type PlaceSearchPanelProps = {
  id: string;
  title: string;
  placeholder: string;
  selectedPlace: Place | null;
  onSelect: (place: Place) => void;
  onClear?: () => void;
  idleHint?: string;
};

export function PlaceSearchPanel({
  id,
  title,
  placeholder,
  selectedPlace,
  onSelect,
  onClear,
  idleHint = "Search, pause or press Search, then pick a result.",
}: PlaceSearchPanelProps) {
  const { query, setQuery, results, status, errorMessage, searchNow, clearResults } =
    usePlaceSearch();

  return (
    <div className="border-rs-border/70 bg-rs-bg/40 rounded-xl border">
      <div className="flex items-center justify-between px-3 pt-2">
        <p className="text-rs-accent text-[10px] font-medium tracking-wide uppercase">{title}</p>
        {selectedPlace && onClear ? (
          <button
            type="button"
            className="text-rs-muted hover:text-rs-fg text-[11px] underline-offset-2 hover:underline"
            onClick={() => {
              onClear();
              clearResults();
              setQuery("", { search: false });
            }}
          >
            Clear
          </button>
        ) : null}
      </div>

      <form
        className="flex gap-2 p-3 pt-2"
        onSubmit={(event) => {
          event.preventDefault();
          searchNow();
        }}
      >
        <label className="sr-only" htmlFor={id}>
          {title}
        </label>
        <input
          id={id}
          type="search"
          value={query}
          autoComplete="off"
          placeholder={placeholder}
          className="border-rs-border bg-rs-bg text-rs-fg ring-rs-accent placeholder:text-rs-muted min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2"
          onChange={(event) => setQuery(event.target.value)}
        />
        <button
          type="submit"
          className="bg-rs-accent rounded-lg px-3 py-2 text-sm font-medium text-white transition hover:brightness-110 disabled:opacity-60"
          disabled={status === "loading" || query.trim().length < 2}
        >
          {status === "loading" ? "…" : "Search"}
        </button>
      </form>

      <div className="border-rs-border/60 border-t px-3 py-2">
        {status === "idle" && !selectedPlace ? (
          <p className="text-rs-muted text-xs">{idleHint}</p>
        ) : null}

        {status === "loading" ? (
          <p className="text-rs-muted text-xs" role="status">
            Searching…
          </p>
        ) : null}

        {status === "empty" ? (
          <p className="text-rs-muted text-xs" role="status">
            No places found. Try a fuller name, landmark, or nearby area.
          </p>
        ) : null}

        {status === "error" ? (
          <p className="text-xs text-red-300" role="alert">
            {errorMessage ?? "Search failed. Please try again."}
          </p>
        ) : null}

        {status === "success" ? (
          <ul
            className="max-h-40 space-y-1 overflow-y-auto"
            role="listbox"
            aria-label={`${title} results`}
          >
            {results.map((place) => {
              const isSelected = selectedPlace?.id === place.id;
              return (
                <li key={place.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`w-full rounded-lg px-2 py-2 text-left transition ${
                      isSelected ? "bg-rs-accent/20" : "hover:bg-rs-bg/80"
                    }`}
                    onClick={() => {
                      onSelect(place);
                      clearResults();
                      setQuery(place.label, { search: false });
                    }}
                  >
                    <span className="text-rs-fg block text-sm font-medium">{place.label}</span>
                    {place.context ? (
                      <span className="text-rs-muted mt-0.5 block text-xs">{place.context}</span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}

        {selectedPlace && status !== "success" ? (
          <div>
            <p className="text-rs-fg text-sm font-medium">{selectedPlace.label}</p>
            {selectedPlace.context ? (
              <p className="text-rs-muted text-xs">{selectedPlace.context}</p>
            ) : null}
            <p className="text-rs-muted mt-1 font-mono text-[11px]">
              {selectedPlace.coordinates.lat.toFixed(5)}, {selectedPlace.coordinates.lng.toFixed(5)}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
