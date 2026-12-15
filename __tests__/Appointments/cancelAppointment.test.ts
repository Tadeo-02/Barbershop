import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, transactionMock, billAppointmentMock, revokeRefreshTokensMock } = vi.hoisted(() => ({
  prismaMock: {
    turno: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
    },
    categoria_vigente: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    categoria: {
      findFirst: vi.fn(),
    },
    $transaction: vi.fn(),
  },
  transactionMock: {
    turno: {
      count: vi.fn(),
      update: vi.fn(),
    },
    categoria_vigente: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    categoria: {
      findFirst: vi.fn(),
    },
  },
  billAppointmentMock: vi.fn(),
  revokeRefreshTokensMock: vi.fn(),
}));

vi.mock("../../src/BACK/base/Base", () => ({
  prisma: prismaMock,
  DatabaseError: class DatabaseError extends Error {},
  sanitizeInput: (value: string) => value,
}));
vi.mock("../../src/BACK/users/Users", () => ({
  revokeRefreshTokens: revokeRefreshTokensMock,
}));
vi.mock("../../src/BACK/billing/Billing", () => ({
  billAppointment: billAppointmentMock,
}));
vi.mock("../../src/BACK/lib/logger", () => ({
  default: { debug: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

import {
  cancelAppointment,
  checkoutAppointment,
  markAsNoShow,
} from "../../src/BACK/Appointments/Appointments";

const appointmentDate = new Date("2026-03-09T00:00:00.000Z");
const clientActor = { codUsuario: "CLIENT-1", rol: "client" as const };

const sameDayCancellations = (total: number) =>
  Array.from({ length: total }, () => ({
    fechaTurno: appointmentDate,
    fechaCancelacion: appointmentDate,
  }));

describe("cancelAppointment", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // 22:00 in Argentina on March 9; UTC is already March 10.
    vi.setSystemTime(new Date("2026-03-10T01:00:00.000Z"));
    vi.clearAllMocks();
    prismaMock.turno.findUnique.mockResolvedValue({
      codTurno: "TURN-1",
      codCliente: "CLIENT-1",
      fechaTurno: appointmentDate,
      estado: "Programado",
    });
    prismaMock.turno.update.mockImplementation(
      async ({ data }: { data: { fechaCancelacion: Date; estado: string } }) =>
        ({
          codTurno: "TURN-1",
          codCliente: "CLIENT-1",
          fechaTurno: appointmentDate,
          fechaCancelacion: data.fechaCancelacion,
          estado: data.estado,
        }),
    );
    prismaMock.turno.findMany.mockResolvedValue(sameDayCancellations(3));
    prismaMock.categoria_vigente.findFirst.mockResolvedValue({
      categorias: { nombreCategoria: "Premium" },
    });
    prismaMock.categoria.findFirst.mockResolvedValue({
      codCategoria: "CAT-MEDIUM",
      descCategoria: "Categoría Medium",
    });
    prismaMock.categoria_vigente.create.mockResolvedValue({});
    billAppointmentMock.mockResolvedValue(null);
  });

  it("penalizes the client's third same-day cancellation and stores Argentina's date", async () => {
    const result = await cancelAppointment("TURN-1", clientActor);

    expect(prismaMock.turno.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          fechaCancelacion: new Date("2026-03-09T00:00:00.000Z"),
          canceladoPor: "cliente",
          estado: "Cancelado",
        },
      }),
    );
    expect(prismaMock.turno.findMany).toHaveBeenCalled();
    expect(prismaMock.categoria_vigente.create).toHaveBeenCalled();
    expect(result.categoriaDescendida).toEqual({
      anterior: "Premium",
      nueva: "Medium",
      descCategoria: "Categoría Medium",
    });
  });

  it("does not penalize when a barber cancels a same-day appointment", async () => {
    const result = await cancelAppointment("TURN-1", {
      codUsuario: "BARBER-1",
      rol: "barber",
    });

    expect(prismaMock.turno.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ canceladoPor: "barbero" }),
      }),
    );
    expect(prismaMock.turno.findMany).not.toHaveBeenCalled();
    expect(prismaMock.categoria_vigente.create).not.toHaveBeenCalled();
    expect(result.categoriaDescendida).toBeNull();
  });

  it("does not penalize a client for canceling an appointment from another day", async () => {
    const previousDay = new Date("2026-03-08T00:00:00.000Z");
    prismaMock.turno.findUnique.mockResolvedValue({
      codTurno: "TURN-1",
      codCliente: "CLIENT-1",
      fechaTurno: previousDay,
      estado: "Programado",
    });
    prismaMock.turno.update.mockImplementationOnce(
      async ({ data }: { data: { fechaCancelacion: Date; estado: string } }) =>
        ({
          codTurno: "TURN-1",
          codCliente: "CLIENT-1",
          fechaTurno: previousDay,
          fechaCancelacion: data.fechaCancelacion,
          estado: data.estado,
        }),
    );

    const result = await cancelAppointment("TURN-1", clientActor);

    expect(prismaMock.turno.findMany).not.toHaveBeenCalled();
    expect(prismaMock.categoria_vigente.create).not.toHaveBeenCalled();
    expect(result.categoriaDescendida).toBeNull();
  });

  it("does not apply an extra downgrade before the next group of three", async () => {
    prismaMock.turno.findMany.mockResolvedValue(sameDayCancellations(4));

    const result = await cancelAppointment("TURN-1", clientActor);

    expect(prismaMock.categoria_vigente.create).not.toHaveBeenCalled();
    expect(result.categoriaDescendida).toBeNull();
  });

  it.each([
    {
      count: 6,
      categories: ["Medium", "Inicial"],
      expectedLatest: "Inicial",
    },
    {
      count: 9,
      categories: ["Medium", "Inicial", "Vetado"],
      expectedLatest: "Vetado",
    },
  ])(
    "keeps the cancellation count cumulative at $count cancellations",
    async ({ count, categories, expectedLatest }) => {
      const currentCategories = ["Premium", "Medium", "Inicial"];
      categories.forEach((_newCategory, index) => {
        prismaMock.categoria_vigente.findFirst.mockResolvedValueOnce({
          categorias: { nombreCategoria: currentCategories[index] },
        });
      });
      prismaMock.categoria.findFirst.mockImplementation(
        async ({ where }: { where: { nombreCategoria: string } }) => ({
          codCategoria: `CAT-${where.nombreCategoria}`,
          descCategoria: where.nombreCategoria,
        }),
      );
      for (let cancellationCount = 1; cancellationCount <= count; cancellationCount += 1) {
        prismaMock.turno.findMany.mockResolvedValueOnce(
          sameDayCancellations(cancellationCount),
        );
      }

      let result: Awaited<ReturnType<typeof cancelAppointment>> | undefined;
      for (let cancellationCount = 1; cancellationCount <= count; cancellationCount += 1) {
        result = await cancelAppointment("TURN-1", clientActor);
      }

      expect(prismaMock.categoria_vigente.create).toHaveBeenCalledTimes(
        categories.length,
      );
      expect(
        prismaMock.categoria_vigente.create.mock.calls.map(
          ([args]) => args.data.codCategoria,
        ),
      ).toEqual(categories.map((nombreCategoria) => `CAT-${nombreCategoria}`));
      expect(result?.categoriaDescendida?.nueva).toBe(expectedLatest);
      if (expectedLatest === "Vetado") {
        expect(revokeRefreshTokensMock).toHaveBeenCalledWith("CLIENT-1");
      }
    },
  );

  it("uses the semester no-show helper and still vetoes at the third absence", async () => {
    prismaMock.turno.findUnique.mockResolvedValue({
      codTurno: "TURN-1",
      codCliente: "CLIENT-1",
      fechaTurno: new Date("2026-03-10T00:00:00.000Z"),
      horaHasta: new Date("1970-01-01T00:00:00.000Z"),
      estado: "Programado",
    });
    prismaMock.turno.update.mockResolvedValue({
      codTurno: "TURN-1",
      codCliente: "CLIENT-1",
      estado: "No asistido",
    });
    prismaMock.turno.count.mockResolvedValue(3);
    prismaMock.categoria.findFirst.mockResolvedValue({
      codCategoria: "CAT-VETADO",
    });

    await markAsNoShow("TURN-1");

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
    expect(prismaMock.categoria_vigente.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ codCategoria: "CAT-VETADO" }),
      }),
    );
    expect(revokeRefreshTokensMock).toHaveBeenCalledWith("CLIENT-1");
  });

  it("promotes an Inicial client after 365 days and the tenth paid cut", async () => {
    vi.setSystemTime(new Date("2026-12-14T12:00:00.000Z"));
    prismaMock.turno.findFirst.mockResolvedValue({
      codTurno: "TURN-1",
      codCliente: "CLIENT-1",
      fechaTurno: new Date("2026-12-14T00:00:00.000Z"),
      horaDesde: new Date("1970-01-01T10:00:00.000Z"),
    });
    prismaMock.$transaction.mockImplementation(
      (callback: (tx: typeof transactionMock) => Promise<unknown>) =>
        callback(transactionMock),
    );
    transactionMock.categoria_vigente.findFirst.mockResolvedValue({
      ultimaFechaInicio: new Date("2025-12-14T00:00:00.000Z"),
      categorias: {
        nombreCategoria: "Inicial",
        descuentoCorte: 0,
      },
    });
    transactionMock.turno.count
      .mockResolvedValueOnce(9)
      .mockResolvedValueOnce(10);
    transactionMock.turno.update.mockResolvedValue({
      codTurno: "TURN-1",
      estado: "Cobrado",
    });
    transactionMock.categoria.findFirst.mockResolvedValue({
      codCategoria: "CAT-MEDIUM",
    });
    transactionMock.categoria_vigente.create.mockResolvedValue({});

    await checkoutAppointment("TURN-1", "CUT-1", 100);

    expect(transactionMock.categoria_vigente.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ codCategoria: "CAT-MEDIUM" }),
      }),
    );
  });

  it("does not promote with fewer than ten paid cuts", async () => {
    vi.setSystemTime(new Date("2026-12-14T12:00:00.000Z"));
    prismaMock.turno.findFirst.mockResolvedValue({
      codTurno: "TURN-1",
      codCliente: "CLIENT-1",
      fechaTurno: new Date("2026-12-14T00:00:00.000Z"),
      horaDesde: new Date("1970-01-01T10:00:00.000Z"),
    });
    prismaMock.$transaction.mockImplementation(
      (callback: (tx: typeof transactionMock) => Promise<unknown>) =>
        callback(transactionMock),
    );
    transactionMock.categoria_vigente.findFirst.mockResolvedValue({
      ultimaFechaInicio: new Date("2025-12-14T00:00:00.000Z"),
      categorias: {
        nombreCategoria: "Inicial",
        descuentoCorte: 0,
      },
    });
    transactionMock.turno.count
      .mockResolvedValueOnce(8)
      .mockResolvedValueOnce(9);
    transactionMock.turno.update.mockResolvedValue({
      codTurno: "TURN-1",
      estado: "Cobrado",
    });

    await checkoutAppointment("TURN-1", "CUT-1", 100);

    expect(transactionMock.categoria_vigente.create).not.toHaveBeenCalled();
  });

  it("does not promote before the full 365 days have elapsed", async () => {
    vi.setSystemTime(new Date("2026-12-14T12:00:00.000Z"));
    prismaMock.turno.findFirst.mockResolvedValue({
      codTurno: "TURN-1",
      codCliente: "CLIENT-1",
      fechaTurno: new Date("2026-12-14T00:00:00.000Z"),
      horaDesde: new Date("1970-01-01T10:00:00.000Z"),
    });
    prismaMock.$transaction.mockImplementation(
      (callback: (tx: typeof transactionMock) => Promise<unknown>) =>
        callback(transactionMock),
    );
    transactionMock.categoria_vigente.findFirst.mockResolvedValue({
      ultimaFechaInicio: new Date("2025-12-15T00:00:00.000Z"),
      categorias: {
        nombreCategoria: "Inicial",
        descuentoCorte: 0,
      },
    });
    transactionMock.turno.count
      .mockResolvedValueOnce(9)
      .mockResolvedValueOnce(10);
    transactionMock.turno.update.mockResolvedValue({
      codTurno: "TURN-1",
      estado: "Cobrado",
    });

    await checkoutAppointment("TURN-1", "CUT-1", 100);

    expect(transactionMock.categoria_vigente.create).not.toHaveBeenCalled();
  });
});
