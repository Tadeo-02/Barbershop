// GUI2.4.1 - Pedidos Reservados / GUI2.4.2 - Detalles Pedido
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { useAuth } from "../../components/user/AuthContext";
import {
  isAbortError,
  useAbortController,
} from "../../components/shared/useAbortController";
import { apiFetch } from "../../lib/apiFetch";
import {
  getResponseMessage,
  readJsonSafely,
  unwrapArray,
} from "../../lib/apiResponse";
import { handleAbortOrConnectionError } from "../../lib/toastUtils";
import { formatDate, formatTime } from "../../utils/dateUtils";
import {
  esNroOrdenValido,
  fechaLimiteRetiro,
  formatearNroOrden,
  normalizarNroOrden,
} from "../../../../BACK/lib/pedidos";
import styles from "./Orders.module.css";

type PedidoItem = {
  nroOrden: string;
  fechaPedido: string;
  horaPedido: string;
  estadoPedido: string;
  metodoPago: string | null;
  precioTotalSinDesc: number;
  precioTotalConDesc: number | null;
};

type PedidoLinea = {
  codProducto: string;
  nombreProducto: string;
  descProducto?: string;
  cantidadProd: number;
  precioUnitario: number;
  precioProducto?: number;
  subtotal: number;
};

type PedidoDetalle = PedidoItem & {
  codSucursal: string | null;
  nombreEncargado: string | null;
  apellidoEncargado: string | null;
  telefonoEncargado: string | null;
  sucursal: { codSucursal: string; calle: string; altura: number } | null;
  lineas: PedidoLinea[];
};

const CANCEL_TOAST_ID = "cancelar-pedido";

const formatMoney = (value: number) => `$${Number(value).toFixed(2)}`;

const extractData = <T,>(data: unknown): T | null => {
  if (data && typeof data === "object" && "data" in data) {
    return (data as { data?: T }).data ?? null;
  }
  return (data as T) ?? null;
};

const getStatusClass = (estado: string): string => {
  switch (estado) {
    case "Pendiente":
      return styles.statusPendiente;
    case "Pagado":
      return styles.statusPagado;
    case "Cancelado":
      return styles.statusCancelado;
    case "Retirado":
      return styles.statusRetirado;
    default:
      return styles.statusPendiente;
  }
};

// CUU2.4 - un pedido Pendiente con billetera (o sin método) puede completar el pago
const puedeCompletarPago = (pedido: PedidoItem): boolean =>
  pedido.estadoPedido === "Pendiente" &&
  (pedido.metodoPago == null ||
    pedido.metodoPago === "" ||
    pedido.metodoPago === "Billetera virtual");

// CUU2.4 - un pedido Pendiente en efectivo se paga al retirar
const pagaAlRetirar = (pedido: PedidoItem): boolean =>
  pedido.estadoPedido === "Pendiente" && pedido.metodoPago === "Efectivo";

const copiarNroOrden = async (nroOrden: string) => {
  try {
    await navigator.clipboard.writeText(formatearNroOrden(nroOrden));
    toast.success("Número de orden copiado");
  } catch {
    toast.error("No se pudo copiar el número de orden");
  }
};

const Totales = ({
  sinDesc,
  conDesc,
}: {
  sinDesc: number;
  conDesc: number | null;
}) => (
  <>
    {conDesc != null ? (
      <>
        <div className={styles.row}>
          <span className={styles.label}>Total sin descuento</span>
          <span>{formatMoney(sinDesc)}</span>
        </div>
        <div className={styles.row}>
          <span className={styles.label}>Total con descuento</span>
          <span className={styles.totalStrong}>{formatMoney(conDesc)}</span>
        </div>
      </>
    ) : (
      <div className={styles.row}>
        <span className={styles.label}>Total</span>
        <span className={styles.totalStrong}>{formatMoney(sinDesc)}</span>
      </div>
    )}
  </>
);

// GUI2.4.1 - Pedidos Reservados
const OrdersList = () => {
  const { user } = useAuth();
  const [pedidos, setPedidos] = useState<PedidoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const { renew, abort } = useAbortController();

  useEffect(() => {
    const load = async () => {
      if (!user?.codUsuario) {
        setPedidos([]);
        setLoading(false);
        return;
      }

      const controller = renew();
      setLoading(true);
      setLoadError(false);

      try {
        // CUU2.4 paso 1 - ver pedidos realizados
        const res = await apiFetch("/pedidos/mis-pedidos", {
          signal: controller.signal,
        });
        const data = await readJsonSafely(res);

        if (!res.ok) {
          setLoadError(true);
          toast.error(
            getResponseMessage(data, "Error al cargar los pedidos") ??
              "Error al cargar los pedidos",
          );
          return;
        }

        const list = unwrapArray<PedidoItem>(data, ["data", "pedidos"]);
        setPedidos(Array.isArray(list) ? list : []);
      } catch (error) {
        if (isAbortError(error)) return;
        setLoadError(true);
        handleAbortOrConnectionError(
          error,
          undefined,
          "Error de conexión al cargar los pedidos",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void load();
    return abort;
  }, [user?.codUsuario, renew, abort]);

  return (
    <div className={styles.container}>
      <h2 className={styles.title}>Mis Pedidos</h2>

      {loading ? (
        <p className={styles.loading}>Cargando pedidos...</p>
      ) : loadError ? (
        <p className={styles.empty}>No se pudieron cargar los pedidos.</p>
      ) : pedidos.length === 0 ? (
        /* CUU2.4 CA 1.a - no tiene pedidos realizados */
        <p className={styles.empty}>No tiene pedidos realizados</p>
      ) : (
        <ul className={styles.list}>
          {pedidos.map((pedido) => (
            <li key={pedido.nroOrden} className={styles.card}>
              <div className={styles.cardHeader}>
                <span className={styles.orderNumber}>
                  {formatearNroOrden(pedido.nroOrden)}
                </span>
                <button
                  type="button"
                  className={styles.copyButton}
                  onClick={() => void copiarNroOrden(pedido.nroOrden)}
                >
                  Copiar
                </button>
              </div>

              <div className={styles.row}>
                <span className={styles.label}>Fecha</span>
                <span>
                  {formatDate(pedido.fechaPedido)} {formatTime(pedido.horaPedido)}
                </span>
              </div>

              <div className={styles.row}>
                <span className={styles.label}>Estado</span>
                <span
                  className={`${styles.statusBadge} ${getStatusClass(
                    pedido.estadoPedido,
                  )}`}
                >
                  {pedido.estadoPedido}
                </span>
              </div>

              <div className={styles.row}>
                <span className={styles.label}>Método de pago</span>
                <span>{pedido.metodoPago ?? "Sin elegir"}</span>
              </div>

              <Totales
                sinDesc={pedido.precioTotalSinDesc}
                conDesc={pedido.precioTotalConDesc}
              />

              <div className={styles.cardActions}>
                <Link
                  to={`/client/orders/${pedido.nroOrden}`}
                  className={styles.detailButton}
                >
                  Ver detalles
                </Link>
                {puedeCompletarPago(pedido) && (
                  <Link
                    to={`/client/checkout/${pedido.nroOrden}`}
                    className={styles.primaryButton}
                  >
                    Completar pago
                  </Link>
                )}
                {pagaAlRetirar(pedido) && (
                  <span className={styles.legend}>
                    Pagás al retirar en la sucursal
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

// GUI2.4.2 - Detalles Pedido
const OrderDetail = ({ nroOrden }: { nroOrden: string }) => {
  const navigate = useNavigate();
  const nroOrdenNormalizado = normalizarNroOrden(nroOrden);
  const nroOrdenValido = esNroOrdenValido(nroOrdenNormalizado);
  const [pedido, setPedido] = useState<PedidoDetalle | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelando, setCancelando] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const { renew, abort } = useAbortController();

  useEffect(() => {
    if (!nroOrdenValido) {
      toast.error("Número de orden inválido");
      navigate("/client/orders", { replace: true });
      return;
    }

    const controller = renew();

    const load = async () => {
      setLoading(true);

      try {
        // CUU2.4 paso 2 - ver detalle del pedido elegido
        const res = await apiFetch(`/pedidos/${nroOrdenNormalizado}`, {
          signal: controller.signal,
        });
        const data = await readJsonSafely(res);

        if (!res.ok) {
          toast.error(
            getResponseMessage(data, "No se pudo cargar el pedido") ??
              "No se pudo cargar el pedido",
          );
          navigate("/client/orders", { replace: true });
          return;
        }

        const detalle = extractData<PedidoDetalle>(data);
        if (!detalle) {
          toast.error("No se pudo cargar el pedido");
          navigate("/client/orders", { replace: true });
          return;
        }

        setPedido(detalle);
      } catch (error) {
        if (isAbortError(error)) return;
        handleAbortOrConnectionError(
          error,
          undefined,
          "Error de conexión al cargar el pedido",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void load();
    return abort;
  }, [nroOrdenNormalizado, nroOrdenValido, navigate, renew, abort, reloadKey]);

  const recargar = () => setReloadKey((key) => key + 1);

  // GUI2.4.3 - Confirmar Cancelación Pedido
  const confirmarCancelacion = () => {
    if (!pedido || cancelando) return;

    toast(
      (t) => (
        <div className={styles.modalContainer}>
          <p className={styles.modalTitle}>
            ¿Estás seguro de que deseas cancelar este pedido?
          </p>
          <div className={styles.modalButtons}>
            <button
              onClick={() => toast.dismiss(t.id)}
              className={styles.buttonCancel}
            >
              Atrás
            </button>
            <button
              onClick={() => {
                toast.dismiss(t.id);
                void cancelarPedido();
              }}
              className={styles.buttonConfirm}
            >
              Cancelar
            </button>
          </div>
        </div>
      ),
      {
        duration: Infinity,
        style: {
          minWidth: "350px",
          padding: "24px",
        },
      },
    );
  };

  const cancelarPedido = async () => {
    if (!pedido || cancelando) return;

    setCancelando(true);
    toast.loading("Cancelando pedido...", { id: CANCEL_TOAST_ID });

    try {
      // CUU2.4 paso 3 - cancelar -> Cancelado
      const res = await apiFetch(`/pedidos/${pedido.nroOrden}/cancelar`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
      });
      const data = await readJsonSafely(res);

      if (res.ok) {
        // GUI2.4.4 - Cancelación Pedido Registrada
        const mensaje =
          getResponseMessage(data, "Pedido cancelado con Éxito") ??
          "Pedido cancelado con Éxito";
        toast.success(mensaje, { id: CANCEL_TOAST_ID, duration: 2000 });
        setPedido((prev) =>
          prev ? { ...prev, estadoPedido: "Cancelado" } : prev,
        );
        recargar();
        return;
      }

      // CUU2.4 CA 2.a.1 - "El pedido ya fue cancelado o retirado"
      toast.error(
        getResponseMessage(data, "Error al cancelar el pedido") ??
          "Error al cancelar el pedido",
        { id: CANCEL_TOAST_ID, duration: 2000 },
      );

      if (res.status === 409) {
        recargar();
      }
    } catch (error) {
      if (
        handleAbortOrConnectionError(
          error,
          CANCEL_TOAST_ID,
          "Error de conexión con el servidor",
        )
      ) {
        return;
      }
    } finally {
      setCancelando(false);
    }
  };

  if (loading) {
    return (
      <div className={styles.container}>
        <p className={styles.loading}>Cargando pedido...</p>
      </div>
    );
  }

  if (!pedido) {
    return (
      <div className={styles.container}>
        <p className={styles.empty}>No se pudo cargar el pedido.</p>
      </div>
    );
  }

  const fechaLimite = fechaLimiteRetiro(new Date(pedido.fechaPedido));
  const fechaLimiteTexto = fechaLimite.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  });
  const puedeCancelarPedido =
    pedido.estadoPedido === "Pendiente" || pedido.estadoPedido === "Pagado";

  return (
    <div className={styles.container}>
      <h2 className={styles.title}>Detalle del Pedido</h2>

      <section className={styles.detailCard}>
        <div className={styles.cardHeader}>
          <span className={styles.orderNumber}>
            {formatearNroOrden(pedido.nroOrden)}
          </span>
          <button
            type="button"
            className={styles.copyButton}
            onClick={() => void copiarNroOrden(pedido.nroOrden)}
          >
            Copiar
          </button>
        </div>

        <div className={styles.row}>
          <span className={styles.label}>Fecha</span>
          <span>
            {formatDate(pedido.fechaPedido)} {formatTime(pedido.horaPedido)}
          </span>
        </div>

        <div className={styles.row}>
          <span className={styles.label}>Estado</span>
          <span
            className={`${styles.statusBadge} ${getStatusClass(
              pedido.estadoPedido,
            )}`}
          >
            {pedido.estadoPedido}
          </span>
        </div>

        <div className={styles.row}>
          <span className={styles.label}>Método de pago</span>
          <span>{pedido.metodoPago ?? "Sin elegir"}</span>
        </div>

        <div className={styles.row}>
          <span className={styles.label}>Sucursal de retiro</span>
          <span>
            {pedido.sucursal
              ? `${pedido.sucursal.calle} ${pedido.sucursal.altura}`
              : "Sin elegir"}
          </span>
        </div>

        <div className={styles.row}>
          <span className={styles.label}>Fecha límite de retiro</span>
          <span>{fechaLimiteTexto}</span>
        </div>
      </section>

      <section className={styles.detailCard}>
        <h3 className={styles.sectionTitle}>Productos</h3>
        <ul className={styles.productList}>
          {pedido.lineas.map((linea) => (
            <li key={linea.codProducto} className={styles.productLine}>
              <div className={styles.productInfo}>
                <span className={styles.productName}>
                  {linea.nombreProducto}
                </span>
                <span className={styles.productMeta}>
                  {linea.cantidadProd} x{" "}
                  {formatMoney(linea.precioProducto ?? linea.precioUnitario)}
                </span>
              </div>
              <span className={styles.subtotal}>
                {formatMoney(linea.subtotal)}
              </span>
            </li>
          ))}
        </ul>

        <div className={styles.totals}>
          <Totales
            sinDesc={pedido.precioTotalSinDesc}
            conDesc={pedido.precioTotalConDesc}
          />
        </div>
      </section>

      <div className={styles.detailActions}>
        {puedeCompletarPago(pedido) && (
          <Link
            to={`/client/checkout/${pedido.nroOrden}`}
            className={styles.primaryButton}
          >
            Completar pago
          </Link>
        )}

        {pagaAlRetirar(pedido) && (
          <span className={styles.legend}>
            Pagás al retirar en la sucursal
          </span>
        )}

        {puedeCancelarPedido && (
          <button
            type="button"
            className={styles.cancelButton}
            onClick={confirmarCancelacion}
            disabled={cancelando}
          >
            {cancelando ? "Cancelando..." : "Cancelar Pedido"}
          </button>
        )}
      </div>
    </div>
  );
};

const Orders = () => {
  const { nroOrden } = useParams<{ nroOrden?: string }>();
  return nroOrden ? <OrderDetail nroOrden={nroOrden} /> : <OrdersList />;
};

export default Orders;
