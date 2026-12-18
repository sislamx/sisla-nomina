import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Download, FileSpreadsheet, Plus, Search, UserMinus } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/PageHeader";
import { AvisoEjemplo } from "@/components/AvisoEjemplo";
import { Avisos, BloqueEmpresa } from "@/components/padron/BloqueEmpresa";
import { VacacionesDialog } from "@/components/padron/VacacionesDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDatos } from "@/hooks/useDatos";
import { useEmpresa } from "@/hooks/useEmpresa";
import { usePermisos } from "@/hooks/usePermisos";
import { registrarAcceso } from "@/lib/accesos";
import { exportarPadron } from "@/lib/excel";
import { buscar } from "@/lib/resumen";
import { descargar } from "@/lib/storage";
import { hoyMonterrey } from "@/lib/plazos";
import { MOTIVO_BAJA_ETIQUETA, PERIODICIDAD_ETIQUETA, fecha, moneda, type Empleado } from "@/lib/nomina";
import { TIP_PADRON } from "@/lib/tips";

/**
 * Mi empresa y mis empleados (sección 4.1): una sola pantalla. Arriba el bloque de empresa plegado; el padrón
 * ocupa el resto. Por persona sólo nombre, puesto, desde cuándo, sueldo y periodicidad, más vacaciones.
 */
export default function Padron() {
  const datos = useDatos();
  const { empresa } = useEmpresa();
  const { solicita, opera } = usePermisos();
  const [q, setQ] = useState("");
  const [pestana, setPestana] = useState<"activos" | "historico">("activos");
  const [vacacionesDe, setVacacionesDe] = useState<Empleado | null>(null);
  const hoy = hoyMonterrey();

  // Quién consulta el padrón queda registrado (nom_accesos).
  useEffect(() => {
    if (empresa) void registrarAcceso(empresa.id, "consulta");
  }, [empresa]);

  const activos = useMemo(() => buscar(datos.empleados.filter((e) => e.estatus === "activo"), q), [datos.empleados, q]);
  const historico = useMemo(() => buscar(datos.empleados.filter((e) => e.estatus === "baja"), q), [datos.empleados, q]);
  const vac = useMemo(() => new Map(datos.vacaciones.map((v) => [v.empleado_id, v])), [datos.vacaciones]);

  const exportar = async () => {
    if (!empresa) return;
    const historicoSel = pestana === "historico";
    try {
      await exportarPadron({ empresa: empresa.nombre_corto, empleados: historicoSel ? historico : activos, vacaciones: datos.vacaciones, historico: historicoSel });
      void registrarAcceso(empresa.id, "exportacion", { pestana, busqueda: q || null });
    } catch {
      toast.error("No se pudo exportar a Excel.");
    }
  };

  if (!empresa) return null;
  return (
    <>
      <PageHeader titulo="Empresa y Empleados" nivel={1} tip={TIP_PADRON}>
        {solicita && (
          <Button asChild>
            <Link to="/solicitudes/nueva/alta">
              <Plus className="mr-1.5 h-4 w-4" />
              Solicitar Alta
            </Link>
          </Button>
        )}
      </PageHeader>
      {datos.ejemplo && <AvisoEjemplo />}
      <Avisos avisos={datos.avisos} />
      <BloqueEmpresa empresa={empresa} registros={datos.registros} vigencias={datos.vigencias} documentos={datos.documentos} hoy={hoy} ejemplo={datos.ejemplo} />

      <Tabs value={pestana} onValueChange={(v) => setPestana(v as typeof pestana)}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="activos">Activos ({activos.length})</TabsTrigger>
            <TabsTrigger value="historico">Histórico ({historico.length})</TabsTrigger>
          </TabsList>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden />
              <Input aria-label="Buscar en el padrón" placeholder="Buscar por nombre, puesto o número" className="w-72 pl-8" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <Button variant="outline" onClick={exportar}>
              <FileSpreadsheet className="mr-1.5 h-4 w-4" />
              Exportar a Excel
            </Button>
          </div>
        </div>

        <TabsContent value="activos">
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Puesto</TableHead>
                  <TableHead>Desde</TableHead>
                  <TableHead className="text-right">Sueldo</TableHead>
                  <TableHead>Periodicidad</TableHead>
                  <TableHead className="text-center">Vacaciones (Saldo)</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {activos.map((e) => {
                  const v = vac.get(e.id);
                  return (
                    <TableRow key={e.id}>
                      <TableCell className="font-medium">{e.nombre}</TableCell>
                      <TableCell>{e.puesto ?? "—"}</TableCell>
                      <TableCell>{fecha(e.fecha_ingreso)}</TableCell>
                      <TableCell className="text-right font-mono">{moneda(e.sueldo)}</TableCell>
                      <TableCell>{e.periodicidad ? PERIODICIDAD_ETIQUETA[e.periodicidad] : "—"}</TableCell>
                      <TableCell className="text-center">
                        <Button variant="link" className="h-auto p-0" onClick={() => setVacacionesDe(e)} aria-label={`Vacaciones de ${e.nombre}`}>
                          {v ? `${v.saldo} de ${v.dias_corresponden}` : "Registrar"}
                        </Button>
                      </TableCell>
                      <TableCell className="text-right">
                        {solicita && (
                          <Button asChild variant="ghost" size="sm">
                            <Link to={`/solicitudes/nueva/baja?empleado=${e.id}&preaviso=1`}>
                              <UserMinus className="mr-1.5 h-4 w-4" />
                              Avisar Baja
                            </Link>
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {!activos.length && (
                  <TableRow>
                    <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                      {datos.cargando ? "Cargando…" : q ? "Nadie coincide con la búsqueda." : "Sin personas activas."}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="historico">
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Puesto</TableHead>
                  <TableHead>Desde</TableHead>
                  <TableHead>Fecha de Baja</TableHead>
                  <TableHead>Motivo</TableHead>
                  <TableHead>Documentos</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {historico.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="font-medium">{e.nombre}</TableCell>
                    <TableCell>{e.puesto ?? "—"}</TableCell>
                    <TableCell>{fecha(e.fecha_ingreso)}</TableCell>
                    <TableCell>{fecha(e.fecha_baja)}</TableCell>
                    <TableCell>{e.motivo_baja ? MOTIVO_BAJA_ETIQUETA[e.motivo_baja] : "—"}</TableCell>
                    <TableCell className="space-x-1 whitespace-nowrap">
                      <Button variant="outline" size="sm" disabled={!e.acuse_baja_path} onClick={() => descargar(e.acuse_baja_path, datos.ejemplo)}>
                        <Download className="mr-1 h-3.5 w-3.5" /> Acuse IMSS
                      </Button>
                      <Button variant="outline" size="sm" disabled={!e.carta_baja_path} onClick={() => descargar(e.carta_baja_path, datos.ejemplo)}>
                        <Download className="mr-1 h-3.5 w-3.5" /> Carta Firmada
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {!historico.length && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                      Sin bajas registradas.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>

      {vacacionesDe && (
        <VacacionesDialog
          empleado={vacacionesDe}
          vacaciones={vac.get(vacacionesDe.id)}
          movimientos={datos.movimientos.filter((m) => m.empleado_id === vacacionesDe.id)}
          opera={opera}
          puedeRegistrar={solicita}
          ejemplo={datos.ejemplo}
          nombres={datos.nombres}
          onClose={() => setVacacionesDe(null)}
        />
      )}
    </>
  );
}
