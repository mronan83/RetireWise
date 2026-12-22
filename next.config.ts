import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Page-to-page motion through the browser's own view transitions
    // (ADR-035). Where a browser has none, pages simply change.
    viewTransition: true,
  },
};

export default nextConfig;
