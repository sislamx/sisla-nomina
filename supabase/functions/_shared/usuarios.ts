// Reglas puras de gestionar-usuario (sin Deno), para probarlas con vitest.

export type Rol = "socio" | "admin" | "nominista" | "cliente";
export const ROLES: Rol[] = ["socio", "admin", "nominista", "cliente"];

export type Peticion =
  | { accion: "crear"; correo: string; nombre: string; rol: Rol; modo: "invitacion" | "temporal" }
  | { accion: "desactivar" | "reactivar" | "temporal"; user_id: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CORREO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Valida y normaliza la petición; devuelve el mensaje de error para el usuario si no es válida. */
export function validarPeticion(cuerpo: unknown): Peticion | string {
  const c = (cuerpo ?? {}) as Record<string, unknown>;
  if (c.accion === "crear") {
    const correo = typeof c.correo === "string" ? c.correo.trim().toLowerCase() : "";
    const nombre = typeof c.nombre === "string" ? c.nombre.trim().replace(/\s+/g, " ") : "";
    if (!CORREO.test(correo)) return "Escribe un correo válido.";
    if (!nombre) return "Escribe el nombre.";
    if (!ROLES.includes(c.rol as Rol)) return "Elige el rol.";
    if (c.modo !== "invitacion" && c.modo !== "temporal") return "Elige cómo se crea la cuenta.";
    return { accion: "crear", correo, nombre, rol: c.rol as Rol, modo: c.modo };
  }
  if (c.accion === "desactivar" || c.accion === "reactivar" || c.accion === "temporal") {
    if (typeof c.user_id !== "string" || !UUID.test(c.user_id)) return "Falta la persona.";
    return { accion: c.accion, user_id: c.user_id };
  }
  return "Acción no válida.";
}

/** Contraseña temporal: 16 caracteres sin ambiguos (sin 0/O, 1/l/I). Se muestra una sola vez y no se guarda. */
export function contrasenaTemporal(aleatorio: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  return Array.from(aleatorio(16), (b) => abc[b % abc.length]).join("");
}

/** Bloqueo en Auth: ~100 años al desactivar; "none" al reactivar. Nunca se borra la cuenta. */
export const duracionBloqueo = (accion: "desactivar" | "reactivar") => (accion === "desactivar" ? "876000h" : "none");

/**
 * Regla de roles (espejo de private.nom_puede_gestionar_como; la base la vuelve a exigir): el socio maneja a
 * todos; el admin sólo crea y maneja noministas y clientes, y no asigna los roles socio ni admin.
 * actual: rol que hoy tiene la persona (null al crearla). nuevo: rol que se le asigna (null si no cambia).
 */
export function puedeGestionar(actor: Rol | null | undefined, actual: Rol | null, nuevo: Rol | null) {
  if (actor === "socio") return true;
  if (actor !== "admin") return false;
  const operativo = (r: Rol | null) => r === null || r === "nominista" || r === "cliente";
  return operativo(actual) && operativo(nuevo);
}
