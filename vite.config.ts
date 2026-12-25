import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

/**
 * Web版の本番ビルドにCSPを埋め込む。
 * デスクトップ版は src-tauri/tauri.conf.json のCSPを使い、開発サーバーはHMRのため対象外。
 */
const webCsp = (): Plugin => ({
  name: "web-csp",
  apply: (_config, { command }) => command === "build" && !process.env.TAURI_PLATFORM,
  transformIndexHtml: () => [
    {
      tag: "meta",
      attrs: { "http-equiv": "Content-Security-Policy", content: WEB_CSP },
      injectTo: "head-prepend",
    },
  ],
});

const WEB_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-src 'none'",
].join("; ");

// https://vitejs.dev/config/
export default defineConfig(async () => ({
  plugins: [react(), webCsp()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  // ビルド最適化
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          // Reactコアライブラリ
          'vendor-react': ['react', 'react-dom', 'react/jsx-runtime'],
          // UI コンポーネントライブラリ
          'vendor-ui': ['@radix-ui/react-dialog', '@radix-ui/react-dropdown-menu', '@radix-ui/react-select', '@radix-ui/react-tabs'],
          // ドラッグ&ドロップライブラリ
          'vendor-dnd': ['@dnd-kit/core', '@dnd-kit/sortable', '@dnd-kit/utilities'],
          // 日付ライブラリ（CalendarViewで使用）
          'vendor-date': ['date-fns', 'react-day-picker'],
          // 状態管理
          'vendor-store': ['zustand'],
        },
      },
    },
  },
  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      // 3. tell vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));
