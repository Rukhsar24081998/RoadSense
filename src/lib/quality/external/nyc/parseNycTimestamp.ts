/**
 * Parse NYC Open Data timestamps into ISO-8601 UTC.
 * SODA often returns naive datetimes without a timezone suffix.
 */
export function parseNycTimestamp(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const withZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed) ? trimmed : `${trimmed}Z`;
  const ms = Date.parse(withZone);
  if (!Number.isFinite(ms)) {
    return null;
  }
  return new Date(ms).toISOString();
}
