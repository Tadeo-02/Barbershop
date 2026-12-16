import { fireEvent, render, screen, within } from "@testing-library/react";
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
vi.mock("../../src/FRONT/views/lib/apiFetch.ts", () => ({
  apiFetch: apiFetchMock,
}));
vi.mock("react-hot-toast", () => ({ default: toastMock }));
vi.mock(
  "../../src/FRONT/views/pages/Barber/appointments/barberAppointments.module.css",
  () => ({ default: {} }),
);
vi.mock(
  "../../src/FRONT/views/components/shared/TimeSlotPicker",
  () => ({ default: () => null }),
);

import BarberAppointments from "../../src/FRONT/views/pages/Barber/appointments/barberAppointments";

const response = (data: unknown) => ({
  ok: true,
  status: 200,
  headers: { get: () => "application/json" },
  json: async () => ({ data }),
});

describe("Barber appointment contacts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthMock.mockReturnValue({
      user: { codUsuario: "BARBER-1", codSucursal: "BRANCH-1" },
      isAuthenticated: true,
    });
    apiFetchMock.mockResolvedValue(
      response([
        {
          codTurno: "TURN-1",
          codCliente: "CLIENT-1",
          codBarbero: "BARBER-1",
          fechaTurno: "2026-12-20T00:00:00.000Z",
          horaDesde: "10:00:00",
          horaHasta: "10:30:00",
          estado: "Programado",
          usuarios_turnos_codClienteTousuarios: {
            nombre: "Juan",
            apellido: "Pérez",
            telefono: "+541112345678",
            email: "juan@example.com",
          },
        },
        {
          codTurno: "TURN-2",
          codCliente: "CLIENT-2",
          codBarbero: "BARBER-1",
          fechaTurno: "2026-12-21T00:00:00.000Z",
          horaDesde: "11:00:00",
          horaHasta: "11:30:00",
          estado: "Cancelado",
          usuarios_turnos_codClienteTousuarios: {
            nombre: "Ana",
            apellido: "López",
            telefono: "+541198765432",
            email: "ana@example.com",
          },
        },
      ]),
    );
  });

  it("shows phone and email links only for scheduled appointments", async () => {
    render(
      <MemoryRouter>
        <BarberAppointments />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Juan Pérez")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "+541112345678" })).toHaveAttribute(
      "href",
      "tel:+541112345678",
    );
    expect(screen.getByRole("link", { name: "juan@example.com" })).toHaveAttribute(
      "href",
      "mailto:juan@example.com",
    );
    expect(screen.queryByRole("link", { name: "ana@example.com" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Modificar Turno" }));
    const updateDialog = screen.getByRole("dialog", {
      name: "Modificar Turno",
    });
    const appointmentCard = within(updateDialog).getByRole("region", {
      name: "Datos del turno",
    });
    const contactCard = within(updateDialog).getByRole("region", {
      name: "Contacto del cliente",
    });
    expect(within(appointmentCard).getByText(/Fecha:/)).toBeInTheDocument();
    expect(
      within(contactCard).getByText(
        "Contactar al cliente antes de modificar",
      ),
    ).toBeInTheDocument();
    expect(
      within(contactCard).getByRole("link", { name: "+541112345678" }),
    ).toHaveAttribute("href", "tel:+541112345678");
    expect(
      within(contactCard).getByRole("link", { name: "juan@example.com" }),
    ).toHaveAttribute("href", "mailto:juan@example.com");
  });
});
