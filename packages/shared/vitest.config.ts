import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text"],
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts"],
      // Baseline at PR #87: 99.5% lines / 90% branches.
      thresholds: { lines: 95, statements: 95, functions: 95, branches: 85 },
    },
  },
});
