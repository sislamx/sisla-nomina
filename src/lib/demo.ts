// Modo de demostración: SÓLO en `npm run dev` y con VITE_MODO_DEMO="true" en .env.local.
// Entra sin Supabase, con datos de ejemplo y el rol elegido en pantalla. En un build de producción
// `import.meta.env.DEV` es false y esto queda apagado siempre.
import type { Rol } from "@/lib/nomina";

export const MODO_DEMO = import.meta.env.DEV && import.meta.env.VITE_MODO_DEMO === "true";

const CLAVE_ROL = "nomina.demo.rol";

export function rolDemo(): Rol {
  try {
    const r = localStorage.getItem(CLAVE_ROL);
    return r === "socio" || r === "admin" || r === "nominista" || r === "cliente" ? r : "socio";
  } catch {
    return "socio";
  }
}

export function cambiarRolDemo(rol: Rol) {
  try {
    localStorage.setItem(CLAVE_ROL, rol);
  } catch {
    /* sin almacenamiento */
  }
  window.location.reload();
}
