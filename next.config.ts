import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Module natif : chargé tel quel côté serveur, pas embarqué dans le bundle.
  serverExternalPackages: ["better-sqlite3"],
  // La base de référence est lue à l'exécution (copiée dans /tmp sur Vercel).
  outputFileTracingIncludes: { "/**": ["./data/horizon_iii.db"] },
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
