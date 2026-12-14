// Soporte administrativo - imagen de producto
import type { Request, Response } from "express";
import { DatabaseError } from "../../base/Base";
import { sanitizeOutput } from "../../middleware/zodValidation";
import {
  createErrorResponse,
  createNotFoundResponse,
} from "../../lib/backendResponse";
import {
  deleteProductImageFile,
  saveProductImage,
} from "../../lib/productImages";
import logger from "../../lib/logger";
import { ProductResponseSchema } from "../../Schemas/productsSchema";
import * as model from "./Products";

const handleError = (error: unknown, res: Response) => {
  logger.error(
    { error: error instanceof Error ? error.message : "Unknown error" },
    "Error in products imagen",
  );

  if (error instanceof DatabaseError) {
    return res
      .status(400)
      .json(createErrorResponse(error.message, "validation_error"));
  }

  return res
    .status(500)
    .json(createErrorResponse("Error interno del servidor", "server_error"));
};

// Soporte administrativo - imagen de producto: PUT /productos/:codProducto/imagen
export const updateImagen = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const codProducto = req.params.codProducto;

  try {
    if (!req.file) {
      res
        .status(400)
        .json(
          createErrorResponse(
            "La imagen debe ser JPG, PNG o WEBP",
            "validation_error",
          ),
        );
      return;
    }

    const existingProducto = await model.findById(codProducto);
    if (!existingProducto) {
      res.status(404).json(createNotFoundResponse("Producto"));
      return;
    }

    // Nombre aleatorio generado en el servidor; nunca se usa el nombre del cliente
    const imagenProducto = await saveProductImage(
      req.file.buffer,
      req.file.mimetype,
    );

    let updatedProducto;
    try {
      updatedProducto = await model.updateImagen(codProducto, imagenProducto);
    } catch (error) {
      // Best effort: evitar archivo huérfano si falla el update en la base
      await deleteProductImageFile(imagenProducto);
      throw error;
    }

    // Best effort: borrar la imagen anterior si existía
    await deleteProductImageFile(existingProducto.imagenProducto);

    const safeResult = sanitizeOutput(ProductResponseSchema, updatedProducto);
    res.status(200).json({
      message: "Imagen de producto actualizada exitosamente",
      producto: safeResult,
    });
  } catch (error) {
    handleError(error, res);
  }
};

// Soporte administrativo - imagen de producto: DELETE /productos/:codProducto/imagen
export const destroyImagen = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const codProducto = req.params.codProducto;

  try {
    const existingProducto = await model.findById(codProducto);
    if (!existingProducto) {
      res.status(404).json(createNotFoundResponse("Producto"));
      return;
    }

    await deleteProductImageFile(existingProducto.imagenProducto);

    const updatedProducto = await model.updateImagen(codProducto, null);

    const safeResult = sanitizeOutput(ProductResponseSchema, updatedProducto);
    res.status(200).json({
      message: "Imagen de producto eliminada exitosamente",
      producto: safeResult,
    });
  } catch (error) {
    handleError(error, res);
  }
};
