import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  apiFetchMock,
  confirmationMessages,
  navigateMock,
  toastMock,
  useAuthMock,
} = vi.hoisted(() => ({
  apiFetchMock: vi.fn(),
  confirmationMessages: [] as string[],
  navigateMock: vi.fn(),
  toastMock: Object.assign(vi.fn(), {
    dismiss: vi.fn(),
    error: vi.fn(),
    loading: vi.fn(() => "loading-toast"),
    success: vi.fn(),
  }),
  useAuthMock: vi.fn(),
}));

vi.mock("../../src/FRONT/views/components/user/AuthContext", () => ({
  useAuth: useAuthMock,
}));
vi.mock("../../src/FRONT/views/lib/apiFetch.ts", () => ({
  apiFetch: apiFetchMock,
}));
vi.mock("react-hot-toast", () => ({ default: toastMock }));
vi.mock("react-router-dom", () => ({
  useNavigate: () => navigateMock,
}));
vi.mock(
  "../../src/FRONT/views/pages/Barber/appointments/barberAvailability.module.css",
  () => ({ default: new Proxy({}, { get: (_target, key) => String(key) }) }),
);
vi.mock("../../src/FRONT/views/components/Barber/AvailabilityForm", () => ({
  default: ({
    onSubmit,
    getConfirmMessage,
  }: {
    onSubmit: (values: {
      desdeFecha: string;
      desdeHora: string;
      hastaFecha: string;
      hastaHora: string;
      motivo: string;
    }) => Promise<void>;
    getConfirmMessage?: (values: {
      desdeFecha: string;
      desdeHora: string;
      hastaFecha: string;
      hastaHora: string;
      motivo: string;
    }) => Promise<string | null>;
  }) => (
    <button
      type="button"
      onClick={async () => {
        const values = {
          desdeFecha: "2027-01-10",
          desdeHora: "10:00",
          hastaFecha: "2027-01-10",
          hastaHora: "12:00",
          motivo: "Personal",
        };
        const message = getConfirmMessage
          ? await getConfirmMessage(values)
          : "Confirmar";
        if (message) {
          confirmationMessages.push(message);
          await onSubmit(values);
        }
      }}
    >
      Registrar
    </button>
  ),
}));

import BarberAvailability from "../../src/FRONT/views/pages/Barber/appointments/barberAvailability";

describe("Barber availability redirect", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    confirmationMessages.length = 0;
    useAuthMock.mockReturnValue({
      user: { codUsuario: "BARBER-1" },
      isAuthenticated: true,
    });
    apiFetchMock.mockImplementation(async (path: string) => {
      if (path === "/turnos/user/BARBER-1") {
        return {
          ok: true,
          json: async () => ({
            data: [
              {
                codTurno: "TURN-OUTSIDE",
                codBarbero: "BARBER-1",
                fechaTurno: "2027-01-11T00:00:00.000Z",
                horaDesde: "1970-01-01T10:00:00.000Z",
                horaHasta: "1970-01-01T10:30:00.000Z",
                estado: "Programado",
              },
            ],
          }),
        };
      }

      return {
        ok: true,
        headers: { get: () => "application/json" },
        json: async () => ({ success: true }),
      };
    });
  });

  it("navigates to My Availability after successful registration", async () => {
    render(<BarberAvailability />);

    fireEvent.click(screen.getByRole("button", { name: "Registrar" }));

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith("/Barber/myAvailability");
    });
    expect(confirmationMessages[0]).toContain("No hay turnos Programados");
    expect(confirmationMessages[0]).not.toContain("se cancelarán");
  });

  it("warns about cancellation only when a scheduled appointment overlaps", async () => {
    apiFetchMock.mockImplementation(async (path: string) => {
      if (path === "/turnos/user/BARBER-1") {
        return {
          ok: true,
          json: async () => ({
            data: [
              {
                codTurno: "TURN-1",
                codBarbero: "BARBER-1",
                fechaTurno: "2027-01-10T00:00:00.000Z",
                horaDesde: "1970-01-01T10:30:00.000Z",
                horaHasta: "1970-01-01T11:00:00.000Z",
                estado: "Programado",
              },
            ],
          }),
        };
      }

      return {
        ok: true,
        headers: { get: () => "application/json" },
        json: async () => ({ success: true }),
      };
    });

    render(<BarberAvailability />);
    fireEvent.click(screen.getByRole("button", { name: "Registrar" }));

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith("/Barber/myAvailability");
    });
    expect(confirmationMessages[0]).toContain(
      "se cancelarán sin penalizar a los clientes",
    );
  });
});
