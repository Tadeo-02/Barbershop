// GUI2.2.3 - Pedido Cobrado
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import {
  fechaLimiteRetiro,
  formatearNroOrden,
} from "../../../../BACK/lib/pedidos";
import styles from "./OrderPaidSuccess.module.css";

type Props = {
  nroOrden: string;
  estadoPedido: string;
  metodoPago: string | null;
  fechaPedido: string;
};

const OrderPaidSuccess = ({
  nroOrden,
  estadoPedido,
  metodoPago,
  fechaPedido,
}: Props) => {
  const fechaLimite = fechaLimiteRetiro(new Date(fechaPedido));
  const fechaLimiteTexto = fechaLimite.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  });

  const copiarNroOrden = async () => {
    try {
      await navigator.clipboard.writeText(formatearNroOrden(nroOrden));
      toast.success("Número de orden copiado");
    } catch {
      toast.error("No se pudo copiar el número de orden");
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.successCard}>
        <h2 className={styles.title}>Pedido Cobrado</h2>

        <div className={styles.orderNumberBox}>
          <span className={styles.orderNumberLabel}>Nro. de orden</span>
          <strong className={styles.orderNumber}>
            {formatearNroOrden(nroOrden)}
          </strong>
          <button
            type="button"
            className={styles.copyButton}
            onClick={copiarNroOrden}
          >
            Copiar número
          </button>
        </div>

        <div className={styles.successRow}>
          <span className={styles.successLabel}>Estado del pedido</span>
          <span className={styles.successValue}>{estadoPedido}</span>
        </div>

        {fechaLimiteTexto && (
          <div className={styles.successRow}>
            <span className={styles.successLabel}>Fecha límite de retiro</span>
            <span className={styles.successValue}>{fechaLimiteTexto}</span>
          </div>
        )}

        {/* CUU2.2 CA 2.a - leyenda según método de pago */}
        <p className={styles.legend}>
          {metodoPago === "Efectivo"
            ? "Pagás al retirar"
            : "Presentá este número en la sucursal"}
        </p>

        <Link to="/client/orders" className={styles.ordersLink}>
          Ir a Mis Pedidos
        </Link>
      </div>
    </div>
  );
};

export default OrderPaidSuccess;
