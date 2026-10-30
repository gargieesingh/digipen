import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../shared/base.css";
import { ToolbarApp } from "./ToolbarApp";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ToolbarApp />
  </StrictMode>,
);
