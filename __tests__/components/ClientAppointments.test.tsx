import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiFetchMock, toastMock, useAuthMock } = vi.hoisted(() => {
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
vi.mock("../../src/FRONT/views/lib/apiFetch.ts", () => ({
  apiFetch: apiFetchMock,
}));
vi.mock("react-hot-toast", () => ({ default: toastMock }));
vi.mock(
  "../../src/FRONT/views/pages/Client/ClientAppointments.module.css",
  () => ({ default: {} }),
);

import ClientAppointments from "../../src/FRONT/views/pages/Client/ClientAppointments";

const appointment = (fechaTurno: string) => ({
  codTurno: "TURN-1",
  codBarbero: "BARBER-1",
  codCliente: "CLIENT-1",
  fechaTurno,
  horaDesde: "10:00:00",
  horaHasta: "10:30:00",
  estado: "Programado",
});

const response = (data: unknown) => ({
  ok: true,
  status: 200,
  headers: { get: () => "application/json" },
  json: async () => data,
});

describe("ClientAppointments cancellation notices", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthMock.mockReturnValue({
      user: { codUsuario: "CLIENT-1" },
      isAuthenticated: true,
    });
  });

  it("warns before canceling today's appointment and shows the returned downgrade", async () => {
    const hoy = new Date().toLocaleDateString("en-CA", {
      timeZone: "America/Argentina/Buenos_Aires",
    });
    apiFetchMock.mockImplementation(async (_url: string, options?: RequestInit) =>
      options?.method === "PUT"
        ? response({
            success: true,
            categoriaDescendida: {
              anterior: "Premium",
              nueva: "Medium",
              descCategoria: "Categoría intermedia",
            },
          })
        : response({ data: [appointment(hoy)] }),
    );

    render(
      <MemoryRouter>
        <ClientAppointments />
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
      expect(toastMock.success).toHaveBeenCalledWith(
        "Turno cancelado correctamente",
        expect.objectContaining({ duration: 2000 }),
      );
    });
    expect(toastMock).toHaveBeenCalledWith(
      "Fue bajado de categoría. Ahora le corresponde la siguiente categoría: Medium - Categoría intermedia.",
      { duration: 6000 },
    );
    confirmation.unmount();
  });

  it("does not show the same-day warning for a future appointment", async () => {
    const tomorrow = new Date(
      `${new Date().toLocaleDateString("en-CA", {
        timeZone: "America/Argentina/Buenos_Aires",
      })}T00:00:00.000Z`,
    );
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    apiFetchMock.mockResolvedValue(response({
      data: [appointment(tomorrow.toISOString().slice(0, 10))],
    }));

    render(
      <MemoryRouter>
        <ClientAppointments />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Cancelar Turno" }));

    const renderConfirmation = toastMock.mock.calls[0][0] as (toast: {
      id: string;
    }) => React.ReactElement;
    const confirmation = render(renderConfirmation({ id: "confirmation" }));
    expect(
      screen.queryByText(
        "Cancelar el turno el mismo día puede sancionarte con un descenso de categoría.",
      ),
    ).not.toBeInTheDocument();
    confirmation.unmount();
  });
});
