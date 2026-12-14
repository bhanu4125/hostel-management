import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The shared package ships TypeScript source; let Next transpile it.
  transpilePackages: ["@hms/shared"],
};

export default nextConfig;
