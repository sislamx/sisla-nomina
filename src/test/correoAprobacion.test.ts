import { describe, expect, it } from "vitest";
import { correoAprobacion, escapar, ligaAprobacion } from "../../supabase/functions/_shared/correoAprobacion";

const ID = "11111111-0000-4000-8000-000000000500";

describe("correo de aprobación", () => {
  it("lleva totales y la liga a /aprobaciones/{id}", () => {
    const c = correoAprobacion({
      empresa: "Ejemplo <S.A.>",
      nomina: "Quincenal",
      periodoDesde: "2026-12-01",
      periodoHasta: "2026-12-15",
      version: 2,
      totales: { empleados: 5, percepciones: 46100, deducciones: 5410.35, neto: 40689.65 },
      appUrl: "https://nomina.example.invalid/",
      calculoId: ID,
    });
    expect(c.liga).toBe(`https://nomina.example.invalid/aprobaciones/${ID}`);
    expect(c.html).toContain(c.liga);
    expect(c.html).toContain("Ejemplo &lt;S.A.&gt;");
    expect(c.html).not.toContain("<S.A.>");
    expect(c.texto).toContain("Neto a pagar");
    expect(c.asunto).toContain("01/12/2026 al 15/12/2026");
  });

  it("rechaza ids que no son uuid", () => {
    expect(() => ligaAprobacion("https://x", "../../etc")).toThrow();
  });

  it("escapa HTML", () => {
    expect(escapar(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
});
