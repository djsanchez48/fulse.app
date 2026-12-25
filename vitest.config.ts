import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    // Boots a real PostgreSQL in memory for the specs that need one. About a
    // second, and the only way to check what a faked Prisma cannot.
    globalSetup: "./tests/db/setup.ts",
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
