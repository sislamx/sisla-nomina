// Edge Function «gestionar-usuario»: la ÚNICA vía para crear, desactivar o reactivar personas.
// Sólo socio o admin (nom_es_config), y con la regla de roles: sólo un socio crea, desactiva o reactiva a un
// socio o a un admin; el admin maneja sólo noministas y clientes. Con el service role:
//   crear      → crea la cuenta en Auth (invitación por correo de Supabase, o contraseña temporal que se muestra
//                una sola vez) y su perfil con el MISMO UUID; el correo del perfil lo copia la base desde Auth.
//   desactivar → perfil.activo = false y bloqueo (ban) en Auth; nunca se borra la cuenta ni su historia.
//   reactivar  → lo revierte.
//   temporal   → nueva contraseña temporal para otra persona (activa), con la marca de cambio obligatorio; se
//                muestra UNA vez y la bitácora lo anota sin la contraseña. Para la propia cuenta está Mi Cuenta.
// El perfil se escribe SÓLO con public.nom_gestionar_perfil (quién actúa sale del JWT validado), y la base vuelve
// a exigir la regla de roles. Secretos: NOM_APP_URL (liga de la invitación → /restablecer). Sin registro público.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { ErrorUsuario, admin, json, servir } from "../_shared/comun.ts";
import { contrasenaTemporal, duracionBloqueo, puedeGestionar, validarPeticion, type Rol } from "../_shared/usuarios.ts";

const SIN_PERMISO_ROL = "Sólo un socio crea, desactiva o reactiva a un socio o a un admin.";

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
  return { actor: data.user.id, usuario };
}

/** La regla de roles con la sesión de quien actúa (la base decide). */
async function exigirRegla(usuario: ReturnType<typeof createClient>, rolActor: Rol | undefined, actual: Rol | null, nuevo: Rol | null) {
  if (!puedeGestionar(rolActor, actual, nuevo)) throw new ErrorUsuario(403, SIN_PERMISO_ROL);
  const { data, error } = await usuario.rpc("nom_puede_gestionar", { _rol_actual: actual, _rol_nuevo: nuevo });
  if (error || data !== true) throw new ErrorUsuario(403, SIN_PERMISO_ROL);
}

servir(async (req) => {
  const p = validarPeticion(await req.json().catch(() => null));
  if (typeof p === "string") throw new ErrorUsuario(400, p);
  const { actor, usuario } = await exigirConfig(req);
  const sa = admin();
  const { data: yo } = await sa.from("nom_perfiles").select("rol").eq("user_id", actor).maybeSingle();
  const rolActor = yo?.rol as Rol | undefined;

  if (p.accion === "crear") {
    await exigirRegla(usuario, rolActor, null, p.rol);
    const { data: ya } = await sa.from("nom_perfiles").select("user_id").ilike("correo", p.correo).maybeSingle();
    if (ya) throw new ErrorUsuario(409, "Ya existe una persona con ese correo.");
    let userId: string;
    let temporal: string | null = null;
    if (p.modo === "invitacion") {
      const { data, error } = await sa.auth.admin.inviteUserByEmail(p.correo, {
        redirectTo: `${(Deno.env.get("NOM_APP_URL") ?? "").replace(/\/+$/, "")}/restablecer`,
        data: { nombre: p.nombre },
      });
      if (error || !data.user) throw new ErrorUsuario(409, "No se pudo enviar la invitación (¿la cuenta ya existe en Auth?).");
      userId = data.user.id;
    } else {
      temporal = contrasenaTemporal();
      const { data, error } = await sa.auth.admin.createUser({ email: p.correo, password: temporal, email_confirm: true, user_metadata: { nombre: p.nombre, debe_cambiar_contrasena: true } });
      if (error || !data.user) throw new ErrorUsuario(409, "No se pudo crear la cuenta (¿ya existe en Auth?).");
      userId = data.user.id;
    }
    // Mismo UUID que en Auth; el correo lo pone la base desde auth.users; la base vuelve a revisar la regla.
    const { error } = await sa.rpc("nom_gestionar_perfil", { _actor: actor, _accion: "crear", _usuario: userId, _nombre: p.nombre, _rol: p.rol });
    if (error) {
      // Sin borrar: la cuenta queda bloqueada para que la vista de control la muestre y se corrija.
      await sa.auth.admin.updateUserById(userId, { ban_duration: duracionBloqueo("desactivar") });
      throw new ErrorUsuario(500, "Se creó la cuenta pero no su perfil; quedó bloqueada. Revisa el control de cuentas.");
    }
    // La contraseña temporal se devuelve UNA vez para entregarla; no se guarda ni se registra.
    return json(200, { ok: true, user_id: userId, contrasena_temporal: temporal });
  }

  if (p.user_id === actor) {
    throw new ErrorUsuario(409, p.accion === "temporal" ? "Para tu propia contraseña usa Mi Cuenta." : "No puedes desactivarte ni reactivarte a ti mismo.");
  }
  const { data: perfil } = await sa.from("nom_perfiles").select("user_id, rol, activo").eq("user_id", p.user_id).maybeSingle();
  if (!perfil) throw new ErrorUsuario(404, "No se encontró la persona.");
  await exigirRegla(usuario, rolActor, perfil.rol as Rol, null);

  if (p.accion === "temporal") {
    if (!perfil.activo) throw new ErrorUsuario(409, "La persona está desactivada; reactívala primero.");
    const { data: cuenta, error: errCuenta } = await sa.auth.admin.getUserById(p.user_id);
    if (errCuenta || !cuenta.user) throw new ErrorUsuario(404, "No se encontró la cuenta en Auth.");
    const temporal = contrasenaTemporal();
    const { error: errAuth } = await sa.auth.admin.updateUserById(p.user_id, {
      password: temporal,
      user_metadata: { ...(cuenta.user.user_metadata ?? {}), debe_cambiar_contrasena: true },
    });
    if (errAuth) throw new ErrorUsuario(502, "No se pudo cambiar la contraseña en Auth.");
    // Bitácora sin la contraseña.
    await sa.from("nom_bitacora").insert({ usuario_id: actor, tabla: "nom_perfiles", registro_id: p.user_id, accion: "contrasena_temporal", detalle: {} });
    return json(200, { ok: true, contrasena_temporal: temporal });
  }

  // Primero la base (que vuelve a exigir la regla); luego el acceso en Auth. Si Auth falla, se revierte el perfil.
  const { error } = await sa.rpc("nom_gestionar_perfil", { _actor: actor, _accion: p.accion, _usuario: p.user_id });
  if (error) throw new ErrorUsuario(error.code === "42501" ? 403 : 500, error.code === "42501" ? SIN_PERMISO_ROL : "No se pudo actualizar el perfil.");
  const { error: errAuth } = await sa.auth.admin.updateUserById(p.user_id, { ban_duration: duracionBloqueo(p.accion) });
  if (errAuth) {
    await sa.rpc("nom_gestionar_perfil", { _actor: actor, _accion: p.accion === "desactivar" ? "reactivar" : "desactivar", _usuario: p.user_id });
    throw new ErrorUsuario(502, "No se pudo actualizar el acceso en Auth; no cambió nada.");
  }
  await sa.from("nom_bitacora").insert({ usuario_id: actor, tabla: "nom_perfiles", registro_id: p.user_id, accion: p.accion === "desactivar" ? "usuario_desactivado" : "usuario_reactivado", detalle: {} });
  return json(200, { ok: true });
});
