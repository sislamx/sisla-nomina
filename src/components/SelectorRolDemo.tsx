import { MODO_DEMO, cambiarRolDemo, rolDemo } from "@/lib/demo";
import { ROL_ETIQUETA, type Rol } from "@/lib/nomina";

/** Sólo en modo de demostración: ver la app como cada rol. */
export function SelectorRolDemo() {
  if (!MODO_DEMO) return null;
  return (
    <label className="flex items-center gap-1.5 rounded-md border border-dashed px-2 py-1 text-xs">
      <span className="font-semibold text-amber-700 dark:text-amber-400">Demo</span>
      <select
        aria-label="Ver como"
        className="bg-transparent text-xs"
        value={rolDemo()}
        onChange={(e) => cambiarRolDemo(e.target.value as Rol)}
      >
        {(Object.keys(ROL_ETIQUETA) as Rol[]).map((r) => (
          <option key={r} value={r}>
            {ROL_ETIQUETA[r]}
          </option>
        ))}
      </select>
    </label>
  );
}
