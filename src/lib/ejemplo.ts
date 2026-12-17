// Datos de EJEMPLO para la etapa 1: todo es ficticio (nombres, RFC, registros). Ningún dato real.
// Las pantallas los muestran con el aviso «Datos de ejemplo» hasta que se conecten a la base.
import type {
  Asignacion,
  Aviso,
  Calculo,
  Documento,
  Empleado,
  Empresa,
  FechaCalendario,
  MovimientoVacaciones,
  Nomina,
  Perfil,
  RegistroPatronal,
  Solicitud,
  Vacaciones,
  Vigencia,
} from "@/lib/nomina";
import type { Parametro } from "@/lib/jornada";

export const USUARIO_DEMO = "00000000-0000-4000-8000-0000000000de";

export const EMPRESAS_EJEMPLO: Empresa[] = [
  {
    id: "e0000000-0000-4000-8000-000000000001",
    razon_social: "RESTAURANTES DEL EJEMPLO, S.A. DE C.V.",
    rfc: "REJ010101AB1",
    nombre_corto: "Restaurantes del Ejemplo",
    domicilio_imss: "Av. Ficticia 100, Col. Centro, Monterrey, N.L., C.P. 64000",
    buzon_imss_contacto: "Contacto Ficticio",
    buzon_imss_correo: "buzon@example.invalid",
    zona_salario_minimo: "general",
    activa: true,
  },
  {
    id: "e0000000-0000-4000-8000-000000000002",
    razon_social: "SERVICIOS DEMOSTRATIVOS, S.C.",
    rfc: "SDE020202CD2",
    nombre_corto: "Servicios Demostrativos",
    domicilio_imss: "Calle Inventada 25, San Pedro Garza García, N.L., C.P. 66220",
    buzon_imss_contacto: "Otra Persona Ficticia",
    buzon_imss_correo: "imss@example.invalid",
    zona_salario_minimo: "general",
    activa: true,
  },
];

export function perfilDemo(rol: Perfil["rol"]): Perfil {
  return { user_id: USUARIO_DEMO, nombre: `Usuario Demo (${rol})`, correo: "demo@example.invalid", rol, activo: true };
}

/** En demo: el nominista y el cliente sólo tienen asignada la primera empresa. */
export function asignacionesDemo(rol: Perfil["rol"]): Asignacion[] {
  if (rol === "socio" || rol === "admin") return [];
  return [{ empresa_id: EMPRESAS_EJEMPLO[0].id, user_id: USUARIO_DEMO, puede_solicitar: true, puede_aprobar: true, activo: true }];
}

export const PARAMETROS_EJEMPLO: Parametro[] = [
  { clave: "jornada_maxima_semanal", vigente_desde: "2026-01-01", valor: 48 },
  { clave: "jornada_maxima_semanal", vigente_desde: "2027-01-01", valor: 46 },
  { clave: "jornada_maxima_semanal", vigente_desde: "2028-01-01", valor: 44 },
  { clave: "jornada_maxima_semanal", vigente_desde: "2029-01-01", valor: 42 },
  { clave: "jornada_maxima_semanal", vigente_desde: "2030-01-01", valor: 40 },
  { clave: "salario_minimo", vigente_desde: "2026-01-01", valor: { general: 315.04, frontera_norte: 440.87 } },
  // Anunciados por la CONASAMI el 7-dic-2026; confirmar contra el DOF.
  { clave: "salario_minimo", vigente_desde: "2027-01-01", valor: { general: 348.12, frontera_norte: 462.91 } },
];

export const DIAS_INHABILES_EJEMPLO: { fecha: string; descripcion: string }[] = [
  { fecha: "2026-12-25", descripcion: "Navidad" },
  { fecha: "2027-01-01", descripcion: "Año Nuevo" },
];

export const AVISOS_EJEMPLO: Aviso[] = [
  {
    id: "a1",
    titulo: "Reforma de jornada laboral",
    texto: "La jornada máxima semanal baja gradualmente de 48 a 40 horas entre 2027 y 2030. Revisa los horarios de tu personal.",
    // TODO(SISLA): ligas reales al decreto del DOF y al memorándum de SISLA.
    ligas: [
      { texto: "Decreto en el DOF", url: "https://www.dof.gob.mx/" },
      { texto: "Memorándum de SISLA", url: "#" },
    ],
  },
];

interface DatosEmpresa {
  registros: RegistroPatronal[];
  nominas: Nomina[];
  empleados: Empleado[];
  vacaciones: Vacaciones[];
  movimientos: MovimientoVacaciones[];
  solicitudes: Solicitud[];
  calculos: Calculo[];
  calendario: FechaCalendario[];
  vigencias: Vigencia[];
  documentos: Documento[];
  usuarios: (Asignacion & { nombre: string; correo: string })[];
}

const id = (empresa: string, n: number) => `${empresa.slice(0, 8)}-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** Datos ficticios de una empresa (los mismos para cualquier id, con ids derivados de ella). */
export function datosEjemplo(empresa: string): DatosEmpresa {
  const nom = id(empresa, 900);
  const empleados: Empleado[] = [
    ["001", "ANA LAURA PÉREZ GÓMEZ", "Gerente de Sucursal", "2019-03-11", 14500],
    ["002", "CARLOS EDUARDO RAMÍREZ SOTO", "Cocinero", "2021-07-01", 8200],
    ["003", "MARÍA FERNANDA LÓPEZ DÍAZ", "Cajera", "2023-01-16", 6900],
    ["004", "JORGE ALBERTO TREVIÑO CANTÚ", "Mesero", "2024-05-20", 6500],
    ["005", "LUCÍA GARZA MARTÍNEZ", "Auxiliar Administrativo", "2025-09-01", 7800],
  ].map(([numero, nombre, puesto, ingreso, sueldo], i) => ({
    id: id(empresa, 100 + i),
    empresa_id: empresa,
    numero_empleado: numero as string,
    nombre: nombre as string,
    puesto: puesto as string,
    fecha_ingreso: ingreso as string,
    sueldo: sueldo as number,
    periodicidad: "quincenal",
    estatus: "activo",
    fecha_baja: null,
    motivo_baja: null,
    acuse_baja_path: null,
    carta_baja_path: null,
  }));
  empleados.push(
    {
      id: id(empresa, 150),
      empresa_id: empresa,
      numero_empleado: "006",
      nombre: "ROBERTO SALINAS VEGA",
      puesto: "Lavaloza",
      fecha_ingreso: "2022-02-14",
      sueldo: 6200,
      periodicidad: "quincenal",
      estatus: "baja",
      fecha_baja: "2026-10-31",
      motivo_baja: "renuncia",
      acuse_baja_path: `${empresa}/imss/acuse-ejemplo.pdf`,
      carta_baja_path: `${empresa}/imss/carta-ejemplo.pdf`,
    },
    {
      id: id(empresa, 151),
      empresa_id: empresa,
      numero_empleado: null, // no venía de Nominpaq (sección 3.3)
      nombre: "PERSONA SIN REGISTRO FICTICIA",
      puesto: "Ayudante",
      fecha_ingreso: "2026-06-01",
      sueldo: 5000,
      periodicidad: "semanal",
      estatus: "baja",
      fecha_baja: "2026-11-15",
      motivo_baja: "despido_injustificado",
      acuse_baja_path: `${empresa}/imss/acuse-ejemplo-2.pdf`,
      carta_baja_path: `${empresa}/imss/carta-ejemplo-2.pdf`,
    },
  );
  const vacaciones: Vacaciones[] = empleados
    .filter((e) => e.estatus === "activo")
    .map((e, i) => {
      const corresponden = [20, 16, 14, 12, 12][i] ?? 12;
      const tomados = [8, 4, 6, 0, 2][i] ?? 0;
      return { empleado_id: e.id, dias_corresponden: corresponden, dias_tomados: tomados, saldo: corresponden - tomados };
    });
  const base = {
    empresa_id: empresa,
    nota_sisla: null,
    documento_path: null,
    acuse_imss_path: null,
    carta_firmada_path: null,
    creada_por: USUARIO_DEMO,
    atendida_por: null,
    pago_confirmado_at: null,
    extemporanea: false,
  };
  const solicitudes: Solicitud[] = [
    {
      ...base,
      id: id(empresa, 301),
      folio: 41,
      empleado_id: empleados[3].id,
      tipo: "baja",
      estado: "preavisada",
      datos: { nombre_completo: empleados[3].nombre, ultimo_dia: "2026-12-12" },
      fecha_movimiento: "2026-12-12",
      fecha_limite_imss: "2026-12-19",
      created_at: "2026-12-12T16:00:00Z",
      enviada_at: null,
    },
    {
      ...base,
      id: id(empresa, 302),
      folio: 42,
      empleado_id: null,
      tipo: "alta",
      estado: "recibida",
      datos: { nombre_completo: "NUEVA PERSONA FICTICIA", puesto: "Mesero", primer_dia: "2026-12-15", sueldo: 6800, periodicidad: "quincenal" },
      fecha_movimiento: "2026-12-15",
      fecha_limite_imss: "2026-12-22",
      created_at: "2026-12-14T18:00:00Z",
      enviada_at: "2026-12-14T18:00:00Z",
    },
    {
      ...base,
      id: id(empresa, 303),
      folio: 39,
      empleado_id: empleados[1].id,
      tipo: "cambio_salario",
      estado: "falta_informacion",
      datos: { nuevo_sueldo: 9000, desde: "2026-12-01" },
      nota_sisla: "Falta indicar si el aumento incluye el bono de puntualidad.",
      fecha_movimiento: "2026-12-01",
      fecha_limite_imss: "2026-12-08",
      extemporanea: true,
      created_at: "2026-12-10T15:00:00Z",
      enviada_at: "2026-12-10T15:00:00Z",
    },
    {
      ...base,
      id: id(empresa, 304),
      folio: 37,
      empleado_id: id(empresa, 151),
      tipo: "baja",
      estado: "pendiente_pago",
      datos: { nombre_completo: "PERSONA SIN REGISTRO FICTICIA", ultimo_dia: "2026-12-05", motivo: "despido_injustificado" },
      documento_path: `${empresa}/solicitudes/liquidacion-ejemplo.pdf`,
      fecha_movimiento: "2026-12-05",
      fecha_limite_imss: "2026-12-12",
      created_at: "2026-12-06T15:00:00Z",
      enviada_at: "2026-12-06T15:00:00Z",
    },
    {
      ...base,
      id: id(empresa, 305),
      folio: 43,
      empleado_id: null,
      tipo: "alta",
      estado: "borrador",
      datos: { nombre_completo: "BORRADOR FICTICIO" },
      fecha_movimiento: null,
      fecha_limite_imss: null,
      created_at: "2026-12-16T15:00:00Z",
      enviada_at: null,
    },
    {
      ...base,
      id: id(empresa, 306),
      folio: 30,
      empleado_id: null,
      tipo: "otra",
      estado: "cerrada",
      datos: { descripcion: "Constancia laboral de una persona ficticia." },
      fecha_movimiento: null,
      fecha_limite_imss: null,
      created_at: "2026-11-20T15:00:00Z",
      enviada_at: "2026-11-20T15:00:00Z",
    },
  ];
  return {
    registros: [{ id: id(empresa, 800), empresa_id: empresa, registro_patronal: "Z1234567890", estado: "Nuevo León", prima_riesgo: 0.54355 }],
    nominas: [
      { id: nom, empresa_id: empresa, registro_patronal_id: id(empresa, 800), nombre: "Quincenal Sueldos", periodicidad: "quincenal", tipo: "sueldos", encargado: "Nominista Ficticio", activa: true },
      { id: id(empresa, 901), empresa_id: empresa, registro_patronal_id: null, nombre: "Asimilados Mensual", periodicidad: "mensual", tipo: "asimilados", encargado: "Nominista Ficticio", activa: true },
    ],
    empleados,
    vacaciones,
    movimientos: [
      { id: id(empresa, 700), empleado_id: empleados[0].id, tipo: "corresponden", dias: 20, fecha_inicio: null, fecha_fin: null, nota: "Antigüedad de 7 años", creado_por: "SISLA", created_at: "2026-03-11T15:00:00Z" },
      { id: id(empresa, 701), empleado_id: empleados[0].id, tipo: "tomados", dias: 8, fecha_inicio: "2026-07-20", fecha_fin: "2026-07-29", nota: null, creado_por: "Cliente", created_at: "2026-07-30T15:00:00Z" },
    ],
    solicitudes,
    calculos: [
      { id: id(empresa, 500), empresa_id: empresa, nomina_id: nom, periodo_desde: "2026-12-01", periodo_hasta: "2026-12-15", version: 2, estado: "pendiente_aprobacion", totales: { empleados: 5, percepciones: 46100, deducciones: 5410.35, neto: 40689.65, isr: 3120.5, imss_obrero: 1289.85 }, aprobado_por: null, aprobado_at: null, comentario_cliente: null, enviado_at: "2026-12-15T18:00:00Z" },
      { id: id(empresa, 499), empresa_id: empresa, nomina_id: nom, periodo_desde: "2026-12-01", periodo_hasta: "2026-12-15", version: 1, estado: "reemplazado", totales: { empleados: 5, percepciones: 45200, deducciones: 5300.1, neto: 39899.9 }, aprobado_por: null, aprobado_at: null, comentario_cliente: "Falta el bono de la cocina.", enviado_at: "2026-12-12T18:00:00Z" },
      { id: id(empresa, 498), empresa_id: empresa, nomina_id: nom, periodo_desde: "2026-11-16", periodo_hasta: "2026-11-30", version: 1, estado: "aprobado", totales: { empleados: 6, percepciones: 48300, deducciones: 5702.4, neto: 42597.6 }, aprobado_por: "Cliente Ficticio", aprobado_at: "2026-11-27T17:00:00Z", comentario_cliente: null, enviado_at: "2026-11-26T18:00:00Z" },
    ],
    calendario: [
      { id: id(empresa, 600), empresa_id: empresa, nomina_id: nom, periodo_desde: "2026-12-16", periodo_hasta: "2026-12-31", fecha_limite_incidencias: "2026-12-22", fecha_entrega_calculo: "2026-12-24", fecha_dispersion: "2026-12-30", fecha_timbrado: "2026-12-31" },
      { id: id(empresa, 601), empresa_id: empresa, nomina_id: nom, periodo_desde: "2027-01-01", periodo_hasta: "2027-01-15", fecha_limite_incidencias: "2027-01-08", fecha_entrega_calculo: "2027-01-11", fecha_dispersion: "2027-01-14", fecha_timbrado: "2027-01-15" },
    ],
    vigencias: [
      { id: id(empresa, 400), concepto: "Opinión de cumplimiento IMSS", vence: "2026-12-28" },
      { id: id(empresa, 401), concepto: "Opinión de cumplimiento INFONAVIT", vence: "2027-01-30" },
      { id: id(empresa, 402), concepto: "Registro REPSE", vence: "2028-05-10" },
    ],
    documentos: [
      { id: id(empresa, 410), tipo: "tarjeta_patronal", nombre: "Tarjeta de Identificación Patronal", archivo_path: `${empresa}/documentos/tarjeta.pdf` },
      { id: id(empresa, 411), tipo: "constancia", nombre: "Constancia de Situación Fiscal", archivo_path: `${empresa}/documentos/csf.pdf` },
      { id: id(empresa, 412), tipo: "acuse", nombre: "Acuse de Alta Patronal", archivo_path: `${empresa}/documentos/acuse.pdf` },
    ],
    usuarios: [
      { empresa_id: empresa, user_id: id(empresa, 200), nombre: "Director Ficticio", correo: "director@example.invalid", puede_solicitar: true, puede_aprobar: true, activo: true },
      { empresa_id: empresa, user_id: id(empresa, 201), nombre: "Gerente Ficticio", correo: "gerente@example.invalid", puede_solicitar: true, puede_aprobar: false, activo: true },
    ],
  };
}
