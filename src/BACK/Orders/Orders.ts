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
import { calcularSubtotal, calcularTotales, ESTADOS } from "../lib/pedidos";
import { solicitarCobro } from "../lib/billeteraVirtual";

type LineaInput = { codProducto: string; cantidad: number };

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

      const lineasData = normalized.map((linea) => {
        const producto = byId.get(linea.codProducto);
        if (!producto) {
          throw new DatabaseError("Producto no encontrado");
        }
        // CUU2.1 CA 1.a (CUR02) - validar stock
        if (producto.stockProducto < linea.cantidad) {
          throw new DatabaseError("No hay productos disponibles", "NO_STOCK");
        }
        const subtotal = calcularSubtotal(producto.precioProducto, linea.cantidad);
        return {
          codProducto: producto.codProducto,
          cantidadProd: linea.cantidad,
          precioUnitario: producto.precioProducto,
          subtotal,
        };
      });

      const totales = calcularTotales(
        lineasData.map((l) => ({ precioUnitario: l.precioUnitario, cantidad: l.cantidadProd })),
        descuentoProductoPct,
      );

      const now = new Date();
      const horaPedido = new Date(
        `1970-01-01T${now.toISOString().substring(11, 19)}.000Z`,
      );

      // CUU2.1 paso 4 - crear pedido Pendiente con totales
      const created = await tx.pedido.create({
        data: {
          fechaPedido: now,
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

      // CUU2.1 paso 4 - descontar stock
      for (const l of lineasData) {
        await tx.producto.update({
          where: { codProducto: l.codProducto },
          data: { stockProducto: { decrement: l.cantidadProd } },
        });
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

// CUU2.2 - obtener detalle del pedido para la pantalla de cobro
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
      },
    });

    if (!pedido) {
      throw new DatabaseError("Pedido no encontrado", "NOT_FOUND");
    }

    // CUU2.2 - el pedido debe pertenecer al cliente autenticado
    if (pedido.codCliente !== sanitizedCodCliente) {
      throw new DatabaseError("Acceso denegado", "FORBIDDEN");
    }

    return {
      nroOrden: pedido.nroOrden,
      fechaPedido: pedido.fechaPedido,
      estadoPedido: pedido.estadoPedido,
      metodoPago: pedido.metodoPago,
      precioTotalSinDesc: pedido.precioTotalSinDesc,
      precioTotalConDesc: pedido.precioTotalConDesc,
      codSucursal: pedido.codSucursal,
      nombreEncargado: pedido.nombreEncargado,
      apellidoEncargado: pedido.apellidoEncargado,
      telefonoEncargado: pedido.telefonoEncargado,
      lineas: pedido.lineasPedido.map((linea) => ({
        codProducto: linea.codProducto,
        nombreProducto: linea.producto.nombreProducto,
        descProducto: linea.producto.descProducto,
        cantidadProd: linea.cantidadProd,
        precioUnitario: linea.precioUnitario,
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

// CUU2.2 pasos 2-4 / CA 3.a.1 - cobrar pedido Pendiente del cliente
export const cobrarPedido = async (
  nroOrden: string,
  codCliente: string,
  datos: CobroPedidoInput,
) => {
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

    // CUU2.2 pasos 2-3 - registrar sucursal, encargado y método de pago
    await prisma.pedido.update({
      where: { nroOrden: sanitizedNroOrden },
      data: datosSeleccion,
    });

    // CUU2.2 CA 3.a.1 - Efectivo: queda Pendiente hasta que el barbero cobre
    if (validated.metodoPago === "Efectivo") {
      return {
        nroOrden: sanitizedNroOrden,
        estadoPedido: ESTADOS.PENDIENTE,
        metodoPago: validated.metodoPago,
      };
    }

    // CUU2.2 paso 4 / RN17 - se cobra el total con descuento si existe
    const monto = pedido.precioTotalConDesc ?? pedido.precioTotalSinDesc;
    const resultadoCobro = await solicitarCobro({
      nroOrden: sanitizedNroOrden,
      monto,
    });

    // CUU2.2 paso 4 - la billetera rechazó el cobro; el pedido sigue Pendiente
    if (!resultadoCobro.aprobado) {
      throw new DatabaseError(
        "El pago fue rechazado por la billetera virtual",
        "PAYMENT_REJECTED",
      );
    }

    // CUU2.2 paso 4 - cobro aprobado: pedido Pagado
    await prisma.pedido.update({
      where: { nroOrden: sanitizedNroOrden },
      data: { estadoPedido: ESTADOS.PAGADO },
    });

    logger.info(
      { nroOrden: sanitizedNroOrden, referencia: resultadoCobro.referencia },
      "Pedido paid with billetera virtual (CUU2.2)",
    );

    return {
      nroOrden: sanitizedNroOrden,
      estadoPedido: ESTADOS.PAGADO,
      metodoPago: validated.metodoPago,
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
