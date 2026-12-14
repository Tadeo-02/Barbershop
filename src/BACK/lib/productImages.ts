// Soporte administrativo - imagen de producto
import crypto from "crypto";
import { promises as fs } from "fs";
import path from "path";
import logger from "./logger";

export const PRODUCT_IMAGES_DIR = path.join(
  process.cwd(),
  "public",
  "images",
  "productos",
);

const PUBLIC_PREFIX = "/images/productos";

// Extensión de destino según el mimetype (se ignora el nombre original)
export const MIME_TO_EXTENSION: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

// Ruta guardada esperada: /images/productos/<uuid>.(jpg|png|webp)
export const STORED_IMAGE_PATH_REGEX =
  /^\/images\/productos\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

export const isValidStoredImagePath = (value: string | null | undefined): boolean =>
  typeof value === "string" && STORED_IMAGE_PATH_REGEX.test(value);

export const saveProductImage = async (
  buffer: Buffer,
  mimetype: string,
): Promise<string> => {
  const extension = MIME_TO_EXTENSION[mimetype];
  if (!extension) {
    throw new Error("Tipo de imagen no permitido");
  }

  await fs.mkdir(PRODUCT_IMAGES_DIR, { recursive: true });

  const fileName = `${crypto.randomUUID()}.${extension}`;
  await fs.writeFile(path.join(PRODUCT_IMAGES_DIR, fileName), buffer);

  return `${PUBLIC_PREFIX}/${fileName}`;
};

// Best effort: no falla si el archivo no existe o no se puede borrar
export const deleteProductImageFile = async (
  imagenProducto: string | null | undefined,
): Promise<void> => {
  if (!isValidStoredImagePath(imagenProducto)) return;

  const fileName = path.basename(imagenProducto as string);
  try {
    await fs.unlink(path.join(PRODUCT_IMAGES_DIR, fileName));
  } catch (error) {
    logger.warn(
      {
        fileName,
        error: error instanceof Error ? error.message : "Unknown error",
      },
      "No se pudo borrar la imagen de producto",
    );
  }
};
