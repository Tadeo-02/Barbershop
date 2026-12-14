import { prisma, DatabaseError, sanitizeInput } from "../../base/Base";
import logger from "../../lib/logger";
import { z } from "zod";
import { ProductSchema } from "../../Schemas/productsSchema";
import { assertEntityExists } from "../../lib/entityChecks";
import { parseValidatedInput } from "../../lib/zodHelpers";
import { deleteProductImageFile } from "../../lib/productImages";

// backend functions for Products
export const store = async (
  nombreProducto: string,
  descProducto: string,
  precioProducto: number,
  stockProducto: number,
) => {
  try {
    // sanitize inputs
    const sanitizedData = {
      nombreProducto: sanitizeInput(nombreProducto),
      descProducto: sanitizeInput(descProducto),
      precioProducto: Number(precioProducto),
      stockProducto: Number(stockProducto),
    };

    // validate with zod (omit `codProducto` when creating)
    const validatedData = parseValidatedInput(
      ProductSchema.omit({ codProducto: true }),
      sanitizedData,
    );

    logger.info("Creating producto");

    const producto = await prisma.producto.create({
      data: {
        nombreProducto: validatedData.nombreProducto,
        descProducto: validatedData.descProducto,
        precioProducto: validatedData.precioProducto,
        stockProducto: validatedData.stockProducto,
      },
    });

    logger.info("Producto created successfully");
    return producto;
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : "Unknown error" },
      "Error creating producto",
    );

    if (error instanceof z.ZodError) {
      const firstError = error.issues[0];
      throw new DatabaseError(firstError.message);
    }

    if (error && typeof error === "object" && "code" in error) {
      const prismaError = error as { code: string; message: string };

      if (prismaError.code === "P2002") {
        throw new DatabaseError("Ya existe un producto con ese nombre");
      }
    }

    throw new DatabaseError("Error interno del servidor");
  }
};

export const findAll = async () => {
  try {
    logger.info("Fetching all productos");

    const productos = await prisma.producto.findMany({
      orderBy: { nombreProducto: "asc" },
    });

    logger.info({ count: productos.length }, "Retrieved productos");
    return productos;
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : "Unknown error" },
      "Error fetching productos",
    );
    throw new DatabaseError("Error al obtener lista de productos");
  }
};

export const findById = async (codProducto: string) => {
  try {
    const sanitizedCodProducto = sanitizeInput(codProducto);

    const producto = await prisma.producto.findUnique({
      where: { codProducto: sanitizedCodProducto },
    });

    return producto;
  } catch (error) {
    if (error instanceof DatabaseError) {
      throw error;
    }

    logger.error(
      { error: error instanceof Error ? error.message : "Unknown error" },
      "Error finding producto",
    );
    throw new DatabaseError("Error al buscar producto");
  }
};

export const update = async (
  codProducto: string,
  nombreProducto: string,
  descProducto: string,
  precioProducto: number,
  stockProducto: number,
) => {
  try {
    const sanitizedData = {
      codProducto: sanitizeInput(codProducto),
      nombreProducto: sanitizeInput(nombreProducto),
      descProducto: sanitizeInput(descProducto),
      precioProducto: Number(precioProducto),
      stockProducto: Number(stockProducto),
    };

    const validatedData = parseValidatedInput(
      ProductSchema.omit({ codProducto: true }),
      {
        nombreProducto: sanitizedData.nombreProducto,
        descProducto: sanitizedData.descProducto,
        precioProducto: sanitizedData.precioProducto,
        stockProducto: sanitizedData.stockProducto,
      },
    );

    const existingProducto = await prisma.producto.findUnique({
      where: { codProducto: sanitizedData.codProducto },
    });

    assertEntityExists(existingProducto, "Producto");

    const updatedProducto = await prisma.producto.update({
      where: { codProducto: sanitizedData.codProducto },
      data: {
        nombreProducto: validatedData.nombreProducto,
        descProducto: validatedData.descProducto,
        precioProducto: validatedData.precioProducto,
        stockProducto: validatedData.stockProducto,
      },
    });

    logger.info("Producto updated successfully");
    return updatedProducto;
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : "Unknown error" },
      "Error updating producto",
    );

    if (error instanceof z.ZodError) {
      const firstError = error.issues[0];
      throw new DatabaseError(firstError.message);
    }

    if (error && typeof error === "object" && "code" in error) {
      const prismaError = error as { code: string };

      if (prismaError.code === "P2002") {
        throw new DatabaseError("Ya existe un producto con ese nombre");
      }

      if (prismaError.code === "P2025") {
        throw new DatabaseError("Producto no encontrado");
      }
    }

    if (error instanceof DatabaseError) {
      throw error;
    }

    throw new DatabaseError("Error al actualizar producto");
  }
};

// Soporte administrativo - imagen de producto: actualizar ruta guardada
export const updateImagen = async (
  codProducto: string,
  imagenProducto: string | null,
) => {
  try {
    const sanitizedCodProducto = sanitizeInput(codProducto);

    const updatedProducto = await prisma.producto.update({
      where: { codProducto: sanitizedCodProducto },
      data: { imagenProducto },
    });

    return updatedProducto;
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : "Unknown error" },
      "Error updating producto imagen",
    );

    if (error && typeof error === "object" && "code" in error) {
      const prismaError = error as { code: string };

      if (prismaError.code === "P2025") {
        throw new DatabaseError("Producto no encontrado");
      }
    }

    if (error instanceof DatabaseError) {
      throw error;
    }

    throw new DatabaseError("Error al actualizar la imagen del producto");
  }
};

export const destroy = async (codProducto: string) => {
  try {
    const sanitizedCodProducto = sanitizeInput(codProducto);

    const existingProducto = await prisma.producto.findUnique({
      where: { codProducto: sanitizedCodProducto },
    });

    assertEntityExists(existingProducto, "Producto");

    // Si el producto ya figura en algún pedido, impedir borrado con mensaje claro
    const orderLine = await prisma.lineaPedido.findFirst({
      where: { codProducto: sanitizedCodProducto },
      select: { codLineaPedido: true },
    });

    if (orderLine) {
      throw new DatabaseError(
        "No se puede eliminar el producto porque ya figura en algún pedido",
      );
    }

    const deletedProducto = await prisma.producto.delete({
      where: { codProducto: sanitizedCodProducto },
    });

    // Soporte administrativo - imagen de producto: borrar archivo (best effort)
    await deleteProductImageFile(deletedProducto.imagenProducto);

    logger.info("Producto deleted successfully");
    return deletedProducto;
  } catch (error) {
    logger.error(
      { error: error instanceof Error ? error.message : "Unknown error" },
      "Error deleting producto",
    );

    if (error && typeof error === "object" && "code" in error) {
      const prismaError = error as { code: string };

      if (prismaError.code === "P2025") {
        throw new DatabaseError("Producto no encontrado");
      }

      if (prismaError.code === "P2003") {
        throw new DatabaseError(
          "No se puede eliminar el producto porque ya figura en algún pedido",
        );
      }
    }

    if (error instanceof DatabaseError) {
      throw error;
    }

    throw new DatabaseError("Error al eliminar producto");
  }
};
