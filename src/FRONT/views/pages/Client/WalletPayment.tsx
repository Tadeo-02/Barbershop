// GUI2.2.4 - Pago con Billetera Virtual
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { apiFetch } from "../../lib/apiFetch";
import { getResponseMessage, readJsonSafely } from "../../lib/apiResponse";
import { useAuth } from "../../components/user/AuthContext";
import {
  isAbortError,
  useAbortController,
} from "../../components/shared/useAbortController";
import {
  esNroOrdenValido,
  formatearNroOrden,
  normalizarNroOrden,
} from "../../../../BACK/lib/pedidos";
import OrderPaidSuccess from "../../components/orders/OrderPaidSuccess";
import styles from "./WalletPayment.module.css";

type PedidoDetalle = {
  nroOrden: string;
  fechaPedido: string;
  estadoPedido: string;
  metodoPago: string | null;
  precioTotalSinDesc: number;
  precioTotalConDesc: number | null;
};

type CobroResultado = {
  nroOrden: string;
  estadoPedido: string;
  metodoPago: string;
};

const REJECTED_MESSAGE =
  "Tu pedido fue guardado. Si no podés realizar tu pago en este momento, volvé más tarde y completalo desde Mis Pedidos. También podés pagar en efectivo.";

const extractData = <T,>(data: unknown): T | null => {
  if (data && typeof data === "object" && "data" in data) {
    return (data as { data?: T }).data ?? null;
  }
  return (data as T) ?? null;
};

const formatMoney = (value: number) => `$${Number(value).toFixed(2)}`;

const WalletPayment = () => {
  const { nroOrden } = useParams<{ nroOrden: string }>();
  const nroOrdenNormalizado = nroOrden ? normalizarNroOrden(nroOrden) : "";
  const nroOrdenValido = esNroOrdenValido(nroOrdenNormalizado);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { renew, abort } = useAbortController();
  const [pedido, setPedido] = useState<PedidoDetalle | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [rejected, setRejected] = useState(false);
  const [resultado, setResultado] = useState<CobroResultado | null>(null);

  useEffect(() => {
    if (!nroOrdenValido) {
      toast.error("Número de orden inválido");
      navigate("/client/orders", { replace: true });
      return;
    }

    const controller = renew();

    const cargar = async () => {
      try {
        const pedidoRes = await apiFetch(`/pedidos/${nroOrdenNormalizado}`, {
          signal: controller.signal,
        });
        const pedidoData = await readJsonSafely(pedidoRes);

        if (!pedidoRes.ok) {
          toast.error(
            getResponseMessage(
              pedidoData,
              "El pedido ya no está disponible para cobrar",
            ) || "El pedido ya no está disponible para cobrar",
          );
          navigate("/client/orders", { replace: true });
          return;
        }

        const detalle = extractData<PedidoDetalle>(pedidoData);
        if (!detalle) {
          toast.error("No se pudo cargar el pedido");
          navigate("/client/orders", { replace: true });
          return;
        }

        // CUU2.2 paso 2 - precondición: Pendiente y con billetera registrada
        if (
          detalle.estadoPedido !== "Pendiente" ||
          detalle.metodoPago !== "Billetera virtual"
        ) {
          toast.error(
            "El pedido no está pendiente de pago con billetera virtual",
          );
          navigate("/client/orders", { replace: true });
          return;
        }

        setPedido(detalle);
      } catch (error) {
        if (isAbortError(error)) return;
        toast.error("Error al cargar el pedido");
        navigate("/client/orders", { replace: true });
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void cargar();

    return abort;
  }, [nroOrdenNormalizado, nroOrdenValido, navigate, renew, abort]);

  const pagar = async () => {
    if (!nroOrdenValido || processing) return;

    setProcessing(true);

    try {
      // CUU2.2 paso 3 - la billetera (mock) procesa el pago
      const res = await apiFetch(
        `/pedidos/${nroOrdenNormalizado}/billetera/pagar`,
        {
          method: "POST",
        },
      );
      const data = await readJsonSafely(res);

      // CUU2.2 CA 3.a - pago rechazado: el pedido sigue Pendiente
      if (!res.ok) {
        if (res.status === 402) {
          setRejected(true);
          return;
        }
        toast.error(
          getResponseMessage(data, "Error al procesar el pago") ||
            "Error al procesar el pago",
        );
        return;
      }

      const cobro = extractData<CobroResultado>(data);
      if (!cobro) {
        toast.error("Error al procesar el pago");
        return;
      }

      // CUU2.2 paso 3 - mensaje exacto del análisis
      setResultado(cobro);
      toast.success("Pedido pagado con Éxito");
    } catch {
      toast.error("Error al procesar el pago");
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className={styles.container}>
        <p className={styles.loading}>Cargando billetera virtual...</p>
      </div>
    );
  }

  if (resultado && pedido) {
    // GUI2.2.3 - Pedido Cobrado
    return (
      <OrderPaidSuccess
        nroOrden={resultado.nroOrden}
        estadoPedido={resultado.estadoPedido}
        metodoPago={resultado.metodoPago}
        fechaPedido={pedido.fechaPedido}
      />
    );
  }

  if (!pedido) {
    return (
      <div className={styles.container}>
        <p className={styles.loading}>Cargando billetera virtual...</p>
      </div>
    );
  }

  const monto = pedido.precioTotalConDesc ?? pedido.precioTotalSinDesc;

  if (rejected) {
    // CUU2.2 CA 3.a - el pedido quedó guardado y sigue Pendiente
    return (
      <div className={styles.container}>
        <div className={styles.walletCard}>
          <div className={styles.walletHeader}>
            <span className={styles.walletLogo}>MechaPay</span>
          </div>

          <h2 className={styles.title}>Pago rechazado</h2>
          <p className={styles.rejectedMessage}>{REJECTED_MESSAGE}</p>

          <div className={styles.actions}>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={() => setRejected(false)}
            >
              Reintentar pago
            </button>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() =>
                navigate(`/client/checkout/${nroOrdenNormalizado}`, {
                  state: { metodoPago: "Efectivo" },
                })
              }
            >
              Pagar en efectivo
            </button>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => navigate("/client/orders")}
            >
              Ir a Mis Pedidos
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <div className={styles.walletCard}>
        <div className={styles.walletHeader}>
          <span className={styles.walletLogo}>MechaPay</span>
          <span className={styles.walletTag}>Pago simulado</span>
        </div>

        <div className={styles.resume}>
          <div className={styles.resumeRow}>
            <span className={styles.resumeLabel}>Nro. de orden</span>
            <strong className={styles.resumeOrder}>
              {formatearNroOrden(pedido.nroOrden)}
            </strong>
          </div>
          <div className={styles.resumeRow}>
            <span className={styles.resumeLabel}>Monto a pagar</span>
            <strong className={styles.resumeAmount}>{formatMoney(monto)}</strong>
          </div>
        </div>

        {/* Campos decorativos: no se validan ni se envían al backend */}
        <div className={styles.field}>
          <label htmlFor="billeteraUsuario">Usuario o email</label>
          <input
            id="billeteraUsuario"
            type="text"
            defaultValue={user?.email ?? ""}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="billeteraPin">PIN</label>
          <input
            id="billeteraPin"
            type="password"
            inputMode="numeric"
            placeholder="••••"
          />
        </div>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.payButton}
            onClick={() => void pagar()}
            disabled={processing}
          >
            {processing ? "Procesando..." : `Pagar ${formatMoney(monto)}`}
          </button>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={() => navigate(`/client/checkout/${nroOrdenNormalizado}`)}
            disabled={processing}
          >
            Volver
          </button>
        </div>
      </div>
    </div>
  );
};

export default WalletPayment;
