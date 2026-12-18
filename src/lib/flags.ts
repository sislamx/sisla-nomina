// Banderas de funciones. Apagadas = no se muestran ni tienen ruta; el código se conserva para encenderlas después.

/** Calculadora de estimados: apagada (bloque «Edición y ajustes»). */
export const CALCULADORA_ACTIVA = false;

/**
 * «Iniciar Sesión con Microsoft»: apagado; el botón no se muestra. Para encenderlo hay que configurar el registro
 * de la app en Entra ID y el proveedor azure en Supabase, y poner VITE_LOGIN_MICROSOFT="true".
 */
export const LOGIN_MICROSOFT = import.meta.env.VITE_LOGIN_MICROSOFT === "true";
