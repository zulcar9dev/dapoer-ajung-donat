import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Output minimal untuk Docker (lihat node_modules/next/dist/docs/.../output.md).
  // Runner di Dockerfile menjalankan .next/standalone/server.js.
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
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
