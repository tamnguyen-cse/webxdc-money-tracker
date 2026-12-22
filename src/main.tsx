import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "@/app";
// oxlint-disable-next-line import/no-unassigned-import -- a stylesheet is imported for its effect
import "@/styles.css";
import { startGlass } from "@/ui";

/* The quick tempo: lists open by 250 ms (STYLE.md, House UI decisions). */
startGlass();

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root element to mount the app into");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
