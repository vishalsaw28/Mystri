import ReactDOM from "react-dom/client";
import App from "./App.js";
import "./app.css";

ReactDOM.createRoot(document.getElementById("root")!).render(<App />);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker
      .register("/sw.js")
      .catch(() => console.warn("Offline mode unavailable"));
  });
}
