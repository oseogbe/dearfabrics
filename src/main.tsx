import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import { LazyMotion, MotionConfig } from "framer-motion";
import App from "./App";
import { PageSpinner } from "./components/brand/Brand";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        {/* Framer Motion's animation features load after first paint (LazyMotion + m.*). */}
        <LazyMotion features={() => import("./lib/motion-features").then((mod) => mod.default)} strict>
          <MotionConfig reducedMotion="user">
            <Suspense fallback={<PageSpinner />}>
              <App />
            </Suspense>
          </MotionConfig>
        </LazyMotion>
      </QueryClientProvider>
    </HelmetProvider>
  </StrictMode>,
);
