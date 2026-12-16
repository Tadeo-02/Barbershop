import { Prisma } from "@prisma/client";
import { prisma, DatabaseError, sanitizeInput } from "../base/Base";
import logger from "../lib/logger";
import { z } from "zod";
import { AvailabilitySchema } from "../Schemas/availabilitySchema";
import { assertEntityExists } from "../lib/entityChecks";
import { parseValidatedInput } from "../lib/zodHelpers";

const ensureValidRange = (fechaDesde: Date, fechaHasta: Date) => {
  if (fechaDesde >= fechaHasta) {
    throw new DatabaseError("La fecha/hora Desde debe ser anterior a Hasta");
  }
};

const ensureNotPast = (fechaHasta: Date) => {
  if (fechaHasta.getTime() < Date.now()) {
    throw new DatabaseError("La fecha/hora Hasta no puede estar en el pasado");
  }
};

const ensureNotFinished = (fechaHasta: Date, actionLabel: string) => {
  if (fechaHasta.getTime() < Date.now()) {
    throw new DatabaseError(`No se puede ${actionLabel} una ausencia finalizada`);
  }
};

const ensureNoOverlappingBloqueo = async (
  tx: Prisma.TransactionClient,
  codBarbero: string,
  fechaDesde: Date,
  fechaHasta: Date,
  excludeCodBloqueo?: string,
) => {
  const where: Prisma.bloqueos_barberoWhereInput = {
    codBarbero,
    fechaHoraDesde: { lte: fechaHasta },
    fechaHoraHasta: { gte: fechaDesde },
  };

  if (excludeCodBloqueo) {
    where.codBloqueo = { not: excludeCodBloqueo };
  }

  const existing = await tx.bloqueos_barbero.findFirst({ where });
  if (existing) {
    throw new DatabaseError(
      "Ya existe una ausencia en ese horario para ese barbero",
    );
  }
};

const toTimeString = (time: Date) => {
  const hours = time.getUTCHours().toString().padStart(2, "0");
  const minutes = time.getUTCMinutes().toString().padStart(2, "0");
  const seconds = time.getUTCSeconds().toString().padStart(2, "0");
  return `${hours}:${minutes}:${seconds}`;
};

const cancelOverlappingTurnos = async (
  tx: Prisma.TransactionClient,
  codBarbero: string,
  codBloqueo: string,
  fechaDesde: Date,
  fechaHasta: Date,
) => {
  const rangeStart = new Date(fechaDesde);
  rangeStart.setUTCHours(0, 0, 0, 0);
  const rangeEnd = new Date(fechaHasta);
  rangeEnd.setUTCHours(23, 59, 59, 999);

  const turnos = await tx.turno.findMany({
    where: {
      codBarbero,
      estado: "Programado",
      fechaTurno: {
        gte: rangeStart,
        lte: rangeEnd,
      },
    },
    select: {
      codTurno: true,
      fechaTurno: true,
      horaDesde: true,
      horaHasta: true,
      usuarios_turnos_codClienteTousuarios: {
        select: {
          nombre: true,
          apellido: true,
          telefono: true,
          email: true,
        },
      },
    },
  });

  const overlappingTurnos = turnos.filter((turno) => {
    const datePart = turno.fechaTurno.toISOString().split("T")[0];
    const start = new Date(`${datePart}T${toTimeString(turno.horaDesde)}.000Z`);
    const end = new Date(`${datePart}T${toTimeString(turno.horaHasta)}.000Z`);
    return start < fechaHasta && end > fechaDesde;
  });

  if (overlappingTurnos.length === 0) return [];

  const canceledAt = new Date();
  await tx.turno.updateMany({
    where: {
      codTurno: {
        in: overlappingTurnos.map((turno) => turno.codTurno),
      },
    },
    data: {
      estado: "Cancelado",
      fechaCancelacion: canceledAt,
      canceladoPor: `ausencia:${codBloqueo}`,
    },
  });

  return overlappingTurnos;
};

//  backend functions for Categories
export const store = async (
  codBarbero: string,
  fechaHoraDesde: string,
  fechaHoraHasta: string,
  motivo: string,
) => {
  try {
    // sanitize inputs
    const sanitizedData = {
      codBarbero: sanitizeInput(codBarbero),
      fechaHoraDesde: sanitizeInput(fechaHoraDesde),
      fechaHoraHasta: sanitizeInput(fechaHoraHasta),
      motivo: sanitizeInput(motivo),
    };

    // validate with zod
    const validatedData = parseValidatedInput(
      AvailabilitySchema.omit({ codBloqueo: true }),
      sanitizedData,
    );

    logger.info("Creating barber unavailability");

    // convert strings to DateTime objects for Prisma (forze UTC to avoid shift schedule)
    const fechaDesde = new Date(
      validatedData.fechaHoraDesde.replace(" ", "T") + ".000Z",
    );
    const fechaHasta = new Date(
      validatedData.fechaHoraHasta.replace(" ", "T") + ".000Z",
    );

    ensureValidRange(fechaDesde, fechaHasta);
    ensureNotPast(fechaHasta);

    const bloqueo = await prisma.$transaction(async (tx) => {
      await ensureNoOverlappingBloqueo(
        tx,
        validatedData.codBarbero,
        fechaDesde,
        fechaHasta,
      );

      const createdBloqueo = await tx.bloqueos_barbero.create({
        data: {
          codBarbero: validatedData.codBarbero,
          fechaHoraDesde: fechaDesde,
          fechaHoraHasta: fechaHasta,
          motivo: validatedData.motivo,
        },
      });

      const turnosCancelados = await cancelOverlappingTurnos(
        tx,
        validatedData.codBarbero,
        createdBloqueo.codBloqueo,
        fechaDesde,
        fechaHasta,
      );

      return { ...createdBloqueo, turnosCancelados };
    });

    logger.info("Barber unavailability created successfully");
    return bloqueo;
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : "Unknown error" },
      "Error creating barber unavailability",
    );

    //   validation errors
    if (error instanceof DatabaseError) {
      throw error;
    }

    if (error instanceof z.ZodError) {
      const firstError = error.issues[0];
      throw new DatabaseError(firstError.message);
    }

    //  errors of DB
    if (error && typeof error === "object" && "code" in error) {
      const prismaError = error as { code: string; message: string };

      if (prismaError.code === "P2002") {
        throw new DatabaseError("Ya existe una ausencia en ese horario");
      }
    }

    throw new DatabaseError("Error interno del servidor");
  }
};

export const findAll = async () => {
  try {
    logger.info("Fetching all unavailabilities");

    const unavailabilities = await prisma.bloqueos_barbero.findMany({
      orderBy: { fechaHoraDesde: "asc" },
    });

    logger.info({ count: unavailabilities.length }, "Retrieved unavailabilities");
    return unavailabilities;
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : "Unknown error" },
      "Error fetching unavailabilities",
    );
    throw new DatabaseError("Error al obtener lista de ausencias");
  }
};

export const findById = async (codBloqueo: string) => {
  try {
    // sanitize and validate ID
    const sanitizedCodBloqueo = sanitizeInput(codBloqueo);

    const bloqueo = await prisma.bloqueos_barbero.findUnique({
      where: { codBloqueo: sanitizedCodBloqueo },
    });

    return bloqueo;
  } catch (error) {
    if (error instanceof DatabaseError) {
      throw error;
    }

    logger.error(
      { error: error instanceof Error ? error.message : "Unknown error" },
      "Error finding unavailability",
    );
    throw new DatabaseError("Error al buscar ausencia");
  }
};

export const update = async (
  codBloqueo: string,
  codBarbero: string,
  fechaHoraDesde: string,
  fechaHoraHasta: string,
  motivo: string,
) => {
  try {
    // sanitize data
    const sanitizedData = {
      codBloqueo: sanitizeInput(codBloqueo),
      codBarbero: sanitizeInput(codBarbero),
      fechaHoraDesde: sanitizeInput(fechaHoraDesde),
      fechaHoraHasta: sanitizeInput(fechaHoraHasta),
      motivo: sanitizeInput(motivo),
    };

    // validate (except codBloqueo)
    const validatedData = parseValidatedInput(
      AvailabilitySchema.omit({ codBloqueo: true }),
      {
        codBarbero: sanitizedData.codBarbero,
        fechaHoraDesde: sanitizedData.fechaHoraDesde,
        fechaHoraHasta: sanitizedData.fechaHoraHasta,
        motivo: sanitizedData.motivo,
      },
    );

    // convert strings to DateTime objects for Prisma (forze UTC to avoid shift schedule)
    const fechaDesde = new Date(
      validatedData.fechaHoraDesde.replace(" ", "T") + ".000Z",
    );
    const fechaHasta = new Date(
      validatedData.fechaHoraHasta.replace(" ", "T") + ".000Z",
    );

    ensureValidRange(fechaDesde, fechaHasta);
    ensureNotPast(fechaHasta);

    const updatedBloqueo = await prisma.$transaction(async (tx) => {
      const existingBloqueo = await tx.bloqueos_barbero.findUnique({
        where: { codBloqueo: sanitizedData.codBloqueo },
      });

      assertEntityExists(existingBloqueo, "Ausencia");

      ensureNotFinished(existingBloqueo.fechaHoraHasta, "modificar");

      await ensureNoOverlappingBloqueo(
        tx,
        validatedData.codBarbero,
        fechaDesde,
        fechaHasta,
        sanitizedData.codBloqueo,
      );

      const updated = await tx.bloqueos_barbero.update({
        where: { codBloqueo: sanitizedData.codBloqueo },
        data: {
          codBarbero: validatedData.codBarbero,
          fechaHoraDesde: fechaDesde,
          fechaHoraHasta: fechaHasta,
          motivo: validatedData.motivo,
        },
      });

      const turnosCancelados = await cancelOverlappingTurnos(
        tx,
        validatedData.codBarbero,
        sanitizedData.codBloqueo,
        fechaDesde,
        fechaHasta,
      );

      return { ...updated, turnosCancelados };
    });

    logger.info("Ausencia updated successfully");
    return updatedBloqueo;
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : "Unknown error" },
      "Error updating ausencia",
    );

    // handle validation errors
    if (error instanceof z.ZodError) {
      const firstError = error.issues[0];
      throw new DatabaseError(firstError.message);
    }
    // handle DB errors
    if (error && typeof error === "object" && "code" in error) {
      const prismaError = error as { code: string };

      if (prismaError.code === "P2002") {
        throw new DatabaseError("Ya existe una ausencia con ese código");
      }

      if (prismaError.code === "P2025") {
        throw new DatabaseError("Ausencia no encontrada");
      }
    }

    if (error instanceof DatabaseError) {
      throw error;
    }

    throw new DatabaseError("Error al actualizar ausencia");
  }
};

export const destroy = async (codBloqueo: string) => {
  try {
    // sanitize and validate
    const sanitizedCodBloqueo = sanitizeInput(codBloqueo);

    // verify that the block exists
    const existingBloqueo = await prisma.bloqueos_barbero.findUnique({
      where: { codBloqueo: sanitizedCodBloqueo },
    });

    assertEntityExists(existingBloqueo, "Ausencia");

    ensureNotFinished(existingBloqueo.fechaHoraHasta, "eliminar");

    // eliminate block
    const deletedBloqueo = await prisma.bloqueos_barbero.delete({
      where: { codBloqueo: sanitizedCodBloqueo },
    });

    logger.info("Ausencia deleted successfully");
    return deletedBloqueo;
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : "Unknown error" },
      "Error deleting ausencia",
    );

    // handle DB errors
    if (error && typeof error === "object" && "code" in error) {
      const prismaError = error as { code: string };

      if (prismaError.code === "P2025") {
        throw new DatabaseError("Ausencia no encontrada");
      }

      if (prismaError.code === "P2003") {
        throw new DatabaseError(
          "No se puede eliminar: la ausencia está siendo utilizada",
        );
      }
    }

    if (error instanceof DatabaseError) {
      throw error;
    }

    throw new DatabaseError("Error al eliminar ausencia");
  }
};
