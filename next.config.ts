import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Operator dashboard: every page is per-user and per-tenant, so render dynamically.
  cacheComponents: false,
  experimental: {
    // Client router keeps visited pages for 30 s: going back to a menu is instant.
    // Server actions call revalidatePath, which clears this cache after every mutation.
    staleTimes: { dynamic: 30, static: 180 },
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
