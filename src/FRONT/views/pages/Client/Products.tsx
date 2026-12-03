// GUI2.1.1 - Seleccionar Productos
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { apiFetch } from "../../lib/apiFetch";
import { useCart } from "../../components/cart/CartContext";
import type { Product } from "../../../types/product";
import styles from "./Products.module.css";

const Products = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [qtyById, setQtyById] = useState<Record<string, number>>({});
  const { addItem } = useCart();

  useEffect(() => {
    const load = async () => {
      try {
        // CUU2.1 paso 1 - ver productos (nombreProducto, descProducto, precioProducto, stockProducto)
        const res = await apiFetch("/productos");
        const data = await res.json();
        const list = Array.isArray(data) ? (data as Product[]) : [];
        setProducts(list.filter((p) => p.stockProducto > 0));
      } catch {
        toast.error("Error al cargar productos");
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const getQty = (p: Product) => Math.max(1, Math.min(qtyById[p.codProducto] ?? 1, p.stockProducto));

  // CUU2.1 paso 2 - elegir producto y cantidad
  const handleAdd = (p: Product) => {
    const cantidad = getQty(p);
    addItem(
      {
        codProducto: p.codProducto,
        nombreProducto: p.nombreProducto,
        descProducto: p.descProducto,
        precioProducto: p.precioProducto,
        stockProducto: p.stockProducto,
      },
      cantidad,
    );
    toast.success("Producto agregado al carrito");
  };

  if (loading) return <div className={styles.container}><p>Cargando productos...</p></div>;

  return (
    <div className={styles.container}>
      <h2 className={styles.title}>Productos</h2>
      {products.length === 0 ? (
        <p className={styles.empty}>No hay productos disponibles</p>
      ) : (
        <ul className={styles.list}>
          {products.map((p) => (
            <li key={p.codProducto} className={styles.card}>
              <div className={styles.info}>
                <div className={styles.name}>{p.nombreProducto}</div>
                <div className={styles.desc}>{p.descProducto}</div>
                <div className={styles.meta}>${p.precioProducto} · Stock: {p.stockProducto}</div>
              </div>
              <div className={styles.actions}>
                <input
                  type="number"
                  min={1}
                  max={p.stockProducto}
                  value={getQty(p)}
                  onChange={(e) =>
                    setQtyById((prev) => ({
                      ...prev,
                      [p.codProducto]: Math.max(1, Math.min(Number(e.target.value) || 1, p.stockProducto)),
                    }))
                  }
                  className={styles.qtyInput}
                  aria-label={`Cantidad para ${p.nombreProducto}`}
                />
                <button className={styles.addButton} onClick={() => handleAdd(p)}>
                  Agregar al carrito
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default Products;
