// Después de un despliegue, las piezas que se cargan bajo demanda (exceljs, jszip, pdf…) cambian de
// nombre y quien tenía la app abierta ya no las encuentra («Failed to fetch dynamically imported
// module»). Entonces se recarga la página UNA sola vez para tomar la versión nueva y, al volver, se
// avisa. Si vuelve a fallar después de recargar, se muestra el error normal (sin ciclos).

/** Marca en sessionStorage: cuándo se recargó y si ya se mostró el aviso. */
export const MARCA_RECARGA = "sisla:recarga-modulos";
/** Tras recargar, otro fallo dentro de este tiempo ya no recarga (es un error real, no una versión vieja). */
export const VENTANA_RECARGA_MS = 5 * 60 * 1000;
export const AVISO_RECARGA = "Se actualizó la app y se recargó la página. Vuelve a intentar.";

interface Marca {
  t: number;
  avisado: boolean;
}

type Almacen = Pick<Storage, "getItem" | "setItem">;

function leerMarca(almacen: Almacen): Marca | null {
  try {
    const m = JSON.parse(almacen.getItem(MARCA_RECARGA) ?? "null") as Marca | null;
    return m && typeof m.t === "number" ? m : null;
  } catch {
    return null;
  }
}

function escribirMarca(almacen: Almacen, m: Marca) {
  try {
    almacen.setItem(MARCA_RECARGA, JSON.stringify(m));
  } catch {
    // Sin sessionStorage (modo privado estricto): no se puede evitar el ciclo, así que no se recarga.
  }
}

/** ¿Es un error de carga de una pieza de la app (y no un error del código)? */
export function esErrorDeCarga(error: unknown) {
  const msg = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|ChunkLoadError|Loading chunk \S+ failed/i.test(
    msg,
  );
}

let recargando = false;
let recargarPagina = () => window.location.reload();

/**
 * Recarga la página si no se recargó hace poco por lo mismo. Devuelve true si se está recargando
 * (quien llamó no debe mostrar el error) y false si toca mostrar el error normal.
 */
export function recargarUnaVez(
  opciones: { almacen?: Almacen; recargar?: () => void; ahora?: number } = {},
) {
  if (recargando) return true;
  const almacen = opciones.almacen ?? window.sessionStorage;
  const ahora = opciones.ahora ?? Date.now();
  const marca = leerMarca(almacen);
  if (marca && ahora - marca.t < VENTANA_RECARGA_MS) return false;
  escribirMarca(almacen, { t: ahora, avisado: false });
  // Si no se pudo guardar la marca, no se recarga (evita un ciclo de recargas).
  if (!leerMarca(almacen)) return false;
  recargando = true;
  (opciones.recargar ?? recargarPagina)();
  return true;
}

/** Al abrir la app: true (una sola vez) si se acaba de recargar por una versión nueva. */
export function avisoTrasRecarga(almacen: Almacen = window.sessionStorage) {
  const marca = leerMarca(almacen);
  if (!marca || marca.avisado) return false;
  escribirMarca(almacen, { ...marca, avisado: true });
  return true;
}

/**
 * Para los import() dinámicos: si la pieza ya no existe por una versión nueva, recarga (y la promesa
 * se queda esperando mientras la página se recarga); si no, el error sigue como siempre.
 */
export async function cargarModulo<T>(importar: () => Promise<T>): Promise<T> {
  try {
    return await importar();
  } catch (e) {
    if (esErrorDeCarga(e) && recargarUnaVez()) return new Promise<T>(() => {});
    throw e;
  }
}

/** Escucha «vite:preloadError» (lo dispara Vite cuando falla una pieza) y las promesas sin atender. */
export function instalarRecargaModulos(w: Window = window) {
  w.addEventListener("vite:preloadError", (e) => {
    // Toda falla de carga de Vite cuenta. No se cancela el evento: el error sigue su camino y
    // cargarModulo() lo detiene mientras la página se recarga.
    void e;
    recargarUnaVez();
  });
  w.addEventListener("unhandledrejection", (e) => {
    if (esErrorDeCarga(e.reason) && recargarUnaVez()) e.preventDefault();
  });
}

/** Sólo para pruebas: olvida la recarga en curso y, si se da, cambia cómo se recarga la página. */
export function _reiniciarRecarga(recargar?: () => void) {
  recargando = false;
  recargarPagina = recargar ?? (() => window.location.reload());
}
