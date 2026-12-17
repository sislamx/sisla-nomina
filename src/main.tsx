import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { instalarRecargaModulos } from "./lib/recargaModulos";

// Si una pieza bajo demanda ya no existe porque se desplegó una versión nueva, recarga una vez.
instalarRecargaModulos();

createRoot(document.getElementById("root")!).render(<App />);
