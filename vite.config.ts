import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Relative asset paths so the build works both at a domain root (local preview)
  // and under a sub-path such as GitHub Pages (/electronics-workstation/).
  // Revisit if a client-side router with deep links is added.
  base: "./",
});
