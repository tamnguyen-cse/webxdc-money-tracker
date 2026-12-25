import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "@/app";
import { GlassSurfaceProvider, startGlass } from "@/ui";
// oxlint-disable-next-line import/no-unassigned-import -- a stylesheet is imported for its effect
import "@/styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root element to mount the app into");

startGlass();

/* The controls keep the kit's own clear glass: since 4.0 its default is `hybrid`, frosted with a
   clear rim, which would change every button, field and card. */
createRoot(root).render(
  <StrictMode>
    <GlassSurfaceProvider surface="liquid">
      <App />
    </GlassSurfaceProvider>
  </StrictMode>,
);
