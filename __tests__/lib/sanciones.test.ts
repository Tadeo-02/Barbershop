import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    turno: {
      count: vi.fn(),
      findMany: vi.fn(),
    },
  },
}));

vi.mock("../../src/BACK/base/Base", () => ({
  prisma: prismaMock,
  sanitizeInput: (value: string) => value,
}));

import {
  contarCancelacionesMismoDiaSemestre,
  contarInasistenciasSemestre,
  getSemestreActual,
} from "../../src/BACK/lib/sanciones";

describe("sanciones helpers", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-10T02:00:00.000Z"));
    vi.clearAllMocks();
  });

  it("calculates semester boundaries using Argentina's calendar date", () => {
    expect(getSemestreActual(new Date("2026-06-30T00:00:00.000Z"))).toEqual({
      desde: new Date("2026-01-01T00:00:00.000Z"),
      hasta: new Date("2026-06-30T00:00:00.000Z"),
    });
    expect(getSemestreActual(new Date("2026-07-01T00:00:00.000Z"))).toEqual({
      desde: new Date("2026-07-01T00:00:00.000Z"),
      hasta: new Date("2026-12-31T00:00:00.000Z"),
    });
  });

  it("counts no-shows in the current semester without querying a database", async () => {
    prismaMock.turno.count.mockResolvedValue(2);

    await expect(contarInasistenciasSemestre("CLIENT-1")).resolves.toBe(2);
    expect(prismaMock.turno.count).toHaveBeenCalledWith({
      where: {
        codCliente: "CLIENT-1",
        estado: "No asistido",
        fechaTurno: {
          gte: new Date("2026-01-01T00:00:00.000Z"),
          lte: new Date("2026-06-30T00:00:00.000Z"),
        },
      },
    });
  });

  it("counts only same-day cancellations by ISO calendar date", async () => {
    prismaMock.turno.findMany.mockResolvedValue([
      {
        fechaTurno: new Date("2026-03-09T00:00:00.000Z"),
        fechaCancelacion: new Date("2026-03-09T00:00:00.000Z"),
      },
      {
        fechaTurno: new Date("2026-03-08T00:00:00.000Z"),
        fechaCancelacion: new Date("2026-03-09T00:00:00.000Z"),
      },
      {
        fechaTurno: new Date("2026-03-07T00:00:00.000Z"),
        fechaCancelacion: null,
      },
    ]);

    await expect(
      contarCancelacionesMismoDiaSemestre("CLIENT-1"),
    ).resolves.toBe(1);
    expect(prismaMock.turno.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          codCliente: "CLIENT-1",
          estado: "Cancelado",
          canceladoPor: "cliente",
          fechaTurno: {
            gte: new Date("2026-01-01T00:00:00.000Z"),
            lte: new Date("2026-06-30T00:00:00.000Z"),
          },
        }),
      }),
    );
  });
});
