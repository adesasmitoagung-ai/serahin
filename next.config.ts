import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Operator dashboard: every page is per-user and per-tenant, so render dynamically.
  cacheComponents: false,
  experimental: {
    // Book manuscripts (PDF/DOCX) are uploaded through a server action.
    serverActions: { bodySizeLimit: "30mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
