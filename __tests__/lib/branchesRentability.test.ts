import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  sucursales: { findMany: vi.fn() },
  turno: { findMany: vi.fn() },
  pedido: { findMany: vi.fn() },
  usuarios: { findMany: vi.fn() },
}));

vi.mock("../../src/BACK/base/Base", () => ({
  prisma: prismaMock,
  DatabaseError: class DatabaseError extends Error {},
  sanitizeInput: (v: string) => v,
}));

vi.mock("../../src/BACK/lib/logger", () => ({
  default: { info: vi.fn(), error: vi.fn() },
}));

import { getRevenueByBranch } from "../../src/BACK/Admin/branches/Branches";

describe("getRevenueByBranch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("suma turnos cobrados y pedidos pagado/retirado por sucursal; excluye pendientes/cancelados", async () => {
    prismaMock.sucursales.findMany.mockResolvedValue([
      { codSucursal: "S1", nombre: "Centro" },
      { codSucursal: "S2", nombre: "Norte" },
    ]);
    prismaMock.turno.findMany.mockResolvedValue([
      { precioTurno: 1000, codBarbero: "B1" },
      { precioTurno: 500, codBarbero: "B2" },
    ]);
    prismaMock.pedido.findMany.mockResolvedValue([
      { codSucursal: "S1", precioTotalConDesc: 300, precioTotalSinDesc: 400 },
      { codSucursal: "S2", precioTotalConDesc: null, precioTotalSinDesc: 200 },
      { codSucursal: "S2", precioTotalConDesc: 150, precioTotalSinDesc: 180 },
    ]);
    prismaMock.usuarios.findMany.mockResolvedValue([
      { codUsuario: "B1", codSucursal: "S1" },
      { codUsuario: "B2", codSucursal: "S1" },
    ]);

    const res = await getRevenueByBranch(11, 2026);

    expect(prismaMock.sucursales.findMany).toHaveBeenCalledWith({
      where: { activo: 1 },
      select: { codSucursal: true, nombre: true },
      orderBy: { codSucursal: "asc" },
    });
    expect(prismaMock.turno.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          estado: "Cobrado",
          precioTurno: { not: null },
        }),
      }),
    );
    expect(prismaMock.pedido.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          estadoPedido: { in: ["Pagado", "Retirado"] },
          codSucursal: { not: null },
        }),
      }),
    );

    expect(res).toEqual([
      {
        codSucursal: "S1",
        nombre: "Centro",
        ingresosTurnos: 1500,
        ingresosPedidos: 300,
        totalRevenue: 1800,
      },
      {
        codSucursal: "S2",
        nombre: "Norte",
        ingresosTurnos: 0,
        ingresosPedidos: 350,
        totalRevenue: 350,
      },
    ]);
  });
});
