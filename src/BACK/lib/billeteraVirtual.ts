// Simulación de la billetera virtual (actor externo del análisis)
import { randomUUID } from "crypto";
import logger from "./logger";

const DELAY_MS = 350;

const delay = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

export interface SolicitarCobroInput {
  nroOrden: string;
  monto: number;
}

export interface SolicitarCobroResultado {
  aprobado: boolean;
  referencia: string;
}

export interface InformarCancelacionInput {
  nroOrden: string;
  monto: number;
}

// CUU2.2 paso 4 - la billetera virtual comunica si aprueba o rechaza el cobro
export const solicitarCobro = async ({
  nroOrden,
  monto,
}: SolicitarCobroInput): Promise<SolicitarCobroResultado> => {
  await delay(DELAY_MS);

  const rechazar = process.env.BILLETERA_MOCK_RECHAZAR === "true";
  const referencia = `${rechazar ? "RECHAZADO" : "BV"}-${randomUUID()}`;

  logger.info(
    { nroOrden, monto, aprobado: !rechazar, referencia },
    "Billetera virtual mock - solicitud de cobro",
  );

  return { aprobado: !rechazar, referencia };
};

// CUU2.4 CA 3.a - se usará al cancelar un pedido pagado con billetera virtual
export const informarCancelacion = async ({
  nroOrden,
  monto,
}: InformarCancelacionInput): Promise<void> => {
  await delay(DELAY_MS);
  logger.info(
    { nroOrden, monto },
    "Billetera virtual mock - cancelación informada",
  );
};
