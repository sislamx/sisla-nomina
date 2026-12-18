// @vitest-environment node
// La base (migraciones nom_*) con Postgres local y la RLS real: roles, aislamiento entre empresas, flujo de
// solicitudes, plazos, vacaciones y aprobación de cálculos. Datos ficticios.
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { como, crearBaseLocal, falla } from "./baseLocal";
import { altaCompleta, bajaCompleta } from "./fixtures/solicitudes";

const SOCIO = "00000000-0000-4000-8000-000000000001";
const ADMIN = "00000000-0000-4000-8000-000000000002";
const NOMINISTA = "00000000-0000-4000-8000-000000000003"; // asignado sólo a la empresa A
const CLIENTE_A = "00000000-0000-4000-8000-000000000004"; // empresa A: solicita y aprueba
const CLIENTE_B = "00000000-0000-4000-8000-000000000005"; // empresa B: sólo solicita
const CLIENTE_A_SIN = "00000000-0000-4000-8000-000000000006"; // empresa A: sin permisos

let db: PGlite;
let empresaA: string;
let empresaB: string;
let nominaA: string;
let nominaB: string;
let empleadoA: string;
let empleadoB: string;

const sistema = <T = Record<string, unknown>>(q: string, p: unknown[] = []) => como<T>(db, null, q, p);
const j = (x: unknown) => JSON.stringify(x);

async function solicitud(usuario: string, tipo: string, datos: unknown, estado = "borrador", empleado: string | null = null) {
  const [s] = await como<{ id: string; folio: number; estado: string; extemporanea: boolean; fecha_limite_imss: string }>(
    db, usuario,
    `INSERT INTO nom_solicitudes (empresa_id, nomina_id, empleado_id, tipo, estado, datos)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, folio, estado, extemporanea, fecha_limite_imss::text`,
    [empresaA, nominaA, empleado, tipo, estado, j(datos)],
  );
  return s;
}

const estadoDe = async (id: string) =>
  (await sistema<{ estado: string }>(`SELECT estado FROM nom_solicitudes WHERE id = $1`, [id]))[0].estado;

async function nuevoCalculo(estado = "pendiente_aprobacion", desde = "2026-12-01", hasta = "2026-12-15") {
  const [c] = await como<{ id: string; version: number }>(db, NOMINISTA,
    `INSERT INTO nom_calculos (empresa_id, nomina_id, periodo_desde, periodo_hasta, totales, estado)
     VALUES ($1, $2, $3, $4, '{"neto": 1000}', $5) RETURNING id, version`, [empresaA, nominaA, desde, hasta, estado]);
  return c;
}

const estadoCalculo = async (id: string) =>
  (await sistema<{ estado: string }>(`SELECT estado FROM nom_calculos WHERE id = $1`, [id]))[0].estado;

beforeAll(async () => {
  db = await crearBaseLocal();
  const usuarios: [string, string, string][] = [
    [SOCIO, "SOCIO DE PRUEBA", "socio"],
    [ADMIN, "ADMIN DE PRUEBA", "admin"],
    [NOMINISTA, "NOMINISTA DE PRUEBA", "nominista"],
    [CLIENTE_A, "CLIENTE A", "cliente"],
    [CLIENTE_B, "CLIENTE B", "cliente"],
    [CLIENTE_A_SIN, "CLIENTE A SIN PERMISOS", "cliente"],
  ];
  for (const [id, nombre, rol] of usuarios) {
    const correo = `${rol}.${id.slice(-1)}@example.invalid`;
    await sistema(`INSERT INTO auth.users (id, email) VALUES ($1, $2)`, [id, correo]);
    await sistema(`INSERT INTO nom_perfiles (user_id, nombre, correo, rol) VALUES ($1, $2, $3, $4)`, [id, nombre, correo, rol]);
  }
  // El socio da de alta la configuración con su sesión.
  [{ id: empresaA }] = await como<{ id: string }>(db, SOCIO,
    `INSERT INTO nom_empresas (razon_social, rfc, nombre_corto) VALUES ('EMPRESA A DE PRUEBA', 'AAA010101AA1', 'Empresa A') RETURNING id`);
  [{ id: empresaB }] = await como<{ id: string }>(db, SOCIO,
    `INSERT INTO nom_empresas (razon_social, rfc, nombre_corto) VALUES ('EMPRESA B DE PRUEBA', 'BBB010101BB1', 'Empresa B') RETURNING id`);
  await como(db, SOCIO, `INSERT INTO nom_empresa_usuarios (empresa_id, user_id, puede_solicitar, puede_aprobar) VALUES
    ($1, $3, true, true), ($2, $4, true, false), ($1, $5, false, false), ($1, $6, false, false)`,
    [empresaA, empresaB, CLIENTE_A, CLIENTE_B, CLIENTE_A_SIN, NOMINISTA]);
  const [rp] = await como<{ id: string }>(db, SOCIO,
    `INSERT INTO nom_registros_patronales (empresa_id, registro_patronal, estado, prima_riesgo)
     VALUES ($1, 'A1234567890', 'Nuevo León', 0.54355) RETURNING id`, [empresaA]);
  [{ id: nominaA }] = await como<{ id: string }>(db, SOCIO,
    `INSERT INTO nom_nominas (empresa_id, registro_patronal_id, nombre, periodicidad, encargado_id)
     VALUES ($1, $2, 'Quincenal Sueldos', 'quincenal', $3) RETURNING id`, [empresaA, rp.id, NOMINISTA]);
  [{ id: nominaB }] = await como<{ id: string }>(db, SOCIO,
    `INSERT INTO nom_nominas (empresa_id, nombre, periodicidad, tipo) VALUES ($1, 'Asimilados', 'mensual', 'asimilados') RETURNING id`, [empresaB]);
  [{ id: empleadoA }] = await como<{ id: string }>(db, NOMINISTA,
    `INSERT INTO nom_empleados (empresa_id, nomina_id, numero_empleado, nombre, puesto, fecha_ingreso, sueldo, periodicidad)
     VALUES ($1, $2, '001', 'EMPLEADO FICTICIO A', 'Cajero', '2024-02-01', 7500, 'quincenal') RETURNING id`, [empresaA, nominaA]);
  [{ id: empleadoB }] = await como<{ id: string }>(db, ADMIN,
    `INSERT INTO nom_empleados (empresa_id, nomina_id, numero_empleado, nombre) VALUES ($1, $2, '001', 'EMPLEADO FICTICIO B') RETURNING id`,
    [empresaB, nominaB]);
}, 60_000);

describe("aislamiento entre empresas", () => {
  it("un cliente no ve otra empresa ni nada de ella", async () => {
    const empresas = await como<{ id: string }>(db, CLIENTE_A, `SELECT id FROM nom_empresas`);
    expect(empresas.map((e) => e.id)).toEqual([empresaA]);
    for (const tabla of ["nom_nominas", "nom_empleados", "nom_registros_patronales", "nom_solicitudes", "nom_calculos",
      "nom_calendario", "nom_vacaciones", "nom_empresa_documentos", "nom_empresa_vigencias"]) {
      expect(await como(db, CLIENTE_A, `SELECT 1 FROM ${tabla} WHERE empresa_id = $1`, [empresaB]), tabla).toHaveLength(0);
    }
    const [{ ve }] = await como<{ ve: boolean }>(db, CLIENTE_A, `SELECT nom_puede_ver_empresa($1) AS ve`, [empresaB]);
    expect(ve).toBe(false);
  });

  it("un nominista no ve una empresa no asignada ni la opera", async () => {
    const empresas = await como<{ id: string }>(db, NOMINISTA, `SELECT id FROM nom_empresas`);
    expect(empresas.map((e) => e.id)).toEqual([empresaA]);
    expect(await como(db, NOMINISTA, `SELECT 1 FROM nom_empleados WHERE empresa_id = $1`, [empresaB])).toHaveLength(0);
    expect(await como(db, NOMINISTA, `UPDATE nom_empleados SET puesto = 'X' WHERE id = $1 RETURNING id`, [empleadoB])).toHaveLength(0);
    expect(await como(db, NOMINISTA, `UPDATE nom_empleados SET puesto = 'Cajero Senior' WHERE id = $1 RETURNING id`, [empleadoA])).toHaveLength(1);
  });

  it("un cliente no crea solicitudes ni sube archivos en otra empresa", async () => {
    expect(await falla(como(db, CLIENTE_A,
      `INSERT INTO nom_solicitudes (empresa_id, tipo, datos) VALUES ($1, 'otra', '{}')`, [empresaB]))).toMatch(/row-level security/);
    expect(await falla(como(db, CLIENTE_B,
      `INSERT INTO storage.objects (bucket_id, name) VALUES ('nomina', $1)`, [`${empresaA}/solicitudes/x.pdf`]))).toMatch(/row-level security/);
  });

  it("socio y admin ven todas las empresas", async () => {
    for (const u of [SOCIO, ADMIN]) expect(await como(db, u, `SELECT id FROM nom_empresas`)).toHaveLength(2);
  });

  it("al desactivar la asignación, el cliente deja de ver la empresa", async () => {
    await como(db, SOCIO, `UPDATE nom_empresa_usuarios SET activo = false WHERE user_id = $1`, [CLIENTE_B]);
    expect(await como(db, CLIENTE_B, `SELECT id FROM nom_empresas`)).toHaveLength(0);
    await como(db, SOCIO, `UPDATE nom_empresa_usuarios SET activo = true WHERE user_id = $1`, [CLIENTE_B]);
    expect(await como(db, CLIENTE_B, `SELECT id FROM nom_empresas`)).toHaveLength(1);
  });
});

describe("roles", () => {
  it("anon no tiene acceso a ninguna tabla", async () => {
    expect(await falla(como(db, "anon", `SELECT * FROM nom_empresas`))).toMatch(/permission denied/);
  });

  it("admin opera y configura igual que el socio", async () => {
    expect(await como(db, ADMIN, `SELECT id FROM nom_nominas`)).toHaveLength(2);
    expect(await como(db, ADMIN, `UPDATE nom_nominas SET encargado_id = NULL WHERE id = $1 RETURNING id`, [nominaB])).toHaveLength(1);
    expect(await como(db, ADMIN, `UPDATE nom_empleados SET puesto = 'Gerente' WHERE id = $1 RETURNING id`, [empleadoB])).toHaveLength(1);
  });

  it("el nominista no toca empresas ajenas, parámetros, usuarios ni asignaciones", async () => {
    expect(await como(db, NOMINISTA, `UPDATE nom_nominas SET nombre = 'Cambiada' WHERE id = $1 RETURNING id`, [nominaB])).toHaveLength(0);
    expect(await falla(como(db, NOMINISTA, `INSERT INTO nom_dias_inhabiles (fecha, descripcion) VALUES ('2099-12-25', 'Navidad')`)))
      .toMatch(/row-level security/);
    expect(await como(db, NOMINISTA, `UPDATE nom_perfiles SET nombre = 'X' WHERE user_id = $1 RETURNING user_id`, [CLIENTE_A])).toHaveLength(0);
    expect(await falla(como(db, NOMINISTA, `INSERT INTO nom_empresa_usuarios (empresa_id, user_id) VALUES ($1, $2)`, [empresaB, NOMINISTA])))
      .toMatch(/row-level security/);
  });

  it("socio y admin agregan parámetros (una fila por vigencia, nunca se reescriben) y días inhábiles; todos leen", async () => {
    await como(db, SOCIO, `INSERT INTO nom_parametros (anio, vigente_desde, clave, valor) VALUES (2026, '2026-02-01', 'uma_diaria', '113.14')`);
    await como(db, SOCIO, `INSERT INTO nom_dias_inhabiles (fecha, descripcion) VALUES ('2099-01-01', 'Año nuevo')`);
    await como(db, ADMIN, `INSERT INTO nom_parametros (anio, vigente_desde, clave, valor) VALUES (2027, '2027-02-01', 'uma_diaria', '117')`);
    expect(await falla(como(db, ADMIN, `UPDATE nom_parametros SET valor = '1' WHERE clave = 'uma_diaria'`))).toMatch(/permission denied/);
    expect(await falla(sistema(`UPDATE nom_parametros SET valor = '1' WHERE clave = 'uma_diaria'`))).toMatch(/no se reescribe/);
    expect(await falla(como(db, CLIENTE_A,
      `INSERT INTO nom_parametros (anio, vigente_desde, clave, valor) VALUES (2028, '2028-02-01', 'uma_diaria', '1')`))).toMatch(/row-level security/);
    expect((await como(db, CLIENTE_A, `SELECT clave FROM nom_parametros`)).length).toBeGreaterThan(0);
  });

  it("un cliente no modifica el padrón ni ve otros perfiles", async () => {
    expect(await como(db, CLIENTE_A, `UPDATE nom_empleados SET sueldo = 1 RETURNING id`)).toHaveLength(0);
    const perfiles = await como<{ user_id: string }>(db, CLIENTE_A, `SELECT user_id FROM nom_perfiles`);
    expect(perfiles.map((p) => p.user_id)).toEqual([CLIENTE_A]);
  });
});

describe("nada se borra", () => {
  it("nadie tiene DELETE y el trigger lo impide incluso al sistema", async () => {
    expect(await falla(como(db, SOCIO, `DELETE FROM nom_empleados`))).toMatch(/permission denied/);
    expect(await falla(como(db, SOCIO, `TRUNCATE nom_bitacora`))).toMatch(/permission denied/);
    expect(await falla(sistema(`DELETE FROM nom_empleados`))).toMatch(/no se borra nada/);
  });
});

describe("solicitudes", () => {
  it("toman folio consecutivo y los borradores pueden ir incompletos", async () => {
    const a = await solicitud(CLIENTE_A, "alta", {});
    const b = await solicitud(CLIENTE_A, "alta", { nombre_completo: "SÓLO NOMBRE" });
    expect(b.folio).toBe(a.folio + 1);
    expect(b.estado).toBe("borrador");
  });

  it("no se envía incompleta: el error dice qué campos faltan", async () => {
    const s = await solicitud(CLIENTE_A, "alta", { nombre_completo: "SÓLO NOMBRE" });
    const error = await falla(como(db, CLIENTE_A, `UPDATE nom_solicitudes SET estado = 'recibida' WHERE id = $1`, [s.id]));
    expect(error).toMatch(/Faltan datos: .*nss.*csf_path/);
  });

  it("incidencias es fase 2 y sin puede_solicitar no se crea nada", async () => {
    expect(await falla(solicitud(CLIENTE_A, "incidencias", {}))).toMatch(/Próximamente/);
    expect(await falla(como(db, CLIENTE_A_SIN,
      `INSERT INTO nom_solicitudes (empresa_id, tipo) VALUES ($1, 'otra')`, [empresaA]))).toMatch(/row-level security/);
  });

  it("alta completa: se envía, calcula el plazo de 5 días hábiles y ya no se edita", async () => {
    const s = await solicitud(CLIENTE_A, "alta", altaCompleta(empresaA), "recibida");
    expect(s.estado).toBe("recibida");
    expect(s.extemporanea).toBe(false);
    expect(s.fecha_limite_imss).toBe("2099-01-12"); // lunes 5 + 5 hábiles = lunes 12
    expect(await falla(como(db, CLIENTE_A, `UPDATE nom_solicitudes SET datos = datos || '{"puesto": "Otro"}' WHERE id = $1`, [s.id])))
      .toMatch(/ya no se edita/);
    expect(await falla(como(db, CLIENTE_A, `UPDATE nom_solicitudes SET estado = 'en_calculo' WHERE id = $1`, [s.id])))
      .toMatch(/No se puede pasar/);
  });

  it("si el plazo ya venció, entra marcada extemporánea; los días inhábiles no cuentan", async () => {
    const s = await solicitud(CLIENTE_A, "alta", altaCompleta(empresaA, { primer_dia: "2026-01-05" }), "recibida");
    expect(s.extemporanea).toBe(true);
    // 2099-01-01 es inhábil (lo dio de alta el socio): del 31 dic 2098 (mié) cuentan 2, 5, 6, 7 y 8 de enero.
    const [{ d }] = await como<{ d: string }>(db, CLIENTE_A, `SELECT nom_fecha_limite_imss('2098-12-31')::text AS d`);
    expect(d).toBe("2099-01-08");
  });

  it("jornada: bloquea si rebasa el máximo semanal; si no sale a comer, la comida cuenta (art. 64 LFT)", async () => {
    const seisDias = { dias: ["lun", "mar", "mie", "jue", "vie", "sab"].map((dia) => ({ dia, entrada: "09:00", salida: "17:00" })), comida_minutos: 60 };
    // 6 × 7 h = 42 h saliendo a comer (bajo 48 en 2026); sin salir, 6 × 8 h = 48 h (no rebasa 48; sí 46 en 2027).
    expect(await falla(solicitud(CLIENTE_A, "alta", altaCompleta(empresaA, { primer_dia: "2026-12-14", horario: seisDias, sale_a_comer: false }), "recibida"))).toBeNull();
    expect(await falla(solicitud(CLIENTE_A, "alta", altaCompleta(empresaA, { primer_dia: "2027-01-04", horario: seisDias, sale_a_comer: false }), "recibida")))
      .toMatch(/Faltan datos: horario/);
    expect(await falla(solicitud(CLIENTE_A, "alta", altaCompleta(empresaA, { primer_dia: "2027-01-04", horario: seisDias, sale_a_comer: true }), "recibida"))).toBeNull();
  });

  it("bloquea un sueldo diario bajo el salario mínimo vigente", async () => {
    // 4,000 / 15 = 266.67 < 315.04
    expect(await falla(solicitud(CLIENTE_A, "alta", altaCompleta(empresaA, { sueldo: 4000 }), "recibida"))).toMatch(/Faltan datos: sueldo/);
  });

  it("SISLA regresa con nota (sin nota no) y el cliente corrige y reenvía", async () => {
    const s = await solicitud(CLIENTE_A, "alta", altaCompleta(empresaA), "recibida");
    expect(await falla(como(db, NOMINISTA, `UPDATE nom_solicitudes SET estado = 'falta_informacion' WHERE id = $1`, [s.id])))
      .toMatch(/nom_solicitudes_nota/);
    await como(db, NOMINISTA, `UPDATE nom_solicitudes SET estado = 'falta_informacion', nota_sisla = 'Falta el NSS correcto' WHERE id = $1`, [s.id]);
    await como(db, CLIENTE_A, `UPDATE nom_solicitudes SET datos = datos || '{"nss": "10987654321"}', estado = 'recibida' WHERE id = $1`, [s.id]);
    expect(await estadoDe(s.id)).toBe("recibida");
  });

  it("un nominista no atiende solicitudes de una empresa no asignada", async () => {
    const [s] = await como<{ id: string }>(db, CLIENTE_B,
      `INSERT INTO nom_solicitudes (empresa_id, tipo, estado, datos) VALUES ($1, 'otra', 'recibida', '{"descripcion": "Constancia"}') RETURNING id`, [empresaB]);
    expect(await como(db, NOMINISTA, `UPDATE nom_solicitudes SET estado = 'en_calculo' WHERE id = $1 RETURNING id`, [s.id])).toHaveLength(0);
    await como(db, ADMIN, `UPDATE nom_solicitudes SET estado = 'en_calculo' WHERE id = $1`, [s.id]);
    expect(await estadoDe(s.id)).toBe("en_calculo");
  });

  it("baja completa: preaviso → solicitud → cálculo → pago → IMSS → cerrada; la persona pasa al histórico", async () => {
    // 1. Preaviso: quién y último día.
    const s = await solicitud(CLIENTE_A, "baja", { no_en_lista: true, nombre_completo: "PERSONA FICTICIA SIN REGISTRO", ultimo_dia: "2099-01-02" }, "preavisada");
    expect(s.estado).toBe("preavisada");
    // 2. Solicitud completa (precargada con el preaviso).
    await como(db, CLIENTE_A, `UPDATE nom_solicitudes SET datos = $2, estado = 'recibida' WHERE id = $1`, [s.id, j(bajaCompleta({ numero_nominpaq: "N-778" }))]);
    // 3. Cálculo fuera del portal.
    await como(db, NOMINISTA, `UPDATE nom_solicitudes SET estado = 'en_calculo' WHERE id = $1`, [s.id]);
    expect(await falla(como(db, NOMINISTA, `UPDATE nom_solicitudes SET estado = 'pendiente_pago' WHERE id = $1`, [s.id]))).toMatch(/documento del cálculo/);
    await como(db, NOMINISTA, `UPDATE nom_solicitudes SET documento_path = $2, estado = 'pendiente_pago' WHERE id = $1`, [s.id, `${empresaA}/solicitudes/finiquito.pdf`]);
    // 5 antes de 4: no se permite.
    expect(await falla(como(db, NOMINISTA, `UPDATE nom_solicitudes SET estado = 'presentada_imss' WHERE id = $1`, [s.id])))
      .toMatch(/después de que el cliente confirme el pago/);
    // 4. El cliente confirma el pago (el servidor sella quién).
    await como(db, CLIENTE_A, `SELECT nom_confirmar_pago($1)`, [s.id]);
    const [p] = await sistema<{ pago_confirmado_por: string }>(`SELECT pago_confirmado_por FROM nom_solicitudes WHERE id = $1`, [s.id]);
    expect(p.pago_confirmado_por).toBe(CLIENTE_A);
    // Ya presentada no se cancela.
    await como(db, NOMINISTA, `UPDATE nom_solicitudes SET estado = 'presentada_imss' WHERE id = $1`, [s.id]);
    expect(await falla(como(db, CLIENTE_A, `UPDATE nom_solicitudes SET estado = 'cancelada' WHERE id = $1`, [s.id]))).toMatch(/No se puede pasar/);
    // Cerrar exige acuse y carta firmada.
    expect(await falla(como(db, NOMINISTA, `UPDATE nom_solicitudes SET estado = 'cerrada' WHERE id = $1`, [s.id]))).toMatch(/acuse del IMSS/);
    await como(db, NOMINISTA, `UPDATE nom_solicitudes SET acuse_imss_path = $2, carta_firmada_path = $3, estado = 'cerrada' WHERE id = $1`,
      [s.id, `${empresaA}/imss/acuse.pdf`, `${empresaA}/imss/carta.pdf`]);
    const [h] = await como<{ estatus: string; numero_empleado: string; motivo_baja: string; origen: string }>(db, CLIENTE_A,
      `SELECT estatus, numero_empleado, motivo_baja, origen FROM nom_empleados WHERE solicitud_baja_id = $1`, [s.id]);
    expect(h).toEqual({ estatus: "baja", numero_empleado: "N-778", motivo_baja: "renuncia", origen: "portal" });
    const bit = await como<{ accion: string }>(db, NOMINISTA, `SELECT accion FROM nom_bitacora WHERE registro_id = $1`, [s.id]);
    expect(bit.map((b) => b.accion)).toContain("pago_confirmado");
  });

  it("alta cerrada: la persona entra al padrón activa, origen portal, sin duplicarse", async () => {
    const datos = altaCompleta(empresaA, { nombre_completo: "PERSONA ALTA CERRADA", nss: "98765432109", rfc: "pafc900101ab1", curp: "PAFC900101HNLRRS09" });
    const s = await solicitud(CLIENTE_A, "alta", datos, "recibida");
    await como(db, NOMINISTA, `UPDATE nom_solicitudes SET estado = 'en_calculo' WHERE id = $1`, [s.id]);
    await como(db, NOMINISTA, `UPDATE nom_solicitudes SET estado = 'presentada_imss' WHERE id = $1`, [s.id]);
    await como(db, NOMINISTA, `UPDATE nom_solicitudes SET acuse_imss_path = $2, estado = 'cerrada' WHERE id = $1`, [s.id, `${empresaA}/imss/acuse-alta.pdf`]);
    const e = await como<Record<string, unknown>>(db, CLIENTE_A,
      `SELECT nombre, nss, rfc, curp, puesto, fecha_ingreso::text, sueldo::float AS sueldo, periodicidad, estatus, origen
         FROM nom_empleados WHERE solicitud_alta_id = $1`, [s.id]);
    expect(e).toEqual([{ nombre: "PERSONA ALTA CERRADA", nss: "98765432109", rfc: "PAFC900101AB1", curp: "PAFC900101HNLRRS09",
      puesto: "Auxiliar", fecha_ingreso: "2099-01-05", sueldo: 7000, periodicidad: "quincenal", estatus: "activo", origen: "portal" }]);
    // Una segunda alta de la misma persona (mismo NSS) no la duplica.
    const s2 = await solicitud(CLIENTE_A, "alta", { ...datos, rfc: undefined, curp: undefined }, "recibida");
    await como(db, NOMINISTA, `UPDATE nom_solicitudes SET estado = 'en_calculo' WHERE id = $1`, [s2.id]);
    await como(db, NOMINISTA, `UPDATE nom_solicitudes SET estado = 'presentada_imss' WHERE id = $1`, [s2.id]);
    await como(db, NOMINISTA, `UPDATE nom_solicitudes SET acuse_imss_path = $2, estado = 'cerrada' WHERE id = $1`, [s2.id, `${empresaA}/imss/acuse-alta2.pdf`]);
    const [{ n }] = await sistema<{ n: number }>(`SELECT count(*)::int AS n FROM nom_empleados WHERE nss = '98765432109'`);
    expect(n).toBe(1);
  });

  it("bitácora del padrón: alta y cambios con valor anterior y nuevo, quién y cuándo", async () => {
    const [e] = await como<{ id: string }>(db, NOMINISTA,
      `INSERT INTO nom_empleados (empresa_id, nomina_id, nombre, fecha_ingreso, sueldo, periodicidad)
       VALUES ($1, $2, 'EMPLEADO BITÁCORA', '2025-01-01', 6000, 'quincenal') RETURNING id`, [empresaA, nominaA]);
    await como(db, NOMINISTA, `UPDATE nom_empleados SET sueldo = 6500, sdi = 450, puesto = 'Jefe' WHERE id = $1`, [e.id]);
    await como(db, NOMINISTA, `UPDATE nom_empleados SET puesto = 'Gerente' WHERE id = $1`, [e.id]); // no se registra
    const b = await como<{ accion: string; usuario_id: string; detalle: Record<string, unknown>; created_at: string }>(db, NOMINISTA,
      `SELECT accion, usuario_id, detalle, created_at FROM nom_bitacora WHERE registro_id = $1 ORDER BY created_at, accion`, [e.id]);
    expect(b.map((x) => x.accion)).toEqual(["alta_padron", "cambio_padron"]);
    expect(b.every((x) => x.usuario_id === NOMINISTA && x.created_at)).toBe(true);
    expect(b[0].detalle).toMatchObject({ sueldo: 6000, estatus: "activo", fecha_ingreso: "2025-01-01" });
    expect(b[1].detalle).toEqual({ sueldo: { anterior: 6000, nuevo: 6500 }, sdi: { anterior: null, nuevo: 450 } });
    // El cliente no lee la bitácora.
    expect(await como(db, CLIENTE_A, `SELECT 1 FROM nom_bitacora WHERE registro_id = $1`, [e.id])).toHaveLength(0);
  });

  it("baja de alguien de la lista: al cerrarse queda en el histórico con su motivo", async () => {
    const datos = bajaCompleta({ no_en_lista: false, motivo: "despido_injustificado", observaciones: "Reestructura", ultimo_dia: "2099-02-01" });
    const s = await solicitud(CLIENTE_A, "baja", datos, "recibida", empleadoA);
    for (const paso of [
      `UPDATE nom_solicitudes SET estado = 'en_calculo' WHERE id = $1`,
      `UPDATE nom_solicitudes SET documento_path = '${empresaA}/solicitudes/liq.pdf', estado = 'pendiente_pago' WHERE id = $1`,
      `UPDATE nom_solicitudes SET pago_confirmado_at = now() WHERE id = $1`,
      `UPDATE nom_solicitudes SET estado = 'presentada_imss' WHERE id = $1`,
      `UPDATE nom_solicitudes SET acuse_imss_path = '${empresaA}/imss/a.pdf', carta_firmada_path = '${empresaA}/imss/c.pdf', estado = 'cerrada' WHERE id = $1`,
    ]) await como(db, NOMINISTA, paso, [s.id]);
    const [e] = await sistema<{ estatus: string; fecha_baja: string; motivo_baja: string }>(
      `SELECT estatus, fecha_baja::text, motivo_baja FROM nom_empleados WHERE id = $1`, [empleadoA]);
    expect(e).toEqual({ estatus: "baja", fecha_baja: "2099-02-01", motivo_baja: "despido_injustificado" });
  });

  it("observaciones obligatorias en todo motivo que no sea renuncia", async () => {
    expect(await falla(solicitud(CLIENTE_A, "baja", bajaCompleta({ motivo: "abandono" }), "recibida"))).toMatch(/observaciones/);
  });

  it("cancelar: sí antes de presentar nada al IMSS", async () => {
    const s = await solicitud(CLIENTE_A, "baja", { no_en_lista: true, nombre_completo: "X", ultimo_dia: "2099-03-01" }, "preavisada");
    await como(db, CLIENTE_A, `UPDATE nom_solicitudes SET estado = 'cancelada' WHERE id = $1`, [s.id]);
    expect(await estadoDe(s.id)).toBe("cancelada");
    expect(await falla(como(db, CLIENTE_A, `UPDATE nom_solicitudes SET estado = 'borrador' WHERE id = $1`, [s.id]))).toMatch(/ya está cancelada/);
  });
});

describe("vacaciones", () => {
  it("el cliente registra días tomados y el saldo se recalcula; lo que corresponde lo fija SISLA", async () => {
    const [{ id: emp }] = await como<{ id: string }>(db, NOMINISTA,
      `INSERT INTO nom_empleados (empresa_id, nomina_id, numero_empleado, nombre) VALUES ($1, $2, '002', 'EMPLEADO VACACIONES') RETURNING id`, [empresaA, nominaA]);
    await como(db, NOMINISTA, `INSERT INTO nom_vacaciones_movimientos (empresa_id, empleado_id, tipo, dias) VALUES ($1, $2, 'corresponden', 12)`, [empresaA, emp]);
    await como(db, CLIENTE_A, `INSERT INTO nom_vacaciones_movimientos (empresa_id, empleado_id, tipo, dias, fecha_inicio, fecha_fin)
      VALUES ($1, $2, 'tomados', 3, '2026-12-01', '2026-12-03')`, [empresaA, emp]);
    const [v] = await como<{ dias_tomados: string; saldo: string }>(db, CLIENTE_A, `SELECT dias_tomados, saldo FROM nom_vacaciones WHERE empleado_id = $1`, [emp]);
    expect([Number(v.dias_tomados), Number(v.saldo)]).toEqual([3, 9]);
    expect(await falla(como(db, CLIENTE_A,
      `INSERT INTO nom_vacaciones_movimientos (empresa_id, empleado_id, tipo, dias) VALUES ($1, $2, 'corresponden', 30)`, [empresaA, emp])))
      .toMatch(/row-level security/);
    const [{ creado_por }] = await sistema<{ creado_por: string }>(
      `SELECT creado_por FROM nom_vacaciones_movimientos WHERE empleado_id = $1 AND tipo = 'tomados'`, [emp]);
    expect(creado_por).toBe(CLIENTE_A);
  });

  it("nadie las sobrescribe directo: ni la app ni una carga con service role / sistema", async () => {
    expect(await falla(como(db, SOCIO, `UPDATE nom_vacaciones SET dias_tomados = 0`))).toMatch(/permission denied/);
    expect(await falla(sistema(`UPDATE nom_vacaciones SET dias_tomados = 0`))).toMatch(/una carga de Nominpaq no las sobrescribe/);
  });
});

describe("cálculos y aprobación", () => {
  it("la versión la pone el servidor y las anteriores se conservan", async () => {
    const v1 = await nuevoCalculo("borrador", "2026-11-01", "2026-11-15");
    const v2 = await nuevoCalculo("borrador", "2026-11-01", "2026-11-15");
    expect([v1.version, v2.version]).toEqual([1, 2]);
  });

  it("el cliente no ve borradores", async () => {
    expect(await como(db, CLIENTE_A, `SELECT id FROM nom_calculos WHERE estado = 'borrador'`)).toHaveLength(0);
  });

  it("SISLA no aprueba, ni marcando el estado a mano", async () => {
    const c = await nuevoCalculo();
    expect(await falla(como(db, NOMINISTA, `UPDATE nom_calculos SET estado = 'aprobado' WHERE id = $1`, [c.id]))).toMatch(/permiso de aprobar/);
    expect(await falla(como(db, SOCIO, `SELECT nom_responder_calculo($1, true)`, [c.id]))).toMatch(/permiso de aprobar/);
  });

  it("sin puede_aprobar o de otra empresa no aprueba", async () => {
    const c = await nuevoCalculo();
    expect(await falla(como(db, CLIENTE_A_SIN, `SELECT nom_responder_calculo($1, true)`, [c.id]))).toMatch(/permiso de aprobar/);
    expect(await falla(como(db, CLIENTE_B, `SELECT nom_responder_calculo($1, true)`, [c.id]))).toMatch(/No se encontró/);
  });

  it("con puede_aprobar aprueba; el servidor sella quién y cuándo y ya no se modifica", async () => {
    const c = await nuevoCalculo();
    const [r] = await como<{ estado: string; aprobado_por: string; aprobado_at: string }>(db, CLIENTE_A,
      `SELECT * FROM nom_responder_calculo($1, true)`, [c.id]);
    expect(r.estado).toBe("aprobado");
    expect(r.aprobado_por).toBe(CLIENTE_A);
    expect(r.aprobado_at).not.toBeNull();
    expect(await falla(como(db, NOMINISTA, `UPDATE nom_calculos SET totales = '{}' WHERE id = $1`, [c.id]))).toMatch(/aprobado no se modifica/);
  });

  it("pedir cambios exige comentario; el sello no se falsifica", async () => {
    const c = await nuevoCalculo();
    expect(await falla(como(db, CLIENTE_A, `SELECT nom_responder_calculo($1, false, '  ')`, [c.id]))).toMatch(/comentario/);
    const [r] = await como<{ estado: string }>(db, CLIENTE_A, `SELECT estado FROM nom_responder_calculo($1, false, 'Falta un bono')`, [c.id]);
    expect(r.estado).toBe("cambios_solicitados");
    const b = await nuevoCalculo("borrador", "2026-10-01", "2026-10-15");
    const [f] = await como<{ aprobado_por: string | null }>(db, NOMINISTA,
      `UPDATE nom_calculos SET aprobado_por = $2, aprobado_at = now() WHERE id = $1 RETURNING aprobado_por`, [b.id, CLIENTE_A]);
    expect(f.aprobado_por).toBeNull();
  });
});

describe("versiones reemplazadas", () => {
  it("al mandar una versión nueva, las anteriores no aprobadas pasan a reemplazado y ya no se aprueban", async () => {
    const [desde, hasta] = ["2026-09-01", "2026-09-15"];
    const v1 = await nuevoCalculo("pendiente_aprobacion", desde, hasta);
    await como(db, CLIENTE_A, `SELECT nom_responder_calculo($1, false, 'Falta un bono')`, [v1.id]);
    const v2 = await nuevoCalculo("borrador", desde, hasta); // borrador: aún no reemplaza nada
    expect(await estadoCalculo(v1.id)).toBe("cambios_solicitados");
    const v3 = await nuevoCalculo("borrador", desde, hasta);
    await como(db, NOMINISTA, `UPDATE nom_calculos SET estado = 'pendiente_aprobacion' WHERE id = $1`, [v3.id]);
    expect([await estadoCalculo(v1.id), await estadoCalculo(v2.id), await estadoCalculo(v3.id)]).toEqual(["reemplazado", "reemplazado", "pendiente_aprobacion"]);
    expect(await falla(como(db, CLIENTE_A, `SELECT nom_responder_calculo($1, true)`, [v1.id]))).toMatch(/reemplazada/);
    expect(await falla(como(db, NOMINISTA, `UPDATE nom_calculos SET estado = 'pendiente_aprobacion' WHERE id = $1`, [v2.id]))).toMatch(/reemplazada/);
    // El cliente ve la vigente y, como historial, las reemplazadas que sí se le mandaron (v1); nunca el borrador v2.
    const vistas = await como<{ version: number; estado: string }>(db, CLIENTE_A,
      `SELECT version, estado FROM nom_calculos WHERE nomina_id = $1 AND periodo_desde = $2 ORDER BY version`, [nominaA, desde]);
    expect(vistas).toEqual([{ version: 1, estado: "reemplazado" }, { version: 3, estado: "pendiente_aprobacion" }]);
  });

  it("nadie marca reemplazado a mano, una aprobada no se reemplaza y una versión vieja no se reenvía", async () => {
    const [desde, hasta] = ["2026-08-01", "2026-08-15"];
    const v1 = await nuevoCalculo("pendiente_aprobacion", desde, hasta);
    expect(await falla(como(db, NOMINISTA, `UPDATE nom_calculos SET estado = 'reemplazado' WHERE id = $1`, [v1.id]))).toMatch(/Sólo el servidor/);
    expect(await falla(sistema(`UPDATE nom_calculos SET estado = 'reemplazado' WHERE id = $1`, [v1.id]))).toMatch(/Sólo el servidor/);
    await como(db, CLIENTE_A, `SELECT nom_responder_calculo($1, true)`, [v1.id]);
    const v2 = await nuevoCalculo("pendiente_aprobacion", desde, hasta);
    expect(await estadoCalculo(v1.id)).toBe("aprobado");
    const v3 = await nuevoCalculo("borrador", desde, hasta);
    await como(db, NOMINISTA, `UPDATE nom_calculos SET estado = 'borrador' WHERE id = $1`, [v2.id]);
    expect(await falla(como(db, NOMINISTA, `UPDATE nom_calculos SET estado = 'pendiente_aprobacion' WHERE id = $1`, [v2.id]))).toMatch(/más nueva/);
    expect(v3.version).toBe(3);
  });
});

describe("accesos al padrón", () => {
  it("el cliente registra su consulta a su nombre; no en otra empresa; lee quien opera", async () => {
    await como(db, CLIENTE_A, `INSERT INTO nom_accesos (empresa_id, accion) VALUES ($1, 'exportacion')`, [empresaA]);
    const [a] = await como<{ usuario_id: string }>(db, NOMINISTA, `SELECT usuario_id FROM nom_accesos`);
    expect(a.usuario_id).toBe(CLIENTE_A);
    expect(await falla(como(db, CLIENTE_A, `INSERT INTO nom_accesos (empresa_id, accion) VALUES ($1, 'consulta')`, [empresaB])))
      .toMatch(/row-level security/);
    expect(await como(db, CLIENTE_A, `SELECT id FROM nom_accesos`)).toHaveLength(0);
  });
});
