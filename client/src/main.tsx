import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "react-router";

import { AppThemeProvider } from "./theme/ThemeContext";
import { router } from "./app/router";
import { PWA_UPDATE_EVENT } from "./components/layout/PwaInstallBanner";

// Register Service Worker for installable PWA shell & safe update prompts.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then((registration) => {
        const notifyWaiting = (sw: ServiceWorker | null) => {
          if (sw) {
            window.dispatchEvent(new CustomEvent(PWA_UPDATE_EVENT, { detail: { waiting: sw } }));
          }
        };

        if (registration.waiting) {
          notifyWaiting(registration.waiting);
        }

        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              notifyWaiting(registration.waiting ?? installing);
            }
          });
        });
      })
      .catch(() => {
        // Non-fatal: app continues normally without SW.
      });
  });
}

// Start React with shared dynamic ThemeProvider (light & dark mode support) and router.
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AppThemeProvider>
      <RouterProvider router={router} />
    </AppThemeProvider>
  </React.StrictMode>,
);
