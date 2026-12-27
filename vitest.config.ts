import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Unit tests use React and the source aliases without starting TanStack Start.
export default defineConfig({
  plugins: [react()],
  resolve: { tsconfigPaths: true },
});
