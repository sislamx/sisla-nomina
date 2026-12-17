// Correo «cálculo por aprobar». Funciones puras (sin Deno) para probarlas con vitest.
// El correo sólo lleva totales y la liga; la aprobación se hace dentro del portal, con sesión.

export interface DatosCorreo {
  empresa: string;
  nomina: string;
  periodoDesde: string;
  periodoHasta: string;
  version: number;
  totales: Record<string, unknown>;
  appUrl: string;
  calculoId: string;
}

const TOTALES: [string, string][] = [
  ["empleados", "Personas"],
  ["percepciones", "Percepciones"],
  ["deducciones", "Deducciones"],
  ["neto", "Neto a pagar"],
];

export function escapar(t: string) {
  return t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const MXN = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

export function fechaCorta(iso: string) {
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

/** Liga a la pantalla de aprobación: {app}/aprobaciones/{id}. */
export function ligaAprobacion(appUrl: string, calculoId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(calculoId)) throw new Error("Id de cálculo inválido.");
  return `${appUrl.replace(/\/+$/, "")}/aprobaciones/${calculoId}`;
}

export function correoAprobacion(d: DatosCorreo) {
  const liga = ligaAprobacion(d.appUrl, d.calculoId);
  const periodo = `${fechaCorta(d.periodoDesde)} al ${fechaCorta(d.periodoHasta)}`;
  const filas = TOTALES.filter(([k]) => typeof d.totales[k] === "number").map(([k, t]) => [
    t,
    k === "empleados" ? String(d.totales[k]) : MXN.format(d.totales[k] as number),
  ]);
  const asunto = `Cálculo de nómina por aprobar · ${d.empresa} · ${periodo}`;
  const html = `<!DOCTYPE html><html lang="es"><body style="font-family:Arial,sans-serif;color:#1C2939">
<p>Hay un cálculo de nómina listo para tu aprobación.</p>
<p><strong>${escapar(d.empresa)}</strong><br>${escapar(d.nomina)} · ${escapar(periodo)} · versión ${d.version}</p>
<table cellpadding="6" style="border-collapse:collapse">${filas
    .map(([t, v]) => `<tr><td>${escapar(t)}</td><td style="text-align:right;font-family:monospace">${escapar(v)}</td></tr>`)
    .join("")}</table>
<p><a href="${escapar(liga)}" style="display:inline-block;background:#1C2939;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Revisar y Aprobar</a></p>
<p style="font-size:12px;color:#666">La aprobación se hace dentro del portal con tu usuario. Si no esperabas este correo, ignóralo.<br>Sánchez Isla y Compañía, S.C. · Confidencial.</p>
</body></html>`;
  const texto = [
    "Hay un cálculo de nómina listo para tu aprobación.",
    `${d.empresa} · ${d.nomina} · ${periodo} · versión ${d.version}`,
    ...filas.map(([t, v]) => `${t}: ${v}`),
    `Revisar y aprobar: ${liga}`,
  ].join("\n");
  return { asunto, html, texto, liga };
}
