import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiFetchMock, useAuthMock } = vi.hoisted(() => ({
  apiFetchMock: vi.fn(),
  useAuthMock: vi.fn(),
}));

vi.mock("../../src/FRONT/views/components/user/AuthContext", () => ({
  useAuth: useAuthMock,
}));
vi.mock("../../src/FRONT/views/lib/apiFetch", () => ({
  apiFetch: apiFetchMock,
}));
vi.mock(
  "../../src/FRONT/views/pages/Barber/appointments/barberAppointments.module.css",
  () => ({ default: new Proxy({}, { get: (_target, key) => String(key) }) }),
);
vi.mock(
  "../../src/FRONT/views/pages/Barber/appointments/barberAvailability.module.css",
  () => ({ default: new Proxy({}, { get: (_target, key) => String(key) }) }),
);

import MyAvailability from "../../src/FRONT/views/pages/Barber/appointments/myAvailability";

const response = (data: unknown) => ({
  ok: true,
  json: async () => ({ data }),
});

describe("My availability canceled appointments", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthMock.mockReturnValue({
      user: { codUsuario: "BARBER-1" },
      isAuthenticated: true,
    });
    apiFetchMock.mockImplementation(async (path: string) => {
      if (path === "/availability") {
        return response([
          {
            codBloqueo: "ABSENCE-1",
            codBarbero: "BARBER-1",
            fechaHoraDesde: "2027-01-10T09:00:00.000Z",
            fechaHoraHasta: "2027-01-10T12:00:00.000Z",
            motivo: "Personal",
          },
          {
            codBloqueo: "ABSENCE-2",
            codBarbero: "BARBER-1",
            fechaHoraDesde: "2027-01-11T09:00:00.000Z",
            fechaHoraHasta: "2027-01-11T12:00:00.000Z",
            motivo: "Otro motivo",
          },
        ]);
      }

      return response([
        {
          codTurno: "TURN-1",
          codBarbero: "BARBER-1",
          fechaTurno: "2027-01-10T00:00:00.000Z",
          horaDesde: "1970-01-01T10:00:00.000Z",
          horaHasta: "1970-01-01T10:30:00.000Z",
          estado: "Cancelado",
          canceladoPor: "ausencia",
          usuarios_turnos_codClienteTousuarios: {
            nombre: "Cliente",
            apellido: "Uno",
            telefono: "+541100000001",
            email: "uno@example.com",
          },
        },
        {
          codTurno: "TURN-2",
          codBarbero: "BARBER-1",
          fechaTurno: "2027-01-11T00:00:00.000Z",
          horaDesde: "1970-01-01T11:00:00.000Z",
          horaHasta: "1970-01-01T11:30:00.000Z",
          estado: "Cancelado",
          canceladoPor: "ausencia:ABSENCE-2",
          usuarios_turnos_codClienteTousuarios: {
            nombre: "Cliente",
            apellido: "Dos",
          },
        },
        {
          codTurno: "TURN-3",
          codBarbero: "BARBER-1",
          fechaTurno: "2027-01-12T00:00:00.000Z",
          horaDesde: "1970-01-01T10:00:00.000Z",
          horaHasta: "1970-01-01T10:30:00.000Z",
          estado: "Cancelado",
          canceladoPor: "ausencia",
          usuarios_turnos_codClienteTousuarios: {
            nombre: "Cliente",
            apellido: "Tres",
          },
        },
      ]);
    });
  });

  it("shows only the cancellations linked to the selected absence", async () => {
    render(<MyAvailability />);

    const buttons = await screen.findAllByRole("button", {
      name: "Turnos cancelados",
    });
    fireEvent.click(buttons[1]);

    expect(await screen.findByText("Cliente Uno")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "+541100000001" }),
    ).toHaveAttribute("href", "tel:+541100000001");
    expect(screen.queryByText("Cliente Dos")).toBeNull();
    expect(screen.queryByText("Cliente Tres")).toBeNull();
  });

  it("orders absence cards from newest to oldest", async () => {
    render(<MyAvailability />);

    await screen.findAllByRole("button", { name: "Cancelar ausencia" });
    const cards = screen.getAllByRole("listitem");
    expect(cards[0]).toHaveTextContent("11/01/2027");
    expect(cards[1]).toHaveTextContent("10/01/2027");
  });
});
