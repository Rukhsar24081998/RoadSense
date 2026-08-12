/**
 * Vercel-compatible Next.js config.
 * Keep lean — MapLibre GL runs client-side only (see MapCanvas).
 */
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
};

export default nextConfig;
