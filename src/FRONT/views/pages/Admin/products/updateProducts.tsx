// Soporte administrativo - imagen de producto
import React, { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import styles from "./products.module.css";
import toast from "react-hot-toast";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ProductSchema } from "../../../../../BACK/Schemas/productsSchema";
import { useAbortController } from "../../../components/shared/useAbortController";
import ProductImage from "../../../components/products/ProductImage";
import { showConfirmActionToast } from "../../../components/Admin/confirmActionToast";
import { apiFetch } from "../../../lib/apiFetch";
import { createResolver } from "../../../lib/zodFormResolver";
import { handleAbortOrConnectionError } from "../../../lib/toastUtils";
import { parseBackendResponse } from "../../../lib/backendResponse";
import { getResponseMessage, readJsonSafely } from "../../../lib/apiResponse";
import logger from "../../../lib/logger";
import {
  ACCEPTED_IMAGE_TYPES_ATTR,
  removeProductImage,
  uploadProductImageFile,
  useProductImagePreview,
  validateProductImageFile,
} from "./productImageUtils";

const UpdateProductSchema = ProductSchema.omit({
  codProducto: true,
});

type ProductForm = z.infer<typeof UpdateProductSchema>;

const UpdateProducts: React.FC = () => {
  const { codProducto } = useParams<{ codProducto: string }>();
  const navigate = useNavigate();
  const { renew: renewFetchAbort, abort: abortFetchAbort } = useAbortController();
  const { renew: renewSubmitAbort } = useAbortController();
  const { file, setFile, previewUrl } = useProductImagePreview();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [currentImage, setCurrentImage] = useState<string | null>(null);
  const [removingImage, setRemovingImage] = useState(false);

  // Soporte administrativo - imagen de producto: validación en el cliente
  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null;
    if (!selected) {
      setFile(null);
      return;
    }
    const error = validateProductImageFile(selected);
    if (error) {
      toast.error(error, { id: "product-image-error" });
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setFile(selected);
  };

  const handleRemoveImage = () => {
    if (!codProducto) return;
    showConfirmActionToast({
      title: "¿Estás seguro de que querés quitar la imagen del producto?",
      confirmLabel: "Quitar imagen",
      confirmColor: "danger",
      onConfirm: () => confirmedRemoveImage(),
    });
  };

  const confirmedRemoveImage = async () => {
    if (!codProducto) return;
    setRemovingImage(true);
    const toastId = toast.loading("Quitando imagen...");
    try {
      const res = await removeProductImage(codProducto);
      if (res.ok) {
        setCurrentImage(null);
        setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
        toast.success("Imagen eliminada exitosamente", {
          id: toastId,
          duration: 2000,
        });
      } else {
        const data = await readJsonSafely(res);
        toast.error(
          getResponseMessage(data, "Error al quitar la imagen") ||
            "Error al quitar la imagen",
          { id: toastId, duration: 2500 },
        );
      }
    } catch {
      toast.error("Error al quitar la imagen", { id: toastId, duration: 2500 });
    } finally {
      setRemovingImage(false);
    }
  };

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProductForm>({
    resolver: createResolver(UpdateProductSchema),
    mode: "onBlur",
  });

  useEffect(() => {
    const controller = renewFetchAbort();
    const toastId = toast.loading("Cargando datos del producto...");

    const fetchProducto = async () => {
      try {
        const response = await apiFetch(`/productos/${codProducto}`, {
          signal: controller.signal,
        });

        const parsed = await parseBackendResponse<{
          nombreProducto?: string;
          descProducto?: string;
          precioProducto?: number;
          stockProducto?: number;
          imagenProducto?: string | null;
        }>(response);

        if (parsed.ok) {
          // Soporte administrativo - imagen de producto
          setCurrentImage(parsed.data?.imagenProducto ?? null);
          reset({
            nombreProducto: parsed.data?.nombreProducto || "",
            descProducto: parsed.data?.descProducto || "",
            precioProducto: parsed.data?.precioProducto ?? 0,
            stockProducto: parsed.data?.stockProducto ?? 0,
          });
          toast.dismiss(toastId);
        } else if (response.status === 404) {
          toast.error("Producto no encontrado", { id: toastId });
          navigate("/Admin/ProductsPage");
        } else {
          toast.error(parsed.message || "Error al cargar los datos del producto", {
            id: toastId,
          });
        }
      } catch (err: unknown) {
        if (handleAbortOrConnectionError(err, toastId, "Error de conexión")) {
          return;
        }
        logger.error("Error fetching producto:", err);
      }
    };

    fetchProducto();
    return abortFetchAbort;
  }, [codProducto, navigate, reset, renewFetchAbort, abortFetchAbort]);

  const onSubmit = async (values: ProductForm) => {
    const controller = renewSubmitAbort();
    const toastId = toast.loading("Actualizando producto...");
    try {
      const res = await apiFetch(`/productos/${codProducto}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
        signal: controller.signal,
      });

      const parsed = await parseBackendResponse(res);
      if (parsed.ok) {
        toast.success(parsed.message || "Producto actualizado exitosamente", {
          id: toastId,
        });

        // Soporte administrativo - imagen de producto: subir después de guardar
        if (file && codProducto) {
          try {
            const uploadRes = await uploadProductImageFile(codProducto, file);
            if (!uploadRes.ok) {
              const uploadData = await readJsonSafely(uploadRes);
              toast.error(
                getResponseMessage(
                  uploadData,
                  "Producto guardado, pero no se pudo subir la imagen",
                ) || "Producto guardado, pero no se pudo subir la imagen",
                { duration: 3000 },
              );
            }
          } catch {
            toast.error("Producto guardado, pero no se pudo subir la imagen", {
              duration: 3000,
            });
          }
        }

        navigate("/Admin/ProductsPage");
      } else {
        toast.error(parsed.message || "Error al actualizar producto", { id: toastId });
      }
    } catch (err: unknown) {
      if (handleAbortOrConnectionError(err, toastId, "Error de conexión")) {
        return;
      }
      logger.error("Error updating producto:", err);
    }
  };

  return (
    <div className={styles.formContainer}>
      <h1 className={styles.pageTitle}>Editar Producto</h1>
      <form onSubmit={handleSubmit(onSubmit)}>
        <fieldset disabled={isSubmitting} style={{ border: "none", padding: 0, margin: 0 }}>
          <div className={styles.formGroup}>
            <label className={styles.formLabel} htmlFor="nombreProducto">
              Nombre del Producto:
            </label>
            <input
              className={styles.formInput}
              type="text"
              id="nombreProducto"
              {...register("nombreProducto")}
              required
            />
            {errors.nombreProducto && (
              <div className={styles.errorMessage}>
                {errors.nombreProducto.message as string}
              </div>
            )}
          </div>

          <div className={styles.formGroup}>
            <label className={styles.formLabel} htmlFor="descProducto">
              Descripción:
            </label>
            <textarea
              className={styles.formTextarea}
              id="descProducto"
              rows={4}
              {...register("descProducto")}
              required
            />
            {errors.descProducto && (
              <div className={styles.errorMessage}>
                {errors.descProducto.message as string}
              </div>
            )}
          </div>

          <div className={styles.formGroup}>
            <label className={styles.formLabel} htmlFor="precioProducto">
              Precio:
            </label>
            <input
              className={styles.formInput}
              type="number"
              id="precioProducto"
              min={0}
              step={0.01}
              {...register("precioProducto", { valueAsNumber: true })}
              required
            />
            {errors.precioProducto && (
              <div className={styles.errorMessage}>
                {errors.precioProducto.message as string}
              </div>
            )}
          </div>

          <div className={styles.formGroup}>
            <label className={styles.formLabel} htmlFor="stockProducto">
              Stock:
            </label>
            <input
              className={styles.formInput}
              type="number"
              id="stockProducto"
              min={0}
              step={1}
              {...register("stockProducto", { valueAsNumber: true })}
              required
            />
            {errors.stockProducto && (
              <div className={styles.errorMessage}>
                {errors.stockProducto.message as string}
              </div>
            )}
          </div>

          {/* Soporte administrativo - imagen de producto */}
          <div className={styles.formGroup}>
            <label className={styles.formLabel} htmlFor="imagenProducto">
              Imagen del producto (JPG, PNG o WEBP, máx. 2 MB):
            </label>
            <ProductImage
              src={previewUrl ?? currentImage}
              alt="Imagen actual del producto"
              className={styles.imagePreview}
              loading="eager"
            />
            <input
              ref={fileInputRef}
              className={styles.formInput}
              type="file"
              id="imagenProducto"
              accept={ACCEPTED_IMAGE_TYPES_ATTR}
              onChange={handleImageChange}
            />
            {currentImage && (
              <button
                type="button"
                className={`${styles.button} ${styles.buttonDanger}`}
                onClick={handleRemoveImage}
                disabled={isSubmitting || removingImage}
              >
                {removingImage ? "Quitando..." : "Quitar imagen"}
              </button>
            )}
          </div>

          <div className={styles.detailsActionButtons}>
            <button
              className={`${styles.button} ${styles.buttonSuccess} ${styles.createButton}`}
              type="submit"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Guardando..." : "Guardar Cambios"}
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              className={`${styles.button} ${styles.buttonPrimary} ${styles.createButton}`}
              onClick={() => navigate("/Admin/ProductsPage")}
            >
              Volver
            </button>
          </div>
        </fieldset>
      </form>
    </div>
  );
};

export default UpdateProducts;
