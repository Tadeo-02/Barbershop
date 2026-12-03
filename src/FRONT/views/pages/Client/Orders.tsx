// GUI2.4.1 - Pedidos Reservados (listado cliente)
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "../../lib/apiFetch";
import { readJsonSafely, unwrapArray } from "../../lib/apiResponse";
import { useAuth } from "../../components/user/AuthContext";
import { isAbortError, useAbortController } from "../../components/shared/useAbortController";
import styles from "./Orders.module.css";

type PedidoItem = {
  nroOrden: string;
  estadoPedido?: string;
  fechaPedido?: string;
  precioTotalConDesc?: number | null;
  precioTotalSinDesc?: number;
};

const Orders = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [pedidos, setPedidos] = useState<PedidoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const { renew, abort } = useAbortController();

  useEffect(() => {
    const load = async () => {
      if (!user?.codUsuario) { setPedidos([]); setLoading(false); return; }
      const controller = renew();
      setLoading(true);
      try {
        // CUU2.4 paso 1 - ver pedidos realizados
        const res = await apiFetch("/pedidos/mis-pedidos", { signal: controller.signal });
        if (res.status === 404) { setPedidos([]); return; }
        const data = await readJsonSafely(res);
        if (!res.ok) { setPedidos([]); return; }
        const list = unwrapArray<PedidoItem>(data, ["data", "pedidos"]);
        setPedidos(Array.isArray(list) ? list : []);
      } catch (e) {
        if (isAbortError(e)) return;
        setPedidos([]);
      } finally {
        setLoading(false);
      }
    };
    void load();
    return abort;
  }, [user?.codUsuario, renew, abort]);

  return (
    <div className={styles.container}>
      <h2 className={styles.title}>Mis Pedidos</h2>
      {loading ? (
        <p className={styles.empty}>Cargando pedidos...</p>
      ) : pedidos.length === 0 ? (
        /* CUU2.4 CA 1.a - sin pedidos */
        <p className={styles.empty}>No tiene pedidos realizados</p>
      ) : (
        <ul className={styles.list}>
          {pedidos.map((p) => (
            <li key={p.nroOrden} className={styles.card} onClick={() => navigate(`/client/orders/${p.nroOrden}`)}>
              <div className={styles.row}><span className={styles.label}>Nro. orden</span><span>{p.nroOrden}</span></div>
              {p.estadoPedido && <div className={styles.row}><span className={styles.label}>Estado</span><span>{p.estadoPedido}</span></div>}
              {p.fechaPedido && <div className={styles.row}><span className={styles.label}>Fecha</span><span>{String(p.fechaPedido).slice(0, 10)}</span></div>}
              <div className={styles.row}><span className={styles.label}>Total</span><span>${p.precioTotalConDesc ?? p.precioTotalSinDesc ?? 0}</span></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default Orders;
