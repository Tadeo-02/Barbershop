// CUU2.1 - Schemas de pedidos/carrito
import { z } from "zod";

export const OrderLineInputSchema = z.object({
  codProducto: z.string().min(1, "Código de producto es requerido"),
  cantidad: z
    .number()
    .int("Cantidad debe ser un número entero")
    .min(1, "Cantidad debe ser mayor o igual a 1"),
});

export const OrderResumenInputSchema = z.object({
  lineas: z.array(OrderLineInputSchema).min(1, "Debe seleccionar al menos un producto"),
});

export const OrderResumenLineSchema = z.object({
  codProducto: z.string(),
  nombreProducto: z.string(),
  descProducto: z.string(),
  precioProducto: z.number(),
  cantidadProd: z.number().int(),
  subtotal: z.number(),
});

export const OrderResumenResponseSchema = z.object({
  lineas: z.array(OrderResumenLineSchema),
  precioTotalSinDesc: z.number(),
  precioTotalConDesc: z.number().nullable(),
});

export const OrderConfirmResponseSchema = z.object({
  nroOrden: z.string(),
});
