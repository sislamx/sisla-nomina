// Mi Cuenta: cambio de contraseña con la sesión iniciada y cambio obligatorio tras una contraseña temporal.
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { MODO_DEMO } from "@/lib/demo";

export const MINIMO_CONTRASENA = 8;

/**
 * La Edge Function gestionar-usuario marca `debe_cambiar_contrasena` al crear una cuenta con contraseña
 * temporal; se quita al fijar una nueva (aquí o con «Olvidé mi contraseña»). Es una regla de la app para guiar
 * el primer acceso: la protección de los datos sigue siendo la RLS.
 */
export const debeCambiarContrasena = (user: Pick<User, "user_metadata"> | null | undefined) =>
  user?.user_metadata?.debe_cambiar_contrasena === true;

/** Qué está mal en el formulario (null = listo). */
export function validarCambio(c: { actual: string; nueva: string; confirmacion: string }): string | null {
  if (!c.actual) return "Escribe tu contraseña actual.";
  if (c.nueva.length < MINIMO_CONTRASENA) return `La nueva contraseña debe tener al menos ${MINIMO_CONTRASENA} caracteres.`;
  if (c.nueva === c.actual) return "La nueva contraseña debe ser distinta de la actual.";
  if (c.nueva !== c.confirmacion) return "La confirmación no coincide con la nueva contraseña.";
  return null;
}

/**
 * Comprueba la contraseña actual (volviendo a iniciar sesión con ella) y fija la nueva. La contraseña nunca se
 * guarda ni se registra en la app.
 */
export async function cambiarContrasena(correo: string, actual: string, nueva: string): Promise<string | null> {
  if (MODO_DEMO) return null;
  const { error: errActual } = await supabase.auth.signInWithPassword({ email: correo, password: actual });
  if (errActual) return "La contraseña actual no es correcta.";
  const { error } = await supabase.auth.updateUser({ password: nueva, data: { debe_cambiar_contrasena: false } });
  if (error) {
    return /weak|pwned|leaked|compromised/i.test(error.message)
      ? "Esa contraseña es muy débil o apareció en filtraciones conocidas; elige otra."
      : "No se pudo cambiar la contraseña. Intenta de nuevo.";
  }
  return null;
}
