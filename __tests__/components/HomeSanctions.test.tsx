import { render, screen } from "@testing-library/react";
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
          cancelacionesMismoDia: 2,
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
    expect(
      screen.getByText("Semestre: 01/01/2026 - 30/06/2026"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Inasistencias: 0 de 3 (llegar a 3 te deja en categoría Vetado)",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Cancelaciones el mismo día: 2 de 3 (llegar a 3 te baja de categoría)",
      ),
    ).toBeInTheDocument();
  });
});
