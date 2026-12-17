import { describe, expect, it } from "vitest";
import { diasDesde, fechaLimiteImss, hoyMonterrey, plazoVencido, sumarDiasHabiles } from "@/lib/plazos";
import { HORARIO_BASE, horasSemanales, validarJornada, type Horario, type Parametro } from "@/lib/jornada";
import { faltantes } from "@/lib/faltantes";
import { acciones, transicionValida } from "@/lib/transiciones";
import { bandejaPorEmpresa, buscar, semaforo } from "@/lib/resumen";
import { permisos } from "@/lib/permisos";
import { empresaActual, inicialesEmpresa } from "@/lib/empresas";
import { PARAMETROS_EJEMPLO, datosEjemplo } from "@/lib/ejemplo";
import { filasPadron } from "@/lib/excel";
import type { Perfil, Solicitud } from "@/lib/nomina";

const EMP = "11111111-1111-4111-8111-111111111111";
const PARAM: Parametro[] = PARAMETROS_EJEMPLO;

describe("plazos IMSS (5 días hábiles)", () => {
  it("salta fines de semana y días inhábiles", () => {
    // 2099-01-05 es lunes.
    expect(fechaLimiteImss("2099-01-05")).toBe("2099-01-12");
    expect(fechaLimiteImss("2098-12-31", new Set(["2099-01-01"]))).toBe("2099-01-08");
    expect(sumarDiasHabiles("2099-01-09", 1)).toBe("2099-01-12");
  });
  it("vence al día siguiente del límite", () => {
    expect(plazoVencido("2099-01-05", "2099-01-12")).toBe(false);
    expect(plazoVencido("2099-01-05", "2099-01-13")).toBe(true);
  });
  it("cuenta días desde el último día y usa la hora de Monterrey", () => {
    expect(diasDesde("2099-01-01", "2099-01-04")).toBe(3);
    expect(hoyMonterrey(new Date("2026-12-18T03:00:00Z"))).toBe("2026-12-17");
  });
});

describe("jornada (sección 9)", () => {
  it("la base son 40 h si sale a comer y 45 h si no", () => {
    expect(horasSemanales(HORARIO_BASE, true)).toBe(40);
    expect(horasSemanales(HORARIO_BASE, false)).toBe(45);
  });
  const seis: Horario = { ...HORARIO_BASE, dias: [...HORARIO_BASE.dias, { dia: "sab", entrada: "09:00", salida: "18:00" }] };
  it("bloquea si rebasa el máximo del año del primer día", () => {
    const v26 = validarJornada({ horario: seis, saleAComer: true, primerDia: "2026-12-20", sueldo: null, periodicidad: null, zona: "general", parametros: PARAM });
    expect(v26.horas).toBe(48);
    expect(v26.bloqueos).toHaveLength(0);
    const v27 = validarJornada({ horario: seis, saleAComer: true, primerDia: "2027-01-04", sueldo: null, periodicidad: null, zona: "general", parametros: PARAM });
    expect(v27.bloqueos[0].campo).toBe("horario");
  });
  it("bloquea un salario diario abajo del mínimo y avisa (sin bloquear) el domingo", () => {
    const dom: Horario = { ...HORARIO_BASE, dias: [{ dia: "dom", entrada: "09:00", salida: "14:00" }] };
    const v = validarJornada({ horario: dom, saleAComer: true, primerDia: "2026-12-20", sueldo: 1000, periodicidad: "quincenal", zona: "general", parametros: PARAM });
    expect(v.bloqueos.map((b) => b.campo)).toEqual(["sueldo"]);
    expect(v.avisos[0]).toMatch(/prima dominical/);
  });
});

describe("faltantes", () => {
  it("el preaviso sólo pide quién y su último día", () => {
    expect(Object.keys(faltantes({ tipo: "baja", preaviso: true, datos: {}, empleadoId: null, empresaId: EMP }))).toEqual(["empleado", "nombre_completo", "ultimo_dia"]);
    expect(faltantes({ tipo: "baja", preaviso: true, datos: { nombre_completo: "X", ultimo_dia: "2099-01-02" }, empleadoId: "e1", empresaId: EMP })).toEqual({});
  });
  it("en la baja, los sí/no no tienen valor por omisión y las observaciones son obligatorias salvo renuncia", () => {
    const f = faltantes({ tipo: "baja", datos: { motivo: "abandono" }, empleadoId: "e1", empresaId: EMP });
    expect(f.observaciones).toBeTruthy();
    expect(f.dias_pendientes).toBe("Elige sí o no.");
    expect(f.sueldo_confirmado).toBeTruthy();
    expect(faltantes({ tipo: "baja", datos: { motivo: "renuncia" }, empleadoId: "e1", empresaId: EMP }).observaciones).toBeUndefined();
  });
  it("«no está en la lista» pide neto o bruto", () => {
    expect(faltantes({ tipo: "baja", datos: { no_en_lista: true }, empleadoId: null, empresaId: EMP }).sueldo_es).toBeTruthy();
  });
  it("el alta exige constancia en la carpeta de la empresa y sí/no explícitos", () => {
    const f = faltantes({ tipo: "alta", datos: { horario: HORARIO_BASE, csf_path: "otra/solicitudes/x.pdf" }, empleadoId: null, empresaId: EMP, parametros: PARAM });
    expect(f.csf_path).toBeTruthy();
    expect(f.sale_a_comer).toBeTruthy();
    expect(f.infonavit).toBeTruthy();
    expect(f.monto_es).toBeTruthy();
  });
  it("incidencias no tiene formulario (fase 2) y otra sólo pide descripción", () => {
    expect(faltantes({ tipo: "otra", datos: { descripcion: "Constancia laboral" }, empleadoId: null, empresaId: EMP })).toEqual({});
  });
});

describe("transiciones (sección 10)", () => {
  it("no hay rechazo: se regresa con información faltante", () => {
    expect(transicionValida("alta", "recibida", "falta_informacion", true)).toBe(true);
    expect(transicionValida("alta", "recibida", "falta_informacion", false)).toBe(false);
  });
  it("la baja no se presenta al IMSS antes del pago y no se cancela después de presentarla", () => {
    const base = { tipo: "baja" as const, estado: "pendiente_pago" as const, documento_path: "x" };
    expect(acciones({ ...base, pago_confirmado_at: null }, { opera: true, solicita: true })).not.toContain("presentar_imss");
    expect(acciones({ ...base, pago_confirmado_at: null }, { opera: false, solicita: true })).toContain("confirmar_pago");
    expect(acciones({ ...base, pago_confirmado_at: "2099-01-01" }, { opera: true, solicita: true })).toContain("presentar_imss");
    expect(transicionValida("baja", "presentada_imss", "cancelada", true)).toBe(false);
  });
  it("el cliente no edita lo ya enviado", () => {
    expect(acciones({ tipo: "alta", estado: "recibida", pago_confirmado_at: null, documento_path: null }, { opera: false, solicita: true })).toEqual(["cancelar"]);
  });
});

describe("permisos por rol", () => {
  const perfil = (rol: Perfil["rol"]): Perfil => ({ user_id: "u", nombre: "N", correo: "n@x.mx", rol, activo: true });
  const asig = [{ empresa_id: "A", user_id: "u", puede_solicitar: true, puede_aprobar: false, activo: true }];
  it("socio y admin operan todo; sólo el socio configura", () => {
    expect(permisos(perfil("socio"), [], "B")).toMatchObject({ opera: true, socio: true, aprueba: false });
    expect(permisos(perfil("admin"), [], "B")).toMatchObject({ opera: true, socio: false });
  });
  it("el nominista opera sólo sus empresas", () => {
    expect(permisos(perfil("nominista"), asig, "A").opera).toBe(true);
    expect(permisos(perfil("nominista"), asig, "B").opera).toBe(false);
  });
  it("el cliente solicita según su permiso y no opera", () => {
    expect(permisos(perfil("cliente"), asig, "A")).toMatchObject({ opera: false, solicita: true, aprueba: false, sisla: false });
    expect(permisos(perfil("cliente"), asig, "B").solicita).toBe(false);
    expect(permisos({ ...perfil("socio"), activo: false }, [], "A").opera).toBe(false);
  });
});

describe("resumen, padrón y empresas", () => {
  it("semáforo de vigencias", () => {
    expect(semaforo("2099-01-10", "2099-01-01")).toBe("rojo");
    expect(semaforo("2099-02-15", "2099-01-01")).toBe("amarillo");
    expect(semaforo("2099-06-01", "2099-01-01")).toBe("verde");
  });
  it("bandeja: «mis empresas» y extemporáneas primero", () => {
    const s = (empresa_id: string, folio: number, extemporanea = false) => ({ empresa_id, folio, extemporanea, estado: "recibida" }) as Solicitud;
    const g = bandejaPorEmpresa([s("A", 2), s("A", 3, true), s("B", 1)], { mias: true, asignadas: new Set(["A"]) });
    expect([...g.keys()]).toEqual(["A"]);
    expect(g.get("A")!.map((x) => x.folio)).toEqual([3, 2]);
  });
  it("busca sin acentos y exporta sólo lo que se ve", () => {
    const d = datosEjemplo(EMP);
    const activos = d.empleados.filter((e) => e.estatus === "activo");
    expect(buscar(activos, activos[0].nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase())).toHaveLength(1);
    const filas = filasPadron(activos, d.vacaciones, false);
    expect(filas[0]).toHaveLength(8);
  });
  it("entra directo si sólo hay una empresa", () => {
    expect(empresaActual([{ id: "A" }], "")?.id).toBe("A");
    expect(empresaActual([{ id: "A" }, { id: "B" }], "")).toBeNull();
    expect(inicialesEmpresa("Comercializadora del Norte, S.A. de C.V.")).toBe("CN");
  });
});

import { porPeriodo } from "@/lib/calculos";
import type { Calculo } from "@/lib/nomina";

describe("versiones de cálculo", () => {
  it("por periodo: la vigente es la más nueva no reemplazada; las reemplazadas quedan de historial", () => {
    const c = (id: string, version: number, estado: Calculo["estado"], desde = "2099-01-01") =>
      ({ id, version, estado, nomina_id: "n", periodo_desde: desde, periodo_hasta: "2099-01-15", totales: {} }) as Calculo;
    const [p1, p2] = porPeriodo([c("a", 1, "reemplazado"), c("b", 2, "pendiente_aprobacion"), c("x", 1, "aprobado", "2098-12-01")]);
    expect(p1.vigente?.id).toBe("b");
    expect(p1.reemplazadas.map((r) => r.id)).toEqual(["a"]);
    expect(p2.vigente?.id).toBe("x");
  });
});
