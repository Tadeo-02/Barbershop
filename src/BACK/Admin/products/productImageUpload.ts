// Soporte administrativo - imagen de producto
import type { RequestHandler } from "express";
import multer from "multer";
import path from "path";
import { createErrorResponse } from "../../lib/backendResponse";
import {
  ALLOWED_EXTENSIONS,
  MIME_TO_EXTENSION,
} from "../../lib/productImages";

const MAX_IMAGE_SIZE_BYTES = 2 * 1024 * 1024;

class ProductImageError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "ProductImageError";
  }
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_SIZE_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    // Validar mimetype Y extensión (el nombre original no se usa para guardar)
    const extension = path.extname(file.originalname).toLowerCase();
    const validMime = Boolean(MIME_TO_EXTENSION[file.mimetype]);
    const validExtension = ALLOWED_EXTENSIONS.has(extension);

    if (!validMime || !validExtension) {
      callback(new ProductImageError("La imagen debe ser JPG, PNG o WEBP", 400));
      return;
    }

    callback(null, true);
  },
}).single("imagen");

// Envuelve multer para mapear los errores con los helpers del proyecto
export const uploadProductImage: RequestHandler = (req, res, next) => {
  upload(req, res, (error: unknown) => {
    if (error instanceof ProductImageError) {
      res
        .status(error.status)
        .json(createErrorResponse(error.message, "validation_error"));
      return;
    }

    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        res
          .status(413)
          .json(
            createErrorResponse(
              "La imagen no puede superar los 2 MB",
              "validation_error",
            ),
          );
        return;
      }

      res
        .status(400)
        .json(createErrorResponse("La imagen debe ser JPG, PNG o WEBP", "validation_error"));
      return;
    }

    if (error) {
      next(error);
      return;
    }

    next();
  });
};
