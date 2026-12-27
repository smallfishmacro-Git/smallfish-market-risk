import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// A preview of a branch reads the data of the branch with the same name in market-dashboard, if there is one. Production always reads main.
const branch = process.env.VERCEL_ENV === "preview" ? process.env.VERCEL_GIT_COMMIT_REF || "main" : "main";

export default defineConfig({
  plugins: [react()],
  define: { __DATA_BRANCH__: JSON.stringify(branch) },
  server: {
    proxy: {
      "/api": "http://localhost:3000",
    },
  },
});
