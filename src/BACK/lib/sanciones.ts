import { prisma, sanitizeInput } from "../base/Base";
import { ahoraArgentina } from "./pedidos";

export const MAX_INASISTENCIAS_SEMESTRE = 3;
export const MAX_CANCELACIONES_MISMO_DIA_SEMESTRE = 3;

export const getSemestreActual = (
  hoy: Date,
): { desde: Date; hasta: Date } => {
  const year = hoy.getUTCFullYear();
  const esPrimerSemestre = hoy.getUTCMonth() < 6;
  const ultimoDia = esPrimerSemestre ? 30 : 31;

  return {
    desde: new Date(Date.UTC(year, esPrimerSemestre ? 0 : 6, 1)),
    hasta: new Date(Date.UTC(year, esPrimerSemestre ? 5 : 11, ultimoDia)),
  };
};

export const contarInasistenciasSemestre = async (
  codCliente: string,
): Promise<number> => {
  const { fecha: hoy } = ahoraArgentina();
  const { desde, hasta } = getSemestreActual(hoy);

  return prisma.turno.count({
    where: {
      codCliente: sanitizeInput(codCliente),
      estado: "No asistido",
      fechaTurno: { gte: desde, lte: hasta },
    },
  });
};

export const contarCancelacionesMismoDiaSemestre = async (
  codCliente: string,
): Promise<number> => {
  const { fecha: hoy } = ahoraArgentina();
  const { desde, hasta } = getSemestreActual(hoy);
  const turnosCancelados = await prisma.turno.findMany({
    where: {
      codCliente: sanitizeInput(codCliente),
      estado: "Cancelado",
      canceladoPor: "cliente",
      fechaTurno: { gte: desde, lte: hasta },
      fechaCancelacion: { not: null },
    },
    select: {
      fechaTurno: true,
      fechaCancelacion: true,
    },
  });

  return turnosCancelados.filter(
    (turno) =>
      turno.fechaCancelacion !== null &&
      turno.fechaTurno.toISOString().slice(0, 10) ===
        turno.fechaCancelacion.toISOString().slice(0, 10),
  ).length;
};
