// Edge Function «gestionar-usuario» (sin desplegar): la ÚNICA vía para crear, desactivar o reactivar personas.
// Sólo socio o admin (nom_es_config). Con el service role:
//   crear      → crea la cuenta en Auth (invitación por correo de Supabase, o contraseña temporal que se muestra
//                una sola vez) y su perfil con el MISMO UUID; el correo del perfil lo copia la base desde Auth.
//   desactivar → perfil.activo = false y bloqueo (ban) en Auth; nunca se borra la cuenta ni su historia.
//   reactivar  → lo revierte.
// Secretos: NOM_APP_URL (liga de la invitación → /restablecer). Sin registro público.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { ErrorUsuario, admin, json, servir } from "../_shared/comun.ts";
import { contrasenaTemporal, duracionBloqueo, validarPeticion } from "../_shared/usuarios.ts";

async function exigirConfig(req: Request) {
  const authorization = req.headers.get("Authorization");
  if (!authorization) throw new ErrorUsuario(401, "Inicia sesión para continuar.");
  const usuario = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data, error } = await usuario.auth.getUser(authorization.replace(/^Bearer\s+/i, ""));
  if (error || !data.user) throw new ErrorUsuario(401, "Tu sesión expiró; vuelve a iniciar sesión.");
  const { data: ok, error: errRol } = await usuario.rpc("nom_es_config");
  if (errRol || ok !== true) throw new ErrorUsuario(403, "Sólo un socio o un admin administra usuarios.");
  return data.user.id;
}

servir(async (req) => {
  const p = validarPeticion(await req.json().catch(() => null));
  if (typeof p === "string") throw new ErrorUsuario(400, p);
  const actor = await exigirConfig(req);
  const sa = admin();

  if (p.accion === "crear") {
    const { data: ya } = await sa.from("nom_perfiles").select("user_id").ilike("correo", p.correo).maybeSingle();
    if (ya) throw new ErrorUsuario(409, "Ya existe una persona con ese correo.");
    let userId: string;
    let temporal: string | null = null;
    if (p.modo === "invitacion") {
      const { data, error } = await sa.auth.admin.inviteUserByEmail(p.correo, {
        redirectTo: `${Deno.env.get("NOM_APP_URL")!.replace(/\/+$/, "")}/restablecer`,
        data: { nombre: p.nombre },
      });
      if (error || !data.user) throw new ErrorUsuario(409, "No se pudo enviar la invitación (¿la cuenta ya existe en Auth?).");
      userId = data.user.id;
    } else {
      temporal = contrasenaTemporal();
      const { data, error } = await sa.auth.admin.createUser({ email: p.correo, password: temporal, email_confirm: true, user_metadata: { nombre: p.nombre } });
      if (error || !data.user) throw new ErrorUsuario(409, "No se pudo crear la cuenta (¿ya existe en Auth?).");
      userId = data.user.id;
    }
    // Mismo UUID que en Auth; el correo lo pone la base desde auth.users.
    const { error } = await sa.from("nom_perfiles").insert({ user_id: userId, nombre: p.nombre, correo: p.correo, rol: p.rol });
    if (error) {
      // Sin borrar: la cuenta queda bloqueada para que la vista de control la muestre y se corrija.
      await sa.auth.admin.updateUserById(userId, { ban_duration: duracionBloqueo("desactivar") });
      throw new ErrorUsuario(500, "Se creó la cuenta pero no su perfil; quedó bloqueada. Revisa el control de cuentas.");
    }
    await sa.from("nom_bitacora").insert({ usuario_id: actor, tabla: "nom_perfiles", registro_id: userId, accion: "usuario_creado", detalle: { rol: p.rol, modo: p.modo } });
    // La contraseña temporal se devuelve UNA vez para entregarla; no se guarda ni se registra.
    return json(200, { ok: true, user_id: userId, contrasena_temporal: temporal });
  }

  if (p.user_id === actor) throw new ErrorUsuario(409, "No puedes desactivarte ni reactivarte a ti mismo.");
  const { data: perfil } = await sa.from("nom_perfiles").select("user_id, activo").eq("user_id", p.user_id).maybeSingle();
  if (!perfil) throw new ErrorUsuario(404, "No se encontró la persona.");
  const activo = p.accion === "reactivar";
  const { error: errAuth } = await sa.auth.admin.updateUserById(p.user_id, { ban_duration: duracionBloqueo(p.accion) });
  if (errAuth) throw new ErrorUsuario(502, "No se pudo actualizar el acceso en Auth.");
  const { error } = await sa.from("nom_perfiles").update({ activo }).eq("user_id", p.user_id);
  if (error) throw new ErrorUsuario(500, "No se pudo actualizar el perfil.");
  await sa.from("nom_bitacora").insert({ usuario_id: actor, tabla: "nom_perfiles", registro_id: p.user_id, accion: p.accion === "desactivar" ? "usuario_desactivado" : "usuario_reactivado", detalle: {} });
  return json(200, { ok: true });
});
