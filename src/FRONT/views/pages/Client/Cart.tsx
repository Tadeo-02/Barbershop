// GUI2.1.2 - Listado Pedido
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { apiFetch } from "../../lib/apiFetch";
import { getResponseMessage, readJsonSafely } from "../../lib/apiResponse";
import { useCart } from "../../components/cart/CartContext";
// Soporte administrativo - imagen de producto
import ProductImage from "../../components/products/ProductImage";
import { formatMoney } from "../../utils/moneyUtils";
import { isAbortError, useAbortController } from "../../components/shared/useAbortController";
import type { OrderResumen } from "../../../types/order";
import type { Product } from "../../../types/product";
import styles from "./Cart.module.css";

const Cart = () => {
  const { items, setQuantity, removeItem, clear, syncStock } = useCart();
  const [resumen, setResumen] = useState<OrderResumen | null>(null);
  const [loading, setLoading] = useState(false); // solo primera carga
  const [refreshing, setRefreshing] = useState(false); // recálculo discreto
  const [confirming, setConfirming] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const navigate = useNavigate();
  const { renew: renewResumenAbort, abort: abortResumenAbort } = useAbortController();
  const requestSeq = useRef(0);
  const hasLoadedOnce = useRef(false);

  // Mantener borradores en sync con items; no tocar borradores de otras líneas al quitar una
  useEffect(() => {
    setDrafts((prev) => {
      const next: Record<string, string> = {};
      for (const item of items) {
        next[item.codProducto] = prev[item.codProducto] ?? String(item.cantidad);
      }
      return next;
    });
  }, [items]);

  const loadResumen = async (opts?: { silent?: boolean; signal?: AbortSignal; seq?: number }) => {
    const silent = opts?.silent ?? false;
    if (items.length === 0) {
      setResumen(null);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    if (!silent && !hasLoadedOnce.current) setLoading(true);
    else setRefreshing(true);
    try {
      // CUU2.1 paso 3 - solicitar mostrarCompra
      const res = await apiFetch("/pedidos/resumen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lineas: items.map((i) => ({ codProducto: i.codProducto, cantidad: i.cantidad })) }),
        signal: opts?.signal,
      });
      const data = await readJsonSafely(res);
      // Ignorar respuestas viejas
      if (opts?.seq !== undefined && opts.seq !== requestSeq.current) return;
      if (!res.ok) {
        const msg = getResponseMessage(data, "Error al cargar el carrito") || "Error al cargar el carrito";
        // CUU2.1 CA 1.a (CUR02) - sin stock
        toast.error(msg);
        return;
      }
      const payload = (data as { data?: OrderResumen })?.data ?? (data as OrderResumen);
      setResumen(payload);
      hasLoadedOnce.current = true;
    } catch (err) {
      if (isAbortError(err)) return;
      if (opts?.seq !== undefined && opts.seq !== requestSeq.current) return;
      toast.error("Error al cargar el carrito");
    } finally {
      if (opts?.seq === undefined || opts.seq === requestSeq.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  const itemsKey = JSON.stringify(items.map((i) => [i.codProducto, i.cantidad]));
  useEffect(() => {
    const controller = renewResumenAbort();
    const seq = ++requestSeq.current;
    void loadResumen({ silent: hasLoadedOnce.current, signal: controller.signal, seq });
    return abortResumenAbort;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey]);

  // CUU2.1 CA [2-3].a.1 - aplicar cambio de cantidad (blur/Enter/+/-)
  const applyQuantity = (codProducto: string, raw: string, stockProducto: number, currentQty: number) => {
    const trimmed = raw.trim();
    let nextQty: number | null = null;
    if (trimmed === "" || !/^-?\d+$/.test(trimmed)) {
      nextQty = null;
    } else {
      const parsed = Number(trimmed);
      if (!Number.isInteger(parsed) || parsed < 1) nextQty = null;
      else nextQty = parsed;
    }

    if (nextQty === null) {
      setDrafts((prev) => ({ ...prev, [codProducto]: String(currentQty) }));
      return;
    }

    if (nextQty > stockProducto) {
      nextQty = stockProducto;
      toast.error(`Máximo disponible: ${stockProducto}`);
    }

    setDrafts((prev) => ({ ...prev, [codProducto]: String(nextQty) }));
    if (nextQty !== currentQty) {
      setQuantity(codProducto, nextQty);
      toast.success("Cambio realizado con éxito", { id: "cart-qty-change" });
    }
  };

  const handleDraftChange = (codProducto: string, value: string) => {
    setDrafts((prev) => ({ ...prev, [codProducto]: value }));
  };

  const handleStep = (codProducto: string, delta: number, stockProducto: number, currentQty: number) => {
    const next = Math.max(1, Math.min(currentQty + delta, stockProducto));
    setDrafts((prev) => ({ ...prev, [codProducto]: String(next) }));
    if (next !== currentQty) {
      setQuantity(codProducto, next);
      toast.success("Cambio realizado con éxito", { id: "cart-qty-change" });
    }
  };

  // CUU2.1 CA 1.a (CUR02) - reconciliar el carrito con el stock real del backend
  const reconcileCart = async () => {
    try {
      const res = await apiFetch("/productos");
      const data = await readJsonSafely(res);
      if (!res.ok) return;
      const list = Array.isArray(data) ? (data as Product[]) : [];
      syncStock(
        list.map((p) => ({ codProducto: p.codProducto, stockProducto: p.stockProducto })),
      );
    } catch {
      // Si falla la consulta, se conserva el carrito actual
    }
  };

  // CUU2.1 paso 4 - confirmar compra
  const handleConfirm = async () => {
    if (items.length === 0) return;
    setConfirming(true);
    try {
      const res = await apiFetch("/pedidos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lineas: items.map((i) => ({ codProducto: i.codProducto, cantidad: i.cantidad })) }),
      });
      const data = await readJsonSafely(res);
      if (!res.ok) {
        const msg = getResponseMessage(data, "Error al confirmar la compra") || "Error al confirmar la compra";
        // CUU2.1 CA 1.a (CUR02) - sin stock: avisar y dejar el carrito consistente
        if (res.status === 409) {
          toast.error(msg, { id: "cart-no-stock" });
          await reconcileCart();
          return;
        }
        toast.error(msg);
        const controller = renewResumenAbort();
        const seq = ++requestSeq.current;
        await loadResumen({ silent: true, signal: controller.signal, seq });
        return;
      }
      const payload = (data as { data?: { nroOrden: string } })?.data ?? (data as { nroOrden: string });
      clear();
      navigate(`/client/checkout/${payload.nroOrden}`);
    } catch {
      toast.error("Error al confirmar la compra");
    } finally {
      setConfirming(false);
    }
  };

  if (loading && !hasLoadedOnce.current) return <div className={styles.container}><p>Cargando carrito...</p></div>;

  return (
    <div className={styles.container}>
      <h2 className={styles.title}>Listado Pedido</h2>{/* GUI2.1.2 */}
      <Link to="/client/products" className={styles.continueLink}>← Seguir comprando</Link>
      {items.length === 0 ? (
        <p className={styles.empty}>Tu carrito está vacío.</p>
      ) : (
        <>
          <ul className={styles.list}>
            {(resumen?.lineas ?? []).map((l) => {
              const cartItem = items.find((i) => i.codProducto === l.codProducto);
              const stockProducto = cartItem?.stockProducto ?? 99;
              const currentQty = cartItem?.cantidad ?? l.cantidadProd;
              const draft = drafts[l.codProducto] ?? String(currentQty);
              return (
                <li key={l.codProducto} className={styles.row}>
                  {/* Soporte administrativo - imagen de producto */}
                  <ProductImage
                    src={l.imagenProducto}
                    alt={l.nombreProducto}
                    className={styles.thumb}
                    loading="lazy"
                  />
                  <div className={styles.info}>
                    <div className={styles.name}>{l.nombreProducto}</div>
                    <div className={styles.desc}>{l.descProducto}</div>
                    <div className={styles.meta}>{formatMoney(l.precioProducto)} x {l.cantidadProd} = {formatMoney(l.subtotal)}</div>
                  </div>
                  <div className={styles.actions}>
                    <div className={styles.qtyControl}>
                      <button
                        type="button"
                        className={styles.qtyBtn}
                        onClick={() => handleStep(l.codProducto, -1, stockProducto, currentQty)}
                        aria-label={`Disminuir cantidad de ${l.nombreProducto}`}
                        disabled={currentQty <= 1}
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={stockProducto}
                        value={draft}
                        onChange={(e) => handleDraftChange(l.codProducto, e.target.value)}
                        onBlur={() => applyQuantity(l.codProducto, draft, stockProducto, currentQty)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            applyQuantity(l.codProducto, draft, stockProducto, currentQty);
                          }
                        }}
                        className={styles.qtyInput}
                        aria-label={`Cantidad de ${l.nombreProducto}`}
                      />
                      <button
                        type="button"
                        className={styles.qtyBtn}
                        onClick={() => handleStep(l.codProducto, 1, stockProducto, currentQty)}
                        aria-label={`Aumentar cantidad de ${l.nombreProducto}`}
                        disabled={currentQty >= stockProducto}
                      >
                        +
                      </button>
                    </div>
                    <button className={styles.remove} onClick={() => removeItem(l.codProducto)}>Quitar</button>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className={`${styles.totals} ${refreshing ? styles.totalsRefreshing : ""}`}>
            {/* CUU2.1 CA 3.a - descuento de la categoría vigente */}
            {resumen && resumen.descuentoProducto > 0 && (
              <div className={styles.discountLine}>
                <span>Descuento categoría {resumen.nombreCategoria} ({resumen.descuentoProducto}%)</span>
              </div>
            )}
            {resumen?.precioTotalConDesc != null ? (
              <>
                <div className={styles.totalLine}><span>Total sin descuento:</span><span>{formatMoney(resumen.precioTotalSinDesc)}</span></div>
                <div className={styles.totalLineStrong}><span>Total con descuento:</span><span>{formatMoney(resumen.precioTotalConDesc)}</span></div>
              </>
            ) : (
              <div className={styles.totalLineStrong}><span>Total:</span><span>{formatMoney(resumen?.precioTotalSinDesc ?? 0)}</span></div>
            )}
            {refreshing && <div className={styles.refreshHint}>Actualizando...</div>}
          </div>
          <button className={styles.confirmButton} onClick={handleConfirm} disabled={confirming || items.length === 0}>
            {confirming ? "Confirmando..." : "Confirmar compra"}
          </button>
        </>
      )}
    </div>
  );
};

export default Cart;
