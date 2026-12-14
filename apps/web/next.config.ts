import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The shared package ships TypeScript source; let Next transpile it.
  transpilePackages: ["@hms/shared"],
  webpack(config) {
    // @hms/shared uses ESM-style ".js" specifiers for its ".ts" sources.
    config.resolve = {
      ...config.resolve,
      extensionAlias: {
        ".js": [".ts", ".tsx", ".js", ".jsx"],
        ".mjs": [".mts", ".mjs"],
      },
    };
    return config;
  },
};

export default nextConfig;
