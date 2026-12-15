// CUU2.1 - Schemas de pedidos/carrito
import { z } from "zod";
import {
  esNroOrdenValido,
  normalizarNroOrden,
} from "../lib/pedidos";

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
  // Soporte administrativo - imagen de producto
  imagenProducto: z.string().nullable(),
});

export const OrderResumenResponseSchema = z.object({
  lineas: z.array(OrderResumenLineSchema),
  precioTotalSinDesc: z.number(),
  precioTotalConDesc: z.number().nullable(),
  // CUU2.1 CA 3.a - categoría vigente para mostrar el descuento
  nombreCategoria: z.string().nullable(),
  descuentoProducto: z.number(),
});

export const OrderConfirmResponseSchema = z.object({
  nroOrden: z.string(),
});

// CUU2.2 / RN7 - código corto de pedido, se acepta con o sin guion y se normaliza
export const OrderNroOrdenParamSchema = z.object({
  nroOrden: z
    .string()
    .transform((nroOrden) => normalizarNroOrden(nroOrden))
    .refine((nroOrden) => esNroOrdenValido(nroOrden), {
      message: "Número de orden inválido",
    }),
});

export const CobroPedidoInputSchema = z.object({
  codSucursal: z.string().min(1, "Sucursal es requerida"),
  metodoPago: z.enum(["Billetera virtual", "Efectivo"], {
    message: "Método de pago inválido",
  }),
  nombreEncargado: z
    .string()
    .trim()
    .min(1, "Nombre del encargado es requerido")
    .max(50, "Nombre no puede tener más de 50 caracteres"),
  apellidoEncargado: z
    .string()
    .trim()
    .min(1, "Apellido del encargado es requerido")
    .max(50, "Apellido no puede tener más de 50 caracteres"),
  telefonoEncargado: z
    .string()
    .trim()
    .min(1, "Teléfono del encargado es requerido")
    .max(20, "Teléfono no puede tener más de 20 caracteres"),
});

export const OrderCobroResponseSchema = z.object({
  nroOrden: z.string(),
  estadoPedido: z.string(),
  metodoPago: z.string(),
});

// CUU2.2 paso 2 - el sistema solicita el cobro a la billetera virtual
export const CobroBilleteraResponseSchema = z.object({
  nroOrden: z.string(),
  monto: z.number(),
  requiereBilletera: z.boolean(),
});

// CUU2.2 paso 3 - respuesta de la billetera virtual al sistema
export const WalletResultadoResponseSchema = z.object({
  nroOrden: z.string(),
  estadoPedido: z.string(),
  metodoPago: z.string(),
});

// CUU2.2 / CUU2.4 - Detalle del pedido para checkout y consultas
export const OrderDetailLineSchema = z.object({
  codProducto: z.string(),
  nombreProducto: z.string(),
  descProducto: z.string(),
  cantidadProd: z.number().int(),
  precioUnitario: z.number(),
  precioProducto: z.number(),
  subtotal: z.number(),
});

// CUU2.4 paso 2 - sucursal de retiro del pedido
export const OrderSucursalSchema = z.object({
  codSucursal: z.string(),
  calle: z.string(),
  altura: z.number(),
});

export const OrderDetailResponseSchema = z.object({
  nroOrden: z.string(),
  fechaPedido: z.union([z.string(), z.date()]),
  horaPedido: z.union([z.string(), z.date()]),
  estadoPedido: z.string(),
  metodoPago: z.string().nullable(),
  precioTotalSinDesc: z.number(),
  precioTotalConDesc: z.number().nullable(),
  codSucursal: z.string().nullable(),
  nombreEncargado: z.string().nullable(),
  apellidoEncargado: z.string().nullable(),
  telefonoEncargado: z.string().nullable(),
  sucursal: OrderSucursalSchema.nullable(),
  lineas: z.array(OrderDetailLineSchema),
});

// CUU2.4 paso 1 - listado de pedidos realizados por el cliente
export const OrderMisPedidosSucursalSchema = z.object({
  codSucursal: z.string(),
  nombre: z.string(),
  calle: z.string(),
  altura: z.number(),
});

export const OrderMisPedidosItemSchema = z.object({
  nroOrden: z.string(),
  fechaPedido: z.union([z.string(), z.date()]),
  horaPedido: z.union([z.string(), z.date()]),
  estadoPedido: z.string(),
  metodoPago: z.string().nullable(),
  precioTotalSinDesc: z.number(),
  precioTotalConDesc: z.number().nullable(),
  sucursal: OrderMisPedidosSucursalSchema.nullable(),
});

// CUU2.4 paso 3 - resultado de la cancelación
export const OrderCancelResponseSchema = z.object({
  nroOrden: z.string(),
  estadoPedido: z.string(),
});

// CUR02 CA 6.a.1 / RN29 - resultado de cancelar pedidos vencidos
export const OrderVencidosResponseSchema = z.object({
  canceladas: z.number().int(),
  errores: z.number().int(),
});

// Soporte administrativo - registro de pedidos
export const OrderRegistroQuerySchema = z.object({
  estado: z
    .enum(["Pendiente", "Pagado", "Cancelado", "Retirado"])
    .optional(),
  codSucursal: z.string().trim().min(1).optional(),
});

export const OrderRegistroClienteSchema = z.object({
  dni: z.string(),
  nombre: z.string(),
  apellido: z.string(),
});

export const OrderRegistroSucursalSchema = z.object({
  codSucursal: z.string(),
  nombre: z.string(),
  calle: z.string(),
  altura: z.number(),
});

export const OrderRegistroLineaSchema = z.object({
  nombreProducto: z.string(),
  cantidadProd: z.number().int(),
});

export const OrderRegistroItemSchema = z.object({
  nroOrden: z.string(),
  fechaPedido: z.union([z.string(), z.date()]),
  horaPedido: z.union([z.string(), z.date()]),
  estadoPedido: z.string(),
  metodoPago: z.string().nullable(),
  precioTotalSinDesc: z.number(),
  precioTotalConDesc: z.number().nullable(),
  cliente: OrderRegistroClienteSchema,
  sucursal: OrderRegistroSucursalSchema.nullable(),
  lineas: z.array(OrderRegistroLineaSchema),
});

// CUU2.3 paso 1 - datos del cliente que retira el pedido
export const OrderPickupClienteSchema = z.object({
  dni: z.string(),
  nombre: z.string(),
  apellido: z.string(),
});

// CUU2.3 paso 1 - datos del encargado del retiro
export const OrderPickupEncargadoSchema = z.object({
  nombreEncargado: z.string().nullable(),
  apellidoEncargado: z.string().nullable(),
  telefonoEncargado: z.string().nullable(),
});

// CUU2.3 paso 1 - sucursal de retiro
export const OrderPickupSucursalSchema = z.object({
  codSucursal: z.string(),
  nombre: z.string(),
  calle: z.string(),
  altura: z.number(),
});

// CUU2.3 paso 1 - línea mostrada al barbero
export const OrderPickupLineSchema = z.object({
  nombreProducto: z.string(),
  cantidadProd: z.number().int(),
});

// CUU2.3 paso 1 / DD 1.S - detalle del pedido para el retiro
export const OrderPickupDetailResponseSchema = z.object({
  nroOrden: z.string(),
  estadoPedido: z.string(),
  fechaPedido: z.union([z.string(), z.date()]),
  horaPedido: z.union([z.string(), z.date()]),
  precioTotalSinDesc: z.number(),
  precioTotalConDesc: z.number().nullable(),
  metodoPago: z.string().nullable(),
  cliente: OrderPickupClienteSchema,
  encargado: OrderPickupEncargadoSchema,
  sucursal: OrderPickupSucursalSchema.nullable(),
  lineas: z.array(OrderPickupLineSchema),
});

// CUU2.3 CA 1.a.1 / paso 2 - resultado de cobrar en efectivo o retirar
export const OrderPickupActionResponseSchema = z.object({
  nroOrden: z.string(),
  estadoPedido: z.string(),
});

export type CobroPedidoInput = z.infer<typeof CobroPedidoInputSchema>;
