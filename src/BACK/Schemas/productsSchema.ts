import { z } from "zod";

export const ProductSchema = z.object({
  codProducto: z.string(),
  nombreProducto: z
    .string()
    .min(2, "Nombre de producto debe tener al menos 2 caracteres")
    .max(100, "Nombre de producto no puede tener más de 100 caracteres"),
  descProducto: z
    .string()
    .min(10, "Descripción debe tener al menos 10 caracteres")
    .max(250, "Descripción no puede tener más de 250 caracteres"),
  precioProducto: z
    .number()
    .min(0, "Precio de producto debe ser mayor o igual a 0"),
  stockProducto: z
    .number()
    .int("Stock debe ser un número entero")
    .min(0, "Stock debe ser mayor o igual a 0"),
  // Soporte administrativo - imagen de producto
  imagenProducto: z.string().nullable().optional(),
});

export const ProductResponseSchema = ProductSchema.pick({
  codProducto: true,
  nombreProducto: true,
  descProducto: true,
  precioProducto: true,
  stockProducto: true,
  imagenProducto: true,
});
