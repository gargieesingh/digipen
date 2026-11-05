import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../shared/base.css";
import { installErrorReporting } from "../shared/telemetry";
import { OverlayApp } from "./OverlayApp";

installErrorReporting();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <OverlayApp />
  </StrictMode>,
);
