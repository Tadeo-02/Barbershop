import { beforeEach, describe, expect, it, vi } from "vitest";

const { prismaMock, billAppointmentMock, revokeRefreshTokensMock } = vi.hoisted(
  () => ({
    prismaMock: {
      turno: {
        findMany: vi.fn(),
        create: vi.fn(),
      },
      usuarios: {
        findMany: vi.fn(),
      },
      bloqueos_barbero: {
        findMany: vi.fn(),
        findFirst: vi.fn(),
      },
    },
    billAppointmentMock: vi.fn(),
    revokeRefreshTokensMock: vi.fn(),
  }),
);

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
  findByAvailableDate,
  findByBarberId,
  store,
} from "../../src/BACK/Appointments/Appointments";

const barberAbsence = {
  codBarbero: "BARBER-1",
  fechaHoraDesde: new Date("2027-01-10T10:15:00.000Z"),
  fechaHoraHasta: new Date("2027-01-10T10:45:00.000Z"),
};

describe("appointment and absence overlap", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.turno.findMany.mockResolvedValue([]);
    prismaMock.usuarios.findMany.mockResolvedValue([
      { codUsuario: "BARBER-1" },
    ]);
    prismaMock.bloqueos_barbero.findMany.mockResolvedValue([barberAbsence]);
  });

  it("hides barber slots that partially overlap an absence", async () => {
    const slots = await findByBarberId("BARBER-1", "2027-01-10");

    expect(slots.map((slot) => slot.hora)).not.toContain("10:00");
    expect(slots.map((slot) => slot.hora)).not.toContain("10:30");
    expect(slots.map((slot) => slot.hora)).toContain("09:30");
    expect(slots.map((slot) => slot.hora)).toContain("11:00");
  });

  it("hides branch slots when the barber's appointment would overlap an absence", async () => {
    const slots = await findByAvailableDate("2027-01-10", "BRANCH-1");

    expect(slots.map((slot) => slot.hora)).not.toContain("10:00");
    expect(slots.map((slot) => slot.hora)).not.toContain("10:30");
    expect(slots.map((slot) => slot.hora)).toContain("11:00");
  });

  it("rejects creating a turn whose interval overlaps a barber absence", async () => {
    prismaMock.bloqueos_barbero.findFirst.mockResolvedValue(barberAbsence);

    await expect(
      store(
        "CLIENT-1",
        "BARBER-1",
        "2027-01-10",
        "10:00",
        "10:30",
        "Programado",
      ),
    ).rejects.toThrow(
      "El barbero no está disponible en ese horario por una ausencia",
    );

    expect(prismaMock.turno.create).not.toHaveBeenCalled();
  });
});
