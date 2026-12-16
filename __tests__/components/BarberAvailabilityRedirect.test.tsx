import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { apiFetchMock, navigateMock, toastMock, useAuthMock } = vi.hoisted(() => ({
  apiFetchMock: vi.fn(),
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
  }: {
    onSubmit: (values: {
      desdeFecha: string;
      desdeHora: string;
      hastaFecha: string;
      hastaHora: string;
      motivo: string;
    }) => Promise<void>;
  }) => (
    <button
      type="button"
      onClick={() =>
        void onSubmit({
          desdeFecha: "2027-01-10",
          desdeHora: "10:00",
          hastaFecha: "2027-01-10",
          hastaHora: "12:00",
          motivo: "Personal",
        })
      }
    >
      Registrar
    </button>
  ),
}));

import BarberAvailability from "../../src/FRONT/views/pages/Barber/appointments/barberAvailability";

describe("Barber availability redirect", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthMock.mockReturnValue({
      user: { codUsuario: "BARBER-1" },
      isAuthenticated: true,
    });
    apiFetchMock.mockResolvedValue({
      ok: true,
      headers: { get: () => "application/json" },
      json: async () => ({ success: true }),
    });
  });

  it("navigates to My Availability after successful registration", async () => {
    render(<BarberAvailability />);

    fireEvent.click(screen.getByRole("button", { name: "Registrar" }));

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith("/Barber/myAvailability");
    });
  });
});
