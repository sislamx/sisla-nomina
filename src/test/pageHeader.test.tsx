import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { PageHeader, TipVacio, type Tip } from "@/components/PageHeader";

const TIP: Tip = { texto: "Explicación de la página.", pasos: ["Primer paso.", "Segundo paso.", "Tercer paso."] };

const recuadro = () => screen.queryByRole("dialog", { name: "Cómo funciona" });

describe("PageHeader", () => {
  it("muestra el título con el nivel pedido, lo de junto y las acciones", () => {
    render(
      <PageHeader titulo="Por Cobrar" nivel={1} tip={TIP} junto={<span>PRUEBA</span>}>
        <button type="button">Registrar Pago</button>
      </PageHeader>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Por Cobrar" })).toBeInTheDocument();
    expect(screen.getByText("PRUEBA")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Registrar Pago" })).toBeInTheDocument();
    // El texto de ayuda ya no está a la vista: sólo en el ícono.
    expect(screen.queryByText("Explicación de la página.")).not.toBeInTheDocument();
  });

  it("sin tip no muestra el ícono; por defecto el título es h2", () => {
    render(<PageHeader titulo="Bandeja" />);
    expect(screen.getByRole("heading", { level: 2, name: "Bandeja" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cómo funciona" })).not.toBeInTheDocument();
  });

  it("se abre al picar el ícono y muestra los pasos numerados; otro clic lo cierra", async () => {
    render(<PageHeader titulo="Bandeja" tip={TIP} />);
    const icono = screen.getByRole("button", { name: "Cómo funciona" });
    fireEvent.click(icono);
    const r = await screen.findByRole("dialog", { name: "Cómo funciona" });
    expect(within(r).getByText("Explicación de la página.")).toBeInTheDocument();
    const lista = r.querySelector("ol");
    expect(lista).not.toBeNull();
    const pasos = within(lista as HTMLElement).getAllByRole("listitem");
    expect(pasos.map((p) => p.textContent)).toEqual(["Primer paso.", "Segundo paso.", "Tercer paso."]);
    fireEvent.click(icono);
    await waitFor(() => expect(recuadro()).not.toBeInTheDocument());
  });

  it("con teclado: Enter lo abre y lo cierra, Espacio lo abre y Esc lo cierra", async () => {
    render(<PageHeader titulo="Bandeja" tip={TIP} />);
    const icono = screen.getByRole("button", { name: "Cómo funciona" });
    icono.focus();
    expect(icono).toHaveFocus();
    fireEvent.keyDown(icono, { key: "Enter" });
    expect(await screen.findByRole("dialog", { name: "Cómo funciona" })).toBeInTheDocument();
    expect(icono).toHaveFocus();
    fireEvent.keyDown(icono, { key: "Enter" });
    await waitFor(() => expect(recuadro()).not.toBeInTheDocument());

    fireEvent.keyDown(icono, { key: " " });
    expect(await screen.findByRole("dialog", { name: "Cómo funciona" })).toBeInTheDocument();
    fireEvent.keyDown(icono, { key: "Escape" });
    await waitFor(() => expect(recuadro()).not.toBeInTheDocument());
  });

  it("se abre al pasar el mouse", async () => {
    render(<PageHeader titulo="Bandeja" tip={TIP} />);
    fireEvent.mouseEnter(screen.getByRole("button", { name: "Cómo funciona" }));
    expect(await screen.findByRole("dialog", { name: "Cómo funciona" })).toBeInTheDocument();
  });
});

describe("TipVacio", () => {
  it("muestra el título y los pasos numerados", () => {
    render(<TipVacio tip={TIP} />);
    const nota = screen.getByRole("note", { name: "Cómo funciona" });
    expect(within(nota).getByText("Cómo funciona")).toBeInTheDocument();
    expect(within(nota).getByText("Explicación de la página.")).toBeInTheDocument();
    const pasos = within(nota).getAllByRole("listitem");
    expect(pasos).toHaveLength(3);
    expect(pasos[0]).toHaveTextContent("1");
    expect(pasos[0]).toHaveTextContent("Primer paso.");
    expect(pasos[2]).toHaveTextContent("3");
    expect(pasos[2]).toHaveTextContent("Tercer paso.");
  });

  it("acepta otro título", () => {
    render(<TipVacio tip={{ pasos: ["Uno."] }} titulo="Para Empezar" />);
    expect(screen.getByRole("note", { name: "Para Empezar" })).toBeInTheDocument();
  });
});
