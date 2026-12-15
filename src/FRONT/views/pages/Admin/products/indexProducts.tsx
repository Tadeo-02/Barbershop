import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import styles from "./products.module.css";
import toast from "react-hot-toast";
import { showConfirmActionToast } from "../../../components/Admin/confirmActionToast";
// Soporte administrativo - imagen de producto
import ProductImage from "../../../components/products/ProductImage";
import { apiFetch } from "../../../lib/apiFetch";
import { getResponseMessage, readJsonSafely } from "../../../lib/apiResponse";
import { formatMoney } from "../../../utils/moneyUtils";
import type { Product } from "../../../../types/product";
import logger from "../../../lib/logger";

const IndexProducts = () => {
  const [productos, setProductos] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProductos = async () => {
      try {
        const res = await apiFetch("/productos");
        const data = await res.json();
        setProductos(Array.isArray(data) ? data : []);
      } catch (error) {
        logger.error("Error al obtener productos:", error);
        toast.error("Error al cargar los productos", { duration: 2000 });
      } finally {
        setLoading(false);
      }
    };

    fetchProductos();
  }, []);

  if (loading) {
    return <div className={styles.loadingState}>Cargando productos...</div>;
  }

  const handleDelete = async (codProducto: string) => {
    showConfirmActionToast({
      title: "¿Estás seguro de que querés borrar este producto?",
      confirmLabel: "Eliminar",
      confirmColor: "danger",
      onConfirm: () => confirmedDelete(codProducto),
    });
  };

  const confirmedDelete = async (codProducto: string) => {
    const toastId = toast.loading("Eliminando producto...");
    try {
      const res = await apiFetch(`/productos/${codProducto}`, {
        method: "DELETE",
      });

      if (res.ok) {
        toast.success("Producto eliminado correctamente", { id: toastId, duration: 2000 });
        setProductos((prev) =>
          prev.filter((producto) => producto.codProducto !== codProducto),
        );
        return;
      }

      const data = await readJsonSafely(res);
      const message =
        getResponseMessage(data, "Error al borrar el producto") ||
        "Error al borrar el producto";
      toast.error(message, { id: toastId, duration: 2500 });
    } catch (error) {
      logger.error("Error al borrar producto:", error);
      toast.error("Error al borrar el producto", { id: toastId, duration: 2000 });
    }
  };

  return (
    <div className={styles.indexProducts}>
      <h2>Gestión de Productos</h2>
      <div className={styles.createButtonWrapper}>
        <Link
          to="createProducts"
          className={`${styles.button} ${styles.buttonSuccess} ${styles.createButton}`}
        >
          CREAR PRODUCTO
        </Link>
      </div>

      {productos.length === 0 ? (
        <div className={styles.emptyState}>
          <p>No hay productos disponibles.</p>
        </div>
      ) : (
        <ul>
          {productos.map((producto, idx) => (
            <li key={producto.codProducto || idx}>
              <ProductImage
                src={producto.imagenProducto}
                alt={producto.nombreProducto}
                className={styles.productThumb}
              />
              <div className={styles.productInfo}>
                <div className={styles.productTitle}>{producto.nombreProducto}</div>
                <div className={styles.productDescription}>{producto.descProducto}</div>
                <div className={styles.productMeta}>
                  Precio: {formatMoney(producto.precioProducto)} | Stock: {producto.stockProducto}
                </div>
              </div>
              <div className={styles.actionButtons}>
                <Link
                  to={`/Admin/ProductsPage/updateProducts/${producto.codProducto}`}
                  className={`${styles.button} ${styles.buttonPrimary}`}
                >
                  Modificar
                </Link>
                <button
                  className={`${styles.button} ${styles.buttonDanger}`}
                  onClick={() => handleDelete(producto.codProducto)}
                >
                  Eliminar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default IndexProducts;
