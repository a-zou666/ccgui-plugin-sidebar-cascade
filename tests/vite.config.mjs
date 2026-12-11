import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const appRoot = path.resolve(
  process.env.CCGUI_APP_ROOT ?? path.resolve(pluginRoot, "../../desktop-cc-gui"),
);
const require = createRequire(path.join(appRoot, "package.json"));
const { default: react } = require("@vitejs/plugin-react");
const { default: tailwindcss } = require("@tailwindcss/vite");

export default {
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.join(appRoot, "src"),
      react: path.join(appRoot, "node_modules/react"),
      "react-dom": path.join(appRoot, "node_modules/react-dom"),
    },
  },
  optimizeDeps: { include: [] },
  server: {
    fs: { allow: [appRoot, path.resolve(pluginRoot, "..")] },
  },
};
