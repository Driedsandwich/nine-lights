import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Modified from the QoreChain fullstack-web template for static Diana hosting.
export default defineConfig({
  plugins: [react()],
  base: "./",
  server: { port: 5173 },
  build: {
    target: ["es2020", "safari15"],
    license: { fileName: "THIRD_PARTY_LICENSES.md" },
  },
});
