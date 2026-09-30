import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), "");

  // A production build cannot otherwise tell you the configuration is wrong.
  // Vite inlines a missing VITE_ value as undefined and builds happily, so the
  // artefact looks identical whether or not it can reach Supabase -- which is
  // how a deployment ends up serving a landing page whose every data request
  // fails. Worse once this is wrapped for Android: a web build can be fixed with
  // a redeploy, while a broken APK has to be reinstalled on every device.
  if (command === "build") {
    const missing = [
      !env.VITE_SUPABASE_URL && "VITE_SUPABASE_URL",
      !env.VITE_SUPABASE_ANON_KEY &&
        !env.VITE_SUPABASE_PUBLISHABLE_KEY &&
        "VITE_SUPABASE_ANON_KEY or VITE_SUPABASE_PUBLISHABLE_KEY",
    ].filter(Boolean);

    if (missing.length > 0) {
      throw new Error(
        `Refusing to build without Supabase configuration.\n` +
          `Missing: ${missing.join(", ")}\n` +
          `See .env.example. In CI or on Vercel these are set per environment, ` +
          `not in a file.`,
      );
    }
  }

  return {
    server: {
      host: "::",
      port: Number(env.PORT) || 8080,
      hmr: {
        overlay: false,
      },
    },
    plugins: [
      react(),
    ].filter(Boolean),
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./__tests__/setup.ts'],
    },
  };
});
