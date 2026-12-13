import { createRoot } from "react-dom/client";
import { App } from "./app";
import "./index.css";

const darkMode = matchMedia("(prefers-color-scheme: dark)");
function syncTheme() {
  document.documentElement.classList.toggle("dark", darkMode.matches);
}
syncTheme();
darkMode.addEventListener("change", syncTheme);

createRoot(document.getElementById("root")!).render(<App />);
