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
  // ALLOW_UNCONFIGURED_BUILD opts a build out, and exists for exactly one case:
  // a verification build whose output is thrown away. CI compiles to prove the
  // code compiles, never to deploy, and a contributor should be able to do the
  // same without Supabase credentials.
  //
  // Deliberately not VITE_ prefixed, so it stays a build-time switch rather than
  // something inlined into the bundle. Vercel never sets it, so anything that
  // reaches a user is still checked -- and saying "this build is not for
  // deployment" is honest, where invented credentials would satisfy the check by
  // lying to it and hand you a bundle that cannot reach Supabase.
  if (command === "build" && env.ALLOW_UNCONFIGURED_BUILD !== "true") {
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
          `not in a file. If this build is only checking that the code compiles ` +
          `and its output will be discarded, set ALLOW_UNCONFIGURED_BUILD=true.`,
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
