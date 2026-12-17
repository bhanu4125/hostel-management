import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@hms/shared": fileURLToPath(new URL("../../packages/shared/src/index.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "prisma/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text"],
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/index.ts", "src/**/*.types.ts", "src/types/**"],
      // Gates sit just below the measured baseline (82% lines at PR #87);
      // raise them as coverage grows, never lower to make a red build pass.
      thresholds: { lines: 75, statements: 75, functions: 80, branches: 72 },
    },
  },
});
