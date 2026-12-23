import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./App";
import { SessaoProvider } from "./lib/sessao";
import { ToastProvider } from "./lib/toast";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <SessaoProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </SessaoProvider>
    </BrowserRouter>
  </StrictMode>,
);
