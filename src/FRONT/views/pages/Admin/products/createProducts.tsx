// Soporte administrativo - imagen de producto
import React, { useRef } from "react";
import { useNavigate } from "react-router-dom";
import styles from "./products.module.css";
import toast from "react-hot-toast";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ProductSchema } from "../../../../../BACK/Schemas/productsSchema";
import { useAbortController } from "../../../components/shared/useAbortController";
import ProductImage from "../../../components/products/ProductImage";
import { apiFetch } from "../../../lib/apiFetch";
import { createResolver } from "../../../lib/zodFormResolver";
import { handleAbortOrConnectionError } from "../../../lib/toastUtils";
import { getResponseMessage, readJsonSafely } from "../../../lib/apiResponse";
import logger from "../../../lib/logger";
import {
  ACCEPTED_IMAGE_TYPES_ATTR,
  uploadProductImageFile,
  useProductImagePreview,
  validateProductImageFile,
} from "./productImageUtils";

const CreateProductSchema = ProductSchema.pick({
  nombreProducto: true,
  descProducto: true,
  precioProducto: true,
  stockProducto: true,
});

type CreateProductForm = z.infer<typeof CreateProductSchema>;

const CreateProducts: React.FC = () => {
  const navigate = useNavigate();
  const { renew: renewSubmitAbort } = useAbortController();
  const { file, setFile, previewUrl } = useProductImagePreview();
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
  } = useForm<CreateProductForm>({
    resolver: createResolver(CreateProductSchema),
    mode: "onBlur",
    defaultValues: {
      precioProducto: 0,
      stockProducto: 0,
    },
  });

  const onSubmit = async (values: CreateProductForm) => {
    const controller = renewSubmitAbort();
    const toastId = toast.loading("Creando Producto...");
    try {
      const res = await apiFetch("/productos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
        signal: controller.signal,
      });

      if (res.ok) {
        const data = await readJsonSafely(res);
        const created = data as { products?: { codProducto?: string } };
        const codProducto = created?.products?.codProducto;

        toast.success("Producto creado exitosamente", { id: toastId, duration: 2000 });

        // Soporte administrativo - imagen de producto: subir después de guardar
        if (file) {
          if (codProducto) {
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
              toast.error(
                "Producto guardado, pero no se pudo subir la imagen",
                { duration: 3000 },
              );
            }
          } else {
            toast.error("Producto guardado, pero no se pudo subir la imagen", {
              duration: 3000,
            });
          }
        }

        reset();
        setFile(null);
        setTimeout(() => navigate("/Admin/ProductsPage"), 600);
      } else {
        const data = await readJsonSafely(res);
        const message =
          getResponseMessage(data, "Error al crear producto") ||
          "Error al crear producto";
        toast.error(message, { id: toastId, duration: 2000 });
      }
    } catch (err: unknown) {
      if (handleAbortOrConnectionError(err, toastId, "Error de conexión con el servidor")) {
        return;
      }
      logger.error("Error en handleSubmit:", err);
    }
  };

  return (
    <div className={styles.formContainer}>
      <h1 className={styles.pageTitle}>Crear Nuevo Producto</h1>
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
              placeholder="Ej: Cera para cabello"
              required
            />
            {errors.nombreProducto && (
              <div className={styles.errorMessage}>{errors.nombreProducto.message}</div>
            )}
          </div>

          <div className={styles.formGroup}>
            <label className={styles.formLabel} htmlFor="descProducto">
              Descripción:
            </label>
            <textarea
              className={styles.formTextarea}
              id="descProducto"
              {...register("descProducto")}
              placeholder="Describe el producto..."
              rows={4}
              required
            />
            {errors.descProducto && (
              <div className={styles.errorMessage}>{errors.descProducto.message}</div>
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
              <div className={styles.errorMessage}>{errors.precioProducto.message}</div>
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
              <div className={styles.errorMessage}>{errors.stockProducto.message}</div>
            )}
          </div>

          {/* Soporte administrativo - imagen de producto */}
          <div className={styles.formGroup}>
            <label className={styles.formLabel} htmlFor="imagenProducto">
              Imagen del producto (JPG, PNG o WEBP, máx. 2 MB):
            </label>
            <input
              ref={fileInputRef}
              className={styles.formInput}
              type="file"
              id="imagenProducto"
              accept={ACCEPTED_IMAGE_TYPES_ATTR}
              onChange={handleImageChange}
            />
            {previewUrl && (
              <ProductImage
                src={previewUrl}
                alt="Vista previa de la imagen del producto"
                className={styles.imagePreview}
                loading="eager"
              />
            )}
          </div>

          <div className={styles.detailsActionButtons}>
            <button
              className={`${styles.button} ${styles.buttonSuccess}`}
              type="submit"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Creando..." : "Guardar Producto"}
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              className={`${styles.button} ${styles.buttonPrimary}`}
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

export default CreateProducts;
