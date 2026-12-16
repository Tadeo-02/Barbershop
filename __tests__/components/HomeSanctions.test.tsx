import React from "react";
import { render, screen } from "@testing-library/react";
import { fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiFetchMock, useAuthMock, toastMock } = vi.hoisted(() => {
  const toast = vi.fn();
  return {
    apiFetchMock: vi.fn(),
    useAuthMock: vi.fn(),
    toastMock: Object.assign(toast, {
      dismiss: vi.fn(),
      error: vi.fn(),
      loading: vi.fn(() => "loading-toast"),
      success: vi.fn(),
    }),
  };
});

vi.mock("../../src/FRONT/views/components/user/AuthContext", () => ({
  useAuth: useAuthMock,
}));
vi.mock("../../src/FRONT/views/lib/apiFetch", () => ({
  apiFetch: apiFetchMock,
}));
vi.mock("../../src/FRONT/views/components/shared/appointments", () => ({
  getTurnoDateTime: () => new Date(Date.now() + 60 * 60 * 1000),
}));
vi.mock("react-hot-toast", () => ({ default: toastMock }));
vi.mock(
  "../../src/FRONT/views/pages/Client/home.module.css",
  () => ({ default: {} }),
);

import Home from "../../src/FRONT/views/pages/Client/Home";

const response = (data: unknown) => ({
  ok: true,
  json: async () => ({ success: true, data }),
});

describe("Client Home semester sanctions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthMock.mockReturnValue({
      user: { codUsuario: "CLIENT-1", nombre: "Juan" },
    });
    apiFetchMock.mockImplementation(async (url: string) => {
      if (url.startsWith("/turnos/user/")) return response([]);
      if (url === "/pedidos/mis-pedidos") return response([]);
      return response({
        loyaltyProgress: null,
        sanciones: {
          semestreDesde: "2026-01-01",
          semestreHasta: "2026-06-30",
          inasistencias: 0,
          maxInasistencias: 3,
          cancelacionesMismoDia: 4,
          maxCancelaciones: 3,
        },
      });
    });
  });

  it("renders semester dates and counts, including zero values", async () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText("Tus inasistencias y cancelaciones del semestre"),
    ).toBeInTheDocument();
    expect(screen.getByText("01/01/2026 - 30/06/2026")).toBeInTheDocument();
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === "P" &&
          element.textContent?.replace(/\s+/g, " ").trim() === "0 / 3",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === "P" &&
          element.textContent?.replace(/\s+/g, " ").trim() ===
            "Al llegar a 3, pasarás a categoría Vetado.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === "P" &&
          element.textContent?.replace(/\s+/g, " ").trim() ===
            "4 registradas",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === "P" &&
          element.textContent?.replace(/\s+/g, " ").trim() ===
            "Próximo descenso al llegar a 6.",
      ),
    ).toBeInTheDocument();
  });

  it("shows discount progress consistent with the completed cut count", async () => {
    apiFetchMock.mockImplementation(async (url: string) => {
      if (url.startsWith("/turnos/user/")) return response([]);
      if (url === "/pedidos/mis-pedidos") return response([]);
      return response({
        loyaltyProgress: {
          currentCategory: "Medium",
          currentDiscount: 40,
          turnsUntilNextDiscount: 3,
          discountProgress: 0,
          discountTurnsRequired: 3,
          discountTurnsCompleted: 0,
        },
        sanciones: null,
      });
    });

    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    expect(await screen.findByText("0 de 3")).toBeInTheDocument();
    expect(screen.getByText("Para tu próximo 40% de descuento")).toBeInTheDocument();
    expect(screen.getByText("0% completado")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", {
        name: "Progreso hacia el próximo descuento",
      }),
    ).toHaveAttribute("aria-valuenow", "0");
  });

  it("shows the next appointment date, time, barber, and branch address", async () => {
    apiFetchMock.mockImplementation(async (url: string) => {
      if (url.startsWith("/turnos/user/")) {
        return response([
          {
            codTurno: "TURN-1",
            fechaTurno: "2026-12-20T00:00:00.000Z",
            horaDesde: "1970-01-01T10:00:00.000Z",
            horaHasta: "1970-01-01T10:30:00.000Z",
            estado: "Programado",
            usuarios_turnos_codBarberoTousuarios: {
              codUsuario: "BARBER-1",
              nombre: "Ana",
              apellido: "Gómez",
              sucursales: {
                codSucursal: "BRANCH-1",
                nombre: "Centro",
                calle: "Belgrano",
                altura: 123,
              },
            },
          },
        ]);
      }
      if (url === "/pedidos/mis-pedidos") return response([]);
      return response({ loyaltyProgress: null, sanciones: null });
    });

    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    expect(await screen.findByText("20/12/2026")).toBeInTheDocument();
    expect(screen.getByText("10:00 - 10:30")).toBeInTheDocument();
    expect(screen.getByText("Ana Gómez")).toBeInTheDocument();
    expect(screen.getByText("Belgrano, 123")).toBeInTheDocument();
  });

  it("warns before canceling today's next appointment and shows the downgrade toast", async () => {
    const hoy = new Date().toLocaleDateString("en-CA", {
      timeZone: "America/Argentina/Buenos_Aires",
    });
    apiFetchMock.mockImplementation(async (url: string) => {
      if (url === "/turnos/user/CLIENT-1") {
        return response([
          {
            codTurno: "TURN-1",
            fechaTurno: hoy,
            horaDesde: "10:00:00",
            horaHasta: "10:30:00",
            estado: "Programado",
          },
        ]);
      }
      if (url === "/pedidos/mis-pedidos") return response([]);
      if (url === "/turnos/TURN-1/cancel") {
        return {
          ok: true,
          json: async () => ({
            success: true,
            categoriaDescendida: { nueva: "Medium" },
          }),
        };
      }
      return response({ sanciones: null, loyaltyProgress: null });
    });

    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Cancelar Turno" }));
    const renderConfirmation = toastMock.mock.calls[0][0] as (toast: {
      id: string;
    }) => React.ReactElement;
    const confirmation = render(renderConfirmation({ id: "confirmation" }));
    expect(
      screen.getByText(
        "Cancelar el turno el mismo día puede sancionarte con un descenso de categoría.",
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancelar", exact: true }));

    await waitFor(() => {
      expect(toastMock).toHaveBeenCalledWith(
        "Fue bajado de categoría. Ahora le corresponde la siguiente categoría: Medium.",
        { duration: 6000 },
      );
    });
    confirmation.unmount();
  });
});
