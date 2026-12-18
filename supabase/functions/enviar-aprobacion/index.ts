// Edge Function «enviar-aprobacion».
// SISLA manda a aprobación un cálculo: lo pasa a «pendiente_aprobacion» (con la sesión del operador, por la
// RLS y los triggers) y avisa por correo (Resend) a quienes pueden aprobar en la empresa, con los totales y
// la liga {NOM_APP_URL}/aprobaciones/{id}. La aprobación se hace en el portal, con sesión.
// Si el correo no está configurado (sin RESEND_API_KEY o sin remitente) o nadie puede aprobar, el cálculo
// queda igual pendiente de aprobación y la respuesta lo dice ({ correo: false, aviso }); no falla.
//
// Secretos (supabase secrets set …): NOM_APP_URL; para el correo, RESEND_API_KEY y NOM_CORREO_REMITENTE.
// Entrada: POST { calculo_id: uuid }.
import { ErrorUsuario, admin, exigirOperador, json, servir } from "../_shared/comun.ts";
import { correoAprobacion } from "../_shared/correoAprobacion.ts";

servir(async (req) => {
  const { calculo_id } = await req.json().catch(() => ({}));
  if (typeof calculo_id !== "string" || !/^[0-9a-f-]{36}$/i.test(calculo_id)) throw new ErrorUsuario(400, "Falta el cálculo.");

  const sa = admin();
  const { data: calculo } = await sa
    .from("nom_calculos")
    .select("id, empresa_id, nomina_id, periodo_desde, periodo_hasta, version, totales, estado")
    .eq("id", calculo_id)
    .maybeSingle();
  if (!calculo) throw new ErrorUsuario(404, "No se encontró el cálculo.");

  const { userId, usuario } = await exigirOperador(req, calculo.empresa_id);

  if (calculo.estado === "aprobado") throw new ErrorUsuario(409, "El cálculo ya está aprobado.");
  if (calculo.estado === "reemplazado") throw new ErrorUsuario(409, "Esta versión fue reemplazada por una más nueva.");
  if (calculo.estado !== "pendiente_aprobacion") {
    // Con la sesión del operador: la RLS y los triggers deciden.
    const { error } = await usuario.from("nom_calculos").update({ estado: "pendiente_aprobacion" }).eq("id", calculo.id);
    if (error) throw new ErrorUsuario(409, "No se pudo mandar a aprobación.");
  }

  const [{ data: empresa }, { data: nomina }, { data: ligas }] = await Promise.all([
    sa.from("nom_empresas").select("nombre_corto").eq("id", calculo.empresa_id).single(),
    sa.from("nom_nominas").select("nombre").eq("id", calculo.nomina_id).single(),
    sa.from("nom_empresa_usuarios").select("user_id").eq("empresa_id", calculo.empresa_id).eq("puede_aprobar", true).eq("activo", true),
  ]);
  const ids = (ligas ?? []).map((l) => l.user_id);
  const { data: perfiles } = ids.length
    ? await sa.from("nom_perfiles").select("correo").in("user_id", ids).eq("activo", true)
    : { data: [] as { correo: string }[] };
  const para = [...new Set((perfiles ?? []).map((p) => p.correo))];
  if (!para.length) {
    return json(200, { ok: true, correo: false, aviso: "Quedó pendiente de aprobación, pero nadie puede aprobar en esta empresa. Dale el permiso en Configuración › Usuarios." });
  }
  const llave = Deno.env.get("RESEND_API_KEY");
  const remitente = Deno.env.get("NOM_CORREO_REMITENTE");
  if (!llave || !remitente) {
    return json(200, { ok: true, correo: false, aviso: "Quedó pendiente de aprobación. El correo aún no está configurado: avisa al cliente por otro medio." });
  }

  const correo = correoAprobacion({
    empresa: empresa?.nombre_corto ?? "",
    nomina: nomina?.nombre ?? "Nómina",
    periodoDesde: calculo.periodo_desde,
    periodoHasta: calculo.periodo_hasta,
    version: calculo.version,
    totales: calculo.totales ?? {},
    appUrl: Deno.env.get("NOM_APP_URL") ?? "",
    calculoId: calculo.id,
  });

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${llave}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: remitente, to: para, subject: correo.asunto, html: correo.html, text: correo.texto }),
  });
  if (!r.ok) {
    console.error("Resend respondió", r.status);
    return json(200, { ok: true, correo: false, aviso: "Quedó pendiente de aprobación, pero no se pudo enviar el correo. Avisa al cliente por otro medio." });
  }

  // Bitácora: quién mandó, cuándo y a cuántos (sin direcciones).
  await sa.from("nom_bitacora").insert({
    empresa_id: calculo.empresa_id,
    usuario_id: userId,
    tabla: "nom_calculos",
    registro_id: calculo.id,
    accion: "aviso_aprobacion",
    detalle: { destinatarios: para.length, version: calculo.version },
  });

  return json(200, { ok: true, correo: true, destinatarios: para.length });
});
