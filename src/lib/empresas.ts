// Espacio por empresa. Funciones puras para poder probarlas.

/** La elegida si el usuario tiene acceso; si sólo tiene una, esa (entra directo); si no, ninguna. */
export function empresaActual<T extends { id: string }>(empresas: T[], elegida: string): T | null {
  const e = empresas.find((x) => x.id === elegida);
  if (e) return e;
  return empresas.length === 1 ? empresas[0] : null;
}

/** «Cambiar Empresa» tiene sentido con más de una empresa. */
export const puedeCambiarEmpresa = (empresas: number) => empresas > 1;

/** Iniciales para el logo cuando la empresa no tiene uno: «Grupo Acme» → «GA». */
export function inicialesEmpresa(nombre: string) {
  const palabras = nombre
    .replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((p) => p && !/^(s|de|del|la|el|y|sa|cv|sc|rl|sapi|sas)$/i.test(p));
  if (!palabras.length) return "?";
  if (palabras.length === 1) return palabras[0].slice(0, 2).toUpperCase();
  return (palabras[0][0] + palabras[1][0]).toUpperCase();
}
