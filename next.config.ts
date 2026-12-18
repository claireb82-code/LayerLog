import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page reads live data from Redis behind a session cookie, so nothing
  // here benefits from prerendering; keep the simpler dynamic-by-default model.
  cacheComponents: false,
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
