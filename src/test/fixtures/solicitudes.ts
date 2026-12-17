// Datos ficticios completos de solicitudes (sirven a las pruebas de la base y de la app).

export const HORARIO_BASE = {
  dias: ["lun", "mar", "mie", "jue", "vie"].map((dia) => ({ dia, entrada: "09:00", salida: "18:00" })),
  comida_minutos: 60,
};

export function altaCompleta(empresa: string, extra: Record<string, unknown> = {}) {
  return {
    nombre_completo: "PERSONA FICTICIA DE PRUEBA",
    nss: "12345678901",
    csf_path: `${empresa}/solicitudes/csf-ficticia.pdf`,
    domicilio: "Calle Ficticia 123, Monterrey, N.L.",
    primer_dia: "2099-01-05",
    puesto: "Auxiliar",
    horario: HORARIO_BASE,
    sale_a_comer: true,
    sueldo: 7000,
    periodicidad: "quincenal",
    monto_es: "bruto",
    prestaciones_superiores: false,
    infonavit: false,
    fonacot: false,
    pension: false,
    ...extra,
  };
}

export function bajaCompleta(extra: Record<string, unknown> = {}) {
  return {
    no_en_lista: true,
    nombre_completo: "PERSONA FICTICIA SIN REGISTRO",
    fecha_inicio: "2025-03-01",
    sueldo: 6000,
    periodicidad: "quincenal",
    sueldo_es: "neto",
    sueldo_confirmado: true,
    ultimo_dia: "2099-01-02",
    motivo: "renuncia",
    dias_pendientes: { aplica: true, dias: 3 },
    propinas: { aplica: false },
    extras: { aplica: false },
    reembolsos: { aplica: false },
    adeudos: { aplica: false },
    vacaciones_confirmadas: true,
    para_cuando: "2099-01-09",
    ...extra,
  };
}
