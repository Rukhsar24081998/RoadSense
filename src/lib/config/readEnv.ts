/**
 * Shared helpers for reading environment configuration.
 */

export function readEnv(name: string, fallback = ""): string {
  const value = process.env[name];
  return value && value.trim().length > 0 ? value.trim() : fallback;
}
