// CUU2.1 Seleccionar productos - backend Orders
import { prisma, DatabaseError, sanitizeInput } from "../base/Base";
import logger from "../lib/logger";
import { parseValidatedInput } from "../lib/zodHelpers";
import { OrderResumenInputSchema } from "../Schemas/ordersSchema";
import { findByIdWithCategory } from "../users/Users";
import { calcularSubtotal, calcularTotales, ESTADOS } from "../lib/pedidos";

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
