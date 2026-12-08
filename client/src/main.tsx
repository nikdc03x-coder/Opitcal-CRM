import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "react-router";

import { AppThemeProvider } from "./theme/ThemeContext";
import { router } from "./app/router";
import PwaUpdatePrompt from "./components/PwaUpdatePrompt";

// Start React with shared dynamic ThemeProvider (light & dark mode support), root PWA updater, and router.
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AppThemeProvider>
      <RouterProvider router={router} />
      <PwaUpdatePrompt />
    </AppThemeProvider>
  </React.StrictMode>,
);
