import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauri } from "./lib/api";
import { handleEditorClose } from "./lib/editorSaves";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import "./styles/app.css";

// One listener for the lifetime of the window, also across editor remounts.
if (isTauri) void getCurrentWindow().onCloseRequested((event) => handleEditorClose(event, () => void getCurrentWindow().destroy()));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
