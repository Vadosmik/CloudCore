import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";

import { router } from "./router";
import "./index.css";

import { RefreshProvider } from "./context/RefreshContext";
import { applyTheme, getTheme } from "./utils/theme";

// motyw ustawiany przed pierwszym renderem, żeby nie mignął jasny
applyTheme(getTheme());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RefreshProvider>
      <RouterProvider router={router} />
    </RefreshProvider>
  </StrictMode>,
);
