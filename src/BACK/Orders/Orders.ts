// CUU2.1 Seleccionar productos / CUU2.2 Cobrar pedido - backend Orders
import { prisma, DatabaseError, sanitizeInput } from "../base/Base";
import logger from "../lib/logger";
import { parseValidatedInput } from "../lib/zodHelpers";
import {
  CobroPedidoInputSchema,
  OrderResumenInputSchema,
  type CobroPedidoInput,
} from "../Schemas/ordersSchema";
import { findByIdWithCategory } from "../users/Users";
import {
  ahoraArgentina,
  calcularSubtotal,
  calcularTotales,
  ESTADOS,
  estaVencido,
  generarNroOrden,
  puedeCancelar,
  puedeRetirar,
} from "../lib/pedidos";
import {
  confirmarCobro,
  informarCancelacion,
  solicitarCobro,
} from "../lib/billeteraVirtual";

// CUU2.4 - actor que solicita la cancelación del pedido
export type CancelarPedidoActor = {
  tipo: "client" | "barber" | "system";
  codUsuario?: string;
};

type LineaInput = { codProducto: string; cantidad: number };

// CUU2.1 CA 1.a (CUR02) - mensaje de sin stock nombrando los productos afectados
const buildSinStockMessage = (nombres: string[]): string => {
  if (nombres.length === 1) {
    return `Lo sentimos, nos quedamos sin stock de «${nombres[0]}». Volvé a intentarlo más tarde.`;
  }
  const listado = nombres.map((nombre) => `«${nombre}»`).join(", ");
  return `Lo sentimos, nos quedamos sin stock de: ${listado}. Volvé a intentarlo más tarde.`;
};

const normalizeLineas = (lineas: LineaInput[]): LineaInput[] => {
  const map = new Map<string, number>();
  for (const linea of lineas) {
    const codProducto = sanitizeInput(linea.codProducto);
    const cantidad = Number(linea.cantidad);
    map.set(codProducto, (map.get(codProducto) || 0) + cantidad);
  }
  return Array.from(map.entries()).map(([codProducto, cantidad]) => ({
    codProducto,
    cantidad,
  }));
};

// CUU2.1 paso 3 / DD 3.S - obtener mostrarCompra sin persistir
export const resumen = async (codCliente: string, lineas: LineaInput[]) => {
  const sanitizedCodCliente = sanitizeInput(codCliente);
  const validated = parseValidatedInput(OrderResumenInputSchema, { lineas });
  const normalized = normalizeLineas(validated.lineas);

  // CUU2.1 CA 3.a / RN23 - obtener categoría vigente del cliente (Vetado sí puede comprar)
  const usuario = await findByIdWithCategory(sanitizedCodCliente);
  const descuentoProductoPct = usuario.categoriaActual?.descuentoProducto ?? 0;

  const codProductos = normalized.map((l) => l.codProducto);
  const productos = await prisma.producto.findMany({
    where: { codProducto: { in: codProductos } },
  });
  const byId = new Map(productos.map((p) => [p.codProducto, p]));

  const mostrarLineas = normalized.map((linea) => {
    const producto = byId.get(linea.codProducto);
    if (!producto) {
      throw new DatabaseError("Producto no encontrado");
    }
    // CUU2.1 CA 1.a (CUR02) - si no hay stock disponible
    if (producto.stockProducto < linea.cantidad) {
      throw new DatabaseError("No hay productos disponibles", "NO_STOCK");
    }
    const subtotal = calcularSubtotal(producto.precioProducto, linea.cantidad);
    return {
      codProducto: producto.codProducto,
      nombreProducto: producto.nombreProducto,
      descProducto: producto.descProducto,
      precioProducto: producto.precioProducto,
      cantidadProd: linea.cantidad,
      subtotal,
      // Soporte administrativo - imagen de producto
      imagenProducto: producto.imagenProducto ?? null,
    };
  });

  // CUU2.1 paso 3 / RN17 / RN25 - totales con y sin descuento
  const totales = calcularTotales(
    mostrarLineas.map((l) => ({ precioUnitario: l.precioProducto, cantidad: l.cantidadProd })),
    descuentoProductoPct,
  );

  return {
    lineas: mostrarLineas,
    precioTotalSinDesc: totales.precioTotalSinDesc,
    precioTotalConDesc: totales.precioTotalConDesc,
    // CUU2.1 CA 3.a - categoría vigente y porcentaje de descuento en productos
    nombreCategoria: usuario.categoriaActual?.nombreCategoria ?? null,
    descuentoProducto: descuentoProductoPct,
  };
};

// CUU2.1 paso 4 - confirmar compra
export const confirmarCompra = async (codCliente: string, lineas: LineaInput[]) => {
  const sanitizedCodCliente = sanitizeInput(codCliente);
  const validated = parseValidatedInput(OrderResumenInputSchema, { lineas });
  const normalized = normalizeLineas(validated.lineas);

  // CUU2.1 CA 3.a / RN23 - categoría vigente para descuento
  const usuario = await findByIdWithCategory(sanitizedCodCliente);
  const descuentoProductoPct = usuario.categoriaActual?.descuentoProducto ?? 0;

  try {
    const pedido = await prisma.$transaction(async (tx) => {
      const codProductos = normalized.map((l) => l.codProducto);
      const productos = await tx.producto.findMany({
        where: { codProducto: { in: codProductos } },
      });
      const byId = new Map(productos.map((p) => [p.codProducto, p]));

      const lineasData: Array<{
        codProducto: string;
        cantidadProd: number;
        precioUnitario: number;
        subtotal: number;
      }> = [];
      const faltantes: string[] = [];

      for (const linea of normalized) {
        const producto = byId.get(linea.codProducto);
        if (!producto) {
          throw new DatabaseError("Producto no encontrado");
        }
        // CUU2.1 CA 1.a (CUR02) - validar stock y recordar los productos faltantes
        if (producto.stockProducto < linea.cantidad) {
          faltantes.push(producto.nombreProducto);
          continue;
        }
        const subtotal = calcularSubtotal(producto.precioProducto, linea.cantidad);
        lineasData.push({
          codProducto: producto.codProducto,
          cantidadProd: linea.cantidad,
          precioUnitario: producto.precioProducto,
          subtotal,
        });
      }

      // CUU2.1 CA 1.a (CUR02) - el error 409 nombra todos los productos sin stock
      if (faltantes.length > 0) {
        throw new DatabaseError(buildSinStockMessage(faltantes), "NO_STOCK");
      }

      const totales = calcularTotales(
        lineasData.map((l) => ({ precioUnitario: l.precioUnitario, cantidad: l.cantidadProd })),
        descuentoProductoPct,
      );

      // CUU2.1 paso 4 - fecha y hora en horario de Argentina (convención de turnos)
      const { fecha: fechaPedido, hora: horaPedido } = ahoraArgentina();

      // RN7 - nroOrden codifica el pedido
      let nroOrden: string | null = null;
      for (let intento = 0; intento < 5; intento += 1) {
        const candidato = generarNroOrden();
        const existente = await tx.pedido.findUnique({
          where: { nroOrden: candidato },
          select: { nroOrden: true },
        });
        if (!existente) {
          nroOrden = candidato;
          break;
        }
      }

      if (!nroOrden) {
        throw new DatabaseError("Error al confirmar la compra");
      }

      // CUU2.1 paso 4 - crear pedido Pendiente con totales
      const created = await tx.pedido.create({
        data: {
          nroOrden,
          fechaPedido,
          horaPedido,
          estadoPedido: ESTADOS.PENDIENTE,
          precioTotalSinDesc: totales.precioTotalSinDesc,
          precioTotalConDesc: totales.precioTotalConDesc,
          codCliente: sanitizedCodCliente,
        },
      });

      // CUU2.1 paso 4 - crear líneas guardando precioUnitario y subtotal
      await tx.lineaPedido.createMany({
        data: lineasData.map((l) => ({
          nroOrden: created.nroOrden,
          codProducto: l.codProducto,
          cantidadProd: l.cantidadProd,
          precioUnitario: l.precioUnitario,
          subtotal: l.subtotal,
        })),
      });

      // CUU2.1 paso 4 / CA 1.a - descontar stock de forma atómica (sin condición de carrera)
      for (const l of lineasData) {
        const actualizacionStock = await tx.producto.updateMany({
          where: {
            codProducto: l.codProducto,
            stockProducto: { gte: l.cantidadProd },
          },
          data: { stockProducto: { decrement: l.cantidadProd } },
        });

        // CUU2.1 CA 1.a (CUR02) - otro pedido tomó el stock entre la validación y el descuento
        if (actualizacionStock.count !== 1) {
          const nombreProducto = byId.get(l.codProducto)?.nombreProducto;
          throw new DatabaseError(
            nombreProducto
              ? buildSinStockMessage([nombreProducto])
              : "No hay productos disponibles",
            "NO_STOCK",
          );
        }
      }

      return created;
    });

    logger.info({ nroOrden: pedido.nroOrden }, "Pedido created (CUU2.1)");
    return { nroOrden: pedido.nroOrden };
  } catch (error) {
    if (error instanceof DatabaseError) throw error;
    logger.error(
      { error: error instanceof Error ? error.message : "Unknown error" },
      "Error confirming pedido",
    );
    throw new DatabaseError("Error al confirmar la compra");
  }
};

// CUU2.2 / CUU2.4 paso 2 - obtener detalle del pedido para checkout y consulta
export const obtenerPedido = async (nroOrden: string, codCliente: string) => {
  const sanitizedNroOrden = sanitizeInput(nroOrden);
  const sanitizedCodCliente = sanitizeInput(codCliente);

  try {
    const pedido = await prisma.pedido.findUnique({
      where: { nroOrden: sanitizedNroOrden },
      include: {
        lineasPedido: {
          include: { producto: true },
        },
        sucursales: true,
      },
    });

    if (!pedido) {
      throw new DatabaseError("Pedido no encontrado", "NOT_FOUND");
    }

    // CUU2.2 / CUU2.4 - el pedido debe pertenecer al cliente autenticado
    if (pedido.codCliente !== sanitizedCodCliente) {
      throw new DatabaseError("Acceso denegado", "FORBIDDEN");
    }

    return {
      nroOrden: pedido.nroOrden,
      fechaPedido: pedido.fechaPedido,
      horaPedido: pedido.horaPedido,
      estadoPedido: pedido.estadoPedido,
      metodoPago: pedido.metodoPago,
      precioTotalSinDesc: pedido.precioTotalSinDesc,
      precioTotalConDesc: pedido.precioTotalConDesc,
      codSucursal: pedido.codSucursal,
      nombreEncargado: pedido.nombreEncargado,
      apellidoEncargado: pedido.apellidoEncargado,
      telefonoEncargado: pedido.telefonoEncargado,
      // CUU2.4 paso 2 - sucursal de retiro elegida (o null si aún no se eligió)
      sucursal: pedido.sucursales
        ? {
            codSucursal: pedido.sucursales.codSucursal,
            calle: pedido.sucursales.calle,
            altura: pedido.sucursales.altura,
          }
        : null,
      lineas: pedido.lineasPedido.map((linea) => ({
        codProducto: linea.codProducto,
        nombreProducto: linea.producto.nombreProducto,
        descProducto: linea.producto.descProducto,
        cantidadProd: linea.cantidadProd,
        precioUnitario: linea.precioUnitario,
        // CUU2.4 paso 2 - precio mostrado al cliente
        precioProducto: linea.precioUnitario,
        subtotal: linea.subtotal,
      })),
    };
  } catch (error) {
    if (error instanceof DatabaseError) throw error;
    logger.error(
      { error: error instanceof Error ? error.message : "Unknown error" },
      "Error fetching pedido",
    );
    throw new DatabaseError("Error al obtener el pedido");
  }
};

// CUU2.3 CA 1.c.1 - obtener el pedido validando que pertenezca a la sucursal del barbero
export const obtenerPedidoDeSucursal = async (
  nroOrden: string,
  codSucursalBarbero: string | null,
) => {
  const sanitizedNroOrden = sanitizeInput(nroOrden);
  const sanitizedCodSucursal = sanitizeInput(codSucursalBarbero ?? "");

  // CUU2.3 - el barbero debe tener una sucursal asignada
  if (!sanitizedCodSucursal) {
    throw new DatabaseError(
      "El barbero no tiene una sucursal asignada",
      "BRANCH_REQUIRED",
    );
  }

  const pedido = await prisma.pedido.findUnique({
    where: { nroOrden: sanitizedNroOrden },
    include: {
      usuarios: true,
      sucursales: true,
      lineasPedido: {
        include: { producto: true },
      },
    },
  });

  // CUU2.3 CA 1.c.1 - no revelar si el pedido existe en otra sucursal
  if (
    !pedido ||
    pedido.codSucursal === null ||
    pedido.codSucursal !== sanitizedCodSucursal
  ) {
    throw new DatabaseError(
      "Nro. de orden no coincide con ningún pedido",
      "NOT_FOUND",
    );
  }

  return pedido;
};

// CUU2.3 paso 1 / DD 1.S - mostrarPedido para el retiro
export const obtenerPedidoRetiro = async (
  nroOrden: string,
  codSucursalBarbero: string | null,
) => {
  const pedido = await obtenerPedidoDeSucursal(nroOrden, codSucursalBarbero);

  // CUR02 6.b - un pedido cancelado no se muestra
  if (pedido.estadoPedido === ESTADOS.CANCELADO) {
    throw new DatabaseError("El pedido está cancelado", "ORDER_CANCELLED");
  }

  return {
    nroOrden: pedido.nroOrden,
    estadoPedido: pedido.estadoPedido,
    fechaPedido: pedido.fechaPedido,
    horaPedido: pedido.horaPedido,
    precioTotalSinDesc: pedido.precioTotalSinDesc,
    precioTotalConDesc: pedido.precioTotalConDesc,
    metodoPago: pedido.metodoPago,
    cliente: {
      dni: pedido.usuarios.dni,
      nombre: pedido.usuarios.nombre,
      apellido: pedido.usuarios.apellido,
    },
    encargado: {
      nombreEncargado: pedido.nombreEncargado,
      apellidoEncargado: pedido.apellidoEncargado,
      telefonoEncargado: pedido.telefonoEncargado,
    },
    sucursal: pedido.sucursales
      ? {
          codSucursal: pedido.sucursales.codSucursal,
          nombre: pedido.sucursales.nombre,
          calle: pedido.sucursales.calle,
          altura: pedido.sucursales.altura,
        }
      : null,
    lineas: pedido.lineasPedido.map((linea) => ({
      nombreProducto: linea.producto.nombreProducto,
      cantidadProd: linea.cantidadProd,
    })),
  };
};

// CUU2.3 CA 1.a.1 - el barbero cobra en efectivo un pedido Pendiente
export const cobrarPedidoEfectivo = async (
  nroOrden: string,
  codSucursalBarbero: string | null,
) => {
  const sanitizedNroOrden = sanitizeInput(nroOrden);
  const pedido = await obtenerPedidoDeSucursal(
    sanitizedNroOrden,
    codSucursalBarbero,
  );

  // CUU2.3 CA 1.a.1 - solo pedidos en efectivo y Pendientes pueden cobrarse
  if (pedido.metodoPago !== "Efectivo") {
    throw new DatabaseError(
      "El pedido no se cobra en efectivo",
      "NOT_PAYABLE",
    );
  }
  if (pedido.estadoPedido !== ESTADOS.PENDIENTE) {
    throw new DatabaseError(
      "El pedido ya no se encuentra en estado Pendiente",
      "NOT_PAYABLE",
    );
  }

  // CUU2.3 CA 1.a.1 - update condicional para evitar dobles cobros
  const actualizacion = await prisma.pedido.updateMany({
    where: { nroOrden: sanitizedNroOrden, estadoPedido: ESTADOS.PENDIENTE },
    data: { estadoPedido: ESTADOS.PAGADO },
  });

  if (actualizacion.count !== 1) {
    throw new DatabaseError(
      "El pedido ya no se encuentra en estado Pendiente",
      "NOT_PAYABLE",
    );
  }

  return {
    nroOrden: sanitizedNroOrden,
    estadoPedido: ESTADOS.PAGADO,
  };
};

// CUU2.3 paso 2 - el barbero registra la entrega de un pedido Pagado
export const retirarPedido = async (
  nroOrden: string,
  codSucursalBarbero: string | null,
) => {
  const sanitizedNroOrden = sanitizeInput(nroOrden);
  const pedido = await obtenerPedidoDeSucursal(
    sanitizedNroOrden,
    codSucursalBarbero,
  );

  // CUU2.3 paso 2 / RN15 - solo pedidos Pagado pueden retirarse
  if (!puedeRetirar(pedido.estadoPedido)) {
    const message =
      pedido.estadoPedido === ESTADOS.PENDIENTE
        ? "El pedido todavía no fue pagado"
        : "El pedido ya no se encuentra en estado Pagado";
    throw new DatabaseError(message, "NOT_RETIRABLE");
  }

  // CUU2.3 paso 2 - update condicional para evitar dobles retiros
  const actualizacion = await prisma.pedido.updateMany({
    where: { nroOrden: sanitizedNroOrden, estadoPedido: ESTADOS.PAGADO },
    data: { estadoPedido: ESTADOS.RETIRADO },
  });

  if (actualizacion.count !== 1) {
    throw new DatabaseError(
      "El pedido ya no se encuentra en estado Pagado",
      "NOT_RETIRABLE",
    );
  }

  return {
    nroOrden: sanitizedNroOrden,
    estadoPedido: ESTADOS.RETIRADO,
  };
};

// CUU2.2 paso 2 / CA 2.a - registrar retiro y método, y solicitar el cobro
export type CobroPedidoResult =
  | { nroOrden: string; estadoPedido: string; metodoPago: string }
  | { nroOrden: string; monto: number; requiereBilletera: true };

export const cobrarPedido = async (
  nroOrden: string,
  codCliente: string,
  datos: CobroPedidoInput,
): Promise<CobroPedidoResult> => {
  const sanitizedNroOrden = sanitizeInput(nroOrden);
  const sanitizedCodCliente = sanitizeInput(codCliente);
  const validated = parseValidatedInput(CobroPedidoInputSchema, datos);

  try {
    const pedido = await prisma.pedido.findUnique({
      where: { nroOrden: sanitizedNroOrden },
    });

    if (!pedido) {
      throw new DatabaseError("Pedido no encontrado", "NOT_FOUND");
    }

    // CUU2.2 - solo el dueño del pedido puede cobrarlo
    if (pedido.codCliente !== sanitizedCodCliente) {
      throw new DatabaseError("Acceso denegado", "FORBIDDEN");
    }

    // CUU2.2 precondición / RN15 - el pedido debe estar Pendiente
    if (pedido.estadoPedido !== ESTADOS.PENDIENTE) {
      throw new DatabaseError(
        "El pedido ya no se encuentra en estado Pendiente",
        "NOT_PENDING",
      );
    }

    // CUU2.2 paso 1 - la sucursal de retiro debe existir y estar activa
    const sucursal = await prisma.sucursales.findUnique({
      where: { codSucursal: sanitizeInput(validated.codSucursal) },
    });

    if (!sucursal || sucursal.activo !== 1) {
      throw new DatabaseError(
        "La sucursal seleccionada no está disponible",
        "BRANCH_INVALID",
      );
    }

    const datosSeleccion = {
      codSucursal: sucursal.codSucursal,
      metodoPago: validated.metodoPago,
      nombreEncargado: sanitizeInput(validated.nombreEncargado),
      apellidoEncargado: sanitizeInput(validated.apellidoEncargado),
      telefonoEncargado: sanitizeInput(validated.telefonoEncargado),
    };

    // CUU2.2 paso 2 - registrar sucursal, encargado y método de pago
    const actualizacionSeleccion = await prisma.pedido.updateMany({
      where: { nroOrden: sanitizedNroOrden, estadoPedido: ESTADOS.PENDIENTE },
      data: datosSeleccion,
    });

    if (actualizacionSeleccion.count !== 1) {
      throw new DatabaseError(
        "El pedido ya no se encuentra en estado Pendiente",
        "NOT_PENDING",
      );
    }

    // CUU2.2 CA 2.a - Efectivo: queda Pendiente hasta que el barbero cobre
    if (validated.metodoPago === "Efectivo") {
      return {
        nroOrden: sanitizedNroOrden,
        estadoPedido: ESTADOS.PENDIENTE,
        metodoPago: validated.metodoPago,
      };
    }

    // CUU2.2 paso 2 / RN17 - monto a cobrar (con descuento si existe)
    const monto = pedido.precioTotalConDesc ?? pedido.precioTotalSinDesc;
    const resultadoCobro = await solicitarCobro({
      nroOrden: sanitizedNroOrden,
      monto,
    });

    logger.info(
      { nroOrden: sanitizedNroOrden, referencia: resultadoCobro.referencia },
      "Billetera virtual solicitud de cobro (CUU2.2 paso 2)",
    );

    // CUU2.2 paso 2 - la billetera solo genera el cobro; el pedido sigue Pendiente
    return {
      nroOrden: sanitizedNroOrden,
      monto,
      requiereBilletera: true,
    };
  } catch (error) {
    if (error instanceof DatabaseError) throw error;
    logger.error(
      { error: error instanceof Error ? error.message : "Unknown error" },
      "Error charging pedido",
    );
    throw new DatabaseError("Error al cobrar el pedido");
  }
};

// CUU2.2 paso 3 - la billetera (mock) procesa el pago y comunica el resultado
export const pagarBilletera = async (nroOrden: string, codCliente: string) => {
  const sanitizedNroOrden = sanitizeInput(nroOrden);
  const sanitizedCodCliente = sanitizeInput(codCliente);
  const metodoPago = "Billetera virtual";

  try {
    const pedido = await prisma.pedido.findUnique({
      where: { nroOrden: sanitizedNroOrden },
    });

    if (!pedido) {
      throw new DatabaseError("Pedido no encontrado", "NOT_FOUND");
    }

    // CUU2.2 paso 3 - solo el dueño del pedido puede iniciar el cobro
    if (pedido.codCliente !== sanitizedCodCliente) {
      throw new DatabaseError("Acceso denegado", "FORBIDDEN");
    }

    // Precondición / RN15 - Pendiente y con billetera virtual registrada
    if (
      pedido.estadoPedido !== ESTADOS.PENDIENTE ||
      pedido.metodoPago !== metodoPago
    ) {
      throw new DatabaseError(
        "El pedido no está pendiente de pago con billetera virtual",
        "NOT_PENDING",
      );
    }

    // CUU2.2 paso 3 / RN17 - monto a cobrar (con descuento si existe)
    const monto = pedido.precioTotalConDesc ?? pedido.precioTotalSinDesc;
    const resultadoCobro = await confirmarCobro({
      nroOrden: sanitizedNroOrden,
      monto,
    });

    // CUU2.2 CA 3.a - la billetera rechaza el cobro; el pedido sigue Pendiente
    if (!resultadoCobro.aprobado) {
      throw new DatabaseError(
        "El pago fue rechazado por la billetera virtual. Tu pedido fue guardado: podés completar el pago más tarde desde Mis Pedidos o pagar en efectivo.",
        "PAYMENT_REJECTED",
      );
    }

    // CUU2.2 paso 3 - cobro aprobado: updateMany condicional a Pagado
    const actualizacionEstado = await prisma.pedido.updateMany({
      where: { nroOrden: sanitizedNroOrden, estadoPedido: ESTADOS.PENDIENTE },
      data: { estadoPedido: ESTADOS.PAGADO },
    });

    if (actualizacionEstado.count !== 1) {
      throw new DatabaseError(
        "El pedido ya no se encuentra en estado Pendiente",
        "NOT_PENDING",
      );
    }

    logger.info(
      { nroOrden: sanitizedNroOrden, referencia: resultadoCobro.referencia },
      "Billetera virtual comunicó el cobro (CUU2.2 paso 3)",
    );

    return {
      nroOrden: sanitizedNroOrden,
      estadoPedido: ESTADOS.PAGADO,
      metodoPago,
    };
  } catch (error) {
    if (error instanceof DatabaseError) throw error;
    logger.error(
      { error: error instanceof Error ? error.message : "Unknown error" },
      "Error processing billetera payment",
    );
    throw new DatabaseError("Error al procesar el pago");
  }
};

// CUU2.4 paso 1 - listar los pedidos realizados por el cliente autenticado
export const misPedidos = async (codCliente: string) => {
  const sanitizedCodCliente = sanitizeInput(codCliente);

  try {
    const pedidos = await prisma.pedido.findMany({
      where: { codCliente: sanitizedCodCliente },
      orderBy: [{ fechaPedido: "desc" }, { horaPedido: "desc" }],
      select: {
        nroOrden: true,
        fechaPedido: true,
        horaPedido: true,
        estadoPedido: true,
        metodoPago: true,
        precioTotalSinDesc: true,
        precioTotalConDesc: true,
        sucursales: {
          select: {
            codSucursal: true,
            nombre: true,
            calle: true,
            altura: true,
          },
        },
      },
    });

    // CUU2.4 CA 1.a - sin pedidos el listado queda vac�o (200)
    return pedidos.map((pedido) => ({
      nroOrden: pedido.nroOrden,
      fechaPedido: pedido.fechaPedido,
      horaPedido: pedido.horaPedido,
      estadoPedido: pedido.estadoPedido,
      metodoPago: pedido.metodoPago,
      precioTotalSinDesc: pedido.precioTotalSinDesc,
      precioTotalConDesc: pedido.precioTotalConDesc,
      sucursal: pedido.sucursales,
    }));
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : "Unknown error" },
      "Error fetching mis pedidos",
    );
    throw new DatabaseError("Error al obtener los pedidos");
  }
};

// Soporte administrativo - registro de pedidos
export const registroPedidos = async (filtros: {
  estado?: string;
  codSucursal?: string;
}) => {
  const where: { estadoPedido?: string; codSucursal?: string } = {};

  if (filtros.estado) {
    where.estadoPedido = filtros.estado;
  }

  if (filtros.codSucursal) {
    where.codSucursal = sanitizeInput(filtros.codSucursal);
  }

  try {
    const pedidos = await prisma.pedido.findMany({
      where,
      orderBy: [{ fechaPedido: "desc" }, { horaPedido: "desc" }],
      take: 200,
      include: {
        usuarios: true,
        sucursales: true,
        lineasPedido: {
          include: { producto: true },
        },
      },
    });

    return pedidos.map((pedido) => ({
      nroOrden: pedido.nroOrden,
      fechaPedido: pedido.fechaPedido,
      horaPedido: pedido.horaPedido,
      estadoPedido: pedido.estadoPedido,
      metodoPago: pedido.metodoPago,
      precioTotalSinDesc: pedido.precioTotalSinDesc,
      precioTotalConDesc: pedido.precioTotalConDesc,
      cliente: {
        dni: pedido.usuarios.dni,
        nombre: pedido.usuarios.nombre,
        apellido: pedido.usuarios.apellido,
      },
      sucursal: pedido.sucursales
        ? {
            codSucursal: pedido.sucursales.codSucursal,
            nombre: pedido.sucursales.nombre,
            calle: pedido.sucursales.calle,
            altura: pedido.sucursales.altura,
          }
        : null,
      lineas: pedido.lineasPedido.map((linea) => ({
        nombreProducto: linea.producto.nombreProducto,
        cantidadProd: linea.cantidadProd,
      })),
    }));
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : "Unknown error" },
      "Error fetching registro de pedidos",
    );
    throw new DatabaseError("Error al obtener el registro de pedidos");
  }
};

// CUU2.4 pasos 3 y 4 / CA 2.a.1 / CA 3.a.1 - cancelar un pedido
export const cancelarPedido = async (
  nroOrden: string,
  actor: CancelarPedidoActor,
) => {
  const sanitizedNroOrden = sanitizeInput(nroOrden);
  const sanitizedCodUsuario = sanitizeInput(actor.codUsuario);

  try {
    const pedido = await prisma.pedido.findUnique({
      where: { nroOrden: sanitizedNroOrden },
    });

    if (!pedido) {
      throw new DatabaseError("Pedido no encontrado", "NOT_FOUND");
    }

    // CUU2.4 paso 3 - el cliente solo puede cancelar sus propios pedidos
    if (actor.tipo === "client" && pedido.codCliente !== sanitizedCodUsuario) {
      throw new DatabaseError("Pedido no encontrado", "NOT_FOUND");
    }

    // CUU2.4 CA 2.a.1 - Cancelado y Retirado son estados finales
    if (!puedeCancelar(pedido.estadoPedido)) {
      throw new DatabaseError(
        "El pedido ya fue cancelado o retirado",
        "ALREADY_FINAL",
      );
    }

    const estadoAnterior = pedido.estadoPedido;
    const metodoPagoAnterior = pedido.metodoPago;
    const monto = pedido.precioTotalConDesc ?? pedido.precioTotalSinDesc;

    // CUU2.4 paso 3 - cancelar y devolver stock en una sola transacción
    await prisma.$transaction(async (tx) => {
      const resultado = await tx.pedido.updateMany({
        where: {
          nroOrden: sanitizedNroOrden,
          estadoPedido: { in: [ESTADOS.PENDIENTE, ESTADOS.PAGADO] },
        },
        data: { estadoPedido: ESTADOS.CANCELADO },
      });

      // CUU2.4 CA 2.a.1 - el estado cambió entre la validación y la escritura
      if (resultado.count !== 1) {
        throw new DatabaseError(
          "El pedido ya fue cancelado o retirado",
          "ALREADY_FINAL",
        );
      }

      const lineas = await tx.lineaPedido.findMany({
        where: { nroOrden: sanitizedNroOrden },
      });

      // CUU2.4 - devolver el stock reservado al confirmar la compra
      for (const linea of lineas) {
        await tx.producto.update({
          where: { codProducto: linea.codProducto },
          data: { stockProducto: { increment: linea.cantidadProd } },
        });
      }
    });

    // CUU2.4 CA 3.a.1 - informar la cancelación a la billetera virtual
    if (
      metodoPagoAnterior === "Billetera virtual" &&
      estadoAnterior === ESTADOS.PAGADO
    ) {
      try {
        await informarCancelacion({ nroOrden: sanitizedNroOrden, monto });
      } catch (error) {
        // El pedido ya quedó cancelado; solo se registra el fallo de la billetera
        logger.error(
          {
            nroOrden: sanitizedNroOrden,
            error: error instanceof Error ? error.message : "Unknown error",
          },
          "Error informing billetera cancellation",
        );
      }
    }

    logger.info(
      { nroOrden: sanitizedNroOrden, actor: actor.tipo },
      "Pedido cancelled (CUU2.4)",
    );

    return {
      nroOrden: sanitizedNroOrden,
      estadoPedido: ESTADOS.CANCELADO,
    };
  } catch (error) {
    if (error instanceof DatabaseError) throw error;
    logger.error(
      { error: error instanceof Error ? error.message : "Unknown error" },
      "Error cancelling pedido",
    );
    throw new DatabaseError("Error al cancelar el pedido");
  }
};

// CUR02 CA 6.a.1 - cliente no retiró en el tiempo estipulado
// RN29 - el plazo de retiro es de 7 días hábiles
export const cancelarPedidosVencidos = async (): Promise<{
  canceladas: number;
  errores: number;
}> => {
  const hoy = ahoraArgentina().fecha;
  // Corte conservador: 7 días hábiles equivalen al menos a 9 días calendario.
  const fechaCorte = new Date(hoy);
  fechaCorte.setUTCDate(fechaCorte.getUTCDate() - 9);

  const candidatos = await prisma.pedido.findMany({
    where: {
      estadoPedido: { in: [ESTADOS.PENDIENTE, ESTADOS.PAGADO] },
      fechaPedido: { lte: fechaCorte },
    },
    select: { nroOrden: true, fechaPedido: true },
  });

  let canceladas = 0;
  let errores = 0;

  for (const pedido of candidatos) {
    // CUR02 CA 6.a.1 - cliente no retiró en el tiempo estipulado
    // RN29 - solo se cancela si pasó el plazo de 7 días hábiles
    if (!estaVencido(pedido.fechaPedido, hoy)) {
      continue;
    }

    try {
      await cancelarPedido(pedido.nroOrden, { tipo: "system" });
      canceladas += 1;
    } catch (error) {
      // El pedido cambió de estado entre la consulta y la cancelación: se omite
      if (error instanceof DatabaseError && error.code === "ALREADY_FINAL") {
        continue;
      }

      errores += 1;
      logger.error(
        {
          nroOrden: pedido.nroOrden,
          error: error instanceof Error ? error.message : "Unknown error",
        },
        "Error cancelling vencido pedido",
      );
    }
  }

  return { canceladas, errores };
};
