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

// CUR02 6.a / RN29 - indica si el pedido excedio el plazo de retiro
export const estaVencido = (fechaPedido: Date, hoy: Date): boolean => {
  const limite = fechaLimiteRetiro(fechaPedido);
  const hoyDia = new Date(
    Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate()),
  );
  return hoyDia.getTime() > limite.getTime();
};
