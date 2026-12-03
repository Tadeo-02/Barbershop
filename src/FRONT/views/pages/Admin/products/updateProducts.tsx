import React, { useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import styles from "./products.module.css";
import toast from "react-hot-toast";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ProductSchema } from "../../../../../BACK/Schemas/productsSchema";
import { useAbortController } from "../../../components/shared/useAbortController";
import { apiFetch } from "../../../lib/apiFetch";
import { createResolver } from "../../../lib/zodFormResolver";
import { handleAbortOrConnectionError } from "../../../lib/toastUtils";
import { parseBackendResponse } from "../../../lib/backendResponse";
import logger from "../../../lib/logger";

const UpdateProductSchema = ProductSchema.omit({
  codProducto: true,
});

type ProductForm = z.infer<typeof UpdateProductSchema>;

const UpdateProducts: React.FC = () => {
  const { codProducto } = useParams<{ codProducto: string }>();
  const navigate = useNavigate();
  const { renew: renewFetchAbort, abort: abortFetchAbort } = useAbortController();
  const { renew: renewSubmitAbort } = useAbortController();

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
        }>(response);

        if (parsed.ok) {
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
