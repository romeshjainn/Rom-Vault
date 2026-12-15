import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";
import { stampBuild } from "./lib/ota/stamp";
import { securityHeaderRules } from "./lib/security/headers";

const isDev = process.env.NODE_ENV === "development";

const ownAddresses = Object.values(networkInterfaces()).flatMap((entries) => (entries ?? []).map((entry) => entry.address));
const tunnelHosts = ["*.ngrok-free.app", "*.ngrok-free.dev", "*.ngrok.app", "*.ngrok.io", "**.devtunnels.ms"];

const build = isDev ? undefined : stampBuild();

const nextConfig: NextConfig = {
  env: build,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    staleTimes: { dynamic: 300, static: 300 },
    serverActions: isDev ? { allowedOrigins: ["localhost:3000", "**.devtunnels.ms"] } : undefined,
  },
  allowedDevOrigins: isDev ? [...ownAddresses, ...tunnelHosts] : undefined,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return securityHeaderRules({ supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL, isDev, build });
  },
};

export default nextConfig;
