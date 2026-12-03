// CUU2.1-CUU2.4 - Logica de dominio de pedidos y carrito

export const ESTADOS = {
  PENDIENTE: "Pendiente",
  PAGADO: "Pagado",
  CANCELADO: "Cancelado",
  RETIRADO: "Retirado",
} as const;

export type EstadoPedido = (typeof ESTADOS)[keyof typeof ESTADOS];

export interface LineaPedidoCalculo {
  precioUnitario: number;
  cantidad: number;
}

// CUU2.1 paso 4 - convención de pedidos: igual que los turnos, se guarda el
// "reloj local de Argentina como si fuera UTC". Argentina es UTC-3 todo el año,
// por lo que se resta 3 horas al instante real y se toman los getters UTC para
// obtener la fecha y la hora locales. Así la fecha no se corre de día después
// de las 21:00 y el plazo de retiro de 7 días hábiles queda correcto.
export const ahoraArgentina = (
  ahora: Date = new Date(),
): { fecha: Date; hora: Date } => {
  const local = new Date(ahora.getTime() - 3 * 60 * 60 * 1000);

  const fecha = new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()),
  );

  const hh = String(local.getUTCHours()).padStart(2, "0");
  const mm = String(local.getUTCMinutes()).padStart(2, "0");
  const ss = String(local.getUTCSeconds()).padStart(2, "0");
  const hora = new Date(`1970-01-01T${hh}:${mm}:${ss}.000Z`);

  return { fecha, hora };
};

// CUU2.1 paso 3 / RN17 - subtotal por linea
export const calcularSubtotal = (
  precioUnitario: number,
  cantidad: number,
): number => precioUnitario * cantidad;

// CUU2.1 paso 3 / RN17 / RN25 - totales con y sin descuento de categoria
export const calcularTotales = (
  lineas: LineaPedidoCalculo[],
  descuentoProductoPct: number,
): { precioTotalSinDesc: number; precioTotalConDesc: number | null } => {
  const precioTotalSinDesc = lineas.reduce(
    (acc, linea) => acc + calcularSubtotal(linea.precioUnitario, linea.cantidad),
    0,
  );

  if (descuentoProductoPct <= 0) {
    return { precioTotalSinDesc, precioTotalConDesc: null };
  }

  const precioTotalConDesc =
    descuentoProductoPct >= 100
      ? 0
      : precioTotalSinDesc * (1 - descuentoProductoPct / 100);

  return { precioTotalSinDesc, precioTotalConDesc };
};

// CUU2.4 paso 3 / RN15 - solo pedidos Pendiente o Pagado pueden cancelarse
export const puedeCancelar = (estado: string): boolean =>
  estado === ESTADOS.PENDIENTE || estado === ESTADOS.PAGADO;

// CUU2.3 paso 2 / RN15 - solo pedidos Pagado pueden retirarse
export const puedeRetirar = (estado: string): boolean => estado === ESTADOS.PAGADO;

// CUR02 6.a / RN29 - plazo de retiro: 7 dias habiles (lunes a viernes)
// fechaPedido usa la convención Argentina-como-UTC (ver ahoraArgentina).
export const fechaLimiteRetiro = (fechaPedido: Date): Date => {
  const limite = new Date(
    Date.UTC(
      fechaPedido.getUTCFullYear(),
      fechaPedido.getUTCMonth(),
      fechaPedido.getUTCDate(),
    ),
  );
  let diasHabiles = 0;

  while (diasHabiles < 7) {
    limite.setUTCDate(limite.getUTCDate() + 1);
    const diaSemana = limite.getUTCDay();
    if (diaSemana !== 0 && diaSemana !== 6) {
      diasHabiles += 1;
    }
  }

  return limite;
};

// CUR02 6.a / RN29 - indica si el pedido excedio el plazo de retiro.
// "hoy" debe ser la fecha de Argentina (por ejemplo ahoraArgentina().fecha),
// no new Date() en UTC, para no correr un dia el vencimiento.
export const estaVencido = (fechaPedido: Date, hoy: Date): boolean => {
  const limite = fechaLimiteRetiro(fechaPedido);
  const hoyDia = new Date(
    Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate()),
  );
  return hoyDia.getTime() > limite.getTime();
};
