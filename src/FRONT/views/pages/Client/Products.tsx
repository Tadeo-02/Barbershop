// GUI2.1.1 - Seleccionar Productos
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { apiFetch } from "../../lib/apiFetch";
import { useCart } from "../../components/cart/CartContext";
// Soporte administrativo - imagen de producto
import ProductImage from "../../components/products/ProductImage";
import { formatMoney } from "../../utils/moneyUtils";
import type { Product } from "../../../types/product";
import styles from "./Products.module.css";

const Products = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [qtyById, setQtyById] = useState<Record<string, number>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const { items, addItem, totalItems } = useCart();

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
  const getDraft = (p: Product) => drafts[p.codProducto] ?? String(getQty(p));

  // CUU2.1 CA [2-3].a.1 - interpretar la cantidad escrita sin corregirla mientras se escribe
  const parseQuantity = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (trimmed === "" || !/^-?\d+$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    if (!Number.isInteger(parsed) || parsed < 1) return null;
    return parsed;
  };

  // CUU2.1 CA [2-3].a.1 - validar y aplicar cantidad solo en blur o Enter
  const applyQuantity = (p: Product, raw: string) => {
    let nextQty = parseQuantity(raw);
    if (nextQty === null) {
      // Inválida o vacía: restaurar la última cantidad válida
      setDrafts((prev) => ({ ...prev, [p.codProducto]: String(getQty(p)) }));
      return;
    }
    if (nextQty > p.stockProducto) {
      nextQty = p.stockProducto;
      toast.error(`Máximo disponible: ${p.stockProducto}`, { id: "product-qty-max" });
    }
    setQtyById((prev) => ({ ...prev, [p.codProducto]: nextQty }));
    setDrafts((prev) => ({ ...prev, [p.codProducto]: String(nextQty) }));
  };

  const handleDraftChange = (codProducto: string, value: string) => {
    setDrafts((prev) => ({ ...prev, [codProducto]: value }));
  };

  // CUU2.1 paso 2 - elegir producto y cantidad
  const handleAdd = (p: Product) => {
    let cantidad = parseQuantity(getDraft(p));
    if (cantidad === null) cantidad = getQty(p);
    if (cantidad > p.stockProducto) {
      cantidad = p.stockProducto;
      toast.error(`Máximo disponible: ${p.stockProducto}`, { id: "product-qty-max" });
    }
    setQtyById((prev) => ({ ...prev, [p.codProducto]: cantidad }));
    setDrafts((prev) => ({ ...prev, [p.codProducto]: String(cantidad) }));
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

  const totalSinDesc = items.reduce((acc, item) => acc + item.precioProducto * item.cantidad, 0);

  if (loading) return <div className={styles.container}><p>Cargando productos...</p></div>;

  return (
    <div className={`${styles.container} ${items.length > 0 ? styles.withCartBar : ""}`}>
      <h2 className={styles.title}>Productos</h2>
      {products.length === 0 ? (
        <p className={styles.empty}>No hay productos disponibles</p>
      ) : (
        <ul className={styles.list}>
          {products.map((p) => (
            <li key={p.codProducto} className={styles.card}>
              {/* Soporte administrativo - imagen de producto // CUU2.1 paso 1 */}
              <ProductImage
                src={p.imagenProducto}
                alt={p.nombreProducto}
                className={styles.productImage}
                loading="lazy"
              />
              <div className={styles.info}>
                <div className={styles.name}>{p.nombreProducto}</div>
                <div className={styles.desc}>{p.descProducto}</div>
                <div className={styles.meta}>{formatMoney(p.precioProducto)} · Stock: {p.stockProducto}</div>
              </div>
              <div className={styles.actions}>
                <input
                  type="number"
                  min={1}
                  max={p.stockProducto}
                  value={getDraft(p)}
                  onChange={(e) => handleDraftChange(p.codProducto, e.target.value)}
                  onBlur={() => applyQuantity(p, getDraft(p))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      applyQuantity(p, getDraft(p));
                    }
                  }}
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
      {/* GUI2.1.1 - acceso fijo al carrito desde el catálogo */}
      {items.length > 0 && (
        <div className={styles.cartBar}>
          <div className={styles.cartBarInfo}>
            <span className={styles.cartBarCount}>{totalItems} producto{totalItems === 1 ? "" : "s"}</span>
            <span className={styles.cartBarTotal}>Total sin descuento: {formatMoney(totalSinDesc)}</span>
          </div>
          <Link to="/client/cart" className={styles.cartBarButton}>
            Ver carrito
          </Link>
        </div>
      )}
    </div>
  );
};

export default Products;
