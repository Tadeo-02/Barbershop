// Soporte administrativo - imagen de producto
import { useEffect, useState } from "react";
import { apiFetch } from "../../../lib/apiFetch";

export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_IMAGE_SIZE_BYTES = 2 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES_ATTR = ACCEPTED_IMAGE_TYPES.join(",");

// Validación del lado del cliente con los mismos mensajes del backend
export const validateProductImageFile = (file: File): string | null => {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    return "La imagen debe ser JPG, PNG o WEBP";
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return "La imagen no puede superar los 2 MB";
  }
  return null;
};

// Vista previa con URL.createObjectURL y liberación con revokeObjectURL
export const useProductImagePreview = () => {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return { file, setFile, previewUrl };
};

// Sube la imagen con FormData; apiFetch no fuerza Content-Type con FormData
export const uploadProductImageFile = (
  codProducto: string,
  file: File,
): Promise<Response> => {
  const formData = new FormData();
  formData.append("imagen", file);

  return apiFetch(`/productos/${codProducto}/imagen`, {
    method: "PUT",
    body: formData,
  });
};

export const removeProductImage = (codProducto: string): Promise<Response> =>
  apiFetch(`/productos/${codProducto}/imagen`, { method: "DELETE" });
