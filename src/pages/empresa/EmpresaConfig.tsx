import { Lock } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { AvisoEjemplo } from "@/components/AvisoEjemplo";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDatos } from "@/hooks/useDatos";
import { useEmpresa } from "@/hooks/useEmpresa";
import { usePermisos } from "@/hooks/usePermisos";
import { PERIODICIDAD_ETIQUETA } from "@/lib/nomina";
import { TIP_EMPRESA } from "@/lib/tips";

function Dato({ t, v }: { t: string; v: string | null | undefined }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{t}</dt>
      <dd className="text-sm">{v || "—"}</dd>
    </div>
  );
}

const SiNo = ({ v }: { v: boolean }) => <span className={v ? "font-medium" : "text-muted-foreground"}>{v ? "Sí" : "No"}</span>;

/**
 * Configuración de la empresa (sólo personal de SISLA). La edita un socio; admin y nominista la consultan.
 * Nunca se guardan ni muestran CIEC, e.firma, CSD ni accesos a portales.
 * TODO(etapa 2): formularios de edición para el socio sobre nom_empresas, nom_registros_patronales,
 * nom_nominas y nom_empresa_usuarios.
 */
export default function EmpresaConfig() {
  const { empresa } = useEmpresa();
  const datos = useDatos();
  const { socio } = usePermisos();
  if (!empresa) return null;
  return (
    <>
      <PageHeader titulo="Empresa" nivel={1} tip={TIP_EMPRESA} />
      {datos.ejemplo && <AvisoEjemplo />}
      {!socio && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Lock className="h-4 w-4" aria-hidden /> Sólo lectura: la configuración la edita un socio.
        </p>
      )}
      <Tabs defaultValue="datos">
        <TabsList className="flex-wrap">
          <TabsTrigger value="datos">Datos</TabsTrigger>
          <TabsTrigger value="registros">Registros Patronales</TabsTrigger>
          <TabsTrigger value="nominas">Nóminas</TabsTrigger>
          <TabsTrigger value="usuarios">Usuarios</TabsTrigger>
          <TabsTrigger value="correos">Correos</TabsTrigger>
        </TabsList>
        <TabsContent value="datos">
          <dl className="grid gap-4 rounded-lg border bg-card p-5 sm:grid-cols-2">
            <Dato t="Razón Social" v={empresa.razon_social} />
            <Dato t="Nombre Corto" v={empresa.nombre_corto} />
            <Dato t="RFC" v={empresa.rfc} />
            <Dato t="Domicilio ante el IMSS" v={empresa.domicilio_imss} />
            <Dato t="Contacto del Buzón IMSS" v={[empresa.buzon_imss_contacto, empresa.buzon_imss_correo].filter(Boolean).join(" · ")} />
            <Dato t="Zona de Salario Mínimo" v={empresa.zona_salario_minimo === "frontera_norte" ? "Zona Libre de la Frontera Norte" : "General"} />
          </dl>
        </TabsContent>
        <TabsContent value="registros">
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Registro Patronal</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Prima de Riesgo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {datos.registros.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono">{r.registro_patronal}</TableCell>
                    <TableCell>{r.estado}</TableCell>
                    <TableCell className="text-right font-mono">{r.prima_riesgo != null ? `${r.prima_riesgo.toFixed(5)} %` : "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
        <TabsContent value="nominas">
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nómina</TableHead>
                  <TableHead>Periodicidad</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Encargado SISLA</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {datos.nominas.map((n) => (
                  <TableRow key={n.id}>
                    <TableCell className="font-medium">{n.nombre}</TableCell>
                    <TableCell>{PERIODICIDAD_ETIQUETA[n.periodicidad]}</TableCell>
                    <TableCell>{n.tipo === "sueldos" ? "Sueldos y Salarios" : "Asimilados"}</TableCell>
                    <TableCell>{n.encargado ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
        <TabsContent value="usuarios">
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Correo</TableHead>
                  <TableHead className="text-center">Puede Solicitar</TableHead>
                  <TableHead className="text-center">Puede Aprobar</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {datos.usuarios.map((u) => (
                  <TableRow key={u.user_id}>
                    <TableCell className="font-medium">{u.nombre}</TableCell>
                    <TableCell>{u.correo}</TableCell>
                    <TableCell className="text-center">
                      <SiNo v={u.puede_solicitar} />
                    </TableCell>
                    <TableCell className="text-center">
                      <SiNo v={u.puede_aprobar} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Los clientes entran con el mismo correo que usan en SISLA Facturación. No hay registro público: SISLA da de alta cada usuario.
          </p>
        </TabsContent>
        <TabsContent value="correos">
          <div className="space-y-2 rounded-lg border bg-card p-5 text-sm">
            <p className="font-medium">Aviso de cálculo por aprobar</p>
            <p className="text-muted-foreground">Llega a quienes pueden aprobar en esta empresa, con los totales y la liga para aprobar dentro del portal.</p>
            <ul className="list-inside list-disc">
              {datos.usuarios
                .filter((u) => u.puede_aprobar && u.activo)
                .map((u) => (
                  <li key={u.user_id}>
                    {u.nombre} · {u.correo}
                  </li>
                ))}
            </ul>
          </div>
        </TabsContent>
      </Tabs>
    </>
  );
}
