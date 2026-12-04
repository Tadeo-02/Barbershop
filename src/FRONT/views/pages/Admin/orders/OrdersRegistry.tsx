// Soporte administrativo - registro de pedidos
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { showConfirmActionToast } from "../../../components/Admin/confirmActionToast";
import {
  isAbortError,
  useAbortController,
} from "../../../components/shared/useAbortController";
import { apiFetch } from "../../../lib/apiFetch";
import {
  getResponseMessage,
  readJsonSafely,
  unwrapArray,
} from "../../../lib/apiResponse";
import { handleAbortOrConnectionError } from "../../../lib/toastUtils";
import logger from "../../../lib/logger";
import { formatDate, formatTime } from "../../../utils/dateUtils";
import type { Sucursal } from "../../../../types/branch";
import {
  ahoraArgentina,
  estaVencido,
  fechaLimiteRetiro,
  formatearNroOrden,
  normalizarNroOrden,
} from "../../../../../BACK/lib/pedidos";
import styles from "./OrdersRegistry.module.css";

type RegistroLinea = {
  nombreProducto: string;
  cantidadProd: number;
};

type RegistroPedido = {
  nroOrden: string;
  fechaPedido: string;
  horaPedido: string;
  estadoPedido: string;
  metodoPago: string | null;
  precioTotalSinDesc: number;
  precioTotalConDesc: number | null;
  cliente: {
    dni: string;
    nombre: string;
    apellido: string;
  };
  sucursal: {
    codSucursal: string;
    nombre: string;
    calle: string;
    altura: number;
  } | null;
  lineas: RegistroLinea[];
};

const ESTADOS = ["Pendiente", "Pagado", "Cancelado", "Retirado"] as const;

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

const tienePlazoDeRetiro = (estado: string): boolean =>
  estado === "Pendiente" || estado === "Pagado";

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

// CUR02 CA 6.a.1 / RN29 - registro de solo lectura con cancelación de vencidos
const OrdersRegistry = () => {
  const [pedidos, setPedidos] = useState<RegistroPedido[]>([]);
  const [sucursales, setSucursales] = useState<Sucursal[]>([]);
  const [filtroEstado, setFiltroEstado] = useState("");
  const [filtroSucursal, setFiltroSucursal] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [cancelandoVencidos, setCancelandoVencidos] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const { renew, abort } = useAbortController();
  const { renew: renewSucursales, abort: abortSucursales } = useAbortController();

  useEffect(() => {
    const controller = renewSucursales();

    const loadSucursales = async () => {
      try {
        const res = await apiFetch("/sucursales", {
          signal: controller.signal,
        });
        const data = await readJsonSafely(res);

        if (!res.ok) {
          logger.error("Error al cargar las sucursales:", {
            status: res.status,
            body: data,
          });
          toast.error("No se pudieron cargar las sucursales");
          return;
        }

        setSucursales(unwrapArray<Sucursal>(data, ["data", "sucursales"]));
      } catch (error) {
        if (isAbortError(error)) return;
        handleAbortOrConnectionError(
          error,
          undefined,
          "Error de conexión al cargar las sucursales",
        );
      }
    };

    void loadSucursales();
    return abortSucursales;
  }, [renewSucursales, abortSucursales]);

  useEffect(() => {
    const controller = renew();

    const loadPedidos = async () => {
      setLoading(true);
      setLoadError(false);

      try {
        const params = new URLSearchParams();
        if (filtroEstado) params.set("estado", filtroEstado);
        if (filtroSucursal) params.set("codSucursal", filtroSucursal);
        const query = params.toString();

        const res = await apiFetch(
          `/pedidos/registro${query ? `?${query}` : ""}`,
          { signal: controller.signal },
        );
        const data = await readJsonSafely(res);

        if (!res.ok) {
          setPedidos([]);
          setLoadError(true);
          logger.error("Error al cargar el registro de pedidos:", {
            status: res.status,
            body: data,
          });
          toast.error("No se pudo cargar el registro de pedidos");
          return;
        }

        setPedidos(unwrapArray<RegistroPedido>(data, ["data", "pedidos"]));
      } catch (error) {
        if (isAbortError(error)) return;
        setPedidos([]);
        setLoadError(true);
        handleAbortOrConnectionError(
          error,
          undefined,
          "Error de conexión al cargar el registro de pedidos",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void loadPedidos();
    return abort;
  }, [filtroEstado, filtroSucursal, reloadKey, renew, abort]);

  const pedidosFiltrados = useMemo(() => {
    const termino = normalizarNroOrden(busqueda);
    if (!termino) return pedidos;

    return pedidos.filter((pedido) =>
      normalizarNroOrden(pedido.nroOrden).includes(termino),
    );
  }, [pedidos, busqueda]);

  // CUR02 CA 6.a.1 / RN29 - cancelar los pedidos no retirados a tiempo
  const handleCancelarVencidos = () => {
    showConfirmActionToast({
      title: "¿Cancelar todos los pedidos vencidos?",
      confirmLabel: "Cancelar pedidos",
      cancelLabel: "Atrás",
      confirmColor: "danger",
      onConfirm: () => void confirmedCancelarVencidos(),
    });
  };

  const confirmedCancelarVencidos = async () => {
    if (cancelandoVencidos) return;

    setCancelandoVencidos(true);
    const toastId = toast.loading("Cancelando pedidos vencidos...");
    try {
      const res = await apiFetch("/pedidos/vencidos/cancelar", {
        method: "POST",
      });
      const data = await readJsonSafely(res);

      if (!res.ok) {
        const message =
          getResponseMessage(data, "Error al cancelar los pedidos vencidos") ||
          "Error al cancelar los pedidos vencidos";
        toast.error(message, { id: toastId, duration: 2500 });
        return;
      }

      const resultado =
        extractData<{ canceladas?: number }>(data) ??
        (data as { canceladas?: number } | null);
      const canceladas = resultado?.canceladas ?? 0;

      if (canceladas === 0) {
        toast.success("No hay pedidos vencidos", {
          id: toastId,
          duration: 2500,
        });
      } else {
        toast.success(
          canceladas === 1
            ? "Se canceló 1 pedido vencido"
            : `Se cancelaron ${canceladas} pedidos vencidos`,
          { id: toastId, duration: 2500 },
        );
      }

      // Recargar el registro para reflejar las cancelaciones sin refrescar
      setReloadKey((key) => key + 1);
    } catch (error) {
      logger.error("Error al cancelar pedidos vencidos:", error);
      toast.error("Error al cancelar los pedidos vencidos", {
        id: toastId,
        duration: 2000,
      });
    } finally {
      setCancelandoVencidos(false);
    }
  };

  const hoy = ahoraArgentina().fecha;

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <h2 className={styles.title}>Registro de pedidos</h2>
        <p className={styles.subtitle}>Soporte administrativo</p>
      </header>

      <div className={styles.toolbar}>
        <div className={styles.filters}>
          <label className={styles.filterGroup}>
            <span className={styles.filterLabel}>Estado</span>
            <select
              className={styles.select}
              value={filtroEstado}
              onChange={(event) => setFiltroEstado(event.target.value)}
            >
              <option value="">Todos</option>
              {ESTADOS.map((estado) => (
                <option key={estado} value={estado}>
                  {estado}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.filterGroup}>
            <span className={styles.filterLabel}>Sucursal</span>
            <select
              className={styles.select}
              value={filtroSucursal}
              onChange={(event) => setFiltroSucursal(event.target.value)}
            >
              <option value="">Todas</option>
              {sucursales.map((sucursal) => (
                <option key={sucursal.codSucursal} value={sucursal.codSucursal}>
                  {sucursal.nombre}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.filterGroup}>
            <span className={styles.filterLabel}>N° de orden</span>
            <input
              type="text"
              className={styles.input}
              value={busqueda}
              onChange={(event) => setBusqueda(event.target.value)}
              placeholder="Ej: K7M-4QX"
              autoComplete="off"
            />
          </label>
        </div>

        {/* CUR02 CA 6.a.1 / RN29 - disparo manual de cancelación de vencidos */}
        <button
          type="button"
          className={styles.cancelVencidosButton}
          onClick={handleCancelarVencidos}
          disabled={cancelandoVencidos}
        >
          {cancelandoVencidos
            ? "Cancelando..."
            : "Cancelar pedidos vencidos"}
        </button>
      </div>

      {loading ? (
        <p className={styles.loading}>Cargando pedidos...</p>
      ) : loadError ? (
        <p className={styles.error}>No se pudieron cargar los pedidos.</p>
      ) : pedidosFiltrados.length === 0 ? (
        <p className={styles.empty}>No hay pedidos para mostrar</p>
      ) : (
        <ul className={styles.list}>
          {pedidosFiltrados.map((pedido) => {
            const conPlazo = tienePlazoDeRetiro(pedido.estadoPedido);
            const fechaLimite = fechaLimiteRetiro(
              new Date(pedido.fechaPedido),
            );
            const vencido = conPlazo && estaVencido(new Date(pedido.fechaPedido), hoy);

            return (
              <li key={pedido.nroOrden} className={styles.card}>
                <div className={styles.cardHeader}>
                  <span className={styles.orderNumber}>
                    {formatearNroOrden(pedido.nroOrden)}
                  </span>
                  <span
                    className={`${styles.statusBadge} ${getStatusClass(
                      pedido.estadoPedido,
                    )}`}
                  >
                    {pedido.estadoPedido}
                  </span>
                </div>

                <div className={styles.row}>
                  <span className={styles.label}>Fecha</span>
                  <span>
                    {formatDate(pedido.fechaPedido)}{" "}
                    {formatTime(pedido.horaPedido)}
                  </span>
                </div>

                <div className={styles.row}>
                  <span className={styles.label}>Cliente</span>
                  <span>
                    {pedido.cliente.nombre} {pedido.cliente.apellido} (DNI{" "}
                    {pedido.cliente.dni})
                  </span>
                </div>

                <div className={styles.row}>
                  <span className={styles.label}>Sucursal</span>
                  <span>
                    {pedido.sucursal
                      ? `${pedido.sucursal.nombre} - ${pedido.sucursal.calle} ${pedido.sucursal.altura}`
                      : "Sin elegir"}
                  </span>
                </div>

                <div className={styles.row}>
                  <span className={styles.label}>Método de pago</span>
                  <span>{pedido.metodoPago ?? "Sin elegir"}</span>
                </div>

                {conPlazo ? (
                  <div className={styles.row}>
                    <span className={styles.label}>
                      Fecha límite de retiro
                    </span>
                    <span className={styles.limit}>
                      {formatDate(fechaLimite.toISOString())}
                      {vencido ? (
                        <span className={styles.vencidoBadge}>Vencido</span>
                      ) : null}
                    </span>
                  </div>
                ) : null}

                <div className={styles.totals}>
                  <Totales
                    sinDesc={pedido.precioTotalSinDesc}
                    conDesc={pedido.precioTotalConDesc}
                  />
                </div>

                <details className={styles.products}>
                  <summary className={styles.productsSummary}>
                    Productos ({pedido.lineas.length})
                  </summary>
                  <ul className={styles.productList}>
                    {pedido.lineas.map((linea, index) => (
                      <li
                        key={`${linea.nombreProducto}-${index}`}
                        className={styles.productLine}
                      >
                        <span>{linea.nombreProducto}</span>
                        <span className={styles.quantity}>
                          x{linea.cantidadProd}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default OrdersRegistry;
