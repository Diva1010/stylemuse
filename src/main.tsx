import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./glass.css";
import App from "./App";

// Offline support and "install to home screen". Only on a real build over HTTPS (or localhost); plain-HTTP LAN has no service workers.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
