import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { startLogFlushing } from "@/lib/logger";

// Starts the periodic drain of the local log buffer into public.client_events.
// Here rather than inside a component so it runs once per page load, before the
// first render -- a crash during mount is exactly the kind of failure that has
// been invisible until now.
startLogFlushing();

createRoot(document.getElementById("root")!).render(<App />);
