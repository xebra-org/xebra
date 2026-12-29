import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./app.css";

const root = document.getElementById("root");
async function page() {
  if (/^(\/arrive)?\/batch\/?$/.test(location.pathname)) {
    document.title = "Pay many people at once: Xebra testnet demo";
    return (await import("./batch-app.js")).BatchApp;
  }
  return (await import("./app.js")).App;
}

if (root) {
  page().then((Page) =>
    createRoot(root).render(
      <StrictMode>
        <Page />
      </StrictMode>,
    ),
  );
}
